import * as json from './json.js'
import * as postgres from './postgres.js'

// Accounts, workspaces and designs go to PostgreSQL when DATABASE_URL is set,
// otherwise to a local JSON file. Both offer the same functions, so the
// routes don't care which one is used.
export const usingPostgres = () => Boolean(process.env.DATABASE_URL?.trim())
export const storageName = () => (usingPostgres() ? 'postgres' : 'json-file')

const backend = () => (usingPostgres() ? postgres : json)
const call =
  (name) =>
  (...args) =>
    backend()[name](...args)

export const storageLabel = () => backend().label()

// users
export const findUserByEmail = call('findUserByEmail')
export const findUserById = call('findUserById')
export const createUser = call('createUser')
export const updatePassword = call('updatePassword')
export const deleteUser = call('deleteUser')

// workspaces and members
export const ensurePersonalWorkspace = call('ensurePersonalWorkspace')
export const getWorkspace = call('getWorkspace')
export const listWorkspacesFor = call('listWorkspacesFor')
export const createWorkspace = call('createWorkspace')
export const renameWorkspace = call('renameWorkspace')
export const deleteWorkspace = call('deleteWorkspace')
export const getRole = call('getRole')
export const listMembers = call('listMembers')
export const setMember = call('setMember')
export const removeMember = call('removeMember')

// designs, trash, sharing
export const getDesign = call('getDesign')
export const listDesigns = call('listDesigns')
export const countActiveDesigns = call('countActiveDesigns')
export const createDesign = call('createDesign')
export const updateDesign = call('updateDesign')
export const setDeletedAt = call('setDeletedAt')
export const purgeDesign = call('purgeDesign')
export const purgeTrash = call('purgeTrash')
export const setShare = call('setShare')
export const getSharedDesign = call('getSharedDesign')

// versions
export const addVersion = call('addVersion')
export const listVersions = call('listVersions')
export const getVersion = call('getVersion')
export const pruneVersions = call('pruneVersions')

// brand kits
export const listBrandKits = call('listBrandKits')
export const getBrandKit = call('getBrandKit')
export const createBrandKit = call('createBrandKit')
export const updateBrandKit = call('updateBrandKit')
export const deleteBrandKit = call('deleteBrandKit')

// comments
export const listComments = call('listComments')
export const getComment = call('getComment')
export const addComment = call('addComment')
export const deleteComment = call('deleteComment')

export const ping = call('ping')

// Closes the database connections, if any are open.
export const closeStore = () => postgres.close()
