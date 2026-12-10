import { useEffect } from 'react'

import { view } from './view'

// Drag on an element to turn the model (unless a print is being dragged on
// it, which the model handles itself). On touch screens, give the element
// `touch-action: pan-y` to keep vertical swipes for scrolling.
export default function useTurnByDrag(element) {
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
    // Move/up on window so the turn continues outside the element without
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
