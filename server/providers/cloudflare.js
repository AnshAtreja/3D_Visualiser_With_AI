import { ProviderError, sniffMime, throwForResponse } from './util.js'

// Cloudflare Workers AI. Has a free daily allowance.
// https://developers.cloudflare.com/workers-ai/models/flux-1-schnell/
const label = 'Cloudflare Workers AI'

export default {
  id: 'cloudflare',
  label,
  transparentLogos: false,
  isConfigured: () => Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN),

  async generate({ prompt }) {
    const model = process.env.CLOUDFLARE_IMAGE_MODEL || '@cf/black-forest-labs/flux-1-schnell'
    const account = encodeURIComponent(process.env.CLOUDFLARE_ACCOUNT_ID)
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${model}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      // FLUX.1 schnell accepts 1 to 8 steps; 8 gives the cleanest result.
      body: JSON.stringify({ prompt: prompt.slice(0, 2048), steps: 8 }),
    })
    if (!res.ok) await throwForResponse(res, label, 'CLOUDFLARE_API_TOKEN')

    const data = await res.json()
    const image = data?.result?.image ?? data?.image
    if (!image) throw new ProviderError(`${label} returned no image.`)
    return { base64: image, mime: sniffMime(image, 'image/jpeg') }
  },
}
