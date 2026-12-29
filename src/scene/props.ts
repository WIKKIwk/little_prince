import { Vector3, type Group, type Object3D } from 'three'
import { color as c, gardenRadii as radii, lighting, setColor as p, setSize as s } from '../config'
import { cord, createClayMaterial, group, lump, profile, randomSource, star, type Point } from './materials'
import { createGlass } from './optics'
import { createPlaces } from './places'
import type { Collider } from './walking'
import { supportHeight, onCrown } from './planet'

function makeHouse(root: Group) {
  const house = group(root, 'Teapot cottage')
  onCrown(house, s.houseAt[0], s.houseAt[1], 0.16)
  const pot = group(house, 'Earthenware teapot')
  pot.rotation.z = -0.18
  lump(pot, 'Foot', p.rim, [0, 0.045, 0], radii.potFoot, 22, 0.76)
  lump(pot, 'Terracotta belly', p.pot, [0, 0.561, 0], [s.pot, 0.59, 0.615], 30, 0.88)
  cord(
    pot,
    'Loop handle',
    p.rim,
    [
      [0.45, 0.87, 0],
      [0.79, 1.02, 0],
      [0.96, 0.9, 0],
      [0.941, 0.634, 0],
      [0.706, 0.387, 0],
      [0.54, 0.348, 0],
    ],
    radii.loopHandle,
    24,
    false,
    10,
  )
  const spout = profile(
    pot,
    'Curved spout',
    p.pot,
    [0, 0, 0],
    [
      [0.226, 0.348],
      [0.206, 0.494],
      [0.16, 0.627],
      [0.112, 0.796],
      [0.106, 0.98],
      [0.141, 1.08],
      [0.127, 1.11],
      [0.087, 1.1],
      [0.071, 0.999],
    ],
    18,
  )
  const positions = spout.geometry.getAttribute('position')
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i)
    positions.setX(i, positions.getX(i) - 0.51 - 0.53 * (y - 0.348) - 0.136 * Math.sin((y - 0.348) * 4.3))
  }
  spout.geometry.computeVertexNormals()
  lump(pot, 'Spout opening', p.sill, [-0.899, 1.079, 0], radii.spoutOpening)
  lump(pot, 'Neck band', p.rim, [0, 1.027, 0], radii.neckBand, 22)
  const lid = group(pot, 'Crooked lid', [0, 1.072, 0])
  lid.rotation.z = 0.117
  lump(lid, 'Lid flange', p.glaze, [0, 0, 0], radii.lidFlange, 24)
  lump(lid, 'Domed roof', p.lid, [0, 0.05, 0], radii.domedRoof, 24)
  lump(lid, 'Finial base', p.sill, [0, 0.244, 0], radii.finialBase)
  lump(lid, 'Lid knob', c.brass, [0, 0.32, 0], radii.lidKnob, 16, 0.78)
  const window = group(pot, 'Round window', [-0.105, 0.649, 0.591])
  window.rotation.y = -0.16
  lump(window, 'Wood frame', p.sill, [0, 0, 0], radii.woodFrame, 28)
  lump(window, 'Ochre trim', p.bands, [0, 0, 0.036], radii.ochreTrim, 28)
  lump(
    window,
    'Light through glass',
    createClayMaterial(p.pane, { emission: c.gold, glow: lighting.windowEmission }),
    [0, 0, 0.074],
    [s.pane, s.pane, 0.073],
    26,
  )
  for (let i = 0; i < 2; i++)
    cord(
      window,
      'Mullion',
      p.sill,
      [
        [0, -0.234, 0.113],
        [0, 0, 0.151],
        [0, 0.234, 0.11],
      ],
      radii.mullion,
    ).rotation.z = (i * Math.PI) / 2
  const door = group(pot, 'Front door', [0.398, 0.357, 0.462])
  door.rotation.y = 0.679
  lump(door, 'Frame', p.rim, [0, 0, 0], radii.frame, 18, 0.6)
  lump(door, 'Painted door', p.door, [0, 0, 0.031], radii.paintedDoor, 18, 0.62)
  lump(door, 'Doorknob', c.brass, [0.081, 0, 0.092], radii.doorknob)
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    lump(pot, 'Slip dot', p.bands, [0.572 * Math.sin(a), 0.905, 0.527 * Math.cos(a)], radii.slipDot, 8)
  }
  const ladder = group(house, 'Leaning ladder', [1.16, 0, 0.324])
  ladder.rotation.set(-0.152, 0.14, 0.427)
  for (const side of [-1, 1]) {
    const x = side * s.rung
    const foot = supportHeight(ladder, x, 0)
    cord(
      ladder,
      'Ladder rail',
      c.wood,
      [
        [x, foot, 0],
        [x + 0.012, 0.59, 0],
        [x, s.ladder, 0],
      ],
      radii.ladderRail,
    )
    lump(ladder, 'End grain', c.button, [x, s.ladder, 0], radii.endGrain, 8)
  }
  for (let i = 1; i <= 6; i++) {
    const y = i * 0.19
    cord(
      ladder,
      'Rung',
      c.button,
      [
        [-s.rung, y, 0.01],
        [0, y + 0.01, 0.014],
        [s.rung, y, 0.01],
      ],
      radii.rung,
      5,
    )
  }
  return { house, ladder }
}

function makeJar(root: Group) {
  const jar = group(root, 'Jar of unlit stars')
  onCrown(jar, s.jarAt[0], s.jarAt[1], -0.12)
  jar.translateY(-0.011)
  const glass = createGlass()
  const wall = profile(
    jar,
    'Glass jar',
    glass.wall,
    [0, 0, 0],
    [
      [0, -0.01],
      [0.15, -0.01],
      [s.jar, 0.024],
      [s.jar, 0.332],
      [0.162, 0.373],
      [0.127, 0.407],
      [0.127, 0.438],
      [0.149, 0.447],
      [0.147, 0.47],
      [0.124, 0.47],
    ],
    24,
  )
  glass.bind(wall)
  const base: Point[] = []
  for (let i = 0; i < 16; i++)
    base.push([0.163 * Math.cos((i * Math.PI) / 8), 0.018, 0.163 * Math.sin((i * Math.PI) / 8)])
  cord(jar, 'Heavy glass foot', glass.rim, base, radii.heavyGlassFoot, 22, true).castShadow = false
  const ring: Point[] = []
  for (let i = 0; i < 16; i++)
    ring.push([0.143 * Math.cos((i * Math.PI) / 8), 0.458, 0.143 * Math.sin((i * Math.PI) / 8)])
  cord(jar, 'Glass lip', glass.rim, ring, radii.glassLip, 22, true).castShadow = false
  cord(
    jar,
    'Reflected streak',
    glass.streak,
    [
      [-0.133, 0.162, 0.119],
      [-0.136, 0.277, 0.116],
      [-0.127, 0.357, 0.117],
    ],
    radii.reflectedStreak,
  )
  lump(jar, 'Highlight', glass.streak, [-0.128, 0.122, 0.12], radii.highlight, 8)
  lump(jar, 'Cork', c.leather, [0, 0.488, 0], radii.cork, 16, 0.48)
  for (let i = 0; i < 6; i++) {
    const item = star(
      jar,
      'Unlit star',
      p.unlit[i % 3],
      [((i % 2) - 0.5) * 0.137, 0.092 + 0.046 * i, 0.036 + Math.sin(2 * i) * 0.037],
      radii.unlitStar,
    )
    item.receiveShadow = item.castShadow = false
    item.rotation.set(0.08 * i, 0.35 * Math.cos(i), i * 1.65)
  }
  return jar
}

function makeSnail(root: Group) {
  const snail = group(root, 'Sleeping snail')
  onCrown(snail, s.snailAt[0], s.snailAt[1], -0.14)
  snail.scale.setScalar(s.snail)
  lump(snail, 'Foot', p.snail, [0, 0.058, 0], radii.snailFoot, 18)
  lump(snail, 'Shell', p.shell, [0.06, 0.249, -0.02], radii.shell, 22)
  const spiral: Point[] = []
  for (let i = 0; i <= 38; i++) {
    const a = i * 0.325,
      r = 0.018 + 0.014 * a
    spiral.push([0.06 + Math.cos(a) * r, 0.249 + Math.sin(a) * r, 0.151 - r * r * 1.68])
  }
  cord(snail, 'Coiled shell', p.spiral, spiral, radii.coiledShell, 44)
  lump(snail, 'Snail head', p.snail, [-0.249, 0.131, 0.033], radii.snailHead, 16)
  for (const side of [-1, 1]) {
    const x = -0.249 + side * 0.062
    cord(
      snail,
      'Closed eye',
      c.eye,
      [
        [x - 0.027, 0.145, side < 0 ? 0.139 : 0.167],
        [x, 0.13, 0.159],
        [x + 0.027, 0.145, side > 0 ? 0.139 : 0.167],
      ],
      radii.closedEye,
      6,
    )
    const tip: Point = [x + side * 0.054, 0.33, 0.036]
    cord(snail, 'Feeler', p.snail, [[x, 0.212, 0.062], tip], radii.feeler, 5)
    lump(snail, 'Feeler tip', p.snail, tip, radii.feelerTip, 10)
  }
  return snail
}

export function createProps() {
  const root = group(null, 'Moon garden')
  const { house, ladder } = makeHouse(root)
  const jar = makeJar(root),
    snail = makeSnail(root)
  const mushrooms = group(root, 'Mushroom beds')
  s.mushrooms.forEach(([x, z, k], i) => {
    const shroom = group(mushrooms, 'Toadstool ' + (i + 1))
    onCrown(shroom, x, z, i * 0.7)
    shroom.rotateZ(0.22 * Math.cos(i * 2))
    shroom.scale.setScalar(k)
    lump(shroom, 'Stem', c.cream, [0, 0.105, 0], radii.stem, 12, 0.85)
    lump(shroom, 'Gills', p.bands, [0, 0.246, 0], radii.gills, 14)
    lump(shroom, 'Cap', p.caps[i % 3], [0, 0.29, 0], radii.cap, 18, 0.87)
    for (let j = 0; j < 6; j++) {
      const a = j * 1.257,
        r = j === 5 ? 0.027 : 0.134
      lump(
        shroom,
        'Spot',
        c.cream,
        [r * Math.sin(a), j === 5 ? 0.411 : 0.388, r * Math.cos(a)],
        radii.spot,
        8,
      ).rotation.set(0.58 * Math.cos(a), 0, -0.58 * Math.sin(a))
    }
  })
  const random = randomSource(1294)
  const pebbles = group(root, 'Pebbles')
  for (const [x, z] of [
    [-1.26, 1.11],
    [0.48, 0.67],
    [2, 0.95],
    [-2.79, -0.02],
    [1.97, -0.74],
    [-0.18, 1.66],
    [2.63, 0.65],
    [-2.43, 1.25],
  ]) {
    for (let i = 0; i < 3; i++) {
      const r = 0.038 + random() * 0.085
      const stone = lump(
        pebbles,
        'Pebble',
        p.rocks[Math.floor(random() * 4)],
        [0, 0, 0],
        [r, 0.64 * r, 0.81 * r],
        8,
        0.89,
        0.088,
      )
      stone.castShadow = false
      onCrown(stone, x + (i - 1) * 0.15, z + random() * 0.3, random() * 6)
    }
  }
  const colliders: Collider[] = []
  function block(node: Object3D, radius: number) {
    colliders.push({ center: node.getWorldPosition(new Vector3()).normalize(), radius })
  }
  block(house, 1.01)
  block(ladder, 0.246)
  block(jar, 0.18)
  block(snail, 0.302)
  for (const mushroom of mushrooms.children) block(mushroom, 0.155 * mushroom.scale.x)
  const places = createPlaces(root, colliders)
  return {
    root,
    parts: { house, ladder, jar, snail, mushrooms, pebbles, colliders, ...places },
    update(_time: number, _delta: number) {},
  }
}
