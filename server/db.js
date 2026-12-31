import { readFile } from 'node:fs/promises'
import pg from 'pg'

export function connect(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error('Set DATABASE_URL before starting Sweety.')
  return new pg.Pool({ connectionString })
}

export async function setup(pool) {
  await pool.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'))
}
