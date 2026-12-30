import { MathUtils, Quaternion, Vector3 } from 'three'
import { size, walking } from '../config'
import type { createCharacter } from './character'
import { getSurfaceHeight, surfaceNormal } from './planet'

type Keeper = ReturnType<typeof createCharacter>
type Foot = Keeper['parts']['feet'][number]
const up = new Vector3(0, 1, 0),
  across = new Vector3(1, 0, 0)
const tau = 2 * Math.PI
const smooth = (v: number) => MathUtils.smoothstep(v, 0, 1)
const damp = MathUtils.damp

// Store the complete stance transform on the rolling moon. The world frame
// only comes into the calculation when projecting it back into hip space.
export function createGait(keeper: Keeper, rotation: Quaternion) {
  const { root, parts } = keeper
  const { body, head, left, right, lantern, pupils } = parts
  const fromMoon = new Quaternion(),
    toMoon = new Quaternion(),
    inverseBody = new Quaternion()
  const sample = new Vector3(),
    point = new Vector3(),
    target = new Vector3()
  const q = new Quaternion()
  let h = 0,
    clock = 0,
    weight = 0,
    nod = 0,
    tilt = 0,
    roll = 0,
    swing = 0,
    angularSpeed = 0
  let lastHeading = Math.PI
  const states = parts.feet.map((foot) => ({
    foot,
    anchor: new Vector3(),
    orientation: new Quaternion(),
    planted: true,
    position: new Vector3(),
    rotation: new Quaternion(),
    start: 0,
    end: 0,
    rest: 0,
    lift: 0,
    height: 0,
    next: 0,
  }))
  const staff = { anchor: new Vector3(), planted: true, start: 0, tip: new Vector3(), rest: 0 }
  const state = { phase: 0.25, distance: 0, feet: states, staff }

  function local(p: Vector3, anchor: Vector3) {
    p.copy(anchor).applyQuaternion(fromMoon)
    p.y -= h
    return p
  }
  function capture(anchor: Vector3, p: Vector3) {
    anchor.copy(p)
    anchor.y += h
    anchor.applyQuaternion(toMoon)
  }
  function elevation(x: number, z: number) {
    let y = h
    for (let i = 0; i < 3; i++) {
      sample.set(x, y, z).applyQuaternion(toMoon)
      const r = getSurfaceHeight(sample)
      y = Math.sqrt(r * r - x * x - z * z)
    }
    return y - h
  }
  function clearance(pos: Vector3, orientation: Quaternion, vertices: Vector3[]) {
    let gap = Infinity
    for (const v of vertices) {
      sample.copy(v).applyQuaternion(orientation).add(pos)
      sample.y += h
      sample.applyQuaternion(toMoon)
      gap = Math.min(gap, sample.length() - getSurfaceHeight(sample))
    }
    return gap
  }
  function level(foot: Foot, pos: Vector3, orientation: Quaternion) {
    pos.y = elevation(pos.x, pos.z)
    sample.set(pos.x, pos.y + h, pos.z).applyQuaternion(toMoon)
    const normal = surfaceNormal(sample).applyQuaternion(fromMoon)
    orientation.setFromUnitVectors(up, normal).multiply(q.setFromAxisAngle(up, foot.side * 0.092))
    pos.y += 0.14
    pos.y -= clearance(pos, orientation, foot.footprint) - 0.0001
  }
  function plant(s: (typeof states)[number]) {
    level(s.foot, s.position, s.rotation)
    capture(s.anchor, s.position)
    s.orientation.copy(toMoon).multiply(s.rotation)
    s.planted = true
    s.lift = 0
  }
  function stepFeet(dt: number, speed: number, turn: number) {
    const stopping = speed < 0.085
    for (const [i, s] of states.entries()) {
      const cycle = state.phase + i * 0.5,
        f = cycle % 1
      const x = s.foot.side * 0.151
      local(s.position, s.anchor)
      s.rotation.copy(fromMoon).multiply(s.orientation)
      if (s.planted) {
        // During a direction reversal the support foot must not release
        // before its partner has settled, even if the turn crosses phase zero.
        if (!states[1 - i].planted) continue
        const off = Math.hypot(s.position.x - x, s.position.z)
        const slipping = off > 0.265 || Math.abs(s.position.x - x) > 0.095
        const settling = stopping && off > 0.014
        if (!settling && !slipping && (stopping || f < 0.5 || state.phase < s.next)) continue
        s.start = state.phase
        s.end = state.phase + Math.max(0.205, 1 - f)
        if (slipping && f < 0.5) s.end = state.phase + 0.32
        s.next = s.end + 0.22
        s.height = stopping ? 0.041 : 0.078
        s.rest = 0
        s.planted = false
      }
      if (stopping) s.rest += dt / 0.29
      const u = Math.min(1, (state.phase - s.start) / (s.end - s.start) + s.rest)
      const arc = Math.sin(Math.PI * u) ** 2
      const stride = walking.strideLength * weight * (1 - 0.65 * Math.min(1, Math.abs(turn) / 5))
      const reach = stride * (0.25 + Math.max(0, s.end - state.phase))
      target.set(x + s.foot.side * 0.029 * arc, 0, reach)
      s.position.lerp(target, smooth(u))
      if (u >= 1) {
        plant(s)
        continue
      }
      // Match both ends to the local terrain, with a toe-down swing.
      s.rotation.slerp(q.setFromAxisAngle(up, s.foot.side * 0.092), smooth(u))
      s.rotation.multiply(q.setFromAxisAngle(across, 0.175 * Math.sin(tau * u) * arc))
      s.lift = arc * s.height
      s.position.y = elevation(s.position.x, s.position.z) + 0.14
      s.position.y += s.lift + 0.0001 - clearance(s.position, s.rotation, s.foot.footprint)
    }
  }
  function posture(dt: number, turn: number) {
    const a = tau * state.phase
    const breath = Math.sin(clock * 1.88)
    const sway = Math.sin(a) * weight
    body.position.set(0.031 * sway, size.hip + 0.004 * breath - 0.017 * weight * Math.cos(2 * a), 0)
    body.rotation.set(
      0.082 * weight + 0.006 * breath,
      0.065 * weight * Math.cos(a),
      -0.048 * sway - 0.008 * turn,
    )
    inverseBody.copy(body.quaternion).invert()
    const still = 1 - weight
    const dip = Math.max(0, Math.cos(clock * 0.88 - 2.9)) ** 12
    nod = damp(nod, still * (0.011 * breath + 0.102 * dip) + weight * 0.026 * Math.cos(2 * a), 10, dt)
    tilt = damp(tilt, 0.13 * still + 0.04 * turn - 0.057 * weight * Math.cos(a), 9, dt)
    roll = damp(roll, -0.058 * still + 0.073 * sway, 9, dt)
    head.rotation.set(0.01 + nod, tilt, roll)
    const blink = Math.max(0, Math.cos(clock * 1.45 + 0.26 * Math.sin(clock * 0.7) - 3.6)) ** 130
    for (const pupil of pupils) pupil.scale.y = 1 - 0.98 * blink
    for (const s of states) {
      const { foot } = s
      foot.base.position.set(foot.side * 0.137 + body.position.x, body.position.y, 0)
      foot.solve(s.position, point.set(foot.side * 0.24, 0, 1))
      foot.boot.quaternion.copy(s.rotation)
    }
    // Right arm leads the opposite foot.
    right.solve(
      target.set(-0.422, 0.11 + 0.016 * weight, 0.026 + 0.163 * weight * Math.cos(a)),
      point.set(-0.62, 0, -1),
    )
    right.hand.rotation.set(-0.19 - 0.31 * weight * Math.cos(a), 0.16, -0.23)
  }
  const tipVertices: Vector3[] = []
  const vertices = parts.tip.geometry.attributes.position
  for (let i = 0; i < vertices.count; i++)
    if (vertices.getY(i) < 0) tipVertices.push(new Vector3().fromBufferAttribute(vertices, i))
  function staffPose(dt: number, speed: number, turn: number, reset: boolean) {
    const f = state.phase % 1
    const tip = staff.tip
    local(tip, staff.anchor)
    const stopping = speed < 0.085
    if (
      !reset &&
      staff.planted &&
      ((!stopping && f > 0.32) ||
        Math.abs(tip.x - 0.617) > 0.045 ||
        tip.z < -0.095 ||
        tip.z > 0.245 ||
        (stopping && Math.abs(tip.z - 0.07) > 0.012))
    ) {
      staff.start = state.phase
      staff.planted = false
      staff.rest = 0
    }
    let lift = 0
    if (!staff.planted) {
      if (stopping) staff.rest += dt / 0.26
      const u = Math.min(1, (state.phase - staff.start) / Math.max(0.13, 1 - (staff.start % 1)) + staff.rest)
      const arc = Math.sin(Math.PI * u) ** 2
      tip.lerp(
        target.set(0.617 + 0.023 * arc, 0, stopping ? 0.07 : 0.07 + speed * (0.11 + 0.32 * (1 - u))),
        smooth(u),
      )
      tip.x = MathUtils.clamp(tip.x, 0.584, 0.69)
      tip.z = MathUtils.clamp(tip.z, -0.12, 0.255)
      lift = 0.082 * arc
      if (u >= 1) staff.planted = true
    }
    // One rigid transform for wrist, hollow grip, shaft and hook.
    const axis = point.set(0.646 - tip.x, 0, 0.268 - tip.z + 0.036 * weight * Math.sin(f * tau))
    axis.y = Math.sqrt(size.staffBelowGrip ** 2 - axis.lengthSq())
    const staffRotation = q.setFromUnitVectors(up, sample.copy(axis).normalize())
    tip.y = elevation(tip.x, tip.z) + 0.033
    tip.y += lift + 0.00035 - clearance(tip, staffRotation, tipVertices)
    if (reset || staff.planted) capture(staff.anchor, tip)
    target.copy(tip).add(axis).sub(body.position).applyQuaternion(inverseBody)
    left.hand.quaternion.copy(inverseBody).multiply(staffRotation)
    target.add(point.set(-size.wristToGrip, 0, 0).applyQuaternion(left.hand.quaternion))
    left.solve(target, point.set(0.4, -0.6, -1))
    left.hand.position.set(size.wristToGrip, 0, 0).applyQuaternion(left.hand.quaternion)
    // Damped pendulum with angular forcing from footfalls and heading changes.
    angularSpeed += (weight * 6.3 * Math.cos(f * tau) + turn * 1.1 - 31 * swing - 4.6 * angularSpeed) * dt
    swing = MathUtils.clamp(swing + angularSpeed * dt, -0.38, 0.38)
    lantern.quaternion.copy(staffRotation).invert().multiply(q.setFromAxisAngle(across, swing))
  }
  function pose(dt: number, distance: number, heading: number, reset = false) {
    clock += dt
    const speed = dt ? Math.min(1, distance / dt / walking.speed) : 0
    const turn = dt ? MathUtils.clamp((heading - lastHeading) / dt, -5, 5) : 0
    lastHeading = heading
    state.distance += distance
    state.phase += distance / walking.strideLength
    weight = damp(weight, speed, 10, dt)
    root.quaternion.setFromAxisAngle(up, heading)
    fromMoon.copy(root.quaternion).invert().multiply(rotation)
    toMoon.copy(fromMoon).invert()
    h = getSurfaceHeight(sample.copy(up).applyQuaternion(toMoon))
    root.position.set(0, h, 0)
    if (reset) {
      for (const s of states) {
        s.position.set(s.foot.side * 0.151, 0, 0)
        plant(s)
        s.next = 0
      }
      staff.planted = true
      capture(staff.anchor, point.set(0.617, 0, 0.07))
      tilt = 0.13
      roll = -0.058
    } else stepFeet(dt, speed, turn)
    posture(dt, turn)
    staffPose(dt, speed, turn, reset)
  }
  return { state, pose }
}
