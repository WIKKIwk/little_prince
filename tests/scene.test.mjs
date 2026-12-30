import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Raycaster, Vector2, Vector3 } from 'three'
import { createServer } from 'vite'

// Run the same TypeScript modules as the app without a browser or GL context.
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
})
const load = (file) => vite.ssrLoadModule('/src/scene/' + file + '.ts')
const { createCharacter } = await load('character')
const { createProps } = await load('props')
const { createPlanet, getSurfaceHeight, placeOnPlanet } = await load('planet')
const { createSpace } = await load('space')
const { createClayMaterial, createClaySet } = await load('materials')
const { createLights, groundContacts, shadeContacts } = await load('lights')
const { createWalking, turnDelta } = await load('walking')
const { createCamera } = await load('camera')
const { createHorizonCull } = await load('visibility')
const { route } = await load('places')
const { size, walking } = await vite.ssrLoadModule('/src/config.ts')
await vite.close()

const keeper = createCharacter(),
  planet = createPlanet(),
  props = createProps(),
  space = createSpace()
const lights = createLights(keeper.parts.wick, size.moon)
const planetPivot = new Group()
planetPivot.name = 'planetPivot'
planetPivot.add(planet.root, props.root)
createWalking(planetPivot, keeper, props.parts.colliders)
const surface = planet.parts.moon
shadeContacts(surface, props.root)
shadeContacts(null, keeper.root)
groundContacts(surface, props.root, [keeper.parts.legL, keeper.parts.legR])

test('placements follow the pressed surface and preserve heading around local up', () => {
  const origin = new Group(),
    rotated = new Group()
  placeOnPlanet(origin, 1.23, 0.37, 0)
  placeOnPlanet(rotated, 1.23, 0.37, Math.PI / 2)
  const axis = (node, v) => v.applyQuaternion(node.quaternion)
  const up = axis(origin, new Vector3(0, 1, 0))
  assert.ok(origin.position.equals(rotated.position))
  assert.ok(up.distanceTo(axis(rotated, new Vector3(0, 1, 0))) < 1e-6)
  assert.ok(axis(origin, new Vector3(1, 0, 0)).distanceTo(axis(rotated, new Vector3(0, 0, 1))) < 1e-6)
  const sample = (a, b) => placeOnPlanet(new Group(), a, b, 0).position
  const east = sample(1.23, 0.3701).sub(sample(1.23, 0.3699))
  const north = sample(1.2301, 0.37).sub(sample(1.2299, 0.37))
  assert.ok(up.dot(east.cross(north).normalize()) > 0.999)
})

test('boots, staff, home props, grove, bench and posts meet the rendered surface', () => {
  const ray = new Raycaster()
  const contacts = []
  for (const { root } of [keeper, props])
    root.traverse((mesh) => {
      if (
        !mesh.isMesh ||
        ![
          'Boot sole',
          'Foot',
          'Ladder rail',
          'Heavy glass foot',
          'Stem',
          'Ferrule',
          'Splayed leg',
          'Forked post',
        ].includes(mesh.name)
      )
        return
      const p = mesh.geometry.attributes.position
      const bottom = new Vector3(0, Infinity, 0)
      const v = new Vector3()
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld)
        if (v.lengthSq() < bottom.lengthSq()) bottom.copy(v)
      }
      if (mesh.name === 'Ferrule' && bottom.y > size.moon + 1) return
      const radial = bottom.clone().normalize()
      ray.set(radial.clone().multiplyScalar(size.moon + 2), radial.negate())
      const hit = ray.intersectObject(surface)[0]
      const gap = bottom.length() - hit.point.length()
      assert.ok(gap <= 0.002 && gap > -0.13, mesh.name + ' gap ' + gap)
      contacts.push(mesh)
    })
  assert.equal(contacts.length, 28)
})

test('getSurfaceHeight agrees with independent mesh raycasts over the whole sphere', () => {
  assert.equal(size.moon, 9)
  const ray = new Raycaster()
  for (let i = 0; i <= 100; i++) {
    const y = i / 50 - 1,
      r = Math.sqrt(1 - y * y),
      a = i * 2.4
    const n = new Vector3(r * Math.cos(a), y, r * Math.sin(a))
    ray.set(n.clone().multiplyScalar(11), n.clone().negate())
    const hit = ray.intersectObject(surface)[0]
    assert.ok(Math.abs(getSurfaceHeight(n.clone().multiplyScalar(4)) - hit.point.length()) < 1e-6)
  }
})

test('the camera starts behind and above the keeper, then follows a turn with the horizon in view', () => {
  const child = createCharacter()
  const rig = createWalking(new Group(), child, [])
  const camera = createCamera(new EventTarget(), () => {})
  const checkView = () => {
    const offset = camera.root.position.clone().sub(child.root.position)
    const facing = new Vector3(0, 0, 1).applyQuaternion(child.root.quaternion)
    assert.ok(offset.y > 0)
    assert.ok(offset.normalize().dot(facing) < -0.8)
    camera.root.updateMatrixWorld()
    const ray = new Raycaster()
    for (const [y, onMoon] of [
      [0.9, false],
      [-0.9, true],
    ]) {
      ray.setFromCamera(new Vector2(0, y), camera.root)
      assert.equal(ray.intersectObject(surface).length > 0, onMoon)
    }
  }
  const tick = (input) => {
    rig.update(1 / 60, input)
    camera.update(1 / 60, rig.state, child.root.position.y)
  }
  camera.parts.resize(1440, 900)
  tick(new Vector2())
  checkView()
  const right = new Vector2(1, 0)
  tick(right)
  assert.ok(Math.abs(camera.parts.yaw) > 0 && Math.abs(camera.parts.yaw) < 0.1)
  for (let i = 0; i < 120; i++) tick(right)
  checkView()
  camera.parts.resize(390, 844)
  tick(right)
  checkView()
})

test('sliding around the cottage turns the keeper toward the resolved movement', () => {
  const pivot = new Group()
  const rig = createWalking(pivot, createCharacter(), props.parts.colliders)
  const left = new Vector2(-1, 0)
  let sliding = 0
  for (let i = 0; i < 120; i++) {
    const inverse = pivot.quaternion.clone().invert()
    rig.update(1 / 60, left)
    const delta = pivot.quaternion.clone().multiply(inverse)
    // Recover the actual XZ displacement from the patch now beneath the keeper.
    const direction = new Vector3(0, 1, 0).applyQuaternion(delta.invert())
    if (rig.state.speed < 0.1) continue
    const actual = Math.atan2(direction.x, direction.z)
    assert.ok(Math.abs(turnDelta(actual, rig.state.bearing)) < 1e-6)
    if (Math.abs(turnDelta(actual, -Math.PI / 2)) > 0.5) {
      sliding++
      if (sliding > 15) assert.ok(Math.abs(turnDelta(actual, rig.state.heading)) < 0.2)
    }
  }
  assert.ok(sliding > 15)
})

test('one circuit crosses both poles without flips, direction reversal or loss of contact', () => {
  const pivot = new Group(),
    child = createCharacter(),
    walk = createWalking(pivot, child, [])
  const start = pivot.quaternion.clone(),
    previous = start.clone(),
    up = new Vector3(0, 1, 0)
  const input = new Vector2(0, -1)
  let arc = 0
  for (let i = 0; i < 650; i++) {
    previous.copy(pivot.quaternion)
    walk.update(0.1, input)
    const delta = previous.angleTo(pivot.quaternion)
    arc += delta
    assert.ok(delta < 0.010001)
    assert.ok(Math.abs(pivot.quaternion.length() - 1) < 1e-10)
    const n = up.clone().applyQuaternion(pivot.quaternion.clone().invert())
    assert.ok(n.distanceTo(new Vector3(0, Math.cos(arc), -Math.sin(arc))) < 1e-7)
    assert.ok(child.root.position.distanceTo(up.clone().multiplyScalar(getSurfaceHeight(n))) < 1e-7)
    if (i === 0) assert.ok(walk.state.speed > 0 && walk.state.speed < 0.9)
    if (i > 15) assert.ok(Math.abs(walk.state.speed - 0.9) < 0.001)
    if (i % 10 === 0) {
      child.root.updateMatrixWorld()
      for (const {
        foot: { leg },
        planted,
      } of walk.state.gait.feet) {
        const sole = leg.getObjectByName('Boot sole')
        const p = sole.geometry.attributes.position
        let gap = Infinity
        const inverse = pivot.quaternion.clone().invert()
        for (let j = 0; j < p.count; j++) {
          const point = new Vector3()
            .fromBufferAttribute(p, j)
            .applyMatrix4(sole.matrixWorld)
            .applyQuaternion(inverse)
          gap = Math.min(gap, point.length() - getSurfaceHeight(point))
        }
        assert.ok(planted ? Math.abs(gap) < 0.004 : gap >= -0.001, 'sole gap ' + gap)
      }
    }
  }
  assert.ok(arc > Math.PI * 2)
  assert.ok(Math.abs(Math.cos(walk.state.heading) + 1) < 1e-6)
  walk.update(0.05, new Vector2())
  assert.ok(walk.state.speed > 0 && walk.state.speed < 0.9)
  walk.update(1, new Vector2())
  assert.equal(walk.state.speed, 0)
})

test('the home colliders block direct travel and allow sliding away', () => {
  const pivot = new Group(),
    child = createCharacter(),
    obstacles = props.parts.colliders
  const walk = createWalking(pivot, child, obstacles)
  const house = obstacles[0]
  const input = new Vector2(house.center.x, house.center.z).normalize()
  const up = new Vector3(0, 1, 0)
  for (let i = 0; i < 100; i++) {
    walk.update(0.05, input)
    const normal = up.clone().applyQuaternion(pivot.quaternion.clone().invert())
    for (const obstacle of obstacles)
      assert.ok(normal.angleTo(obstacle.center) * size.moon >= walking.radius + obstacle.radius - 1e-5)
  }
  assert.ok(walk.state.speed < 0.001)
  walk.update(0.6, new Vector2(1, 0))
  assert.ok(walk.state.speed > 0.8)
})

test('the full pebble loop leaves space between the keeper and every collider', () => {
  assert.ok(route(0).distanceTo(route(2 * Math.PI)) < 1e-8)
  for (let i = 0; i < 1440; i++) {
    const point = route((i * Math.PI) / 720)
    for (const obstacle of props.parts.colliders)
      assert.ok(point.angleTo(obstacle.center) * size.moon > walking.radius + obstacle.radius)
  }
  const { trail, grove, pool, bench, line } = props.parts
  assert.ok(trail.children.length > 100)
  const tall = grove.children.filter((node) => {
    const cap = node.getObjectByName('Velvet cap')
    cap.geometry.computeBoundingBox()
    return cap.position.y + cap.geometry.boundingBox.max.y > size.child
  })
  assert.ok(tall.length >= 3)
  assert.ok(pool.getObjectByName('Little rowboat') && bench && line.getObjectByName('Patched blanket 3'))
})

test('52 stars have independent dimmers and a single thread each', () => {
  space.parts.planets.traverse((mesh) => {
    if (mesh.isMesh) {
      assert.equal(mesh.material.transparent, false)
      assert.equal(mesh.material.opacity, 1)
      assert.equal(mesh.material.depthWrite, true)
    }
  })
  const { stars, resize } = space.parts
  assert.equal(stars.length, 52)
  assert.equal(new Set(stars.map((s) => s.root)).size, stars.length)
  const other = stars[1].lit
  stars[0].lit = -0.2
  assert.equal(stars[0].root.material.emissiveIntensity, 0)
  stars[0].lit = 1.5
  assert.equal(stars[0].lit, 1)
  assert.equal(stars[1].lit, other)
  for (const aspect of [390 / 844, 16 / 9]) {
    resize(aspect)
    const p = space.root.getObjectByName('Suspension threads').geometry.attributes.position
    assert.equal(p.count, stars.length * 2)
    stars.forEach(({ root }, i) => {
      const tip = root.localToWorld(new Vector3(0, 0.93, 0))
      assert.ok(tip.distanceTo(new Vector3().fromBufferAttribute(p, i * 2)) < 1e-5)
    })
  }
})

test('clay uses one generated relief map and matte finish', () => {
  const a = createClayMaterial(0xc0ffee, { roughness: 0 })
  const b = createClayMaterial(0x123456, { roughness: 1 })
  assert.ok(a.normalMap?.isDataTexture)
  assert.equal(a.normalMap, b.normalMap)
  assert.equal(a.metalness, 0)
  assert.equal(a.roughness, 0.8)
  assert.equal(b.roughness, 0.95)
})

test('batching preserves the rig and fits the budget even with a full shadow pass', () => {
  const set = createClaySet(planetPivot, keeper.root)
  assert.equal(planet.root.parent, planetPivot)
  assert.equal(props.root.parent, planetPivot)
  assert.equal(keeper.root.parent, set.root)
  for (const item of [space.root, space.parts.stars[0].root, space.parts.clouds, lights.parts.key])
    assert.equal(planetPivot.getObjectById(item.id), undefined)
  const parents = {
    body: keeper.root,
    head: 'body',
    hood: 'head',
    eyelids: 'head',
    armL: 'body',
    armR: 'body',
    legL: keeper.root,
    legR: keeper.root,
    pole: keeper.parts.left.hand,
    lantern: 'pole',
  }
  for (const [name, parent] of Object.entries(parents)) {
    const joint = keeper.root.getObjectByName(name)
    assert.equal(joint, keeper.parts[name])
    assert.ok(joint.isGroup)
    assert.equal(joint.parent.id, (typeof parent === 'string' ? keeper.parts[parent] : parent).id)
  }
  assert.equal(lights.parts.flame.parent, keeper.parts.wick)
  let triangles = 0,
    shadow = 0
  for (const { root } of [set, space])
    root.traverse((node) => {
      if (!node.isMesh && !node.isSprite) return
      const count = (node.geometry.index ?? node.geometry.attributes.position).count / 3
      triangles += count
      if (node.castShadow) shadow += count
    })
  console.log({ triangles, shadow })
  assert.ok(triangles + shadow < 150000)
})

test('only natural surfaces switch finish, and the pond shares the procedural sky', () => {
  const relief = createClayMaterial(0xffffff).normalMap
  for (const clay of [keeper.root, props.parts.house, planet.root, ...space.parts.stars.map((s) => s.root)]) {
    clay.traverse((node) => {
      if (!node.isMesh) return
      assert.ok(node.material.isMeshStandardMaterial, node.name)
      assert.equal(node.material.normalMap, relief, node.name)
      assert.ok(node.material.roughness >= 0.8 && node.material.roughness <= 0.95, node.name)
    })
  }
  const jar = props.parts.jar.getObjectByName('Glass jar')
  assert.ok(jar.material.transparent && !jar.material.depthWrite && !jar.castShadow)
  assert.ok(jar.material.uniforms.behind.value.isFramebufferTexture)
  const water = props.parts.pool.getObjectByName('Still water').material
  assert.equal(water, props.parts.pool.getObjectByName('Pale shallows').material)
  for (const key of ['stars', 'clouds']) {
    const map = space.parts.dome.material.uniforms[key].value
    assert.ok(map.isDataTexture)
    assert.equal(map, water.uniforms[key].value)
    assert.ok(map.image.data.some((x) => x > 160))
  }
  const stars = water.uniforms.stars.value.image.data
  assert.ok(stars.filter((value) => value > 160).length < stars.length * 0.01)
  assert.ok(
    water.uniforms.keyDir.value.distanceTo(
      lights.parts.key.position.clone().sub(lights.parts.key.target.position).normalize(),
    ) < 1e-8,
  )
})

test('the rolling moon hides distant props and reveals them at their station', () => {
  const planet = new Group(),
    garden = createProps()
  planet.add(garden.root)
  const cull = createHorizonCull(garden.root, planet.quaternion)
  const camera = new Vector3(0, 11, 6)
  cull(camera)
  assert.ok(garden.parts.house.visible)
  assert.ok(!garden.parts.pool.visible)
  planet.quaternion.setFromUnitVectors(garden.parts.pool.position.clone().normalize(), new Vector3(0, 1, 0))
  cull(camera)
  assert.ok(garden.parts.pool.visible)
})

test('idle breath, blink and nod keep the planted boots fixed after batching', () => {
  const child = createCharacter(),
    pivot = new Group()
  const walk = createWalking(pivot, child, [])
  createClaySet(pivot, child.root)
  const { feet, body, head, pupils, left } = child.parts
  const inputs = new Vector2()
  const phase = walk.state.gait.phase
  const initial = feet.map((foot) => foot.boot.getWorldPosition(new Vector3()))
  let blink = false,
    breath = false,
    nod = false
  for (let frame = 0; frame < 260; frame++) {
    walk.update(1 / 60, inputs)
    blink ||= pupils[0].scale.y < 0.1
    breath ||= body.position.y > size.hip + 0.003
    nod ||= head.rotation.x > 0.085
    assert.equal(phase, walk.state.gait.phase)
    feet.forEach((foot, i) =>
      assert.ok(initial[i].distanceTo(foot.boot.getWorldPosition(new Vector3())) < 1e-8),
    )
  }
  assert.ok(blink && breath && nod)
  assert.ok(left.tube.parent === left.base)
  assert.ok(child.parts.pole.parent === left.hand)
})
