import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'

import { dataDir } from '../config.js'

// Local storage: one JSON file holding every table, so the server runs with
// no database. Writes run one at a time and go to a temporary file that then
// replaces the real one, so a crash can't leave half a file.
//
// The shape mirrors the PostgreSQL tables in db/schema.js.

let cache = null
let queue = Promise.resolve()

const file = () => path.join(dataDir(), 'db.json')
const TABLES = ['users', 'workspaces', 'members', 'designs', 'versions', 'brandKits', 'comments']

async function load() {
  if (cache) return cache
  try {
    cache = JSON.parse(await fs.readFile(file(), 'utf8'))
  } catch (err) {
    if (err.code !== 'ENOENT') throw err
    cache = {}
  }
  for (const table of TABLES) cache[table] ??= []
  migrate(cache)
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

// Earlier files kept one owner per design (userId) and had no workspaces.
// Move them over: each user gets a personal workspace holding their designs.
function migrate(db) {
  for (const user of db.users) ensurePersonal(db, user.id)
  for (const design of db.designs) {
    if (design.userId !== undefined) {
      design.createdBy = design.userId
      delete design.userId
    }
    design.workspaceId ??= personalOf(db, design.createdBy)?.id ?? null
    design.isTemplate ??= false
    design.deletedAt ??= null
    design.shareExpiresAt ??= null
  }
  db.designs = db.designs.filter((d) => d.workspaceId)
}

const personalOf = (db, userId) => db.workspaces.find((w) => w.personal && w.ownerId === userId)

// Returns the user's personal workspace, creating it (and its membership) if needed.
function ensurePersonal(db, userId) {
  let workspace = personalOf(db, userId)
  if (!workspace) {
    workspace = { id: crypto.randomUUID(), name: 'My designs', personal: true, ownerId: userId, createdAt: now() }
    db.workspaces.push(workspace)
  }
  if (!db.members.some((m) => m.workspaceId === workspace.id && m.userId === userId)) {
    db.members.push({ workspaceId: workspace.id, userId, role: 'owner' })
  }
  return workspace
}

// Summary = everything except the design data.
const summary = ({ data, ...rest }) => rest // eslint-disable-line no-unused-vars
const pick = (db, id) => db.designs.find((d) => d.id === id) ?? null

export const label = () => `JSON file in ${dataDir()}`

// ---- users -----------------------------------------------------------------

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

export const updatePassword = (id, passwordHash) =>
  write((db) => {
    const user = db.users.find((u) => u.id === id)
    if (user) user.passwordHash = passwordHash
    return Boolean(user)
  })

// Deletes the user, their personal workspace and its designs. Designs they
// created in shared workspaces stay, with no creator.
export const deleteUser = (id) =>
  write((db) => {
    const exists = db.users.some((u) => u.id === id)
    if (!exists) return false
    const personal = db.workspaces.filter((w) => w.personal && w.ownerId === id).map((w) => w.id)
    for (const workspaceId of personal) removeWorkspace(db, workspaceId)
    db.members = db.members.filter((m) => m.userId !== id)
    for (const design of db.designs) if (design.createdBy === id) design.createdBy = null
    for (const comment of db.comments) if (comment.userId === id) comment.userId = null
    db.users = db.users.filter((u) => u.id !== id)
    return true
  })

// ---- workspaces ------------------------------------------------------------

export const ensurePersonalWorkspace = (userId) => write((db) => ensurePersonal(db, userId))

export const getWorkspace = (id) => read((db) => db.workspaces.find((w) => w.id === id) ?? null)

// Every workspace the user belongs to, with their role in each.
export const listWorkspacesFor = (userId) =>
  read((db) =>
    db.members
      .filter((m) => m.userId === userId)
      .map((m) => {
        const w = db.workspaces.find((x) => x.id === m.workspaceId)
        return w && { id: w.id, name: w.name, personal: w.personal, role: m.role }
      })
      .filter(Boolean)
      .sort((a, b) => Number(b.personal) - Number(a.personal) || a.name.localeCompare(b.name)),
  )

export const createWorkspace = ({ name }) =>
  write((db) => {
    const workspace = { id: crypto.randomUUID(), name, personal: false, ownerId: null, createdAt: now() }
    db.workspaces.push(workspace)
    return workspace
  })

export const renameWorkspace = (id, name) =>
  write((db) => {
    const workspace = db.workspaces.find((w) => w.id === id)
    if (workspace) workspace.name = name
    return workspace ?? null
  })

function removeWorkspace(db, id) {
  const designIds = db.designs.filter((d) => d.workspaceId === id).map((d) => d.id)
  db.versions = db.versions.filter((v) => !designIds.includes(v.designId))
  db.comments = db.comments.filter((c) => !designIds.includes(c.designId))
  db.designs = db.designs.filter((d) => d.workspaceId !== id)
  db.brandKits = db.brandKits.filter((k) => k.workspaceId !== id)
  db.members = db.members.filter((m) => m.workspaceId !== id)
  db.workspaces = db.workspaces.filter((w) => w.id !== id)
}

export const deleteWorkspace = (id) =>
  write((db) => {
    if (!db.workspaces.some((w) => w.id === id)) return false
    removeWorkspace(db, id)
    return true
  })

export const getRole = (workspaceId, userId) =>
  read((db) => db.members.find((m) => m.workspaceId === workspaceId && m.userId === userId)?.role ?? null)

// Members with their names and emails, owners first, then by name.
export const listMembers = (workspaceId) =>
  read((db) => {
    const order = { owner: 0, editor: 1, viewer: 2 }
    return db.members
      .filter((m) => m.workspaceId === workspaceId)
      .map((m) => {
        const u = db.users.find((x) => x.id === m.userId)
        return { userId: m.userId, name: u?.name ?? 'Former member', email: u?.email ?? null, role: m.role }
      })
      .sort((a, b) => order[a.role] - order[b.role] || a.name.localeCompare(b.name))
  })

export const setMember = ({ workspaceId, userId, role }) =>
  write((db) => {
    const existing = db.members.find((m) => m.workspaceId === workspaceId && m.userId === userId)
    if (existing) existing.role = role
    else db.members.push({ workspaceId, userId, role })
    return true
  })

export const removeMember = (workspaceId, userId) =>
  write((db) => {
    const before = db.members.length
    db.members = db.members.filter((m) => !(m.workspaceId === workspaceId && m.userId === userId))
    return db.members.length < before
  })

// ---- designs ---------------------------------------------------------------

export const getDesign = (id) => read((db) => pick(db, id))

// view: 'active' (not templates, not in the trash), 'templates' or 'trash'.
export const listDesigns = (workspaceId, view) =>
  read((db) =>
    db.designs
      .filter((d) => d.workspaceId === workspaceId)
      .filter((d) => {
        if (view === 'trash') return d.deletedAt !== null
        if (d.deletedAt !== null) return false
        return view === 'templates' ? d.isTemplate : !d.isTemplate
      })
      .sort((a, b) => (view === 'trash' ? b.deletedAt.localeCompare(a.deletedAt) : b.updatedAt.localeCompare(a.updatedAt)))
      .map(summary),
  )

export const countActiveDesigns = (workspaceId) =>
  read((db) => db.designs.filter((d) => d.workspaceId === workspaceId && d.deletedAt === null).length)

export const createDesign = ({ workspaceId, createdBy, name, product, data, thumbnail, isTemplate = false }) =>
  write((db) => {
    const design = {
      id: crypto.randomUUID(),
      workspaceId,
      createdBy,
      name,
      product,
      data,
      thumbnail,
      isTemplate,
      deletedAt: null,
      shareId: null,
      shareExpiresAt: null,
      createdAt: now(),
      updatedAt: now(),
    }
    db.designs.push(design)
    return design
  })

// Changes name, data, thumbnail and isTemplate; the rest is left alone.
export const updateDesign = (id, changes) =>
  write((db) => {
    const design = pick(db, id)
    if (!design) return null
    for (const key of ['name', 'data', 'thumbnail', 'isTemplate']) if (changes[key] !== undefined) design[key] = changes[key]
    design.updatedAt = now()
    return design
  })

// Moves a design to the trash (a date) or takes it out (null).
export const setDeletedAt = (id, deletedAt) =>
  write((db) => {
    const design = pick(db, id)
    if (design) design.deletedAt = deletedAt
    return design ?? null
  })

// Deletes a design for good, with its versions and comments.
export const purgeDesign = (id) =>
  write((db) => {
    if (!pick(db, id)) return false
    db.versions = db.versions.filter((v) => v.designId !== id)
    db.comments = db.comments.filter((c) => c.designId !== id)
    db.designs = db.designs.filter((d) => d.id !== id)
    return true
  })

// Deletes the workspace's trashed designs that were trashed before the cutoff.
export const purgeTrash = (workspaceId, cutoff) =>
  write((db) => {
    const ids = db.designs.filter((d) => d.workspaceId === workspaceId && d.deletedAt && d.deletedAt < cutoff).map((d) => d.id)
    db.versions = db.versions.filter((v) => !ids.includes(v.designId))
    db.comments = db.comments.filter((c) => !ids.includes(c.designId))
    db.designs = db.designs.filter((d) => !ids.includes(d.id))
    return ids.length
  })

// Sets the share link and its expiry (both null to turn sharing off).
export const setShare = (id, { shareId, expiresAt }) =>
  write((db) => {
    const design = pick(db, id)
    if (!design) return null
    design.shareId = shareId
    design.shareExpiresAt = expiresAt
    return design
  })

export const getSharedDesign = (shareId) => read((db) => db.designs.find((d) => d.shareId === shareId && d.deletedAt === null) ?? null)

// ---- versions --------------------------------------------------------------

export const addVersion = (design) =>
  write((db) => {
    const version = {
      id: crypto.randomUUID(),
      designId: design.id,
      name: design.name,
      product: design.product,
      data: design.data,
      thumbnail: design.thumbnail,
      createdAt: now(),
    }
    db.versions.push(version)
    return version
  })

export const listVersions = (designId) =>
  read((db) =>
    db.versions
      .filter((v) => v.designId === designId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(({ data, ...rest }) => rest), // eslint-disable-line no-unused-vars
  )

export const getVersion = (id) => read((db) => db.versions.find((v) => v.id === id) ?? null)

// Keeps the newest `keep` versions of a design and deletes the rest.
export const pruneVersions = (designId, keep) =>
  write((db) => {
    const mine = db.versions.filter((v) => v.designId === designId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    const drop = new Set(mine.slice(keep).map((v) => v.id))
    db.versions = db.versions.filter((v) => !drop.has(v.id))
    return drop.size
  })

// ---- brand kits ------------------------------------------------------------

export const listBrandKits = (workspaceId) =>
  read((db) =>
    db.brandKits
      .filter((k) => k.workspaceId === workspaceId)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(({ logo, ...rest }) => ({ ...rest, hasLogo: Boolean(logo) })), // eslint-disable-line no-unused-vars
  )

export const getBrandKit = (id) => read((db) => db.brandKits.find((k) => k.id === id) ?? null)

export const createBrandKit = ({ workspaceId, name, colors, fonts, logo }) =>
  write((db) => {
    const kit = { id: crypto.randomUUID(), workspaceId, name, colors, fonts, logo, createdAt: now(), updatedAt: now() }
    db.brandKits.push(kit)
    return kit
  })

export const updateBrandKit = (id, changes) =>
  write((db) => {
    const kit = db.brandKits.find((k) => k.id === id)
    if (!kit) return null
    for (const key of ['name', 'colors', 'fonts', 'logo']) if (changes[key] !== undefined) kit[key] = changes[key]
    kit.updatedAt = now()
    return kit
  })

export const deleteBrandKit = (id) =>
  write((db) => {
    const before = db.brandKits.length
    db.brandKits = db.brandKits.filter((k) => k.id !== id)
    return db.brandKits.length < before
  })

// ---- comments --------------------------------------------------------------

// Oldest first, with each author's name ("Former member" once they've left).
export const listComments = (designId) =>
  read((db) =>
    db.comments
      .filter((c) => c.designId === designId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((c) => {
        const author = db.users.find((u) => u.id === c.userId)
        return { id: c.id, designId: c.designId, userId: c.userId, authorName: author?.name ?? 'Former member', body: c.body, createdAt: c.createdAt }
      }),
  )

export const getComment = (id) => read((db) => db.comments.find((c) => c.id === id) ?? null)

export const addComment = ({ designId, userId, body }) =>
  write((db) => {
    const comment = { id: crypto.randomUUID(), designId, userId, body, createdAt: now() }
    db.comments.push(comment)
    return comment
  })

export const deleteComment = (id) =>
  write((db) => {
    const before = db.comments.length
    db.comments = db.comments.filter((c) => c.id !== id)
    return db.comments.length < before
  })

// For the health check: throws if the file can't be read.
export const ping = () => read(() => true)
