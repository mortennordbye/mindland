/** What all things in the picture share: the light, the haze, the snow and the time of the air round them, the materials that show it, and the pictures that they wear. It knows nothing of the garden: garden.ts and all that stands in it build on this file. */
import * as THREE from 'three'
import { numbers } from '../shared/land.ts'

/** reach: how many metres of land there are round the camera. exact: for his eyes: no thinner flowers far away and no shorter reach of the small plants, but fewer of them. */
export type Quality = { exact?: true; grass: number; flowers: number; shadow: number; mirror: number; reach: number }

export type Piece = { part: string; g: THREE.BufferGeometry; long: number }

/** Shared by all materials here: the time, and the direction and colour of the light in the haze. */
export const air = { time: { value: 0 }, to: { value: new THREE.Vector3(0, 0.2, -1) }, glow: { value: new THREE.Color() }, haze: { value: new THREE.Color() }, year: { value: new THREE.Vector4() }, small: { value: new THREE.Vector4(1e6, 0, 1e6, 0) }, trod: { value: Array.from({ length: 8 }, () => new THREE.Vector3(1e6, 0, 0.1)) }, trods: { value: 0 }, wet: { value: 0 }, kinds: { value: null as THREE.Texture | null }, cave: { value: new THREE.Vector3(1e6, 0, 0) }, eye: { value: new THREE.Vector3() }, was: { value: new THREE.Vector3() }, now: { value: new THREE.Vector3() }, go: { value: 1 }, him: { value: new THREE.Vector3(1e6, 0, 0) }, end: { value: 400 }, fade: { value: 0 }, mirrors: { value: 0 },
  roofs: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, caps: { value: Array.from({ length: 4 }, () => new THREE.Vector4(-99, 0, 0, 0)) } } // haze: its colour. The fog colour of three.js is made for the screen, and these shaders need light. year: yellow leaves, snow, wind. small: two spots where the grass lies down, x and z. trod: eight more under the animals that are nearest, x, z and how far round. trods: so many of them are in use. wet: how wet the open ground is, 0 to 1. kinds: which kind of land it is round the camera, see cover.ts. cave: the nearest one, and the height under its roof. eye: the camera, also while the water is drawn. him: where he stands. end: how far the land goes. fade: over how much of the distance one form goes over into the next one, 0: at once, for his eyes and for a picture that must be clean. mirrors: 1 while the water is drawn. roofs: x, z and the direction of what he built, caps: its height, how much of each side is done, and 1 for a shelter
/** How much of a roof is over a point, 0 to 1: one that he made, or the cave. For the rain, the snow and the falling leaves. */
export const UNDER = `uniform vec4 uRoofs[4],uCaps[4];uniform vec3 uCave;float under(vec3 p,float e){float u=0.;for(int i=0;i<4;i++){vec4 r=uRoofs[i],c=uCaps[i];if(c.x<-50.)continue;
  vec2 q=p.xz-r.xy;q=vec2(q.x*r.z-q.y*r.w,q.x*r.w+q.y*r.z);
  u=max(u,c.w<.5?step(abs(q.x),2.2)*step(abs(q.y),2.05)*step(p.y,c.x+3.06+e-abs(q.x)*.72)*(q.x<0.?c.y:c.z):step(abs(q.x),1.05)*step(-1.,q.y)*step(q.y,.5)*step(p.y,c.x+.02+e+(min(q.y,.35)+1.05)*.9)*c.y);}
  return max(u,(1.-smoothstep(1.6,2.4,distance(p.xz,uCave.xy)))*step(p.y,uCave.z+2.*e));}`
export const underAir = { uRoofs: air.roofs, uCaps: air.caps, uCave: air.cave }
/** How much haze there is at a depth and a distance. The haze gets thin when the camera is high, so another one, in the last half of the land, hides where the land ends. */
export const HAZE = `uniform vec3 uHaze;uniform float uEnd;float haze(float z,float d,float k){return 1.-exp(-k*k*z*z)*(1.-smoothstep(.5,.96,d/uEnd));}`
/** gn: soft noise from 0 to 1, and how it goes up to x and z: so the small bumps are exact at each dot and not only at each second one. */
export const NOISE = `float gh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 gn(vec2 p){vec2 i=floor(p),f=p-i,u=f*f*(3.-2.*f),d=6.*f*(1.-f),e=vec2(1.,0.);float a=gh(i),b=gh(i+e),c=gh(i+e.yx),k=gh(i+e.xx),m=a-b-c+k;return vec3(a+(b-a)*u.x+(c-a)*u.y+m*u.x*u.y,d*(vec2(b-a,c-a)+m*u.yx));}\n`
/** The same soft noise as a small picture that repeats each 64 m at p = metres: one look into it costs less than the sum. */
export const SOFT = 'uniform sampler2D uSoft;float soft(vec2 p){return texture2D(uSoft,p*.015625).x;}'
let noise: THREE.Texture | undefined
export const softly = () => { // only when the page draws: a test has no pictures
  if (noise) return noise
  const W = 256, N = 64, { rnd } = numbers(8), h = Float32Array.from({ length: N * N }, rnd), dots = new Uint8Array(W * W), ease = (t: number) => t * t * (3 - 2 * t), at = (i: number, j: number) => h[(j % N) * N + (i % N)]!
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const u = x / 4, v = y / 4, i = Math.floor(u), j = Math.floor(v), p = ease(u - i), q = ease(v - j); dots[y * W + x] = 255 * ((at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) + (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q) }
  return (noise = Object.assign(new THREE.DataTexture(dots, W, W, THREE.RedFormat), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, needsUpdate: true }))
}
/** Plants grow up from the ground over so much of their height for each share of the way. */
export const FADE = 0.14
const SECONDS = 0.5, STEP = 1, FAST = 1.5
/** So far the camera can be from the places that the forms are chosen for, also in a fast flight: the lists have so much more of the land. */
export const LAG = 3.5
/** How often the places became other ones. A list for exactly these places is right until this changes. */
export let turns = 0
let at = 0
/**
 * Which form a thing has is chosen for a place of the camera, and not in each frame. When the camera has gone a metre, all that is different from the new place goes over in half a second, dot by dot, and then it stands clean. So at rest nothing is between two forms, and a small step to and fro changes nothing.
 * A fast flight makes it shorter, and a jump of the camera needs no change. all: this picture must be right at once.
 */
export function choose(eye: THREE.Vector3, seconds: number, all = false) {
  const { was: { value: was }, now: { value: now }, go } = air, step = eye.distanceTo(last), dt = Math.max(0, seconds - at)
  last.copy(eye); at = seconds
  if (all || step > LAG || !turns) { if (!turns || go.value < 1 || !now.equals(eye)) turns++; was.copy(eye); now.copy(eye); go.value = 1; return }
  if (go.value < 1 && (go.value = Math.min(1, go.value + Math.max(dt / SECONDS, step / FAST))) === 1) { was.copy(now); turns++ }
  if (go.value === 1 && now.distanceTo(eye) > STEP) { was.copy(now); now.copy(eye); go.value = 0; turns++ }
}
const last = new THREE.Vector3()
/** The share of a form that is there at a place with this line: 1 or 0, and between them while it goes over. */
export const PART = 'uniform vec3 uWas,uNow;uniform float uGo,uMirrors;float part_(vec2 p,float line){return mix(step(distance(p,uWas.xz),line),step(distance(p,uNow.xz),line),uGo);}'
/** A pattern of dots from 0 to 1 that has no lines. Of two forms one has the dots under a number and the other one the rest, so together they always fill the picture. */
export const DOTS = 'fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))'
/** Layer 1 is not drawn in the reflection. */
export const NO_MIRROR = 1

export const loading: Promise<unknown>[] = [], images = new Map<string, THREE.Texture>()
export const loaded = () => Promise.all(loading)
/** Draws, and draws again when something in it asked for its pictures only now, like the first bed of his field: nobody may see it without them. */
export async function whole(draw: () => void) { const had = loading.length; draw(); if (loading.length > had) { await loaded(); draw() } }
/** A picture from the folder. Each is on the graphics card one time, also when many things have it, so nobody changes how it repeats. Unpacked beside the window: else the first frame that needs a picture waits for it. */
export function image(name: string, color = true, cut = false) {
  const key = `${name} ${color} ${cut}`, had = images.get(key); if (had) return had
  const t = new THREE.Texture()
  Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4, flipY: false })
  if (color) t.colorSpace = THREE.SRGBColorSpace
  const got = new THREE.ImageBitmapLoader().setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).loadAsync(`garden/${name}.webp`)
  images.set(key, t); loading.push((cut ? got.then(cutOut) : got).then(i => { t.image = i; t.needsUpdate = true }))
  return t
}

/** The pictures of flowers and ferns lie on black. The black becomes empty, and the colour of a leaf goes on over its edge, or each petal has a black border. */
function cutOut(from: ImageBitmap): Promise<ImageBitmap> {
  const { width: w, height: h } = from, c = new OffscreenCanvas(w, h).getContext('2d')!
  c.drawImage(from, 0, 0)
  const d = c.getImageData(0, 0, w, h), p = d.data, n = w * h, full = new Uint8Array(n), sum = [0, 0, 0]
  for (let k = 0, o = 0; k < n; k++, o += 4) { const m = Math.max(p[o]!, p[o + 1]!, p[o + 2]!); p[o + 3] = m < 8 ? 0 : m > 32 ? 255 : (m - 8) * 10.6 }
  let many = 0
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { // full: no black near it, so its colour is true
    const k = y * w + x, a = (q: number) => p[4 * q + 3]! > 250
    if (a(k) && a(k - 1) && a(k + 1) && a(k - w) && a(k + w) && a(k - w - 1) && a(k + w + 1)) { full[k] = 1; many++; for (let e = 0; e < 3; e++) sum[e]! += p[4 * k + e]! }
  }
  const mean = sum.map(v => v / Math.max(1, many))
  for (let pass = 1; pass <= 5; pass++) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { // 5 times one dot further out
    const k = y * w + x
    if (full[k]) continue
    let r = 0, g = 0, b = 0, s = 0
    for (let j = -w; j <= w; j += w) for (let i = -1; i <= 1; i++) { const q = k + j + i, f = full[q]!; if (f && f <= pass) { r += p[4 * q]!; g += p[4 * q + 1]!; b += p[4 * q + 2]!; s++ } }
    if (s) { p[4 * k] = r / s; p[4 * k + 1] = g / s; p[4 * k + 2] = b / s; full[k] = pass + 1 }
  }
  for (let k = 0; k < n; k++) if (!full[k] && p[4 * k + 3]! < 200) for (let e = 0; e < 3; e++) p[4 * k + e] = mean[e]!
  from.close()
  return createImageBitmap(d, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
}

/** In the mirror there is only the form that is not near, so there it has no line where it comes. A form that is not there at all has no size, and costs no dots. */
const FADES = '{vec2 at_=instanceMatrix[3].xz;float to_=instanceMatrix[1].y<.9999*length(instanceMatrix[1].xyz)?uLines.z:uLines.y;vFade=vec2(uLines.x>0.&&!(uMirrors>.5&&to_>0.)?part_(at_,uLines.x):0.,to_>0.?part_(at_,to_):1.);if(vFade.y<=vFade.x)transformed*=0.;}'
export type Extra = { dull?: true; snow?: number | string; through?: number; leafy?: 1; vhead?: string; vbody?: string; vend?: string; head?: string; body?: string; uniforms?: Record<string, THREE.IUniform>; normal?: string; fade?: Lines | string }
/** For copies: from which line on it comes, up to which line it is there, in metres from the camera, and up to which one when it lies on its side. 0: no such line. Another form has the same line the other way round. As words of the shader: what sets vFade, for a thing that is not a copy with such lines. */
export type Lines = readonly [from: number, to: number, lies?: number]
/** Snow on what looks up, in patches first. Not under a roof of his, and not in the water. */
const SNOW = (much: number | string = 0.95) => `if(uYear.y>0.){vec3 wp=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz;float in_=under(wp,0.);
  float sn=.5+.22*sin(wp.x*1.7+sin(wp.z*1.3)*1.6)+.18*sin(wp.z*2.9-wp.x*1.1)+.1*sin(wp.x*7.+wp.z*5.);
  float up=inverseTransformDirection(normal,viewMatrix).y;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.85,.93),smoothstep(0.,.3,uYear.y*1.3-sn)*smoothstep(.3,.75,up)*(1.-in_)*smoothstep(-.5,-.4,wp.y)*${typeof much === 'string' ? much : much.toFixed(2)});}`
/** Leaves turn yellow, orange and red, each branch at its own time. */
export const FALL = `if(uYear.x>0.){float fn=.5+.3*sin(vLeaf.x*1.9+sin(vLeaf.z*1.4)*2.)+.2*sin(vLeaf.y*2.6+vLeaf.z*1.7),fk=smoothstep(0.,.35,uYear.x*1.35-fn),fl=dot(diffuseColor.rgb,vec3(.3,.6,.1));
  vec3 fc=fn<.5?mix(vec3(1.5,.95,.12),vec3(1.7,.62,.08),fn*2.):mix(vec3(1.7,.62,.08),vec3(1.25,.22,.07),fn*2.-1.);diffuseColor.rgb=mix(diffuseColor.rgb,fl*fc*1.25,fk);}`
/**
 * A material with haze that glows towards the sun, and light that comes through leaves. snow: how much of it the snow can hide, as a number or as words of the shader.
 * dull: it has no shine, which costs less for each dot. For grass and needles, where many blades lie over each other.
 */
export function material(p: THREE.MeshStandardMaterialParameters, o: Extra = {}) {
  const { roughness = 0.85, ...rest } = p, m = o.dull ? (new THREE.MeshLambertMaterial(rest as THREE.MeshLambertMaterialParameters) as unknown as THREE.MeshStandardMaterial) : new THREE.MeshStandardMaterial({ roughness, ...rest })
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTo: air.to, uGlow: air.glow, uHaze: air.haze, uEnd: air.end, uTime: air.time, uYear: air.year }, underAir, o.fade && { uWas: air.was, uNow: air.now, uGo: air.go, uMirrors: air.mirrors, ...(typeof o.fade !== 'string' && { uLines: { value: new THREE.Vector3(o.fade[0], o.fade[1], o.fade[2] ?? o.fade[1]) } }) }, o.uniforms)
    s.vertexShader = `uniform float uTime;uniform vec4 uYear;${o.leafy ? 'varying vec3 vLeaf;' : ''}${o.fade ? `${PART}uniform vec3 uLines;varying vec2 vFade;${typeof o.fade === 'string' && o.fade.includes('aHere') ? 'attribute vec4 aHere;' : ''}` : ''}${o.vhead ?? ''}\n` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.leafy ? 'vLeaf=(instanceMatrix*vec4(position,1.)).xyz;' : ''}${o.vbody ?? ''}${typeof o.fade === 'string' ? o.fade : o.fade ? FADES : ''}`).replace('#include <project_vertex>', `#include <project_vertex>\n${o.vend ?? ''}`)
    s.fragmentShader = `uniform vec3 uTo,uGlow;uniform vec4 uYear;${HAZE}${UNDER}${o.leafy ? 'varying vec3 vLeaf;' : ''}${o.fade ? 'varying vec2 vFade;' : ''}${o.head ?? ''}\n` + s.fragmentShader
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${o.fade ? `if(vFade.x>0.||vFade.y<1.){float dot_=${DOTS};if(dot_<vFade.x||dot_>=vFade.y)discard;}` : ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${o.body ?? ''}${o.leafy ? FALL : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.normal ?? ''}${SNOW(o.snow)}`)
      .replace('#include <opaque_fragment>', `float toSun=max(dot(normalize((vec4(-vViewPosition,0.)*viewMatrix).xyz),uTo),0.);
        outgoingLight+=diffuseColor.rgb*mix(uGlow,vec3(.75,1.,.4)*dot(uGlow,vec3(.33)),.6)*${(o.through ?? 0).toFixed(2)}*(.25+pow(toSun,3.));
        #include <opaque_fragment>`)
      .replace('#include <tonemapping_fragment>', `gl_FragColor.rgb=mix(gl_FragColor.rgb,uHaze,haze(vFogDepth,length(vViewPosition),fogDensity));
        gl_FragColor.rgb+=uGlow*(1.-exp(-vFogDepth*.016))*pow(toSun,5.)*.3;
        #include <tonemapping_fragment>`)
      .replace('#include <fog_fragment>', '')
  }
  m.customProgramCacheKey = () => [o.dull, o.snow, o.through, o.leafy, o.vhead, o.vbody, o.vend, o.head, o.body, o.normal, typeof o.fade === 'string' ? o.fade : !!o.fade].join('|')
  return m
}
export const tinted = (name: string, r: number, g: number, b: number, bumps = name, o: Extra = {}) => material({ map: image(`${name}_d`), normalMap: image(`${bumps}_n`, false), color: new THREE.Color(r, g, b) }, o)
