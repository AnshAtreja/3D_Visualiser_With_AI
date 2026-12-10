import { proxy } from 'valtio'

import state from './index'
import * as api from '../config/api'
import { ACCOUNTS_ENABLED } from '../config/features'

// Who is signed in, which account dialog is open, and a short message
// shown at the top of the screen.
export const account = proxy({
  status: ACCOUNTS_ENABLED ? 'checking' : 'off', // 'checking' | 'off' | 'signed-out' | 'signed-in'
  user: null,
  dialog: null, // 'signin' | 'signup' | 'designs' | 'settings' | 'share' | 'history' | 'comments' | 'members' | 'kits' | null
  target: null, // the design or workspace that a dialog is about
  reason: '', // why the sign-in dialog opened
  message: null, // { text, tone }
  workspaces: [], // every workspace the user is in
  workspaceId: null, // the one shown in My designs, and where new saves go
  kits: [], // brand kit summaries of the current workspace
})

export const flash = (text, tone = 'info') => {
  account.message = { text, tone, at: Date.now() }
}

export const openDialog = (dialog, reason = '') => {
  account.dialog = dialog
  account.reason = reason
}
export const closeDialog = () => {
  account.dialog = null
  account.target = null
}

// Opens a dialog about one design or workspace. Closing it returns to My designs.
export const openFor = (dialog, target) => {
  account.target = target
  account.dialog = dialog
}
export const backToDesigns = () => {
  account.target = null
  account.dialog = 'designs'
}

export const currentWorkspace = () => account.workspaces.find((w) => w.id === account.workspaceId) ?? account.workspaces.find((w) => w.personal)

export async function loadWorkspaces() {
  const { workspaces } = await api.listWorkspaces()
  account.workspaces = workspaces
  const kept = workspaces.some((w) => w.id === account.workspaceId)
  account.workspaceId = kept ? account.workspaceId : (workspaces.find((w) => w.personal) ?? workspaces[0])?.id ?? null
  await refreshKits()
}

export async function refreshKits() {
  const workspace = currentWorkspace()
  account.kits = workspace ? (await api.listBrandKits(workspace.id)).brandKits : []
}

export async function setWorkspace(id) {
  account.workspaceId = id
  await refreshKits()
}

function signedIn({ token, user }) {
  api.setToken(token)
  account.user = user
  account.status = 'signed-in'
  account.dialog = null
  flash(`Signed in as ${user.name}.`)
  loadWorkspaces().catch(() => {})
}

export const signIn = async ({ email, password }) => signedIn(await api.login({ email, password }))
export const signUp = async ({ name, email, password }) => signedIn(await api.register({ name, email, password }))

export function signOut() {
  api.setToken(null)
  account.user = null
  account.status = 'signed-out'
  account.workspaces = []
  account.workspaceId = null
  account.kits = []
  // Links to saved copies belong to the account that saved them.
  state.cloud = {}
}

export const changePassword = (passwords) => api.changePassword(passwords)

// Deletes the account and its saved designs, then signs out.
export async function deleteAccount(password) {
  await api.deleteAccount({ password })
  signOut()
  account.dialog = null
  flash('Your account and its saved designs were deleted.')
}

api.onSignInExpired(() => {
  signOut()
  flash('Your sign-in has expired. Sign in again.', 'error')
})

// On start: check the saved sign-in, if any.
export async function initAccount() {
  if (!ACCOUNTS_ENABLED) return
  if (!api.hasToken()) {
    account.status = 'signed-out'
    return
  }
  try {
    account.user = (await api.getMe()).user
    account.status = 'signed-in'
    loadWorkspaces().catch(() => {})
  } catch {
    if (account.status === 'checking') account.status = 'signed-out'
  }
}
