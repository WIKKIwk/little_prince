import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  DataTexture,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  RepeatWrapping,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TubeGeometry,
  Vector2,
  Vector3,
  type Material,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { color, lighting, size } from '../config'

export type Point = [number, number, number]
type Paint = number | Material
export function randomSource(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

// Tileable height field. Each fingertip leaves only a partial set of ridges.
function fingerprints(n: number) {
  const random = randomSource(228)
  const height = Float32Array.from({ length: n * n }, () => random() * 0.022)
  const index = (x: number, y: number) => ((y + n) % n) * n + ((x + n) % n)
  for (let k = 0; k < 195; k++) {
    const print = k < 7
    const r = Math.ceil(print ? 44 + random() * 23 : 5 + random() * 14)
    const cx = Math.floor(random() * n),
      cy = Math.floor(random() * n)
    const a = random() * Math.PI,
      s = Math.sin(a),
      c = Math.cos(a)
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        const u = (c * x - s * y) / r,
          v = (s * x + c * y) / r
        const falloff = Math.max(0, 1 - u * u - v * v) ** 2
        // Distort the ridge flow and break off each print before it crosses another.
        const d = Math.hypot(u + 0.84 + v * v * 0.27, v * 0.78 + 0.05 * Math.sin(5 * u))
        const phase = d * r * 0.72 + 1.3 * Math.sin(4 * v + 3 * u)
        const weight = falloff * Math.max(0, Math.min(1, (d - 0.34) * 4))
        height[index(cx + x, cy + y)] += print ? 0.126 * weight * Math.sin(phase) : -0.29 * falloff
      }
  }
  const data = new Uint8Array(n * n * 4)
  const normal = new Vector3()
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      normal
        .set(
          height[index(x - 1, y)] - height[index(x + 1, y)],
          height[index(x, y - 1)] - height[index(x, y + 1)],
          1,
        )
        .normalize()
      data.set([127 + normal.x * 127, 127 + normal.y * 127, 127 + normal.z * 127, 255], index(x, y) * 4)
    }
  const map = new DataTexture(data, n, n)
  map.wrapS = map.wrapT = RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}

const defaultRelief = 0.26
const normalMap = fingerprints(size.texture)
type Finish = { roughness?: number; relief?: number; emission?: number; glow?: number }
const paints = new Map<string, MeshStandardMaterial>()
export function createClayMaterial(tint: number, options: Finish = {}) {
  const key = JSON.stringify([tint, options])
  let mat = paints.get(key)
  if (!mat) {
    const relief = options.relief ?? defaultRelief
    mat = new MeshStandardMaterial({
      color: tint,
      vertexColors: true,
      roughness: Math.min(0.95, Math.max(0.8, options.roughness ?? 0.89)),
      metalness: 0,
      normalMap,
      normalScale: new Vector2(relief, relief),
      emissive: options.emission ?? 0,
      emissiveIntensity: options.glow ?? 0,
    })
    paints.set(key, mat)
  }
  return mat
}

export function group(parent: Object3D | null, name: string, at: Point = [0, 0, 0]) {
  const node = new Group()
  node.name = name
  node.position.set(...at)
  parent?.add(node)
  return node
}

export function clay(parent: Object3D, name: string, geo: BufferGeometry, paint: Paint, at: Point, repeat = 1) {
  const p = geo.getAttribute('position'),
    uv = geo.getAttribute('uv')
  const rgb = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const variation = 0.965 + 0.045 * Math.sin(p.getX(i) * 24 + p.getZ(i) * 11) * Math.cos(p.getY(i) * 19)
    rgb.fill(variation, i * 3, i * 3 + 3)
    uv.setXY(i, uv.getX(i) * repeat, uv.getY(i) * repeat * 0.5)
  }
  if (!geo.hasAttribute('color')) geo.setAttribute('color', new BufferAttribute(rgb, 3))
  const mesh = new Mesh(geo, typeof paint === 'number' ? createClayMaterial(paint) : paint)
  mesh.name = name
  mesh.position.set(...at)
  geo.computeBoundingSphere()
  mesh.castShadow = geo.boundingSphere!.radius > 0.14
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

export function lump(
  parent: Object3D,
  name: string,
  paint: Paint,
  at: Point,
  radii: Point,
  segments = 11,
  exponent = 1,
  wobble = 0.016,
) {
  segments = Math.max(6, Math.round(segments * 0.88))
  const geometry = new SphereGeometry(1, segments, Math.max(4, Math.round(segments * 0.68)))
  const p = geometry.getAttribute('position')
  const round = (v: number) => Math.sign(v) * Math.abs(v) ** exponent
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const d = 1 + wobble * (Math.sin(x * 5 + y * 3) * Math.cos(z * 4 - y) + 0.48 * Math.cos(z * 7 + x * 3))
    p.setXYZ(i, round(x) * radii[0] * d, round(y) * radii[1] * d, round(z) * radii[2] * d)
    // Analytic normals keep the UV seam smooth.
    const n = new Vector3(x, y, z)
    for (let j = 0; j < 3; j++) {
      const v = n.getComponent(j)
      n.setComponent(j, (Math.sign(v) * Math.abs(v) ** (2 - exponent)) / radii[j])
    }
    geometry.getAttribute('normal').setXYZ(i, ...n.normalize().toArray())
  }
  return clay(parent, name, geometry, paint, at, Math.max(0.25, Math.max(...radii) * 4))
}

export function cord(
  parent: Object3D,
  name: string,
  paint: Paint,
  points: Point[],
  radius: number,
  steps = 10,
  closed = false,
  sides = 6,
) {
  const curve = new CatmullRomCurve3(
    points.map((v) => new Vector3(...v)),
    closed,
  )
  return clay(
    parent,
    name,
    new TubeGeometry(curve, steps, radius, sides, closed),
    paint,
    [0, 0, 0],
    Math.max(0.15, curve.getLength() * 0.65),
  )
}

export function profile(
  parent: Object3D,
  name: string,
  paint: Paint,
  at: Point,
  rings: [number, number][],
  segments = 24,
) {
  const g = new LatheGeometry(
    rings.map((pair) => new Vector2(...pair)),
    segments,
  )
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const d = 1 + 0.014 * Math.sin(12 * x + 4 * y) * Math.cos(17 * z)
    p.setXYZ(i, x * d, y + 0.004 * Math.sin(15 * z + x * 8), z * d)
  }
  return clay(parent, name, g, paint, at, Math.max(...rings.map(([r]) => r)) * 4)
}

// Rounded five-point stars, sculpted as two convex faces around a shared rim.
export function star(parent: Object3D, name: string, paint: Paint, at: Point, radius: number, small = true) {
  const g = new BufferGeometry(),
    pos: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const points = small ? [1, 0.71, 0.51, 0.71] : [1, 0.85, 0.594, 0.51, 0.594, 0.85]
  const count = points.length * 5
  const rings = small
    ? [
        [0.76, -0.2],
        [1, 0],
        [0.76, 0.2],
      ]
    : [
        [0.32, -0.3],
        [0.88, -0.18],
        [1, 0],
        [0.88, 0.18],
        [0.32, 0.3],
      ]
  rings.forEach(([scale, z], j) => {
    for (let i = 0; i < count; i++) {
      const a = (i * 2 * Math.PI) / count
      const d = scale * points[i % points.length] * (1 + 0.034 * Math.cos(a * 3))
      const x = -Math.sin(a) * d,
        y = Math.cos(a) * d
      pos.push(x * radius, y * radius, z * radius)
      uv.push(0.5 + x * 0.5, 0.5 + y * 0.5)
      const k = j * count + i,
        next = j * count + ((i + 1) % count)
      if (j) indices.push(k - count, next - count, k, k, next - count, next)
    }
  })
  for (const side of [-1, 1]) {
    const center = pos.length / 3
    pos.push(0, 0, side * radius * 0.32)
    uv.push(0.5, 0.5)
    const start = side > 0 ? (rings.length - 1) * count : 0
    for (let i = 0; i < count; i++) {
      const a = start + i,
        b = start + ((i + 1) % count)
      if (side > 0) indices.push(center, a, b)
      else indices.push(center, b, a)
    }
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return clay(parent, name, g, paint, at, 0.65)
}

export function halo(parent: Object3D, at: Point, span: number) {
  const n = 96,
    data = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const f = Math.max(0, 1 - Math.hypot(x / n - 0.5, y / n - 0.5) * 2)
      data.set([255, 255, 255, 255 * f ** 3], (y * n + x) * 4)
    }
  const map = new DataTexture(data, n, n)
  map.magFilter = map.minFilter = LinearFilter
  map.needsUpdate = true
  const glow = new Sprite(
    new SpriteMaterial({
      map,
      color: new Color(color.amber),
      blending: AdditiveBlending,
      transparent: true,
      opacity: lighting.halo,
      depthWrite: false,
    }),
  )
  glow.name = 'Lantern light diffusion'
  glow.scale.setScalar(span)
  glow.position.set(...at)
  parent.add(glow)
}

// Bake only rigid sibling meshes into a draw call. Keep groups and pivots intact.
export function batchClay(parent: Object3D) {
  const batches = new Map<string, Mesh<BufferGeometry, MeshStandardMaterial>[]>()
  for (const child of parent.children) {
    if (child instanceof Group) batchClay(child)
    if (!(child instanceof Mesh) || !(child.material instanceof MeshStandardMaterial)) continue
    const mat = child.material
    if (
      child.userData.deforms ||
      mat.transparent ||
      mat.emissiveIntensity ||
      mat.normalScale.x !== defaultRelief
    )
      continue
    const key = String(child.castShadow)
    if (!batches.has(key)) batches.set(key, [])
    batches.get(key)!.push(child)
  }
  for (const meshes of batches.values()) {
    if (meshes.length < 2) continue
    const geometry = mergeGeometries(
      meshes.map((mesh) => {
        const geo = mesh.geometry
        mesh.updateMatrix()
        geo.applyMatrix4(mesh.matrix)
        const rgb = geo.getAttribute('color')
        const { r, g, b } = mesh.material.color
        for (let i = 0; i < rgb.count; i++) rgb.setXYZ(i, rgb.getX(i) * r, rgb.getY(i) * g, rgb.getZ(i) * b)
        return geo
      }),
    )
    const batch = new Mesh(geometry, createClayMaterial(color.white))
    batch.name = parent.name + ' clay details'
    batch.castShadow = meshes[0].castShadow
    batch.receiveShadow = true
    parent.remove(...meshes)
    parent.add(batch)
  }
}

// One rigid tabletop set. Batch details only after the contact shade is baked.
export function createClaySet(...models: Group[]) {
  const root = group(null, 'Clay set')
  root.add(...models)
  batchClay(root)
  return { root, parts: { normalMap }, update(_time: number, _delta: number) {} }
}
