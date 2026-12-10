import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'

import { trustProxy } from './config.js'
import { errorHandler, handle } from './middleware.js'
import { resolveProvider } from './providers/index.js'
import { ping, storageName } from './store/index.js'
import authRouter from './routes/auth.js'
import designsRouter from './routes/designs.js'
import imageRouter from './routes/imgAPI.js'
import sharedRouter from './routes/shared.js'
import workspacesRouter from './routes/workspaces.js'

// The Express app, shared by the local server (index.js) and the
// serverless entry for Vercel (api/index.js).
const app = express()
app.disable('x-powered-by')
// Behind Vercel's proxy the visitor's address is in X-Forwarded-For.
app.set('trust proxy', trustProxy())
// Standard security headers (no MIME sniffing, no framing, HSTS and so on).
app.use(helmet())

// Allow every origin by default; set CORS_ORIGIN (comma-separated) to lock it down.
const origins = process.env.CORS_ORIGIN?.split(',').map((o) => o.trim()).filter(Boolean)
app.use(cors(origins?.length ? { origin: origins } : undefined))
// Saved designs carry their images, so requests can be a few megabytes.
app.use(express.json({ limit: '15mb' }))

app.use('/api/img', imageRouter)
app.use('/api/auth', authRouter)
app.use('/api/designs', designsRouter)
app.use('/api/workspaces', workspacesRouter)
app.use('/api/shared', sharedRouter)

// For uptime checks after deploying: is storage reachable, is AI set up?
// A storage problem answers 503 through the error handler.
app.get(
  '/api/health',
  handle(async (req, res) => {
    await ping()
    res.set('Cache-Control', 'no-store')
    res.json({ ok: true, storage: storageName(), ai: Boolean(resolveProvider().provider) })
  }),
)

app.get('/', (req, res) => {
  res.json({ ok: true, service: 'Inkspin API', storage: storageName() })
})

app.use('/api', (req, res) => res.status(404).json({ error: `No API route for ${req.method} ${req.path}.` }))
app.use(errorHandler)

export default app
