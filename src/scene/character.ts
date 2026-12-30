import { color as c, keeperRadii as radii, size, lighting } from '../config'
import { clay, cord, createClayMaterial, group, halo, lump, profile, star, type Point } from './materials'
import { Color, Vector3, type Group } from 'three'
import { makeLimb, rings, sculptHood, surfaceDepth } from './sculpt'

function makeHead(body: Group) {
  const head = group(body, 'head', [0, 0.52, 0.02])
  head.rotation.set(0.01, 0.13, -0.075)
  const hood = sculptHood(head)
  head.scale.setScalar(size.head / 0.66)
  lump(
    head,
    'Face',
    createClayMaterial(c.skin, { relief: 0.155 }),
    [0, 0.319, 0.215],
    radii.face,
    44,
    0.92,
    0.003,
  ).castShadow = false
  // Each lock begins under the rim, broadens into a curl and tucks back
  // against the forehead. Keep the whole clump in head space.
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.105
    const lock = group(head, 'Chestnut curl ' + (i + 1), [x, 0.528 - 1.02 * x * x, 0.353 - 1.19 * x * x])
    lock.rotation.y = x * 2.05
    lock.rotation.z = x * 1.13 + (i % 2 ? 0.25 : -0.13)
    const spiral = rings(14, 14, (row, a) => {
      const f = row / 13
      const width = 0.071 * Math.sin(Math.PI * f) ** 0.56
      const r = width * (1 + 0.11 * Math.sin(3 * a + f * 3))
      const bend = f * f * (i === 1 ? 0.064 : 0.049)
      return [
        r * Math.cos(a) + bend - 0.013,
        0.083 -
          f * (i === 1 ? 0.18 : 0.158) +
          0.025 * f ** 9 +
          0.46 * bend * Math.cos(a) * Math.sin(f * Math.PI),
        -0.089 + 0.144 * Math.sin(f * 1.76) + r * 0.86 * Math.sin(a),
      ]
    })
    clay(lock, 'Rolled curl', spiral, i % 2 ? c.hair : c.curl, [0, 0, 0])
    const depth = surfaceDepth(spiral)
    const whorl: Point[] = []
    for (let k = 0; k <= 10; k++) {
      const t = k / 10,
        r = 0.042 - 0.036 * t,
        a = 1.89 - 5.85 * t
      const sx = 0.012 + Math.cos(a) * r,
        sy = -0.01 + Math.sin(a) * r
      whorl.push([sx, sy, depth(sx, sy) - 0.003 - (k === 0 || k === 10 ? 0.012 : 0)])
    }
    cord(lock, 'Tucked spiral', i % 2 ? c.hair : c.curl, whorl, 0.012, 13)
  }
  const eyelids = group(head, 'eyelids', [0, 0.324, 0.403])
  for (const s of [-1, 1]) {
    const eye = group(eyelids, s > 0 ? 'lidL' : 'lidR', [s * 0.129, 0, -0.001])
    eye.rotation.y = s * 0.26
    const pupil = group(eye, 'Pupil', [0, -0.003, 0.01])
    lump(pupil, 'Drowsy eye', c.eye, [0, -0.007, 0], radii.drowsyEye, 16)
    lump(pupil, 'Catchlight', c.cream, [-0.005, -0.007, 0.009], radii.catchlight, 8)
    cord(
      eye,
      'Half-closed lid',
      c.eye,
      [
        [-0.048, 0.012, 0.002],
        [-0.026, -0.002, 0.008],
        [0, -0.004, 0.012],
        [0.026, -0.002, 0.008],
        [0.048, 0.012, 0.002],
      ],
      radii.halfClosedLid,
      12,
    )
    const cheek = group(head, 'Blush', [s * 0.2, 0.262, 0.374])
    cheek.rotation.set(0.2, s * 0.47, 0)
    lump(cheek, 'Rosy cheek', c.cheek, [0, 0, 0], radii.rosyCheek, 16)
    for (let i = 0; i < 3; i++)
      lump(cheek, 'Freckle', c.freckles, [(i - 1) * 0.023, 0.008 - (i % 2) * 0.015, 0.008], radii.freckle, 7)
    cord(
      head,
      'Soft brow',
      c.hair,
      [
        [s * 0.086, 0.402, 0.404],
        [s * 0.124, 0.411, 0.395],
        [s * 0.163, 0.399, 0.387],
      ],
      radii.softBrow,
      10,
    )
  }
  lump(head, 'Button nose', c.nose, [0, 0.278, 0.418], radii.buttonNose, 16)
  cord(
    head,
    'Sleepy smile',
    c.eye,
    [
      [-0.047, 0.232, 0.409],
      [-0.023, 0.212, 0.404],
      [0.003, 0.208, 0.405],
      [0.027, 0.213, 0.405],
      [0.048, 0.233, 0.409],
    ],
    radii.sleepySmile,
    12,
  )
  return { head, hood, eyelids }
}

function makeCoat(body: Group) {
  const coat = profile(
    body,
    'Bell coat',
    c.coat,
    [0, 0, 0],
    [
      [0, -0.087],
      [0.237, -0.087],
      [0.29, -0.074],
      [0.309, -0.035],
      [0.296, 0.047],
      [0.23, 0.359],
      [0.21, 0.419],
      [0.12, 0.493],
      [0, 0.5],
    ],
    32,
  )
  coat.scale.z = 0.825
  profile(
    body,
    'Hem piping',
    c.seam,
    [0, 0, 0],
    [
      [0.297, -0.059],
      [0.309, -0.05],
      [0.311, -0.037],
      [0.304, -0.03],
    ],
    32,
  ).scale.z = 0.83
  cord(
    body,
    'Placket',
    c.seam,
    [
      [-0.045, -0.047, 0.249],
      [-0.04, 0.17, 0.224],
      [-0.035, 0.39, 0.186],
    ],
    radii.placket,
  )
  for (let i = 0; i < 3; i++) {
    const button = group(body, 'Boxwood button', [0.014, 0.045 + i * 0.128, 0.246 - i * 0.025])
    button.rotation.x = -0.13
    button.rotation.z = i * 0.83 - 0.25
    lump(button, 'Rim', c.wood, [0, 0, 0], radii.rim, 16)
    lump(button, 'Wood', c.button, [0, 0, 0.01], radii.wood, 16)
    for (const s of [-1, 1]) lump(button, 'Hole', c.wood, [s * 0.016, 0, 0.03], radii.hole, 7)
    cord(
      button,
      'Thread',
      c.cream,
      [
        [-0.016, 0, 0.032],
        [0.016, 0, 0.032],
      ],
      radii.thread,
      2,
    )
  }
  function patch(at: Point, angle: number, paint: number, scale: number) {
    const p = group(body, 'Darned patch', at)
    p.rotation.order = 'YXZ'
    p.rotation.set(-0.16, angle, angle * 0.27)
    p.scale.setScalar(scale)
    lump(p, 'Fabric', paint, [0, 0, 0], radii.fabric, 16, 0.42)
    for (const side of [-1, 1])
      for (let i = -1; i <= 1; i++) lump(p, 'Stitch', c.cream, [i * 0.04, side * 0.055, 0.012], radii.stitch, 6)
  }
  patch([-0.165, 0.072, 0.196], -0.57, c.mitten, 1)
  patch([0.145, 0.192, 0.181], 0.54, c.patch, 0.77)
  patch([0.104, 0.105, -0.218], 2.83, c.wool, 1.19)
  lump(body, 'Scarf tail', c.wool, [-0.157, 0.25, -0.257], radii.scarfTail, 16, 0.57).rotation.z = -0.205
  for (const s of [-1, 1])
    lump(
      body,
      'Knitted wrap',
      s > 0 ? c.wool : c.stripe,
      [0, 0.481 + s * 0.027, 0.012],
      radii.knittedWrap,
      24,
    ).rotation.z = s * 0.046
  lump(body, 'Scarf knot', c.wool, [-0.209, 0.443, 0.18], radii.scarfKnot)
}

function makeLeg(root: Group, side: number) {
  const limb = makeLimb(root, 'leg', side, [side * 0.137, size.hip, 0])
  const boot = limb.end
  const leather = profile(
    boot,
    'Boot shaft',
    c.boot,
    [0, 0, 0],
    [
      [0.096, -0.075],
      [0.105, -0.037],
      [0.101, 0.031],
      [0.106, 0.07],
      [0.098, 0.083],
      [0.078, 0.083],
    ],
    22,
  )
  leather.scale.z = 1.04
  lump(boot, 'Turned leather cuff', c.leather, [0, 0.068, 0], radii.bootCuff, 18, 0.65)
  lump(boot, 'Boot toe', c.boot, [0, -0.048, 0.045], radii.bootToe, 22, 0.72)
  const sole = lump(boot, 'Boot sole', c.sole, [0, -0.109, 0.045], radii.bootSole, 22, 0.5, 0.008)
  sole.castShadow = false
  const bottom = sole.geometry.attributes.position
  const footprint: Vector3[] = []
  for (let i = 0; i < bottom.count; i++) {
    if (bottom.getY(i) < -0.014) footprint.push(new Vector3().fromBufferAttribute(bottom, i).add(sole.position))
  }
  for (const side of [-1, 1]) {
    cord(
      boot,
      'Crossed lace',
      c.button,
      [
        [side * 0.061, 0.045, 0.099],
        [side * 0.012, 0.024, 0.134],
        [-side * 0.046, 0.009, 0.16],
      ],
      radii.lace,
      6,
    )
  }
  return { ...limb, leg: limb.base, boot, sole, footprint }
}

function makeArm(body: Group, side: number) {
  const limb = makeLimb(body, 'arm', side, [side * 0.19, size.shoulder - size.hip, 0.025])
  lump(limb.cuff!, 'Folded cuff', c.seam, [0, 0, 0], radii.rolledCuff, 18, 0.62)
  const hand = group(limb.end, side > 0 ? 'handL' : 'handR')
  if (side > 0) {
    // A closed fleshy annulus around a vertical bore. Keep the inner wall
    // cylindrical so even at full wrist rotation the staff has clear space.
    const cross = [
      [0.026, -0.055],
      [0.032, -0.072],
      [0.049, -0.081],
      [0.071, -0.073],
      [0.081, -0.064],
      [0.087, -0.052],
      [0.092, -0.036],
      [0.095, -0.018],
      [0.096, 0.003],
      [0.094, 0.024],
      [0.09, 0.041],
      [0.082, 0.056],
      [0.074, 0.066],
      [0.064, 0.073],
      [0.044, 0.076],
      [0.031, 0.067],
      [0.026, 0.054],
      [0.026, -0.055],
    ]
    const grip = rings(32, cross.length, (j, a) => {
      const [r, h] = cross[j]
      a -= 0.06 * Math.sin(2 * a)
      const soft = (r - 0.026) * (0.97 + 0.04 * Math.sin(a) + 0.96 * Math.max(0, -Math.cos(a)) ** 3)
      return [(0.026 + soft) * Math.cos(a), h * 0.99 + 0.009 * Math.sin(a), -(0.026 + soft) * Math.sin(a)]
    })
    clay(hand, 'Curled mitten', grip, c.mitten, [0, 0, 0])
    lump(hand, 'Wrapped thumb', c.mitten, [-0.023, 0.04, 0.076], radii.wrappedThumb, 18, 0.9).rotation.z = -0.37
  } else {
    const palm = rings(22, 15, (j, a) => {
      const t = (1 - Math.cos((Math.PI * j) / 14)) * 0.5,
        r = 0.086 * Math.sin(Math.PI * t) ** 0.47
      return [Math.cos(a) * r + 0.037 * t * t, 0.083 - 0.206 * t, Math.sin(a) * r * 1.1 + 0.036 * t * t]
    })
    clay(hand, 'Relaxed mitten', palm, c.mitten, [0, 0, 0])
    lump(hand, 'Thumb', c.mitten, [0.04, 0.003, 0.074], radii.thumb, 18, 0.88).rotation.x = -0.56
  }
  return { ...limb, hand }
}

function makeLantern(hand: Group) {
  const pole = group(hand, 'pole')
  // Split the straight section from the hook. The shaft stays exactly
  // concentric with the mitten bore across its full height.
  cord(
    pole,
    'Hazel staff',
    c.wood,
    [
      [0, -size.staffBelowGrip - 0.004, 0],
      [0, 0.86, 0],
    ],
    size.pole,
    3,
    false,
    16,
  )
  cord(
    pole,
    'Crook',
    c.wood,
    [
      [0, 0.85, 0],
      [0, 0.976, 0],
      [0.042, 1.077, 0.007],
      [0.136, 1.116, 0.028],
      [0.233, 1.083, 0.061],
      [0.27, 0.988, 0.083],
    ],
    size.pole,
    30,
    false,
    12,
  )
  const tip = lump(pole, 'Ferrule', c.brass, [0, -size.staffBelowGrip, 0], radii.staffTip, 16, 0.82, 0)
  for (const y of [0.84, 0.882]) lump(pole, 'Ferrule', c.brass, [0, y, 0], radii.ferrule, 12, 0.7)
  const lantern = group(pole, 'lantern', [0.27, 0.988, 0.083])
  cord(
    lantern,
    'Hanger',
    c.brass,
    [
      [0, 0, 0],
      [0, -0.163, 0],
    ],
    radii.hanger,
    2,
  )
  lump(lantern, 'Brass cap', c.brass, [0, -0.147, 0], radii.brassCap, 14, 0.7)
  const wick = group(lantern, 'wick', [0, -0.328, 0])
  const gold = createClayMaterial(c.gold, { emission: c.gold, glow: lighting.starEdge }).clone()
  // Retain the star's amber edge even beside the point source. Build its
  // luminous gradient into the single sculpt, with no overlapping cores.
  gold.toneMapped = false
  gold.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      outgoingLight = mix(diffuseColor.rgb, min(outgoingLight,vec3(1.,.72,.095)),.18);
      #include <opaque_fragment>
    `,
    )
  }
  wick.rotation.y = 0.43
  const lamp = star(wick, 'Star lantern', gold, [0, 0, 0], size.lantern, false)
  const rgb = lamp.geometry.attributes.color,
    p = lamp.geometry.attributes.position
  const center = new Color(c.lanternCore),
    edge = new Color(c.amber)
  gold.color.set(c.white)
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.abs(p.getZ(i)) / (size.lantern * 0.29))
    const col = edge.clone().lerp(center, t)
    rgb.setXYZ(i, col.r, col.g, col.b)
  }
  lamp.castShadow = false
  halo(wick, [0, 0, 0], size.halo)
  return { pole, lantern, wick, tip, lamp }
}

export function createCharacter() {
  const root = group(null, 'Evening keeper')
  const body = group(root, 'body', [0, size.hip, 0])
  makeCoat(body)
  const { head, hood, eyelids } = makeHead(body)
  const pupils = eyelids.children.map((lid) => lid.getObjectByName('Pupil')!)
  const feet = [makeLeg(root, 1), makeLeg(root, -1)]
  const [legL, legR] = feet.map((foot) => foot.leg)
  const left = makeArm(body, 1),
    right = makeArm(body, -1)
  const props = makeLantern(left.hand)
  return {
    root,
    parts: {
      feet,
      body,
      head,
      eyelids,
      pupils,
      armL: left.base,
      armR: right.base,
      left,
      right,
      legL,
      legR,
      hood,
      elbowL: left.hinge,
      elbowR: right.hinge,
      wristL: left.end,
      wristR: right.end,
      handL: left.hand,
      handR: right.hand,
      kneeL: feet[0].hinge,
      kneeR: feet[1].hinge,
      ankleL: feet[0].boot,
      ankleR: feet[1].boot,
      ...props,
    },
    update(_time: number, _delta: number) {},
  }
}
