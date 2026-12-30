import { ACESFilmicToneMapping, PCFShadowMap, Scene, WebGLRenderer } from 'three'
import { createClaySet, group } from './scene/materials'
import { lighting, size } from './config'
import { createCamera } from './scene/camera'
import { createCharacter } from './scene/character'
import { createLights, groundContacts, shadeContacts } from './scene/lights'
import { createPlanet } from './scene/planet'
import { createProps } from './scene/props'
import { createSpace } from './scene/space'
import { createHorizonCull } from './scene/visibility'
import { bindMovement, createWalking } from './scene/walking'

const canvas = document.querySelector('canvas')!
const renderer = new WebGLRenderer({ canvas, antialias: true })
renderer.toneMapping = ACESFilmicToneMapping
renderer.toneMappingExposure = lighting.exposure
renderer.shadowMap.enabled = true
renderer.shadowMap.type = PCFShadowMap
const scene = new Scene()
scene.name = 'The Evening Round'
const keeper = createCharacter()
const planet = createPlanet()
const props = createProps()
const planetPivot = group(null, 'planetPivot')
planetPivot.add(planet.root, props.root)
const walk = createWalking(planetPivot, keeper, props.parts.colliders)
shadeContacts(planet.parts.moon, props.root)
shadeContacts(null, keeper.root)
groundContacts(planet.parts.moon, props.root, [keeper.parts.legL, keeper.parts.legR])
const set = createClaySet(planetPivot, keeper.root)
const cull = createHorizonCull(props.root, planetPivot.quaternion)
const space = createSpace()
const lights = createLights(keeper.parts.wick, size.moon)
const camera = createCamera(canvas, invalidate)
scene.add(set.root, space.root, lights.root, camera.root)
const input = bindMovement(canvas, () => camera.parts.yaw, invalidate)

let pending = false,
  previous = 0
// A slow frame during shader compilation should not lower the resolution.
// Adjust only the drawing buffer after sustained misses, never simulation time.
let samples = 0,
  elapsed = 0
function fitFrameBudget(dt: number, active: boolean) {
  const limit = Math.min(devicePixelRatio, size.pixelRatio)
  const current = renderer.getPixelRatio()
  if (active && limit > 1) {
    elapsed += dt
    if (++samples < 24) return
    if (elapsed > samples / 50 && current > 1) renderer.setPixelRatio(Math.max(1, current - 0.25))
  } else if (current !== limit) renderer.setPixelRatio(limit)
  samples = elapsed = 0
}

function invalidate() {
  if (!pending) {
    pending = true
    requestAnimationFrame(draw)
  }
}
function draw(time: number) {
  const dt = previous ? Math.min(0.1, (time - previous) * 0.001) : 1 / 60
  previous = time
  pending = false
  walk.update(dt, input)
  const following = camera.update(dt, walk.state, keeper.root.position.y)
  // Keep the paper theatre behind the camera's subject throughout a turn.
  space.root.rotation.y = camera.parts.yaw
  const active = input.lengthSq() > 0 || walk.moving || following
  fitFrameBudget(dt, active)
  cull(camera.root.position)
  renderer.render(scene, camera.root)
  invalidate()
}
function resize() {
  samples = elapsed = 0
  const { clientWidth: w, clientHeight: h } = canvas
  renderer.setPixelRatio(Math.min(devicePixelRatio, size.pixelRatio))
  renderer.setSize(w, h, false)
  camera.parts.resize(w, h)
  space.parts.resize(w / h)
  invalidate()
}
window.addEventListener('resize', resize)
resize()
