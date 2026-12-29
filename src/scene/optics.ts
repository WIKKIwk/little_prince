import {
  Color,
  FramebufferTexture,
  LinearFilter,
  MeshBasicMaterial,
  ShaderMaterial,
  Vector2,
  Vector3,
  type Mesh,
  type Object3D,
} from 'three'
import { lighting, setColor, trail } from '../config'
import { nightShader, nightUniforms } from './night'

const light = {
  keyDir: { value: new Vector3(...lighting.keyPosition).normalize() },
  keyColor: { value: new Color(lighting.key).multiplyScalar(lighting.power) },
  fill: { value: new Color(lighting.fill).multiplyScalar(lighting.ambient) },
}

const vertexShader = `
  varying vec3 p, n, local;
  varying mat3 basis;
  void main() {
    local=position;
    p=(modelMatrix*vec4(position,1.)).xyz;
    basis=mat3(modelMatrix);
    n=basis*normal;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }
`
const optics = `
  varying vec3 p, n, local;
  varying mat3 basis;
  uniform vec3 keyDir,keyColor,fill;
  float fresnel(float cosine, float f0) {
    return f0+(1.-f0)*pow(clamp(1.-cosine,0.,1.),5.);
  }
  // A soft, elongated reflection of the key, with a cool sky opposite it.
  vec3 studio(vec3 r) {
    vec3 diff=r-keyDir;
    float d=dot(diff.xz,diff.xz)+.23*diff.y*diff.y;
    return keyColor*(8.*exp(-d*48.)+.32*exp(-d*5.))
         +fill*(.18+.85*smoothstep(.6,1.,dot(r,normalize(vec3(.8,.5,-.4)))));
  }
`

export function glint(color: number, opacity: number) {
  return new MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false })
}

export function createGlass() {
  // Copy only the opaque pixels around the jar. No scene-wide transmission
  // prepass, CPU readback or extra draw of the stars inside the jar.
  const size = 256
  const behind = new FramebufferTexture(size, size)
  behind.minFilter = behind.magFilter = LinearFilter
  const origin = new Vector2(),
    buffer = new Vector2(),
    center = new Vector3()
  const zero = new Vector2()
  const refraction = { value: 0 }
  const wall = new ShaderMaterial({
    name: 'Soda lime glass',
    transparent: true,
    depthWrite: false,
    uniforms: {
      ...light,
      tint: { value: new Color(setColor.glass) },
      behind: { value: behind },
      origin: { value: origin },
      refraction,
    },
    vertexShader,
    fragmentShader: `
      ${optics}
      uniform vec3 tint;
      uniform sampler2D behind;
      uniform vec2 origin;
      uniform float refraction;
      void main(){
        vec3 v=normalize(cameraPosition-p), normal=normalize(n);
        float cosine=max(dot(v,normal),0.);
        float f=fresnel(cosine,.04);
        vec3 r=reflect(-v,normal);
        vec3 reflected=studio(r)+mix(keyColor*.17,fill*.11,smoothstep(-.5,.0,r.y));
        vec2 uv=(gl_FragCoord.xy-origin)/vec2(textureSize(behind,0));
        vec3 bent=refract(-v,normal,1./1.52);
        vec2 offset=(mat3(viewMatrix)*(bent+v)).xy*refraction;
        float border=max(abs(uv.x-.5),abs(uv.y-.5));
        float coverage=(1.-smoothstep(.41,.49,border))*step(.0001,refraction);
        vec3 transmitted=sRGBTransferEOTF(texture2D(behind,uv+offset)).rgb;
        float depth=.105+.24*(1.-cosine);
        // The framebuffer already includes exposure. Tone map only new light.
        float strip=exp(-250.*pow(abs(dot(r.xz,normalize(keyDir.xz))-.88),2.));
        reflected+=keyColor*2.4*strip;
        vec3 spec=reflected*f;
        #ifdef TONE_MAPPING
          spec=toneMapping(spec);
        #endif
        float alpha=mix(.12+.88*f,1.,coverage);
        vec3 body=mix(tint*.12,transmitted*mix(vec3(1.),tint,depth),coverage);
        gl_FragColor=vec4(body*(1.-f)+spec,alpha);
        #include <colorspace_fragment>
      }`,
  })
  function bind(mesh: Mesh) {
    mesh.castShadow = false
    mesh.renderOrder = -2
    mesh.onBeforeRender = (renderer, _scene, camera) => {
      renderer.getDrawingBufferSize(buffer)
      center.copy(mesh.geometry.boundingSphere!.center).applyMatrix4(mesh.matrixWorld)
      refraction.value = 0
      // The moon hides the jar on the far hemisphere.
      if (center.dot(camera.position) < center.lengthSq() - 8 || Math.min(buffer.x, buffer.y) < size) return
      const distance = center.distanceTo(camera.position)
      center.project(camera)
      origin
        .set(
          Math.round((center.x + 1) * buffer.x * 0.5 - size * 0.5),
          Math.round((center.y + 1) * buffer.y * 0.5 - size * 0.5),
        )
        .max(zero)
        .min(buffer.subScalar(size))
      renderer.copyFramebufferToTexture(behind, origin)
      refraction.value = Math.min(
        0.11,
        (0.038 * renderer.domElement.height * camera.projectionMatrix.elements[5]) / (2 * distance * size),
      )
    }
  }
  const rim = new ShaderMaterial({
    name: 'Polished glass rim',
    transparent: true,
    depthWrite: false,
    uniforms: { ...light, tint: { value: new Color(setColor.glass) } },
    vertexShader,
    fragmentShader: `
      ${optics}
      uniform vec3 tint;
      void main(){
        vec3 v=normalize(cameraPosition-p), normal=normalize(n);
        float f=fresnel(dot(v,normal),.08);
        vec3 r=reflect(-v,normal);
        gl_FragColor=vec4(tint*.18+studio(r)*(.3+f),.49+.51*f);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  return { wall, bind, rim, streak: glint(setColor.glint, 0.48) }
}

// Both concentric pieces of the original pond sample the same local wave
// field. Derive the hull reflection from the boat's actual frame and bounds.
export function createWater(boat: Object3D, hull: Mesh) {
  hull.geometry.computeBoundingBox()
  const span = hull.geometry.boundingBox!.getSize(new Vector3()).multiply(hull.scale).multiplyScalar(0.5)
  return new ShaderMaterial({
    name: 'Still pond reflection',
    uniforms: {
      ...light,
      ...nightUniforms,
      deepWater: { value: new Color(trail.water) },
      shallowWater: { value: new Color(trail.shallows) },
      timber: { value: new Color(trail.timber) },
      center: { value: new Vector2(boat.position.x, boat.position.z) },
      axis: { value: new Vector2(Math.cos(boat.rotation.y), -Math.sin(boat.rotation.y)) },
      hull: { value: new Vector2(span.x, span.z) },
      rimHeight: { value: boat.position.y + hull.geometry.boundingBox!.max.y - 0.04 },
    },
    vertexShader,
    fragmentShader: `
      ${optics}
      ${nightShader}
      uniform vec3 deepWater,shallowWater,timber;
      uniform vec2 center,axis,hull;
      uniform float rimHeight;
      void main() {
        vec2 q=local.xz;
        vec2 waves=vec2(texture2D(clouds,q*vec2(.83,1.7)).r,texture2D(clouds,q*vec2(1.65,2.3)+.23).r);
        waves+=.4*vec2(texture2D(clouds,q*vec2(2.4,6.)).r,texture2D(clouds,q*vec2(2.,7.)+.7).r);
        vec2 slope=(waves-.7)*vec2(.12,.22);
        vec3 normal=normalize(basis*vec3(slope.x,1.,slope.y));
        vec3 v=normalize(cameraPosition-p);
        vec3 r=reflect(-v,normal);
        float f=fresnel(dot(v,normal),.0204);
        float shore=smoothstep(.58,1.1,length(q*vec2(1.,1.2)));
        vec3 bottom=mix(deepWater,shallowWater,shore)*(.24*fill+.09*keyColor);
        float horizon=exp(-5.*abs(r.y));
        vec3 skyLight=night(r)*2.+studio(r)*.6+fill*.34+mix(fill*.5,keyColor*.26,horizon)*horizon;
        // Project the reflected ray up to the rim. An expanding elliptical
        // cross-section approximates the flared hull between keel and rim.
        vec3 ray=r*basis;
        mat2 toBoat=mat2(axis.x,-axis.y,axis.y,axis.x);
        vec2 foot=toBoat*(q-center)/hull;
        vec2 reach=toBoat*ray.xz/hull*rimHeight/max(.08,ray.y);
        float t=clamp(-dot(foot,reach)/max(.001,dot(reach,reach)),0.,1.);
        float d=length(foot+t*reach);
        float mask=1.-smoothstep(.68+t*.26,.82+t*.26,d);
        skyLight=mix(skyLight,timber*(.14+.36*t),mask);
        bottom*=.16+.84*smoothstep(.72,1.38,length(foot));
        bottom*=1.-.38*mask;
        vec3 water=mix(bottom,skyLight,f);
        water=mix(water,timber*(.14+.36*t)+fill*.028,.52*mask);
        gl_FragColor=vec4(water,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}
