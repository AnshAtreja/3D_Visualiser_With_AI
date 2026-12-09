import state, { currentDesign, currentProduct } from './index'
import { Products, firstPlacement } from '../config/products'
import { requestView } from '../canvas/view'

const uid = () => Math.random().toString(36).slice(2, 10)

// ---------- Undo / redo (per product, snapshots of the design) ----------

const history = {} // productId -> { past: [], future: [] }
let lastRecord = { key: null, time: 0 }

const stack = () => (history[state.model] ??= { past: [], future: [] })
const snapshot = () => JSON.parse(JSON.stringify(currentDesign()))

// Call before a change. Rapid changes with the same key (a slider drag, a
// layer drag) are grouped into one undo step.
export function record(key = null) {
  const now = Date.now()
  if (key && key === lastRecord.key && now - lastRecord.time < 700) {
    lastRecord.time = now
    return
  }
  lastRecord = { key, time: now }
  const s = stack()
  s.past.push(snapshot())
  if (s.past.length > 80) s.past.shift()
  s.future = []
  state.historyVersion++
}

const restore = (design) => {
  state.designs[state.model] = design
  if (!design.layers.some((l) => l.id === state.selectedLayerId)) state.selectedLayerId = null
  state.historyVersion++
}

export function undo() {
  const s = stack()
  if (!s.past.length) return
  s.future.push(snapshot())
  restore(s.past.pop())
  lastRecord = { key: null, time: 0 }
}

export function redo() {
  const s = stack()
  if (!s.future.length) return
  s.past.push(snapshot())
  restore(s.future.pop())
  lastRecord = { key: null, time: 0 }
}

export const canUndo = () => (history[state.model]?.past.length ?? 0) > 0
export const canRedo = () => (history[state.model]?.future.length ?? 0) > 0

// ---------- Assets ----------

export function addAsset(dataUrl) {
  const existing = Object.entries(state.assets).find(([, src]) => src === dataUrl)
  if (existing) return existing[0]
  const id = uid()
  state.assets[id] = dataUrl
  return id
}

// ---------- Product & view ----------

export function setProduct(id) {
  state.model = id
  state.selectedLayerId = null
  state.activePlacement = firstPlacement(Products[id])
  requestView(Products[id].placements[state.activePlacement].view)
}

export function setPlacement(id) {
  const placement = currentProduct().placements[id]
  if (!placement) return
  state.activePlacement = id
  requestView(placement.view)
}

export function setColor(color) {
  record('color')
  currentDesign().color = color
}

// ---------- Layers ----------

export function addImageLayer(src, { name = 'Image', placement = state.activePlacement } = {}) {
  record()
  const product = currentProduct()
  const start = product.placements[placement]?.start ?? { x: 0.5, y: 0.4 }
  const layer = { id: uid(), type: 'image', name, placement, x: start.x, y: start.y, scale: 0.6, rotation: 0, assetId: addAsset(src) }
  currentDesign().layers.push(layer)
  state.selectedLayerId = layer.id
  setPlacement(placement)
  return layer.id
}

export function addTextLayer({ text, font, weight, fill }) {
  record()
  const product = currentProduct()
  const placement = state.activePlacement
  const start = product.placements[placement]?.start ?? { x: 0.5, y: 0.25 }
  const layer = { id: uid(), type: 'text', name: text, placement, x: start.x, y: start.y, scale: 0.7, rotation: 0, text, font, weight, fill }
  currentDesign().layers.push(layer)
  state.selectedLayerId = layer.id
  setPlacement(placement)
  return layer.id
}

export const findLayer = (id) => currentDesign().layers.find((l) => l.id === id)

export function updateLayer(id, changes, key) {
  const layer = findLayer(id)
  if (!layer) return
  record(key ?? `${id}:${Object.keys(changes).join(',')}`)
  Object.assign(layer, changes)
  if (changes.placement) setPlacement(changes.placement)
}

// For continuous gestures: the caller records once at the start.
export function moveLayer(id, x, y) {
  const layer = findLayer(id)
  if (!layer) return
  layer.x = Math.min(1, Math.max(0, x))
  layer.y = Math.min(1, Math.max(0, y))
}

export function removeLayer(id) {
  record()
  const design = currentDesign()
  design.layers = design.layers.filter((l) => l.id !== id)
  if (state.selectedLayerId === id) state.selectedLayerId = null
}

export function duplicateLayer(id) {
  const layer = findLayer(id)
  if (!layer) return
  record()
  const copy = { ...JSON.parse(JSON.stringify(layer)), id: uid(), x: Math.min(1, layer.x + 0.06), y: Math.min(1, layer.y + 0.06) }
  const layers = currentDesign().layers
  layers.splice(layers.indexOf(layer) + 1, 0, copy)
  state.selectedLayerId = copy.id
}

export function reorderLayer(id, direction) {
  const layers = currentDesign().layers
  const i = layers.findIndex((l) => l.id === id)
  const j = i + direction
  if (i < 0 || j < 0 || j >= layers.length) return
  record()
  ;[layers[i], layers[j]] = [layers[j], layers[i]]
}

export function selectLayer(id) {
  state.selectedLayerId = id
  const layer = id && findLayer(id)
  if (layer && layer.placement !== state.activePlacement) setPlacement(layer.placement)
}

// ---------- All-over pattern ----------

export function setPattern(src) {
  record()
  const design = currentDesign()
  design.pattern = { assetId: addAsset(src), mode: design.pattern?.mode ?? 'repeat', scale: design.pattern?.scale ?? 1 }
}

export function updatePattern(changes, key = 'pattern') {
  const design = currentDesign()
  if (!design.pattern) return
  record(key)
  Object.assign(design.pattern, changes)
}

export function removePattern() {
  record()
  currentDesign().pattern = null
}

// ---------- Design-wide ----------

export function clearDesign() {
  record()
  const design = currentDesign()
  design.layers = []
  design.pattern = null
  state.selectedLayerId = null
}

// Copies the image and text layers onto another product, placed on its
// first print area.
export function copyDesignTo(productId) {
  if (productId === state.model) return
  const from = currentDesign()
  const target = Products[productId]
  const to = state.designs[productId]
  const placement = firstPlacement(target)
  to.layers = [
    ...to.layers,
    ...from.layers.map((l) => ({ ...JSON.parse(JSON.stringify(l)), id: uid(), placement })),
  ]
  if (target.pattern && from.pattern) to.pattern = { ...from.pattern }
}
