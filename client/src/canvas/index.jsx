import { Suspense, useEffect } from 'react'
import { Canvas } from '@react-three/fiber'
import { ContactShadows, Environment } from '@react-three/drei'
import { useSnapshot } from 'valtio'

import state from '../store'
import { Products } from '../config/products'
import CameraRig from './CameraRig'
import ProductModel from './ProductModel'
import { view } from './view'

// Drag anywhere on the stage to turn the model (unless a print is being
// dragged on it, which the model handles itself).
function useTurnByDrag(element) {
  useEffect(() => {
    if (!element) return
    let last = null
    const down = (e) => {
      if (view.layerDrag || view.spinning || e.button > 0) return
      last = { x: e.clientX, y: e.clientY }
      element.style.cursor = 'grabbing'
    }
    const move = (e) => {
      if (!last || view.layerDrag) return
      view.targetYaw += (e.clientX - last.x) * 0.01
      view.targetPitch = Math.max(-0.5, Math.min(1.1, view.targetPitch + (e.clientY - last.y) * 0.006))
      last = { x: e.clientX, y: e.clientY }
    }
    const up = () => {
      last = null
      element.style.cursor = ''
    }
    // Move/up on window so the turn continues outside the stage without
    // capturing the pointer (which would stop clicks reaching the model).
    element.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      element.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [element])
}

const CanvasModel = ({ stage }) => {
  const snap = useSnapshot(state)
  useTurnByDrag(stage)

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [0, 0, 2.5], fov: 40 }}
      gl={{ preserveDrawingBuffer: true, antialias: true }}
      aria-label={`3D preview of your ${Products[snap.model].label.toLowerCase()}`}
    >
      <ambientLight intensity={0.45} />
      <directionalLight position={[2, 3, 4]} intensity={0.6} />
      <Environment preset="city" />
      <CameraRig>
        <Suspense fallback={null}>
          <ProductModel key={snap.model} productId={snap.model} />
        </Suspense>
      </CameraRig>
      <ContactShadows position={[0, -0.55, 0]} opacity={0.25} scale={3} blur={2.6} far={1.2} />
    </Canvas>
  )
}

export default CanvasModel
