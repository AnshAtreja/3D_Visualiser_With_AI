import bcrypt from 'bcryptjs'
import express from 'express'
import rateLimit from 'express-rate-limit'

import { TOKEN_LIFETIME } from '../config.js'
import { HttpError, handle, requireUser, signToken } from '../middleware.js'
import { newId, read, write } from '../store.js'
import * as check from '../validate.js'

const router = express.Router()

// Slows down password guessing: 20 tries per 15 minutes per address.
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Wait a few minutes and try again.' },
})

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, createdAt: u.createdAt })
const session = (u) => ({ token: signToken(u.id, TOKEN_LIFETIME), user: publicUser(u) })

router.post(
  '/register',
  limiter,
  handle(async (req, res) => {
    const { name, email, password } = check.account(req.body ?? {}, { needName: true })
    // Passwords are stored only as bcrypt hashes.
    const passwordHash = await bcrypt.hash(password, 10)
    const user = await write((db) => {
      if (db.users.some((u) => u.email === email)) throw new HttpError(409, 'An account with this email already exists. Sign in instead.')
      const created = { id: newId(), name, email, passwordHash, createdAt: new Date().toISOString() }
      db.users.push(created)
      return created
    })
    res.status(201).json(session(user))
  }),
)

router.post(
  '/login',
  limiter,
  handle(async (req, res) => {
    const { email, password } = check.account(req.body ?? {}, { needName: false })
    const user = await read((db) => db.users.find((u) => u.email === email))
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw new HttpError(401, 'Email or password is incorrect.')
    res.json(session(user))
  }),
)

router.get(
  '/me',
  requireUser,
  handle(async (req, res) => {
    const user = await read((db) => db.users.find((u) => u.id === req.user.id))
    if (!user) throw new HttpError(401, 'This account no longer exists. Sign in again.')
    res.json({ user: publicUser(user) })
  }),
)

export default router
