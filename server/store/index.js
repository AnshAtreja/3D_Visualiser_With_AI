import * as json from './json.js'
import * as supabase from './supabase.js'

// Accounts and designs go to Supabase when SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY are set, otherwise to a local JSON file.
// Both offer the same functions, so the routes don't care which is used.
export const usingSupabase = () => Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim())

const backend = () => (usingSupabase() ? supabase : json)
const call =
  (name) =>
  (...args) =>
    backend()[name](...args)

export const storageLabel = () => backend().label()
export const findUserByEmail = call('findUserByEmail')
export const findUserById = call('findUserById')
export const createUser = call('createUser')
export const listDesigns = call('listDesigns')
export const countDesigns = call('countDesigns')
export const createDesign = call('createDesign')
export const getDesign = call('getDesign')
export const updateDesign = call('updateDesign')
export const deleteDesign = call('deleteDesign')
export const setShareId = call('setShareId')
export const getSharedDesign = call('getSharedDesign')
export const updatePassword = call('updatePassword')
export const deleteUser = call('deleteUser')
export const ping = call('ping')
