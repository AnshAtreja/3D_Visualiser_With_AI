import express from 'express'

import { HttpError, handle } from '../middleware.js'
import * as store from '../store/index.js'
import * as check from '../validate.js'

// Public, read-only view of a design whose owner turned on a share link.
// It shows the design only: no owner details, no design id, no comments.
// A link stops working when it is turned off, regenerated, its end date passes,
// or the design is deleted.
const router = express.Router()
const GONE = 'This share link doesn’t work any more. Ask the owner for a new one.'

router.get(
  '/:shareId',
  handle(async (req, res) => {
    const design = check.isUuid(req.params.shareId) ? await store.getSharedDesign(req.params.shareId) : null
    const expired = design?.shareExpiresAt && new Date(design.shareExpiresAt) <= new Date()
    if (!design || expired) throw new HttpError(404, GONE)
    res.set('Cache-Control', 'no-store')
    res.json({ design: { name: design.name, product: design.product, data: design.data, thumbnail: design.thumbnail, updatedAt: design.updatedAt } })
  }),
)

export default router
