import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { done, hash, standing, type Built } from '../shared/made.ts'

export type V3 = [number, number, number]
export type Kind = 'wood' | 'stone' | 'plain' | 'glow' | 'kind' | 'clear' // kind and clear: stuff that his world made, see newkind.ts
export const KINDS = ['wood', 'stone', 'plain', 'glow', 'kind', 'clear'] as const
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), A = new THREE.Vector3(), B = new THREE.Vector3()
export const UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1)
export const turned = (p: V3, r: V3, m = new THREE.Matrix4()) => m.compose(new THREE.Vector3(...p), Q.setFromEuler(E.set(...r)), ONE)
/** How a thing lies that he laid on the ground: turned, and tilted with the slope under it. wide: metres from its middle to its edge. The step up to a floor is no slope. */
export function lying(built: Built[], x: number, z: number, turn: number, wide: number): THREE.Quaternion {
  const at = standing(built, x, z), h = (a: number, b: number) => { const y = standing(built, x + a, z + b); return Math.abs(y - at) > wide ? at : y }, n = new THREE.Vector3(h(-wide, 0) - h(wide, 0), 2 * wide, h(0, -wide) - h(0, wide)).normalize()
  return new THREE.Quaternion().setFromUnitVectors(UP, n).multiply(new THREE.Quaternion().setFromAxisAngle(UP, turn))
}
// Colours of the wood texture.
export const LIGHT: V3 = [2.3, 1.85, 1.4], DARK: V3 = [1.45, 1.05, 0.78], BARK: V3 = [1.1, 0.82, 0.62], GREY: V3 = [1.25, 1.22, 1.12], CLAY: V3 = [2, 1.72, 1.36]
const OLD: V3 = [0.62, 0.66, 0.62]

export type Made = Map<Kind, THREE.BufferGeometry>
type Piece = { kind: Kind; g: THREE.BufferGeometry; weak: boolean }
/** Collects the parts of things, so that all things together are a few meshes. The paw of a beginner makes them a little crooked. What is half done has only its first parts. */
export class Parts {
  #list = new Map<Kind, THREE.BufferGeometry[]>()
  #now: Piece[] = []
  #seed: number
  #off = 0
  #done = 1
  #wear = 0
  base = new THREE.Matrix4()
  /** For something soft and thin: how much higher the ground is at a point than at the middle of the thing. Each part of it goes down to the ground there. */
  lies: ((x: number, z: number) => number) | null = null
  /** The colour of a new kind that the next parts are made of, for example a red bark. The light and dark of the part stays. null: its own colour. */
  dye: V3 | null = null
  constructor(seed: number) { this.#seed = (seed % 2147483646) + 1 }
  rnd() { return (this.#seed = (this.#seed * 16807) % 2147483647) / 2147483647 }
  rr(a: number, b: number) { return a + (b - a) * this.rnd() }
  /** The next parts belong to this thing. far: how much of it is done, 0 to 1. */
  begin(b: Pick<Built, 'id' | 'craft'> & Partial<Built>, base: THREE.Matrix4, far = b.work === undefined ? 1 : done(b as Built)) { this.#end(); this.#seed = (hash(b.id) % 2147483646) + 1; this.#off = 1 - b.craft; this.#done = far; this.#wear = b.wear ?? 0; this.lies = null; this.dye = null; this.base.copy(base) }
  #end() {
    const n = Math.ceil(this.#done * this.#now.length)
    this.#now.forEach((p, i) => { if (i >= n || (p.weak && ((i * 0.618034) % 1) < this.#wear * 0.75)) p.g.dispose(); else { const l = this.#list.get(p.kind); if (l) l.push(p.g); else this.#list.set(p.kind, [p.g]) } })
    this.#now = []
  }
  /** Parts in the directions of another place, for example a wall. */
  at(m: THREE.Matrix4, f: () => void) { const was = this.base.clone(); this.base.multiply(m); f(); this.base.copy(was) }
  put(kind: Kind, g: THREE.BufferGeometry, colour: V3, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], weak = false, vary = 0.28) {
    if (this.dye) { const l = 0.3 * colour[0] + 0.6 * colour[1] + 0.1 * colour[2]; colour = [this.dye[0] * l, this.dye[1] * l, this.dye[2] * l] }
    const c = this.#off, j = (k: number) => (this.rnd() - 0.5) * k * c, flat = g.index ? g.toNonIndexed() : g, n = flat.attributes.position!.count, k = 1 + vary * (this.rnd() - 0.5), old = kind === 'glow' ? 0 : this.#wear
    flat.applyMatrix4(turned([p[0] + j(0.03), p[1] + j(0.025), p[2] + j(0.03)], [r[0] + j(0.13), r[1] + j(0.13), r[2] + j(0.13)], M)).applyMatrix4(this.base)
    if (this.lies) { const a = flat.attributes.position!; for (let i = 0; i < n; i++) a.setY(i, a.getY(i) + this.lies(a.getX(i), a.getZ(i))); flat.computeVertexNormals() }
    flat.setAttribute('color', new THREE.Float32BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => colour[i % 3]! * k * (1 - old + old * OLD[i % 3]!)), 3))
    this.#now.push({ kind, g: flat, weak })
  }
  /** A board with its grain along the longest side. */
  board(w: number, h: number, d: number, p: V3, colour = LIGHT, r: V3 = [0, 0, 0], weak = false) {
    const g = new RoundedBoxGeometry(w, h, d, 1, Math.min(0.012, w / 3, h / 3, d / 3)), a = g.attributes.position!, n = g.attributes.normal!, uv = g.attributes.uv!, o = this.rnd() * 5, size = [w, h, d], long = size.indexOf(Math.max(...size))
    for (let i = 0; i < a.count; i++) {
      const N = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs), P = [a.getX(i), a.getY(i), a.getZ(i)], face = N.indexOf(Math.max(...N)), [x, y] = [0, 1, 2].filter(k => k !== face) as [number, number], up = x === long ? x : y, side = up === y ? x : y
      uv.setXY(i, P[side]! / 0.9 + o, P[up]! / 0.9 + o * 1.7)
    }
    this.put('wood', g, colour, p, r, weak)
  }
  /** A branch: round, not quite straight, a little thinner at the top. It stands on its lower end. */
  branch(r: number, l: number, p: V3, colour = BARK, turn: V3 = [0, 0, 0], bend = r * 0.35) {
    const g = new THREE.CylinderGeometry(r * 0.85, r, l, 8, 4), a = g.attributes.position!, uv = g.attributes.uv!, s = this.rnd() * 6
    for (let i = 0; i < a.count; i++) {
      const y = a.getY(i) / l, k = 1 + 0.1 * Math.sin(y * 9 + s + Math.atan2(a.getZ(i), a.getX(i)) * 2)
      a.setXYZ(i, a.getX(i) * k + bend * Math.sin(y * 4 + s), a.getY(i) + l / 2, a.getZ(i) * k + bend * Math.cos(y * 5 + s))
      uv.setXY(i, uv.getX(i) * 0.35 + s, uv.getY(i) * l)
    }
    g.computeVertexNormals()
    this.put('wood', g, colour, p, turn)
  }
  /** A branch from one point to another. */
  pole(a: V3, b: V3, r: number, colour = BARK) {
    A.set(...a); B.set(...b).sub(A)
    const l = B.length(), was = this.base.clone()
    this.base.multiply(M.compose(A, Q.setFromUnitVectors(UP, B.normalize()), ONE)); this.branch(r, l, [0, 0, 0], colour); this.base.copy(was)
  }
  /** A thin stick that goes in and out between the upright ones, along x. */
  woven(l: number, r: number, way: number, p: V3, colour = BARK) {
    const g = new THREE.CylinderGeometry(r * 0.8, r, l, 5, Math.ceil(l / 0.12)).rotateZ(Math.PI / 2), a = g.attributes.position!
    for (let i = 0; i < a.count; i++) a.setZ(i, a.getZ(i) + 0.034 * way * Math.sin((a.getX(i) / 0.3) * Math.PI))
    g.computeVertexNormals(); this.put('wood', g, colour, p)
  }
  stone(r: number, p: V3, flat = 0.7, colour = GREY, fine = true) {
    const g = new THREE.SphereGeometry(r, fine ? 11 : 7, fine ? 8 : 5), a = g.attributes.position!, s = this.rnd() * 9
    for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = 1 + 0.13 * Math.sin((x * 3 + s) / r) * Math.cos((z * 2.3 - s) / r) + 0.07 * Math.sin((y * 5 + x) / r + s); a.setXYZ(i, x * k, y * k * flat, z * k) }
    g.computeVertexNormals()
    this.put('stone', g, colour, p, [0, s, 0])
  }
  /** Straw or reed: many thin blades that lie side by side and point down from the top. w: how broad, l: how long. It lies on x and y. */
  thatch(w: number, l: number, p: V3, r: V3, colours: number[], n = 14) {
    const v: number[] = [], c: number[] = [], col = new THREE.Color()
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1) - 0.5) * w + this.rr(-0.02, 0.02), t = 0.012 + 0.012 * this.rnd(), d = this.rr(-0.06, 0.06), z = this.rr(0, 0.03), e = l * this.rr(0.8, 1.06); col.set(colours[i % colours.length]!); const k = 0.8 + 0.4 * this.rnd()
      v.push(x - t, 0, z, x + t, 0, z, x + d + t * 0.5, -e, z + 0.02, x - t, 0, z, x + d + t * 0.5, -e, z + 0.02, x + d - t * 0.5, -e, z + 0.02)
      for (let j = 0; j < 6; j++) { const dark = j === 0 || j === 1 || j === 3 ? 0.6 : 1; c.push(col.r * k * dark, col.g * k * dark, col.b * k * dark) }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((v.length / 3) * 2), 2)); g.computeVertexNormals()
    this.put('plain', g, [1, 1, 1], p, r, true)
    const a = this.#now.at(-1)!.g.attributes.color!
    for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i) * c[i * 3]!, a.getY(i) * c[i * 3 + 1]!, a.getZ(i) * c[i * 3 + 2]!)
  }
  /** Loose leaves in one shape: n of them, each in its place. */
  leaves(n: number, at: (i: number) => { p: V3; r: V3; s: number }, colours: number[], weak = true) {
    const v: number[] = [], c: number[] = [], m = new THREE.Matrix4(), q = new THREE.Vector3(), col = new THREE.Color()
    for (let i = 0; i < n; i++) {
      const o = at(i); turned(o.p, o.r, m); col.set(colours[i % colours.length]!)
      const k = 0.75 + 0.5 * this.rnd()
      for (const [x, y, z] of [[0, 0, -0.5], [0.24, 0.06, 0], [0, 0, 0.5], [0, 0, -0.5], [0, 0, 0.5], [-0.24, 0.06, 0]]) { q.set(x! * o.s, y! * o.s, z! * o.s).applyMatrix4(m); v.push(q.x, q.y, q.z); c.push(col.r * k, col.g * k, col.b * k) }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((v.length / 3) * 2), 2)); g.computeVertexNormals()
    this.put('plain', g, [1, 1, 1], [0, 0, 0], [0, 0, 0], weak)
    const a = this.#now.at(-1)!.g.attributes.color!
    for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i) * c[i * 3]!, a.getY(i) * c[i * 3 + 1]!, a.getZ(i) * c[i * 3 + 2]!)
  }
  /** A piece of bark, bent like the tree it came from. It lies on x and y. */
  bark(w: number, l: number, p: V3, r: V3, colour: V3 = [0.95, 0.68, 0.5], weak = true) {
    const g = new THREE.PlaneGeometry(w, l, 5, 2), a = g.attributes.position!, s = this.rnd() * 5, uv = g.attributes.uv!
    for (let i = 0; i < a.count; i++) { const x = a.getX(i) / w; a.setZ(i, 0.09 * w * Math.cos(x * 3) + 0.008 * Math.sin(a.getY(i) * 11 + s)); uv.setXY(i, uv.getX(i) * w + s, uv.getY(i) * l) }
    g.computeVertexNormals()
    const back = g.clone().scale(-1, 1, 1); back.computeVertexNormals()
    this.put('wood', mergeGeometries([g.toNonIndexed(), back.toNonIndexed().translate(0, 0, -0.004)]), colour, p, r, weak)
  }
  plain(g: THREE.BufferGeometry, colour: number, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], kind: Kind = 'plain') { const c = new THREE.Color(colour); this.put(kind, g, [c.r, c.g, c.b], p, r) }
  merged(kind: Kind) { this.#end(); const l = this.#list.get(kind); return l ? mergeGeometries(l) : null }
  /** All parts of a material as one shape, for each material. */
  all(): Made { return new Map(KINDS.flatMap(k => { const g = this.merged(k); return g ? [[k, g] as const] : [] })) }
  /** Parts that were made before. */
  add(made: Made) { for (const [k, g] of made) { const l = this.#list.get(k); if (l) l.push(g); else this.#list.set(k, [g]) } }
  /** Adds a mesh for each material to a group. */
  into(to: THREE.Object3D, materials: Record<Kind, THREE.Material>) {
    for (const k of KINDS) { const g = this.merged(k); if (g) { const a = new THREE.Mesh(g, materials[k]); a.castShadow = k !== 'glow'; a.receiveShadow = true; to.add(a) } }
  }
}
