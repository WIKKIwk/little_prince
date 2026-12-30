import { BufferAttribute, BufferGeometry, Color, Group, Vector3, Ray } from 'three'
import { clay, group, type Point } from './materials'
import { color } from '../config'

// Closed rings share vertices around the circumference, including the last
// panel. Use a planar UV projection across the rim instead of a UV seam there.
export function rings(count: number, rows: number, point: (row: number, angle: number) => Point) {
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < count; i++) {
      const angle = (2 * Math.PI * i) / count
      const [x, y, z] = point(j, angle)
      positions.push(x, y, z)
      uv.push(0.5 + x * 0.73 + z * 0.35, 0.5 + y * 0.95 - z * 0.27)
      const a = j * count + i,
        b = j * count + ((i + 1) % count)
      if (j) indices.push(a - count, b - count, a, a, b - count, b)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

export function sculptHood(head: Group) {
  const hood = group(head, 'hood')
  // Each section is [depth, lateral radius, vertical radius]. Turn the outer
  // shell back into the opening so the lip has a real rolled cross section.
  const sections: Point[] = [
    [-0.412, 0, 0],
    [-0.407, 0.068, 0.062],
    [-0.391, 0.135, 0.12],
    [-0.363, 0.198, 0.181],
    [-0.326, 0.252, 0.229],
    [-0.28, 0.303, 0.276],
    [-0.226, 0.345, 0.311],
    [-0.17, 0.373, 0.337],
    [-0.119, 0.391, 0.351],
    [-0.078, 0.401, 0.359],
    [-0.042, 0.406, 0.364],
    [-0.008, 0.409, 0.367],
    [0.026, 0.41, 0.368],
    [0.061, 0.41, 0.367],
    [0.104, 0.407, 0.365],
    [0.155, 0.401, 0.359],
    [0.2, 0.393, 0.349],
    [0.236, 0.382, 0.337],
    [0.269, 0.368, 0.321],
    [0.288, 0.351, 0.303],
    [0.294, 0.334, 0.286],
    [0.29, 0.318, 0.272],
    [0.278, 0.307, 0.264],
    [0.258, 0.302, 0.26],
    [0.22, 0.298, 0.257],
    [0.162, 0.273, 0.236],
    [0.09, 0, 0],
  ]
  const count = 88
  const geo = rings(count, sections.length, (j, a) => {
    const [z, rx, ry] = sections[j]
    // Concentrate samples at the ear roots.
    a += 0.12 * Math.sin(4 * a)
    const s = Math.sin(a),
      c = Math.cos(a)
    // Pull both ears directly out of the crown, with a shallow thumb press
    // on the forward side. The roots are part of the same manifold.
    const d = (Math.abs(Math.atan2(c, s)) - (c > 0 ? 0.73 : 0.79)) / 0.28
    const v = (z + 0.04) / 0.15
    const ear = Math.exp(-((d * d + v * v) ** 1.55) * 0.95)
    const rise = (0.145 + 0.013 * c) * ear - 0.022 * Math.exp(-3 * d * d - 8 * (v - 0.62) ** 2)
    const wobble = 0.003 * Math.sin(3 * a + z * 7) + 0.002 * Math.cos(5 * a - z * 3)
    const x = c * (rx + rise + wobble * rx)
    return [x, 0.342 + s * (ry + rise + wobble * ry) - 0.014 * x, z + 0.008 * s * rx + 0.01 * c * rx]
  })
  clay(hood, 'Bear hood', geo, color.white, [0, 0, 0])
  const rgb = geo.attributes.color
  const base = new Color(color.hood),
    rim = new Color(color.seam),
    inside = new Color(color.lining)
  for (let i = 0; i < rgb.count; i++) {
    const j = Math.floor(i / count)
    const tint = base
      .clone()
      .lerp(rim, 0.75 * Math.exp(-0.23 * (j - 19) ** 2))
      .lerp(inside, Math.min(1, Math.max(0, (j - 21) / 3)))
    rgb.setXYZ(i, tint.r, tint.g, tint.b)
  }

  return hood
}

// Two links bend towards a pole vector. Circular sleeve and trouser sections
// share the bend, so no rigid ball joints peek out when the limb flexes.
export function makeLimb(parent: Group, name: string, side: number, at: Point) {
  const arm = name === 'arm'
  const suffix = side === 1 ? 'L' : 'R'
  const base = group(parent, name + suffix, at)
  const hinge = group(base, (arm ? 'elbow' : 'knee') + suffix)
  const end = group(hinge, (arm ? 'wrist' : 'ankle') + suffix)
  const count = 16
  const radii = arm
    ? [
        0.002, 0.053, 0.079, 0.089, 0.094, 0.092, 0.089, 0.088, 0.088, 0.086, 0.083, 0.082, 0.08, 0.075, 0.065,
        0.001,
      ]
    : [0.001, 0.075, 0.082, 0.081, 0.076, 0.071, 0.063, 0.056, 0.049, 0.04, 0.001]
  const geo = rings(count, radii.length, (i, a) => [
    Math.cos(a) * radii[i],
    Math.sin(a) * radii[i],
    (0.32 * i) / radii.length,
  ])
  const tube = clay(base, arm ? 'Padded sleeve' : 'Trouser leg', geo, arm ? color.coat : color.deep, [0, 0, 0])
  tube.userData.deforms = true
  tube.frustumCulled = false
  const p = geo.attributes.position
  const cos = Array.from({ length: count }, (_, i) => Math.cos((2 * Math.PI * i) / count))
  const sin = Array.from({ length: count }, (_, i) => Math.sin((2 * Math.PI * i) / count))
  const dir = new Vector3(),
    bend = new Vector3(),
    perpendicular = new Vector3()
  const center = new Vector3(),
    lateral = new Vector3(),
    tangent = new Vector3()
  const down = new Vector3(0, -1, 0)
  const cuff = arm ? group(base, 'Cuff' + suffix) : null
  function solve(target: Vector3, hint: Vector3) {
    dir.subVectors(target, base.position)
    const length = dir.length()
    dir.normalize()
    bend.copy(hint).addScaledVector(dir, -hint.dot(dir)).normalize()
    const link = arm ? 0.211 : 0.133
    const height = Math.sqrt(Math.max(0.00029, link * link - length * length * 0.25))
    hinge.position
      .copy(dir)
      .multiplyScalar(length * 0.5)
      .addScaledVector(bend, height)
    end.position.copy(dir).multiplyScalar(length).sub(hinge.position)
    perpendicular.crossVectors(dir, bend).normalize()
    const reach = arm ? length - 0.077 : length - 0.018
    // Hermite-like arch with zero twist at the joint. Cuff meets the wrist.
    for (let i = 0; i < radii.length; i++) {
      const f = i / (radii.length - 1)
      const d = arm ? -0.067 + f * (reach + 0.067) : f * reach
      const t = Math.max(0, d / length)
      center
        .copy(dir)
        .multiplyScalar(d)
        .addScaledVector(bend, 3.3 * height * t * (1 - t))
      tangent
        .copy(dir)
        .addScaledVector(bend, (3.3 * height * (1 - 2 * t)) / length)
        .normalize()
      lateral.crossVectors(tangent, perpendicular)
      for (let j = 0; j < count; j++) {
        const x = radii[i] * cos[j],
          y = radii[i] * sin[j]
        p.setXYZ(
          i * count + j,
          center.x + perpendicular.x * x + lateral.x * y,
          center.y + perpendicular.y * x + lateral.y * y,
          center.z + perpendicular.z * x + lateral.z * y,
        )
      }
      if (cuff && i === radii.length - 2) {
        cuff.position.copy(center).addScaledVector(tangent, 0.015)
        cuff.quaternion.setFromUnitVectors(down, tangent)
      }
    }
    p.needsUpdate = true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
  }
  return { base, hinge, end, cuff, tube, solve, side }
}

// Project small details onto the triangles of the actual sculpt. Used only
// while modelling, before batching. Both sides are needed for folded cloth.
export function surfaceDepth(geometry: BufferGeometry, side = 1) {
  const ray = new Ray(new Vector3(), new Vector3(0, 0, -side))
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    hit = new Vector3()
  const p = geometry.attributes.position,
    indices = geometry.index!
  return (x: number, y: number) => {
    ray.origin.set(x, y, side)
    let depth = -Infinity
    for (let i = 0; i < indices.count; i += 3) {
      a.fromBufferAttribute(p, indices.getX(i))
      b.fromBufferAttribute(p, indices.getX(i + 1))
      c.fromBufferAttribute(p, indices.getX(i + 2))
      if (ray.intersectTriangle(a, b, c, false, hit)) depth = Math.max(depth, side * hit.z)
    }
    if (!Number.isFinite(depth)) throw new Error('Detail is outside its supporting surface')
    return side * depth
  }
}
