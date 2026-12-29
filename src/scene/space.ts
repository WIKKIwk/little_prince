import {
  BackSide,
  BufferGeometry,
  LineSegments,
  LineBasicMaterial,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  Float32BufferAttribute,
  Vector3,
  type Group,
  type Object3D,
} from 'three'
import { nightShader, nightUniforms } from './night'
import { color, sky, framing, frameFor, lighting } from '../config'
import { batchClay, cord, createClayMaterial, group, lump, randomSource, star, type Point } from './materials'

function makeDome(root: Group) {
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    toneMapped: false,
    uniforms: nightUniforms,
    vertexShader: `
      varying vec3 dir;
      void main() {
        dir=position;
        gl_Position=projectionMatrix * vec4(mat3(viewMatrix) * position,1.);
      }`,
    fragmentShader: `
      varying vec3 dir;
      ${nightShader}
      void main(){
        gl_FragColor=vec4(night(normalize(dir)),1.);
        #include <colorspace_fragment>
        float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))));
        gl_FragColor.rgb+=(grain-.5)*.016;
      }`,
  })
  const dome = new Mesh(new SphereGeometry(sky.radius, 16, 10), material)
  dome.name = 'Deep sky'
  dome.frustumCulled = false
  dome.renderOrder = 1
  root.add(dome)
  return dome
}

function makeStars(root: Group) {
  const random = randomSource(5283)
  const twine = new LineBasicMaterial({
    color: sky.string,
    transparent: true,
    opacity: sky.threadOpacity,
    depthWrite: false,
  })
  const strings = new BufferGeometry()
  const points = new Float32BufferAttribute(new Float32Array(sky.count * 6), 3)
  strings.setAttribute('position', points)
  const threads = new LineSegments(strings, twine)
  threads.name = 'Suspension threads'
  threads.frustumCulled = false
  root.add(threads)
  const stars = []
  for (let i = 0; i < sky.count; i++) {
    const [x, y] = sky.mobile[i] ?? [
      (i % 2 ? -0.05 : 1.05) + (i % 2 ? -1 : 1) * random() * 1.65,
      random() * 0.78,
    ]
    // Keep all strings behind the opaque planets, including their rings.
    const z = -13 - random() * 7
    const radius = sky.starRadius + random() ** 2 * sky.starSpread
    const mat = createClayMaterial(sky.stars[i % 4], { emission: color.gold }).clone()
    const ornament = star(root, 'Hanging star ' + (i + 1), mat, [0, 0, 0], 1)
    ornament.rotation.set(random() * 0.37, random() * 0.79 - 0.38, random() * 0.94 - 0.47)
    ornament.castShadow = ornament.receiveShadow = false
    const hanging = {
      root: ornament,
      x,
      y,
      z,
      radius,
      get lit() {
        return mat.emissiveIntensity
      },
      set lit(v: number) {
        mat.emissiveIntensity = Math.max(0, Math.min(1, v))
      },
    }
    hanging.lit = lighting.starMin + lighting.starSpread * random() ** 2
    stars.push(hanging)
  }
  return { stars, points }
}

export function createSpace() {
  const root = group(null, 'Twilight theatre')
  const dome = makeDome(root)
  const { stars, points } = makeStars(group(root, 'Star mobile'))
  const planets = group(root, 'Faraway worlds')
  sky.worlds.forEach((_, i) => {
    const world = group(planets, 'Satellite ' + (i + 1))
    world.rotation.z = i === 0 ? 0.31 : -0.4
    lump(world, 'Marbled clay', sky.planets[i], [0, 0, 0], [1, 0.94, 1], 29, 1, 0.012)
    if (i !== 1) {
      const ring: Point[] = []
      for (let j = 0; j < 28; j++) {
        const a = (j * Math.PI) / 14
        ring.push([Math.cos(a) * 1.6, Math.sin(a) * 0.23, Math.sin(a) * 1.6])
      }
      cord(world, 'Ring', sky.rings, ring, 0.08, 40, true, 8)
    } else {
      for (const [dx, dy, k] of [
        [0.17, 0.27, 0.23],
        [-0.5, -0.27, 0.14],
        [-0.38, 0.18, 0.09],
      ])
        lump(world, 'Dimple', sky.shadow, [dx, dy, Math.sqrt(1 - dx * dx - dy * dy)], [k, k, 0.038])
    }
  })
  const clouds = group(root, 'Cotton clouds')
  const random = randomSource(412)
  sky.clouds.forEach((_, i) => {
    const cloud = group(clouds, 'Cloud ' + (i + 1))

    for (let j = -3; j <= 3; j++) {
      const k = (1 - 0.17 * Math.abs(j)) * (0.61 + random() * 0.61)
      lump(
        cloud,
        'Cotton puff',
        i % 2 ? sky.cloud : sky.shadow,
        [j * 0.31, 0.28 * k, random() * 0.33],
        [0.53 * k, 0.41 * k, 0.45 * k],
        16,
        1,
        0.022,
      )
    }
  })
  batchClay(clouds)
  batchClay(planets)
  for (const branch of [planets, clouds])
    branch.traverse((node) => {
      node.castShadow = node.receiveShadow = false
    })
  // Stage the distant set for the initial lens, then leave it fixed during orbit.
  function resize(aspect: number) {
    const portrait = aspect < 1
    const a = framing.elevation
    const { distance, target: aim, tan } = frameFor(aspect)
    function stage(node: Object3D, [x, y, z, r]: number[]) {
      const depth = distance - z
      const h = depth * 2 * tan
      node.position.set(
        (x - 0.5) * h * aspect,
        aim + z * Math.sin(a) + (0.5 - y) * h * Math.cos(a),
        z * Math.cos(a) - (0.5 - y) * h * Math.sin(a),
      )
      node.scale.setScalar(r * h)
    }
    planets.children.forEach((world, i) => stage(world, (portrait ? sky.portraitWorlds : sky.worlds)[i]))
    clouds.children.forEach((cloud, i) => stage(cloud, (portrait ? sky.portraitClouds : sky.clouds)[i]))
    stars.forEach(({ root, x, y, z, radius }, i) => {
      const py = portrait && i < sky.mobile.length ? (y > 0.32 ? y * 0.76 : y * 0.94) : y
      stage(root, [x, py, z, radius * (portrait ? 0.61 : 1)])
      const top = new Vector3(0, 0.93 * root.scale.x, 0).applyQuaternion(root.quaternion).add(root.position)
      points.setXYZ(i * 2, top.x, top.y, top.z)
      points.setXYZ(i * 2 + 1, top.x, top.y + sky.threadLength, top.z)
    })
    points.needsUpdate = true
  }
  return { root, parts: { dome, stars, planets, clouds, resize }, update(_time: number, _delta: number) {} }
}
