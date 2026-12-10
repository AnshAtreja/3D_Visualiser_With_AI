import bcrypt from 'bcryptjs'
import express from 'express'
import rateLimit from 'express-rate-limit'

import { handOverWorkspaces } from '../access.js'
import { TOKEN_LIFETIME } from '../config.js'
import { HttpError, handle, requireUser, signToken } from '../middleware.js'
import * as store from '../store/index.js'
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
    const user = await store.createUser({ name, email, passwordHash: await bcrypt.hash(password, 10) })
    if (!user) throw new HttpError(409, 'An account with this email already exists. Sign in instead.')
    res.status(201).json(session(user))
  }),
)

router.post(
  '/login',
  limiter,
  handle(async (req, res) => {
    const { email, password } = check.account(req.body ?? {}, { needName: false })
    const user = await store.findUserByEmail(email)
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw new HttpError(401, 'Email or password is incorrect.')
    res.json(session(user))
  }),
)

async function currentUser(req) {
  const user = check.isUuid(req.user.id) ? await store.findUserById(req.user.id) : null
  if (!user) throw new HttpError(401, 'This account no longer exists. Sign in again.')
  return user
}

// Not 401: the app treats 401 as "signed out".
async function confirmPassword(user, password, message) {
  if (typeof password !== 'string' || !(await bcrypt.compare(password, user.passwordHash))) throw new HttpError(400, message)
}

router.get(
  '/me',
  requireUser,
  handle(async (req, res) => {
    res.json({ user: publicUser(await currentUser(req)) })
  }),
)

router.put(
  '/password',
  requireUser,
  limiter,
  handle(async (req, res) => {
    const { currentPassword, newPassword } = req.body ?? {}
    const user = await currentUser(req)
    await confirmPassword(user, currentPassword, 'Your current password is incorrect.')
    const password = check.checkPassword(newPassword)
    if (password === currentPassword) throw new HttpError(400, 'Choose a new password that differs from the current one.')
    await store.updatePassword(user.id, await bcrypt.hash(password, 10))
    res.status(204).end()
  }),
)

// Deletes the account and its personal designs, after the password is confirmed.
// Shared workspaces it owned are handed to another member first.
router.delete(
  '/me',
  requireUser,
  limiter,
  handle(async (req, res) => {
    const user = await currentUser(req)
    await confirmPassword(user, req.body?.password, 'That password is incorrect, so the account was kept.')
    await handOverWorkspaces(user.id)
    await store.deleteUser(user.id)
    res.status(204).end()
  }),
)

export default router
