import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

// Settings read from the environment (server/.env locally, project settings
// on a host). Read through functions so changes to .env apply on restart.

// Where accounts and saved designs are kept: one JSON file in this folder.
// Vercel only lets a function write to /tmp, which is wiped now and then.
export const dataDir = () =>
  process.env.DATA_DIR || (process.env.VERCEL ? '/tmp/inkspin-data' : fileURLToPath(new URL('./data', import.meta.url)))

// Without JWT_SECRET the server makes up its own, so sign-ins only last
// until it restarts. Set one on any shared or deployed server.
let fallbackSecret = null
export function jwtSecret() {
  const secret = process.env.JWT_SECRET?.trim()
  if (secret) return secret
  fallbackSecret ??= crypto.randomBytes(32).toString('hex')
  return fallbackSecret
}

// How many proxies sit in front of the server, so the visitor's real address
// comes from X-Forwarded-For. Vercel and Render put one in front (TRUST_PROXY=1).
// Locally, only loopback is trusted.
export const trustProxy = () => {
  const value = process.env.TRUST_PROXY?.trim()
  if (value) return /^\d+$/.test(value) ? Number(value) : value
  return process.env.VERCEL ? 1 : 'loopback'
}

export const TOKEN_LIFETIME = '7d'
// Active designs one workspace may hold (trashed ones don't count).
export const MAX_DESIGNS_PER_WORKSPACE = 50
// Earlier versions kept per design, and how long a trashed design stays before it is deleted.
export const VERSIONS_KEPT = 20
export const TRASH_DAYS = 30

// AI images one signed-in user may ask for per hour (AI_IMAGES_PER_HOUR).
export const aiImagesPerHour = () => Number.parseInt(process.env.AI_IMAGES_PER_HOUR, 10) || 30
export const PRODUCTS = ['tshirt', 'cap', 'mug', 'tote', 'box']
