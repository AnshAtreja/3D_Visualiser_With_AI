import { getImage, fontReady, fontSpec } from './assets'

export const TEXTURE_SIZE = 2048

export const rectPx = ([u0, v0, u1, v1], width, height = width) => ({
  x: u0 * width,
  y: v0 * height,
  w: (u1 - u0) * width,
  h: (v1 - v0) * height,
})

const measureCtx = document.createElement('canvas').getContext('2d')

// Size in pixels of a layer inside a print area `area` px wide.
export function layerSize(layer, areaWidth, assets) {
  const w = layer.scale * areaWidth
  if (layer.type === 'image') {
    const img = getImage(assets[layer.assetId])
    const ratio = img ? img.naturalHeight / img.naturalWidth : 1
    return { w, h: w * ratio, fontSize: 0 }
  }
  measureCtx.font = fontSpec(layer.font, layer.weight, 200)
  const measured = measureCtx.measureText(layer.text || ' ').width || 1
  const fontSize = (200 * w) / measured
  return { w, h: fontSize * 1.15, fontSize }
}

// Sets up the transform so that (0,0)-(R.w,R.h) is the print area as seen
// from outside the product.
function enterArea(ctx, placement, R) {
  ctx.translate(R.x, R.y)
  if (placement.rotate) {
    ctx.translate(R.w / 2, R.h / 2)
    ctx.rotate((placement.rotate * Math.PI) / 180)
    ctx.translate(-R.w / 2, -R.h / 2)
  }
  if (placement.mirror) {
    ctx.translate(R.w, 0)
    ctx.scale(-1, 1)
  }
}

export function drawLayer(ctx, layer, R, assets) {
  const { w, h, fontSize } = layerSize(layer, R.w, assets)
  ctx.save()
  ctx.translate(layer.x * R.w, layer.y * R.h)
  ctx.rotate((layer.rotation * Math.PI) / 180)
  if (layer.type === 'image') {
    const img = getImage(assets[layer.assetId])
    if (img) ctx.drawImage(img, -w / 2, -h / 2, w, h)
  } else if (fontReady(layer.font, layer.weight)) {
    ctx.font = fontSpec(layer.font, layer.weight, fontSize)
    ctx.fillStyle = layer.fill
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(layer.text, 0, 0)
  }
  ctx.restore()
}

function drawPattern(ctx, product, pattern, assets, size) {
  const img = getImage(assets[pattern.assetId])
  if (!img || !product.pattern) return

  let fill = null
  if (pattern.mode === 'repeat') {
    const tile = Math.max(24, Math.round(pattern.scale * 420 * (size / TEXTURE_SIZE)))
    const tileCanvas = document.createElement('canvas')
    tileCanvas.width = tile
    tileCanvas.height = Math.round((tile * img.naturalHeight) / img.naturalWidth)
    tileCanvas.getContext('2d').drawImage(img, 0, 0, tileCanvas.width, tileCanvas.height)
    fill = ctx.createPattern(tileCanvas, 'repeat')
  }

  for (const region of product.pattern.regions) {
    const R = rectPx(region.rect, size)
    ctx.save()
    ctx.beginPath()
    ctx.rect(R.x, R.y, R.w, R.h)
    ctx.clip()
    enterArea(ctx, { mirror: region.mirror }, R)
    if (fill) {
      ctx.fillStyle = fill
      ctx.fillRect(0, 0, R.w, R.h)
    } else {
      // Fit: cover the region once, centred.
      const scale = Math.max(R.w / img.naturalWidth, R.h / img.naturalHeight)
      const w = img.naturalWidth * scale
      const h = img.naturalHeight * scale
      ctx.drawImage(img, (R.w - w) / 2, (R.h - h) / 2, w, h)
    }
    ctx.restore()
  }
}

function strokeDashed(ctx, x, y, w, h, scale) {
  ctx.lineWidth = 5 * scale
  ctx.setLineDash([18 * scale, 12 * scale])
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'
  ctx.strokeRect(x, y, w, h)
  ctx.lineDashOffset = 15 * scale
  ctx.strokeStyle = 'rgba(29,36,51,0.75)'
  ctx.strokeRect(x, y, w, h)
  ctx.setLineDash([])
  ctx.lineDashOffset = 0
}

/**
 * Paints the whole product texture: base color, all-over pattern, then every
 * layer clipped to its print area. With `guides`, outlines the active print
 * area and the selected layer (never included in exports).
 */
export function composeTexture(ctx, product, design, assets, guides = null) {
  const size = ctx.canvas.width
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = design.color
  ctx.fillRect(0, 0, size, size)

  if (design.pattern) drawPattern(ctx, product, design.pattern, assets, size)

  for (const layer of design.layers) {
    const placement = product.placements[layer.placement]
    if (!placement) continue
    const R = rectPx(placement.rect, size)
    ctx.save()
    ctx.beginPath()
    ctx.rect(R.x, R.y, R.w, R.h)
    ctx.clip()
    enterArea(ctx, placement, R)
    drawLayer(ctx, layer, R, assets)
    ctx.restore()
  }

  if (guides) {
    const k = size / TEXTURE_SIZE
    const active = product.placements[guides.placement]
    if (active) {
      const R = rectPx(active.rect, size)
      strokeDashed(ctx, R.x, R.y, R.w, R.h, k)
    }
    const selected = design.layers.find((l) => l.id === guides.selected)
    const placement = selected && product.placements[selected.placement]
    if (placement) {
      const R = rectPx(placement.rect, size)
      const { w, h } = layerSize(selected, R.w, assets)
      ctx.save()
      enterArea(ctx, placement, R)
      ctx.translate(selected.x * R.w, selected.y * R.h)
      ctx.rotate((selected.rotation * Math.PI) / 180)
      ctx.lineWidth = 6 * k
      ctx.strokeStyle = '#2F6BFF'
      ctx.strokeRect(-w / 2, -h / 2, w, h)
      ctx.restore()
    }
  }
  ctx.restore()
}

/** Converts a texture UV into a point inside a placement (0..1 each way), or null. */
export function uvToPlacement(placement, u, v, size = TEXTURE_SIZE) {
  const R = rectPx(placement.rect, size)
  let x = u * size - R.x
  let y = v * size - R.y
  if (placement.rotate) {
    const a = (-placement.rotate * Math.PI) / 180
    const cx = x - R.w / 2
    const cy = y - R.h / 2
    x = cx * Math.cos(a) - cy * Math.sin(a) + R.w / 2
    y = cx * Math.sin(a) + cy * Math.cos(a) + R.h / 2
  }
  if (placement.mirror) x = R.w - x
  const px = x / R.w
  const py = y / R.h
  return px >= 0 && px <= 1 && py >= 0 && py <= 1 ? { x: px, y: py } : null
}

/** Topmost layer under a point in a placement, if any. */
export function hitLayer(layers, placementId, placement, point, assets, size = TEXTURE_SIZE) {
  const R = rectPx(placement.rect, size)
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i]
    if (layer.placement !== placementId) continue
    const { w, h } = layerSize(layer, R.w, assets)
    const dx = (point.x - layer.x) * R.w
    const dy = (point.y - layer.y) * R.h
    const a = (-layer.rotation * Math.PI) / 180
    const lx = dx * Math.cos(a) - dy * Math.sin(a)
    const ly = dx * Math.sin(a) + dy * Math.cos(a)
    if (Math.abs(lx) <= w / 2 + 6 && Math.abs(ly) <= h / 2 + 6) return layer
  }
  return null
}

/** Print resolution of an image layer in dots per inch, or null. */
export function layerDpi(layer, placement, assets) {
  if (layer.type !== 'image') return null
  const img = getImage(assets[layer.assetId])
  if (!img) return null
  const printedWidth = layer.scale * placement.inches[0]
  return Math.round(img.naturalWidth / printedWidth)
}
