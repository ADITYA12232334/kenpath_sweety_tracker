import express from 'express'
import { createAuth } from './auth.js'
import { isDate, reportRanges, todayIn } from './dates.js'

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

  api.get('/readings', async (req, res) => {
    const { rows } = await pool.query(
      `SELECT ${readingColumns} FROM readings WHERE user_id = $1 ORDER BY date DESC, slot`,
      [req.user.id],
    )
    res.json(rows)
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

  api.get('/reports', async (req, res) => {
    const currentDate = today()
    const date = req.query.date ?? currentDate
    if (!isDate(date)) return res.status(400).json({ error: 'Please enter a valid date.' })
    if (date > currentDate) return res.status(400).json({ error: 'Date cannot be in the future.' })
    const [daily, monthToDate, monthly] = reportRanges(date)
    const { rows } = await pool.query(
      `WITH periods (key, start_date, end_date) AS (
         VALUES ('daily', $2::date, $2::date), ('monthToDate', $3::date, $2::date),
                ('monthly', $4::date, $5::date)
       )
       SELECT p.key, p.start_date::text AS "startDate", p.end_date::text AS "endDate",
              MIN(r.value) AS lowest, MAX(r.value) AS highest,
              ROUND(AVG(r.value), 1)::float AS average, COUNT(r.id)::int AS count,
              CASE WHEN p.key = 'daily' THEN COALESCE(
                json_agg(json_build_object('id', r.id, 'date', r.date::text, 'slot', r.slot, 'value', r.value)
                         ORDER BY r.slot) FILTER (WHERE r.id IS NOT NULL), '[]'::json)
              END AS readings
       FROM periods p LEFT JOIN readings r
         ON r.user_id = $1 AND r.date BETWEEN p.start_date AND p.end_date
       GROUP BY p.key, p.start_date, p.end_date`,
      [req.user.id, daily[1], monthToDate[1], monthly[1], monthly[2]],
    )
    res.json(Object.fromEntries(rows.map(({ key, readings, ...summary }) => [
      key, readings ? { ...summary, readings } : summary,
    ])))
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
