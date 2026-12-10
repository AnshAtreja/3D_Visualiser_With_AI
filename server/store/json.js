import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'

import { dataDir } from '../config.js'

// Local storage: one JSON file holding the users and their designs, so the
// server runs with no database. Writes run one at a time and go to a
// temporary file that then replaces the real one, so a crash can't leave
// half a file.

let cache = null
let queue = Promise.resolve()

const file = () => path.join(dataDir(), 'db.json')

async function load() {
  if (cache) return cache
  try {
    cache = JSON.parse(await fs.readFile(file(), 'utf8'))
  } catch (err) {
    if (err.code !== 'ENOENT') throw err
    cache = {}
  }
  cache.users ??= []
  cache.designs ??= []
  return cache
}

const read = async (fn) => fn(await load())

function write(fn) {
  const run = queue.then(async () => {
    const db = await load()
    const result = await fn(db)
    await fs.mkdir(dataDir(), { recursive: true })
    const temp = `${file()}.${process.pid}.tmp`
    await fs.writeFile(temp, JSON.stringify(db))
    await fs.rename(temp, file())
    return result
  })
  queue = run.catch(() => {})
  return run
}

const now = () => new Date().toISOString()
const withoutData = ({ data, ...summary }) => summary // eslint-disable-line no-unused-vars

export const label = () => `JSON file in ${dataDir()}`

export const findUserByEmail = (email) => read((db) => db.users.find((u) => u.email === email) ?? null)
export const findUserById = (id) => read((db) => db.users.find((u) => u.id === id) ?? null)

// Returns null when the email is already taken.
export const createUser = ({ name, email, passwordHash }) =>
  write((db) => {
    if (db.users.some((u) => u.email === email)) return null
    const user = { id: crypto.randomUUID(), name, email, passwordHash, createdAt: now() }
    db.users.push(user)
    return user
  })

export const listDesigns = (userId) =>
  read((db) =>
    db.designs
      .filter((d) => d.userId === userId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(withoutData),
  )

export const countDesigns = (userId) => read((db) => db.designs.filter((d) => d.userId === userId).length)

export const createDesign = (design) =>
  write((db) => {
    const saved = { id: crypto.randomUUID(), ...design, createdAt: now(), updatedAt: now() }
    db.designs.push(saved)
    return saved
  })

export const getDesign = (id, userId) => read((db) => db.designs.find((d) => d.id === id && d.userId === userId) ?? null)

export const updateDesign = (id, userId, changes) =>
  write((db) => {
    const design = db.designs.find((d) => d.id === id && d.userId === userId)
    return design ? Object.assign(design, changes, { updatedAt: now() }) : null
  })

// Sets or clears (null) the id of a design's public share link.
export const setShareId = (id, userId, shareId) =>
  write((db) => {
    const design = db.designs.find((d) => d.id === id && d.userId === userId)
    if (design) design.shareId = shareId
    return design ?? null
  })

export const getSharedDesign = (shareId) => read((db) => db.designs.find((d) => d.shareId === shareId) ?? null)

export const updatePassword = (id, passwordHash) =>
  write((db) => {
    const user = db.users.find((u) => u.id === id)
    if (user) user.passwordHash = passwordHash
    return Boolean(user)
  })

// Deletes the user and every design they saved.
export const deleteUser = (id) =>
  write((db) => {
    const count = db.users.length
    db.users = db.users.filter((u) => u.id !== id)
    db.designs = db.designs.filter((d) => d.userId !== id)
    return db.users.length < count
  })

// For the health check: throws if the file can't be read.
export const ping = () => read(() => true)

export const deleteDesign = (id, userId) =>
  write((db) => {
    const index = db.designs.findIndex((d) => d.id === id && d.userId === userId)
    if (index < 0) return false
    db.designs.splice(index, 1)
    return true
  })
