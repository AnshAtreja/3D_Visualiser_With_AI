import { throwForResponse } from './util.js'

// Stability AI, the company behind ClipDrop's text-to-image. Paid credits.
// https://platform.stability.ai/docs/api-reference
const label = 'Stability AI'

export default {
  id: 'stability',
  label,
  transparentLogos: false,
  isConfigured: () => Boolean(process.env.STABILITY_API_KEY),

  async generate({ prompt }) {
    const endpoint =
      process.env.STABILITY_ENDPOINT || 'https://api.stability.ai/v2beta/stable-image/generate/core'

    const form = new FormData()
    form.append('prompt', prompt)
    form.append('aspect_ratio', '1:1')
    form.append('output_format', 'png')

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.STABILITY_API_KEY}`,
        Accept: 'image/*',
      },
      body: form,
    })
    if (!res.ok) await throwForResponse(res, label, 'STABILITY_API_KEY')

    const buffer = Buffer.from(await res.arrayBuffer())
    return { base64: buffer.toString('base64'), mime: res.headers.get('content-type') || 'image/png' }
  },
}
