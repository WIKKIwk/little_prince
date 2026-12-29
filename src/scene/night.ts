import {
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RedFormat,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three'
import { sky } from '../config'
import { randomSource } from './materials'

function tile(map: DataTexture) {
  map.wrapS = map.wrapT = RepeatWrapping
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// Bake periodic, multi-scale density once. The coarsest grid sets the large
// clouds, while the last octaves break the outlines into fine dust lanes.
function dustMap() {
  const random = randomSource(7153)
  const n = 512
  const density = new Float32Array(n * n)
  const fade = (t: number) => t * t * (3 - 2 * t)
  for (let grid = 4, weight = 0.47; grid <= n; grid *= 2, weight *= 0.64) {
    const noise = Float32Array.from({ length: grid * grid }, () => random() - 0.5)
    for (let y = 0; y < n; y++) {
      const v = (y * grid) / n,
        row = Math.floor(v),
        fy = fade(v - row)
      const a = row * grid,
        b = ((row + 1) % grid) * grid
      for (let x = 0; x < n; x++) {
        const u = (x * grid) / n,
          i = Math.floor(u),
          j = (i + 1) % grid,
          fx = fade(u - i)
        density[y * n + x] +=
          weight *
          ((1 - fy) * (noise[a + i] * (1 - fx) + noise[a + j] * fx) +
            fy * (noise[b + i] * (1 - fx) + noise[b + j] * fx))
      }
    }
  }
  const bytes = Uint8Array.from(density, (x) => Math.max(0, Math.min(255, 128 + 360 * x)))
  return tile(new DataTexture(bytes, n, n, RedFormat))
}

// Store a distribution of small stellar images in sRGB for precision at the
// faint end. The GPU then filters their radiance in linear space at any DPR.
function starMap() {
  const width = 2048,
    height = 1024
  const data = new Uint8Array(width * height * 4)
  const random = randomSource(9139)
  for (let i = 0; i < sky.pinpoints; i++) {
    const x = random() * width,
      y = random() * height
    const m = random() ** 7,
      warmth = random()
    const peak = 38 + m * 208,
      spread = 0.32 + m * 0.52
    const range = m > 0.62 ? 6 : 2
    for (let py = Math.floor(y) - range; py <= Math.floor(y) + range; py++) {
      for (let px = Math.floor(x) - range; px <= Math.floor(x) + range; px++) {
        const d = (px - x) ** 2 + (py - y) ** 2
        const light = peak * Math.exp(-d / (2 * spread * spread)) + m * m * 55 * Math.exp(-d * 0.08)
        const k = 4 * (((py + height) % height) * width + ((px + width) % width))
        data[k] = Math.min(255, data[k] + light * (0.72 + 0.35 * warmth))
        data[k + 1] = Math.min(255, data[k + 1] + light * 0.9)
        data[k + 2] = Math.min(255, data[k + 2] + light * (1.15 - 0.4 * warmth))
      }
    }
  }
  const map = tile(new DataTexture(data, width, height))
  map.colorSpace = SRGBColorSpace
  return map
}

export const nightUniforms = {
  high: { value: new Color(sky.deep) },
  mid: { value: new Color(sky.indigo) },
  dusk: { value: new Color(sky.plum) },
  low: { value: new Color(sky.horizon) },
  dust: { value: new Color(sky.dust) },
  gas: { value: new Color(sky.gas) },
  stars: { value: starMap() },
  clouds: { value: dustMap() },
}

// Shared with the pond. All azimuth frequencies are integral so rotating the
// camera through the longitude seam never breaks the band.
export const nightShader = `
  uniform vec3 high,mid,dusk,low,dust,gas;
  uniform sampler2D stars,clouds;
  vec3 night(vec3 d) {
    float a=atan(d.x,-d.z);
    vec2 uv=vec2(a*.15915494,d.y);
    float f=texture2D(clouds,uv*vec2(3.,.64)).r;
    float g=texture2D(clouds,uv*vec2(8.,1.45)+f*.09).r;
    float fine=texture2D(clouds,uv*vec2(19.,3.4)+g*.065).r;
    float h=d.y+.035*(f-.5);
    vec3 sky=mix(high,mid,1.-smoothstep(-.22,.11,h));
    sky=mix(sky,dusk,1.-smoothstep(-.43,-.095,h));
    sky=mix(sky,low,.63*(1.-smoothstep(-.54,-.29,h)));
    float offset=h+.11+.18*sin(3.*a+.5)+.12*(f-.5)+.045*(g-.5);
    float band=exp(-65.*offset*offset);
    float haze=band*(.07+.93*g*g)*(.35+fine);
    vec3 tint=mix(dust,gas,smoothstep(.32,.84,f));
    sky+=tint*(.20*haze+.016*f*g);
    vec3 points=texture2D(stars,uv*vec2(4.,1.28)).rgb;
    return sky + points*(.41+.85*haze)*smoothstep(-.47,-.07,h);
  }
`
