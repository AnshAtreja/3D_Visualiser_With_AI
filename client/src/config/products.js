/*
  Every product prints onto one square texture. A product is described by:
  - tiles: texture rectangles [u0, v0, u1, v1] that each cover one surface of
    the model (a shirt panel, the mug wall, the lid of the box...).
  - placements: print areas inside those tiles, with their real size in inches.
    `mirror` flips art for surfaces whose texture runs right-to-left when seen
    from outside (e.g. the back of the shirt). `view` is the model rotation that
    shows that placement to the camera.
  - mapUV: for models without usable UVs (made with Forma), returns which tile
    a triangle belongs to and where on it, from its position and normal.
    The T-shirt keeps its own sewing-pattern UVs, so it has no mapUV.
*/

// Area that always keeps the plain product color (insides, handles, seams).
export const BASE_TILE = [0.975, 0.975, 1, 1]

const sub = (tile, s0, t0, s1, t1) => [
  tile[0] + (tile[2] - tile[0]) * s0,
  tile[1] + (tile[3] - tile[1]) * t0,
  tile[0] + (tile[2] - tile[0]) * s1,
  tile[1] + (tile[3] - tile[1]) * t1,
]

const centered = (cu, cv, width, [wIn, hIn]) => {
  const height = (width * hIn) / wIn
  return [cu - width / 2, cv - height / 2, cu + width / 2, cv + height / 2]
}

// ---------- T-shirt (native UVs, measured from the model's panels) ----------
// front u 0.015-0.500, v 0.018-0.719 · back u 0.505-0.989, v 0.021-0.719
// wearer's right sleeve u 0.015-0.383, v 0.723-0.937 (laid out upside down)
// wearer's left sleeve u 0.388-0.754, v 0.726-0.937

// ---------- Mug ----------
const mugWall = [0, 0, 1, 1 / 3]

// ---------- Cap ----------
const capFront = [0, 0.4, 0.5, 0.65]

// ---------- Tote ----------
const toteFront = [0, 0.4, 0.45, 0.9]
const toteBack = [0.5, 0.4, 0.95, 0.9]

// ---------- Box ----------
const boxLidTop = [0, 0.62, 0.3, 0.92]
const boxLidFront = [0.32, 0.62, 0.62, 0.671]
const boxBaseFront = [0.32, 0.7, 0.62, 0.865]
const boxBaseSides = [0.65, 0.62, 0.95, 0.785]
const boxLidSides = [0.65, 0.8, 0.95, 0.851]

const wrap01 = (s) => s - Math.floor(s)

export const Products = {
  tshirt: {
    id: 'tshirt',
    label: 'T-shirt',
    icon: 'shirt',
    model: '/models/tshirt.glb',
    defaultColor: '#EFBD48',
    finish: 'fabric',
    sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    homeView: { yaw: 0, pitch: 0 },
    pattern: { regions: [{ rect: [0, 0, 1, 1] }] },
    placements: {
      front: { label: 'Front', rect: centered(0.2575, 0.36, 0.3, [12, 16]), inches: [12, 16], view: { yaw: 0, pitch: 0 } },
      back: { label: 'Back', rect: centered(0.747, 0.35, 0.3, [12, 16]), inches: [12, 16], view: { yaw: Math.PI, pitch: 0 } },
      leftSleeve: {
        label: 'Left sleeve',
        rect: centered(0.571, 0.81, 0.09, [3.5, 3.5]),
        inches: [3.5, 3.5],
        view: { yaw: -Math.PI / 2, pitch: 0 },
      },
      rightSleeve: {
        label: 'Right sleeve',
        rect: centered(0.199, 0.81, 0.09, [3.5, 3.5]),
        inches: [3.5, 3.5],
        rotate: 180, // this panel is laid out upside down
        view: { yaw: Math.PI / 2, pitch: 0 },
      },
    },
  },

  cap: {
    id: 'cap',
    label: 'Cap',
    icon: 'cap',
    model: '/models/cap.glb',
    defaultColor: '#2F5D45',
    finish: 'fabric',
    fit: 0.85,
    sizes: null,
    homeView: { yaw: -0.5, pitch: 0.25 },
    pattern: null,
    placements: {
      front: { label: 'Front panel', rect: sub(capFront, 0.27, 0.3, 0.73, 0.8), inches: [3.4, 1.9], view: { yaw: 0, pitch: 0.2 } },
    },
    mapUV(part, p, n) {
      if (part !== 'crown') return null
      const outward = n.x * p.x + n.y * p.y + n.z * p.z > 0
      if (!outward || n.z < 0.3) return null
      return { tile: capFront, s: (p.x + 0.095) / 0.19, t: (0.095 - p.y) / 0.095 }
    },
  },

  mug: {
    id: 'mug',
    label: 'Mug',
    icon: 'mug',
    model: '/models/mug.glb',
    defaultColor: '#F1EDE4',
    finish: 'ceramic',
    sizes: null,
    homeView: { yaw: -0.35, pitch: 0.15 },
    pattern: { regions: [{ rect: mugWall }] },
    placements: {
      // The wrap runs all the way round; the seam sits under the handle.
      wrap: { label: 'Wrap', rect: sub(mugWall, 0.05, 0.1, 0.95, 0.9), inches: [9.5, 2.9], view: { yaw: 0, pitch: 0.1 }, start: { x: 0.78, y: 0.5 } },
    },
    mapUV(part, p, n) {
      if (part !== 'body' || Math.abs(n.y) > 0.6) return null
      const radius = Math.hypot(p.x, p.z)
      if (radius < 0.0425 || n.x * p.x + n.z * p.z < 0) return null // inside wall
      const angle = Math.atan2(p.x, p.z) // 0 at the front, +PI/2 at the handle
      return { tile: mugWall, s: wrap01((angle - Math.PI / 2) / (2 * Math.PI)), t: (0.096 - p.y) / 0.092, wraps: true }
    },
  },

  tote: {
    id: 'tote',
    label: 'Tote bag',
    icon: 'tote',
    model: '/models/tote.glb',
    defaultColor: '#F1EDE4',
    finish: 'canvas',
    sizes: null,
    homeView: { yaw: -0.3, pitch: 0 },
    pattern: { regions: [{ rect: toteFront }, { rect: toteBack, mirror: true }] },
    placements: {
      front: { label: 'Front', rect: sub(toteFront, 0.12, 0.12, 0.88, 0.82), inches: [10.8, 11], view: { yaw: 0, pitch: 0 } },
      back: { label: 'Back', rect: sub(toteBack, 0.12, 0.12, 0.88, 0.82), inches: [10.8, 11], mirror: true, view: { yaw: Math.PI, pitch: 0 } },
    },
    mapUV(part, p, n) {
      if (part !== 'bag') return null
      const s = (p.x + 0.18) / 0.36
      const t = (0.4 - p.y) / 0.4
      if (n.z > 0.7) return { tile: toteFront, s, t }
      if (n.z < -0.7) return { tile: toteBack, s, t }
      return null
    },
  },

  box: {
    id: 'box',
    label: 'Box',
    icon: 'box',
    model: '/models/box.glb',
    defaultColor: '#F2B5B8',
    finish: 'card',
    fit: 0.72, // a cube looks bigger than its width once tilted to show the lid
    sizes: null,
    homeView: { yaw: -0.5, pitch: 0.45 },
    pattern: {
      regions: [{ rect: boxLidTop }, { rect: boxLidFront }, { rect: boxBaseFront }, { rect: boxBaseSides }, { rect: boxLidSides }],
    },
    placements: {
      lid: { label: 'Lid', rect: sub(boxLidTop, 0.1, 0.1, 0.9, 0.9), inches: [6.5, 6.5], view: { yaw: 0, pitch: 0.95 } },
      front: { label: 'Front', rect: sub(boxBaseFront, 0.1, 0.3, 0.9, 0.9), inches: [6.3, 2.6], view: { yaw: 0, pitch: 0.15 } },
    },
    mapUV(part, p, n) {
      if (part === 'lid') {
        if (n.y > 0.7) return { tile: boxLidTop, s: (p.x + 0.103) / 0.206, t: (p.z + 0.103) / 0.206 }
        if (n.z > 0.7) return { tile: boxLidFront, s: (p.x + 0.103) / 0.206, t: (0.125 - p.y) / 0.035 }
        if (Math.abs(n.y) < 0.3) return { tile: boxLidSides, s: wrap01((p.x - p.z) / 0.412), t: (0.125 - p.y) / 0.035 }
        return null
      }
      if (part === 'base') {
        if (n.z > 0.7) return { tile: boxBaseFront, s: (p.x + 0.1) / 0.2, t: (0.11 - p.y) / 0.11 }
        if (Math.abs(n.y) < 0.3) return { tile: boxBaseSides, s: wrap01((p.x - p.z) / 0.4), t: (0.11 - p.y) / 0.11 }
      }
      return null
    },
  },
}

export const ProductList = Object.values(Products)

export const firstPlacement = (product) => Object.keys(product.placements)[0]
