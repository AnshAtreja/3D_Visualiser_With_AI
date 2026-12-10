import { PRODUCTS } from './config.js'
import { HttpError } from './middleware.js'

export const isUuid = (value) => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)

const fail = (message) => {
  throw new HttpError(400, message)
}

const text = (value, max, label) => {
  if (typeof value !== 'string' || !value.trim()) fail(`${label} can’t be empty.`)
  if (value.trim().length > max) fail(`${label} can be at most ${max} characters.`)
  return value.trim()
}

export function account({ name, email, password }, { needName }) {
  const cleanEmail = text(email, 254, 'Email').toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) fail('Enter a valid email address.')
  return { name: needName ? text(name, 60, 'Name') : undefined, email: cleanEmail, password: checkPassword(password) }
}

export function checkPassword(password) {
  if (typeof password !== 'string' || password.length < 8) fail('Use a password of at least 8 characters.')
  if (password.length > 128) fail('Use a password of at most 128 characters.')
  return password
}

export const designName = (value) => text(value, 80, 'Design name')

export function product(value) {
  if (!PRODUCTS.includes(value)) fail(`Product must be one of: ${PRODUCTS.join(', ')}.`)
  return value
}

// A design as the app keeps it: colour, layers, an optional all-over
// pattern, and the images it uses as data URLs.
export function designData(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail('Design data is missing.')
  if (typeof data.color !== 'string' || !/^#[0-9a-fA-F]{3,8}$/.test(data.color)) fail('Design colour must be a hex colour.')
  if (!Array.isArray(data.layers) || data.layers.length > 60) fail('A design has a list of at most 60 layers.')
  if (data.layers.some((l) => !l || (l.type !== 'image' && l.type !== 'text'))) fail('Each layer must be an image or text.')
  const assets = data.assets ?? {}
  if (typeof assets !== 'object' || Object.values(assets).some((src) => typeof src !== 'string' || !src.startsWith('data:image/'))) {
    fail('Design images must be data URLs.')
  }
  return { color: data.color, layers: data.layers, pattern: data.pattern ?? null, assets }
}

export function thumbnail(value) {
  if (value == null) return null
  if (typeof value !== 'string' || !value.startsWith('data:image/') || value.length > 300_000) fail('The preview image isn’t valid.')
  return value
}

export const workspaceName = (value) => text(value, 60, 'Workspace name')

export const email = (value) => {
  const clean = text(value, 254, 'Email').toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) fail('Enter a valid email address.')
  return clean
}

export function role(value) {
  if (!['owner', 'editor', 'viewer'].includes(value)) fail('Role must be owner, editor or viewer.')
  return value
}

// How many days a share link lasts, or null for no end date.
export function shareDays(value) {
  if (value == null) return null
  if (!Number.isInteger(value) || value < 1 || value > 365) fail('A share link can last from 1 to 365 days, or forever.')
  return value
}

export const commentBody = (value) => text(value, 1000, 'Comment')

const list = (value, max, label, check) => {
  if (value === undefined) return undefined
  if (!Array.isArray(value) || value.length > max) fail(`${label} can have at most ${max} entries.`)
  return value.map(check)
}

// A brand kit: a name, colours and fonts the workspace reuses, and an optional logo.
// Only the fields sent are checked and returned, so the same function serves
// create and update.
export function brandKit(body, { partial = false } = {}) {
  const out = {}
  if (body.name !== undefined || !partial) out.name = text(body.name, 60, 'Brand kit name')
  out.colors = list(body.colors ?? (partial ? undefined : []), 12, 'Colours', (c) => {
    if (typeof c !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(c)) fail('Brand colours must be hex colours like #1f6feb.')
    return c.toLowerCase()
  })
  out.fonts = list(body.fonts ?? (partial ? undefined : []), 8, 'Fonts', (f) => text(f, 60, 'A font name'))
  if (body.logo !== undefined) {
    if (body.logo !== null && (typeof body.logo !== 'string' || !body.logo.startsWith('data:image/') || body.logo.length > 500_000)) {
      fail('The logo must be an image under about 350 KB.')
    }
    out.logo = body.logo
  }
  for (const key of Object.keys(out)) if (out[key] === undefined) delete out[key]
  return out
}
