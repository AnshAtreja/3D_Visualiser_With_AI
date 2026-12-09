// Same-origin by default (Vite proxies /api to the server in development).
// Set VITE_API_URL when the client and server live on different hosts.
const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

const UNREACHABLE =
  "Can't reach the image server. Start it from the server folder with npm run dev, then try again."

async function request(path, options) {
  let response
  try {
    response = await fetch(`${API_BASE}${path}`, options)
  } catch {
    throw new Error(UNREACHABLE)
  }

  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(data?.error || UNREACHABLE)
  }
  return data
}

export const getAIStatus = () => request('/api/img/status')

export async function generateImage({ prompt, type }) {
  const data = await request('/api/img/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, type }),
  })
  return `data:${data.mime || 'image/png'};base64,${data.photo}`
}
