import state, { currentDesign, currentProduct } from '../store'
import { view } from '../canvas/view'
import { TEXTURE_SIZE, composeTexture, drawLayer } from './compose'

const nextFrames = (n = 3) =>
  new Promise((resolve) => {
    const step = () => (n-- <= 0 ? resolve() : requestAnimationFrame(step))
    requestAnimationFrame(step)
  })

const stageCanvas = () => document.querySelector('.canvas-layer canvas')

const download = (href, fileName) => {
  const link = document.createElement('a')
  link.href = href
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
}

// Runs `fn` with the print-area outlines hidden from the 3D view.
async function withoutGuides(fn) {
  const before = state.showGuides
  state.showGuides = false
  await nextFrames()
  try {
    return await fn()
  } finally {
    state.showGuides = before
  }
}

export const captureMockup = () => withoutGuides(() => stageCanvas()?.toDataURL('image/png') ?? null)

export async function downloadMockup() {
  const url = await captureMockup()
  if (url) download(url, `${currentProduct().id}-mockup.png`)
}

/** Records one full turn of the model as a WebM video. */
export async function recordTurntable(onProgress = () => {}) {
  const canvas = stageCanvas()
  if (!canvas?.captureStream || typeof MediaRecorder === 'undefined') {
    throw new Error('This browser can’t record video from the page. Try Chrome, Edge or Firefox.')
  }
  const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t))
  const recorder = new MediaRecorder(canvas.captureStream(60), { mimeType: type, videoBitsPerSecond: 8_000_000 })
  const chunks = []
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data)

  return withoutGuides(
    () =>
      new Promise((resolve) => {
        const startYaw = view.targetYaw
        const startPitch = view.targetPitch
        view.targetPitch = 0.12
        recorder.onstop = () => {
          view.spinning = false
          view.targetYaw = startYaw + Math.PI * 2
          view.targetPitch = startPitch
          download(URL.createObjectURL(new Blob(chunks, { type: 'video/webm' })), `${currentProduct().id}-360.webm`)
          resolve()
        }
        recorder.start()
        view.spinning = true
        const started = performance.now()
        const tick = () => {
          const progress = Math.min(1, (performance.now() - started) / 5000)
          onProgress(progress)
          if (progress < 1) requestAnimationFrame(tick)
          else recorder.stop()
        }
        requestAnimationFrame(tick)
      }),
  )
}

/**
 * Print-ready files: one transparent PNG per print area at 300 DPI, plus the
 * full panel layout when the design uses an all-over pattern.
 */
export async function exportPrintFiles(dpi = 300) {
  const product = currentProduct()
  const design = currentDesign()
  const files = []

  for (const [id, placement] of Object.entries(product.placements)) {
    const layers = design.layers.filter((l) => l.placement === id)
    if (!layers.length) continue
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(placement.inches[0] * dpi)
    canvas.height = Math.round(placement.inches[1] * dpi)
    const ctx = canvas.getContext('2d')
    const R = { x: 0, y: 0, w: canvas.width, h: canvas.height }
    layers.forEach((layer) => drawLayer(ctx, layer, R, state.assets))
    files.push({ name: `${product.id}-${id}-${dpi}dpi.png`, canvas })
  }

  if (design.pattern && product.pattern) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = TEXTURE_SIZE * 2
    composeTexture(canvas.getContext('2d'), product, design, state.assets)
    files.push({ name: `${product.id}-panel-layout.png`, canvas })
  }

  for (const file of files) {
    const blob = await new Promise((r) => file.canvas.toBlob(r, 'image/png'))
    download(URL.createObjectURL(blob), file.name)
    await new Promise((r) => setTimeout(r, 350))
  }
  return files.map((f) => f.name)
}
