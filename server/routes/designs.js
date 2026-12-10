import crypto from 'node:crypto'

import express from 'express'

import { MAX_DESIGNS_PER_USER } from '../config.js'
import { HttpError, handle, requireUser } from '../middleware.js'
import * as store from '../store/index.js'
import * as check from '../validate.js'

// Saved designs. Each belongs to one user and only they can see it.
const router = express.Router()
router.use(requireUser)

const summary = (d) => ({
  id: d.id,
  name: d.name,
  product: d.product,
  thumbnail: d.thumbnail,
  shareId: d.shareId ?? null,
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
})
const full = (d) => ({ ...summary(d), data: d.data })

// An id that isn't a UUID can't match a design.
const designId = (req) => {
  if (!check.isUuid(req.params.id)) throw new HttpError(404, 'Design not found.')
  return req.params.id
}
const found = (design) => {
  if (!design) throw new HttpError(404, 'Design not found.')
  return design
}

router.get(
  '/',
  handle(async (req, res) => {
    res.json({ designs: (await store.listDesigns(req.user.id)).map(summary) })
  }),
)

router.post(
  '/',
  handle(async (req, res) => {
    const body = req.body ?? {}
    const design = {
      userId: req.user.id,
      name: check.designName(body.name),
      product: check.product(body.product),
      data: check.designData(body.data),
      thumbnail: check.thumbnail(body.thumbnail),
    }
    if ((await store.countDesigns(req.user.id)) >= MAX_DESIGNS_PER_USER) {
      throw new HttpError(409, `You can keep ${MAX_DESIGNS_PER_USER} designs. Delete one to save another.`)
    }
    res.status(201).json({ design: full(await store.createDesign(design)) })
  }),
)

router.get(
  '/:id',
  handle(async (req, res) => {
    res.json({ design: full(found(await store.getDesign(designId(req), req.user.id))) })
  }),
)

router.put(
  '/:id',
  handle(async (req, res) => {
    const id = designId(req)
    const body = req.body ?? {}
    const changes = {}
    if (body.name !== undefined) changes.name = check.designName(body.name)
    if (body.data !== undefined) changes.data = check.designData(body.data)
    if (body.thumbnail !== undefined) changes.thumbnail = check.thumbnail(body.thumbnail)
    res.json({ design: full(found(await store.updateDesign(id, req.user.id, changes))) })
  }),
)

// Turns on a read-only share link (/api/shared/<shareId>), or returns the
// one already on. The link always shows the latest saved version.
router.post(
  '/:id/share',
  handle(async (req, res) => {
    const id = designId(req)
    const design = found(await store.getDesign(id, req.user.id))
    const shareId = design.shareId ?? found(await store.setShareId(id, req.user.id, crypto.randomUUID())).shareId
    res.json({ shareId })
  }),
)

// Turns the share link off; the old link then finds nothing.
router.delete(
  '/:id/share',
  handle(async (req, res) => {
    found(await store.setShareId(designId(req), req.user.id, null))
    res.status(204).end()
  }),
)

router.delete(
  '/:id',
  handle(async (req, res) => {
    found(await store.deleteDesign(designId(req), req.user.id))
    res.status(204).end()
  }),
)

export default router
