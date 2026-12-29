import { Quaternion, Vector2, Vector3, type Group } from 'three'
import { size, walking as tune } from '../config'
import { getSurfaceHeight } from './planet'
import type { createCharacter } from './character'

export type Collider = { center: Vector3; radius: number }
const up = new Vector3(0, 1, 0)
export function turnDelta(to: number, from: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from))
}

export function createWalking(
  planetPivot: Group,
  keeper: ReturnType<typeof createCharacter>,
  obstacles: Collider[],
) {
  const velocity = new Vector2(),
    step = new Vector2(),
    outward = new Vector2()
  const axis = new Vector3(),
    center = new Vector3(),
    sample = new Vector3()
  const roll = new Quaternion(),
    inverse = new Quaternion()
  const { feet, pole, armL, body } = keeper.parts
  const grip = pole.position.clone()
  const tip = new Vector3(0, -0.779, 0)
    .applyQuaternion(pole.quaternion)
    .add(grip)
    .applyQuaternion(armL.quaternion)
    .add(armL.position)
    .add(body.position)
  const slide = new Vector3(0, 1, 0).applyQuaternion(pole.quaternion)
  // The keeper faces local +Z. Start facing up the trail, away from the lens.
  const state = { speed: 0, heading: Math.PI, bearing: Math.PI }
  // Invert the current roll to query the local moon directly under each contact.
  function ground(x: number, z: number) {
    let y = size.moon
    for (let i = 0; i < 3; i++) {
      sample.set(x, y, z).applyQuaternion(inverse)
      const r = getSurfaceHeight(sample)
      y = Math.sqrt(r * r - x * x - z * z)
    }
    return y
  }
  function settle() {
    inverse.copy(planetPivot.quaternion).invert()
    const h = ground(0, 0),
      s = Math.sin(state.heading),
      c = Math.cos(state.heading)
    keeper.root.position.set(0, h, 0)
    keeper.root.quaternion.setFromAxisAngle(up, state.heading)
    const under = (x: number, z: number) => ground(c * x + s * z, c * z - s * x) - h
    for (const { leg, footprint } of feet) {
      let support = -Infinity
      for (const point of footprint) {
        support = Math.max(support, under(leg.position.x + point.x, point.z) - point.y)
      }
      leg.position.y = support - 0.002
    }
    pole.position.copy(grip).addScaledVector(slide, (under(tip.x, tip.z) - tip.y - 0.006) / Math.cos(0.12))
  }

  // Resolve circles in the tangent plane using arc distance. Retain tangential
  // motion so a glancing walk slides along a prop instead of sticking to it.
  function constrain() {
    for (let pass = 0; pass < 2; pass++)
      for (const obstacle of obstacles) {
        center.copy(obstacle.center).applyQuaternion(planetPivot.quaternion)
        if (center.y < 0) continue
        const distance = Math.acos(Math.min(1, center.y)) * size.moon
        const clearance = distance - obstacle.radius - tune.radius
        if (clearance >= step.length()) continue
        outward.set(-center.x, -center.z).normalize()
        const inward = -step.dot(outward)
        if (inward > clearance) step.addScaledVector(outward, inward - clearance)
      }
  }

  function advance(dt: number, input: Vector2) {
    const rate = input.lengthSq() ? tune.acceleration : tune.braking
    velocity.lerp(input, 1 - Math.exp(-rate * dt)).clampLength(0, 1)
    if (velocity.lengthSq() < 1e-7) velocity.set(0, 0)
    step.copy(velocity).multiplyScalar(dt * tune.speed)
    constrain()
    const travel = step.length()
    state.speed = travel > 1e-9 ? travel / dt : 0
    if (travel > 1e-9) {
      // Rotate the contacted patch opposite the requested tangent velocity.
      // No latitude, longitude or Euler frame is reconstructed at either pole.
      axis.set(-step.y, 0, step.x).normalize()
      roll.setFromAxisAngle(axis, travel / size.moon)
      planetPivot.quaternion.premultiply(roll).normalize()
      // A glancing collision can turn the actual step away from the input.
      state.bearing = Math.atan2(step.x, step.y)
    }
    state.heading += turnDelta(state.bearing, state.heading) * (1 - Math.exp(-tune.turn * dt))
  }
  settle()
  function update(delta: number, input: Vector2) {
    if (delta <= 0) return
    const steps = Math.ceil(delta * 60)
    for (let i = 0; i < steps; i++) advance(delta / steps, input)
    settle()
  }
  return {
    state,
    update,
    settle,
    get moving() {
      return velocity.lengthSq() > 0
    },
  }
}

export function bindMovement(canvas: HTMLCanvasElement, viewYaw: () => number, requestFrame: () => void) {
  const keys = new Set<string>(),
    drag = new Vector2(),
    start = new Vector2(),
    direction = new Vector2()
  const codes = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']
  let pointer: number | undefined,
    yaw = 0
  function refresh() {
    const down = (i: number) => Number(keys.has(codes[i]) || keys.has(codes[i + 4]))
    const x = down(3) - down(1) + drag.x,
      z = down(2) - down(0) + drag.y
    // Keep the initial view basis throughout a gesture. A chasing camera
    // must never feed its own turn back into the requested direction.
    if (!direction.lengthSq()) yaw = viewYaw()
    direction
      .set(x * Math.cos(yaw) + z * Math.sin(yaw), z * Math.cos(yaw) - x * Math.sin(yaw))
      .clampLength(0, 1)
    requestFrame()
  }
  window.addEventListener('keydown', (e) => {
    if (!codes.includes(e.code) || e.metaKey || e.ctrlKey || e.altKey) return
    e.preventDefault()
    if (!e.repeat) {
      keys.add(e.code)
      refresh()
    }
  })
  window.addEventListener('keyup', (e) => {
    if (keys.delete(e.code)) refresh()
  })
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || pointer !== undefined) return
    pointer = e.pointerId
    start.set(e.clientX, e.clientY)
    canvas.setPointerCapture(pointer)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointer) return
    drag.set(e.clientX, e.clientY).sub(start)
    drag.setLength(Math.max(0, Math.min(1, (drag.length() - tune.deadZone) / tune.drag)))
    refresh()
  })
  function release() {
    pointer = undefined
    drag.set(0, 0)
    refresh()
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    canvas.addEventListener(event, (e) => {
      if (e.pointerId === pointer) release()
    })
  window.addEventListener('blur', () => {
    keys.clear()
    release()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      keys.clear()
      release()
    }
  })
  return direction
}
