import { HttpError } from './middleware.js'
import * as store from './store/index.js'
import * as check from './validate.js'

// Who may do what in a workspace. Owners manage members and everything an
// editor can do; editors create, change and share designs; viewers look at
// designs and comments, and may comment.
const RANK = { owner: 0, editor: 1, viewer: 2 }
export const canEdit = (role) => RANK[role] <= RANK.editor

// Throws 404 when the user isn't a member (so the workspace's existence isn't
// revealed) and 403 when their role is below `minRole`.
export async function membership(userId, workspaceId, minRole = 'viewer', notFound = 'Workspace not found.') {
  if (!check.isUuid(workspaceId)) throw new HttpError(404, notFound)
  const role = await store.getRole(workspaceId, userId)
  if (!role) throw new HttpError(404, notFound)
  if (RANK[role] > RANK[minRole]) throw new HttpError(403, 'Your role in this workspace doesn’t allow that.')
  return role
}

// A design the user may reach. Trashed designs are hidden unless asked for.
export async function designFor(userId, id, minRole = 'viewer', { includeTrashed = false } = {}) {
  const design = check.isUuid(id) ? await store.getDesign(id) : null
  if (!design || (design.deletedAt && !includeTrashed)) throw new HttpError(404, 'Design not found.')
  const role = await membership(userId, design.workspaceId, minRole, 'Design not found.')
  return { design, role }
}

// The workspace named in a request, or the user's personal one when none is given.
export async function workspaceFor(userId, workspaceId, minRole = 'viewer') {
  const id = workspaceId ?? (await store.ensurePersonalWorkspace(userId)).id
  await membership(userId, id, minRole)
  return id
}

// Called before an account is deleted. Shared workspaces it owned need an
// owner left: the longest-standing editor or viewer takes over, and a
// workspace with nobody else in it is removed. Personal workspaces go with the account.
export async function handOverWorkspaces(userId) {
  for (const workspace of await store.listWorkspacesFor(userId)) {
    if (workspace.personal || workspace.role !== 'owner') continue
    const members = (await store.listMembers(workspace.id)).filter((m) => m.userId !== userId)
    if (members.some((m) => m.role === 'owner')) continue
    const successor = members.sort((a, b) => RANK[a.role] - RANK[b.role])[0]
    if (successor) await store.setMember({ workspaceId: workspace.id, userId: successor.userId, role: 'owner' })
    else await store.deleteWorkspace(workspace.id)
  }
}
