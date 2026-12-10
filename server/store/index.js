import * as json from './json.js'
import * as postgres from './postgres.js'

// Accounts and designs go to PostgreSQL when DATABASE_URL is set, otherwise
// to a local JSON file. Both offer the same functions, so the routes don't
// care which one is used.
export const usingPostgres = () => Boolean(process.env.DATABASE_URL?.trim())
export const storageName = () => (usingPostgres() ? 'postgres' : 'json-file')

const backend = () => (usingPostgres() ? postgres : json)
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

// Closes the database connections, if any are open.
export const closeStore = () => postgres.close()
