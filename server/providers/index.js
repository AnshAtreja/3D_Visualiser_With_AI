import cloudflare from './cloudflare.js'
import gemini from './gemini.js'
import openai from './openai.js'
import stability from './stability.js'

// Order matters: with no IMAGE_PROVIDER set, the first one with a key is used.
export const providers = { cloudflare, gemini, openai, stability }

export function resolveProvider() {
  const wanted = process.env.IMAGE_PROVIDER?.trim().toLowerCase()

  if (wanted) {
    const provider = providers[wanted]
    if (!provider) {
      return { provider: null, problem: `IMAGE_PROVIDER "${wanted}" isn't supported. Use one of: ${Object.keys(providers).join(', ')}.` }
    }
    if (!provider.isConfigured()) {
      return { provider: null, problem: `IMAGE_PROVIDER is "${wanted}" but its API key is missing from server/.env.` }
    }
    return { provider }
  }

  const provider = Object.values(providers).find((p) => p.isConfigured())
  return provider ? { provider } : { provider: null, problem: null }
}
