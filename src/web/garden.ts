import * as THREE from 'three'
import { Water } from 'three/addons/objects/Water.js'
import { Made } from './made.ts'
import { Cover } from './cover.ts'
import { GRAIN, type Pieces } from './pieces.ts'
import { Rocks } from './rocks.ts'
import { Sources } from './sources.ts'
import { Trees } from './trees.ts'
import type { Year } from '../shared/seasons.ts'
import { ground, numbers, WATER } from '../shared/land.ts'
import { terrain } from '../shared/terrain.ts'

/** reach: how many metres of land there are round the camera. */
export type Quality = { grass: number; flowers: number; shadow: number; mirror: number; reach: number }

/** Shared by all materials here: the time, and the direction and colour of the light in the haze. */
export const air = { time: { value: 0 }, to: { value: new THREE.Vector3(0, 0.2, -1) }, glow: { value: new THREE.Color() }, haze: { value: new THREE.Color() }, year: { value: new THREE.Vector4() }, small: { value: new THREE.Vector4(1e6, 0, 1e6, 0) }, kinds: { value: null as THREE.Texture | null }, cave: { value: new THREE.Vector3(1e6, 0, 0) }, eye: { value: new THREE.Vector3() },
  roofs: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, caps: { value: Array.from({ length: 4 }, () => new THREE.Vector4(-99, 0, 0, 0)) } } // haze: its colour. The fog colour of three.js is made for the screen, and these shaders need light. year: yellow leaves, snow, wind. small: two spots where the grass lies down, x and z. kinds: which kind of land it is round the camera, see cover.ts. cave: the nearest one, and the height under its roof. eye: the camera, also while the water is drawn. roofs: x, z and the direction of what he built, caps: its height, how much of each side is done, and 1 for a shelter
/** How much of a roof is over a point, 0 to 1: one that he made, or the cave. For the rain, the snow and the falling leaves. */
export const UNDER = `uniform vec4 uRoofs[4],uCaps[4];uniform vec3 uCave;float under(vec3 p,float e){float u=0.;for(int i=0;i<4;i++){vec4 r=uRoofs[i],c=uCaps[i];if(c.x<-50.)continue;
  vec2 q=p.xz-r.xy;q=vec2(q.x*r.z-q.y*r.w,q.x*r.w+q.y*r.z);
  u=max(u,c.w<.5?step(abs(q.x),2.2)*step(abs(q.y),2.05)*step(p.y,c.x+3.06+e-abs(q.x)*.72)*(q.x<0.?c.y:c.z):step(abs(q.x),1.05)*step(-1.,q.y)*step(q.y,.5)*step(p.y,c.x+.02+e+(min(q.y,.35)+1.05)*.9)*c.y);}
  return max(u,(1.-smoothstep(1.6,2.4,distance(p.xz,uCave.xy)))*step(p.y,uCave.z+2.*e));}`
export const underAir = { uRoofs: air.roofs, uCaps: air.caps, uCave: air.cave }
/** Layer 1 is not drawn in the reflection. */
export const NO_MIRROR = 1

const loading: Promise<unknown>[] = []
export const loaded = () => Promise.all(loading)
// Unpacked beside the window: else the first frame that needs a picture waits for it.
export function image(name: string, color = true) {
  const t = new THREE.Texture()
  Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4, flipY: false })
  if (color) t.colorSpace = THREE.SRGBColorSpace
  loading.push(new THREE.ImageBitmapLoader().setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).loadAsync(`garden/${name}.webp`).then(i => { t.image = i; t.needsUpdate = true }))
  return t
}

type Extra = { through?: number; leafy?: 1; vhead?: string; vbody?: string; head?: string; body?: string; uniforms?: Record<string, THREE.IUniform>; normal?: string }
/** Snow on what looks up, in patches first. Not under a roof of his, and not in the water. */
const SNOW = `if(uYear.y>0.){vec3 wp=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz;float in_=under(wp,0.);
  float sn=.5+.22*sin(wp.x*1.7+sin(wp.z*1.3)*1.6)+.18*sin(wp.z*2.9-wp.x*1.1)+.1*sin(wp.x*7.+wp.z*5.);
  float up=inverseTransformDirection(normal,viewMatrix).y;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.85,.93),smoothstep(0.,.3,uYear.y*1.3-sn)*smoothstep(.3,.75,up)*(1.-in_)*smoothstep(-.5,-.4,wp.y)*.95);}`
/** Leaves turn yellow, orange and red, each branch at its own time. */
export const FALL = `if(uYear.x>0.){float fn=.5+.3*sin(vLeaf.x*1.9+sin(vLeaf.z*1.4)*2.)+.2*sin(vLeaf.y*2.6+vLeaf.z*1.7),fk=smoothstep(0.,.35,uYear.x*1.35-fn),fl=dot(diffuseColor.rgb,vec3(.3,.6,.1));
  vec3 fc=fn<.5?mix(vec3(1.5,.95,.12),vec3(1.7,.62,.08),fn*2.):mix(vec3(1.7,.62,.08),vec3(1.25,.22,.07),fn*2.-1.);diffuseColor.rgb=mix(diffuseColor.rgb,fl*fc*1.25,fk);}`
/** A material with haze that glows towards the sun, and light that comes through leaves. */
export function material(p: THREE.MeshStandardMaterialParameters, o: Extra = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, ...p })
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTo: air.to, uGlow: air.glow, uHaze: air.haze, uTime: air.time, uYear: air.year }, underAir, o.uniforms)
    s.vertexShader = `uniform float uTime;uniform vec4 uYear;${o.leafy ? 'varying vec3 vLeaf;' : ''}${o.vhead ?? ''}\n` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.leafy ? 'vLeaf=(instanceMatrix*vec4(position,1.)).xyz;' : ''}${o.vbody ?? ''}`)
    s.fragmentShader = `uniform vec3 uTo,uGlow,uHaze;uniform vec4 uYear;${UNDER}${o.leafy ? 'varying vec3 vLeaf;' : ''}${o.head ?? ''}\n` + s.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>\n${o.body ?? ''}${o.leafy ? FALL : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.normal ?? ''}${SNOW}`)
      .replace('#include <opaque_fragment>', `float toSun=max(dot(normalize((vec4(-vViewPosition,0.)*viewMatrix).xyz),uTo),0.);
        outgoingLight+=diffuseColor.rgb*mix(uGlow,vec3(.75,1.,.4)*dot(uGlow,vec3(.33)),.6)*${(o.through ?? 0).toFixed(2)}*(.25+pow(toSun,3.));
        #include <opaque_fragment>`)
      .replace('#include <tonemapping_fragment>', `gl_FragColor.rgb=mix(gl_FragColor.rgb,uHaze,1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth));
        gl_FragColor.rgb+=uGlow*(1.-exp(-vFogDepth*.016))*pow(toSun,5.)*.3;
        #include <tonemapping_fragment>`)
      .replace('#include <fog_fragment>', '')
  }
  m.customProgramCacheKey = () => [o.through, o.leafy, o.vhead, o.vbody, o.head, o.body, o.normal].join('|')
  return m
}
export const tinted = (name: string, r: number, g: number, b: number) => material({ map: image(`${name}_d`), normalMap: image(`${name}_n`, false), color: new THREE.Color(r, g, b) })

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
export class Garden {
  root = new THREE.Group()
  made!: Made
  trees!: Trees
  cover!: Cover
  sources!: Sources
  land!: Pieces
  rocks!: Rocks
  #red!: THREE.InstancedMesh
  #water!: Water

  static async load(q: Quality, land: Pieces): Promise<Garden> {
    const file = await fetch('garden.bin')
    if (!file.ok) throw new Error(`garden.bin: ${file.status}`)
    const g = new Garden(unpack(await file.arrayBuffer()), q, land)
    await Promise.all(loading)
    return g
  }

  private constructor(models: Map<string, Piece[]>, q: Quality, land: Pieces) {
    const get = (n: string) => models.get(n)!
    const scan = (n: string, bright = 1, leafy = false) => material({ map: image(`${n}_d`), normalMap: image(`${n}_n`, false), color: new THREE.Color(bright, bright, bright), side: leafy ? THREE.DoubleSide : THREE.FrontSide, alphaTest: leafy ? 0.5 : 0, roughness: 0.8 }, { through: leafy ? 0.7 : 0 })
    this.land = land
    this.trees = new Trees(get, q)
    this.rocks = new Rocks([...get('rock_moss_set_01').map(p => ({ ...p, m: 0 })), ...get('rock_moss_set_02').map(p => ({ ...p, m: 1 }))], [scan('rock_moss_set_01'), scan('rock_moss_set_02')])
    land.show(this.#ground(), this.trees)
    this.root.add(this.land.root, this.trees.root, this.rocks.root)

    // Fruit hangs in the great trees that are near: 44 in each.
    const fruit = get('food_pomegranate_01')[0]!, red = scan('food_pomegranate_01', 1.5)
    this.root.add(this.#red = new THREE.InstancedMesh(fruit.g, red, FRUIT * 4))
    this.#red.frustumCulled = false; this.#red.receiveShadow = true
    this.made = new Made(name => get(name).map(p => ({ g: p.g, m: scan(name, name === 'fern_02' ? 1.15 : 2, true) })))
    this.cover = new Cover(get, scan, q)
    this.sources = new Sources([fruit.g, red], [get('fern_02')[0]!.g, scan('fern_02', 1.6, true)])
    this.root.add(this.made.root, this.cover.root, this.sources.root)
    this.#pond(q.mirror, land.reach * 0.96)
  }

  /** The material of the ground: each kind of land has its own colours, and at the water lie small stones. */
  #ground() {
    return material({ map: image('leafy_grass_d'), normalMap: image('leafy_grass_n', false) }, {
      uniforms: { uBed: { value: image('river_small_rocks_d') }, uRock: { value: image('grey_plaster_d') } },
      vhead: 'attribute vec4 aK,aL;varying vec4 vK,vL;varying vec3 vW;', vbody: 'vW=(modelMatrix*batchingMatrix*vec4(position,1.)).xyz;vK=aK;vL=aL;', head: 'varying vec4 vK,vL;varying vec3 vW;uniform sampler2D uBed,uRock;',
      // K: forest, stone, pines, meadow. L: berries, clay, and how dark it is under the trees.
      body: `vec2 w=vW.xz*${GRAIN};float n=.5+.25*sin(vW.x*.5+sin(vW.z*.37)*2.)+.25*sin(vW.z*.61-vW.x*.23);
        vec3 a=mix(texture2D(map,w).rgb,texture2D(map,w.yx*.37+.3).rgb,.45);float l=dot(a,vec3(.3,.6,.1));
        a=mix(a,l*mix(mix(vec3(.62,1.25,.20),vec3(1.05,1.30,.28),n),mix(vec3(1.1,1.,.26),vec3(1.5,1.12,.4),n),uYear.x*.7),.82)*mix(.7,1.15,n);
        vec4 K=vK,L=vL;vec3 rock=texture2D(uRock,w*.6).rgb;float m1=.5+.5*sin(vW.x*1.9+sin(vW.z*2.3)*1.4)*sin(vW.z*1.7-vW.x*.6),fine=l*3.;
        a=mix(a,mix(vec3(.13,.075,.03),vec3(.09,.13,.025),m1*.7)*(.55+fine),K.x*.8);a=mix(a,mix(vec3(.21,.115,.05),vec3(.12,.12,.035),m1*.45)*(.55+fine),K.z*.85);
        a=mix(a,mix(rock*vec3(.5,.49,.45),a,.1+.45*m1),K.y*smoothstep(.15,.5,K.y+.25*m1));a=mix(a,vec3(.33,.30,.09)*(.5+fine),K.w*.4);a=mix(a,vec3(.31,.128,.06)*(.65+.7*fine),L.y*smoothstep(.35,.75,L.y*.75+.35*m1));
        a=mix(a,vec3(.125,.1,.07)*(.6+fine),1.-smoothstep(1.4,2.5,distance(vW.xz,uCave.xy))); // dry earth in the cave
        float up2=normalize(cross(dFdx(vW),dFdy(vW))).y;a=mix(a,mix(vec3(.2,.13,.07),rock*.4,K.y)*(.6+fine),smoothstep(.82,.6,abs(up2))*smoothstep(-.4,.1,vW.y)*.85);
        a*=1.-L.z*.5*smoothstep(22.,45.,vFogDepth); // near the camera the trees have real shadows
        float dry=smoothstep(-.62,-.38,vW.y+(n-.5)*.2);diffuseColor.rgb=mix(texture2D(uBed,w).rgb*.6,a,dry)*mix(1.,.55,1.-smoothstep(-.5,-.2,vW.y));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03,.06,.06)+uHaze*.22,smoothstep(45.,60.,vFogDepth)*smoothstep(${(WATER + 0.02).toFixed(2)},${(WATER - 0.03).toFixed(2)},vW.y)); // far water, where no reflection is drawn`,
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
    const c = document.createElement('canvas'), W = 256
    c.width = c.height = W
    const x = c.getContext('2d')!, d = x.createImageData(W, W), waves = [[3, 5, 1], [7, -4, 0.6], [-9, 8, 0.45], [13, 11, 0.3], [-17, 6, 0.22]] as const
    const wave = (u: number, v: number) => waves.reduce((s, [a, b, h], i) => s + h * Math.sin((u * a + v * b) * 6.2832 + i * 2 + Math.sin(v * 12.566 + i)), 0)
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const e = 1 / W, u = i / W, v = j / W; d.data.set([128 + (wave(u + e, v) - wave(u - e, v)) * 160, 128 + (wave(u, v + e) - wave(u, v - e)) * 160, 255, 255], (j * W + i) * 4) }
    x.putImageData(d, 0, 0)
    const normals = new THREE.CanvasTexture(c)
    normals.wrapS = normals.wrapT = THREE.RepeatWrapping
    const water = this.#water = new Water(new THREE.CircleGeometry(wide, 48), { textureWidth: size, textureHeight: Math.round(size * 0.66), waterNormals: normals, sunColor: 0, waterColor: 0x0b2a26, distortionScale: 0.35, fog: true, alpha: 0.9, clipBias: 0.15 }) // clipBias: the mirror has the banks to a little below the water too, or a wave shows sky between a bank and its picture
    const m = water.material as THREE.ShaderMaterial, swap = (a: string, b: string) => { if (!m.fragmentShader.includes(a)) throw new Error(`Water has changed: ${a}`); m.fragmentShader = m.fragmentShader.replace(a, b) }
    m.transparent = true
    swap('vec3 outgoingLight = albedo;', 'vec3 outgoingLight = mix(waterColor, reflectionSample, clamp(.3 + reflectance * 1.6, 0., .95));')
    // The haze comes before the colours are made for the screen, as on the ground.
    swap('#include <tonemapping_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, 1. - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth));\n#include <tonemapping_fragment>')
    swap('#include <fog_fragment>', '')
    m.fragmentShader = `uniform vec3 uHaze;\n${m.fragmentShader}`; m.uniforms.uHaze = air.haze
    // Waves must not read past the edge of the reflection: that gives stripes. Near the eye they move the reflection less, or a bank comes loose from its picture.
    swap('vec3 reflectionSample =', 'vec2 mv = mirrorCoord.xy / mirrorCoord.w; distortion *= min(1., 1. / (14. * invDistance)) * smoothstep(0., .07, min(min(mv.x, 1. - mv.x), min(mv.y, 1. - mv.y)));\nvec3 reflectionSample =')
    water.rotation.x = -Math.PI / 2; water.position.y = WATER
    const mirror = water.onBeforeRender
    // While the camera stands still, the waves move but the reflection can stay for some frames.
    const seen = new THREE.Matrix4()
    let age = 0
    water.onBeforeRender = (...a) => {
      const now = (a[2] as THREE.Camera).matrixWorld, still = now.elements.every((v, i) => Math.abs(v - seen.elements[i]!) < 1e-4)
      if (still && ++age < 6) return
      age = 0
      seen.copy(now)
      this.trees.pass.mirror = true
      try { mirror.apply(water, a) } finally { this.trees.pass.mirror = false }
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
    this.cover.clear(this.made.bare)
    this.trees.update(camera, this.land)
    this.rocks.update(camera, this.land)
    this.#fruit(x, z)
    this.cover.update(camera, all)
    water.visible = this.#wet(camera)
  }
  #ripe = 1
  #greats = ''
  #fruit(x: number, z: number) {
    const list = this.trees.greats.slice(0, 4), key = list.map(t => t.x).join()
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
    for (const w of this.land.water(x, z, far)) { this.#ball.center.set(w[0], WATER, w[1]); if (this.#ball.center.distanceTo(camera.position) < far && this.#view.intersectsSphere(this.#ball)) return true }
    return false
  }
  #view = new THREE.Frustum()
  #ball = new THREE.Sphere(new THREE.Vector3(), 4.4)

  /** A fruit for the paw. */
  fruit() { return new THREE.Mesh(this.#red.geometry, this.#red.material) }
}
