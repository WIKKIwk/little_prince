import { BufferAttribute, Color, IcosahedronGeometry, Quaternion, Ray, Vector3, type Object3D } from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { color, setColor as c, size } from '../config'
import { clay, createClayMaterial, group, randomSource } from './materials'

const up = new Vector3(0, 1, 0)
const random = randomSource(822)
const dents = Array.from({ length: 135 }, () => {
  const y = 2 * random() - 1,
    a = random() * Math.PI * 2,
    r = Math.sqrt(1 - y * y)
  return { center: new Vector3(r * Math.cos(a), y, r * Math.sin(a)), width: 0.035 + 0.09 * random() }
})
for (const [x, z, w] of [
  [-0.29, 0.39, 0.084],
  [0.12, 0.49, 0.11],
  [0.48, 0.27, 0.07],
  [-0.08, 0.28, 0.045],
  [0.34, 0.56, 0.055],
  [0.247, 0.34, 0.072],
  [0.327, 0.296, 0.038],
  [-0.194, 0.438, 0.045],
]) {
  dents.push({ center: new Vector3(x, Math.sqrt(1 - x * x - z * z), z), width: w })
}

function press(n: Vector3) {
  const { x, y, z } = n
  const marbling =
    Math.sin(8 * x + 4 * z + Math.sin(12 * z)) * Math.cos(8 * z - 6 * y) + 0.27 * Math.cos(23 * x + 7 * z)
  let r = size.moon + 0.048 * marbling + 0.013 * Math.sin(x * 29 + z * 14) * Math.sin(z * 24 - y * 27)
  let depth = 0
  for (const { center, width } of dents) {
    const t = n.distanceToSquared(center) / (width * width)
    if (t > 1.8) continue
    const bowl = Math.max(0, 1 - t) ** 2
    depth += bowl
    r += width * (0.24 * Math.exp(-14 * (t - 0.85) ** 2) - 1.13 * bowl)
  }
  // Flatten the small landing under both soles.
  const blend = y > 0 ? Math.min(1, (x * x + z * z) * 85) ** 2 : 1
  return { radius: size.moon + (r - size.moon) * blend, marbling, depth }
}

// A spatial index over the actual terrain triangles keeps radial queries local.
// Each cell intersects a small patch even at the poles or the UV seam.
function buildTerrain() {
  const geometry = makeGeometry()
  const p = geometry.getAttribute('position'),
    index = geometry.index!
  const bins = new Map<number, number[]>()
  const cell = (x: number) => Math.floor((x + 1) * 24)
  const key = (x: number, y: number, z: number) => x + 64 * (y + 64 * z)
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    lo = new Vector3(),
    hi = new Vector3()
  function read(i: number) {
    a.fromBufferAttribute(p, index.getX(i))
    b.fromBufferAttribute(p, index.getX(i + 1))
    c.fromBufferAttribute(p, index.getX(i + 2))
  }
  for (let i = 0; i < index.count; i += 3) {
    read(i)
    a.normalize()
    b.normalize()
    c.normalize()
    // Include the bulge introduced by projecting triangle interiors onto a unit sphere.
    const pad = Math.max(a.distanceToSquared(b), b.distanceToSquared(c), c.distanceToSquared(a))
    lo.copy(a).min(b).min(c).addScalar(-pad)
    hi.copy(a).max(b).max(c).addScalar(pad)
    for (let x = cell(lo.x); x <= cell(hi.x); x++)
      for (let y = cell(lo.y); y <= cell(hi.y); y++)
        for (let z = cell(lo.z); z <= cell(hi.z); z++) {
          const k = key(x, y, z)
          if (!bins.has(k)) bins.set(k, [])
          bins.get(k)!.push(i)
        }
  }
  const ray = new Ray(),
    hit = new Vector3()
  function height(direction: Vector3) {
    const d = ray.direction.copy(direction).normalize()
    const faces = bins.get(key(cell(d.x), cell(d.y), cell(d.z)))
    if (faces)
      for (const i of faces) {
        read(i)
        if (ray.intersectTriangle(a, b, c, false, hit)) return hit.length()
      }
    throw new RangeError('Surface direction must be finite and nonzero')
  }
  return { geometry, height }
}

const terrain = buildTerrain()

/** Radius of the rendered surface along a planet-local direction, in world units. */
export function getSurfaceHeight(direction: Vector3) {
  return terrain.height(direction)
}

function surface(n: Vector3) {
  return n.normalize().multiplyScalar(getSurfaceHeight(n))
}

export function surfaceNormal(n: Vector3) {
  const east = new Vector3().crossVectors(Math.abs(n.y) > 0.95 ? new Vector3(0, 0, 1) : up, n).normalize()
  const north = new Vector3().crossVectors(n, east)
  const slope = (axis: Vector3) =>
    surface(n.clone().addScaledVector(axis, 0.012)).sub(surface(n.clone().addScaledVector(axis, -0.012)))
  return slope(east).cross(slope(north)).normalize()
}

export function placeOnPlanet(object: Object3D, lat: number, lon: number, heading: number) {
  const n = new Vector3(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon))
  object.position.copy(surface(n))
  object.quaternion
    .setFromUnitVectors(up, surfaceNormal(n))
    .multiply(new Quaternion().setFromAxisAngle(up, heading))
  return object
}

// Horizontal coordinates on the undeformed upper hemisphere.
export function onCrown(object: Object3D, x: number, z: number, heading = 0) {
  return placeOnPlanet(object, Math.acos(Math.hypot(x, z) / size.moon), Math.atan2(x, z), heading)
}

function makeGeometry() {
  const geometry = mergeVertices(new IcosahedronGeometry(1, size.moonDetail))
  // Move the texture seam away from the visible crown.
  geometry.rotateX(Math.PI / 2)
  const p = geometry.getAttribute('position'),
    colors = new Float32Array(p.count * 3)
  const n = new Vector3(),
    cream = new Color(c.moon),
    lilac = new Color(c.lilac),
    dent = new Color(c.dent)
  for (let i = 0; i < p.count; i++) {
    n.fromBufferAttribute(p, i).normalize()
    const { radius, marbling, depth } = press(n)
    const tint = Math.min(0.95, Math.max(0, 0.17 - 0.33 * marbling + 0.24 * Math.sin(n.z * 11 + n.x * 3)))
    cream
      .clone()
      .lerp(lilac, tint)
      .lerp(dent, Math.min(0.58, depth * 0.63))
      .toArray(colors, 3 * i)
    n.multiplyScalar(radius)
    p.setXYZ(i, n.x, n.y, n.z)
  }
  geometry.computeVertexNormals()
  geometry.setAttribute('color', new BufferAttribute(colors, 3))
  return geometry
}

export function createPlanet() {
  const root = group(null, 'Button moon')
  const geometry = terrain.geometry.clone()
  const moon = clay(
    root,
    'Pressed moon surface',
    geometry,
    createClayMaterial(color.white, { relief: 0.115 }),
    [0, 0, 0],
    size.moonRepeat,
  )
  moon.castShadow = false
  return { root, parts: { moon }, update(_time: number, _delta: number) {} }
}

// Solve each support separately when a rigid prop spans several terrain faces.
export function supportHeight(parent: Object3D, x: number, z: number, embed = 0.018) {
  const point = new Vector3()
  let y = 0
  for (let i = 0; i < 5; i++) {
    parent.localToWorld(point.set(x, y, z))
    y += getSurfaceHeight(point) - point.length() - embed
  }
  return y
}
