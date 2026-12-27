import * as THREE from 'three'
import { ground, WATER } from '../shared/land.ts'
import { growing } from '../shared/grove.ts'
import { terrain, type Tree } from '../shared/terrain.ts'
import type { Year } from '../shared/seasons.ts'
import { air, FALL, image, material, NO_MIRROR, DOTS, PART, SOFT, softly, tinted, type Lines, type Piece, type Quality } from './air.ts'
import { SOFT as SOFT_LIGHT, twigs, WOODEN } from './twigs.ts'
import type { Loaded, Pieces } from './pieces.ts'
import { CUT, type Lean } from './felling.ts'
import { birch, bunches, oak, rowan, scots, snag, spruce, WHITE, whole, WOOD, type Shape } from './species.ts'
import { share, type Felled } from '../shared/felled.ts'

/**
 * All trees. Near the camera a tree has most of its leaves, further away a part of them, and far away it is one flat picture of itself.
 * From one form to the next the dots of the one go and those of the other come, in half a second, so nobody sees a moment when a tree changes, and a tree at rest is always clean.
 * The pictures are made from the same models when the page opens, and again when the season changes the leaves.
 */
const NEAR = 13, MIDDLE = 30, SHADE = 34, VIEWS = 8
/** 'ever' is an olive tree that keeps its leaves: one in eight. A needle tree is a spruce or a Scots pine. */
const NAMES = ['oak', 'oak2', 'olive', 'ever', 'spruce', 'spruce2', 'spruce3', 'scots', 'scots2', 'birch', 'birch2', 'sapling', 'rowan', 'snag'] as const
type Name = (typeof NAMES)[number]
/** The trees that the code makes. The others come from the file with the models. */
const MADE: Partial<Record<Name, (coarse: boolean) => Shape>> = {
  oak: c => oak(8, c), oak2: c => oak(9, c), spruce: c => spruce(1, c, 1.7), spruce2: c => spruce(2, c, 2.2), spruce3: c => spruce(4, c, 3.2, 0.8), scots: c => scots(5, c), scots2: c => scots(6, c),
  birch: c => birch(11, c), birch2: c => birch(12, c, { forks: true, limbs: 22 }), sapling: () => birch(19, false, { hang: 0.12, limbs: 13, thick: 0.008, leaf: 2 }), rowan: c => rowan(15, c), snag: () => snag(20, false),
}
/** The later trees, see grove.ts. No picture of them is made while none is in the land. */
const LATER: ReadonlySet<Name> = new Set(['birch', 'birch2', 'sapling', 'rowan', 'snag'])
/** Thin ones that have one form for all distances: one thing to draw. */
const ONE: ReadonlySet<Name> = new Set(['sapling', 'snag'])
/** For each group: middle, half of the height and half of the width of its picture at size 1, how much further than others it keeps its form, and for how many near the camera there is room at first. */
const OF = { oak: { y: 11.3, r: 12, w: 13, reach: 1.3, most: 60 }, olive: { y: 2.5, r: 2.75, w: 2.75, reach: 0.8, most: 130 }, spruce: { y: 0.49, r: 0.53, w: 0.25, reach: 1.35, most: 200 }, scots: { y: 0.49, r: 0.53, w: 0.34, reach: 1.35, most: 200 }, birch: { y: 0.49, r: 0.53, w: 0.34, reach: 1.1, most: 90 }, sapling: { y: 0.49, r: 0.53, w: 0.42, reach: 0.9, most: 90 }, rowan: { y: 0.49, r: 0.53, w: 0.42, reach: 0.9, most: 60 }, snag: { y: 0.49, r: 0.53, w: 0.24, reach: 1.1, most: 30 } }
const FRAME: Record<Name, (typeof OF)['oak']> = { oak: OF.oak, oak2: OF.oak, olive: OF.olive, ever: OF.olive, spruce: OF.spruce, spruce2: OF.spruce, spruce3: OF.spruce, scots: OF.scots, scots2: OF.scots, birch: OF.birch, birch2: OF.birch, sapling: OF.sapling, rowan: OF.rowan, snag: OF.snag }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), NOTHING = new THREE.Matrix4().makeScale(0, 0, 0)
/** These lose their leaves in winter. */
const turns = (n: Name) => n === 'oak' || n === 'oak2' || n === 'olive' || (LATER.has(n) && n !== 'snag')
/** A birch gets yellow and not red. */
const yellow = (n: Name) => n === 'birch' || n === 'birch2' || n === 'sapling'
type Stand = { x: number; y: number; z: number; s: number; turn: number; name: Name; great: boolean; lean?: Lean; here?: Here }
/** If a tree has its near form (1 or 0) for the place where the camera was and for the one where it is now, and the same for any form that is not a flat picture. */
type Here = [number, number, number, number]
/** How wide it is for its height: no two trees have the same form. */
const wide = (t: Stand) => 0.88 + 0.26 * (Math.abs(t.x * 3.7 + t.z * 5.9) % 1)
/** Its tone comes from its form, which stays the same while it falls and lies. OWN below has the same sum. */
export const own = (wide: number) => 0.5 + 0.5 * Math.sin(wide * 154)
/** The lowest ground round the trunk: on a slope no root hangs in the air. */
const foot = (t: Tree) => { const r = t.trunk < 0.4 || t.model === 'pine' ? Math.min(0.25, t.trunk) : t.model === 'far' ? 0.7 * t.size : 0.42 * t.size; return Math.min(ground(t.x, t.z), ground(t.x + r, t.z), ground(t.x - r, t.z), ground(t.x, t.z + r), ground(t.x, t.z - r)) }
/** Its place says which one of its kind it is. */
const nameOf = (t: Tree): Name => {
  const luck = terrain().chance(Math.round(t.x * 100), Math.round(t.z * 100), 401)
  if (t.model === 'birch') return t.size < 4 ? 'sapling' : luck < 0.5 ? 'birch' : 'birch2'
  if (t.model === 'rowan') return 'rowan'
  if (t.model === 'dead') return 'snag'
  if (t.model === 'pine' && t.size < 4) return 'spruce' // the young ones have branches down to the ground
  return t.model === 'great' ? 'olive' : t.model === 'olive' ? (luck < 0.125 ? 'ever' : 'olive') : t.model === 'far' ? (luck < 0.5 ? 'oak' : 'oak2') : luck < 0.17 ? 'scots' : luck < 0.34 ? 'scots2' : luck < 0.6 ? 'spruce' : luck < 0.84 ? 'spruce2' : 'spruce3'
}
const at = (t: Tree): Stand => ({ x: t.x, y: foot(t) - 0.12, z: t.z, s: t.size, turn: t.turn, name: nameOf(t), great: t.model === 'great' })
/** Where the flat picture of a tree stands. One that falls has none: a flat picture cannot lie down. */
const picture = (t: Stand) => { const f = FRAME[t.name]; return t.lean || !t.s ? NOTHING : M.compose(P.set(t.x, t.y + f.y * t.s, t.z), Q.identity(), S.set(f.w * t.s * wide(t), f.r * t.s, f.w * t.s * wide(t))) }
const GREAT = 40
const AXIS = new THREE.Vector3(), LEANS = new THREE.Quaternion()
const matrix = (t: Stand) => {
  M.compose(P.set(t.x, t.y, t.z), Q.setFromAxisAngle(UP, t.turn), S.set(t.s * wide(t), t.s, t.s * wide(t)))
  if (!t.lean) return M
  const { way, lean, up, out } = t.lean
  return M.compose(P.set(t.x + Math.sin(way) * out, t.y + up, t.z + Math.cos(way) * out), Q.premultiply(LEANS.setFromAxisAngle(AXIS.set(Math.cos(way), 0, -Math.sin(way)), lean)), S)
}
/** Its own mark in the lists of what is drawn: it changes while it falls. */
const mark = (t: Stand) => (t.lean ? `${t.x}/${t.lean.lean.toFixed(4)}/${t.lean.up.toFixed(3)}` : t.s === 0 ? '' : `${t.x}*${t.s}`)

/** A tone for each tree: some are darker, some more yellow. The far picture of the tree has the same one. */
const TONE = 'vec3 tone(float k){return mix(vec3(.74,.86,.90),vec3(1.20,1.10,.84),k);}'
const OWN = { vhead: 'varying float vOwn;', vbody: 'vOwn=.5+.5*sin(154.*length(instanceMatrix[0].xyz)/length(instanceMatrix[1].xyz));', head: `varying float vOwn;${TONE}`, body: 'diffuseColor.rgb*=tone(vOwn);' }
/** Bark that is dark and mossy at the foot, on one side higher than on the other. The height goes along the trunk, so that a tree that lies has the moss at its foot too.
 * rim: how thick the trunk of size 1 is where he cuts. When the tree falls, all below the cut stays as the stump, and the end is rough from the axe: two slanting faces and small steps. */
const trunk = (name: string, r: number, g: number, b: number, much = 1, rim = 0, fade?: Fade) => material({ map: image(`${name}_d`), normalMap: image(`${name}_n`, false), color: new THREE.Color(r, g, b), vertexColors: rim > 0 }, {
  ...(fade && { fade }), vhead: 'varying vec3 vB;', vbody: `vec3 size_=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));${rim ? `if(instanceMatrix[1].y<.9999*size_.y&&position.y*size_.y<${CUT}+.15){float R=${rim};vec2 q_=position.xz;if(position.y*size_.y<${CUT}){q_*=min(1.,R/max(length(q_),1e-5));vec2 e_=q_/R;transformed.xz=q_;
    transformed.y=${CUT}/size_.y+R*(.55*abs(e_.x*.8+e_.y*.6-.25)+.09*sin(e_.x*9.+e_.y*4.)+.09*sin(e_.y*11.-e_.x*5.)-.2);}}` : ''}vB=transformed*size_;`, uniforms: { uSoft: { value: softly() } }, head: `varying vec3 vB;${SOFT}`,
  body: `if(vB.y<3.2){vec2 r_=normalize(vB.xz+1e-4);float side_=.5+.5*dot(r_,vec2(-.6,-.8)),m_=soft(r_*2.6+vec2(0.,vB.y*2.3))*.6+soft(vB.xz*9.+vB.y*7.)*.4;
    float moss=smoothstep(.42,.62,m_+.42*side_-.10-vB.y*.17)*${much.toFixed(2)};diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.035,.055,.010),vec3(.115,.160,.030),m_)*(.6+1.6*diffuseColor.g),moss*.85);diffuseColor.rgb*=.42+.58*smoothstep(-.02,.55,vB.y);${rim ? 'if(vColor.r>1.8){float m2_=soft(vB.xz*5.),q_=length(vB.xz)+.07*m2_;diffuseColor.rgb=mix(vec3(.40,.25,.12),vec3(.55,.38,.20),soft(vB.xz*14.+3.))*(.94+.06*sin(q_*(70.+20.*m2_)))*(.8+.2*smoothstep(0.,.25,q_));}' : ''}}`,
  ...(rim && { normal: 'if(vColor.r>1.8)normal=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));' }), // each face of the cut has its own light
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
  #pass: { mirror: boolean }
  constructor(g: THREE.BufferGeometry, m: THREE.Material, most: number, pass: { mirror: boolean }, cast: boolean) { this.#pass = pass; this.mesh = this.#make(g, m, most, cast) }
  #make(g: THREE.BufferGeometry, m: THREE.Material, most: number, cast: boolean) {
    const own = new THREE.BufferGeometry(); for (const [k, v] of Object.entries(g.attributes)) own.setAttribute(k, v)
    own.setIndex(g.index); own.drawRange = g.drawRange; own.userData = g.userData // the same data, and the leaves of the season are the same too
    own.setAttribute('aHere', new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage))
    const a = new THREE.InstancedMesh(own, m, most), pass = this.#pass
    a.frustumCulled = false; a.receiveShadow = true; a.castShadow = cast
    a.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    a.onBeforeRender = () => { a.count = pass.mirror ? this.mirror : this.see }
    a.onBeforeShadow = () => { a.count = this.all }
    a.onAfterRender = a.onAfterShadow = () => { a.count = Math.max(1, this.all) }
    return a
  }
  /** see: how many of the first ones are in the picture, mirror: in the reflection. */
  set(list: Stand[], see: number, mirror = list.length) {
    this.see = see; this.mirror = mirror; this.all = list.length
    const old = this.mesh
    if (list.length > old.instanceMatrix.count) { this.mesh = this.#make(old.geometry, old.material as THREE.Material, Math.ceil(list.length * 1.4), old.castShadow); this.mesh.layers.mask = old.layers.mask; old.parent?.add(this.mesh); old.removeFromParent(); old.dispose() } // none is left out: in a thick wood it would come and go
    const here = this.mesh.geometry.attributes.aHere as THREE.InstancedBufferAttribute
    list.forEach((t, i) => { this.mesh.setMatrixAt(i, matrix(t)); here.setXYZW(i, ...(t.here ?? [1, 1, 1, 1])) })
    here.needsUpdate = true; this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.count = Math.max(1, list.length); this.mesh.visible = list.length > 0
  }
}

/** In autumn a birch gets yellow, each one at its own time. k: its own number. */
const YELLOW = (k: string) => `if(uYear.x>0.)diffuseColor.rgb=mix(diffuseColor.rgb,dot(diffuseColor.rgb,vec3(.3,.6,.1))*vec3(2.,1.42,.16),smoothstep(0.,.4,uYear.x*1.4-fract(${k}*7.3)));`
type Fade = Lines | string
/** For the shader: from which share on and up to which share of its dots a form is drawn. In the reflection a near tree has its middle form. */
const FORM = { near: 'vFade=vec2(0.,mix(aHere.x,aHere.y,uGo));if(vFade.y<=0.)transformed*=0.;', middle: 'vFade=vec2(uMirrors>.5?0.:mix(aHere.x,aHere.y,uGo),mix(aHere.z,aHere.w,uGo));if(vFade.y<=vFade.x)transformed*=0.;' }
type Kind = { near: Copies[]; middle: Copies[]; key: string }
export class Trees {
  root = new THREE.Group()
  /** The reflection is being drawn. */
  readonly pass = { mirror: false }
  #kinds = new Map<Name, Kind>()
  #crowns: { g: THREE.BufferGeometry; full: number; bare: number; giant?: true; oak?: boolean; wood?: number }[] = []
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

  #oak: THREE.Material | undefined
  /** An oak, for a piece of bark that goes over into its trunk: where the bark is at a point (see bark()), with its place in the picture and its side, all for a mesh that stands as the tree does and wears the same skin. */
  skin(t: Tree) {
    const s = at(t), stands = matrix(s).clone(), back = stands.clone().invert(), wood = new THREE.Mesh(this.#trunks.get(s.name)!, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), low = ground(t.x, t.z), out = new THREE.Vector3(), from = new THREE.Vector3(), { normal, color } = wood.geometry.attributes
    wood.matrixAutoUpdate = false; wood.matrix.copy(stands); wood.updateMatrixWorld(true)
    return { stands, back, material: this.#oak!, on: (turn: number, high: number, side: number) => {
      out.set(Math.sin(turn), 0, Math.cos(turn)); ray.set(from.set(t.x + out.x * 3 + out.z * side, low + high, t.z + out.z * 3 - out.x * side), out.clone().negate())
      const h = ray.intersectObject(wood)[0], f = h?.face, k = h?.barycoord
      if (!h || !f || !k || !h.uv) return
      const mean = (all: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => [f.a, f.b, f.c].reduce((n, i, j) => n.addScaledVector(from.fromBufferAttribute(all, i), k.getComponent(j)), new THREE.Vector3())
      return { at: h.point.clone(), uv: [h.uv.x, h.uv.y] as [number, number], n: mean(normal!).normalize(), tone: color ? mean(color) : new THREE.Vector3(1, 1, 1) }
    } }
  }

  constructor(get: (n: string) => Piece[], q: Quality) {
    this.#reach = 0.7 + 0.3 * Math.min(1, q.grass / 34000); this.#cell = q.shadow > 1024 ? 256 : 192
    this.#oak = trunk('bark_oak', 1.25, 1.2, 1.1, 1, 0.63) // the same as below, for one that does not change its form
    const model = get('olive'), coarse = new Map<Name, Piece[]>(), made = new Map<string, Partial<Record<string, THREE.Material>>>(), all = (name: Name) => FRAME[name].reach * this.#reach
    const crown = (r: number, g: number, b: number, fade: Fade, leafy?: 1) => material({ map: image('life_leaves_d'), normalMap: image('life_leaves_n', false), color: new THREE.Color(r, g, b), side: THREE.DoubleSide, roughness: 0.6 }, { through: 0.9, ...OWN, fade, ...(leafy && { leafy }) })
    const olive = (fade: Fade) => ({ leaves: crown(1.35, 1.75, 0.6, fade, 1), branches: tinted('life_branches', 1, 1, 1, undefined, { fade }), trunk: trunk('life_trunk', 1, 1, 1, 1, 0, fade) }), green = [1.08, 1.12, 0.95] as [number, number, number], needles = (fade: Fade) => twigs([1.5, 1.5, 1.35], 0.45, { ...OWN, fade }), grey = (fade: Fade) => trunk('bark_oak', 1.25, 1.5, 1.85, 0.35, 0.0165, fade)
    const MATS: Record<keyof typeof OF | 'ever', (fade: Fade) => Partial<Record<string, THREE.Material>>> = {
      oak: fade => ({ leaves: twigs(green, 0.85, { ...OWN, fade, leafy: 1 }), trunk: trunk('bark_oak', 1.25, 1.2, 1.1, 1, 0.63, fade) }), olive, ever: fade => ({ ...olive(fade), leaves: crown(1.3, 1.6, 0.75, fade) }),
      spruce: fade => ({ leaves: needles(fade), trunk: trunk('bark_spruce', 1.7, 1.5, 1.35, 0.45, 0.0185, fade) }), scots: fade => ({ leaves: needles(fade), trunk: trunk('bark_pine', 0.95, 0.95, 0.92, 0.45, 0.0196, fade) }),
      birch: fade => ({ leaves: twigs(green, 0.85, { ...OWN, fade, body: `${WOODEN.keep}diffuseColor.rgb*=tone(vOwn);${YELLOW('vOwn')}`, normal: WOODEN.back + SOFT_LIGHT }), trunk: trunk('bark_birch', 1, 1, 1, 0.3, 0.0165, fade) }), sapling: fade => MATS.birch(fade),
      rowan: fade => ({ leaves: twigs(green, 0.85, { ...OWN, fade, leafy: 1, body: `${WOODEN.keep}diffuseColor.rgb*=tone(vOwn);`, normal: WOODEN.back + SOFT_LIGHT }), trunk: grey(fade) }), snag: fade => ({ trunk: grey(fade) }),
    }
    /** What a form of a tree wears. The two forms differ only in when they are there. */
    const dress = (name: Name, near: boolean) => {
      const group = name === 'ever' ? 'ever' : (Object.keys(OF) as (keyof typeof OF)[]).find(k => OF[k] === FRAME[name])!, key = `${group} ${near}`
      if (!made.has(key)) made.set(key, MATS[group](near ? FORM.near : FORM.middle))
      return made.get(key)!
    }
    for (const name of NAMES) {
      const kind: Kind = { near: [], middle: [], key: '-' }, make = MADE[name], shapes = make && [make(false), make(true)]
      const pieces = (o: Shape): Piece[] => [{ part: 'leaves', g: o.leaves, long: 1 }, { part: 'trunk', g: o.wood, long: 1 }], models = shapes ? LATER.has(name) ? [ONE.has(name) ? [] : pieces(shapes[0]!), name === 'snag' ? [{ part: 'trunk', g: shapes[1]!.wood, long: 1 }] : [{ part: 'leaves', g: whole(shapes[1]!, name === 'rowan' ? [0.8, 1.35, 2.1] : WHITE), long: 1 }]] : [pieces(shapes[0]!), turns(name) ? pieces(shapes[1]!) : [{ part: 'leaves', g: whole(shapes[1]!, 0.42), long: 1 }] /* a needle tree that is not near has no bark, and is one thing to draw */] : [0.85, 0.32].map(share => model.map(p => (p.part === 'leaves' ? { ...p, g: part(p.g, share) } : p)))
      this.#trunks.set(name, shapes ? shapes[0]!.stem : model.find(p => p.part === 'trunk')!.g); coarse.set(name, shapes ? models[1]! : model)
      for (const [i, to] of [kind.near, kind.middle].entries()) for (const p of models[i]!) {
        const a = new Copies(p.g, dress(name, !i)[p.part]!, FRAME[name].most, this.pass, i === 1)
        if (p.part === 'leaves' && turns(name)) this.#crowns.push({ g: p.g, full: p.g.drawRange.count === Infinity ? p.g.index!.count : p.g.drawRange.count, bare: 0, oak: !!make, wood: p.g.userData.wood as number | undefined })
        if (!i) a.mesh.layers.set(NO_MIRROR)
        to.push(a); this.root.add(a.mesh)
      }
      this.#kinds.set(name, kind)
    }
    // A great tree near the camera has a model of its own, with the crown of the smaller model inside.
    const giant = olive([0, GREAT])
    for (const p of get('life_tree')) {
      const g = p.part === 'leaves' ? part(p.g, 0.6) : p.g, a = new Copies(g, giant[p.part as keyof typeof giant], 3, this.pass, false)
      if (p.part === 'leaves') this.#crowns.push({ g, full: g.drawRange.count, bare: 0 })
      a.mesh.layers.set(NO_MIRROR)
      this.#giant.push(a); this.root.add(a.mesh)
    }

    // The pictures: 8 sides of each model, the colour in one and the direction of the surface in the other. The leaves are marked.
    const to = new THREE.WebGLRenderTarget(this.#cell * VIEWS, this.#cell * NAMES.length, { count: 2, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 }), scene = new THREE.Scene(), groups = new Map<Name, THREE.Group>()
    for (const t of to.textures) { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4 }
    for (const name of NAMES) {
      const g = new THREE.Group()
      for (const p of coarse.get(name)!) {
        const from = dress(name, false)[p.part] as THREE.MeshStandardMaterial, leafy = p.part === 'leaves', geo = leafy && !MADE[name] ? part(p.g, 0.6) : p.g
        if (geo !== p.g && name !== 'ever') this.#crowns.push({ g: geo, full: geo.drawRange.count, bare: 0 })
        const m = new THREE.ShaderMaterial({
          glslVersion: THREE.GLSL3, side: from.side, uniforms: { map: { value: from.map }, tint: { value: from.color }, leaf: { value: leafy ? 1 : 0 }, bark: { value: LATER.has(name) && leafy ? 1 : 0 }, cut: { value: from.alphaTest }, lit: { value: from.vertexColors ? 1 : 0 } },
          vertexShader: 'in vec3 color;out vec2 vUv2;out vec3 vN,vC;uniform float lit;void main(){vUv2=uv;vC=mix(vec3(1.),color,lit);vN=normalize(mat3(modelViewMatrix)*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
          fragmentShader: `precision highp float;in vec2 vUv2;in vec3 vN,vC;layout(location=0) out vec4 a;layout(location=1) out vec4 b;uniform sampler2D map;uniform vec3 tint;uniform float leaf,cut,bark;void main(){vec4 c=texture(map,vUv2,-1.);if(c.a<cut||(leaf>.5&&max(c.r,c.g)<.014))discard;c.rgb*=vC;vec3 n=normalize(vN);if(n.z<0.)n=-n;a=vec4(sqrt(clamp(c.rgb*tint*.6,0.,1.)),1.);b=vec4(n*.5+.5,bark>.5&&distance(vUv2,vec2(${WOOD.join()}))<.002?0.:leaf);}`,
        })
        g.add(new THREE.Mesh(geo, m))
      }
      groups.set(name, g); scene.add(g)
    }
    this.#bakery = { scene, camera: new THREE.OrthographicCamera(-1, 1, 1, -1, -40, 40), models: groups, to }

    // Far away a tree is a picture that turns to the camera. The shader leaves out the ones that are near enough to have leaves.
    const near = NAMES.map(n => MIDDLE * all(n))
    const m = material({ side: THREE.DoubleSide, alphaTest: 0.3 }, {
      dull: true, snow: 0.7, through: 0.45, uniforms: { uWas: air.was, uNow: air.now, uGo: air.go, uMirrors: air.mirrors, uNear: { value: near }, uColour: { value: to.textures[0] }, uShape: { value: to.textures[1] } },
      vhead: `${PART}varying float vGone;uniform float uNear[${NAMES.length}];attribute vec4 aTree;varying vec2 vQ;varying vec4 vT;varying vec3 vLeaf;varying vec3 vSide,vOut;varying float vView;`,
      vbody: `vec3 tp=instanceMatrix[3].xyz;vec3 td=cameraPosition-tp;float ta=atan(td.x,td.z);vSide=vec3(cos(ta),0.,-sin(ta));vOut=vec3(sin(ta),0.,cos(ta));vQ=uv;vT=aTree;vView=mod((ta-aTree.x)/6.2831853*${VIEWS}.,${VIEWS}.);
        float lean=clamp(td.y/max(length(td.xz),1.),0.,.9);transformed=vSide*position.x+(vec3(0.,1.,0.)-vOut*lean*.7)*position.y;vGone=part_(tp.xz,uNear[int(aTree.y+.5)]);if(vGone>=1.)transformed*=0.;vLeaf=tp+transformed*length(instanceMatrix[0].xyz);`,
      head: 'varying float vGone;varying vec2 vQ;varying vec4 vT;varying vec3 vLeaf;varying vec3 vSide,vOut;varying float vView;uniform sampler2D uColour,uShape;' + TONE,
      body: `if(vGone>0.&&${DOTS}<vGone)discard;float v0=floor(vView),vf=smoothstep(.2,.8,vView-v0);vec2 q0=(vec2(v0,vT.y)+clamp(vQ,.01,.99))/vec2(${VIEWS}.,${NAMES.length}.),q1=(vec2(mod(v0+1.,${VIEWS}.),vT.y)+clamp(vQ,.01,.99))/vec2(${VIEWS}.,${NAMES.length}.);
        vec4 c0=texture2D(uColour,q0),c1=texture2D(uColour,q1),tc=mix(c0,c1,vf),ts=mix(texture2D(uShape,q0),texture2D(uShape,q1),vf);diffuseColor.a=tc.a;tc.rgb/=max(tc.a,.05);ts/=max(tc.a,.05);
        diffuseColor.rgb=tc.rgb*tc.rgb/.6*mix(vec3(1.),tone(vT.w),clamp(ts.a,0.,1.));vec3 plain=diffuseColor.rgb;if(vT.z>1.5){${YELLOW('vT.w')}}else{${FALL}}diffuseColor.rgb=mix(plain,diffuseColor.rgb,clamp(ts.a,0.,1.)*min(vT.z,1.));`,
      normal: 'vec3 tn=ts.xyz*2.-1.;normal=normalize((viewMatrix*vec4(vSide*tn.x+vec3(0.,1.,0.)*tn.y+vOut*tn.z,0.)).xyz);',
    })
    m.alphaToCoverage = true
    this.#picture = m
    this.#flat = this.#flats(4000)
  }

  /** A piece of land came into the picture: its trees as far pictures. */
  add(l: Loaded) {
    const trees = [...l.piece.trees, ...growing(l.i, l.j).trees], list = trees.map(t => this.#now(at(t))), n = list.length
    if (trees.length > l.piece.trees.length && !this.#some) { this.#some = true; this.#leaves = -1 } // the first of the later trees: now their far pictures are made too
    this.#stands.set(l, list); this.#trees.set(l, trees)
    if (!n) return
    const k = this.#gaps.findIndex(o => o.n >= n), gap = this.#gaps[k], from = gap ? gap.from : this.#flat.count
    if (gap) { this.#gaps.splice(k, 1); if (gap.n > n) this.#gaps.push({ from: from + n, n: gap.n - n }) } else { if (from + n > this.#flat.instanceMatrix.count) this.#flat = this.#flats(2 * (from + n), this.#flat); this.#flat.count = from + n }
    const info = this.#flat.geometry.attributes.aTree as THREE.InstancedBufferAttribute
    list.forEach((t, i) => {
      this.#flat.setMatrixAt(from + i, picture(t))
      info.setXYZW(from + i, t.turn, NAMES.indexOf(t.name), yellow(t.name) ? 2 : turns(t.name) ? 1 : 0, own(wide(t)))
    })
    this.#places.set(l, { from, n }); this.#send(from, n)
  }
  #some = false
  #trees = new Map<Loaded, Tree[]>()
  /** The later trees are other ones now, or have another size. */
  later() { for (const l of [...this.#stands.keys()]) if (this.#trees.get(l)!.length > l.piece.trees.length || growing(l.i, l.j).trees.length) { this.drop(l); this.add(l) } }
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
      const n = stands[i] = this.#now(at(this.#trees.get(l)![i]!)), from = this.#places.get(l)!.from + i
      this.#flat.setMatrixAt(from, picture(n)); this.#send(from, 1)
    })
    return true
  }
  #mine: Loaded | undefined
  /** The trees that he planted. They belong to no piece of the land, and grow while one looks. */
  planted(list: Tree[]) { if (this.#mine) this.drop(this.#mine); this.#mine = list.length ? ({ piece: { trees: list } } as Loaded) : undefined; if (this.#mine) this.add(this.#mine) }
  drop(l: Loaded) {
    this.#stands.delete(l); this.#trees.delete(l)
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
  #cell: number // dots of one far picture
  #reach: number // a phone and his eyes get the flat pictures sooner

  /** The leaves of the season. The far pictures are made again when they no longer fit. */
  season(y: Year, r: THREE.WebGLRenderer) {
    for (const c of this.#crowns) c.g.setDrawRange(0, (c.wood ?? 0) + Math.floor(((c.full - (c.wood ?? 0)) * Math.max(c.bare, c.oak ? bunches(y.leaves) : y.leaves)) / 3) * 3)
    const step = Math.round(y.leaves * 12)
    if (step === this.#leaves) return
    this.#leaves = step
    const { scene, camera, models, to } = this.#bakery, was = r.getRenderTarget(), colour = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(), auto = r.autoClear, tone = r.toneMapping, shadows = r.shadowMap.needsUpdate
    r.setRenderTarget(to); r.setClearColor(0, 0); r.clear(); r.autoClear = false; r.toneMapping = THREE.NoToneMapping; r.shadowMap.needsUpdate = false
    NAMES.forEach((name, row) => {
      if (LATER.has(name) && !this.#some) return
      const { y, r: size, w } = FRAME[name], CELL = this.#cell
      for (const [n, g] of models) g.visible = n === name
      Object.assign(camera, { left: -w, right: w, top: size, bottom: -size }); camera.updateProjectionMatrix()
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
    const { x, z } = camera.position, far = (t: Stand) => Math.hypot(t.x - x, t.z - z), seen = (t: Stand, down = false) => { const f = FRAME[t.name], y = t.y + f.y * t.s; this.#ball.center.set(t.x, down ? 2 * WATER - y : y, t.z); this.#ball.radius = Math.hypot(f.r, f.w) * t.s + 0.5 + 0.03 * far(t); /* a little more than its form: the camera can still turn before the picture is drawn */ return this.#frustum.intersectsSphere(this.#ball) }
    // A tree has a shadow as long as any part of it can fall where one sees shadows: a tall one far away lays it down a long way when the sun is low.
    const { x: sx, y: sy, z: sz } = air.to.value, long = 1 / Math.max(sy, 0.3), shades = (t: Stand) => { const f = FRAME[t.name], h = (f.y + f.r) * t.s * long, a = -sx * h, b = -sz * h, k = Math.min(1, Math.max(0, ((x - t.x) * a + (z - t.z) * b) / (a * a + b * b || 1))); return Math.hypot(t.x + a * k - x, t.z + b * k - z) < SHADE + f.w * t.s }
    // under: near, so that only the reflection and the shadow have this form. below: only in the reflection. rest: only the shadow
    const by = Object.fromEntries(NAMES.map(n => [n, { near: [], middle: [], under: [], below: [], rest: [] }])) as unknown as Record<Name, Record<'near' | 'middle' | 'under' | 'below' | 'rest', Stand[]>>, greats: Stand[] = []
    const { was, now } = air, from = (o: THREE.Vector3) => { const far = (t: Stand) => Math.hypot(t.x - o.x, t.z - o.z), his = (this.#mine && this.#stands.get(this.#mine)) || []; return { far, fourth: his.length > 4 ? his.map(far).sort((a, b) => a - b)[3]! : Infinity } }, eyes = [from(was.value), from(now.value)] as const
    for (const l of this.#mine ? [...land.near(x, z, GREAT + 6), this.#mine] : land.near(x, z, GREAT + 6)) for (const t of this.#stands.get(l) ?? []) {
      if (!t.s) continue
      const more = FRAME[t.name].reach * this.#reach, to = by[t.name], own = l === this.#mine, line = ONE.has(t.name) ? 0 : NEAR * more * (t.lean ? 3 : 1) * (own ? Math.min(1, (2 * FRAME[t.name].r * t.s) / 6) ** 2 : 1) // of his own only the four nearest have all their leaves, and a small one only from very near. One that lies shows its trunk
      if (t.great && far(t) < GREAT + 4) greats.push(t)
      const [m0, m1] = eyes.map(e => e.far(t) < MIDDLE * more) as [boolean, boolean], [n0, n1] = eyes.map((e, i) => (i ? m1 : m0) && e.far(t) < line && !(own && e.far(t) > e.fourth)) as [boolean, boolean]
      if (!m0 && !m1 && !shades(t)) continue
      t.here = [+n0, +n1, +m0, +m1]
      if (!(m0 || m1) || !seen(t)) { (all || seen(t, true) ? to.below : to.rest).push(t); continue }
      if (n0 || n1) to.near.push(t)
      if (n0 && n1) to.under.push(t); else to.middle.push(t) // on the way from one form to the other it has both
    }
    for (const [name, k] of this.#kinds) {
      const { near, middle, under, below, rest } = by[name], list = [...middle, ...under, ...below, ...rest], key = `${middle.length},${near.length},${under.length},${below.length},${list.map(t => mark(t) + t.here!.join('')).join()}`
      if (key === k.key) continue
      k.key = key
      for (const c of k.near) c.set(near, near.length)
      for (const c of k.middle) c.set(list, middle.length, middle.length + under.length + below.length)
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
