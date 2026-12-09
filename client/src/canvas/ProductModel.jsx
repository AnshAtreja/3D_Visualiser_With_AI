import { useEffect, useMemo, useRef } from 'react'
import { useGLTF } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { Box3, CanvasTexture, MeshPhysicalMaterial, MeshStandardMaterial, SRGBColorSpace, Vector3 } from 'three'
import { subscribe } from 'valtio'

import state from '../store'
import { moveLayer, record, selectLayer, setPlacement } from '../store/actions'
import { Products } from '../config/products'
import { TEXTURE_SIZE, composeTexture, hitLayer, uvToPlacement } from '../print/compose'
import { setAssetListener } from '../print/assets'
import { withPrintUVs } from './uv'
import { view } from './view'

const MODEL_SIZE = 0.9

const finishes = {
  fabric: () => new MeshStandardMaterial({ roughness: 1, metalness: 0 }),
  canvas: () => new MeshStandardMaterial({ roughness: 0.95, metalness: 0 }),
  card: () => new MeshStandardMaterial({ roughness: 0.7, metalness: 0 }),
  ceramic: () => new MeshPhysicalMaterial({ roughness: 0.25, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.15 }),
}

// Builds the meshes once per product: print UVs, one shared material, and a
// scale that makes every product about the same size on screen.
function usePrintableModel(product) {
  const { scene, materials } = useGLTF(product.model)

  return useMemo(() => {
    scene.updateMatrixWorld(true)
    const parts = []
    scene.traverse((obj) => {
      if (!obj.isMesh) return
      let geometry = obj.geometry.clone().applyMatrix4(obj.matrixWorld)
      if (product.mapUV) geometry = withPrintUVs(geometry, obj.name, product.mapUV)
      parts.push({ name: obj.name, geometry })
    })

    const box = new Box3()
    parts.forEach((p) => {
      p.geometry.computeBoundingBox()
      box.union(p.geometry.boundingBox)
    })
    const size = box.getSize(new Vector3())
    const center = box.getCenter(new Vector3())
    const scale = (MODEL_SIZE * (product.fit ?? 1)) / Math.max(size.x, size.y, size.z)
    // Centre every product on the origin so it turns about its middle.
    // (Print UVs are computed above, before this move.)
    parts.forEach((p) => p.geometry.translate(-center.x, -center.y, -center.z))

    let material
    if (product.id === 'tshirt') {
      // Keep the fabric weave (normal map); drop the broken baked shading.
      material = Object.values(materials)[0].clone()
      material.aoMap = null
      material.roughness = 1
    } else {
      material = finishes[product.finish]()
    }
    material.color.set('#ffffff')

    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = TEXTURE_SIZE
    const texture = new CanvasTexture(canvas)
    texture.flipY = false
    texture.colorSpace = SRGBColorSpace
    material.map = texture
    material.needsUpdate = true

    return { parts, material, texture, canvas, scale }
  }, [scene, materials, product])
}

const ProductModel = ({ productId }) => {
  const product = Products[productId]
  const { parts, material, texture, canvas, scale } = usePrintableModel(product)
  const invalidate = useThree((s) => s.invalidate)
  const ctx = useMemo(() => canvas.getContext('2d'), [canvas])
  const frame = useRef(0)

  // Repaint the texture whenever the design (or an image/font it uses) changes.
  useEffect(() => {
    const paint = () => {
      frame.current = 0
      const editing = state.current === 'customizer' && state.showGuides
      composeTexture(
        ctx,
        product,
        state.designs[product.id],
        state.assets,
        editing ? { placement: state.activePlacement, selected: state.selectedLayerId } : null,
      )
      texture.needsUpdate = true
      invalidate()
    }
    const schedule = () => {
      if (!frame.current) frame.current = requestAnimationFrame(paint)
    }
    paint()
    setAssetListener(schedule)
    const unsubscribe = subscribe(state, schedule)
    return () => {
      unsubscribe()
      cancelAnimationFrame(frame.current)
    }
  }, [ctx, product, texture, invalidate])

  useEffect(() => () => texture.dispose(), [texture])

  // Pointer: drag prints around on the model; click a print area to edit it.
  const placementAt = (uv) => {
    for (const [id, placement] of Object.entries(product.placements)) {
      const point = uvToPlacement(placement, uv.x, uv.y)
      if (point) return { id, placement, point }
    }
    return null
  }

  const onPointerDown = (e) => {
    if (state.current !== 'customizer' || !e.uv) return
    const hit = placementAt(e.uv)
    if (!hit) return
    const layer = hitLayer(state.designs[product.id].layers, hit.id, hit.placement, hit.point, state.assets)
    if (!layer) return
    e.stopPropagation()
    record(`drag:${layer.id}`)
    selectLayer(layer.id)
    view.layerDrag = { id: layer.id, placement: hit.id, dx: layer.x - hit.point.x, dy: layer.y - hit.point.y }
    e.target.setPointerCapture?.(e.pointerId)
  }

  const onPointerMove = (e) => {
    const drag = view.layerDrag
    if (!drag || !e.uv) return
    const point = uvToPlacement(product.placements[drag.placement], e.uv.x, e.uv.y)
    if (point) moveLayer(drag.id, point.x + drag.dx, point.y + drag.dy)
  }

  const endDrag = (e) => {
    if (!view.layerDrag) return
    view.layerDrag = null
    e.target.releasePointerCapture?.(e.pointerId)
  }

  const onClick = (e) => {
    if (state.current !== 'customizer' || !e.uv || e.delta > 4) return
    const hit = placementAt(e.uv)
    if (!hit) return
    if (!hitLayer(state.designs[product.id].layers, hit.id, hit.placement, hit.point, state.assets)) {
      selectLayer(null)
      if (hit.id !== state.activePlacement) setPlacement(hit.id)
    }
  }

  return (
    <group scale={scale}>
      {parts.map((part) => (
        <mesh
          key={part.name}
          geometry={part.geometry}
          material={material}
          castShadow
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onClick={onClick}
        />
      ))}
    </group>
  )
}

Object.values(Products).forEach((p) => useGLTF.preload(p.model))

export default ProductModel
