import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import pg from 'pg'
import bcrypt from 'bcrypt'
import { createApp } from '../app.js'
import { setup } from '../db.js'
import { isDate, reportRanges } from '../dates.js'

const connectionString = process.env.TEST_DATABASE_URL
const schema = 'sweety_test_' + randomUUID().replaceAll('-', '')
let administrator
let pool
let server
let base
const password = 'TestPassword123!'

before(async () => {
  assert.ok(connectionString, 'Set TEST_DATABASE_URL to a PostgreSQL test database.')
  administrator = new pg.Pool({ connectionString })
  await administrator.query(`CREATE SCHEMA "${schema}"`)
  pool = new pg.Pool({ connectionString, options: `-c search_path=${schema}` })
  await setup(pool)
  server = createApp(pool, { today: () => '2026-10-15' }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  base = `http://127.0.0.1:${server.address().port}/api`
})

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve))
  await pool?.end()
  if (administrator) {
    try {
      await administrator.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`)
    } finally {
      await administrator.end()
    }
  }
})

async function request(path, { method = 'GET', body, session } = {}) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (session) headers.Cookie = session
  const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) })
  return {
    status: response.status,
    cookie: response.headers.get('set-cookie'),
    data: response.status === 204 ? null : await response.json(),
  }
}

test('registers with a bcrypt hash and logs in with a revocable session', async () => {
  const registration = await request('/auth/register', {
    method: 'POST', body: { name: 'Avery Patient', email: 'AVERY@example.com', password },
  })
  assert.equal(registration.status, 201)
  assert.equal(registration.data.user.email, 'avery@example.com')
  assert.equal(registration.data.user.password_hash, undefined)
  assert.match(registration.cookie, /HttpOnly.*SameSite=Strict/)
  const { rows: [stored] } = await pool.query('SELECT password_hash FROM users WHERE id = $1',
    [registration.data.user.id])
  assert.equal(await bcrypt.compare(password, stored.password_hash), true)
  assert.equal((await request('/auth/login', {
    method: 'POST', body: { email: 'avery@example.com', password: 'wrong' },
  })).status, 401)
  const login = await request('/auth/login', {
    method: 'POST', body: { email: 'avery@example.com', password },
  })
  assert.equal(login.status, 200)
  const cookie = login.cookie.split(';')[0]
  assert.equal((await request('/auth/session', { session: cookie })).status, 200)
  assert.equal((await request('/auth/logout', {
    method: 'POST', session: registration.cookie.split(';')[0],
  })).status, 204)
  assert.equal((await request('/auth/session', { session: registration.cookie.split(';')[0] })).status, 401)
})

async function register(email) {
  const result = await request('/auth/register', {
    method: 'POST', body: { name: 'Test Patient', email, password },
  })
  assert.equal(result.status, 201)
  return result.cookie.split(';')[0]
}

test('validates glucose, date and slot and protects the four slots from concurrent duplicates', async () => {
  const cookie = await register('validation@example.com')
  const add = (body) => request('/readings', { method: 'POST', session: cookie, body })
  const valid = { date: '2026-10-15', slot: 1, value: 100 }
  for (const [override, message] of [
    [{ value: undefined }, /enter a glucose value/],
    [{ value: 39 }, /between 40 and 600/],
    [{ value: 601 }, /between 40 and 600/],
    [{ value: 100.5 }, /whole number/],
    [{ date: '2026-10-16' }, /future/],
    [{ date: '2026-02-30' }, /valid date/],
    [{ slot: 5 }, /time slot/],
  ]) {
    const result = await add({ ...valid, ...override })
    assert.equal(result.status, 400)
    assert.match(result.data.error, message)
  }
  const results = await Promise.all([add(valid), add(valid)])
  assert.deepEqual(results.map(({ status }) => status).sort(), [201, 409])
  assert.match(results.find(({ status }) => status === 409).data.error, /Morning \(fasting\)/)
  for (const [slot, value] of [[2, 111], [3, 125], [4, 129]]) {
    assert.equal((await add({ ...valid, slot, value })).status, 201)
  }
  assert.equal((await add({ ...valid, slot: 4 })).status, 409)
})

test('isolates user data and calculates inclusive daily and monthly reports', async () => {
  const cookie = await register('reports@example.com')
  const otherCookie = await register('casey@example.com')
  const ids = []
  for (const [slot, value] of [[1, 100], [2, 111], [3, 125], [4, 129]]) {
    const result = await request('/readings', {
      method: 'POST', body: { date: '2026-10-15', slot, value }, session: cookie,
    })
    assert.equal(result.status, 201)
    ids.push(result.data.id)
  }
  const [readingId] = ids
  const reading = { date: '2026-10-15', slot: 1, value: 600 }
  assert.equal((await request('/readings', { method: 'POST', body: reading, session: otherCookie })).status, 201)
  assert.equal((await request('/readings', { session: otherCookie })).data.length, 1)
  assert.equal((await request('/readings', {})).status, 401)
  assert.equal((await request('/readings/' + readingId, {
    method: 'PUT', body: reading, session: otherCookie,
  })).status, 404)
  assert.equal((await request('/readings/' + readingId, { method: 'DELETE', session: otherCookie })).status, 404)
  assert.equal((await request('/readings/' + readingId, {
    method: 'PUT', body: { ...reading, value: 101 }, session: cookie,
  })).status, 200)
  assert.equal((await request('/readings/' + readingId, {
    method: 'PUT', body: { ...reading, slot: 2 }, session: cookie,
  })).status, 409)

  for (const [date, value] of [['2026-08-31', 400], ['2026-09-01', 40], ['2026-09-30', 160], ['2026-10-01', 108]]) {
    assert.equal((await request('/readings', {
      method: 'POST', body: { date, slot: 1, value }, session: cookie,
    })).status, 201)
  }
  const { data } = await request('/reports?date=2026-10-15', { session: cookie })
  assert.equal(data.daily.highest, 129)
  assert.equal(data.daily.lowest, 101)
  assert.equal(data.daily.average, 116.5)
  assert.equal(data.daily.count, 4)
  assert.deepEqual(data.daily.readings.map(({ slot }) => slot), [1, 2, 3, 4])
  assert.deepEqual(data.monthToDate, {
    startDate: '2026-10-01', endDate: '2026-10-15', highest: 129, lowest: 101, average: 114.8, count: 5,
    trend: [
      { date: '2026-10-01', average: 108, count: 1 },
      { date: '2026-10-15', average: 116.5, count: 4 },
    ],
  })
  assert.deepEqual(data.monthly, {
    startDate: '2026-09-01', endDate: '2026-09-30', highest: 160, lowest: 40, average: 100, count: 2,
    trend: [
      { date: '2026-09-01', average: 40, count: 1 },
      { date: '2026-09-30', average: 160, count: 1 },
    ],
  })
  const earlier = (await request('/reports?date=2026-10-01', { session: cookie })).data
  assert.equal(earlier.monthToDate.count, 1)
  const empty = (await request('/reports?date=2026-10-14', { session: otherCookie })).data
  assert.equal(empty.daily.count, 0)
  assert.equal(empty.daily.average, null)
  assert.deepEqual(empty.daily.readings, [])
  assert.equal((await request('/readings/' + readingId, { method: 'DELETE', session: cookie })).status, 204)
  const updated = (await request('/reports?date=2026-10-15', { session: cookie })).data
  assert.equal(updated.daily.count, 3)
  assert.equal(updated.monthToDate.trend.at(-1).average, 121.7)
  assert.deepEqual(empty.monthToDate.trend, [])
})

test('handles calendar rollovers and rejects nonexistent dates', () => {
  assert.equal(isDate('2024-02-29'), true)
  assert.equal(isDate('2026-02-29'), false)
  assert.equal(reportRanges('2024-03-01')[2][2], '2024-02-29')
  assert.deepEqual(reportRanges('2026-01-15')[2], ['monthly', '2025-12-01', '2025-12-31'])
})

test('paginates only the signed-in user’s readings in date and slot order', async () => {
  const session = await register('history@example.com')
  for (const [date, slot] of [['2026-10-10', 1], ['2026-10-11', 4], ['2026-10-11', 2]]) {
    const result = await request('/readings', { session, method: 'POST', body: { date, slot, value: 140 } })
    assert.equal(result.status, 201)
  }
  const first = await request('/readings?limit=2', { session })
  assert.deepEqual(first.data.readings.map(({ slot }) => slot), [2, 4])
  assert.equal(first.data.hasNext, true)
  const last = await request('/readings?page=2&limit=2', { session })
  assert.deepEqual(last.data.readings.map(({ slot }) => slot), [1])
  assert.equal(last.data.hasNext, false)
  const pastEnd = await request('/readings?page=3&limit=2', { session })
  assert.deepEqual(pastEnd.data, { readings: [], hasNext: false })
  for (const invalid of ['page=0', 'page=-1', 'page=1&page=2', 'limit=101', 'limit=2.5', 'limit=abc']) {
    assert.equal((await request('/readings?' + invalid, { session })).status, 400)
  }
})

test('self-registration always creates a patient, even if a role is supplied', async () => {
  const registration = await request('/auth/register', {
    method: 'POST', body: { name: 'Sam', email: 'sam@example.com', password, role: 'doctor' },
  })
  assert.equal(registration.status, 201)
  assert.equal(registration.data.user.role, 'patient')
  const session = registration.cookie.split(';')[0]
  assert.equal((await request('/doctor/patients', { session })).status, 403)
  assert.equal((await request('/doctor/patients/1/reports', { session })).status, 403)
  assert.equal((await request('/doctor/patients')).status, 401)
})

test('a doctor sees only assigned reports, with read-only access and immediate revocation', async () => {
  const email = 'doctor@example.com'
  const { rows: [doctor] } = await pool.query(
    `INSERT INTO users (name, email, role, password_hash)
     VALUES ('Dr. Lee', $1, 'doctor', $2) RETURNING id`, [email, await bcrypt.hash(password, 4)],
  )
  const login = await request('/auth/login', { method: 'POST', body: { email, password } })
  assert.equal(login.data.user.role, 'doctor')
  const session = login.cookie.split(';')[0]
  assert.equal((await request('/auth/session', { session })).data.user.role, 'doctor')
  const patients = '/doctor/patients'
  assert.deepEqual((await request(patients, { session })).data, [])

  const patientSession = await register('assigned@example.com')
  const otherSession = await register('unassigned@example.com')
  const patient = (await request('/auth/session', { session: patientSession })).data.user
  const other = (await request('/auth/session', { session: otherSession })).data.user
  const reports = patients + '/' + patient.id + '/reports'
  await pool.query('INSERT INTO doctor_patients (doctor_id, patient_id) VALUES ($1, $2)',
    [doctor.id, patient.id])
  assert.deepEqual((await request(patients, { session })).data,
    [{ id: patient.id, name: patient.name, email: patient.email }])
  assert.equal((await request(reports, { session })).data.daily.count, 0)
  assert.equal((await request(patients + '/' + other.id + '/reports', { session })).status, 404)
  assert.equal((await request(patients + '/99999999999/reports', { session })).status, 404)
  assert.equal((await request(reports + '?date=2026-10-16', { session })).status, 400)

  const body = { date: '2026-10-15', slot: 1, value: 106 }
  const reading = await request('/readings', { session: patientSession, method: 'POST', body })
  await request('/readings', { session: otherSession, method: 'POST', body: { ...body, value: 155 } })
  await request('/readings', { session: patientSession, method: 'POST', body: { ...body, date: '2026-09-25' } })
  const path = '/readings/' + reading.data.id
  for (const [method, url] of [['GET', '/readings'], ['GET', '/reports'], ['POST', '/readings'],
    ['PUT', path], ['DELETE', path]]) {
    const result = await request(url, { session, method, body: method === 'GET' ? undefined : body })
    assert.equal(result.status, 403)
  }
  const view = await request(reports, { session })
  assert.equal(view.status, 200)
  assert.equal(view.data.daily.average, 106)
  assert.equal(view.data.monthly.count, 1)
  assert.deepEqual(view.data, (await request('/reports', { session: patientSession })).data)
  await pool.query('DELETE FROM doctor_patients WHERE doctor_id = $1', [doctor.id])
  assert.equal((await request(reports, { session })).status, 404)
  assert.deepEqual((await request(patients, { session })).data, [])
})
