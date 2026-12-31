import bcrypt from 'bcrypt'
import { connect } from './db.js'
import { reportRanges, shiftDate, todayIn } from './dates.js'

const pool = connect()
const today = todayIn(process.env.APP_TIME_ZONE || 'Asia/Kolkata')
const [, , [, previousStart, previousEnd]] = reportRanges(today)
const doctorEmail = 'doctor@sweety.example'
const patientEmail = 'demo@sweety.example'
const demoPassword = 'SweetyDemo123!'
const samples = [
  [today, 1, 104], [today, 2, 142], [today, 3, 128],
  [shiftDate(today, -1), 1, 99], [shiftDate(today, -1), 2, 134],
  [shiftDate(today, -1), 3, 125], [shiftDate(today, -1), 4, 121],
  [shiftDate(today, -4), 1, 101], [shiftDate(today, -4), 2, 149],
  [previousStart, 1, 102], [previousStart, 2, 141],
  [previousEnd, 1, 100], [previousEnd, 4, 118],
]
// Give both monthly charts a series of example days, including gaps.
const variation = [0, 9, 6, -4, 8, 13, -2, -9, 4, 6, -3, 1, 10]
for (let daysAgo = 2; daysAgo <= 62; daysAgo++) {
  const date = shiftDate(today, -daysAgo)
  if (date < previousStart) break
  if (daysAgo % 17 === 0) continue
  const delta = variation[daysAgo % variation.length]
  samples.push([date, 1, 99 + delta], [date, 3, 132 + delta])
  if (daysAgo % 3 === 0) samples.push([date, 4, 121 + delta])
}

const client = await pool.connect()

async function demoAccount(name, email, role) {
  const passwordHash = await bcrypt.hash(demoPassword, 12)
  await client.query(
    `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4)
     ON CONFLICT (email) DO NOTHING`,
    [name, email, passwordHash, role],
  )
  const { rows: [user] } = await client.query(
    'SELECT id, role, password_hash FROM users WHERE email = $1 FOR UPDATE', [email],
  )
  if (user.role !== role || !await bcrypt.compare(demoPassword, user.password_hash)) {
    throw new Error(`Cannot seed demo data because ${email} is already in use.`)
  }
  return user.id
}

async function seedPatient(doctorId, patientId, readings) {
  await client.query(
    'INSERT INTO doctor_patients (doctor_id, patient_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [doctorId, patientId],
  )
  await client.query(
    `INSERT INTO readings (user_id, date, slot, value)
     SELECT $1, date, slot, value
     FROM unnest($2::date[], $3::smallint[], $4::smallint[]) AS sample(date, slot, value)
     ON CONFLICT (user_id, date, slot) DO NOTHING`,
    [patientId, readings.map(([date]) => date), readings.map(([, slot]) => slot),
      readings.map(([, , value]) => value)],
  )
}

try {
  await client.query('BEGIN')
  const doctorId = await demoAccount('Dr. Priya Rao', doctorEmail, 'doctor')
  const aditya = await demoAccount('Aditya', patientEmail, 'patient')
  const meera = await demoAccount('Meera Shah', 'meera@sweety.example', 'patient')
  await seedPatient(doctorId, aditya, samples)
  await seedPatient(doctorId, meera, [
    [today, 1, 92], [today, 2, 131],
    [shiftDate(today, -1), 1, 97], [shiftDate(today, -1), 3, 135],
    [previousStart, 2, 122], [previousEnd, 1, 96],
  ])
  await client.query('COMMIT')
  console.log(`Demo patient: ${patientEmail} | Doctor: ${doctorEmail} | Password: ${demoPassword}`)
} catch (error) {
  await client.query('ROLLBACK')
  throw error
} finally {
  client.release()
  await pool.end()
}
