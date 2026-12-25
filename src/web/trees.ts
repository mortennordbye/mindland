import * as THREE from 'three'
import { ground, numbers, WATER } from '../shared/land.ts'
import { terrain, type Tree } from '../shared/terrain.ts'
import type { Year } from '../shared/seasons.ts'
import { air, FALL, image, material, NO_MIRROR, SOFT, softly, tinted, type Piece, type Quality } from './garden.ts'
import type { Loaded, Pieces } from './pieces.ts'
import type { Lean } from './felling.ts'
import { share, type Felled } from '../shared/felled.ts'

/**
 * All trees. Near the camera a tree has most of its leaves, further away a part of them, and far away it is one flat picture of itself.
 * The pictures are made from the same models when the page opens, and again when the season changes the leaves.
 */
const NEAR = 13, MIDDLE = 30, SHADE = 32, VIEWS = 8, CELL = 256
/** 'ever' is an olive tree that keeps its leaves: one in eight. */
type Name = 'olive' | 'far' | 'pine' | 'ever'
const NAMES: Name[] = ['far', 'olive', 'pine', 'ever']
/** Middle and size of the picture of each model, at size 1. */
const FRAME: Record<Name, { y: number; r: number }> = { far: { y: 9.6, r: 13.4 }, olive: { y: 2.5, r: 2.75 }, pine: { y: 0.5, r: 0.56 }, ever: { y: 2.5, r: 2.75 } }
const REACH: Record<Name, number> = { far: 1, olive: 0.8, ever: 0.8, pine: 1.35 }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), NOTHING = new THREE.Matrix4().makeScale(0, 0, 0)
type Stand = { x: number; y: number; z: number; s: number; turn: number; name: Name; great: boolean; lean?: Lean }
/** How wide it is for its height: no two trees have the same form. */
const wide = (t: Stand) => 0.88 + 0.26 * (Math.abs(t.x * 3.7 + t.z * 5.9) % 1)
/** Its tone comes from its form, which stays the same while it falls and lies. OWN below has the same sum. */
export const own = (wide: number) => 0.5 + 0.5 * Math.sin(wide * 154)
/** The lowest ground round the trunk: on a slope no root hangs in the air. */
const foot = (t: Tree) => { const r = t.model === 'pine' ? 0.25 : t.model === 'far' ? 0.7 * t.size : 0.42 * t.size; return Math.min(ground(t.x, t.z), ground(t.x + r, t.z), ground(t.x - r, t.z), ground(t.x, t.z + r), ground(t.x, t.z - r)) }
const at = (t: Tree): Stand => ({ x: t.x, y: foot(t) - 0.12, z: t.z, s: t.size, turn: t.turn, name: t.model === 'great' ? 'olive' : t.model === 'olive' && terrain().chance(Math.round(t.x * 100), Math.round(t.z * 100), 401) < 0.125 ? 'ever' : t.model, great: t.model === 'great' })
/** Where the flat picture of a tree stands. One that falls has none: a flat picture cannot lie down. */
const picture = (t: Stand) => { const f = FRAME[t.name]; return t.lean || !t.s ? NOTHING : M.compose(P.set(t.x, t.y + f.y * t.s, t.z), Q.identity(), S.set(f.r * t.s * wide(t), f.r * t.s, f.r * t.s * wide(t))) }
/** So many trees of each model can stand near the camera. */
const MOST: Record<Name, number> = { far: 90, olive: 130, pine: 460, ever: 40 }, GREAT = 40
const AXIS = new THREE.Vector3(), LEANS = new THREE.Quaternion()
const matrix = (t: Stand) => {
  M.compose(P.set(t.x, t.y, t.z), Q.setFromAxisAngle(UP, t.turn), S.set(t.s * wide(t), t.s, t.s * wide(t)))
  if (!t.lean) return M
  const { way, lean, up, out } = t.lean
  return M.compose(P.set(t.x + Math.sin(way) * out, t.y + up, t.z + Math.cos(way) * out), Q.premultiply(LEANS.setFromAxisAngle(AXIS.set(Math.cos(way), 0, -Math.sin(way)), lean)), S)
}
/** Its own mark in the lists of what is drawn: it changes while it falls. */
const mark = (t: Stand) => (t.lean ? `${t.x}/${t.lean.lean.toFixed(4)}/${t.lean.up.toFixed(3)}` : t.s === 0 ? '' : `${t.x}*${t.s}`)

/** A branch of a pine, painted: twigs with smaller twigs, all with fine needles. Under the needles is their shadow, so that a branch that is far away does not get holes. */
function twig() {
  const c = document.createElement('canvas'), W = 512
  c.width = c.height = W
  const x = c.getContext('2d')!, { rnd, rr } = numbers(31), line = (x0: number, y0: number, a: number, l: number) => { x.beginPath(); x.moveTo(x0, y0); x.lineTo(x0 + Math.cos(a) * l, y0 + Math.sin(a) * l); x.stroke() }
  x.lineCap = 'round'
  const all: [number, number, number, number][] = [] // x, y, direction, metres in dots
  const branch = (x0: number, y0: number, a: number, l: number, deep: number) => {
    all.push([x0, y0, a, l])
    if (deep) for (let i = 0, n = Math.round(l / (deep === 2 ? 44 : 17)); i < n; i++) { const k = 0.14 + (0.8 * i) / n; for (const e of [-1, 1]) if (rnd() < 0.9) branch(x0 + Math.cos(a) * l * k, y0 + Math.sin(a) * l * k, a + e * rr(0.55, 0.85), deep === 2 ? 225 * (1 - k * 0.8) * rr(0.72, 1.12) : Math.min(40, l * (1 - k) * 0.42) * rr(0.7, 1.2), deep - 1) }
  }
  branch(256, 506, -Math.PI / 2, 480, 2)
  x.strokeStyle = 'hsl(98 34% 13%)'; x.lineWidth = 9; for (const [a, b, c, l] of all) line(a, b, c, l)
  x.strokeStyle = '#4a3726'; for (const [a, b, c, l] of all) { x.lineWidth = l > 300 ? 6 : l > 70 ? 3.4 : 2; line(a, b, c, l) }
  for (const [a, b, c, l] of all) for (let i = 0, n = l * 0.62; i < n; i++) { const k = i / n, e = i % 2 ? 1 : -1; x.strokeStyle = `hsl(${rr(74, 112)} ${rr(24, 40)}% ${rr(14, 33) + 10 * k}%)`; x.lineWidth = rr(1.3, 2.3); line(a + Math.cos(c) * l * k, b + Math.sin(c) * l * k, c + e * rr(0.45, 1), rr(9, 16) * (1 - 0.3 * k)) }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return t
}
/** A pine of 1 m. The branches are painted cards that hang a little. */
function pine(): Piece[] {
  const { rnd, rr } = numbers(77), p: number[] = [], n: number[] = [], uv: number[] = [], trunk = new THREE.CylinderGeometry(0.004, 0.022, 1.02, 8, 5).translate(0, 0.49, 0)
  for (let i = 0, u = trunk.attributes.uv!; i < u.count; i++) u.setXY(i, u.getX(i), u.getY(i) * 5)
  const LEVELS = 15
  for (let i = 0; i < LEVELS; i++) {
    const k = i / (LEVELS - 1), y = 0.25 + 0.71 * k ** 0.92, long = (0.225 * (1 - k) ** 0.8 + 0.022) * rr(0.9, 1.1), many = i > LEVELS - 4 ? 5 : 7, start = rnd() * 6.283
    for (let j = 0; j < many; j++) {
      const a = start + (j / many) * 6.283 + rr(-0.2, 0.2), l = long * rr(0.8, 1.15), w = l * 0.52, up = 0.28 + 0.7 * k, tilt = rr(-0.35, 0.35), c = Math.cos(a), s = Math.sin(a)
      const point = (t: number, side: number): [number, number, number] => { const out = l * t, h = y + out * up * 0.5 - l * 0.55 * t * t + side * w * tilt * 0.4; return [c * out - s * side * w, h, s * out + c * side * w] }
      const quad = (t0: number, t1: number) => { for (const [t, q] of [[t0, -1], [t0, 1], [t1, 1], [t0, -1], [t1, 1], [t1, -1]] as const) { const v = point(t, q); p.push(...v); const d = new THREE.Vector3(v[0] * 2.2, 0.16 + 0.1 * t, v[2] * 2.2).normalize(); n.push(d.x, d.y, d.z); uv.push((q + 1) / 2, t) } }
      quad(0, 0.55); quad(0.55, 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(Array.from({ length: p.length / 3 }, (_, i) => i))
  return [{ part: 'leaves', g, long: 1 }, { part: 'trunk', g: trunk, long: 1 }]
}

/** A tone for each tree: some are darker, some more yellow. The far picture of the tree has the same one. */
const TONE = 'vec3 tone(float k){return mix(vec3(.74,.86,.90),vec3(1.20,1.10,.84),k);}'
const OWN = { vhead: 'varying float vOwn;', vbody: 'vOwn=.5+.5*sin(154.*length(instanceMatrix[0].xyz)/length(instanceMatrix[1].xyz));', head: `varying float vOwn;${TONE}`, body: 'diffuseColor.rgb*=tone(vOwn);' }
/** Bark that is dark and mossy at the foot, on one side higher than on the other. The height goes along the trunk, so that a tree that lies has the moss at its foot too. */
const trunk = (name: string, r: number, g: number, b: number, much = 1) => material({ map: image(`${name}_d`), normalMap: image(`${name}_n`, false), color: new THREE.Color(r, g, b) }, {
  vhead: 'varying vec3 vB;', vbody: 'vB=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));', uniforms: { uSoft: { value: softly() } }, head: `varying vec3 vB;${SOFT}`,
  body: `if(vB.y<3.2){vec2 r_=normalize(vB.xz+1e-4);float side_=.5+.5*dot(r_,vec2(-.6,-.8)),m_=soft(r_*2.6+vec2(0.,vB.y*2.3))*.6+soft(vB.xz*9.+vB.y*7.)*.4;
    float moss=smoothstep(.42,.62,m_+.42*side_-.10-vB.y*.17)*${much.toFixed(2)};diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.035,.055,.010),vec3(.115,.160,.030),m_)*(.6+1.6*diffuseColor.g),moss*.85);diffuseColor.rgb*=.42+.58*smoothstep(-.02,.55,vB.y);}`,
})

/** The first part of a geometry, on the same data. The leaves are in random order, so this is a thinner tree. */
function part(g: THREE.BufferGeometry, share: number) {
  const out = new THREE.BufferGeometry()
  for (const [k, a] of Object.entries(g.attributes)) out.setAttribute(k, a)
  out.setIndex(g.index)
  out.setDrawRange(0, Math.floor((g.index!.count * share) / 3) * 3)
  return out
}
/** Many copies of which each pass draws only the first ones: the picture, the reflection in the water, or the shadow. */
class Copies {
  mesh: THREE.InstancedMesh
  see = 0
  mirror = 0
  all = 0
  constructor(g: THREE.BufferGeometry, m: THREE.Material, most: number, pass: { mirror: boolean }, cast: boolean) {
    const a = (this.mesh = new THREE.InstancedMesh(g, m, most))
    a.frustumCulled = false; a.receiveShadow = true; a.castShadow = cast
    a.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    a.onBeforeRender = () => { a.count = pass.mirror ? this.mirror : this.see }
    a.onBeforeShadow = () => { a.count = this.all }
    a.onAfterRender = a.onAfterShadow = () => { a.count = Math.max(1, this.all) }
  }
  /** see: how many of the first ones are in the picture, mirror: in the reflection. */
  set(list: Stand[], see: number, mirror = list.length) {
    this.see = see; this.mirror = mirror; this.all = list.length
    list.forEach((t, i) => this.mesh.setMatrixAt(i, matrix(t)))
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.count = Math.max(1, list.length); this.mesh.visible = list.length > 0
  }
}

type Kind = { near: Copies[]; middle: Copies[]; key: string }
export class Trees {
  root = new THREE.Group()
  /** The reflection is being drawn. */
  readonly pass = { mirror: false }
  #kinds = new Map<Name, Kind>()
  #crowns: { g: THREE.BufferGeometry; full: number; bare: number; giant?: true }[] = []
  #giant: Copies[] = []
  #picture: THREE.Material
  #flat: THREE.InstancedMesh
  #places = new Map<Loaded, { from: number; n: number }>()
  #gaps: { from: number; n: number }[] = []
  #stands = new Map<Loaded, Stand[]>()
  /** The great trees near the camera, the nearest first. */
  greats: Tree[] = []
  #bakery: { scene: THREE.Scene; camera: THREE.OrthographicCamera; models: Map<Name, THREE.Group>; to: THREE.WebGLRenderTarget }
  #leaves = -1
  #frustum = new THREE.Frustum(); #ball = new THREE.Sphere()

  #trunks = new Map<Name, THREE.BufferGeometry>()
  /** The bark of one tree, to lay something on it: how far it is from the middle of the trunk to the side `turn`, so high over the ground, and `side` metres to the right. undefined: the trunk is not there. */
  bark(t: Tree): (turn: number, high: number, side: number) => number | undefined {
    const s = at(t), wood = new THREE.Mesh(this.#trunks.get(s.name)!, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), low = ground(t.x, t.z), out = new THREE.Vector3(), from = new THREE.Vector3()
    wood.matrixAutoUpdate = false; wood.matrix.copy(matrix(s)); wood.updateMatrixWorld(true)
    return (turn, high, side) => { out.set(Math.sin(turn), 0, Math.cos(turn)); ray.set(from.set(t.x + out.x * 3 + out.z * side, low + high, t.z + out.z * 3 - out.x * side), out.clone().negate()); const hit = ray.intersectObject(wood)[0]; return hit && 3 - hit.distance }
  }

  constructor(get: (n: string) => Piece[], q: Quality) {
    this.#reach = 0.7 + 0.3 * Math.min(1, q.grass / 34000)
    const leaves = (n: string, r: number, g: number, b: number, leafy?: 1, body = '') => material({ map: image(`${n}_d`), normalMap: image(`${n}_n`, false), color: new THREE.Color(r, g, b), side: THREE.DoubleSide, roughness: 0.6 }, { through: 0.9, ...OWN, body: body + OWN.body, ...(leafy && { leafy }) })
    const bark = { branches: tinted('life_branches', 1, 1, 1), trunk: trunk('life_trunk', 1, 1, 1) }, needles = material({ map: twig(), side: THREE.DoubleSide, alphaTest: 0.4, color: new THREE.Color(1.75, 1.55, 0.85) }, { dull: true, through: 0.35, ...OWN })
    const mats: Record<Name, Record<string, THREE.Material>> = {
      olive: { leaves: leaves('life_leaves', 1.35, 1.75, 0.6, 1), ...bark },
      far: { leaves: leaves('jac_leaves', 1.1, 1.6, 0.6, 1, 'if(max(sampledDiffuseColor.r,sampledDiffuseColor.g)<.014)discard;'), branches: tinted('jac_branches', 1, 1, 1, 'life_branches' /* the same bumps */), trunk: trunk('jac_trunk', 1, 1, 1) },
      ever: { leaves: leaves('life_leaves', 1.3, 1.6, 0.75), ...bark },
      pine: { leaves: needles, trunk: trunk('jac_trunk', 1.15, 0.85, 0.7, 0.45) },
    }
    const models: Record<Name, Piece[]> = { olive: get('olive'), ever: get('olive'), far: get('tree_far'), pine: pine() }
    for (const name of NAMES) this.#trunks.set(name, models[name].find(p => p.part === 'trunk')!.g)
    for (const name of NAMES) {
      const kind: Kind = { near: [], middle: [], key: '-' }
      for (const p of models[name]) {
        const leafy = p.part === 'leaves', green = name === 'pine', keep = green || name === 'ever'
        for (const [to, share] of [[kind.near, 0.85], [kind.middle, 0.32]] as const) {
          const g = leafy && !green ? part(p.g, share) : p.g, a = new Copies(g, mats[name][p.part]!, MOST[name], this.pass, to === kind.middle)
          if (leafy && !keep) this.#crowns.push({ g, full: g.drawRange.count, bare: 0 })
          if (to === kind.near) a.mesh.layers.set(NO_MIRROR)
          to.push(a); this.root.add(a.mesh)
        }
      }
      this.#kinds.set(name, kind)
    }
    // A great tree near the camera has a model of its own, with the crown of the smaller model inside.
    for (const p of get('life_tree')) {
      const g = p.part === 'leaves' ? part(p.g, 0.6) : p.g, a = new Copies(g, mats.olive[p.part]!, 3, this.pass, false)
      if (p.part === 'leaves') this.#crowns.push({ g, full: g.drawRange.count, bare: 0 })
      a.mesh.layers.set(NO_MIRROR)
      this.#giant.push(a); this.root.add(a.mesh)
    }

    // The pictures: 8 sides of each model, the colour in one and the direction of the surface in the other. The leaves are marked.
    const to = new THREE.WebGLRenderTarget(CELL * VIEWS, CELL * NAMES.length, { count: 2, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 }), scene = new THREE.Scene(), groups = new Map<Name, THREE.Group>()
    for (const t of to.textures) { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4 }
    for (const name of NAMES) {
      const g = new THREE.Group()
      for (const p of models[name]) {
        const from = mats[name][p.part] as THREE.MeshStandardMaterial, leafy = p.part === 'leaves', geo = leafy && name !== 'pine' ? part(p.g, 0.6) : p.g
        if (geo !== p.g && name !== 'ever') this.#crowns.push({ g: geo, full: geo.drawRange.count, bare: 0 })
        const m = new THREE.ShaderMaterial({
          glslVersion: THREE.GLSL3, side: from.side, uniforms: { map: { value: from.map }, tint: { value: from.color }, leaf: { value: leafy ? 1 : 0 }, cut: { value: from.alphaTest } },
          vertexShader: 'out vec2 vUv2;out vec3 vN;void main(){vUv2=uv;vN=normalize(mat3(modelViewMatrix)*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
          fragmentShader: 'precision highp float;in vec2 vUv2;in vec3 vN;layout(location=0) out vec4 a;layout(location=1) out vec4 b;uniform sampler2D map;uniform vec3 tint;uniform float leaf,cut;void main(){vec4 c=texture(map,vUv2);if(c.a<cut||(leaf>.5&&max(c.r,c.g)<.014))discard;vec3 n=normalize(vN);if(n.z<0.)n=-n;a=vec4(sqrt(clamp(c.rgb*tint*.6,0.,1.)),1.);b=vec4(n*.5+.5,leaf);}',
        })
        g.add(new THREE.Mesh(geo, m))
      }
      groups.set(name, g); scene.add(g)
    }
    this.#bakery = { scene, camera: new THREE.OrthographicCamera(-1, 1, 1, -1, -40, 40), models: groups, to }

    // Far away a tree is a picture that turns to the camera. The shader leaves out the ones that are near enough to have leaves.
    const near = new THREE.Vector4(...NAMES.map(n => MIDDLE * REACH[n] * this.#reach))
    const m = material({ side: THREE.DoubleSide, alphaTest: 0.3 }, {
      dull: true, through: 0.45, uniforms: { uEye: air.eye, uNear: { value: near }, uColour: { value: to.textures[0] }, uShape: { value: to.textures[1] } },
      vhead: 'uniform vec3 uEye;uniform vec4 uNear;attribute vec4 aTree;varying vec2 vQ;varying vec4 vT;varying vec3 vLeaf;varying vec3 vSide,vOut;varying float vView;',
      vbody: `vec3 tp=instanceMatrix[3].xyz;vec3 td=cameraPosition-tp;float ta=atan(td.x,td.z);vSide=vec3(cos(ta),0.,-sin(ta));vOut=vec3(sin(ta),0.,cos(ta));vQ=uv;vT=aTree;vView=mod((ta-aTree.x)/6.2831853*${VIEWS}.,${VIEWS}.);
        float lean=clamp(td.y/max(length(td.xz),1.),0.,.9);transformed=vSide*position.x+(vec3(0.,1.,0.)-vOut*lean*.7)*position.y;if(distance(tp.xz,uEye.xz)<uNear[int(aTree.y+.5)])transformed*=0.;vLeaf=tp+transformed*length(instanceMatrix[0].xyz);`,
      head: 'varying vec2 vQ;varying vec4 vT;varying vec3 vLeaf;varying vec3 vSide,vOut;varying float vView;uniform sampler2D uColour,uShape;' + TONE,
      body: `float v0=floor(vView),vf=smoothstep(.2,.8,vView-v0);vec2 q0=(vec2(v0,vT.y)+clamp(vQ,.01,.99))/vec2(${VIEWS}.,${NAMES.length}.),q1=(vec2(mod(v0+1.,${VIEWS}.),vT.y)+clamp(vQ,.01,.99))/vec2(${VIEWS}.,${NAMES.length}.);
        vec4 c0=texture2D(uColour,q0),c1=texture2D(uColour,q1),tc=mix(c0,c1,vf),ts=mix(texture2D(uShape,q0),texture2D(uShape,q1),vf);diffuseColor.a=tc.a;tc.rgb/=max(tc.a,.05);ts/=max(tc.a,.05);
        diffuseColor.rgb=tc.rgb*tc.rgb/.6*mix(vec3(1.),tone(vT.w),clamp(ts.a,0.,1.));vec3 plain=diffuseColor.rgb;${FALL}diffuseColor.rgb=mix(plain,diffuseColor.rgb,clamp(ts.a,0.,1.)*vT.z);`,
      normal: 'vec3 tn=ts.xyz*2.-1.;normal=normalize((viewMatrix*vec4(vSide*tn.x+vec3(0.,1.,0.)*tn.y+vOut*tn.z,0.)).xyz);',
    })
    m.alphaToCoverage = true
    this.#picture = m
    this.#flat = this.#flats(4000)
  }

  /** A piece of land came into the picture: its trees as far pictures. */
  add(l: Loaded) {
    const list = l.piece.trees.map(t => this.#now(at(t))), n = list.length
    this.#stands.set(l, list)
    if (!n) return
    const k = this.#gaps.findIndex(o => o.n >= n), gap = this.#gaps[k], from = gap ? gap.from : this.#flat.count
    if (gap) { this.#gaps.splice(k, 1); if (gap.n > n) this.#gaps.push({ from: from + n, n: gap.n - n }) } else { if (from + n > this.#flat.instanceMatrix.count) this.#flat = this.#flats(2 * (from + n), this.#flat); this.#flat.count = from + n }
    const info = this.#flat.geometry.attributes.aTree as THREE.InstancedBufferAttribute
    list.forEach((t, i) => {
      this.#flat.setMatrixAt(from + i, picture(t))
      info.setXYZW(from + i, t.turn, NAMES.indexOf(t.name), t.name === 'pine' || t.name === 'ever' ? 0 : 1, own(wide(t)))
    })
    this.#places.set(l, { from, n }); this.#send(from, n)
  }
  #felled = new Map<string, { f: Felled; key: string; lean?: Lean }>()
  /** A tree as it is at this moment: whole, falling, gone (0 m), or young. */
  #now(t: Stand): Stand { const o = this.#felled.get(`${t.x},${t.z}`); return !o ? t : o.lean ? { ...t, lean: o.lean } : { ...t, s: t.s * share(o.f) } }
  /** The trees that he cut down. how: the way in which one lies now, or nothing. Gives back if something is different in the picture. */
  fell(list: readonly Felled[], how: (f: Felled) => Lean | undefined): boolean {
    if (!list.length && !this.#felled.size) return false
    const was = this.#felled, news = new Set<string>()
    this.#felled = new Map(list.map(f => { const lean = how(f), key = lean ? `${lean.lean.toFixed(4)},${lean.up.toFixed(3)}` : `${f.up ?? 0}`, id = `${f.x},${f.z}`; if (was.get(id)?.key !== key) news.add(id); return [id, { f, key, ...(lean && { lean }) }] }))
    for (const id of was.keys()) if (!this.#felled.has(id)) news.add(id)
    if (!news.size) return false
    for (const [l, stands] of this.#stands) stands.forEach((t, i) => {
      if (!news.has(`${t.x},${t.z}`)) return
      const n = stands[i] = this.#now(at(l.piece.trees[i]!)), from = this.#places.get(l)!.from + i
      this.#flat.setMatrixAt(from, picture(n)); this.#send(from, 1)
    })
    return true
  }
  drop(l: Loaded) {
    this.#stands.delete(l)
    const had = this.#places.get(l)
    if (!had) return
    for (let i = 0; i < had.n; i++) this.#flat.setMatrixAt(had.from + i, NOTHING)
    this.#places.delete(l); this.#send(had.from, had.n)
    // Free parts that touch become one.
    const all = [...this.#gaps, had].sort((a, b) => a.from - b.from); this.#gaps = []
    for (const g of all) { const last = this.#gaps.at(-1); if (last && last.from + last.n === g.from) last.n += g.n; else this.#gaps.push(g) }
  }
  /** All far pictures are one thing for the graphics card. Each piece of land has a part of the list, and a part that is free is used again. */
  #flats(room: number, old?: THREE.InstancedMesh): THREE.InstancedMesh {
    const g = old?.geometry.clone() ?? new THREE.PlaneGeometry(2, 2), info = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4), m = new THREE.InstancedMesh(g, this.#picture, room)
    if (old) { info.array.set(old.geometry.attributes.aTree!.array); m.instanceMatrix.array.set(old.instanceMatrix.array); old.removeFromParent(); old.geometry.dispose(); old.dispose() }
    g.setAttribute('aTree', info)
    m.count = old?.count ?? 0; m.frustumCulled = false
    this.root.add(m)
    return m
  }
  #send(from: number, n: number) { for (const [a, size] of [[this.#flat.instanceMatrix, 16], [this.#flat.geometry.attributes.aTree as THREE.InstancedBufferAttribute, 4]] as const) { a.addUpdateRange(from * size, n * size); a.needsUpdate = true } }
  #reach: number // a phone and his eyes get the flat pictures sooner

  /** The leaves of the season. The far pictures are made again when they no longer fit. */
  season(y: Year, r: THREE.WebGLRenderer) {
    for (const c of this.#crowns) c.g.setDrawRange(0, Math.floor((c.full * Math.max(c.bare, y.leaves)) / 3) * 3)
    const step = Math.round(y.leaves * 12)
    if (step === this.#leaves) return
    this.#leaves = step
    const { scene, camera, models, to } = this.#bakery, was = r.getRenderTarget(), colour = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(), auto = r.autoClear, tone = r.toneMapping, shadows = r.shadowMap.needsUpdate
    r.setRenderTarget(to); r.setClearColor(0, 0); r.clear(); r.autoClear = false; r.toneMapping = THREE.NoToneMapping; r.shadowMap.needsUpdate = false
    NAMES.forEach((name, row) => {
      const { y, r: size } = FRAME[name]
      for (const [n, g] of models) g.visible = n === name
      Object.assign(camera, { left: -size, right: size, top: size, bottom: -size }); camera.updateProjectionMatrix()
      for (let v = 0; v < VIEWS; v++) {
        const a = (v / VIEWS) * Math.PI * 2
        camera.position.set(Math.sin(a), y + 0.18, Math.cos(a)); camera.lookAt(0, y, 0); camera.updateMatrixWorld()
        to.viewport.set(v * CELL, row * CELL, CELL, CELL); to.scissor.copy(to.viewport); to.scissorTest = true
        r.setRenderTarget(to); r.render(scene, camera)
      }
    })
    r.setRenderTarget(was); r.setClearColor(colour, alpha); r.autoClear = auto; r.toneMapping = tone; r.shadowMap.needsUpdate = shadows
  }

  /** Which trees are drawn in which way from here. */
  update(camera: THREE.Camera, land: Pieces, all = false) {
    this.#frustum.setFromProjectionMatrix(M.multiplyMatrices((camera as THREE.PerspectiveCamera).projectionMatrix, camera.matrixWorldInverse))
    const { x, z } = camera.position, far = (t: Stand) => Math.hypot(t.x - x, t.z - z), seen = (t: Stand, down = false) => { const f = FRAME[t.name], y = t.y + f.y * t.s; this.#ball.center.set(t.x, down ? 2 * WATER - y : y, t.z); this.#ball.radius = f.r * t.s; return this.#frustum.intersectsSphere(this.#ball) }
    // below: only in the reflection
    const by = Object.fromEntries(NAMES.map(n => [n, { near: [], middle: [], below: [], rest: [] }])) as unknown as Record<Name, Record<'near' | 'middle' | 'below' | 'rest', Stand[]>>, greats: Stand[] = []
    for (const l of land.near(x, z, GREAT + 2)) for (const t of this.#stands.get(l) ?? []) {
      if (!t.s) continue
      const d = far(t), more = REACH[t.name] * this.#reach, to = by[t.name]
      if (t.great && d < GREAT) greats.push(t)
      if (d >= Math.max(MIDDLE * more, SHADE)) continue
      if (d >= MIDDLE * more || !seen(t)) (all || seen(t, true) ? to.below : to.rest).push(t)
      else if (d < NEAR * more) to.near.push(t)
      else to.middle.push(t)
    }
    for (const [name, k] of this.#kinds) {
      const { near, middle, below, rest } = by[name], list = [...middle, ...near, ...below, ...rest].slice(0, MOST[name]), key = `${middle.length},${near.length},${below.length},${list.map(mark).join()}`
      if (key === k.key) continue
      k.key = key
      near.length = Math.min(near.length, MOST[name])
      for (const c of k.near) c.set(near, near.length)
      for (const c of k.middle) c.set(list, Math.min(middle.length, list.length), Math.min(middle.length + near.length + below.length, list.length))
    }
    greats.sort((a, b) => far(a) - far(b))
    const key = greats.map(t => t.x).join()
    if (key === this.#key) return
    this.#key = key
    this.greats = greats.map(t => ({ model: 'great', x: t.x, z: t.z, size: t.s, turn: t.turn, trunk: 2.3 }))
    for (const c of this.#giant) c.set(greats.slice(0, 3), Math.min(3, greats.length))
  }
  #key = '-'
}
