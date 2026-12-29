import { color as c, keeperRadii as radii, size, lighting } from '../config'
import { cord, createClayMaterial, group, halo, lump, profile, star, type Point } from './materials'
import { Vector3, type Group } from 'three'

function makeHead(body: Group) {
  const head = group(body, 'head', [0, 0.52, 0.02])
  head.rotation.set(0.01, 0.13, -0.075)
  const hood = group(head, 'hood')
  head.scale.setScalar(size.head / 0.66)
  const center = 0.35
  lump(hood, 'Hood crown', c.hood, [0, center, -0.048], radii.hoodCrown, 32)
  lump(hood, 'Rolled hood edge', c.seam, [0, 0.344, 0.122], radii.rolledHoodEdge, 32)
  lump(hood, 'Velvet lining', c.lining, [0, 0.34, 0.16], radii.velvetLining, 28)
  const rim: Point[] = []
  for (let i = 0; i < 28; i++) {
    const a = (i * Math.PI) / 14
    rim.push([0.31 * Math.sin(a), 0.333 + 0.266 * Math.cos(a), 0.273])
  }
  cord(hood, 'Hood binding', c.coat, rim, radii.hoodBinding, 48, true, 9)
  // Folded points sewn into the hood, one tipped over.
  for (const side of [-1, 1]) {
    const ear = group(hood, 'Hood fold', [side * 0.25, 0.6, -0.08])
    ear.rotation.z = -side * (side < 0 ? 1.03 : 0.47)
    lump(ear, 'Fold', c.hood, [0, 0.039, 0], radii.fold, 16)
    lump(ear, 'Inset', c.seam, [0, 0.087, 0.06], radii.inset)
  }
  cord(
    hood,
    'Back seam',
    c.seam,
    [
      [0, 0.69, -0.148],
      [0, 0.55, -0.353],
      [0, 0.34, -0.41],
      [0, 0.22, -0.388],
      [0, 0.12, -0.325],
    ],
    radii.backSeam,
    18,
  )
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16
    const stitch = lump(
      hood,
      'Hood running stitch',
      c.patch,
      [0.358 * Math.sin(a), 0.344 + 0.31 * Math.cos(a), 0.21],
      radii.hoodRunningStitch,
      7,
    )
    stitch.rotation.z = -a
  }
  lump(
    head,
    'Face',
    createClayMaterial(c.skin, { relief: 0.155 }),
    [0, 0.319, 0.215],
    radii.face,
    32,
    0.92,
    0.006,
  )
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.097
    lump(
      head,
      'Chestnut fringe',
      i % 2 ? c.hair : c.curl,
      [x, 0.517 - x * x * 1.42, 0.345 - x * x * 1.09],
      [0.073, 0.079 + (i === 1 ? 0.028 : 0), 0.039],
      16,
    ).rotation.z = 0.64 - i * 0.105
  }
  const eyelids = group(head, 'eyelids', [0, 0.324, 0.403])
  for (const s of [-1, 1]) {
    const eye = group(eyelids, s > 0 ? 'lidL' : 'lidR', [s * 0.129, 0, -0.001])
    eye.rotation.y = s * 0.26
    lump(eye, 'Drowsy eye', c.eye, [0, -0.007, 0], radii.drowsyEye)
    lump(eye, 'Catchlight', c.cream, [-0.006, -0.005, 0.01], radii.catchlight, 8)
    cord(
      eye,
      'Half-closed lid',
      c.eye,
      [
        [-0.048, 0.012, -0.005],
        [-0.026, -0.002, 0.008],
        [0, -0.006, 0.012],
        [0.026, -0.002, 0.008],
        [0.048, 0.012, -0.005],
      ],
      radii.halfClosedLid,
      7,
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
      6,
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
    6,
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
  patch([-0.104, 0.105, -0.218], -2.83, c.wool, 1.19)
  lump(body, 'Scarf tail', c.wool, [-0.219, 0.25, -0.24], radii.scarfTail, 16, 0.57).rotation.z = -0.38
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
  const leg = group(root, side > 0 ? 'legL' : 'legR', [side * 0.132, size.hip, 0])
  leg.rotation.y = side * 0.16
  lump(leg, 'Trouser leg', c.deep, [0, -0.12, 0], radii.trouserLeg)
  lump(leg, 'Boot shaft', c.boot, [0, -0.224, 0], radii.bootShaft, 16, 0.66)
  lump(leg, 'Boot cuff', c.leather, [0, -0.15, 0], radii.bootCuff, 16, 0.64)
  lump(leg, 'Boot toe', c.boot, [0, -0.296, 0.046], radii.bootToe, 18, 0.73)
  const sole = lump(leg, 'Boot sole', c.sole, [0, -0.373, 0.048], radii.bootSole, 18, 0.55)
  for (let i = 0; i < 2; i++)
    cord(
      leg,
      'Lace',
      c.button,
      [
        [-0.06, -0.2 - i * 0.036, 0.096 + i * 0.075],
        [0, -0.198 - i * 0.035, 0.12 + i * 0.081],
        [0.06, -0.2 - i * 0.036, 0.096 + i * 0.075],
      ],
      radii.lace,
      6,
    )
  // Keep the lower sole samples in hip space before rigid details are batched.
  const vertices = sole.geometry.getAttribute('position')
  const footprint: Vector3[] = []
  for (let i = 0; i < vertices.count; i++) {
    if (vertices.getY(i) > 0) continue
    const point = new Vector3()
      .fromBufferAttribute(vertices, i)
      .add(sole.position)
      .applyQuaternion(leg.quaternion)
    if (!footprint.some((v) => v.distanceToSquared(point) < 0.00004)) footprint.push(point)
  }
  return { leg, footprint }
}

function makeArm(body: Group, side: number) {
  const arm = group(body, side > 0 ? 'armL' : 'armR', [side * 0.197, size.shoulder - size.hip, 0])
  arm.rotation.z = side * (side > 0 ? 1.32 : 0.4)
  arm.rotation.x = side > 0 ? -0.23 : -0.34
  lump(arm, 'Padded sleeve', c.coat, [0, -0.132, 0], radii.paddedSleeve, 18, 0.86)
  lump(arm, 'Rolled cuff', c.seam, [0, -0.273, 0], radii.rolledCuff, 16, 0.74)
  lump(arm, 'Mitten', c.mitten, [0, -0.372, 0], radii.mitten, 16)
  lump(arm, 'Thumb', c.mitten, [-side * 0.058, -0.35, 0.065], radii.thumb)
  return arm
}

function makeLantern(arm: Group) {
  const pole = group(arm, 'pole', [0, -0.376, 0.044])
  pole.quaternion.copy(arm.quaternion).invert()
  pole.rotateZ(-0.12)
  cord(
    pole,
    'Hazel staff',
    c.wood,
    [
      [0, -0.76, 0],
      [-0.012, -0.23, 0],
      [0, 0, 0],
      [0.018, 0.37, 0],
      [0, 0.94, 0],
      [0.04, 1.101, 0],
      [0.16, 1.167, 0],
      [0.268, 1.128, 0],
      [0.294, 1.057, 0],
    ],
    size.pole,
    68,
    false,
    9,
  )
  for (const y of [-0.756, 0.91, 0.957]) lump(pole, 'Ferrule', c.brass, [0, y, 0], radii.ferrule, 12, 0.7)
  const lantern = group(pole, 'lantern', [0.294, 1.057, 0])
  lantern.rotation.z = 0.12
  cord(
    lantern,
    'Hanger',
    c.brass,
    [
      [0, 0, 0],
      [0, -0.178, 0],
    ],
    radii.hanger,
    3,
  )
  lump(lantern, 'Brass cap', c.brass, [0, -0.164, 0], radii.brassCap, 12, 0.7)
  const wick = group(lantern, 'wick', [0, -0.34, 0])
  star(
    wick,
    'Star lantern',
    createClayMaterial(c.gold, { emission: c.amber, glow: lighting.starEdge }),
    [0, 0, 0],
    size.lantern,
    false,
  )
  star(
    wick,
    'Luminous center',
    createClayMaterial(c.hot, { emission: c.light, glow: lighting.starEmission }),
    [0, 0, 0.002],
    size.lantern * 0.78,
    false,
  ).scale.z = 1.62
  halo(wick, [0, 0, 0.11], size.halo)
  return { pole, lantern, wick }
}

export function createCharacter() {
  const root = group(null, 'Evening keeper')
  // The local sculpt is 1.6 units to the crown, excluding the folded hood tips.
  root.scale.setScalar(size.child / 1.6)
  const body = group(root, 'body', [0, size.hip, 0])
  makeCoat(body)
  const { head, hood, eyelids } = makeHead(body)
  const feet = [makeLeg(root, 1), makeLeg(root, -1)]
  const [legL, legR] = feet.map((foot) => foot.leg)
  const armL = makeArm(body, 1),
    armR = makeArm(body, -1)
  const { pole, lantern, wick } = makeLantern(armL)
  return {
    root,
    parts: { feet, body, head, eyelids, armL, armR, legL, legR, hood, pole, lantern, wick },
    update(_time: number, _delta: number) {},
  }
}
