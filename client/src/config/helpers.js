export const reader = (file) =>
  new Promise((resolve, reject) => {
    const fileReader = new FileReader()
    fileReader.onload = () => resolve(fileReader.result)
    fileReader.onerror = () => reject(fileReader.error)
    fileReader.readAsDataURL(file)
  })

export const getContrastingColor = (color) => {
  const hex = color.replace('#', '')
  const r = parseInt(hex.substring(0, 2), 16)
  const g = parseInt(hex.substring(2, 4), 16)
  const b = parseInt(hex.substring(4, 6), 16)
  const brightness = (r * 299 + g * 587 + b * 114) / 1000
  return brightness > 150 ? '#1D2433' : '#FFFFFF'
}

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not read that image.'))
    img.src = src
  })

/**
 * Makes a flat, edge-connected background transparent (for example the white
 * square around an AI-generated logo), so the logo sits on the product instead
 * of looking like a sticker. Images whose border is not one flat color, or that
 * already have transparency, are returned unchanged.
 */
export const removeFlatBackground = async (src, { tolerance = 42 } = {}) => {
  const img = await loadImage(src)
  const maxSide = 1024
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.max(1, Math.round(img.naturalWidth * scale))
  const h = Math.max(1, Math.round(img.naturalHeight * scale))

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(img, 0, 0, w, h)
  const image = ctx.getImageData(0, 0, w, h)
  const px = image.data

  // Collect the border pixels.
  const border = []
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x)
  for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1)

  // Already transparent around the edges: nothing to do.
  const transparentEdges = border.filter((i) => px[i * 4 + 3] < 16).length
  if (transparentEdges / border.length > 0.5) return src

  // Use the average of the four corners as the background color.
  const corners = [0, w - 1, (h - 1) * w, h * w - 1]
  const bg = [0, 1, 2].map((c) => corners.reduce((sum, i) => sum + px[i * 4 + c], 0) / 4)
  const distance = (i) => {
    const o = i * 4
    const dr = px[o] - bg[0]
    const dg = px[o + 1] - bg[1]
    const db = px[o + 2] - bg[2]
    return Math.sqrt(dr * dr + dg * dg + db * db)
  }

  // Only knock out when most of the border really is one flat color.
  const flatEdges = border.filter((i) => distance(i) < tolerance).length
  if (flatEdges / border.length < 0.7) return src

  // Flood fill from the border through similar colors.
  const cleared = new Uint8Array(w * h)
  const stack = border.filter((i) => distance(i) < tolerance)
  stack.forEach((i) => (cleared[i] = 1))
  while (stack.length) {
    const i = stack.pop()
    const x = i % w
    const neighbours = []
    if (x > 0) neighbours.push(i - 1)
    if (x < w - 1) neighbours.push(i + 1)
    if (i >= w) neighbours.push(i - w)
    if (i < w * (h - 1)) neighbours.push(i + w)
    for (const n of neighbours) {
      if (!cleared[n] && distance(n) < tolerance) {
        cleared[n] = 1
        stack.push(n)
      }
    }
  }

  // Clear the background, and soften the edge pixels next to it.
  const soft = tolerance * 2.2
  for (let i = 0; i < w * h; i++) {
    if (cleared[i]) {
      px[i * 4 + 3] = 0
      continue
    }
    const x = i % w
    const touchesCleared =
      (x > 0 && cleared[i - 1]) ||
      (x < w - 1 && cleared[i + 1]) ||
      (i >= w && cleared[i - w]) ||
      (i < w * (h - 1) && cleared[i + w])
    if (touchesCleared) {
      const d = distance(i)
      if (d < soft) px[i * 4 + 3] = Math.round(px[i * 4 + 3] * (d / soft))
    }
  }

  ctx.putImageData(image, 0, 0)
  return canvas.toDataURL('image/png')
}
