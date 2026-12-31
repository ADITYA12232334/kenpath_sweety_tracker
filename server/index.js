import { fileURLToPath } from 'node:url'
import { createApp } from './app.js'
import { connect } from './db.js'
import { todayIn } from './dates.js'

const pool = connect()
const port = Number(process.env.PORT || 3001)
const timeZone = process.env.APP_TIME_ZONE || 'Asia/Kolkata'
todayIn(timeZone)

await pool.query('SELECT role FROM users LIMIT 1')
pool.on('error', (error) => console.error('PostgreSQL connection error:', error.message))
const staticDir = fileURLToPath(new URL('../dist/', import.meta.url))
createApp(pool, { staticDir }).listen(port, () => console.log(`Sweety is listening on http://localhost:${port}`))
