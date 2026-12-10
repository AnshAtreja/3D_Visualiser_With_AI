import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { easing } from 'maath'

import state from '../store'
import { reducedMotion } from '../config/motion'
import { view } from './view'

const TAN_HALF_FOV = Math.tan((40 / 2) * (Math.PI / 180)) // matches the Canvas fov
const MODEL_SIZE = 0.9
const TOP_BAR = 60

// On phones the model has to fit in the space above the text or tool panel,
// whose height depends on the screen, so measure it and frame the model there.
function phoneTarget(size) {
  const selector = state.current === 'home' ? '.home-copy' : '.tool-panel'
  const element = document.querySelector(selector)
  // The home page scrolls: measure where the text sits before any scrolling.
  const scrolled = element?.closest('.home')?.scrollTop ?? 0
  const obstacle = element && element.getBoundingClientRect().top + scrolled
  const bottom = (obstacle ?? size.height * 0.5) - 12
  const available = Math.max(140, bottom - TOP_BAR)
  const desired = Math.min(available * 0.9, size.width * 0.75)

  const z = (MODEL_SIZE * size.height) / (2 * TAN_HALF_FOV * desired)
  const pxPerUnit = size.height / (2 * z * TAN_HALF_FOV)
  const centerPx = TOP_BAR + available / 2
  return [0, (centerPx - size.height / 2) / pxPerUnit, z]
}

// Frames the model for the screen and layout, and turns it: towards the print
// area being edited, by the user's drag, gently on the home page, or a full
// turn while a turntable video records.
const CameraRig = ({ children }) => {
  const group = useRef()

  useFrame(({ camera, clock, size }, delta) => {
    const isHome = state.current === 'home'
    const isNarrow = size.width < 1100

    let target
    if (size.width < 720) target = phoneTarget(size)
    else if (isHome) target = isNarrow ? [-0.5, 0, 2.5] : [-0.5, 0, 2.1]
    else target = isNarrow ? [-0.22, 0.05, 2.4] : [-0.16, 0.05, 2.1]
    easing.damp3(camera.position, target, 0.3, delta)

    if (view.spinning) {
      view.targetYaw += delta * ((Math.PI * 2) / 5)
      view.yaw = view.targetYaw
      view.pitch = view.targetPitch
    } else {
      const sway = isHome && !reducedMotion ? Math.sin(clock.elapsedTime * 0.5) * 0.35 : 0
      view.yaw += (view.targetYaw + sway - view.yaw) * (1 - Math.exp(-delta * 7))
      view.pitch += (view.targetPitch - view.pitch) * (1 - Math.exp(-delta * 7))
    }
    group.current.rotation.set(view.pitch, view.yaw, 0)
  })

  return <group ref={group}>{children}</group>
}

export default CameraRig
