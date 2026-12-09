// Errors whose message is safe to show in the app (never includes keys).
export class ProviderError extends Error {
  constructor(message, status = 502) {
    super(message)
    this.name = 'ProviderError'
    this.status = status
  }
}

const readDetail = async (res) => {
  const text = await res.text().catch(() => '')
  try {
    const json = JSON.parse(text)
    const detail =
      json?.error?.message ??
      json?.errors?.[0]?.message ??
      (Array.isArray(json?.errors) ? json.errors.join(', ') : null) ??
      json?.message ??
      json?.name ??
      text
    return String(detail)
  } catch {
    return text
  }
}

// Turns a failed HTTP response from an image service into a clear message.
export async function throwForResponse(res, label, keyEnv) {
  const detail = (await readDetail(res)).replace(/\s+/g, ' ').trim().slice(0, 300)
  console.error(`[${label}] HTTP ${res.status}: ${detail}`)

  if (res.status === 401 || res.status === 403) {
    throw new ProviderError(`${label} rejected the API key. Check ${keyEnv} in server/.env.`, 502)
  }
  if (res.status === 402 || res.status === 429) {
    throw new ProviderError(`${label} says the quota or rate limit is used up. Wait a minute or check your plan.`, 429)
  }
  if (res.status >= 400 && res.status < 500) {
    throw new ProviderError(`${label} refused the request: ${detail || res.statusText}`, 400)
  }
  throw new ProviderError(`${label} had a problem (HTTP ${res.status}). Try again in a moment.`, 502)
}

// Works out the image type from the first bytes of base64 data.
export function sniffMime(base64, fallback = 'image/png') {
  if (base64.startsWith('iVBOR')) return 'image/png'
  if (base64.startsWith('/9j/')) return 'image/jpeg'
  if (base64.startsWith('UklGR')) return 'image/webp'
  return fallback
}
