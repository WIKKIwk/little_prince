import { surfaceDepth } from './sculpt'
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, Group, Matrix4, Vector3 } from 'three'
import { color as c, setColor as p, size, trail as t } from '../config'
import { clay, cord, group, lump, profile, randomSource, type Point } from './materials'
import { createWater, glint } from './optics'
import { getSurfaceHeight, surfaceNormal, supportHeight } from './planet'
import type { Collider } from './walking'

// A closed ribbon passing through the home north pole and winding into both
// hemispheres. The same local frame lays out the stepping stones and stops.
export function route(angle: number) {
  const x = -0.67 * Math.sin(angle - t.grove) * Math.sin(angle) * (1 - Math.cos(angle)) * 0.5
  const r = Math.sqrt(1 - x * x)
  return new Vector3(x, r * Math.cos(angle), -r * Math.sin(angle))
}

function station(parent: Group, name: string, angle: number, offset: number) {
  const n = route(angle)
  const back = route(angle - 0.001)
    .sub(route(angle + 0.001))
    .normalize()
  const side = new Vector3().crossVectors(n, back).normalize()
  n.applyAxisAngle(back, -offset / size.moon).normalize()
  const normal = surfaceNormal(n)
  side.crossVectors(normal, back).normalize()
  back.crossVectors(side, normal)
  const root = group(parent, name)
  root.position.copy(n).multiplyScalar(getSurfaceHeight(n))
  root.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(side, normal, back))
  return root
}

function path(root: Group) {
  const stones = group(root, 'Pebble trail')
  const random = randomSource(5588)
  let distance = 0
  for (let i = 1; i <= 1200; i++) {
    const a = (i * Math.PI) / 600
    distance += route(a).distanceTo(route(a - Math.PI / 600)) * size.moon
    if (distance < t.spacing) continue
    distance = 0
    const base = station(stones, 'Trail marker', a, (random() - 0.5) * 0.24)
    const r = t.width * (0.74 + 0.52 * random())
    const pebble = lump(
      base,
      'Flat sandstone',
      t.stones[Math.floor(random() * 4)],
      [0, 0.003, 0],
      [r, 0.017, r * 0.75],
      7,
      0.89,
      0.07,
    )
    pebble.rotation.y = random() * Math.PI
    pebble.castShadow = false
    // A single batch for the whole trail, without hundreds of transform nodes.
    base.updateMatrixWorld()
    stones.attach(pebble)
    stones.remove(base)
  }
  return stones
}

function pond(root: Group) {
  const water = station(root, 'Still pond', t.pond, -1.67)
  // A flared clay bank sinks into the curved ground under the level water.
  const bank = profile(
    water,
    'Pond bank',
    t.bank,
    [0, 0, 0],
    [
      [1.23, -0.39],
      [1.29, -0.105],
      [1.28, -0.021],
      [1.23, 0.044],
      [1.19, 0.063],
      [1.11, 0.057],
      [1.04, 0.007],
      [1, -0.06],
    ],
    38,
  )
  bank.castShadow = false
  bank.scale.z = 0.83
  const reflection = glint(t.ripple, 0.16)
  for (const [x, z, k] of [
    [-0.5, 0.31, 0.07],
    [0.32, 0.55, 0.17],
    [0.18, 0.63, 0.068],
    [0.56, -0.36, 0.116],
  ]) {
    cord(
      water,
      'Reflected sky',
      reflection,
      [
        [x - k, 0.043, z],
        [x, 0.043, z + 0.014],
        [x + k, 0.042, z],
      ],
      0.009,
      6,
    )
  }
  for (const [x, z, k] of [
    [-0.64, -0.19, 0.15],
    [-0.81, -0.04, 0.105],
    [0.6, 0.21, 0.136],
  ]) {
    lump(water, 'Lily pad', t.leaf, [x, 0.047, z], [k, 0.019, k * 0.81])
  }
  for (let i = 0; i < 7; i++) {
    const a = (i * Math.PI * 2) / 7
    lump(
      water,
      'Petal',
      c.cream,
      [-0.64 + 0.051 * Math.cos(a), 0.078, -0.19 + 0.051 * Math.sin(a)],
      [0.031, 0.032, 0.031],
      8,
    )
  }
  lump(water, 'Pollen', c.stripe, [-0.64, 0.092, -0.19], [0.046, 0.035, 0.046])
  const boat = group(water, 'Little rowboat', [0.064, 0.054, -0.052])
  boat.rotation.y = -0.42
  const hull = profile(
    boat,
    'Bent wood hull',
    t.timber,
    [0, 0, 0],
    [
      [0, -0.042],
      [0.224, -0.041],
      [0.33, 0.006],
      [0.413, 0.112],
      [0.423, 0.132],
      [0.413, 0.149],
      [0.377, 0.149],
      [0.328, 0.064],
      [0.257, 0.033],
      [0, 0.034],
    ],
    24,
  )
  hull.scale.z = 0.458
  const rim: Point[] = []
  for (let i = 0; i < 20; i++) {
    const a = (Math.PI * i) / 10
    rim.push([0.404 * Math.cos(a), 0.148, 0.182 * Math.sin(a)])
  }
  cord(boat, 'Gunwale', t.plank, rim, 0.018, 26, true)
  for (const x of [-0.14, 0.125]) lump(boat, 'Thwart', t.plank, [x, 0.122, 0], [0.048, 0.019, 0.173], 12, 0.4)
  cord(
    boat,
    'Oar',
    t.shadow,
    [
      [-0.28, 0.184, -0.24],
      [0.12, 0.177, 0.242],
      [0.241, 0.091, 0.406],
    ],
    0.014,
    10,
  )
  lump(boat, 'Oar blade', t.plank, [0.241, 0.091, 0.406], [0.05, 0.021, 0.126], 12, 0.58).rotation.set(
    0.42,
    0.59,
    0,
  )
  const surface = createWater(boat, hull)
  lump(water, 'Pale shallows', surface, [0, -0.02, 0], [1.136, 0.058, 0.94], 28, 0.72, 0.017).castShadow = false
  lump(water, 'Still water', surface, [0, 0.018, 0], [0.986, 0.024, 0.82], 28, 0.8, 0.015).castShadow = false
  return water
}

function makeBench(root: Group) {
  const bench = station(root, 'Sky watching bench', t.bench, 1.56)
  bench.rotateY(-0.72)
  for (const side of [-1, 1]) {
    const x = side * 0.598
    for (const z of [-0.175, 0.175]) {
      const top: Point = [x, 0.399, z]
      const foot: Point = [x * 1.06, supportHeight(bench, x * 1.06, z * 1.21), z * 1.21]
      cord(bench, 'Splayed leg', t.shadow, [foot, top], 0.051, 4)
    }
    cord(
      bench,
      'Back support',
      t.shadow,
      [
        [x, 0.34, -0.17],
        [x, 0.62, -0.24],
        [x + side * 0.043, 0.938, -0.289],
      ],
      0.049,
      8,
    )
    lump(bench, 'Seat brace', t.timber, [x, 0.355, 0], [0.062, 0.045, 0.281], 10, 0.55)
  }
  for (let i = -1; i <= 1; i++) {
    lump(
      bench,
      'Seat slat',
      i === 0 ? t.timber : t.plank,
      [0, 0.425, i * 0.163],
      [0.784, 0.048, 0.076],
      16,
      0.37,
    ).rotation.y = i * 0.018
  }
  for (let i = 0; i < 2; i++) {
    const plank = group(bench, 'Crooked back slat', [0, 0.682 + 0.193 * i, -0.196 - 0.041 * i])
    plank.rotation.z = i === 0 ? 0.041 : -0.026
    lump(plank, 'Weathered oak', i === 0 ? t.plank : t.timber, [0, 0, 0], [0.807, 0.094, 0.045], 16, 0.39)
    for (const side of [-1, 1])
      lump(plank, 'Wood peg', t.shadow, [side * 0.612, 0, 0.044], [0.024, 0.024, 0.012], 8)
  }
  return bench
}

function laundry(root: Group) {
  const line = station(root, 'Clothesline', t.laundry, 1.8)
  line.rotateY(-0.63)
  for (const s of [-1, 1]) {
    cord(
      line,
      'Forked post',
      t.timber,
      [
        [s * 1.21, supportHeight(line, s * 1.21, 0), 0],
        [s * 1.17, 0.72, 0.025],
        [s * 1.26, 1.54, 0],
      ],
      0.054,
      8,
    )
    lump(line, 'Post top', t.plank, [s * 1.26, 1.54, 0], [0.056, 0.038, 0.056])
    cord(
      line,
      'Twig',
      t.timber,
      [
        [s * 1.218, 1.21, 0],
        [s * 1.36, 1.383, 0],
      ],
      0.029,
      3,
    )
  }
  cord(
    line,
    'Sisal line',
    t.rope,
    [
      [-1.32, 1.435, 0],
      [0, 1.23, 0],
      [1.32, 1.435, 0],
    ],
    0.015,
    24,
  )
  for (let i = -1; i <= 1; i++) {
    const quilt = group(line, 'Patched blanket ' + (i + 2), [i * 0.742, 1.225 + 0.069 * i * i, 0])
    quilt.rotation.z = i * 0.174
    const length = i === 0 ? 0.841 : 0.656
    // One continuous sheet doubles over the line. The two hanging panels
    // share a rounded fold and separate slightly towards the loose hem.
    const cols = 16
    const rows = [1, 0.937, 0.905, 0.82, 0.7, 0.6, 0.5, 0.4, 0.3, 0.16, 0.02]
    const sections = rows
      .map((v) => [v, -1, 0])
      .concat(
        [
          [0, -0.72, 0.019],
          [0, 0, 0.027],
          [0, 0.72, 0.019],
        ],
        rows
          .slice()
          .reverse()
          .map((v) => [v, 1, 0]),
      )
    const positions: number[] = [],
      uv: number[] = [],
      index: number[] = [],
      colors: number[] = []
    function drape(u: number, v: number, side: number, roll = 0): Point {
      const sag = 0.051 * (u * u - 0.53)
      const billow = 0.052 * Math.sin(6 * u + i + 0.8 * v) + 0.022 * Math.sin(11 * u - i + 0.4 * v)
      return [
        0.303 * u * (1 - 0.037 * v) + 0.021 * i * v * v,
        0.019 + roll - v * length + sag * (0.5 + v) + 0.017 * v * Math.cos(4 * u + i),
        side * (0.026 + 0.021 * v) + billow * v ** 0.54 + 0.047 * v * v,
      ]
    }
    const paint = new Color(t.quilts[i + 1])
    const trim = new Color(c.cream)
    sections.forEach(([v, side, roll], j) => {
      for (let k = 0; k <= cols; k++) {
        const u = (2 * k) / cols - 1
        positions.push(...drape(u, v, side, roll))
        uv.push(k / cols, j / sections.length)
        colors.push(...(v === 0.905 || v === 0.937 ? trim : paint).toArray())
        const a = j * (cols + 1) + k
        if (j && k) index.push(a - cols - 2, a, a - cols - 1, a - cols - 2, a - 1, a)
      }
    })
    const geo = new BufferGeometry()
    for (const [name, data, n] of [
      ['position', positions, 3],
      ['uv', uv, 2],
      ['color', colors, 3],
    ] as const)
      geo.setAttribute(name, new BufferAttribute(new Float32Array(data), n))
    geo.setIndex(index)
    geo.computeVertexNormals()
    clay(quilt, 'Folded blanket', geo, c.white, [0, 0, 0])
    for (const s of [-1, 1]) {
      lump(quilt, 'Clothespin', t.plank, [s * 0.216, 0.023, 0], [0.023, 0.078, 0.048], 9, 0.47).rotation.z =
        s * 0.115
      const depth = surfaceDepth(geo, s)
      const patch = clay(
        quilt,
        'Contrast wool',
        new BoxGeometry(0.23, 0.201, 0.014, 9, 5, 1),
        t.quilts[(i + 2) % 3],
        [0, 0, 0],
      )
      const p = patch.geometry.attributes.position
      const place = (x: number, y: number, z: number): Point => {
        const [px, py] = drape((x + i * 0.07) / 0.303, 0.46 - (y - 0.21 * x) / length, s)
        return [px, py, depth(px, py) + z + s * 0.005]
      }
      for (let k = 0; k < p.count; k++) {
        const x = p.getX(k),
          y = p.getY(k)
        const corner = Math.abs(x) > 0.11 && Math.abs(y) > 0.094
        p.setXYZ(k, ...place(x * (corner ? 0.89 : 1), y * (corner ? 0.88 : 1), p.getZ(k)))
      }
      patch.castShadow = false
      patch.geometry.computeVertexNormals()
      patch.geometry.computeBoundingSphere()
      for (const edge of [-1, 1])
        for (const x of [-0.064, 0, 0.064])
          lump(quilt, 'Darning', c.cream, place(x, edge * 0.075, s * 0.011), [0.018, 0.005, 0.005], 6)
    }
  }
  return line
}

export function createPlaces(root: Group, colliders: Collider[]) {
  const trail = path(root)
  const grove = group(root, 'Mushroom grove')
  for (const [i, [along, side, h]] of [
    [-1.23, -1.41, 1.09],
    [0.31, -1.72, 2.16],
    [1.2, -2.24, 1.52],
    [1.8, -1.06, 0.84],
    [-1.32, 1.37, 0.84],
    [-0.44, 2.16, 1.81],
    [1.09, 1.47, 2.36],
    [1.81, 2.26, 0.72],
  ].entries()) {
    const cap = station(grove, 'Parasol ' + (i + 1), t.grove + along / size.moon, side)
    const k = 0.29 * h
    lump(cap, 'Stem', c.cream, [0, h * 0.392, 0], [k * 0.31, h * 0.436, k * 0.33], 14, 0.78).rotation.z = 0.048
    lump(cap, 'Gills', p.bands, [-0.032 * h, h * 0.727, 0], [k * 0.91, 0.062 * h, k * 0.91], 14).castShadow =
      false
    lump(
      cap,
      'Velvet cap',
      p.caps[i % 3],
      [-0.032 * h, h * 0.853, 0],
      [k * 1.07, 0.169 * h, k * 1.07],
      20,
      0.9,
      0.008,
    )
    for (let j = 0; j < 7; j++) {
      const a = (j * Math.PI) / 3
      const r = j === 6 ? 0 : k * 0.824
      lump(
        cap,
        'Ivory spot',
        c.cream,
        [r * Math.sin(a) - 0.032 * h, h * (j === 6 ? 1.02 : 0.973), r * Math.cos(a)],
        [k * 0.149, k * 0.064, k * 0.154],
        8,
      ).rotation.set(0.59 * Math.cos(a), 0, -0.59 * Math.sin(a))
    }
    colliders.push({ center: cap.position.clone().normalize(), radius: k * 1.05 })
  }
  const pool = pond(root),
    bench = makeBench(root),
    line = laundry(root)
  const block = (node: Group, x: number, radius: number) => {
    const center = node.localToWorld(new Vector3(x, 0, 0)).normalize()
    colliders.push({ center, radius })
  }
  block(pool, 0, 1.268)
  for (const offset of [-1, 0, 1]) block(bench, offset * 0.543, 0.31)
  for (let i = -2; i <= 2; i++) block(line, 0.589 * i, 0.224)
  return { trail, grove, pool, bench, line }
}
