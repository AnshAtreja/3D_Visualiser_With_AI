import { ProviderError, throwForResponse } from './util.js'

// Google Gemini image generation through the Gemini API (AI Studio key).
// https://ai.google.dev/gemini-api/docs/image-generation
const label = 'Google Gemini'

export default {
  id: 'gemini',
  label,
  transparentLogos: false,
  isConfigured: () => Boolean(process.env.GEMINI_API_KEY),

  async generate({ prompt }) {
    const model = process.env.GEMINI_IMAGE_MODEL || 'gemini-2.5-flash-image'
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'x-goog-api-key': process.env.GEMINI_API_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ['IMAGE'] },
        }),
      },
    )
    if (!res.ok) await throwForResponse(res, label, 'GEMINI_API_KEY')

    const data = await res.json()
    const parts = data?.candidates?.[0]?.content?.parts ?? []
    const inline = parts.find((part) => part.inlineData || part.inline_data)
    const image = inline?.inlineData ?? inline?.inline_data
    if (!image?.data) {
      const reason = data?.promptFeedback?.blockReason || data?.candidates?.[0]?.finishReason
      throw new ProviderError(
        reason ? `${label} didn't make an image (${reason}). Try rewording the description.` : `${label} returned no image.`,
        400,
      )
    }
    return { base64: image.data, mime: image.mimeType || image.mime_type || 'image/png' }
  },
}
