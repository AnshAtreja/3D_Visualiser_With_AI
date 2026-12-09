import { ProviderError, sniffMime, throwForResponse } from './util.js'

// OpenAI Images API. Paid; can return logos with a transparent background.
// https://platform.openai.com/docs/api-reference/images/create
const label = 'OpenAI'

export default {
  id: 'openai',
  label,
  transparentLogos: true,
  isConfigured: () => Boolean(process.env.OPENAI_API_KEY),

  async generate({ prompt, type }) {
    const model = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-1'
    const isGptImage = model.startsWith('gpt-image')

    const body = isGptImage
      ? {
          model,
          prompt,
          size: '1024x1024',
          quality: process.env.OPENAI_IMAGE_QUALITY || 'medium',
          background: type === 'logo' ? 'transparent' : 'opaque',
          output_format: 'png',
        }
      : { model, prompt, size: '1024x1024', response_format: 'b64_json' }

    const res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
    if (!res.ok) await throwForResponse(res, label, 'OPENAI_API_KEY')

    const data = await res.json()
    const image = data?.data?.[0]?.b64_json
    if (!image) throw new ProviderError(`${label} returned no image.`)
    return { base64: image, mime: sniffMime(image) }
  },
}
