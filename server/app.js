import 'dotenv/config'
import express from 'express'
import cors from 'cors'

import { errorHandler } from './middleware.js'
import { usingSupabase } from './store/index.js'
import authRouter from './routes/auth.js'
import designsRouter from './routes/designs.js'
import imageRouter from './routes/imgAPI.js'

// The Express app, shared by the local server (index.js) and the
// serverless entry for Vercel (api/index.js).
const app = express()
app.disable('x-powered-by')
// Behind Vercel's proxy the visitor's address is in X-Forwarded-For.
app.set('trust proxy', process.env.VERCEL ? 1 : 'loopback')

// Allow every origin by default; set CORS_ORIGIN (comma-separated) to lock it down.
const origins = process.env.CORS_ORIGIN?.split(',').map((o) => o.trim()).filter(Boolean)
app.use(cors(origins?.length ? { origin: origins } : undefined))
// Saved designs carry their images, so requests can be a few megabytes.
app.use(express.json({ limit: '15mb' }))

app.use('/api/img', imageRouter)
app.use('/api/auth', authRouter)
app.use('/api/designs', designsRouter)

app.get('/', (req, res) => {
  res.json({ ok: true, service: 'Inkspin API', storage: usingSupabase() ? 'supabase' : 'json-file' })
})

app.use('/api', (req, res) => res.status(404).json({ error: `No API route for ${req.method} ${req.path}.` }))
app.use(errorHandler)

export default app
