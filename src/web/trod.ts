/** The ground round what he made: dark where a thing stands close over it, and bare and pressed down where he stands to use it. One thin sheet over the ground, that only makes darker what is under it. */
import * as THREE from 'three'
import { ground } from '../shared/land.ts'
import { boxes, design, done, HV, local, within, type Built, type Fire, type Home } from '../shared/made.ts'
import { air, NO_MIRROR } from './garden.ts'

type At = { x: number; z: number; turn: number }
/** A round piece of ground where something is new. */
export type Round = { x: number; z: number; r: number }
/** One place: near: how close something is over the ground at a point, 0 to 1. trod: how much he walked there. Both in the directions of the place. over: no grass grows here at all. key: a word that changes with all of this. r: beyond this there is nothing. */
export type Patch = At & { key: string; r: number; over: (x: number, z: number) => boolean; near: (u: number, v: number) => number; trod: (u: number, v: number) => number }
const soft = (v: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const box = (u: number, v: number, w: number, d: number) => Math.hypot(Math.max(0, Math.abs(u) - w / 2), Math.max(0, Math.abs(v) - d / 2))
const spot = (u: number, v: number, a: number, b: number, w: number, d: number) => 1 - soft(Math.hypot((u - a) / w, (v - b) / d), 0.45, 1)
/** Not a clean line: the same at the same place each time. */
const rough = (x: number, z: number) => 0.5 + 0.28 * Math.sin(x * 3.1 + 1.7 * Math.sin(z * 2.3)) * Math.sin(z * 3.7 + 1.3 * Math.sin(x * 1.9)) + 0.22 * Math.sin(x * 9.7 + z * 4.1) * Math.sin(z * 11.3 - x * 3.3)

/** How dark the ground is under each thing: a stone lies on it, a table stands high over it. */
const OVER: Partial<Record<Built['what'], number>> = { table: 0.35, workbench: 0.4, bench: 0.5, chair: 0.5, shelf: 0.6, 'drying rack': 0.15, bed: 0.6, storehouse: 0.45, 'bed of leaves': 0.55, 'garden bed': 0.5, fence: 0.35, own: 0.5, 'drawing board': 0.25, sign: 0.3 }
/** Where he stands and walks: in front of what he uses, not round a sign. */
const USED = new Set<Built['what']>(['table', 'workbench', 'bench', 'chair', 'shelf', 'box', 'drying rack', 'storehouse', 'garden bed', 'drawing board', 'bed of leaves', 'stone basin', 'latrine'])
/** quiet: what stands in a house. It has a floor under it, and only the grass goes away. */
export function patches(homes: Home[], things: Built[], fires: Fire[], loose: { x: number; z: number }[], quiet: Built[] = []): Patch[] {
  const place = (p: { x: number; z: number; turn?: number }) => `${p.x.toFixed(2)},${p.z.toFixed(2)},${(p.turn ?? 0).toFixed(2)}`, none = () => 0
  const on = (b: Built) => { const D = design(b.what); return (x: number, z: number) => { const [u, v] = local(b, x, z); return Math.abs(u) < D.w / 2 + 0.05 && Math.abs(v) < D.d / 2 + 0.05 } }
  return [
    ...homes.map(h => {
      const house = h.kind === 'house', floor = !house || h.parts.some(p => p.what === 'floor'), walls = house ? h.parts.flatMap(p => (p.what === 'floor' ? [[0, 0, 3.7, 3.5]] : boxes(p))) : [[0, -0.85, 2.1, 0.5]]
      return { x: h.x, z: h.z, turn: h.turn, r: 3.7, key: `${h.kind},${place(h)},${house ? h.parts.map(p => p.what + (p.side ?? '')).sort().join('.') : ''}`, over: (x: number, z: number) => floor && within(h, x, z, house ? 0.35 : -0.1),
        near: (u: number, v: number) => walls.reduce((n, [a, c, w, d]) => Math.max(n, 0.7 * (1 - soft(box(u - a!, v - c!, w!, d!), 0, 0.42))), 0), trod: (u: number, v: number) => (house ? spot(u, v, -0.5, HV + 0.95, 1.15, 1.35) : spot(u, v, 0, 0.15, 1.5, 1.35)) }
    }),
    ...things.map(b => {
      const D = design(b.what), dark = OVER[b.what] ?? 0.7, far = Math.round(4 * done(b)) / 4, used = USED.has(b.what) ? 0.45 + 0.55 * far : 0, all = b.what === 'garden bed'
      return { x: b.x, z: b.z, turn: b.turn, r: Math.hypot(D.w, D.d) / 2 + 0.95, key: `${b.what},${place(b)},${used}`, over: on(b),
        near: (u: number, v: number) => dark * (1 - soft(box(u, v, D.w * 0.9, D.d * 0.9), 0, 0.22)), trod: (u: number, v: number) => (used ? used * (all ? 1 - soft(box(u, v, D.w, D.d), 0.12, 0.55) : spot(u, v, 0, D.d / 2 + 0.22, D.w / 2 + 0.5, 0.85)) : 0) }
    }),
    ...quiet.map(b => { const D = design(b.what); return { x: b.x, z: b.z, turn: b.turn, r: Math.hypot(D.w, D.d) / 2 + 0.1, key: `in,${b.what},${place(b)}`, over: on(b), near: none, trod: none } }),
    ...fires.map(f => ({ x: f.x, z: f.z, turn: 0, r: 1.75, key: `fire,${place(f)}`, over: (x: number, z: number) => Math.hypot(f.x - x, f.z - z) < 0.55, near: (u: number, v: number) => { const r = Math.hypot(u, v); return 0.4 * soft(r, 0.42, 0.62) * (1 - soft(r, 0.6, 0.95)) }, trod: (u: number, v: number) => { const r = Math.hypot(u, v); return soft(r, 0.35, 0.6) * (1 - soft(r, 0.7, 1.7)) } })),
    ...loose.map(h => ({ x: h.x, z: h.z, turn: 0, r: 0.6, key: `heap,${place(h)}`, over: (x: number, z: number) => Math.hypot(h.x - x, h.z - z) < 0.42, near: (u: number, v: number) => 0.8 * (1 - soft(Math.hypot(u, v), 0.14, 0.42)), trod: none })),
  ]
}
/** How dark and how trodden the ground is at a point. */
export function groundAt(all: readonly Patch[], x: number, z: number): { near: number; trod: number } {
  let near = 0, free = 1
  for (const p of all) { if (Math.abs(p.x - x) > p.r || Math.abs(p.z - z) > p.r) continue; const [u, v] = local(p, x, z); near = Math.max(near, p.near(u, v)); free *= 1 - p.trod(u, v) }
  return { near, trod: Math.max(0, Math.min(1, (1 - free) * 1.5 - 0.5 * rough(x, z) * (free > 0.02 ? 1 : 0.4))) }
}
const WIDE = 2, MANY = 2 ** 21, word = (i: number, j: number) => (i + MANY / 2) * MANY + j + MANY / 2, NONE: Patch[] = []
/** All places, found by where they are, so that one point asks only those that reach it. */
export class Floors {
  #near = new Map<number, Patch[]>()
  readonly all: readonly Patch[]
  constructor(all: readonly Patch[]) {
    this.all = all
    for (const p of all) for (let i = Math.floor((p.x - p.r) / WIDE); i * WIDE <= p.x + p.r; i++) for (let j = Math.floor((p.z - p.r) / WIDE); j * WIDE <= p.z + p.r; j++) { const k = word(i, j), l = this.#near.get(k); if (l) l.push(p); else this.#near.set(k, [p]) }
  }
  at(x: number, z: number): readonly Patch[] { return this.#near.get(word(Math.floor(x / WIDE), Math.floor(z / WIDE))) ?? NONE }
  /** No grass grows here. */
  bare(x: number, z: number) { const l = this.at(x, z); return l.length > 0 && (l.some(p => p.over(x, z)) || groundAt(l, x, z).trod > 0.42) }
}

/** The sheet is in square pieces, each with so many cells to a side: only a piece where something is new goes to the graphics card again, and nothing is seen of one that is further away than SEEN metres. */
const CELL = 0.17, PIECE = 128, SEEN = 70
class Piece {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  #i: number
  #j: number
  #slots = new Map<number, number>() // the points that were ever asked for, and where they are in the lists
  #cells = new Set<number>()
  #ij: number[] = []
  #at = new Float32Array(3 * 512)
  #how = new Float32Array(2 * 512)
  #corners: number[] = [] // four points for each cell
  constructor(i: number, j: number, m: THREE.ShaderMaterial) {
    this.#i = i * PIECE; this.#j = j * PIECE
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), m)
    this.mesh.layers.set(NO_MIRROR); this.mesh.renderOrder = -3 /* before water, smoke and flames: it must not make them dark */
  }
  #point(i: number, j: number): number {
    const k = word(i, j), had = this.#slots.get(k); if (had !== undefined) return had
    const n = this.#slots.size
    if (3 * n + 3 > this.#at.length) { const at = new Float32Array(this.#at.length * 2), how = new Float32Array(this.#how.length * 2); at.set(this.#at); how.set(this.#how); this.#at = at; this.#how = how }
    this.#slots.set(k, n); this.#ij.push(i, j); this.#at[3 * n] = i * CELL; this.#at[3 * n + 1] = ground(i * CELL, j * CELL) + 0.012; this.#at[3 * n + 2] = j * CELL
    return n
  }
  /** Each point goes to the height that the ground has now. */
  sink() { for (let n = 0; n < this.#slots.size; n++) this.#at[3 * n + 1] = ground(this.#ij[2 * n]! * CELL, this.#ij[2 * n + 1]! * CELL) + 0.012 }
  /** Looks again at the cells of these places. It gives back how many points that were. */
  look(floors: Floors, places: Iterable<Patch>): number {
    const seen = new Set<number>(), points = new Set<number>()
    for (const p of places) for (let i = Math.max(this.#i, Math.floor((p.x - p.r) / CELL)); i * CELL < p.x + p.r && i < this.#i + PIECE; i++) for (let j = Math.max(this.#j, Math.floor((p.z - p.r) / CELL)); j * CELL < p.z + p.r && j < this.#j + PIECE; j++) {
      const k = word(i, j); if (seen.has(k)) continue; seen.add(k)
      const four = [this.#point(i, j), this.#point(i + 1, j), this.#point(i, j + 1), this.#point(i + 1, j + 1)]
      if (!this.#cells.has(k)) { this.#cells.add(k); this.#corners.push(...four) }
      for (const n of four) points.add(n)
    }
    for (const n of points) { const x = this.#ij[2 * n]! * CELL, z = this.#ij[2 * n + 1]! * CELL, { near, trod } = groundAt(floors.at(x, z), x, z); this.#how[2 * n] = near; this.#how[2 * n + 1] = trod }
    return points.size
  }
  /** Gives it to the graphics card. False: there is nothing on it any more. */
  show(): boolean {
    const c = this.#corners, h = this.#how, dark = (n: number) => h[2 * n]! + h[2 * n + 1]! > 0.02, n = this.#slots.size, tri = new (n < 65536 ? Uint16Array : Uint32Array)(c.length * 1.5)
    let t = 0
    for (let k = 0; k < c.length; k += 4) { const p = c[k]!, q = c[k + 1]!, r = c[k + 2]!, s = c[k + 3]!; if (dark(p) || dark(q) || dark(r) || dark(s)) { tri[t++] = p; tri[t++] = r; tri[t++] = q; tri[t++] = q; tri[t++] = r; tri[t++] = s } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.#at.slice(0, 3 * n), 3)); g.setAttribute('how', new THREE.BufferAttribute(this.#how.slice(0, 2 * n), 2)); g.setIndex(new THREE.BufferAttribute(tri.slice(0, t), 1)); g.computeBoundingSphere()
    this.mesh.geometry.dispose(); this.mesh.geometry = g
    return t > 0
  }
}
export class Trod {
  root = new THREE.Group()
  #m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
      uniforms: { uYear: air.year, uHaze: air.haze }, vertexShader: 'attribute vec2 how;varying vec2 h;varying vec3 w;void main(){h=how;w=position;vec4 c=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*c;h*=1.-smoothstep(25.,70.,-c.z);}',
      fragmentShader: `uniform vec4 uYear;uniform vec3 uHaze;varying vec2 h;varying vec3 w;float a(vec2 p){p=fract(p*vec2(.1031,.1131));p+=dot(p,p.yx+33.3);return fract(p.x*p.y*91.7);}float n(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(a(i),a(i+vec2(1.,0.)),f.x),mix(a(i+vec2(0.,1.)),a(i+vec2(1.)),f.x),f.y);}
        void main(){float day=smoothstep(.03,.3,uHaze.g),g=n(w.xz*14.),k=n(w.xz*46.),t=smoothstep(.12,.7,h.y+.35*(g-.5))*(1.-.85*uYear.y)*(.25+.75*day);vec3 c=mix(vec3(1.),vec3(.86,.785,.745)*(.84+.22*k+.12*g),t);gl_FragColor=vec4(c*(1.-.62*h.x*(.6+.4*day)*(1.-.75*uYear.y)),1.);}`,
    })
  #here = new Map<string, Patch>()
  #pieces = new Map<number, Piece>()
  #old = false
  /** How many points were looked at in the last turn. */
  asked = 0
  /** The ground is another one: the next time each point goes to its new height. */
  again() { this.#old = true }
  /** Far pieces are not drawn: the haze has them. */
  from(eye: { x: number; z: number }) { for (const { mesh } of this.#pieces.values()) { const b = mesh.geometry.boundingSphere!; mesh.visible = Math.hypot(b.center.x - eye.x, b.center.z - eye.z) < SEEN + b.radius } }
  /** Lays the sheet. Only the cells of a place that is new or gone are looked at again. It gives back where that was. */
  lay(floors: Floors): Round[] {
    const now = new Map<string, Patch>(), news: Patch[] = [], to = new Map<number, [i: number, j: number, places: Patch[]]>(), side = PIECE * CELL
    for (const p of floors.all) { let k = p.key; while (now.has(k)) k += '+'; now.set(k, p); if (!this.#here.has(k)) news.push(p) }
    for (const [k, p] of this.#here) if (!now.has(k)) news.push(p)
    this.#here = now; this.asked = 0
    const sunk = this.#old; this.#old = false
    if (sunk) for (const p of this.#pieces.values()) p.sink()
    for (const p of news) if (!p.key.startsWith('in,')) for (let i = Math.floor((p.x - p.r) / side); i * side < p.x + p.r; i++) for (let j = Math.floor((p.z - p.r) / side); j * side < p.z + p.r; j++) { const k = word(i, j), l = to.get(k); if (l) l[2].push(p); else to.set(k, [i, j, [p]]) }
    for (const [k, [i, j, places]] of to) {
      let one = this.#pieces.get(k); if (!one) { this.#pieces.set(k, one = new Piece(i, j, this.#m)); this.root.add(one.mesh) }
      this.asked += one.look(floors, places)
    }
    for (const [k, p] of this.#pieces) if ((sunk || to.has(k)) && !p.show()) { p.mesh.removeFromParent(); p.mesh.geometry.dispose(); this.#pieces.delete(k) }
    return news
  }
}
