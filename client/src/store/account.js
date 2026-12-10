import { proxy } from 'valtio'

import state from './index'
import * as api from '../config/api'
import { ACCOUNTS_ENABLED } from '../config/features'

// Who is signed in, which account dialog is open, and a short message
// shown at the top of the screen.
export const account = proxy({
  status: ACCOUNTS_ENABLED ? 'checking' : 'off', // 'checking' | 'off' | 'signed-out' | 'signed-in'
  user: null,
  dialog: null, // 'signin' | 'signup' | 'designs' | 'settings' | null
  reason: '', // why the sign-in dialog opened
  message: null, // { text, tone }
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
}

function signedIn({ token, user }) {
  api.setToken(token)
  account.user = user
  account.status = 'signed-in'
  account.dialog = null
  flash(`Signed in as ${user.name}.`)
}

export const signIn = async ({ email, password }) => signedIn(await api.login({ email, password }))
export const signUp = async ({ name, email, password }) => signedIn(await api.register({ name, email, password }))

export function signOut() {
  api.setToken(null)
  account.user = null
  account.status = 'signed-out'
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
  } catch {
    if (account.status === 'checking') account.status = 'signed-out'
  }
}
