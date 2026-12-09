// Loaded images and fonts, shared by the 3D texture and the print-file export.
const images = new Map() // src -> { img, ready }
const fonts = new Set()
let onReady = () => {}

export const setAssetListener = (fn) => {
  onReady = fn
}

export function getImage(src) {
  if (!src) return null
  let entry = images.get(src)
  if (!entry) {
    const img = new Image()
    entry = { img, ready: false }
    images.set(src, entry)
    img.onload = () => {
      entry.ready = true
      onReady()
    }
    img.src = src
  }
  return entry.ready ? entry.img : null
}

export const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const cached = getImage(src)
    if (cached) return resolve(cached)
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not load an image in the design.'))
    img.src = src
  })

export const fontSpec = (font, weight, size) => `${weight} ${size}px "${font}"`

// Returns true when the font can be drawn now; otherwise loads it and calls
// the listener when it is ready.
export function fontReady(font, weight) {
  const key = `${font}:${weight}`
  if (fonts.has(key)) return true
  if (document.fonts.check(fontSpec(font, weight, 64))) {
    fonts.add(key)
    return true
  }
  document.fonts.load(fontSpec(font, weight, 64)).then(() => {
    fonts.add(key)
    onReady()
  })
  return false
}
