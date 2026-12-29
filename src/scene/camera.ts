import { PerspectiveCamera, Vector2 } from 'three'
import { framing as f, frameFor, size, walking } from '../config'
import { turnDelta } from './walking'

export function createCamera(canvas: HTMLCanvasElement, requestFrame: () => void) {
  const root = new PerspectiveCamera(f.fov, 1, f.near, f.far)
  root.name = 'Tabletop camera'
  let distance = f.distance,
    target = f.target,
    zoom = 1,
    yaw = 0,
    goal = 0
  let lift: number | undefined
  let elevation = f.elevation,
    pitch = f.elevation
  const last = new Vector2()
  let orbiting = false
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return
    orbiting = true
    last.set(e.clientX, e.clientY)
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!orbiting || e.pointerType !== 'mouse') return
    goal -= (e.clientX - last.x) * f.rotateSpeed
    pitch = Math.min(
      f.maxElevation,
      Math.max(f.minElevation, pitch + (e.clientY - last.y) * f.rotateSpeed * 0.5),
    )
    last.set(e.clientX, e.clientY)
    requestFrame()
  })
  canvas.addEventListener('lostpointercapture', (e) => {
    if (e.pointerType === 'mouse') orbiting = false
  })
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      zoom = Math.max(f.minZoom, Math.min(f.maxZoom, zoom * Math.exp(f.zoomSpeed * e.deltaY)))
      requestFrame()
    },
    { passive: false },
  )
  function resize(width: number, height: number) {
    root.aspect = width / height
    const lens = frameFor(root.aspect)
    target = lens.target
    distance = lens.distance
    root.updateProjectionMatrix()
  }
  function update(dt: number, state: { bearing: number; speed: number }, height: number) {
    if (!orbiting && state.speed > 0) {
      goal = state.bearing + Math.PI + walking.shoulder
      pitch = f.walkingElevation
    }
    const ease = 1 - Math.exp(-walking.follow * dt)
    yaw += turnDelta(goal, yaw) * ease
    elevation += (pitch - elevation) * ease
    lift ??= height - size.moon
    lift += (height - size.moon - lift) * ease
    const range = distance * zoom,
      y = target + lift
    const flat = range * Math.cos(elevation)
    root.position.set(flat * Math.sin(yaw), y + range * Math.sin(elevation), flat * Math.cos(yaw))
    root.lookAt(0, y, 0)
    return (
      Math.abs(turnDelta(goal, yaw)) + Math.abs(pitch - elevation) + Math.abs(height - size.moon - lift) >
      0.0001
    )
  }
  return {
    root,
    parts: {
      resize,
      get yaw() {
        return yaw
      },
    },
    update,
  }
}
