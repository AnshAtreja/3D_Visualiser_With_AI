import express from 'express'
import rateLimit from 'express-rate-limit'

import { aiImagesPerHour } from '../config.js'

import { HttpError, handle, requireUser } from '../middleware.js'
import { resolveProvider } from '../providers/index.js'
import { ProviderError } from '../providers/util.js'

const router = express.Router()
const MAX_PROMPT = 1000

// Extra direction so results work as prints on a product.
const style = (type, transparent) =>
  type === 'full'
    ? 'Seamless all-over fabric print, edge to edge, rich detail. No mockup, no garment, no text unless asked.'
    : `Centered logo emblem for printing on merchandise. Bold flat vector illustration, clean edges, limited palette, isolated on a ${
        transparent ? 'transparent' : 'plain solid white'
      } background. No mockup, no garment, no text unless asked.`

router.get('/status', (req, res) => {
  const { provider, problem } = resolveProvider()
  if (!provider) return res.json({ ready: false, provider: null, needsLogin: true, error: problem ?? undefined })
  res.json({ ready: true, provider: provider.id, label: provider.label, needsLogin: true })
})

// Each signed-in user may ask for a set number of images an hour, so one
// account can't run up the provider bill.
const perUser = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: () => aiImagesPerHour(),
  keyGenerator: (req) => req.user.id,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: () => ({ error: `You can generate ${aiImagesPerHour()} images an hour. Try again later.` }),
})

// Only signed-in users can generate, so a public server can't be used by
// anyone to spend the API key's credits.
router.post(
  '/generate',
  requireUser,
  perUser,
  handle(async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : ''
    const type = req.body?.type === 'full' ? 'full' : 'logo'

    if (!prompt) throw new HttpError(400, 'Describe the image you want first.')
    if (prompt.length > MAX_PROMPT) throw new HttpError(400, `Keep the description under ${MAX_PROMPT} characters.`)

    const { provider, problem } = resolveProvider()
    if (!provider) {
      throw new HttpError(503, problem ?? 'AI images aren’t set up yet. Add an API key to server/.env and restart the server.')
    }

    try {
      const { base64, mime } = await provider.generate({ prompt: `${prompt}. ${style(type, provider.transparentLogos)}`, type })
      res.json({ photo: base64, mime, provider: provider.id })
    } catch (error) {
      if (error instanceof ProviderError) throw new HttpError(error.status, error.message)
      console.error(`[${provider.label}]`, error)
      throw new HttpError(502, `${provider.label} couldn’t be reached. Check your connection and try again.`)
    }
  }),
)

export default router
