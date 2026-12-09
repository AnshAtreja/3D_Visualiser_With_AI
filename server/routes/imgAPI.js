import express from 'express'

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
  if (!provider) return res.json({ ready: false, provider: null, error: problem ?? undefined })
  res.json({ ready: true, provider: provider.id, label: provider.label })
})

router.post('/generate', async (req, res) => {
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : ''
  const type = req.body?.type === 'full' ? 'full' : 'logo'

  if (!prompt) return res.status(400).json({ error: 'Describe the image you want first.' })
  if (prompt.length > MAX_PROMPT) {
    return res.status(400).json({ error: `Keep the description under ${MAX_PROMPT} characters.` })
  }

  const { provider, problem } = resolveProvider()
  if (!provider) {
    return res.status(503).json({
      error: problem ?? 'AI images aren’t set up yet. Add an API key to server/.env and restart the server.',
    })
  }

  try {
    const fullPrompt = `${prompt}. ${style(type, provider.transparentLogos)}`
    const { base64, mime } = await provider.generate({ prompt: fullPrompt, type })
    res.json({ photo: base64, mime, provider: provider.id })
  } catch (error) {
    if (error instanceof ProviderError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error(`[${provider.label}]`, error)
    res.status(502).json({ error: `${provider.label} couldn’t be reached. Check your connection and try again.` })
  }
})

export default router
