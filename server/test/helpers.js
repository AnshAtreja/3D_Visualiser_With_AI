import { once } from 'node:events'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

export const SECRET = 'test-secret-for-inkspin-tests'

// Starts the app on a free port with a clean environment: server/.env is
// not read, so tests never use real keys or touch real data.
export async function startApp(env = {}) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'inkspin-test-'))
  Object.assign(process.env, {
    DOTENV_CONFIG_PATH: path.join(dataDir, 'no-such.env'),
    DATA_DIR: dataDir,
    JWT_SECRET: SECRET,
    SUPABASE_URL: '',
    SUPABASE_SERVICE_ROLE_KEY: '',
    AI_IMAGES_PER_HOUR: '5',
    ...env,
  })
  const { default: app } = await import('../app.js')
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = `http://127.0.0.1:${server.address().port}`

  // Sends a request and returns { status, body, headers }. `ip` sets X-Forwarded-For,
  // which the app trusts from localhost, to act as another visitor.
  async function call(method, url, { token, body, raw, ip } = {}) {
    const headers = {}
    if (token) headers.authorization = `Bearer ${token}`
    if (body !== undefined || raw !== undefined) headers['content-type'] = 'application/json'
    if (ip) headers['x-forwarded-for'] = ip
    const res = await fetch(base + url, { method, headers, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) })
    const text = await res.text()
    return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers }
  }

  async function close() {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
    await fs.rm(dataDir, { recursive: true, force: true })
  }

  return { call, close, dataDir }
}

export const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII='

export const sampleDesign = (overrides = {}) => ({
  name: 'Club tee',
  product: 'tshirt',
  data: {
    color: '#ff3366',
    layers: [
      { id: 'l1', type: 'image', assetId: 'a1', area: 'front', x: 0.5, y: 0.4, scale: 0.6, rotation: 0 },
      { id: 'l2', type: 'text', text: 'Inkspin', area: 'front', x: 0.5, y: 0.8, scale: 0.3, rotation: 0 },
    ],
    assets: { a1: PIXEL },
  },
  thumbnail: PIXEL,
  ...overrides,
})
