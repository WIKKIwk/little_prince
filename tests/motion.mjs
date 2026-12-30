import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { Group, Matrix4, Triangle, Vector2, Vector3 } from 'three'
import { writeFileSync } from 'node:fs'

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
})
const load = (name) => vite.ssrLoadModule('/src/scene/' + name + '.ts')
const { createCharacter } = await load('character')
const { createWalking } = await load('walking')
const { getSurfaceHeight } = await load('planet')

const { walking, size } = await vite.ssrLoadModule('/src/config.ts')
await vite.close()

// Project actual triangles onto separating axes. A positive gap between the
// full intervals proves separation, even for a concave or hollow part.
const pivot = new Group(),
  keeper = createCharacter()
const { left, right, hood, body, lantern, pole, tip, feet } = keeper.parts
const rig = createWalking(pivot, keeper, [])
const s = rig.state
const v = new Vector3(),
  matrix = new Matrix4()
function meshes(group, omit = []) {
  const list = []
  function visit(o) {
    if (omit.includes(o)) return
    if (o.isMesh) list.push(o)
    o.children.forEach(visit)
  }
  visit(group)
  return list
}
const coat = meshes(body, [keeper.parts.head, left.base, right.base])
const shell = meshes(hood)
const stick = meshes(pole, [lantern])
const lamp = meshes(lantern).filter((o) => o.name !== 'Hanger')
const hands = [meshes(left.hand, [pole]), meshes(right.hand)]
const sleeve = meshes(left.base, [left.hand])
function extent(inverse, objects) {
  const min = new Vector3(Infinity, Infinity, Infinity),
    max = new Vector3(-Infinity, -Infinity, -Infinity)
  for (const o of objects) {
    matrix.multiplyMatrices(inverse, o.matrixWorld)
    const p = o.geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix)
      min.min(v)
      max.max(v)
    }
  }
  return { min, max }
}
function gap(a, b) {
  return Math.max(
    a.min.x - b.max.x,
    b.min.x - a.max.x,
    a.min.y - b.max.y,
    b.min.y - a.max.y,
    a.min.z - b.max.z,
    b.min.z - a.max.z,
  )
}
keeper.root.updateMatrixWorld()
const minGap = {}
function check(key, value) {
  minGap[key] = Math.min(minGap[key] ?? Infinity, value)
}
// The whole grip is rigid in pole space. Check triangle interiors and edges
// against an infinite cylinder, including the thumb.
const tri = new Triangle(),
  origin = new Vector3()
for (const o of hands[0]) {
  matrix.copy(pole.matrixWorld).invert().multiply(o.matrixWorld)
  const { index, attributes } = o.geometry
  for (let i = 0; i < index.count; i += 3) {
    for (const [j, p] of [tri.a, tri.b, tri.c].entries()) {
      p.fromBufferAttribute(attributes.position, index.getX(i + j)).applyMatrix4(matrix)
      p.y = 0
    }
    tri.closestPointToPoint(origin, v)
    check('shaft inside grip', v.length() - size.pole)
  }
}
const records = ['frame,phase,foot,plant,x_moon,y_moon,z_moon,drift,sole_gap']
const locked = [null, null],
  plants = [0, 0],
  contactIndex = [0, 0],
  strides = new Map()
let maxDrift = 0,
  maxGap = 0,
  minFoot = Infinity,
  minTip = Infinity,
  maxLift = 0,
  plantsPole = 0
let lastPlant = false,
  frame = 0,
  bothAir = 0,
  maxStep = 0,
  prev = [null, null]
let minPitch = Infinity,
  maxPitch = -Infinity
function sample(input) {
  const before = pivot.quaternion.clone(),
    phase = s.gait.phase
  rig.update(1 / 60, input)
  keeper.root.updateMatrixWorld()
  const dist = pivot.quaternion.angleTo(before) * size.moon
  assert.ok(Math.abs((s.gait.phase - phase) * walking.strideLength - dist) < 1e-6)
  const inv = pivot.quaternion.clone().invert()
  const rootFrame = keeper.root.matrixWorld.clone().invert()
  const poleFrame = pole.matrixWorld.clone().invert()
  const a = extent(rootFrame, coat),
    b = extent(rootFrame, shell),
    c = extent(rootFrame, stick),
    d = extent(rootFrame, lamp)
  check('pole to coat', gap(a, c))
  check('pole to hood', gap(b, c))
  check('star to hood', gap(b, d))
  check('star to coat', gap(a, d))
  const plate = extent(poleFrame, lamp)
  check('star to staff', plate.min.x - size.pole)
  // The crook curves up from the shaft. Test each of its triangles separately.
  const crook = pole.getObjectByName('Crook').geometry
  for (let i = 0; i < crook.index.count; i += 3) {
    let hi = -Infinity,
      lo = Infinity
    for (let j = 0; j < 3; j++) {
      v.fromBufferAttribute(crook.attributes.position, crook.index.getX(i + j))
      hi = Math.max(hi, v.x)
      lo = Math.min(lo, v.y)
    }
    check('star to hook', Math.max(plate.min.x - hi, lo - plate.max.y))
  }
  check('shaft to sleeve', -extent(poleFrame, sleeve).max.x - size.pole)
  for (const [i, hand] of hands.entries()) {
    const palm = extent(rootFrame, hand)
    const bodyFrame = body.matrixWorld.clone().invert()
    const mitten = extent(bodyFrame, hand)
    for (const o of coat)
      check(
        'hand ' + i + ' to ' + (o.name.includes('Scarf') ? 'scarf' : 'coat'),
        gap(extent(bodyFrame, [o]), mitten),
      )
    check('hands to hood', gap(palm, b))
    check('hands to lantern', gap(palm, d))
    if (i) check('free hand to staff', gap(palm, c))
  }
  const pos = new Vector3()
  function surfaceGap(mesh, firstContact) {
    const p = mesh.geometry.attributes.position
    let g = Infinity
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).applyQuaternion(inv)
      const gap = v.length() - getSurfaceHeight(v)
      if (gap < g) {
        if (firstContact !== undefined) contactIndex[firstContact] = i
        g = gap
      }
    }
    return g
  }
  minTip = Math.min(minTip, surfaceGap(tip))
  const cycle = Math.floor(s.gait.phase)
  if (!strides.has(cycle)) strides.set(cycle, [0, 0, 0])
  if (s.gait.staff.planted && !lastPlant) {
    plantsPole++
    strides.get(cycle)[2]++
  }
  lastPlant = s.gait.staff.planted
  if (!s.gait.feet.some((f) => f.planted)) bothAir++
  minPitch = Math.min(minPitch, lantern.rotation.x)
  maxPitch = Math.max(maxPitch, lantern.rotation.x)
  for (const [i, foot] of feet.entries()) {
    const g = surfaceGap(foot.sole, locked[i] ? undefined : i)
    minFoot = Math.min(minFoot, g)
    const point = pos.set(0, -0.031, 0).applyMatrix4(foot.sole.matrixWorld).applyQuaternion(inv)
    if (prev[i] && point.distanceTo(prev[i]) > maxStep) {
      maxStep = point.distanceTo(prev[i])
    }
    prev[i] = point.clone()
    if (!s.gait.feet[i].planted) {
      locked[i] = null
      if (Number.isFinite(g)) maxLift = Math.max(maxLift, g)
      continue
    }
    // Track the same actual lowest vertex from touchdown through toe-off.
    point
      .fromBufferAttribute(foot.sole.geometry.attributes.position, contactIndex[i])
      .applyMatrix4(foot.sole.matrixWorld)
      .applyQuaternion(inv)
    if (!locked[i]) {
      strides.get(cycle)[i]++
      plants[i]++
      locked[i] = point.clone()
    }
    const drift = point.distanceTo(locked[i])
    maxDrift = Math.max(maxDrift, drift)
    maxGap = Math.max(maxGap, Math.abs(g))
    records.push(
      [
        frame,
        s.gait.phase.toFixed(6),
        i ? 'R' : 'L',
        plants[i],
        ...point.toArray().map((n) => n.toFixed(9)),
        drift.toExponential(3),
        g.toFixed(7),
      ].join(','),
    )
  }
  frame++
}
const forward = new Vector2(0, -1),
  zero = new Vector2()
for (let i = 0; i < 3900; i++) sample(forward)
for (let i = 1; i < Math.floor(s.gait.phase); i++) assert.deepEqual(strides.get(i), [1, 1, 1])
const circuit = {
  verifiedCompleteCycles: Math.floor(s.gait.phase) - 1,
  frames: frame,
  meters: s.gait.distance,
  cycles: s.gait.phase - 0.25,
  footPlants: plants.slice(),
  staffPlants: plantsPole,
  bothAir,
}
for (const [x, z, n] of [
  [0, 0, 145],
  [1, 0, 90],
  [-1, 0, 85],
  [0, 1, 60],
  [0, 0, 160],
  [0, -0.13, 180],
  [0, 0, 90],
]) {
  for (let i = 0; i < n; i++) sample(new Vector2(x, z))
}
for (let i = 0; i < 360; i++) sample(new Vector2(Math.sin(i / 35), Math.cos(i / 35)))
for (let i = 0; i < 100; i++) sample(zero)
const result = {
  frames: frame,
  circuit,
  maxDrift,
  maxGap,
  minFoot,
  minTip,
  maxLift,
  minGap,
  bothAir,
  maxStep,
  minPitch,
  maxPitch,
}
console.log(result)
if (process.argv.includes('--save')) {
  writeFileSync('screenshots/walk/contacts.csv', records.join('\n') + '\n')
  writeFileSync('screenshots/walk/measurements.json', JSON.stringify(result, null, 2) + '\n')
}
assert.equal(bothAir, 0)
assert.ok(maxDrift < 0.02 && maxGap < 0.004 && minFoot >= -0.001 && minTip >= 0)
assert.ok(maxLift > 0.07 && circuit.footPlants.every((n) => n >= 85) && circuit.staffPlants >= 85)
for (const [key, value] of Object.entries(minGap)) assert.ok(value > 0, key + ' ' + value)
