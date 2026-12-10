import crypto from 'node:crypto'

import express from 'express'

import { canEdit, designFor, workspaceFor } from '../access.js'
import { MAX_DESIGNS_PER_WORKSPACE, TRASH_DAYS, VERSIONS_KEPT } from '../config.js'
import { HttpError, handle, requireUser } from '../middleware.js'
import * as store from '../store/index.js'
import * as check from '../validate.js'

// Saved designs, kept in workspaces. Who may do what is in access.js.
const router = express.Router()
router.use(requireUser)

const summary = (d) => ({
  id: d.id,
  workspaceId: d.workspaceId,
  name: d.name,
  product: d.product,
  thumbnail: d.thumbnail,
  isTemplate: d.isTemplate,
  shareId: d.shareId ?? null,
  shareExpiresAt: d.shareExpiresAt ?? null,
  deletedAt: d.deletedAt ?? null,
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
})
const full = (d, role) => ({ ...summary(d), data: d.data, canEdit: canEdit(role) })

const VIEWS = ['active', 'templates', 'trash']
const DAY = 24 * 60 * 60 * 1000
const isoDaysFromNow = (days) => (days ? new Date(Date.now() + days * DAY).toISOString() : null)
const trashCutoff = () => new Date(Date.now() - TRASH_DAYS * DAY).toISOString()

// Refuses a new design when the workspace is full.
async function checkRoom(workspaceId) {
  if ((await store.countActiveDesigns(workspaceId)) >= MAX_DESIGNS_PER_WORKSPACE) {
    throw new HttpError(409, `This workspace has ${MAX_DESIGNS_PER_WORKSPACE} designs. Delete one to save another.`)
  }
}

// Keeps what was there before a change, so it can be restored later.
async function keepVersion(design) {
  await store.addVersion(design)
  await store.pruneVersions(design.id, VERSIONS_KEPT)
}

const versionView = (v) => ({ id: v.id, name: v.name, product: v.product, thumbnail: v.thumbnail, createdAt: v.createdAt })

// ---- list and create -------------------------------------------------------

router.get(
  '/',
  handle(async (req, res) => {
    const view = req.query.view ?? 'active'
    if (!VIEWS.includes(view)) throw new HttpError(400, 'View must be active, templates or trash.')
    const workspaceId = await workspaceFor(req.user.id, req.query.workspace)
    if (view === 'trash') await store.purgeTrash(workspaceId, trashCutoff())
    res.json({ workspaceId, designs: (await store.listDesigns(workspaceId, view)).map(summary) })
  }),
)

router.post(
  '/',
  handle(async (req, res) => {
    const body = req.body ?? {}
    const workspaceId = await workspaceFor(req.user.id, body.workspaceId, 'editor')
    const design = {
      workspaceId,
      createdBy: req.user.id,
      name: check.designName(body.name),
      product: check.product(body.product),
      data: check.designData(body.data),
      thumbnail: check.thumbnail(body.thumbnail),
      isTemplate: body.isTemplate === true,
    }
    await checkRoom(workspaceId)
    res.status(201).json({ design: full(await store.createDesign(design), 'editor') })
  }),
)

// ---- one design ------------------------------------------------------------

router.get(
  '/:id',
  handle(async (req, res) => {
    const { design, role } = await designFor(req.user.id, req.params.id)
    res.json({ design: full(design, role) })
  }),
)

router.put(
  '/:id',
  handle(async (req, res) => {
    const { design, role } = await designFor(req.user.id, req.params.id, 'editor')
    const body = req.body ?? {}
    const changes = {}
    if (body.name !== undefined) changes.name = check.designName(body.name)
    if (body.data !== undefined) changes.data = check.designData(body.data)
    if (body.thumbnail !== undefined) changes.thumbnail = check.thumbnail(body.thumbnail)
    if (body.isTemplate !== undefined) changes.isTemplate = body.isTemplate === true
    if (changes.name !== undefined || changes.data !== undefined || changes.thumbnail !== undefined) await keepVersion(design)
    res.json({ design: full(await store.updateDesign(design.id, changes), role) })
  }),
)

// Moves the design to the trash. With ?permanent=true a design already in the
// trash is deleted for good.
router.delete(
  '/:id',
  handle(async (req, res) => {
    const { design } = await designFor(req.user.id, req.params.id, 'editor', { includeTrashed: true })
    if (req.query.permanent === 'true') {
      if (!design.deletedAt) throw new HttpError(400, 'Move the design to the trash before deleting it for good.')
      await store.purgeDesign(design.id)
    } else {
      if (design.deletedAt) throw new HttpError(404, 'Design not found.')
      await store.setDeletedAt(design.id, new Date().toISOString())
    }
    res.status(204).end()
  }),
)

router.post(
  '/:id/restore',
  handle(async (req, res) => {
    const { design, role } = await designFor(req.user.id, req.params.id, 'editor', { includeTrashed: true })
    if (!design.deletedAt) throw new HttpError(400, 'That design isn’t in the trash.')
    await checkRoom(design.workspaceId)
    res.json({ design: full(await store.setDeletedAt(design.id, null), role) })
  }),
)

// A copy in the given workspace (or the user's personal one). The copy is not
// shared and not a template.
router.post(
  '/:id/duplicate',
  handle(async (req, res) => {
    const { design } = await designFor(req.user.id, req.params.id)
    const workspaceId = await workspaceFor(req.user.id, req.body?.workspaceId, 'editor')
    await checkRoom(workspaceId)
    const copy = await store.createDesign({
      workspaceId,
      createdBy: req.user.id,
      name: `Copy of ${design.name}`.slice(0, 80),
      product: design.product,
      data: design.data,
      thumbnail: design.thumbnail,
      isTemplate: false,
    })
    res.status(201).json({ design: full(copy, 'editor') })
  }),
)

// ---- history ---------------------------------------------------------------

router.get(
  '/:id/versions',
  handle(async (req, res) => {
    const { design } = await designFor(req.user.id, req.params.id)
    res.json({ versions: (await store.listVersions(design.id)).map(versionView) })
  }),
)

router.post(
  '/:id/versions/:versionId/restore',
  handle(async (req, res) => {
    const { design, role } = await designFor(req.user.id, req.params.id, 'editor')
    const version = check.isUuid(req.params.versionId) ? await store.getVersion(req.params.versionId) : null
    if (!version || version.designId !== design.id) throw new HttpError(404, 'Version not found.')
    await keepVersion(design)
    const updated = await store.updateDesign(design.id, { name: version.name, data: version.data, thumbnail: version.thumbnail })
    res.json({ design: full(updated, role) })
  }),
)

// ---- sharing ---------------------------------------------------------------

// Turns on a read-only share link (/api/shared/<shareId>), or keeps the one
// already on and sets its end date. The link always shows the latest save.
router.post(
  '/:id/share',
  handle(async (req, res) => {
    const { design } = await designFor(req.user.id, req.params.id, 'editor')
    const days = check.shareDays(req.body?.expiresInDays ?? null)
    const shareId = design.shareId ?? crypto.randomUUID()
    const expiresAt = isoDaysFromNow(days)
    await store.setShare(design.id, { shareId, expiresAt })
    res.json({ shareId, expiresAt })
  }),
)

// A new link for the same design. The old one stops working at once.
router.post(
  '/:id/share/regenerate',
  handle(async (req, res) => {
    const { design } = await designFor(req.user.id, req.params.id, 'editor')
    if (!design.shareId) throw new HttpError(400, 'This design isn’t shared yet.')
    const shareId = crypto.randomUUID()
    await store.setShare(design.id, { shareId, expiresAt: design.shareExpiresAt })
    res.json({ shareId, expiresAt: design.shareExpiresAt })
  }),
)

router.delete(
  '/:id/share',
  handle(async (req, res) => {
    const { design } = await designFor(req.user.id, req.params.id, 'editor')
    await store.setShare(design.id, { shareId: null, expiresAt: null })
    res.status(204).end()
  }),
)

// ---- comments --------------------------------------------------------------

router.get(
  '/:id/comments',
  handle(async (req, res) => {
    const { design } = await designFor(req.user.id, req.params.id)
    res.json({ comments: await store.listComments(design.id) })
  }),
)

// Any member may comment, viewers included.
router.post(
  '/:id/comments',
  handle(async (req, res) => {
    const { design } = await designFor(req.user.id, req.params.id)
    const comment = await store.addComment({ designId: design.id, userId: req.user.id, body: check.commentBody(req.body?.body) })
    res.status(201).json({ comment })
  }),
)

// An author may delete their own comment; an owner may delete any.
router.delete(
  '/:id/comments/:commentId',
  handle(async (req, res) => {
    const { design, role } = await designFor(req.user.id, req.params.id)
    const comment = check.isUuid(req.params.commentId) ? await store.getComment(req.params.commentId) : null
    if (!comment || comment.designId !== design.id) throw new HttpError(404, 'Comment not found.')
    if (comment.userId !== req.user.id && role !== 'owner') throw new HttpError(403, 'You can delete your own comments.')
    await store.deleteComment(comment.id)
    res.status(204).end()
  }),
)

export default router
