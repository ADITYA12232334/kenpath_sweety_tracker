import express from 'express'
import { createAuth } from './auth.js'
import { isDate, todayIn } from './dates.js'
import { getReports } from './reports.js'

const slots = ['Morning (fasting)', 'After breakfast', 'After lunch', 'After dinner']
const readingColumns = 'id, date::text AS date, slot, value'

function validateReading({ date, slot, value } = {}, today) {
  if (value == null || (typeof value === 'string' && !value.trim())) {
    return 'Please enter a glucose value.'
  }
  if (!Number.isInteger(value) || value < 40 || value > 600) {
    return 'Enter a whole number between 40 and 600 mg/dl.'
  }
  if (!isDate(date)) return 'Please enter a valid date.'
  if (date > today) return 'Date cannot be in the future.'
  if (!Number.isInteger(slot) || slot < 1 || slot > 4) return 'Please choose a time slot.'
}

export function createApp(pool, {
  today = () => todayIn(process.env.APP_TIME_ZONE || 'Asia/Kolkata'),
  secureCookies = process.env.NODE_ENV === 'production',
  staticDir,
} = {}) {
  const app = express()
  const api = express.Router()
  const auth = createAuth(pool, { today, secureCookies })
  app.disable('x-powered-by')
  app.use('/api', express.json({ limit: '16kb' }), api)
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  api.use('/auth', auth.router)
  api.use(auth.requireUser)

  async function reports(req, res) {
    const patientId = req.params.patientId ?? req.user.id
    if (!/^[1-9]\d{0,9}$/.test(patientId) || Number(patientId) > 2147483647) {
      return res.status(404).json({ error: 'Patient not found.' })
    }
    const currentDate = today()
    const date = req.query.date ?? currentDate
    if (!isDate(date)) return res.status(400).json({ error: 'Please enter a valid date.' })
    if (date > currentDate) return res.status(400).json({ error: 'Date cannot be in the future.' })
    const result = await getReports(pool, req.user.id, patientId, date)
    if (!result) return res.status(404).json({ error: 'Patient not found.' })
    res.json(result)
  }

  api.use('/doctor', (req, res, next) => {
    if (req.user.role !== 'doctor') return res.status(403).json({ error: 'Doctor access required.' })
    next()
  })
  api.get('/doctor/patients', async (req, res) => {
    const { rows } = await pool.query(
      `SELECT p.id, p.name, p.email FROM doctor_patients a
       JOIN users p ON p.id = a.patient_id AND p.role = 'patient'
       WHERE a.doctor_id = $1 ORDER BY p.name, p.id`,
      [req.user.id],
    )
    res.json(rows)
  })
  api.get('/doctor/patients/:patientId/reports', reports)

  api.use((req, res, next) => {
    if (req.user.role !== 'patient') return res.status(403).json({ error: 'Patient access required.' })
    next()
  })
  api.get('/reports', reports)

  api.get('/readings', async (req, res) => {
    const query = `SELECT ${readingColumns} FROM readings WHERE user_id = $1 ORDER BY date DESC, slot`
    const paginated = req.query.page !== undefined || req.query.limit !== undefined
    if (!paginated) {
      const { rows } = await pool.query(query, [req.user.id])
      return res.json(rows)
    }

    const { page = '1', limit = '20' } = req.query
    const positiveInteger = (value) => typeof value === 'string' && /^[1-9]\d*$/.test(value)
    if (!positiveInteger(page) || !positiveInteger(limit) || Number(limit) > 100 ||
        !Number.isSafeInteger(Number(page) * Number(limit))) {
      return res.status(400).json({ error: 'Use a positive page number and a limit from 1 to 100.' })
    }

    // Fetch one extra row to determine whether there is another page.
    const offset = (Number(page) - 1) * Number(limit)
    const { rows } = await pool.query(query + ' LIMIT $2 OFFSET $3',
      [req.user.id, Number(limit) + 1, offset])
    res.json({ readings: rows.slice(0, Number(limit)), hasNext: rows.length > Number(limit) })
  })

  api.param('id', (req, res, next, id) => {
    if (!/^\d{1,10}$/.test(id) || Number(id) < 1 || Number(id) > 2147483647) {
      return res.status(404).json({ error: 'Reading not found.' })
    }
    next()
  })

  async function saveReading(req, res) {
    const error = validateReading(req.body, today())
    if (error) return res.status(400).json({ error })
    const { date, slot, value } = req.body
    const params = [req.user.id, date, slot, value]
    try {
      const { rows: [reading] } = req.params.id
        ? await pool.query(
          `UPDATE readings SET date = $2, slot = $3, value = $4
           WHERE user_id = $1 AND id = $5 RETURNING ${readingColumns}`,
          [...params, req.params.id],
        )
        : await pool.query(
          `INSERT INTO readings (user_id, date, slot, value) VALUES ($1, $2, $3, $4)
           RETURNING ${readingColumns}`,
          params,
        )
      if (!reading) return res.status(404).json({ error: 'Reading not found.' })
      res.status(req.params.id ? 200 : 201).json(reading)
    } catch (error) {
      if (error.constraint !== 'readings_user_date_slot') throw error
      res.status(409).json({ error: `You already have an entry for ${slots[slot - 1]} on this date.` })
    }
  }

  api.post('/readings', saveReading)
  api.put('/readings/:id', saveReading)
  api.delete('/readings/:id', async (req, res) => {
    const { rowCount } = await pool.query('DELETE FROM readings WHERE user_id = $1 AND id = $2',
      [req.user.id, req.params.id])
    if (!rowCount) return res.status(404).json({ error: 'Reading not found.' })
    res.status(204).end()
  })

  api.use((req, res) => res.status(404).json({ error: 'Endpoint not found.' }))
  if (staticDir) app.use(express.static(staticDir))
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    if (error.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Request body must be valid JSON.' })
    }
    if (error.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request body is too large.' })
    }
    console.error(error)
    res.status(500).json({ error: 'Something went wrong. Please try again.' })
  })
  return app
}
