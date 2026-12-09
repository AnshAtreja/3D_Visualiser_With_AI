// Shared, non-React view state for the 3D model: where it is turned to, and
// what the pointer is doing. Read every frame by the camera rig.
export const view = {
  yaw: 0,
  pitch: 0,
  targetYaw: 0,
  targetPitch: 0,
  spinning: false, // turntable export in progress
  layerDrag: null, // { id, dx, dy } while a print is being dragged on the model
}

const TAU = Math.PI * 2

// Turn to a view along the shortest way round.
export function requestView({ yaw = 0, pitch = 0 } = {}) {
  const current = view.targetYaw
  const delta = ((((yaw - current) % TAU) + TAU + Math.PI) % TAU) - Math.PI
  view.targetYaw = current + delta
  view.targetPitch = pitch
}
