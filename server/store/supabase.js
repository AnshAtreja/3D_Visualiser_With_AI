// Supabase storage: the users and designs tables from supabase/schema.sql.
// The server uses the service role key, which bypasses row-level security,
// so the key must stay on the server. The tables have RLS turned on with no
// policies, so the public anon key can't read them.

//
// The library loads on first use, so a server running on the JSON file
// never loads it.
let client = null
async function db() {
  if (!client) {
    const { createClient } = await import('@supabase/supabase-js')
    // supabase-js always sets up a realtime (WebSocket) client, which Inkspin
    // doesn't use. Node 20 has no built-in WebSocket, so lend it the ws one.
    const realtime = globalThis.WebSocket ? {} : { transport: (await import('ws')).default }
    client = createClient(process.env.SUPABASE_URL.trim(), process.env.SUPABASE_SERVICE_ROLE_KEY.trim(), {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      realtime,
    })
  }
  return client
}

export const label = () => `Supabase (${new URL(process.env.SUPABASE_URL.trim()).host})`

// Errors from Supabase, marked so the error handler can explain them.
function unwrap({ data, error }) {
  if (!error) return data
  const err = new Error(`Supabase: ${error.message}`)
  err.code = error.code
  err.storage = true
  throw err
}

const toUser = (r) => r && { id: r.id, name: r.name, email: r.email, passwordHash: r.password_hash, createdAt: r.created_at }
const toDesign = (r) =>
  r && {
    id: r.id,
    userId: r.user_id,
    name: r.name,
    product: r.product,
    data: r.data,
    thumbnail: r.thumbnail,
    shareId: r.share_id ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }
const SUMMARY = 'id, user_id, name, product, thumbnail, share_id, created_at, updated_at'

export async function findUserByEmail(email) {
  return toUser(unwrap(await (await db()).from('users').select('*').eq('email', email).maybeSingle()))
}

export async function findUserById(id) {
  return toUser(unwrap(await (await db()).from('users').select('*').eq('id', id).maybeSingle()))
}

// Returns null when the email is already taken.
export async function createUser({ name, email, passwordHash }) {
  const result = await (await db()).from('users').insert({ name, email, password_hash: passwordHash }).select().single()
  if (result.error?.code === '23505') return null
  return toUser(unwrap(result))
}

export async function listDesigns(userId) {
  return unwrap(await (await db()).from('designs').select(SUMMARY).eq('user_id', userId).order('updated_at', { ascending: false })).map(toDesign)
}

export async function countDesigns(userId) {
  const { count, error } = await (await db()).from('designs').select('id', { count: 'exact', head: true }).eq('user_id', userId)
  unwrap({ error })
  return count ?? 0
}

export async function createDesign({ userId, name, product, data, thumbnail }) {
  return toDesign(unwrap(await (await db()).from('designs').insert({ user_id: userId, name, product, data, thumbnail }).select().single()))
}

export async function getDesign(id, userId) {
  return toDesign(unwrap(await (await db()).from('designs').select('*').eq('id', id).eq('user_id', userId).maybeSingle()))
}

export async function updateDesign(id, userId, changes) {
  const row = { updated_at: new Date().toISOString() }
  for (const key of ['name', 'data', 'thumbnail']) if (changes[key] !== undefined) row[key] = changes[key]
  return toDesign(unwrap(await (await db()).from('designs').update(row).eq('id', id).eq('user_id', userId).select().maybeSingle()))
}

// Sets or clears (null) the id of a design's public share link.
export async function setShareId(id, userId, shareId) {
  return toDesign(unwrap(await (await db()).from('designs').update({ share_id: shareId }).eq('id', id).eq('user_id', userId).select().maybeSingle()))
}

export async function getSharedDesign(shareId) {
  return toDesign(unwrap(await (await db()).from('designs').select('*').eq('share_id', shareId).maybeSingle()))
}

export async function updatePassword(id, passwordHash) {
  return unwrap(await (await db()).from('users').update({ password_hash: passwordHash }).eq('id', id).select('id')).length > 0
}

// The designs table deletes a user's designs with them (on delete cascade).
export async function deleteUser(id) {
  return unwrap(await (await db()).from('users').delete().eq('id', id).select('id')).length > 0
}

// For the health check: throws if Supabase can't be reached or the tables are missing.
export async function ping() {
  const { error } = await (await db()).from('users').select('id', { count: 'exact', head: true }).limit(1)
  unwrap({ error })
  return true
}

export async function deleteDesign(id, userId) {
  return unwrap(await (await db()).from('designs').delete().eq('id', id).eq('user_id', userId).select('id')).length > 0
}
