import { createHash, randomBytes } from 'node:crypto'
import { Router } from 'express'
import bcrypt from 'bcrypt'

const cookieName = 'sweety_session'
const sessionDuration = 7 * 24 * 60 * 60 * 1000
const hash = (token) => createHash('sha256').update(token).digest('hex')

function sessionToken(req) {
  const prefix = cookieName + '='
  const entry = req.headers.cookie?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
  const token = entry?.slice(prefix.length)
  return /^[a-f0-9]{64}$/.test(token ?? '') ? token : null
}

export function createAuth(pool, { today, secureCookies }) {
  const router = Router()
  const cookie = { httpOnly: true, sameSite: 'strict', secure: secureCookies, path: '/' }

  async function signIn(req, res, user, status = 200) {
    const token = randomBytes(32).toString('hex')
    const previous = sessionToken(req)
    if (previous) await pool.query('DELETE FROM sessions WHERE token_hash = $1', [hash(previous)])
    await pool.query(
      'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
      [hash(token), user.id, new Date(Date.now() + sessionDuration)],
    )
    res.cookie(cookieName, token, { ...cookie, maxAge: sessionDuration })
      .status(status).json({ user: { id: user.id, name: user.name, email: user.email, role: user.role }, today: today() })
  }

  async function requireUser(req, res, next) {
    const token = sessionToken(req)
    if (token) {
      const { rows: [user] } = await pool.query(
        `SELECT u.id, u.name, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = $1 AND s.expires_at > now()`,
        [hash(token)],
      )
      if (user) {
        req.user = user
        return next()
      }
    }
    res.status(401).json({ error: 'Please sign in to continue.' })
  }

  router.post('/register', async (req, res) => {
    const { name, email, password } = req.body ?? {}
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 100 || name.includes('\0')) {
      return res.status(400).json({ error: 'Please enter a name up to 100 characters.' })
    }
    const address = typeof email === 'string' ? email.trim().toLowerCase() : ''
    if (address.length > 254 || !/^[^\s@\u0000]+@[^\s@\u0000]+\.[^\s@\u0000]+$/.test(address)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' })
    }
    if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72) {
      return res.status(400).json({ error: 'Use at least 8 characters and at most 72 UTF-8 bytes for your password.' })
    }
    const passwordHash = await bcrypt.hash(password, 12)
    const { rows: [user] } = await pool.query(
      `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
       ON CONFLICT (email) DO NOTHING RETURNING id, name, email, role`,
      [name.trim(), address, passwordHash],
    )
    if (!user) return res.status(409).json({ error: 'An account already exists for this email.' })
    await signIn(req, res, user, 201)
  })

  router.post('/login', async (req, res) => {
    const { email, password } = req.body ?? {}
    const address = typeof email === 'string' ? email.trim().toLowerCase() : ''
    const validInput = address && address.length <= 254 && !address.includes('\0')
      && typeof password === 'string' && Buffer.byteLength(password) <= 72
    if (validInput) {
      const { rows: [user] } = await pool.query(
        'SELECT id, name, email, role, password_hash FROM users WHERE email = $1',
        [address],
      )
      if (user && await bcrypt.compare(password, user.password_hash)) {
        return signIn(req, res, user)
      }
    }
    res.status(401).json({ error: 'Email or password is incorrect.' })
  })

  router.get('/session', requireUser, (req, res) => res.json({ user: req.user, today: today() }))

  router.post('/logout', async (req, res) => {
    const token = sessionToken(req)
    if (token) await pool.query('DELETE FROM sessions WHERE token_hash = $1', [hash(token)])
    res.clearCookie(cookieName, cookie).status(204).end()
  })

  return { router, requireUser }
}
