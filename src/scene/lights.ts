import {
  DataTexture,
  LinearFilter,
  RedFormat,
  RepeatWrapping,
  Matrix4,
  Matrix3,
  Mesh,
  Vector3,
  DirectionalLight,
  HemisphereLight,
  PointLight,
  type MeshStandardMaterial,
  type Object3D,
} from 'three'
import { getSurfaceHeight } from './planet'
import { keeperRadii, size, lighting as l } from '../config'
import { group } from './materials'

export function createLights(lantern: Object3D, elevation: number) {
  const root = group(null, 'Studio lights')
  const key = new DirectionalLight(l.key, l.power)
  key.name = 'Warm softbox'
  key.target.position.y = elevation
  key.target.name = 'Key aim'
  const [x, y, z] = l.keyPosition
  key.position.set(x, elevation + y, z)
  key.castShadow = true
  key.shadow.mapSize.setScalar(l.shadow)
  const extent = l.shadowExtent
  Object.assign(key.shadow.camera, {
    left: -extent,
    right: extent,
    bottom: -extent,
    top: extent,
    near: l.shadowNear,
    far: l.shadowFar,
  })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias = l.normalBias
  key.shadow.bias = l.bias
  key.shadow.radius = l.softness
  const fill = new HemisphereLight(l.fill, l.bounce, l.ambient)
  fill.name = 'Cool sky fill'
  const flame = new PointLight(l.flame, l.intensity, l.range)
  flame.name = 'Lantern wick'
  flame.position.set(...l.wickOffset)
  lantern.add(flame)
  root.add(key, key.target, fill)
  return { root, parts: { key, fill, flame }, update(_time: number, _delta: number) {} }
}

// Approximate soft contact shade once in vertex colors. Only nearby clay
// volumes contribute. This needs no render target or screen-space pass.
export function shadeContacts(surface: Mesh | null, ...assemblies: Object3D[]) {
  const shapes: { mesh: Mesh; center: Vector3; radius: number }[] = []
  for (const assembly of assemblies) {
    assembly.updateMatrixWorld(true)
    assembly.traverse((node) => {
      if (!(node instanceof Mesh) || node.material.transparent) return
      const g = node.geometry
      g.computeBoundingBox()
      const extent = g.boundingBox.getSize(new Vector3())
      const radius = 0.48 * Math.cbrt(extent.x * extent.y * extent.z) * node.matrixWorld.getMaxScaleOnAxis()
      const center = g.boundingBox.getCenter(new Vector3()).applyMatrix4(node.matrixWorld)
      shapes.push({ mesh: node, center, radius })
    })
  }
  const position = new Vector3(),
    normal = new Vector3(),
    offset = new Vector3()
  for (const mesh of [surface, ...shapes.map((s) => s.mesh)]) {
    if (!mesh) continue
    const g = mesh.geometry,
      world = mesh.matrixWorld
    const bounds = g.boundingSphere!.clone().applyMatrix4(world)
    const nearby = shapes.filter(
      (s) =>
        s.mesh !== mesh &&
        s.radius > 0.035 &&
        s.center.distanceTo(bounds.center) < bounds.radius + s.radius * 2.7,
    )
    const { position: p, normal: n, color: rgb } = g.attributes
    const basis = new Matrix3().getNormalMatrix(world)
    for (let i = 0; i < p.count; i++) {
      position.fromBufferAttribute(p, i).applyMatrix4(world)

      normal.fromBufferAttribute(n, i).applyMatrix3(basis).normalize()
      let shade = 0
      for (const { center, radius } of nearby) {
        offset.subVectors(center, position)
        const d2 = offset.lengthSq(),
          r2 = radius * radius
        if (d2 >= 7 * r2 || d2 === 0) continue
        const facing = normal.dot(offset) / Math.sqrt(d2)
        shade += Math.max(0, facing + 0.16) * Math.max(0, Math.min(1, r2 / d2) - 1 / 7)
      }
      const factor = 1 / (1 + shade * (mesh === surface ? l.contactGround : l.contactClay))
      rgb.setXYZ(i, rgb.getX(i) * factor, rgb.getY(i) * factor, rgb.getZ(i) * Math.sqrt(factor))
    }
  }
}

// The terrain vertices are farther apart than the pebbles. Bake a finer
// contact mask from near-ground vertices in moon coordinates, with longitude
// along the walking route. Keep the moving keeper out of the bake.
function groundMask(garden: Object3D) {
  const width = l.contactResolution,
    height = Math.ceil(width / Math.PI)
  const pixels = new Uint8Array(width * height)
  const p = new Vector3()
  garden.updateMatrixWorld(true)
  garden.traverse((mesh) => {
    if (!(mesh instanceof Mesh) || (mesh.material.transparent && mesh.name !== 'Heavy glass foot')) return
    const vertices = mesh.geometry.attributes.position
    for (let i = 0; i < vertices.count; i++) {
      p.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld)
      const gap = p.length() - getSurfaceHeight(p)
      if (gap > 0.13 || gap < -0.1) continue
      p.normalize()
      const u = (Math.atan2(-p.z, p.y) / (2 * Math.PI) + 0.5) * width - 0.5
      const v = (0.5 + 0.5 * p.x) * height - 0.5
      const strength = 0.49 * Math.max(0, 1 - Math.abs(gap) / 0.13)
      const r = ((0.076 + Math.max(gap, 0) * 0.69) * width) / (2 * Math.PI * size.moon)
      for (let y = Math.max(0, Math.ceil(v - r)); y <= Math.min(height - 1, v + r); y++) {
        for (let x = Math.ceil(u - r); x <= u + r; x++) {
          const d2 = ((x - u) ** 2 + (y - v) ** 2) / (r * r)
          if (d2 >= 1) continue
          const k = y * width + ((x + width) % width)
          pixels[k] = Math.max(pixels[k], 255 * strength * (1 - d2) ** 2)
        }
      }
    }
  })
  // Soften the spacing between vertex samples, including across longitude zero.
  const temp = new Uint8Array(pixels.length)
  for (let row = 0; row < pixels.length; row += width) {
    const read = (x: number) => pixels[row + ((x + width) % width)]
    for (let x = 0; x < width; x++)
      temp[row + x] = (read(x - 2) + 4 * read(x - 1) + 6 * read(x) + 4 * read(x + 1) + read(x + 2)) / 16
  }
  for (let i = 2 * width; i < pixels.length - 2 * width; i++) {
    pixels[i] =
      (temp[i - 2 * width] + 4 * temp[i - width] + 6 * temp[i] + 4 * temp[i + width] + temp[i + 2 * width]) / 16
  }
  const mask = new DataTexture(pixels, width, height, RedFormat)
  mask.name = 'Garden contact shade'
  mask.wrapS = RepeatWrapping
  mask.magFilter = mask.minFilter = LinearFilter
  mask.needsUpdate = true
  return mask
}

export function groundContacts(moon: Mesh, garden: Object3D, legs: [Object3D, Object3D]) {
  const contacts = groundMask(garden)
  const boots = legs.map((leg) => {
    const sole = leg.getObjectByName('Boot sole')!
    const boot = sole.parent!
    sole.updateMatrix()
    const fromLeg = sole.matrix.clone().invert()
    const local = new Matrix4()
    return { local, update: () => local.copy(boot.matrixWorld).invert().premultiply(fromLeg) }
  })
  moon.onBeforeRender = () => {
    for (const boot of boots) boot.update()
  }
  // The clay factory caches materials. Only this surface needs the contact mask.
  const clay = (moon.material as MeshStandardMaterial).clone()
  moon.material = clay
  clay.onBeforeCompile = (shader) => {
    shader.uniforms.contacts = { value: contacts }
    shader.uniforms.soleL = { value: boots[0].local }
    shader.uniforms.soleR = { value: boots[1].local }
    const varying = 'varying vec3 onMoon; varying vec3 bootL, bootR;\n'
    shader.vertexShader =
      varying +
      'uniform mat4 soleL, soleR;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        onMoon=position;
        vec4 groundPoint=modelMatrix*vec4(position,1.);
        bootL=(soleL*groundPoint).xyz;
        bootR=(soleR*groundPoint).xyz;
      `,
      )
    shader.fragmentShader =
      varying +
      `
      uniform sampler2D contacts;
      float contact(vec3 xyz) {
        vec2 d=xyz.xz/vec2(${keeperRadii.bootSole[0]},${keeperRadii.bootSole[2]});
        return (1.-smoothstep(.26,2.25,dot(d,d)))*smoothstep(-.15,-.035,xyz.y);
      }
    ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec3 dir=normalize(onMoon);
      vec2 at=.5+vec2(atan(-dir.z,dir.y+1.e-7)*.15915494,dir.x*.5);
      float shade=max(texture2D(contacts,at).r,.84*max(contact(bootL),contact(bootR)));
      diffuseColor.rgb*=1.-shade*vec3(1.,.96,.78);
    `,
      )
  }
}
