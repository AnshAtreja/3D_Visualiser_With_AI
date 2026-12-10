import express from 'express'

import { membership } from '../access.js'
import { HttpError, handle, requireUser } from '../middleware.js'
import * as store from '../store/index.js'
import * as check from '../validate.js'

// Workspaces: shared spaces for designs, brand kits and members. Everyone has
// a personal one, which can't be shared or deleted.
const router = express.Router()
router.use(requireUser)

const workspaceView = (w, role) => ({ id: w.id, name: w.name, personal: Boolean(w.personal), role })
const kitView = (k) => ({ id: k.id, workspaceId: k.workspaceId, name: k.name, colors: k.colors, fonts: k.fonts, hasLogo: k.hasLogo ?? Boolean(k.logo), updatedAt: k.updatedAt })

// An id that isn't a UUID can't match anything.
const idOf = (value, what) => {
  if (!check.isUuid(value)) throw new HttpError(404, `${what} not found.`)
  return value
}

// Personal workspaces can't be shared, so membership changes are refused there.
async function sharedWorkspace(id) {
  const workspace = await store.getWorkspace(id)
  if (!workspace) throw new HttpError(404, 'Workspace not found.')
  if (workspace.personal) throw new HttpError(400, 'Your personal workspace can’t have other members.')
  return workspace
}

router.get(
  '/',
  handle(async (req, res) => {
    await store.ensurePersonalWorkspace(req.user.id)
    const list = await store.listWorkspacesFor(req.user.id)
    res.json({ workspaces: list.map((w) => workspaceView(w, w.role)) })
  }),
)

router.post(
  '/',
  handle(async (req, res) => {
    const name = check.workspaceName(req.body?.name)
    const workspace = await store.createWorkspace({ name })
    await store.setMember({ workspaceId: workspace.id, userId: req.user.id, role: 'owner' })
    res.status(201).json({ workspace: workspaceView(workspace, 'owner') })
  }),
)

router.put(
  '/:id',
  handle(async (req, res) => {
    const id = idOf(req.params.id, 'Workspace')
    await membership(req.user.id, id, 'owner')
    const workspace = await store.renameWorkspace(id, check.workspaceName(req.body?.name))
    res.json({ workspace: workspaceView(workspace, 'owner') })
  }),
)

// Deletes a shared workspace with its designs, brand kits and comments.
router.delete(
  '/:id',
  handle(async (req, res) => {
    const id = idOf(req.params.id, 'Workspace')
    await membership(req.user.id, id, 'owner')
    if ((await store.getWorkspace(id))?.personal) throw new HttpError(400, 'Your personal workspace can’t be deleted.')
    await store.deleteWorkspace(id)
    res.status(204).end()
  }),
)

// ---- members ---------------------------------------------------------------

router.get(
  '/:id/members',
  handle(async (req, res) => {
    const id = idOf(req.params.id, 'Workspace')
    await membership(req.user.id, id)
    res.json({ members: await store.listMembers(id) })
  }),
)

// Adds someone who already has an account, by email.
router.post(
  '/:id/members',
  handle(async (req, res) => {
    const id = idOf(req.params.id, 'Workspace')
    await membership(req.user.id, id, 'owner')
    await sharedWorkspace(id)
    const email = check.email(req.body?.email)
    const role = check.role(req.body?.role ?? 'editor')
    const user = await store.findUserByEmail(email)
    if (!user) throw new HttpError(404, 'No account uses that email. Ask them to sign up first.')
    await store.setMember({ workspaceId: id, userId: user.id, role })
    res.status(201).json({ members: await store.listMembers(id) })
  }),
)

// Changes a member's role. A workspace always keeps one owner.
router.put(
  '/:id/members/:userId',
  handle(async (req, res) => {
    const id = idOf(req.params.id, 'Workspace')
    const userId = idOf(req.params.userId, 'Member')
    await membership(req.user.id, id, 'owner')
    const role = check.role(req.body?.role)
    const members = await store.listMembers(id)
    const target = members.find((m) => m.userId === userId)
    if (!target) throw new HttpError(404, 'Member not found.')
    const owners = members.filter((m) => m.role === 'owner').length
    if (target.role === 'owner' && role !== 'owner' && owners === 1) throw new HttpError(400, 'A workspace needs at least one owner.')
    await store.setMember({ workspaceId: id, userId, role })
    res.json({ members: await store.listMembers(id) })
  }),
)

// Owners remove members. Anyone may leave, unless they are the last owner.
router.delete(
  '/:id/members/:userId',
  handle(async (req, res) => {
    const id = idOf(req.params.id, 'Workspace')
    const userId = idOf(req.params.userId, 'Member')
    const myRole = await membership(req.user.id, id)
    await sharedWorkspace(id)
    const leaving = userId === req.user.id
    if (!leaving && myRole !== 'owner') throw new HttpError(403, 'Only an owner can remove other members.')
    const members = await store.listMembers(id)
    const target = members.find((m) => m.userId === userId)
    if (!target) throw new HttpError(404, 'Member not found.')
    if (target.role === 'owner' && members.filter((m) => m.role === 'owner').length === 1) {
      throw new HttpError(400, 'A workspace needs at least one owner. Make someone else an owner first.')
    }
    await store.removeMember(id, userId)
    res.status(204).end()
  }),
)

// ---- brand kits ------------------------------------------------------------

router.get(
  '/:id/brand-kits',
  handle(async (req, res) => {
    const id = idOf(req.params.id, 'Workspace')
    await membership(req.user.id, id)
    res.json({ brandKits: (await store.listBrandKits(id)).map(kitView) })
  }),
)

// One kit, with its logo, so the designer can use it.
router.get(
  '/:id/brand-kits/:kitId',
  handle(async (req, res) => {
    const id = idOf(req.params.id, 'Workspace')
    await membership(req.user.id, id)
    const kit = await store.getBrandKit(idOf(req.params.kitId, 'Brand kit'))
    if (!kit || kit.workspaceId !== id) throw new HttpError(404, 'Brand kit not found.')
    res.set('Cache-Control', 'no-store')
    res.json({ brandKit: { ...kitView(kit), logo: kit.logo } })
  }),
)

router.post(
  '/:id/brand-kits',
  handle(async (req, res) => {
    const id = idOf(req.params.id, 'Workspace')
    await membership(req.user.id, id, 'editor')
    const fields = check.brandKit(req.body ?? {})
    if (fields.name === undefined) throw new HttpError(400, 'Brand kit name can’t be empty.')
    const kit = await store.createBrandKit({ workspaceId: id, name: fields.name, colors: fields.colors ?? [], fonts: fields.fonts ?? [], logo: fields.logo ?? null })
    res.status(201).json({ brandKit: kitView({ ...kit, hasLogo: Boolean(kit.logo) }) })
  }),
)

router.put(
  '/:id/brand-kits/:kitId',
  handle(async (req, res) => {
    const id = idOf(req.params.id, 'Workspace')
    await membership(req.user.id, id, 'editor')
    const kit = await store.getBrandKit(idOf(req.params.kitId, 'Brand kit'))
    if (!kit || kit.workspaceId !== id) throw new HttpError(404, 'Brand kit not found.')
    const updated = await store.updateBrandKit(kit.id, check.brandKit(req.body ?? {}, { partial: true }))
    res.json({ brandKit: kitView({ ...updated, hasLogo: Boolean(updated.logo) }) })
  }),
)

router.delete(
  '/:id/brand-kits/:kitId',
  handle(async (req, res) => {
    const id = idOf(req.params.id, 'Workspace')
    await membership(req.user.id, id, 'editor')
    const kit = await store.getBrandKit(idOf(req.params.kitId, 'Brand kit'))
    if (!kit || kit.workspaceId !== id) throw new HttpError(404, 'Brand kit not found.')
    await store.deleteBrandKit(kit.id)
    res.status(204).end()
  }),
)

export default router
