import * as THREE from 'three'
import { Water } from 'three/addons/objects/Water.js'
import { Made } from './made.ts'
import { Cover } from './cover.ts'
import { OldPlaces } from './olden.ts'
import { GRAIN, type Pieces } from './pieces.ts'
import { Rocks } from './rocks.ts'
import { Deposits } from './deposits.ts'
import { each, file } from './loading.ts'
import { whole } from './packed.ts'
import { Sources } from './sources.ts'
import { Trees } from './trees.ts'
import { lively } from './water.ts'
import type { Year } from '../shared/seasons.ts'
import { ground, numbers, WATER } from '../shared/land.ts'
import { terrain } from '../shared/terrain.ts'

/** reach: how many metres of land there are round the camera. exact: for his eyes: no thinner flowers far away and no shorter reach of the small plants, but fewer of them. */
export type Quality = { exact?: true; grass: number; flowers: number; shadow: number; mirror: number; reach: number }

/** Shared by all materials here: the time, and the direction and colour of the light in the haze. */
export const air = { time: { value: 0 }, to: { value: new THREE.Vector3(0, 0.2, -1) }, glow: { value: new THREE.Color() }, haze: { value: new THREE.Color() }, year: { value: new THREE.Vector4() }, small: { value: new THREE.Vector4(1e6, 0, 1e6, 0) }, wet: { value: 0 }, kinds: { value: null as THREE.Texture | null }, cave: { value: new THREE.Vector3(1e6, 0, 0) }, eye: { value: new THREE.Vector3() }, end: { value: 400 },
  roofs: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, caps: { value: Array.from({ length: 4 }, () => new THREE.Vector4(-99, 0, 0, 0)) } } // haze: its colour. The fog colour of three.js is made for the screen, and these shaders need light. year: yellow leaves, snow, wind. small: two spots where the grass lies down, x and z. wet: how wet the open ground is, 0 to 1. kinds: which kind of land it is round the camera, see cover.ts. cave: the nearest one, and the height under its roof. eye: the camera, also while the water is drawn. end: how far the land goes. roofs: x, z and the direction of what he built, caps: its height, how much of each side is done, and 1 for a shelter
/** How much of a roof is over a point, 0 to 1: one that he made, or the cave. For the rain, the snow and the falling leaves. */
export const UNDER = `uniform vec4 uRoofs[4],uCaps[4];uniform vec3 uCave;float under(vec3 p,float e){float u=0.;for(int i=0;i<4;i++){vec4 r=uRoofs[i],c=uCaps[i];if(c.x<-50.)continue;
  vec2 q=p.xz-r.xy;q=vec2(q.x*r.z-q.y*r.w,q.x*r.w+q.y*r.z);
  u=max(u,c.w<.5?step(abs(q.x),2.2)*step(abs(q.y),2.05)*step(p.y,c.x+3.06+e-abs(q.x)*.72)*(q.x<0.?c.y:c.z):step(abs(q.x),1.05)*step(-1.,q.y)*step(q.y,.5)*step(p.y,c.x+.02+e+(min(q.y,.35)+1.05)*.9)*c.y);}
  return max(u,(1.-smoothstep(1.6,2.4,distance(p.xz,uCave.xy)))*step(p.y,uCave.z+2.*e));}`
export const underAir = { uRoofs: air.roofs, uCaps: air.caps, uCave: air.cave }
/** How much haze there is at a depth and a distance. The haze gets thin when the camera is high, so another one, in the last half of the land, hides where the land ends. */
const HAZE = `uniform vec3 uHaze;uniform float uEnd;float haze(float z,float d,float k){return 1.-exp(-k*k*z*z)*(1.-smoothstep(.5,.96,d/uEnd));}`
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
/** The floor of the forest, painted once when the page opens: old leaves over each other, or fine needles. It goes on over its edge. */
function litter(W: number, needles: boolean) {
  const c = document.createElement('canvas'), x = c.getContext('2d')!, { rnd, rr } = numbers(needles ? 41 : 42), k = W / 1024
  c.width = c.height = W
  x.fillStyle = needles ? '#3a281b' : '#20170f'; x.fillRect(0, 0, W, W)
  const many = needles ? 9000 : 2300, tones = needles ? [[22, 38, 24], [26, 42, 34], [18, 30, 17], [30, 38, 42]] : [[22, 42, 26], [27, 48, 33], [18, 36, 19], [33, 44, 40], [24, 30, 24]]
  for (let i = 0; i < many; i++) {
    const [h, s, l] = tones[Math.floor(rnd() ** 1.4 * tones.length)]!, deep = 0.45 + 0.55 * (i / many), a = rnd() * 6.283, px = rnd() * W, py = rnd() * W, long = (needles ? rr(16, 34) : rr(15, 25)) * k, wide = long * rr(0.36, 0.5), light = l! * deep * rr(0.8, 1.2), bend = rr(-0.2, 0.2) * long, tint = (e: number) => `hsl(${h! + rr(-3, 3)} ${s}% ${light * e}%)`, one = tint(1.14), two = tint(0.8), rib = tint(0.55)
    for (const ox of [-W, 0, W]) for (const oy of [-W, 0, W]) {
      const X = px + ox, Y = py + oy
      if (X < -long || Y < -long || X > W + long || Y > W + long) continue
      x.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), X, Y)
      if (needles) { x.strokeStyle = one; x.lineWidth = 2 * k; x.beginPath(); x.moveTo(-long, 0); x.quadraticCurveTo(0, bend, long, 0); x.stroke(); continue }
      x.fillStyle = 'rgba(8,5,3,.5)'; x.beginPath(); x.ellipse(2 * k, 3 * k, long, wide, 0, 0, 7); x.fill()
      for (const [e, f] of [[1, one], [-1, two]] as const) { x.fillStyle = f; x.beginPath(); x.moveTo(-long, 0); x.quadraticCurveTo(-long * 0.1, e * wide * 2, long, bend * 0.4); x.quadraticCurveTo(0, bend * 0.4, -long, 0); x.fill() }
      x.strokeStyle = rib; x.lineWidth = 1.6 * k; x.beginPath(); x.moveTo(-long * 1.25, 0); x.quadraticCurveTo(0, bend * 0.4, long, bend * 0.4); x.stroke()
    }
  }
  x.resetTransform()
  return Object.assign(new THREE.CanvasTexture(c), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, colorSpace: THREE.SRGBColorSpace, anisotropy: 2 })
}
/** Layer 1 is not drawn in the reflection. */
export const NO_MIRROR = 1

const loading: Promise<unknown>[] = [], images = new Map<string, THREE.Texture>()
export const loaded = () => Promise.all(loading)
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

type Extra = { dull?: true; snow?: number; through?: number; leafy?: 1; vhead?: string; vbody?: string; vend?: string; head?: string; body?: string; uniforms?: Record<string, THREE.IUniform>; normal?: string }
/** Snow on what looks up, in patches first. Not under a roof of his, and not in the water. */
const SNOW = (much = 0.95) => `if(uYear.y>0.){vec3 wp=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz;float in_=under(wp,0.);
  float sn=.5+.22*sin(wp.x*1.7+sin(wp.z*1.3)*1.6)+.18*sin(wp.z*2.9-wp.x*1.1)+.1*sin(wp.x*7.+wp.z*5.);
  float up=inverseTransformDirection(normal,viewMatrix).y;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.85,.93),smoothstep(0.,.3,uYear.y*1.3-sn)*smoothstep(.3,.75,up)*(1.-in_)*smoothstep(-.5,-.4,wp.y)*${much.toFixed(2)});}`
/** Leaves turn yellow, orange and red, each branch at its own time. */
export const FALL = `if(uYear.x>0.){float fn=.5+.3*sin(vLeaf.x*1.9+sin(vLeaf.z*1.4)*2.)+.2*sin(vLeaf.y*2.6+vLeaf.z*1.7),fk=smoothstep(0.,.35,uYear.x*1.35-fn),fl=dot(diffuseColor.rgb,vec3(.3,.6,.1));
  vec3 fc=fn<.5?mix(vec3(1.5,.95,.12),vec3(1.7,.62,.08),fn*2.):mix(vec3(1.7,.62,.08),vec3(1.25,.22,.07),fn*2.-1.);diffuseColor.rgb=mix(diffuseColor.rgb,fl*fc*1.25,fk);}`
/**
 * A material with haze that glows towards the sun, and light that comes through leaves. snow: how much of it the snow can hide.
 * dull: it has no shine, which costs less for each dot. For grass and needles, where many blades lie over each other.
 */
export function material(p: THREE.MeshStandardMaterialParameters, o: Extra = {}) {
  const { roughness = 0.85, ...rest } = p, m = o.dull ? (new THREE.MeshLambertMaterial(rest as THREE.MeshLambertMaterialParameters) as unknown as THREE.MeshStandardMaterial) : new THREE.MeshStandardMaterial({ roughness, ...rest })
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTo: air.to, uGlow: air.glow, uHaze: air.haze, uEnd: air.end, uTime: air.time, uYear: air.year }, underAir, o.uniforms)
    s.vertexShader = `uniform float uTime;uniform vec4 uYear;${o.leafy ? 'varying vec3 vLeaf;' : ''}${o.vhead ?? ''}\n` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.leafy ? 'vLeaf=(instanceMatrix*vec4(position,1.)).xyz;' : ''}${o.vbody ?? ''}`).replace('#include <project_vertex>', `#include <project_vertex>\n${o.vend ?? ''}`)
    s.fragmentShader = `uniform vec3 uTo,uGlow;uniform vec4 uYear;${HAZE}${UNDER}${o.leafy ? 'varying vec3 vLeaf;' : ''}${o.head ?? ''}\n` + s.fragmentShader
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
  m.customProgramCacheKey = () => [o.dull, o.snow, o.through, o.leafy, o.vhead, o.vbody, o.vend, o.head, o.body, o.normal].join('|')
  return m
}
export const tinted = (name: string, r: number, g: number, b: number, bumps = name) => material({ map: image(`${name}_d`), normalMap: image(`${bumps}_n`, false), color: new THREE.Color(r, g, b) })

// ---- the models

type Mesh = { model: string; part: string; count: number; indices: number; small: boolean; lo: number[]; span: number[]; uo: number[]; us: number[]; p: number; uv: number; n: number; i: number }
export type Piece = { part: string; g: THREE.BufferGeometry; long: number }
function unpack(file: ArrayBuffer): Map<string, Piece[]> {
  const n = new DataView(file).getUint32(0, true), at = 4 + n, out = new Map<string, Piece[]>()
  for (const m of JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, n))) as Mesh[]) {
    const p = new Uint16Array(file, at + m.p, m.count * 3), uv = new Uint16Array(file, at + m.uv, m.count * 2), g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(p, (v, i) => m.lo[i % 3]! + (v / 65535) * m.span[i % 3]!), 3))
    g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(uv, (v, i) => m.uo[i % 2]! + (v / 65535) * m.us[i % 2]!), 2))
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(file, at + m.n, m.count * 3), 3, true))
    g.setIndex(new THREE.BufferAttribute(m.small ? new Uint16Array(file, at + m.i, m.indices) : new Uint32Array(file, at + m.i, m.indices), 1))
    out.set(m.model, [...(out.get(m.model) ?? []), { part: m.part, g, long: Math.max(...m.span) }])
  }
  return out
}

type Spot = { x: number; y: number; z: number; turn: number; s: number }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), FRUIT = 44
export function copies(g: THREE.BufferGeometry, m: THREE.Material, spots: Spot[]) {
  const a = new THREE.InstancedMesh(g, m, spots.length)
  spots.forEach((s, i) => a.setMatrixAt(i, M.compose(new THREE.Vector3(s.x, s.y, s.z), Q.setFromAxisAngle(UP, s.turn), new THREE.Vector3(s.s, s.s, s.s))))
  a.computeBoundingSphere()
  a.receiveShadow = true
  return a
}
/** How many frames the mirror can stay as it is. moved: how much the camera moved, shore: metres to the nearest water. After a cut it is new at once. Water that is far away is small in the picture. */
export const mirrorWait = (moved: number, shore: number) => (moved < 1e-4 ? 6 : moved > 1.5 ? 1 : (moved < 0.12 ? 2 : 1) * (shore > 30 ? 3 : shore > 14 ? 2 : 1))

export class Garden {
  root = new THREE.Group()
  made!: Made
  trees!: Trees
  cover!: Cover
  sources!: Sources
  old!: OldPlaces
  land!: Pieces
  rocks!: Rocks
  deposits!: Deposits
  #red!: THREE.InstancedMesh
  #water!: Water

  static async load(q: Quality, land: Pieces): Promise<Garden> {
    const g = new Garden(unpack(whole(await file('garden.bin', 5, 60))), q, land)
    each(loading, 60, 90)
    await Promise.all(loading)
    return g
  }

  private constructor(models: Map<string, Piece[]>, q: Quality, land: Pieces) {
    const get = (n: string) => models.get(n)!
    const scan = (n: string, bright = 1, leafy = false) => {
      const m = material({ map: image(`${n}_d`, true, leafy), normalMap: image(`${n}_n`, false), color: new THREE.Color(bright, bright, bright), side: leafy ? THREE.DoubleSide : THREE.FrontSide, alphaTest: leafy ? 0.4 : 0, roughness: 0.8 }, { through: leafy ? 0.7 : 0 })
      m.alphaToCoverage = leafy
      return m
    }
    this.land = land; air.end.value = q.reach
    this.trees = new Trees(get, q)
    this.rocks = new Rocks([...get('rock_moss_set_01').map(p => ({ ...p, m: 0 })), ...get('rock_moss_set_02').map(p => ({ ...p, m: 1 }))], [scan('rock_moss_set_01'), scan('rock_moss_set_02')])
    land.show(this.#ground(q), this.trees)
    if (!q.exact) for (const m of land.root.children) m.renderOrder = 1 // after all that stands on it, so that the graphics card does not paint ground that nobody sees
    this.root.add(this.land.root, this.trees.root, this.rocks.root)

    // Fruit hangs in the great trees that are near: 44 in each.
    const fruit = get('food_pomegranate_01')[0]!, red = scan('food_pomegranate_01', 1.5)
    this.root.add(this.#red = new THREE.InstancedMesh(fruit.g, red, FRUIT * 4))
    this.#red.frustumCulled = false; this.#red.receiveShadow = true; this.#red.layers.set(NO_MIRROR)
    this.made = new Made(name => get(name).map(p => ({ g: p.g, m: scan(name, name === 'fern_02' ? 1.15 : 2, true) })))
    this.cover = new Cover(get, scan, q)
    this.sources = new Sources([fruit.g, red])
    this.root.add((this.deposits = new Deposits()).root); this.deposits.root.visible = false
    this.old = new OldPlaces(this.made.materials, this.rocks.form, t => this.trees.bark(t))
    this.root.add(this.made.root, this.cover.root, this.sources.root, this.old.root)
    this.#pond(q.mirror, land.reach * 0.96)
  }

  /** The material of the ground: each kind of land has its own colours, and at the water lie small stones. */
  #dip = { value: new THREE.Vector2() } // while the mirror is drawn: how far below the water the land is still in it, and what a metre is there
  #ground(q: Quality) {
    const W = q.shadow > 1024 ? 1024 : 512 // the old leaves on a small screen are a smaller picture
    return material({ map: image('leafy_grass_d'), normalMap: image('leafy_grass_n', false) }, {
      uniforms: { uBed: { value: image('river_small_rocks_d') }, uRock: { value: image('grey_plaster_d') }, uDip: this.#dip, uWet: air.wet, uSoft: { value: softly() }, uLeaves: { value: litter(W, false) }, uNeedles: { value: litter(W / 2, true) } },
      vhead: 'uniform vec2 uDip;attribute vec4 aK,aL;varying vec4 vK,vL;varying vec3 vW;', vbody: 'vW=(modelMatrix*batchingMatrix*vec4(position,1.)).xyz;vK=aK;vL=aL;', vend: `gl_Position.z+=uDip.y*clamp(${(WATER + 0.01).toFixed(2)}-vW.y,0.,uDip.x);`, head: 'varying vec4 vK,vL;varying vec3 vW;uniform sampler2D uBed,uRock;uniform float uWet;uniform sampler2D uLeaves,uNeedles;float steepness,moist=0.;vec3 bumps=vec3(0.),side;' + SOFT,
      // K: forest, stone, pines, meadow. L: berries, clay, and how dark it is under the trees.
      body: `vec2 w=vW.xz*${GRAIN};vec3 N=inverseTransformDirection(normalize(vNormal),viewMatrix),dX=dFdx(vW)*${GRAIN},dY=dFdy(vW)*${GRAIN};vec3 F=normalize(cross(dY,dX));F*=sign(dot(F,N)+1e-6);N=normalize(mix(N,F,.75*smoothstep(.55,.25,abs(F.y))));steepness=smoothstep(.86,.62,abs(N.y));side=N;float n=.5+.25*sin(vW.x*.5+sin(vW.z*.37)*2.)+.25*sin(vW.z*.61-vW.x*.23);
        vec3 a=mix(texture2D(map,w).rgb,texture2D(map,w.yx*.37+.3).rgb,.45),rock=vec3(0.);if(steepness>0.||vK.y>0.)rock=textureGrad(uRock,w*.6,dX.xz*.6,dY.xz*.6).rgb; // only where it can be seen
        if(steepness>0.){ // on a steep side the pictures come from the side, or they are long stripes
          // One picture from the x side and one from the z side, and only one of them where the rock looks to one side. Small bumps only near the camera.
          vec2 k=smoothstep(.3,.7,abs(N.xz)/(abs(N.x)+abs(N.z)));vec3 q=vW*${GRAIN},g=vec3(0.),r=vec3(0.);vec2 e=vec2(.004,0.);bool near=vFogDepth<25.;
          if(k.x>0.){vec3 o=textureGrad(uRock,q.zy*.6,dX.zy*.6,dY.zy*.6).rgb;g+=k.x*textureGrad(map,q.zy,dX.zy,dY.zy).rgb;r+=k.x*o*(.72+1.3*textureGrad(uRock,q.zy*.17+.2,dX.zy*.17,dY.zy*.17).g);
            if(near)bumps+=k.x*vec3(0.,textureGrad(uRock,q.zy*.6+e.yx,dX.zy*.6,dY.zy*.6).g-o.g,textureGrad(uRock,q.zy*.6+e,dX.zy*.6,dY.zy*.6).g-o.g);}
          if(k.y>0.){vec3 o=textureGrad(uRock,q.xy*.6+.4,dX.xy*.6,dY.xy*.6).rgb;g+=k.y*textureGrad(map,q.xy,dX.xy,dY.xy).rgb;r+=k.y*o*(.72+1.3*textureGrad(uRock,q.xy*.17+.7,dX.xy*.17,dY.xy*.17).g);
            if(near)bumps+=k.y*vec3(textureGrad(uRock,q.xy*.6+.4+e,dX.xy*.6,dY.xy*.6).g-o.g,textureGrad(uRock,q.xy*.6+.4+e.yx,dX.xy*.6,dY.xy*.6).g-o.g,0.);}
          bumps*=smoothstep(25.,15.,vFogDepth);
          float band=vW.y*1.7+.9*sin(vW.x*.31+1.3*sin(vW.z*.23))+.5*sin(vW.z*.9+vW.x*.7);r*=.86+.2*smoothstep(-.5,.9,sin(band*2.)+.4*sin(band*5.3)); // layers in the rock
          a=mix(a,g,steepness);rock=mix(rock,r,steepness);
        }
        float l=dot(a,vec3(.3,.6,.1));
        a=mix(a,l*mix(mix(vec3(.62,1.25,.20),vec3(1.05,1.30,.28),n),mix(vec3(1.1,1.,.26),vec3(1.5,1.12,.4),n),uYear.x*.7),.82)*mix(.7,1.15,n);a=mix(a,vec3(.42,.47,.50)*(.7+.5*n),uYear.w*.3);
        // Patches: large ones over the whole meadow, ones of some metres, and tufts. Lush and green here, dry and pale there.
        float p1=soft(vW.xz*.085),p2=soft(vW.xz*.42+9.),p3=soft(vW.xz*2.3+3.);a*=.62+.42*p2+.36*p3;a=mix(a,a*vec3(.62,.92,.60),smoothstep(.48,.80,p1*.75+p2*.25));a=mix(a,a*vec3(1.28,1.08,.72),smoothstep(.50,.22,p1*.75+p2*.25));
        vec4 K=vK,L=vL;float m1=.5+.5*sin(vW.x*1.9+sin(vW.z*2.3)*1.4)*sin(vW.z*1.7-vW.x*.6),fine=l*3.;
        a=mix(a,mix(vec3(.13,.075,.03),vec3(.09,.13,.025),m1*.7)*(.55+fine),K.x*.8);a=mix(a,mix(vec3(.21,.115,.05),vec3(.12,.12,.035),m1*.45)*(.55+fine),K.z*.85);
        float under_=min(1.,K.x+K.z);
        if(under_>.02){ // the floor of the forest: old leaves, or needles, and moss where it is dark
          float lie=smoothstep(.25,.7,K.x+(p2-.5)*.5)*(1.-.45*smoothstep(.55,.85,p3)),need=smoothstep(.2,.7,K.z+(p2-.5)*.4);
          if(lie>0.)a=mix(a,texture2D(uLeaves,vW.xz*.42).rgb*(1.15+.8*p3),lie*.9);
          if(need>0.)a=mix(a,texture2D(uNeedles,vW.xz*.8).rgb*(1.5+.9*p3),need*.85);
          float moss=smoothstep(.50,.66,p2*.42+p3*.42+.30*(L.z-.5))*under_;a=mix(a,mix(vec3(.040,.066,.012),vec3(.105,.155,.030),p3)*(.5+1.1*fine),moss*.8);
        }
        a=mix(a,mix(rock*vec3(.5,.49,.45),a,.1+.45*m1),K.y*smoothstep(.15,.5,K.y+.25*m1));a=mix(a,mix(vec3(.20,.27,.055),vec3(.38,.31,.10),smoothstep(.3,.7,p1*.6+p2*.4))*(.45+1.1*fine),K.w*.45);a=mix(a,vec3(.31,.128,.06)*(.65+.7*fine),L.y*smoothstep(.35,.75,L.y*.75+.35*m1));
        a=mix(a,vec3(.125,.1,.07)*(.6+fine),1.-smoothstep(1.4,2.5,distance(vW.xz,uCave.xy))); // dry earth in the cave
        a=mix(a,mix(vec3(.2,.13,.07),rock*.4,K.y)*(.6+fine),steepness*smoothstep(-.4,.1,vW.y)*.85);
        a*=1.-(.66*K.w+.46*clamp(1.-K.x-K.y-K.z-K.w-L.y,0.,1.))*smoothstep(34.,20.,vFogDepth)*(1.-uYear.y); // dark under the thick grass, as far as it is drawn
        a*=1.-L.z*.5*smoothstep(22.,45.,vFogDepth); // near the camera the trees have real shadows
        float edge_=(p3-.5)*.17+(p2-.5)*.14,dry=smoothstep(-.60,-.42,vW.y+edge_);moist=max(1.-smoothstep(-.48,-.20,vW.y+edge_),uWet>0.?uWet*(1.-under(vW,0.))*(.55+.45*p3):0.);a*=1.-mix(.34,.52,smoothstep(-.1,-.4,vW.y))*moist; // wet earth at the water and in the rain is darker, and it shines
        if(dry<1.)a=mix(textureGrad(uBed,w,dX.xz,dY.xz).rgb*.6,a,dry);diffuseColor.rgb=a*mix(1.,.55,1.-smoothstep(-.5,-.2,vW.y));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03,.06,.06)+uHaze*.22,smoothstep(45.,60.,vFogDepth)*smoothstep(${(WATER + 0.02).toFixed(2)},${(WATER - 0.03).toFixed(2)},vW.y)); // far water, where no reflection is drawn`,
      normal: 'normal=normalize(mix(normal,normalize((viewMatrix*vec4(side-6.*bumps,0.)).xyz),steepness));float lies_=min(1.,vK.x+vK.z)*(1.-uYear.y);normal=normalize(mix(normal,normalize(vNormal),.8*max(lies_,moist)));roughnessFactor=mix(max(roughnessFactor,lies_),.34,(1.-smoothstep(-.44,-.26,vW.y))*(1.-uYear.y));',
    })
  }

  /** Leaves, flowers and fruit of the season. The leaves are in random order, so fewer of them is a thinner tree. */
  season(y: Year, wind: number, r: THREE.WebGLRenderer) {
    air.year.value.set(y.fall, y.snow, wind, 0)
    this.trees.season(y, r)
    this.cover.season(y.flowers, y.fall * (1 - 0.9 * y.snow))
    this.#ripe = (6 + 38 * Math.min(1, Math.max(0, y.fall * 1.6 + (y.warm > 0 ? y.warm * 0.09 : 0) - y.snow))) / FRUIT
    this.#greats = ''
  }

  #pond(size: number, wide: number) {
    // Small waves from all sides, and no two long ones in one direction: those give straight bands over a lake. The picture holds how much the water leans.
    const W = 256, lean = new Float32Array(W * W * 2), dots = new Uint8Array(W * W * 4), { rnd, rr } = numbers(5)
    for (let i = 0; i < 18; i++) {
      const far = rr(3, 17), a = (i * 2.39996 + rr(-0.3, 0.3)) % 6.2832, u = Math.round(Math.cos(a) * far), v = Math.round(Math.sin(a) * far), k = Math.hypot(u, v) || 1, high = 0.041, from = rnd() * 6.2832
      for (let q = 0; q < W * W; q++) { const s = high * Math.cos(((u * (q % W) + v * Math.floor(q / W)) / W) * 6.2832 + from); lean[2 * q]! += (s * u) / k; lean[2 * q + 1]! += (s * v) / k }
    }
    for (let q = 0; q < W * W; q++) dots.set([127.5 + 127.5 * lean[2 * q]!, 127.5 + 127.5 * lean[2 * q + 1]!, 255, 255], q * 4)
    const normals = Object.assign(new THREE.DataTexture(dots, W, W), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true })
    const water = this.#water = new Water(new THREE.CircleGeometry(wide, 48), { textureWidth: size, textureHeight: Math.round(size * 0.66), waterNormals: normals, sunColor: 0, waterColor: 0x0b2a26, distortionScale: 0.35, fog: true, alpha: 0.9 })
    const m = water.material as THREE.ShaderMaterial, swap = (a: string, b: string) => { if (!m.fragmentShader.includes(a)) throw new Error(`Water has changed: ${a}`); m.fragmentShader = m.fragmentShader.replace(a, b) }
    m.transparent = true
    m.fragmentShader = m.fragmentShader.replace(/vec4 getNoise[^}]*}/, 'vec4 getNoise(vec2 p){vec2 a=texture2D(normalSampler,p/23.+time*vec2(.13,.09)).xy,b=texture2D(normalSampler,mat2(.8,.6,-.6,.8)*p/37.-time*vec2(.07,.1)).xy;return vec4((a+b)*2.-2.,1.,1.);}')
    swap('dot( eyeDirection, surfaceNormal )', 'dot( eyeDirection, normalize( surfaceNormal * vec3( .1, 1., .1 ) ) )') // how much it mirrors changes little from wave to wave, or a lake has dark patches
    swap('vec3 outgoingLight = albedo;', 'vec3 outgoingLight = mix(waterColor, reflectionSample, clamp(.3 + reflectance * 1.6, 0., .95));')
    // The haze comes before the colours are made for the screen, as on the ground.
    swap('#include <tonemapping_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, haze(vFogDepth, 1. / invDistance, fogDensity));\n#include <tonemapping_fragment>')
    swap('#include <fog_fragment>', '')
    m.fragmentShader = `${HAZE}\n${m.fragmentShader}`; m.uniforms.uHaze = air.haze; m.uniforms.uEnd = air.end
    // Waves must not read past the edge of the reflection: that gives stripes. Near the eye they move the reflection less, or a bank comes loose from its picture.
    swap('vec3 reflectionSample =', 'vec2 mv = mirrorCoord.xy / mirrorCoord.w; distortion *= min(1., 1. / (14. * invDistance)) * smoothstep(0., .07, min(min(mv.x, 1. - mv.x), min(mv.y, 1. - mv.y)));\nvec3 reflectionSample =')
    lively(m)
    water.rotation.x = -Math.PI / 2; water.position.y = WATER
    const mirror = water.onBeforeRender
    // While the camera stands still, the waves move but the reflection can stay for some frames. While it goes slowly, each second frame is enough. In a frame with new shadows it waits, so that no frame has both.
    const seen = new THREE.Matrix4()
    let age = 0
    water.onBeforeRender = (...a) => {
      const now = (a[2] as THREE.Camera).matrixWorld, moved = now.elements.reduce((n, v, i) => Math.max(n, Math.abs(v - seen.elements[i]!) * (i < 12 ? 4 : 1)), 0), wait = this.#whole && moved >= 1e-4 ? 1 : mirrorWait(moved, this.#shore) // a turn counts more than a step
      if (++age < wait + (wait > 1 && this.shadows && !this.#whole ? 1 : 0) || !this.#mirrors) return
      age = 0
      seen.copy(now)
      // The mirror has the land to 25 cm below the water too, or a wave shows sky between a bank and its picture. Only the land, or a stone in the water shows its wet part. Not deeper: there hang the borders of the pieces of land, and they are straight bars in the lake.
      const scene = a[1] as THREE.Scene, first = scene.onBeforeRender, deep = Math.min(0.25, Math.max(0, now.elements[13]! - WATER) / 2) // the cut must stay in front of a camera that is near the water
      scene.onBeforeRender = (_r, _s, c) => { const e = c.projectionMatrix.elements; this.#dip.value.set(deep, Math.hypot(e[2]!, e[6]!, e[10]! - 1)) }
      this.trees.pass.mirror = true
      try { mirror.apply(water, a) } finally { this.#dip.value.set(0, 0); this.trees.pass.mirror = false; scene.onBeforeRender = first }
    }
    this.root.add(water)
  }

  /** all: this picture must be right at once. */
  update(t: number, camera: THREE.Camera, all = false) {
    const { x, z } = camera.position
    air.time.value = t; air.eye.value.copy(camera.position)
    this.land.update(x, z, all)
    const c = terrain().cavesNear(x, z, 120).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]
    air.cave.value.set(c?.x ?? 1e6, c?.z ?? 0, (c?.y ?? 0) + 1.85)
    const water = this.#water
    ;(water.material as THREE.ShaderMaterial).uniforms.time!.value = t * 0.12
    water.position.x = x; water.position.z = z
    const bare = this.old.clear(this.made.bare); this.cover.clear(this.deposits.root.visible ? this.deposits.clear(bare) : bare)
    this.trees.update(camera, this.land, all)
    this.rocks.update(camera, this.land)
    this.#fruit(x, z)
    this.cover.update(camera, all)
    water.visible = this.#wet(camera)
    this.#whole = all; this.#mirrors = all || (water.visible && this.#open(camera))
  }
  /** The shadows are drawn again in this frame. */
  shadows = false
  #whole = false
  #mirrors = true
  #lastOpen = [0, 0] as [number, number]
  /** Does a hill hide all the water? Then nobody sees what it mirrors. The ground counts 40 cm lower than it is, because far ground is drawn with fewer points. */
  #open(camera: THREE.Camera) {
    const { x, y, z } = camera.position, far = 62 + 2 * Math.max(0, y - 5)
    const free = (a: number, b: number) => { const dx = a - x, dz = b - z, n = Math.ceil(Math.hypot(dx, dz) / 2); for (let i = 1; i < n; i++) { const k = i / n; if (ground(x + dx * k, z + dz * k) - 0.4 > y + (WATER - y) * k) return false } return true }
    const sees = ([a, b]: [number, number]) => { this.#ball.center.set(a, WATER, b); return this.#view.intersectsSphere(this.#ball) && (free(a, b) || free(a - 3, b - 3) || free(a + 3, b - 3) || free(a - 3, b + 3) || free(a + 3, b + 3)) }
    if (sees(this.#lastOpen) && Math.hypot(this.#lastOpen[0] - x, this.#lastOpen[1] - z) < far) return true // mostly the same as in the last frame
    for (const w of this.land.water(x, z, far)) if (sees(w)) { this.#lastOpen = w; return true }
    return false
  }
  /** Can the water show a thing at this point? Only when there is water between it and the camera. */
  reflects(x: number, z: number, camera: THREE.Camera) {
    const c = camera.position, dx = c.x - x, dz = c.z - z, long = dx * dx + dz * dz || 1
    for (const [a, b] of this.land.water(x, z, Math.sqrt(long) + 7)) { const k = Math.min(1, Math.max(0, ((a - x) * dx + (b - z) * dz) / long)); if (Math.hypot(a - x - dx * k, b - z - dz * k) < 7) return true }
    return false
  }
  #ripe = 1
  #greats = ''
  #fruit(x: number, z: number) {
    const list = this.trees.greats.slice(0, 4).filter(t => Math.hypot(t.x - x, t.z - z) < 55), key = list.map(t => t.x).join()
    if (key === this.#greats) return
    this.#greats = key
    let n = 0
    for (const t of list) { const { rnd, rr } = numbers(1 + Math.floor(terrain().chance(Math.round(t.x * 100), Math.round(t.z * 100), 400) * 2e9)), y = ground(t.x, t.z), k = t.size / 2.9; for (let i = 0; i < Math.round(FRUIT * this.#ripe); i++) { const a = rnd() * 6.283, r = rr(1.7, 3.9) * k; this.#red.setMatrixAt(n++, M.compose(P.set(t.x + Math.cos(a) * r, y + rr(4.6, 7) * k, t.z + Math.sin(a) * r), Q.setFromAxisAngle(UP, a), S.setScalar(1.7))) } }
    this.#red.count = n; this.#red.visible = n > 0; this.#red.instanceMatrix.needsUpdate = true
  }

  /** Is there water to see from here? If not, there is no reflection to draw. */
  #wet(camera: THREE.Camera) {
    this.#view.setFromProjectionMatrix(M.multiplyMatrices((camera as THREE.PerspectiveCamera).projectionMatrix, camera.matrixWorldInverse))
    const { x, y, z } = camera.position, far = 62 + 2 * Math.max(0, y - 5)
    this.#shore = Infinity
    for (const w of this.land.water(x, z, far)) { const d = Math.hypot(w[0] - x, w[1] - z, y - WATER); if (d >= Math.min(far, this.#shore)) continue; this.#ball.center.set(w[0], WATER, w[1]); if (this.#view.intersectsSphere(this.#ball)) { this.#shore = d; if (d < 14) return true } }
    if (this.#shore < far) return true
    return false
  }
  #view = new THREE.Frustum()
  #shore = Infinity // how far the nearest water is that one can see
  #ball = new THREE.Sphere(new THREE.Vector3(), 4.4)

  #surface?: THREE.ShaderMaterial
  /** The same water for a small surface that stands higher, for example behind a dam. It has no mirror of its own: each point shows what the big water shows at the same point of the picture. */
  get surface(): THREE.Material {
    if (this.#surface) return this.#surface
    const m = this.#water.material as THREE.ShaderMaterial, had = 'mirrorCoord = textureMatrix * mirrorCoord;'
    if (!m.vertexShader.includes(had)) throw new Error(`Water has changed: ${had}`)
    return (this.#surface = new THREE.ShaderMaterial({
      uniforms: m.uniforms, lights: m.lights, fog: m.fog, transparent: true, side: THREE.DoubleSide, fragmentShader: m.fragmentShader,
      vertexShader: m.vertexShader.replace(had, `float up_ = max(.02, cameraPosition.y - worldPosition.y); mirrorCoord = textureMatrix * vec4(cameraPosition * up_ + (worldPosition.xyz - cameraPosition) * (cameraPosition.y - (${WATER.toFixed(3)})), up_);`),
    }))
  }

  /** A fruit for the paw. */
  fruit() { return new THREE.Mesh(this.#red.geometry, this.#red.material) }
}
