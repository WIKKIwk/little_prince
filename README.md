# The Evening Round

A sleepy lantern keeper walks a hand-pressed moon. Follow the line of flat pebbles in either direction to visit the five places around it. The scene has no objectives, interface or music.

## Controls

- **WASD or arrows** move relative to the view at the beginning of a continuous key press. Release to slow down and stop.
- **Touch** and drag in the direction you want to go. A longer drag increases speed up to 0.9 world units per second. Lift your finger to stop.
- **Mouse** drag to look around and scroll to zoom. The camera starts behind and above the keeper, facing up the trail. It eases around turns, including when a collision redirects a step. Holding a direction keeps a steady course while the camera turns.

## Views

[Landscape capture](screenshots/landscape.png) · [Portrait capture](screenshots/portrait.png) · [Keeper from the front](screenshots/walk/home.png)

[Mushroom grove](screenshots/walk/grove.png) · [Still pond](screenshots/walk/pond.png) · [Sky bench](screenshots/walk/bench.png) · [Clothesline](screenshots/walk/laundry.png)

### Keeper and walking inspection

[Turnaround](screenshots/walk/turnaround.png) · [Detail sheet](screenshots/walk/closeups.png) · [12-frame side strip](screenshots/walk/cycle.png)

The neutral-background renders isolate the keeper with the same lights and moon. Read the walk strip left to right across each row, starting at the top. Each frame advances 1/12 of a stride. [Frame data](screenshots/walk/frames.json) records cycle phase, left and right foot lift or lock, then staff contact.

| Detail | Front | Side | Back |
| --- | --- | --- | --- |
| Whole keeper | [Front](screenshots/walk/figure-front.png) | [Side](screenshots/walk/figure-side.png) | [Back](screenshots/walk/figure-back.png) |
| Face and hood | [Front](screenshots/walk/hood-front.png) | [Side](screenshots/walk/hood-side.png) | [Back](screenshots/walk/hood-back.png) |
| Pole grip | [Front](screenshots/walk/grip-front.png) | [Side](screenshots/walk/grip-side.png) | [Back](screenshots/walk/grip-back.png) |
| Free mitten | [Front](screenshots/walk/mitten-front.png) | [Side](screenshots/walk/mitten-side.png) | [Back](screenshots/walk/mitten-back.png) |
| Lantern | [Front](screenshots/walk/lantern-front.png) | [Side](screenshots/walk/lantern-side.png) | [Back](screenshots/walk/lantern-back.png) |
| Boots | [Front](screenshots/walk/boots-front.png) | [Side](screenshots/walk/boots-side.png) | [Back](screenshots/walk/boots-back.png) |

### Prior style comparisons before the keeper rebuild

Each pair uses the same 1440 × 900 viewport, camera, projection, planet rotation and keeper pose.

| View | Before | After |
| --- | --- | --- |
| Home and glass jar | [Before](screenshots/style/home-before.png) | [After](screenshots/style/home-after.png) |
| Keeper | [Before](screenshots/style/keeper-before.png) | [After](screenshots/style/keeper-after.png) |
| Pond | [Before](screenshots/style/pond-before.png) | [After](screenshots/style/pond-after.png) |
| Mushroom grove | [Before](screenshots/style/grove-before.png) | [After](screenshots/style/grove-after.png) |

## Run

Use Node.js 22.23.1 or a compatible recent version and a WebGL 2 browser.

```sh
npm ci
npm run dev
```

- `npm test` checks the rig, pole crossings, ground contacts, camera framing, collision response, path clearance, stars, materials and triangle budget.
- `node tests/motion.mjs` checks contact drift, terrain clearance, cadence and separation over 5,170 frames. Add `--save` to regenerate the CSV and JSON logs.
- `npm run build` checks TypeScript and builds into `dist/`.
- `npm run preview` serves the build locally.

All geometry and textures are generated locally. The PNGs are review captures only.

## Scene hierarchy

The tree shows the durable groups and important meshes. The renderer combines small rigid details within each group.

```text
The Evening Round
├── Clay set
│   ├── Evening keeper
│   │   ├── body
│   │   │   ├── head
│   │   │   │   ├── hood
│   │   │   │   └── eyelids
│   │   │   │       ├── lidL
│   │   │   │       └── lidR
│   │   │   ├── armL → elbowL → wristL → handL
│   │   │   │   └── pole → lantern → wick
│   │   │   │       ├── Star lantern
│   │   │   │       ├── Lantern light diffusion
│   │   │   │       └── Lantern wick (PointLight)
│   │   │   └── armR → elbowR → wristR → handR
│   │   ├── legL → kneeL → ankleL
│   │   └── legR → kneeR → ankleR
│   └── planetPivot
│       ├── Button moon
│       │   └── Pressed moon surface
│       └── Moon garden
│           ├── Teapot cottage
│           │   ├── Earthenware teapot
│           │   │   ├── Crooked lid
│           │   │   ├── Round window
│           │   │   └── Front door
│           │   └── Leaning ladder
│           ├── Jar of unlit stars
│           ├── Sleeping snail
│           ├── Mushroom beds (6)
│           ├── Pebbles
│           ├── Pebble trail
│           ├── Mushroom grove (8)
│           ├── Still pond
│           │   └── Little rowboat
│           ├── Sky watching bench
│           └── Clothesline
│               └── Patched blanket 1 … 3
├── Twilight theatre
│   ├── Deep sky
│   ├── Star mobile
│   │   ├── Hanging star 1 … 52
│   │   └── Suspension threads
│   ├── Faraway worlds (3)
│   └── Cotton clouds (4)
├── Studio lights
│   ├── Warm softbox
│   ├── Key aim
│   └── Cool sky fill
└── Tabletop camera
```

## Rig and placement

The keeper faces local +Z. Left and right are the keeper's own sides. Access joints through `keeper.parts` or by their Three.js names.

| Pivot | Origin |
| --- | --- |
| `body` | Pelvis, between the hips |
| `head`, `hood` | Neck at the scarf, with an independent hood rotation |
| `eyelids` | Center of the eye line, with child groups for each lid |
| `armL`, `armR` | Left and right shoulders |
| `elbowL`, `elbowR` | Sleeve bends |
| `wristL`, `wristR`, `handL`, `handR` | Wrist targets and mitten frames |
| `legL`, `legR` | Left and right hips |
| `kneeL`, `kneeR` | Trouser bends |
| `ankleL`, `ankleR` | Boot pose and stance rotation |
| `pole` | Grip inside the left mitten |
| `lantern` | Suspension point on the crook |
| `wick` | Center of the lantern star and parent of the point light |

`placeOnPlanet(object, lat, lon, heading)` in `src/scene/planet.ts` takes radians. Latitude starts at the equator and increases toward +Y. Longitude starts at +Z and increases toward +X. The helper samples the deformed surface, aligns local +Y to the local normal and applies heading around that axis. Use an object with its origin at the ground contact point and a parent in moon coordinates. The nominal moon radius is 9 and the keeper is about 1.6 units tall.

## Surface and walking

`getSurfaceHeight(direction)` in `src/scene/planet.ts` returns the distance from the center to the rendered triangle in that planet-local direction. It accepts any finite nonzero Three.js Vector3. To query a world-space direction, first apply the inverse of `planetPivot.quaternion`. A spatial index limits each query to nearby triangles.

`src/scene/walking.ts` rolls the planet under the keeper with normalized incremental quaternions. The keeper stays on the world +Y axis. Each boot samples its sole against the terrain independently. The hollow left grip and staff share a rigid transform. The arm solves to that grip while the ferrule lifts and plants.

`src/scene/gait.ts` advances `state.gait.phase` by the resolved travel distance divided by the 0.68-unit stride. One cycle contains two steps and one pole plant. At touchdown the solver stores the boot position and orientation in moon space. It transforms that anchor back into keeper coordinates at every step until toe-off. The opposite leg retains support through turns. When motion ends, the swinging leg finishes its recovery without advancing the distance counter.

`src/scene/sculpt.ts` builds the one-piece hood and deforms the sleeves and trousers around the two-link joint solutions. The free arm counter-swings, the head trails the torso and the lantern uses a damped pendulum. Time drives breathing, blinking and nodding while idle. Motion updates at display cadence.

`createWalking()` exposes `state.speed` in world units per second after collision resolution, `state.heading` as the keeper's smoothed yaw in radians from +Z toward +X, and `state.bearing` as the direction of the last nonzero step after collisions. Circle centers live in the moon's local frame. Collisions remove the inward part of a step and allow sideways travel.

## Extending the set

- `src/main.ts` assembles the scene. The frame loop updates the gait, idle pose, camera and visibility. The backdrop follows the camera azimuth independently of the rolling moon. The studio lights stay in world space and the lantern light follows the wick.
- `src/config.ts` holds palettes, dimensions, lighting, movement settings and framing. The camera and backdrop share `frameFor(aspect)`.
- `src/scene/places.ts` uses the same closed curve for path stones and discovery locations. Its station frame orients a prop to the terrain and the trail. `supportHeight()` fits wide supports such as ladder rails and bench legs individually.
- `createClayMaterial(color, options)` shares a generated normal map and caches matte finishes. Clone a material before changing just one object's finish.
- `space.parts.stars[i].lit` clamps brightness to 0–1 and updates one star's emissive intensity. Call `invalidate()` after changing it.
- Contact shade is baked separately for the keeper and the terrain before batching. The key light casts live shadows as the planet rolls. Keep movable pieces in separate groups.

## Light, sky and reflections

The clay keeps its matte, nonmetallic finish and fingerprint relief throughout the set, including the face and clothing. The warm key, cool hemisphere, lantern and ACES filmic tone mapping share settings in `src/config.ts`. The moon carries a soft contact mask generated once from nearby prop vertices. Two additional soft shadows follow the boot soles through turns.

- `src/scene/night.ts` generates a seeded star map and a tileable noise field for the nebula. The sky and pond share both textures.
- `src/scene/optics.ts` refracts the opaque scene through the jar using a 256 × 256 framebuffer copy, tinted transmission and angle-dependent reflections. The jar uses blended glass if the viewport is too small for the copy.
- Water reflects the sky and key light across fine static ripples. The boat reflection uses the hull bounds and the viewing direction. Both materials avoid a second scene render.
- During sustained movement the renderer checks frame time every 24 frames. If the average exceeds 20 ms, it lowers the drawing buffer pixel ratio in 0.25 steps down to 1. At rest it restores the device ratio capped at 2. The renderer skips assemblies hidden behind the moon.

## Verification

The scene contains 116,128 triangles including the glow quad. Counting every shadow caster again gives 149,846. Keyboard, arrows and emulated touch were checked in headless Chromium.

The [measurement summary](screenshots/walk/measurements.json) covers 5,170 simulation frames at 60 Hz, including a full unobstructed circuit, reversals, slow movement, turns and stops. The circuit uses an empty collider list to cross both poles. The regular scene tests exercise collisions. All 85 complete cycles on the circuit had one touchdown per foot and one staff plant.

The [stance log](screenshots/walk/contacts.csv) follows the same lowest sole vertex from each touchdown to lift, in planet coordinates. Maximum drift was 2.36 × 10⁻¹⁴ units. The smallest sampled ferrule clearance was 0.000261 units. Separation tests use mesh projections and a triangle-to-cylinder test for the hollow grip. They exclude intentional attachments such as the lantern hanger and scarf neckline.

The [headless performance sample](screenshots/walk/headless.json) measured 300 rendered walking frames on an Apple M1 using Chromium and Metal, with a 390 × 844 touch viewport and 780 × 1688 drawing buffer. The average was 60.0 fps and the 95th-percentile frame interval was 16.7 ms. Physical phone throughput remains unverified.
