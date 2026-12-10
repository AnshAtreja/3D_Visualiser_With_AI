import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { ContactShadows, Environment } from '@react-three/drei'
import { useSnapshot } from 'valtio'

import state from '../store'
import { Products } from '../config/products'
import CameraRig from './CameraRig'
import ProductModel from './ProductModel'
import useTurnByDrag from './useTurnByDrag'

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
