import pg from 'pg'

import { SCHEMA, SCHEMA_LOCK_ID } from '../db/schema.js'

// PostgreSQL storage for users and designs, through the DATABASE_URL connection
// string. Any PostgreSQL 13+ works: a local install, Docker, or a hosted
// service such as Neon, Railway or RDS. Put ?sslmode=require in the URL when the
// host needs TLS.
//
// The tables are created by db/schema.js. Every query here is parameterised,
// so user input never becomes part of the SQL text.

const { Pool } = pg

let pool = null
let schemaReady = null

const url = () => process.env.DATABASE_URL.trim()

function db() {
  if (!pool) {
    pool = new Pool({
      connectionString: url(),
      // Small on purpose: on serverless hosts every instance keeps its own pool.
      max: Number(process.env.DB_POOL_SIZE) || 5,
      connectionTimeoutMillis: 5000,
    })
    // An idle connection that breaks is dropped; the next query opens a new one.
    pool.on('error', () => {})
  }
  return pool
}

// Shows the host and database name without the password.
export const label = () => {
  const { hostname, port, pathname } = new URL(url())
  return `PostgreSQL (${hostname}${port ? `:${port}` : ''}${pathname})`
}

// Errors from the database, marked so the error handler can explain them.
function storageError(err) {
  err.storage = true
  return err
}

// Creates the tables once per process. If that fails, the next request tries again.
function ensureSchema() {
  schemaReady ??= (async () => {
    const client = await db().connect()
    try {
      await client.query('begin')
      await client.query('select pg_advisory_xact_lock($1)', [SCHEMA_LOCK_ID])
      await client.query(SCHEMA)
      await client.query('commit')
    } catch (err) {
      await client.query('rollback').catch(() => {})
      throw err
    } finally {
      client.release()
    }
  })().catch((err) => {
    schemaReady = null
    throw storageError(err)
  })
  return schemaReady
}

async function query(text, params = []) {
  await ensureSchema()
  try {
    return await db().query(text, params)
  } catch (err) {
    throw storageError(err)
  }
}

const iso = (value) => (value instanceof Date ? value.toISOString() : value)
const toUser = (r) => r && { id: r.id, name: r.name, email: r.email, passwordHash: r.password_hash, createdAt: iso(r.created_at) }
const toDesign = (r) =>
  r && {
    id: r.id,
    userId: r.user_id,
    name: r.name,
    product: r.product,
    data: r.data,
    thumbnail: r.thumbnail,
    shareId: r.share_id ?? null,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  }

// Every column except the design data, which can be megabytes of images.
const SUMMARY = 'id, user_id, name, product, thumbnail, share_id, created_at, updated_at'

export async function findUserByEmail(email) {
  const { rows } = await query('select * from users where email = $1', [email])
  return toUser(rows[0])
}

export async function findUserById(id) {
  const { rows } = await query('select * from users where id = $1', [id])
  return toUser(rows[0])
}

// Returns null when the email is already taken (unique violation 23505).
export async function createUser({ name, email, passwordHash }) {
  try {
    const { rows } = await query('insert into users (name, email, password_hash) values ($1, $2, $3) returning *', [name, email, passwordHash])
    return toUser(rows[0])
  } catch (err) {
    if (err.code === '23505') return null
    throw err
  }
}

export async function listDesigns(userId) {
  const { rows } = await query(`select ${SUMMARY} from designs where user_id = $1 order by updated_at desc`, [userId])
  return rows.map(toDesign)
}

export async function countDesigns(userId) {
  const { rows } = await query('select count(*)::int as n from designs where user_id = $1', [userId])
  return rows[0].n
}

export async function createDesign({ userId, name, product, data, thumbnail }) {
  const { rows } = await query(
    'insert into designs (user_id, name, product, data, thumbnail) values ($1, $2, $3, $4, $5) returning *',
    [userId, name, product, JSON.stringify(data), thumbnail],
  )
  return toDesign(rows[0])
}

export async function getDesign(id, userId) {
  const { rows } = await query('select * from designs where id = $1 and user_id = $2', [id, userId])
  return toDesign(rows[0])
}

// Only these columns can be changed; the names come from this list, never from the request.
const EDITABLE = ['name', 'data', 'thumbnail']

export async function updateDesign(id, userId, changes) {
  const params = [id, userId]
  const sets = []
  for (const key of EDITABLE) {
    if (changes[key] === undefined) continue
    params.push(key === 'data' ? JSON.stringify(changes[key]) : changes[key])
    sets.push(`${key} = $${params.length}`)
  }
  sets.push('updated_at = now()')
  const { rows } = await query(`update designs set ${sets.join(', ')} where id = $1 and user_id = $2 returning *`, params)
  return toDesign(rows[0])
}

// Sets or clears (null) the id of a design's public share link.
export async function setShareId(id, userId, shareId) {
  const { rows } = await query('update designs set share_id = $3 where id = $1 and user_id = $2 returning *', [id, userId, shareId])
  return toDesign(rows[0])
}

export async function getSharedDesign(shareId) {
  const { rows } = await query('select * from designs where share_id = $1', [shareId])
  return toDesign(rows[0])
}

export async function updatePassword(id, passwordHash) {
  const { rowCount } = await query('update users set password_hash = $2 where id = $1', [id, passwordHash])
  return rowCount > 0
}

// The designs table deletes a user's designs with them (on delete cascade).
export async function deleteUser(id) {
  const { rowCount } = await query('delete from users where id = $1', [id])
  return rowCount > 0
}

export async function deleteDesign(id, userId) {
  const { rowCount } = await query('delete from designs where id = $1 and user_id = $2', [id, userId])
  return rowCount > 0
}

// For the health check: throws if the database can't be reached.
export async function ping() {
  await query('select 1')
  return true
}

// Ends the connections, so a script or test can exit.
export async function close() {
  if (!pool) return
  const old = pool
  pool = null
  schemaReady = null
  await old.end()
}
