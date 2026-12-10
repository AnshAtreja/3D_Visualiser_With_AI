import state, { currentDesign } from './index'
import { record, setProduct } from './actions'
import { captureMockup } from '../print/exporters'
import { createDesign, getDesign, getSharedDesign, updateDesign } from '../config/api'
import { account, flash } from './account'

const loadImg = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })

// A small square JPEG of the current view, for the "My designs" list.
async function thumbnail() {
  const shot = await captureMockup().catch(() => null)
  if (!shot) return null
  const img = await loadImg(shot)
  const side = Math.min(img.width, img.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 320
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#eef0f2'
  ctx.fillRect(0, 0, 320, 320)
  ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 320, 320)
  return canvas.toDataURL('image/jpeg', 0.8)
}

// The current product's design, with the images it uses.
function packDesign() {
  const design = JSON.parse(JSON.stringify(currentDesign()))
  const ids = [...design.layers.map((l) => l.assetId), design.pattern?.assetId].filter(Boolean)
  design.assets = Object.fromEntries(ids.filter((id) => state.assets[id]).map((id) => [id, state.assets[id]]))
  return design
}

// Saves the current product's design to the account: the first time as a
// new design, after that over the same one.
export async function saveDesign(name) {
  const product = state.model
  const body = { name, data: packDesign(), thumbnail: await thumbnail() }
  const link = state.cloud[product]
  let saved = null
  if (link) {
    try {
      saved = (await updateDesign(link.id, body)).design
    } catch (err) {
      if (err.status !== 404) throw err // deleted elsewhere: save a new one
    }
  }
  saved ??= (await createDesign({ ...body, product, workspaceId: account.workspaceId })).design
  state.cloud[product] = { id: saved.id, name: saved.name }
  return saved
}

// Puts a design from the server on its product. The design it replaces
// stays one Undo away.
function applyDesign(design) {
  const { assets = {}, color, layers = [], pattern = null } = design.data
  Object.assign(state.assets, assets)
  state.current = 'customizer'
  setProduct(design.product)
  record()
  state.designs[design.product] = { color, layers, pattern }
  state.revision++
}

// Opens one of the user's saved designs; Save then updates it.
export async function openDesign(id) {
  const { design } = await getDesign(id)
  applyDesign(design)
  state.cloud[design.product] = { id: design.id, name: design.name }
  return design
}

// The address that opens a shared design in Inkspin.
export const shareUrl = (shareId) => `${window.location.origin}${window.location.pathname}?shared=${shareId}`

// On start: open the design in a share link (?shared=<id>) as the
// visitor's own copy, so Save keeps it in their account, not the owner's.
export async function openSharedFromUrl() {
  const url = new URL(window.location.href)
  const shareId = url.searchParams.get('shared')
  if (!shareId) return
  url.searchParams.delete('shared')
  window.history.replaceState(null, '', url)
  try {
    const { design } = await getSharedDesign(shareId)
    applyDesign(design)
    delete state.cloud[design.product]
    flash(`Opened a copy of “${design.name}”. Undo brings back what was there before.`)
  } catch (err) {
    flash(err.message, 'error')
  }
}
