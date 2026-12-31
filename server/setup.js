import { connect, setup } from './db.js'

const pool = connect()
try {
  await setup(pool)
  console.log('Database schema is ready.')
} finally {
  await pool.end()
}
