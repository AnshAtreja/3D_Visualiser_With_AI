// Loaded images and fonts, shared by the 3D texture and the print-file export.
const images = new Map() // src -> { img, ready }
const fonts = new Set()
let onReady = () => {}

export const setAssetListener = (fn) => {
  onReady = fn
}

function entryFor(src) {
  let entry = images.get(src)
  if (!entry) {
    const img = new Image()
    entry = { img, ready: false }
    entry.loaded = new Promise((resolve, reject) => {
      img.onload = () => {
        entry.ready = true
        onReady()
        resolve(img)
      }
      img.onerror = () => reject(new Error('Could not load an image in the design.'))
    })
    entry.loaded.catch(() => {})
    images.set(src, entry)
    img.src = src
  }
  return entry
}

export function getImage(src) {
  if (!src) return null
  const entry = entryFor(src)
  return entry.ready ? entry.img : null
}

// Resolves with the same cached image getImage returns once it has loaded.
export const loadImage = (src) => entryFor(src).loaded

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
