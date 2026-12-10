// Same-origin by default (Vite proxies /api to the server in development).
// Set VITE_API_URL when the client and server live on different hosts.
const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

const UNREACHABLE = "Can't reach the Inkspin server. Start it from the server folder with npm run dev, then try again."

// The sign-in token, kept in localStorage so it survives a reload.
const TOKEN_KEY = 'inkspin-token'
let token = (() => {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
})()
let onExpired = () => {}

export const hasToken = () => Boolean(token)
export const onSignInExpired = (fn) => {
  onExpired = fn
}
export function setToken(value) {
  token = value
  try {
    if (value) localStorage.setItem(TOKEN_KEY, value)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // Private browsing can block storage; the sign-in then lasts for this tab.
  }
}

async function request(path, { method = 'GET', body } = {}) {
  let response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new Error(UNREACHABLE)
  }
  if (response.status === 204) return null

  const data = await response.json().catch(() => null)
  if (!response.ok) {
    if (response.status === 401 && token) onExpired()
    const error = new Error(data?.error || UNREACHABLE)
    error.status = response.status
    throw error
  }
  return data
}

export const getAIStatus = () => request('/api/img/status')

export async function generateImage({ prompt, type }) {
  const data = await request('/api/img/generate', { method: 'POST', body: { prompt, type } })
  return `data:${data.mime || 'image/png'};base64,${data.photo}`
}

export const register = (body) => request('/api/auth/register', { method: 'POST', body })
export const login = (body) => request('/api/auth/login', { method: 'POST', body })
export const getMe = () => request('/api/auth/me')
export const changePassword = (body) => request('/api/auth/password', { method: 'PUT', body })
export const deleteAccount = (body) => request('/api/auth/me', { method: 'DELETE', body })

// view: 'active' (the default), 'templates' or 'trash'. workspace: an id, or
// omitted for the personal workspace.
export const listDesigns = ({ view = 'active', workspace } = {}) => {
  const params = new URLSearchParams({ view })
  if (workspace) params.set('workspace', workspace)
  return request(`/api/designs?${params}`)
}
export const getDesign = (id) => request(`/api/designs/${id}`)
export const createDesign = (body) => request('/api/designs', { method: 'POST', body })
export const updateDesign = (id, body) => request(`/api/designs/${id}`, { method: 'PUT', body })
export const deleteDesign = (id) => request(`/api/designs/${id}`, { method: 'DELETE' })
export const restoreDesign = (id) => request(`/api/designs/${id}/restore`, { method: 'POST' })
export const deleteForever = (id) => request(`/api/designs/${id}?permanent=true`, { method: 'DELETE' })
export const duplicateDesign = (id, workspaceId) => request(`/api/designs/${id}/duplicate`, { method: 'POST', body: { workspaceId } })
export const listVersions = (id) => request(`/api/designs/${id}/versions`)
export const restoreVersion = (id, versionId) => request(`/api/designs/${id}/versions/${versionId}/restore`, { method: 'POST' })
// expiresInDays: 1, 7, 30 … or null for a link that never ends.
export const shareDesign = (id, expiresInDays = null) => request(`/api/designs/${id}/share`, { method: 'POST', body: { expiresInDays } })
export const regenerateShare = (id) => request(`/api/designs/${id}/share/regenerate`, { method: 'POST' })
export const listComments = (id) => request(`/api/designs/${id}/comments`)
export const addComment = (id, body) => request(`/api/designs/${id}/comments`, { method: 'POST', body: { body } })
export const deleteComment = (id, commentId) => request(`/api/designs/${id}/comments/${commentId}`, { method: 'DELETE' })

export const listWorkspaces = () => request('/api/workspaces')
export const createWorkspace = (name) => request('/api/workspaces', { method: 'POST', body: { name } })
export const renameWorkspace = (id, name) => request(`/api/workspaces/${id}`, { method: 'PUT', body: { name } })
export const deleteWorkspace = (id) => request(`/api/workspaces/${id}`, { method: 'DELETE' })
export const listMembers = (id) => request(`/api/workspaces/${id}/members`)
export const addMember = (id, body) => request(`/api/workspaces/${id}/members`, { method: 'POST', body })
export const changeRole = (id, userId, role) => request(`/api/workspaces/${id}/members/${userId}`, { method: 'PUT', body: { role } })
export const removeMember = (id, userId) => request(`/api/workspaces/${id}/members/${userId}`, { method: 'DELETE' })

export const listBrandKits = (id) => request(`/api/workspaces/${id}/brand-kits`)
export const getBrandKit = (id, kitId) => request(`/api/workspaces/${id}/brand-kits/${kitId}`)
export const createBrandKit = (id, body) => request(`/api/workspaces/${id}/brand-kits`, { method: 'POST', body })
export const updateBrandKit = (id, kitId, body) => request(`/api/workspaces/${id}/brand-kits/${kitId}`, { method: 'PUT', body })
export const deleteBrandKit = (id, kitId) => request(`/api/workspaces/${id}/brand-kits/${kitId}`, { method: 'DELETE' })
export const stopSharing = (id) => request(`/api/designs/${id}/share`, { method: 'DELETE' })
export const getSharedDesign = (shareId) => request(`/api/shared/${encodeURIComponent(shareId)}`)
