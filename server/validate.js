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
