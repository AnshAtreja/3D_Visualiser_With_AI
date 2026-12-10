import pg from 'pg'

import { SCHEMA, SCHEMA_LOCK_ID } from '../db/schema.js'

// PostgreSQL storage, through the DATABASE_URL connection string. Any
// PostgreSQL 13+ works: a local install, Docker, or a hosted service such as
// Neon, Railway or RDS. Put ?sslmode=require in the URL when the host needs TLS.
//
// The tables are created and upgraded by db/schema.js. Every query here is
// parameterised, so user input never becomes part of the SQL text. The
// functions mirror store/json.js, so the routes don't know which one is used.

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

// Creates or upgrades the tables once per process. If that fails, the next request tries again.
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

const iso = (value) => (value instanceof Date ? value.toISOString() : value ?? null)

const toUser = (r) => r && { id: r.id, name: r.name, email: r.email, passwordHash: r.password_hash, createdAt: iso(r.created_at) }

const toWorkspace = (r) => r && { id: r.id, name: r.name, personal: r.personal, ownerId: r.owner_id ?? null, createdAt: iso(r.created_at) }

const toDesign = (r) =>
  r && {
    id: r.id,
    workspaceId: r.workspace_id,
    createdBy: r.created_by ?? null,
    name: r.name,
    product: r.product,
    data: r.data,
    thumbnail: r.thumbnail,
    isTemplate: r.is_template,
    deletedAt: iso(r.deleted_at),
    shareId: r.share_id ?? null,
    shareExpiresAt: iso(r.share_expires_at),
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  }

// Every design column except the data, which can be megabytes of images.
const SUMMARY = `id, workspace_id, created_by, name, product, thumbnail, is_template, deleted_at,
  share_id, share_expires_at, created_at, updated_at`

// ---- users -----------------------------------------------------------------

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

export async function updatePassword(id, passwordHash) {
  const { rowCount } = await query('update users set password_hash = $2 where id = $1', [id, passwordHash])
  return rowCount > 0
}

// Deletes the user; their personal workspace and its designs go with them
// (cascade). Designs they created in shared workspaces stay, with no creator.
export async function deleteUser(id) {
  const { rowCount } = await query('delete from users where id = $1', [id])
  return rowCount > 0
}

// ---- workspaces ------------------------------------------------------------

// Returns the user's personal workspace, creating it (and its membership) if needed.
export async function ensurePersonalWorkspace(userId) {
  await query(
    `insert into workspaces (name, personal, owner_id) values ('My designs', true, $1)
     on conflict (owner_id) where personal do nothing`,
    [userId],
  )
  const { rows } = await query('select * from workspaces where personal and owner_id = $1', [userId])
  const workspace = toWorkspace(rows[0])
  await query("insert into workspace_members (workspace_id, user_id, role) values ($1, $2, 'owner') on conflict do nothing", [workspace.id, userId])
  return workspace
}

export async function getWorkspace(id) {
  const { rows } = await query('select * from workspaces where id = $1', [id])
  return toWorkspace(rows[0])
}

// Every workspace the user belongs to, with their role in each.
export async function listWorkspacesFor(userId) {
  const { rows } = await query(
    `select w.id, w.name, w.personal, m.role from workspace_members m
       join workspaces w on w.id = m.workspace_id
      where m.user_id = $1
      order by w.personal desc, w.name`,
    [userId],
  )
  return rows
}

export async function createWorkspace({ name }) {
  const { rows } = await query('insert into workspaces (name) values ($1) returning *', [name])
  return toWorkspace(rows[0])
}

export async function renameWorkspace(id, name) {
  const { rows } = await query('update workspaces set name = $2 where id = $1 returning *', [id, name])
  return toWorkspace(rows[0]) ?? null
}

export async function deleteWorkspace(id) {
  const { rowCount } = await query('delete from workspaces where id = $1', [id])
  return rowCount > 0
}

export async function getRole(workspaceId, userId) {
  const { rows } = await query('select role from workspace_members where workspace_id = $1 and user_id = $2', [workspaceId, userId])
  return rows[0]?.role ?? null
}

// Members with their names and emails, owners first, then by name.
export async function listMembers(workspaceId) {
  const { rows } = await query(
    `select m.user_id, m.role, u.name, u.email from workspace_members m
       left join users u on u.id = m.user_id
      where m.workspace_id = $1
      order by array_position(array['owner','editor','viewer'], m.role), coalesce(u.name, '')`,
    [workspaceId],
  )
  return rows.map((r) => ({ userId: r.user_id, name: r.name ?? 'Former member', email: r.email ?? null, role: r.role }))
}

export async function setMember({ workspaceId, userId, role }) {
  await query(
    `insert into workspace_members (workspace_id, user_id, role) values ($1, $2, $3)
     on conflict (workspace_id, user_id) do update set role = excluded.role`,
    [workspaceId, userId, role],
  )
  return true
}

export async function removeMember(workspaceId, userId) {
  const { rowCount } = await query('delete from workspace_members where workspace_id = $1 and user_id = $2', [workspaceId, userId])
  return rowCount > 0
}

// ---- designs ---------------------------------------------------------------

export async function getDesign(id) {
  const { rows } = await query('select * from designs where id = $1', [id])
  return toDesign(rows[0])
}

// view: 'active' (not templates, not in the trash), 'templates' or 'trash'.
export async function listDesigns(workspaceId, view) {
  const condition = {
    active: 'deleted_at is null and is_template = false',
    templates: 'deleted_at is null and is_template = true',
    trash: 'deleted_at is not null',
  }[view]
  const { rows } = await query(
    `select ${SUMMARY} from designs where workspace_id = $1 and ${condition}
      order by ${view === 'trash' ? 'deleted_at desc' : 'updated_at desc'}`,
    [workspaceId],
  )
  return rows.map(toDesign)
}

export async function countActiveDesigns(workspaceId) {
  const { rows } = await query('select count(*)::int as n from designs where workspace_id = $1 and deleted_at is null', [workspaceId])
  return rows[0].n
}

export async function createDesign({ workspaceId, createdBy, name, product, data, thumbnail, isTemplate = false }) {
  const { rows } = await query(
    `insert into designs (workspace_id, created_by, name, product, data, thumbnail, is_template)
     values ($1, $2, $3, $4, $5, $6, $7) returning *`,
    [workspaceId, createdBy, name, product, JSON.stringify(data), thumbnail, isTemplate],
  )
  return toDesign(rows[0])
}

// Only these columns can be changed; the names come from this list, never from the request.
const DESIGN_FIELDS = { name: 'name', data: 'data', thumbnail: 'thumbnail', isTemplate: 'is_template' }

export async function updateDesign(id, changes) {
  const params = [id]
  const sets = []
  for (const [key, column] of Object.entries(DESIGN_FIELDS)) {
    if (changes[key] === undefined) continue
    params.push(key === 'data' ? JSON.stringify(changes[key]) : changes[key])
    sets.push(`${column} = $${params.length}`)
  }
  sets.push('updated_at = now()')
  const { rows } = await query(`update designs set ${sets.join(', ')} where id = $1 returning *`, params)
  return toDesign(rows[0]) ?? null
}

// Moves a design to the trash (a date) or takes it out (null).
export async function setDeletedAt(id, deletedAt) {
  const { rows } = await query('update designs set deleted_at = $2 where id = $1 returning *', [id, deletedAt])
  return toDesign(rows[0]) ?? null
}

export async function purgeDesign(id) {
  const { rowCount } = await query('delete from designs where id = $1', [id])
  return rowCount > 0
}

// Deletes the workspace's trashed designs that were trashed before the cutoff.
export async function purgeTrash(workspaceId, cutoff) {
  const { rowCount } = await query('delete from designs where workspace_id = $1 and deleted_at < $2', [workspaceId, cutoff])
  return rowCount
}

// Sets the share link and its expiry (both null to turn sharing off).
export async function setShare(id, { shareId, expiresAt }) {
  const { rows } = await query('update designs set share_id = $2, share_expires_at = $3 where id = $1 returning *', [id, shareId, expiresAt])
  return toDesign(rows[0]) ?? null
}

export async function getSharedDesign(shareId) {
  const { rows } = await query('select * from designs where share_id = $1 and deleted_at is null', [shareId])
  return toDesign(rows[0])
}

// ---- versions --------------------------------------------------------------

export async function addVersion(design) {
  const { rows } = await query(
    `insert into design_versions (design_id, name, product, data, thumbnail) values ($1, $2, $3, $4, $5) returning *`,
    [design.id, design.name, design.product, JSON.stringify(design.data), design.thumbnail],
  )
  return toVersion(rows[0])
}

const toVersion = (r) => r && { id: r.id, designId: r.design_id, name: r.name, product: r.product, data: r.data, thumbnail: r.thumbnail, createdAt: iso(r.created_at) }

export async function listVersions(designId) {
  const { rows } = await query(
    'select id, design_id, name, product, thumbnail, created_at from design_versions where design_id = $1 order by created_at desc',
    [designId],
  )
  return rows.map((r) => ({ id: r.id, designId: r.design_id, name: r.name, product: r.product, thumbnail: r.thumbnail, createdAt: iso(r.created_at) }))
}

export async function getVersion(id) {
  const { rows } = await query('select * from design_versions where id = $1', [id])
  return toVersion(rows[0]) ?? null
}

// Keeps the newest `keep` versions of a design and deletes the rest.
export async function pruneVersions(designId, keep) {
  const { rowCount } = await query(
    `delete from design_versions where design_id = $1 and id not in
       (select id from design_versions where design_id = $1 order by created_at desc limit $2)`,
    [designId, keep],
  )
  return rowCount
}

// ---- brand kits ------------------------------------------------------------

const toKit = (r) =>
  r && {
  id: r.id,
  workspaceId: r.workspace_id,
  name: r.name,
  colors: r.colors,
  fonts: r.fonts,
  logo: r.logo ?? null,
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at),
}

export async function listBrandKits(workspaceId) {
  const { rows } = await query(
    `select id, workspace_id, name, colors, fonts, created_at, updated_at, logo is not null as has_logo
       from brand_kits where workspace_id = $1 order by name`,
    [workspaceId],
  )
  return rows.map((r) => ({ id: r.id, workspaceId: r.workspace_id, name: r.name, colors: r.colors, fonts: r.fonts, hasLogo: r.has_logo, createdAt: iso(r.created_at), updatedAt: iso(r.updated_at) }))
}

export async function getBrandKit(id) {
  const { rows } = await query('select * from brand_kits where id = $1', [id])
  return toKit(rows[0]) ?? null
}

export async function createBrandKit({ workspaceId, name, colors, fonts, logo }) {
  const { rows } = await query(
    'insert into brand_kits (workspace_id, name, colors, fonts, logo) values ($1, $2, $3, $4, $5) returning *',
    [workspaceId, name, JSON.stringify(colors), JSON.stringify(fonts), logo],
  )
  return toKit(rows[0])
}

const KIT_FIELDS = { name: 'name', colors: 'colors', fonts: 'fonts', logo: 'logo' }

export async function updateBrandKit(id, changes) {
  const params = [id]
  const sets = []
  for (const [key, column] of Object.entries(KIT_FIELDS)) {
    if (changes[key] === undefined) continue
    params.push(key === 'colors' || key === 'fonts' ? JSON.stringify(changes[key]) : changes[key])
    sets.push(`${column} = $${params.length}`)
  }
  sets.push('updated_at = now()')
  const { rows } = await query(`update brand_kits set ${sets.join(', ')} where id = $1 returning *`, params)
  return toKit(rows[0]) ?? null
}

export async function deleteBrandKit(id) {
  const { rowCount } = await query('delete from brand_kits where id = $1', [id])
  return rowCount > 0
}

// ---- comments --------------------------------------------------------------

const toComment = (r) => ({
  id: r.id,
  designId: r.design_id,
  userId: r.user_id ?? null,
  authorName: r.author_name ?? 'Former member',
  body: r.body,
  createdAt: iso(r.created_at),
})

// Oldest first, with each author's name ("Former member" once they've left).
export async function listComments(designId) {
  const { rows } = await query(
    `select c.id, c.design_id, c.user_id, c.body, c.created_at, u.name as author_name
       from design_comments c left join users u on u.id = c.user_id
      where c.design_id = $1 order by c.created_at`,
    [designId],
  )
  return rows.map(toComment)
}

export async function getComment(id) {
  const { rows } = await query('select id, design_id, user_id, body, created_at from design_comments where id = $1', [id])
  return toComment(rows[0]) ?? null
}

export async function addComment({ designId, userId, body }) {
  const { rows } = await query('insert into design_comments (design_id, user_id, body) values ($1, $2, $3) returning id', [designId, userId, body])
  return getComment(rows[0].id)
}

export async function deleteComment(id) {
  const { rowCount } = await query('delete from design_comments where id = $1', [id])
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
