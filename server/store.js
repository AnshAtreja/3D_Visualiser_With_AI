import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'

import { dataDir } from './config.js'

// A small JSON-file database: one file holding the users and their saved
// designs, so the project needs no database server. Writes go to a
// temporary file that then replaces the real one, so a crash can't leave
// half a file, and they run one at a time.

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

// Reads without saving.
export const read = async (fn) => fn(await load())

// Changes the data, then saves it to disk.
export function write(fn) {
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

export const newId = () => crypto.randomUUID()
