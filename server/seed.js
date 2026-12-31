import bcrypt from 'bcrypt'
import { connect } from './db.js'
import { reportRanges, shiftDate, todayIn } from './dates.js'

const pool = connect()
const today = todayIn(process.env.APP_TIME_ZONE || 'Asia/Kolkata')
const [, , [, previousStart, previousEnd]] = reportRanges(today)
const userEmail = 'demo@sweety.example'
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

try {
  const passwordHash = await bcrypt.hash(demoPassword, 12)
  await pool.query(
    `WITH demo AS (
       INSERT INTO users (name, email, password_hash) VALUES ('Aditya', $1, $2)
       ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash
       RETURNING id
     )
     INSERT INTO readings (user_id, date, slot, value)
     SELECT demo.id, sample.date, sample.slot, sample.value
     FROM demo CROSS JOIN unnest($3::date[], $4::smallint[], $5::smallint[]) AS sample(date, slot, value)
     ON CONFLICT (user_id, date, slot) DO NOTHING`,
    [userEmail, passwordHash, samples.map(([date]) => date), samples.map(([, slot]) => slot),
      samples.map(([, , value]) => value)],
  )
  console.log(`Demo sign-in: ${userEmail} / ${demoPassword}`)
} finally {
  await pool.end()
}
