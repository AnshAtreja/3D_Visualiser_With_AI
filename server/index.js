import 'dotenv/config'
import express from 'express'
import cors from 'cors'

import imageRouter from './routes/imgAPI.js'
import { resolveProvider } from './providers/index.js'

const app = express()
const PORT = Number(process.env.PORT) || 8080

// Allow every origin by default; set CORS_ORIGIN (comma-separated) to lock it down.
const origins = process.env.CORS_ORIGIN?.split(',').map((o) => o.trim()).filter(Boolean)
app.use(cors(origins?.length ? { origin: origins } : undefined))
app.use(express.json({ limit: '1mb' }))

app.use('/api/img', imageRouter)

app.get('/', (req, res) => {
  res.json({ ok: true, service: '3D Visualizer image API' })
})

app.listen(PORT, () => {
  const { provider, problem } = resolveProvider()
  console.log(`Image API listening on http://localhost:${PORT}`)
  if (provider) console.log(`Generating images with ${provider.label}`)
  else console.warn(problem ?? 'No image service configured yet: copy .env.example to .env and add a key.')
})
