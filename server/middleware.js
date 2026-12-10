import jwt from 'jsonwebtoken'

import { jwtSecret } from './config.js'

// An error whose message is safe to show in the app.
export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

// Express 4 doesn't catch errors from async handlers; this passes them on.
export const handle = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

export const signToken = (userId, expiresIn) => jwt.sign({}, jwtSecret(), { subject: userId, expiresIn, algorithm: 'HS256' })

// Sets req.user = { id } from a valid "Authorization: Bearer <token>".
export function requireUser(req, res, next) {
  const [scheme, token] = (req.get('authorization') ?? '').split(' ')
  if (scheme?.toLowerCase() !== 'bearer' || !token) return next(new HttpError(401, 'Sign in first.'))
  try {
    const { sub } = jwt.verify(token, jwtSecret(), { algorithms: ['HS256'] })
    req.user = { id: sub }
    next()
  } catch {
    next(new HttpError(401, 'Your sign-in has expired. Sign in again.'))
  }
}

// Turns any error into a JSON answer the app can show.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message })
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That design is too large to save. Use smaller images.' })
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'The request body isn’t valid JSON.' })
  console.error(`[${req.method} ${req.originalUrl}]`, err)
  res.status(500).json({ error: 'Something went wrong on the server.' })
}
