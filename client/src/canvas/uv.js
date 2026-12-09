import { BufferAttribute, Vector3 } from 'three'

import { BASE_TILE } from '../config/products'

const BASE_U = (BASE_TILE[0] + BASE_TILE[2]) / 2
const BASE_V = (BASE_TILE[1] + BASE_TILE[3]) / 2
const clamp01 = (x) => Math.min(1, Math.max(0, x))

/**
 * Gives a Forma-made part print UVs: each triangle goes to the tile the
 * product's mapUV picks (or the plain-color tile).
 */
export function withPrintUVs(geometry, part, mapUV) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone()
  const pos = g.attributes.position
  const uv = new Float32Array(pos.count * 2)
  const a = new Vector3()
  const b = new Vector3()
  const c = new Vector3()
  const n = new Vector3()
  const ab = new Vector3()
  const ac = new Vector3()

  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i)
    b.fromBufferAttribute(pos, i + 1)
    c.fromBufferAttribute(pos, i + 2)
    n.crossVectors(ab.subVectors(b, a), ac.subVectors(c, a)).normalize()
    const centroid = new Vector3().add(a).add(b).add(c).divideScalar(3)
    const hit = mapUV(part, centroid, n)

    if (!hit) {
      for (let k = 0; k < 3; k++) uv.set([BASE_U, BASE_V], (i + k) * 2)
      continue
    }

    const st = [a, b, c].map((p) => {
      const r = mapUV(part, p, n) ?? hit
      return [r.s, r.t]
    })
    // Triangles that cross the seam of a wrapped surface (the mug) would
    // otherwise smear the whole tile.
    if (hit.wraps && Math.max(...st.map((x) => x[0])) - Math.min(...st.map((x) => x[0])) > 0.5) {
      st.forEach((x) => {
        if (x[0] < 0.5) x[0] += 1
      })
    }
    const [u0, v0, u1, v1] = hit.tile
    st.forEach(([s, t], k) => {
      uv[(i + k) * 2] = u0 + clamp01(s) * (u1 - u0)
      uv[(i + k) * 2 + 1] = v0 + clamp01(t) * (v1 - v0)
    })
  }

  // Keeps the model's own smooth normals (copied by toNonIndexed).
  g.setAttribute('uv', new BufferAttribute(uv, 2))
  return g
}
