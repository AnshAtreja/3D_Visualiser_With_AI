import express from 'express'

import { MAX_DESIGNS_PER_USER } from '../config.js'
import { HttpError, handle, requireUser } from '../middleware.js'
import { newId, read, write } from '../store.js'
import * as check from '../validate.js'

// Saved designs. Each belongs to one user and only they can see it.
const router = express.Router()
router.use(requireUser)

const summary = (d) => ({ id: d.id, name: d.name, product: d.product, thumbnail: d.thumbnail, createdAt: d.createdAt, updatedAt: d.updatedAt })

const findOwn = (db, req) => {
  const design = db.designs.find((d) => d.id === req.params.id && d.userId === req.user.id)
  if (!design) throw new HttpError(404, 'Design not found.')
  return design
}

router.get(
  '/',
  handle(async (req, res) => {
    const designs = await read((db) =>
      db.designs
        .filter((d) => d.userId === req.user.id)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map(summary),
    )
    res.json({ designs })
  }),
)

router.post(
  '/',
  handle(async (req, res) => {
    const body = req.body ?? {}
    const now = new Date().toISOString()
    const design = {
      id: newId(),
      userId: req.user.id,
      name: check.designName(body.name),
      product: check.product(body.product),
      data: check.designData(body.data),
      thumbnail: check.thumbnail(body.thumbnail),
      createdAt: now,
      updatedAt: now,
    }
    await write((db) => {
      if (db.designs.filter((d) => d.userId === req.user.id).length >= MAX_DESIGNS_PER_USER) {
        throw new HttpError(409, `You can keep ${MAX_DESIGNS_PER_USER} designs. Delete one to save another.`)
      }
      db.designs.push(design)
    })
    res.status(201).json({ design: { ...summary(design), data: design.data } })
  }),
)

router.get(
  '/:id',
  handle(async (req, res) => {
    const design = await read((db) => findOwn(db, req))
    res.json({ design: { ...summary(design), data: design.data } })
  }),
)

router.put(
  '/:id',
  handle(async (req, res) => {
    const body = req.body ?? {}
    const changes = {}
    if (body.name !== undefined) changes.name = check.designName(body.name)
    if (body.data !== undefined) changes.data = check.designData(body.data)
    if (body.thumbnail !== undefined) changes.thumbnail = check.thumbnail(body.thumbnail)
    const design = await write((db) => Object.assign(findOwn(db, req), changes, { updatedAt: new Date().toISOString() }))
    res.json({ design: { ...summary(design), data: design.data } })
  }),
)

router.delete(
  '/:id',
  handle(async (req, res) => {
    await write((db) => {
      const design = findOwn(db, req)
      db.designs.splice(db.designs.indexOf(design), 1)
    })
    res.status(204).end()
  }),
)

export default router
