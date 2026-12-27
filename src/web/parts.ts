import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { done, hash, standing, type Built } from '../shared/made.ts'

export type V3 = [number, number, number]
export type Kind = 'wood' | 'stone' | 'plain' | 'glow' | 'kind' | 'clear' | 'crop' // kind and clear: stuff that his world made, see newkind.ts. crop: what grew in his field, see harvest.ts
export const KINDS = ['wood', 'stone', 'plain', 'glow', 'kind', 'clear', 'crop'] as const
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), A = new THREE.Vector3(), B = new THREE.Vector3()
export const UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1)
export const turned = (p: V3, r: V3, m = new THREE.Matrix4()) => m.compose(new THREE.Vector3(...p), Q.setFromEuler(E.set(...r)), ONE)
/** How a thing lies that he laid on the ground: turned, and tilted with the slope under it. wide: metres from its middle to its edge. The step up to a floor is no slope. */
export function lying(built: Built[], x: number, z: number, turn: number, wide: number): THREE.Quaternion {
  const at = standing(built, x, z), h = (a: number, b: number) => { const y = standing(built, x + a, z + b); return Math.abs(y - at) > wide ? at : y }, n = new THREE.Vector3(h(-wide, 0) - h(wide, 0), 2 * wide, h(0, -wide) - h(0, wide)).normalize()
  return new THREE.Quaternion().setFromUnitVectors(UP, n).multiply(new THREE.Quaternion().setFromAxisAngle(UP, turn))
}
// Colours of the wood texture.
export const LIGHT: V3 = [2.3, 1.85, 1.4], DARK: V3 = [1.45, 1.05, 0.78], BARK: V3 = [1.1, 0.82, 0.62], GREY: V3 = [1.25, 1.22, 1.12]
const OLD: V3 = [0.62, 0.66, 0.62]

export type Made = Map<Kind, THREE.BufferGeometry>
/** on: it belongs to the part before it, for example a string to its pole. It comes and goes with that part and is not counted. */
type Piece = { kind: Kind; g: THREE.BufferGeometry; weak: boolean; on: boolean }
/** The fourth number of a colour, for skins.ts. Of wood: what this face is, and after the point how worn it is. Of plain things: how much light comes through. */
export const WOOD = { plank: 0, bark: 1, cut: 2 } as const, THIN = 1, GREASY = -1
type List = Float32Array | Uint16Array | Int8Array
/** Half as long numbers for the colours, where the browser has them. */
const Half = (globalThis as unknown as { Float16Array?: new (n: number) => Float32Array }).Float16Array ?? Float32Array
/** The same shape in a third less memory: a graphics card needs no long numbers for a way or a colour, and plain things have no picture. What a new kind has more of its own stays as it is. */
export function small(kind: Kind, g: THREE.BufferGeometry) {
  const n = g.attributes.normal as THREE.BufferAttribute, c = g.attributes.color as THREE.BufferAttribute, count = n.count, way = new Int8Array(count * 4), tone = new Half(count * 4), w = c.itemSize
  for (let i = 0; i < count; i++) for (let j = 0; j < 4; j++) { if (j < 3) way[i * 4 + j] = Math.round(127 * (n.array[i * 3 + j]! || 0)); tone[i * 4 + j] = j < w ? c.array[i * w + j]! : 1 }
  g.setAttribute('normal', new THREE.BufferAttribute(way, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(tone, 4)); if (kind === 'plain' || kind === 'glow') g.deleteAttribute('uv')
  return g
}
/** Shapes of small() as one, and nothing of it is kept beside the graphics card once it is there. */
export function joined(all: THREE.BufferGeometry[]) {
  const to = new THREE.BufferGeometry(), first = all[0]!
  for (const [name, a] of Object.entries(first.attributes) as [string, THREE.BufferAttribute][]) {
    const list = new (a.array.constructor as new (n: number) => List)(all.reduce((n, g) => n + g.attributes[name]!.array.length, 0))
    let at = 0; for (const g of all) { list.set(g.attributes[name]!.array as List, at); at += g.attributes[name]!.array.length }
    to.setAttribute(name, new THREE.BufferAttribute(list, a.itemSize, a.normalized))
  }
  to.computeBoundingSphere()
  for (const a of Object.values(to.attributes)) (a as THREE.BufferAttribute).onUpload(function (this: THREE.BufferAttribute) { this.array = new Float32Array(0) })
  return to
}
/** A box whose edges are worn off, r metres wide. The light goes softly over each edge, because the corners keep the way of their own side. */
export function bevelled(w: number, h: number, d: number, r: number) {
  const v: number[] = [], n: number[] = [], index: number[] = [], half = [w / 2, h / 2, d / 2], at = (c: number, side: number) => c * 3 + side
  for (let c = 0; c < 8; c++) for (let side = 0; side < 3; side++) for (let k = 0; k < 3; k++) { const s = (c >> k) & 1 ? 1 : -1; v.push(s * (half[k]! - (k === side ? 0 : r))); n.push(k === side ? s : 0) }
  const put = (a: number, b: number, c: number) => { // outside is where it points away from the middle
    const [p, q, s] = [a, b, c].map(i => new THREE.Vector3(v[i * 3], v[i * 3 + 1], v[i * 3 + 2])) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]
    if (q.clone().sub(p).cross(s.clone().sub(p)).dot(p.clone().add(q).add(s)) > 0) index.push(a, b, c); else index.push(a, c, b)
  }
  for (let side = 0; side < 3; side++) { const x = 1 << ((side + 1) % 3), y = 1 << ((side + 2) % 3), z = 1 << side
    for (const o of [0, z]) { put(at(o, side), at(o + x, side), at(o + x + y, side)); put(at(o, side), at(o + x + y, side), at(o + y, side)) }
    for (const o of [0, x, y, x + y]) { const a = (side + 1) % 3, b = (side + 2) % 3; put(at(o, a), at(o + z, a), at(o + z, b)); put(at(o, a), at(o + z, b), at(o, b)) } }
  for (let c = 0; c < 8; c++) put(at(c, 0), at(c, 1), at(c, 2))
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(48), 2)); g.setIndex(index)
  return g
}
/** How finely a thing is drawn. 0: all of it. 1: from so far away that a string is a pixel or two wide: round wood has four sides, a board has sharp edges, and of straw and leaves there are fewer and broader ones. 2: from further away still: only the forms and the colours. */
export type Fine = 0 | 1 | 2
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
  /** Food that hangs in the wind: the colour that it gets, and how far it is on its way there, 0 to 1. */
  dry: { to: V3; k: number } | null = null
  #on = false
  #still = false
  /** All that is drawn takes the same chances at each fineness, so each part stays in its place. */
  readonly fine: Fine
  constructor(seed: number, fine: Fine = 0) { this.#seed = (seed % 2147483646) + 1; this.fine = fine }
  rnd() { return (this.#seed = (this.#seed * 16807) % 2147483647) / 2147483647 }
  rr(a: number, b: number) { return a + (b - a) * this.rnd() }
  /** The next parts belong to this thing. far: how much of it is done, 0 to 1. */
  begin(b: Pick<Built, 'id' | 'craft'> & Partial<Built>, base: THREE.Matrix4, far = b.work === undefined ? 1 : done(b as Built)) { this.#end(); this.#seed = (hash(b.id) % 2147483646) + 1; this.#off = 1 - b.craft; this.#done = far; this.#wear = b.wear ?? 0; this.lies = null; this.dye = this.dry = null; this.base.copy(base) }
  #end() {
    const n = Math.ceil(this.#done * this.#now.reduce((n, p) => n + Number(!p.on), 0))
    let i = -1, gone = false
    for (const p of this.#now) {
      if (!p.on) { i++; gone = i >= n || (p.weak && ((i * 0.618034) % 1) < this.#wear * 0.75) }
      if (gone) p.g.dispose(); else { const l = this.#list.get(p.kind); if (l) l.push(p.g); else this.#list.set(p.kind, [p.g]) }
    }
    this.#now = []
  }
  /** Parts in the directions of another place, for example a wall. */
  at(m: THREE.Matrix4, f: () => void) { const was = this.base.clone(); this.base.multiply(m); f(); this.base.copy(was) }
  /** What f draws belongs to the last part. */
  with(f: () => void) { const was = this.#on; this.#on = true; f(); this.#on = was }
  /** What f draws has no crooked places: fields that meet at their edges. */
  still(f: () => void) { const was = this.#still; this.#still = true; f(); this.#still = was }
  /** own: the colour of each corner over that of the whole, or only what its face is. face: see WOOD and THIN. */
  put(kind: Kind, g: THREE.BufferGeometry, colour: V3, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], weak = false, vary = 0.28, own?: (i: number) => V3 | number, face = 0) {
    if (this.dry) { const l = 0.3 * colour[0] + 0.6 * colour[1] + 0.1 * colour[2], { to, k } = this.dry; colour = [0, 1, 2].map(i => colour[i]! + (to[i]! * l - colour[i]!) * k) as V3 }
    if (this.dye) { const l = 0.3 * colour[0] + 0.6 * colour[1] + 0.1 * colour[2]; colour = [this.dye[0] * l, this.dye[1] * l, this.dye[2] * l] }
    const c = this.#still ? 0 : this.#off, j = (k: number) => (this.rnd() - 0.5) * k * c, like = own && g.index ? g.index.array : null, flat = g.index ? g.toNonIndexed() : g, n = flat.attributes.position!.count, k = 1 + vary * (this.rnd() - 0.5), old = kind === 'glow' ? 0 : this.#wear
    flat.applyMatrix4(turned([p[0] + j(0.03), p[1] + j(0.025), p[2] + j(0.03)], [r[0] + j(0.13), r[1] + j(0.13), r[2] + j(0.13)], M)).applyMatrix4(this.base)
    if (this.lies) { const a = flat.attributes.position!; for (let i = 0; i < n; i++) a.setY(i, a.getY(i) + this.lies(a.getX(i), a.getZ(i))); flat.computeVertexNormals() }
    const size = kind === 'wood' || kind === 'plain' ? 4 : 3, all = new Float32Array(n * size), tone = colour.map((v, i) => v * k * (1 - old + old * OLD[i]!))
    for (let i = 0; i < n; i++) {
      const o = own?.(like ? like[i]! : i), c = typeof o === 'object' ? o : null, f = typeof o === 'number' ? o : face, pale = kind === 'wood' && f === WOOD.cut ? 1.9 : 1
      for (let j = 0; j < 3; j++) all[i * size + j] = tone[j]! * (c ? c[j]! : pale)
      if (size === 4) all[i * size + 3] = f + (kind === 'wood' ? 0.9 * old : 0)
    }
    flat.setAttribute('color', new THREE.BufferAttribute(all, size))
    this.#now.push({ kind, g: flat, weak, on: this.#on })
  }
  /** A board with its grain along the longest side. */
  board(w: number, h: number, d: number, p: V3, colour = LIGHT, r: V3 = [0, 0, 0], weak = false) {
    const g = this.fine ? new THREE.BoxGeometry(w, h, d) : bevelled(w, h, d, Math.min(0.009, w / 4, h / 4, d / 4)), a = g.attributes.position!, n = g.attributes.normal!, uv = g.attributes.uv!, o = this.rnd() * 5, size = [w, h, d], long = size.indexOf(Math.max(...size))
    for (let i = 0; i < a.count; i++) {
      const N = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs), P = [a.getX(i), a.getY(i), a.getZ(i)], face = N.indexOf(Math.max(...N)), [x, y] = [0, 1, 2].filter(k => k !== face) as [number, number], up = x === long ? x : y, side = up === y ? x : y
      uv.setXY(i, P[side]! / 0.9 + o, P[up]! / 0.9 + o * 1.7)
    }
    this.put('wood', g, colour, p, r, weak)
  }
  /** A branch: round, not quite straight, a little thinner at the top, with the places where smaller ones were broken off. Its ends are cut: pale wood with rings. It stands on its lower end. */
  branch(r: number, l: number, p: V3, colour = BARK, turn: V3 = [0, 0, 0], bend = r * 0.35, burned = 0) {
    if (this.fine) return this.#pole(r, l, p, colour, turn, bend, burned)
    const s = this.rnd() * 6, thick = r > 0.03, sides = r > 0.06 ? 10 : r < 0.015 ? 4 : r < 0.022 ? 5 : r < 0.035 ? 6 : 8, up = thick ? 4 : l > 0.5 ? 3 : 2, g = new THREE.CylinderGeometry(r * 0.85, r, l, sides, up), a = g.attributes.position!, uv = g.attributes.uv!, skin = (sides + 1) * (up + 1)
    const off = (y: number): [number, number] => [bend * Math.sin(y * 4 + s), bend * Math.cos(y * 5 + s)]
    for (let i = 0; i < a.count; i++) {
      const y = a.getY(i) / l, w = Math.atan2(a.getZ(i), a.getX(i)), k = 1 + 0.1 * Math.sin(y * 9 + s + w * 2), [dx, dz] = off(y)
      a.setXYZ(i, a.getX(i) * k + dx, a.getY(i) + l / 2, a.getZ(i) * k + dz)
      if (i < skin) uv.setXY(i, uv.getX(i) * 0.35 + s, uv.getY(i) * l)
    }
    const all: THREE.BufferGeometry[] = [g], own = a.count
    if (r > 0.02 && l > 0.45) for (let i = 0; i < (thick && l > 0.9 ? 2 : 1); i++) { // short stubs
      const y = 0.2 + 0.55 * ((s * 3.7 + i * 0.47) % 1), w = s * 5 + i * 2.6, q = r * 0.36, [dx, dz] = off(y - 0.5), out = r * 0.9, k = new THREE.CylinderGeometry(q * 0.8, q * 1.15, r * 0.75, 5, 1), u = k.attributes.uv!
      for (let j = 0; j < 12; j++) u.setXY(j, u.getX(j) * 0.35 + s, u.getY(j) * 0.06)
      all.push(k.rotateZ(-Math.PI / 2 + 0.7).rotateY(-w).translate(Math.cos(w) * out + dx, y * l, Math.sin(w) * out + dz))
    }
    const whole = all.length > 1 ? mergeGeometries(all) : g, one = (all[1]?.attributes.position!.count ?? 1)
    whole.computeVertexNormals()
    const tall = burned ? Array.from({ length: whole.attributes.position!.count }, (_, i) => Math.min(1, Math.max(0, (whole.attributes.position!.getY(i) / l - 1 + burned) / 0.25))) : null, order = tall && whole.index ? [...whole.index.array] : null
    this.put('wood', whole, colour, p, turn, false, 0.28, i => (i < skin || (i >= own && (i - own) % one < 12) ? WOOD.bark : WOOD.cut))
    if (tall) { const a = this.#now.at(-1)!.g.attributes.color!; for (let i = 0; i < a.count; i++) { const k = 1 - 0.86 * tall[order ? order[i]! : i]!; a.setXYZ(i, a.getX(i) * k, a.getY(i) * k, a.getZ(i) * k) } }
  }
  /** The same branch from far away: three or four sides and no small ones, as wide as the round one. */
  #pole(r: number, l: number, p: V3, colour: V3, turn: V3, bend: number, burned: number) {
    const s = this.rnd() * 6, sides = this.fine === 1 ? 4 : 3, wide = r * (sides === 4 ? 1.11 : 1.2), shut = r > 0.045, g = new THREE.CylinderGeometry(wide * 0.87, wide, l, sides, burned ? 3 : 1, !shut), a = g.attributes.position!, uv = g.attributes.uv!, skin = (sides + 1) * (burned ? 4 : 2)
    for (let i = 0; i < a.count; i++) { const y = a.getY(i) / l; a.setXYZ(i, a.getX(i) + bend * Math.sin(y * 4 + s), a.getY(i) + l / 2, a.getZ(i) + bend * Math.cos(y * 5 + s)); if (i < skin) uv.setXY(i, uv.getX(i) * 0.35 + s, uv.getY(i) * l) }
    const black = burned ? Array.from({ length: a.count }, (_, i) => 1 - 0.86 * Math.min(1, Math.max(0, (a.getY(i) / l - 1 + burned) / 0.25))) : null, order = black ? [...g.index!.array] : null
    this.put('wood', g, colour, p, turn, false, 0.28, i => (i < skin ? WOOD.bark : WOOD.cut))
    if (black) { const c = this.#now.at(-1)!.g.attributes.color!; for (let i = 0; i < c.count; i++) { const k = black[order![i]!]!; c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k) } }
  }
  /** A branch from one point to another. burned: the part of it that is black at its far end. */
  pole(a: V3, b: V3, r: number, colour = BARK, burned = 0) {
    A.set(...a); B.set(...b).sub(A)
    const l = B.length(), was = this.base.clone()
    this.base.multiply(M.compose(A, Q.setFromUnitVectors(UP, B.normalize()), ONE)); this.branch(r, l, [0, 0, 0], colour, undefined, undefined, burned); this.base.copy(was)
  }
  /** A thin stick that goes in and out between the upright ones, along x. */
  woven(l: number, r: number, way: number, p: V3, colour = BARK) {
    const steps = this.fine === 2 ? 1 : Math.ceil(l / 0.15) + (this.fine ? 1 : 0), g = new THREE.CylinderGeometry(r * (this.fine ? 1.1 : 0.8), r * (this.fine ? 1.15 : 1), l, this.fine ? 3 : 4, this.fine ? Math.ceil(steps / 2) : steps, true).rotateZ(Math.PI / 2), a = g.attributes.position!
    if (this.fine === 1) for (let i = 0; i < a.count; i++) { const x = a.getX(i), at = Math.round((x - 0.15) / 0.3) * 0.3 + 0.15; if (Math.abs(x) < l / 2 - 0.01) a.setX(i, Math.max(-l / 2, Math.min(l / 2, at))) } // a corner where it is furthest out
    if (this.fine < 2) for (let i = 0; i < a.count; i++) a.setZ(i, a.getZ(i) + 0.034 * way * Math.sin((a.getX(i) / 0.3) * Math.PI))
    g.computeVertexNormals(); this.put('wood', g, colour, p, [0, 0, 0], false, 0.28, undefined, WOOD.bark)
  }
  stone(r: number, p: V3, flat = 0.7, colour = GREY, fine = true) {
    const g = new THREE.SphereGeometry(r, this.fine ? 7 - this.fine : fine ? 10 : 7, this.fine ? 5 - this.fine : fine ? 7 : 5), a = g.attributes.position!, s = this.rnd() * 9
    for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = 1 + 0.13 * Math.sin((x * 3 + s) / r) * Math.cos((z * 2.3 - s) / r) + 0.07 * Math.sin((y * 5 + x) / r + s); a.setXYZ(i, x * k, y * k * flat, z * k) }
    g.computeVertexNormals()
    this.put('stone', g, colour, p, [0, s, 0])
  }
  /** Straw or reed: many thin blades that lie side by side and point down from the top, dark where they are packed and thin at their ends. w: how broad, l: how long. It lies on x and y. */
  thatch(w: number, l: number, p: V3, r: V3, colours: number[], n = 14) {
    const v: number[] = [], c: number[] = [], col = new THREE.Color()
    n = Math.round(n * 1.6)
    const each = this.fine === 2 ? 4 : this.fine ? 3 : 1, broad = [1, 2.6, 3.2][this.fine]! // far away some broad ones stand for many
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1) - 0.5) * w + this.rr(-0.02, 0.02), t = 0.0085 + 0.0075 * this.rnd(), d = this.rr(-0.06, 0.06), z = this.rr(0, 0.035), e = l * this.rr(0.72, 1.08), k = (0.62 + 0.6 * this.rnd()) * (i % 7 === 3 ? 0.6 : 1) * (this.fine === 2 ? 0.85 : 1), b = 0.02 * Math.sin(i * 2.3)
      if (i % each) continue
      col.set(colours[i % colours.length]!)
      const T = t * broad, A = [x - T, 0, z], B = [x + T, 0, z], C = [x + d + b + T * (this.fine ? 0.7 : 0.35), -e, z + 0.02], D = [x + d + b - T * (this.fine ? 0.7 : 0.35), -e * 0.97, z + 0.016]
      v.push(...A, ...D, ...C, ...A, ...C, ...B)
      for (const q of [0.48, 1.2, 1.2, 0.48, 1.2, 0.48]) c.push(col.r * k * q, col.g * k * q, col.b * k * q)
    }
    this.sheet(v, c, p, r, true, THIN)
  }
  /** Loose leaves in one shape: n of them, each in its place. */
  leaves(n: number, at: (i: number) => { p: V3; r: V3; s: number }, colours: number[], weak = true) {
    const v: number[] = [], c: number[] = [], m = new THREE.Matrix4(), q = new THREE.Vector3(), col = new THREE.Color()
    for (let i = 0; i < n; i++) {
      const o = at(i), k = 0.75 + 0.5 * this.rnd()
      if (n > 3 && i % (2 ** this.fine)) continue
      turned(o.p, o.r, m); col.set(colours[(i >> this.fine) % colours.length]!); if (n > 3) o.s *= [1, 1.35, 1.8][this.fine]!
      for (const [x, y, z] of [[0, 0, -0.5], [0.24, 0.06, 0], [0, 0, 0.5], [0, 0, -0.5], [0, 0, 0.5], [-0.24, 0.06, 0]]) { q.set(x! * o.s, y! * o.s, z! * o.s).applyMatrix4(m); v.push(q.x, q.y, q.z); c.push(col.r * k, col.g * k, col.b * k) }
    }
    this.sheet(v, c, [0, 0, 0], [0, 0, 0], weak, THIN)
  }
  /** Loose triangles, each corner with its own colour. */
  sheet(v: number[], c: number[], p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], weak = false, thin = 0) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((v.length / 3) * 2), 2)); g.computeVertexNormals()
    this.put('plain', g, [1, 1, 1], p, r, weak, 0.28, i => [c[i * 3]!, c[i * 3 + 1]!, c[i * 3 + 2]!], thin)
  }
  /**
   * A string round two pieces of wood where they cross: turns to both sides, and two ends with loose fibres. at: between their middles. a and b: the ways that they go, ra and rb: how thick they are. apart: from the middle of one to the middle of the other. Without b it goes round one piece.
   * It belongs to the part before it.
   */
  lash(at: V3, a: V3, b: V3 | null, ra: number, rb: number, tie: number, turns = 2, apart = 0) {
    const u = new THREE.Vector3(...a).normalize(), w = b ? new THREE.Vector3(...b).normalize() : new THREE.Vector3(Math.abs(u.y) > 0.7 ? 1 : 0, Math.abs(u.y) > 0.7 ? 0 : 1, 0), n = u.clone().cross(w).normalize(), s = this.rnd() * 6, t = 0.0055 + 0.05 * Math.min(ra, 0.05), v: number[] = [], c: number[] = [], C = new THREE.Color(tie), SEG = 7
    if (this.fine === 2) { for (let i = 0; i < 7; i++) this.rnd(); return } // too thin to be seen, and it takes the same chances
    const face = (x: THREE.Vector3[], k: number[]) => x.forEach((q, i) => { v.push(q.x, q.y, q.z); c.push(C.r * k[i]!, C.g * k[i]!, C.b * k[i]!) })
    /** One turn: a ring that is as long along d as it must be, and as deep as both. */
    const ring = (d: THREE.Vector3, along: THREE.Vector3, wide: number, deep: number, off: number, tone: number) => {
      const rows = Array.from({ length: SEG + 1 }, (_, i) => { const h = (i / SEG) * 6.2832, m = d.clone().multiplyScalar(Math.cos(h) * wide).addScaledVector(n, Math.sin(h) * deep).addScaledVector(along, off + 0.3 * t * Math.sin(h * 3 + s)), o = d.clone().multiplyScalar(Math.cos(h)).addScaledVector(n, Math.sin(h)).normalize(); return [m.clone().addScaledVector(o, t), m.clone().addScaledVector(along, t).addScaledVector(o, -0.3 * t), m.clone().addScaledVector(along, -t).addScaledVector(o, -0.3 * t)] as const })
      for (let i = 0; i < SEG; i++) { const p = rows[i]!, q = rows[i + 1]!, k = tone * (i % 2 ? 0.8 : 1.15), D = 0.5; face([p[0], p[1], q[1], p[0], q[1], q[0]], [1, D, D, 1, D, 1].map(o => o * k)); face([p[0], q[0], q[2], p[0], q[2], p[2]], [1, 1, D, 1, D, D].map(o => o * k)) }
    }
    const deep = b ? Math.max(ra, rb) + apart / 2 : ra
    if (this.fine) { // one flat band for all the turns
      const band = (d: THREE.Vector3, along: THREE.Vector3, wide: number, deep: number) => { const h = turns * 1.05 * t, at = (i: number, s: number) => { const a = (i / 4) * 6.2832 + 0.785, k = 1.12; return d.clone().multiplyScalar(Math.cos(a) * (wide * k + t)).addScaledVector(n, Math.sin(a) * (deep * k + t)).addScaledVector(along, s * h) }; for (let i = 0; i < 4; i++) face([at(i, -1), at(i, 1), at(i + 1, 1), at(i, -1), at(i + 1, 1), at(i + 1, -1)], [0.8, 0.8, 0.8, 0.8, 0.8, 0.8]) }
      if (b) for (const way of [1, -1]) { const d = u.clone().addScaledVector(w, way).normalize(); band(d, d.clone().cross(n), 1.1 * Math.max(ra, rb) + 0.2 * Math.min(ra, rb), deep) } else band(w, u, ra, ra)
      return this.with(() => this.still(() => this.sheet(v, c, at)))
    }
    if (b) for (const way of [1, -1]) { const d = u.clone().addScaledVector(w, way).normalize(), along = d.clone().cross(n), wide = 1.1 * Math.max(ra, rb) + 0.2 * Math.min(ra, rb); for (let i = 0; i < turns; i++) ring(d, along, wide, deep * (way > 0 ? 0.96 : 1.04), (i - (turns - 1) / 2) * 2.1 * t, 0.85 + 0.12 * i) }
    else for (let i = 0; i < turns; i++) ring(w, u, ra, ra, (i - (turns - 1) / 2) * 2.05 * t, 0.85 + 0.25 * ((i * 0.618) % 1))
    for (const way of [1, -1]) { // the ends
      const from = n.clone().multiplyScalar(deep * 0.9 + t).addScaledVector(w, way * ra * 0.5), l = 0.035 + 0.02 * Math.abs(Math.sin(s * 3 + way)), side = w.clone().multiplyScalar(way * 0.6).addScaledVector(u, 0.35 * Math.sin(s + way)).addScaledVector(n, 0.5), mid = from.clone().addScaledVector(side, l * 0.6), x = u.clone().multiplyScalar(t * 0.7)
      face([from.clone().add(x), from.clone().sub(x), mid.clone().sub(x), from.clone().add(x), mid.clone().sub(x), mid.clone().add(x)], [0.8, 0.8, 1, 0.8, 1, 1])
      for (let i = -1; i < 2; i++) { const end = mid.clone().addScaledVector(side, l * 0.5).addScaledVector(u, i * 0.012); end.y -= l * (0.55 + 0.2 * i); face([mid.clone().add(x), mid.clone().sub(x), end], [1, 1, 1.35]) }
    }
    this.with(() => this.still(() => this.sheet(v, c, at)))
  }
  /** A piece of bark, bent like the tree it came from. It lies on x and y. */
  bark(w: number, l: number, p: V3, r: V3, colour: V3 = [0.95, 0.68, 0.5], weak = true) {
    const g = new THREE.PlaneGeometry(w, l, this.fine ? 2 : 5, this.fine ? 1 : 2), side = g.index!.count, a = g.attributes.position!, s = this.rnd() * 5, uv = g.attributes.uv!
    for (let i = 0; i < a.count; i++) { const x = a.getX(i) / w; a.setZ(i, 0.09 * w * Math.cos(x * 3) + 0.008 * Math.sin(a.getY(i) * 11 + s)); uv.setXY(i, uv.getX(i) * w + s, uv.getY(i) * l) }
    g.computeVertexNormals()
    const back = g.clone().scale(-1, 1, 1); back.computeVertexNormals()
    this.put('wood', mergeGeometries([g.toNonIndexed(), back.toNonIndexed().translate(0, 0, -0.004)]), colour, p, r, weak, 0.28, i => (i < side ? WOOD.bark : WOOD.plank)) // rough outside, smooth inside
  }
  /** A ball and a round rod for small things, with fewer corners from far away. */
  ball(r: number, a = 10, b = 7) { return new THREE.SphereGeometry(r, this.fine ? Math.min(a, 7 - this.fine) : a, this.fine ? Math.min(b, 5 - this.fine) : b) }
  rod(a: number, b: number, h: number, n = 8, up = 1) { return new THREE.CylinderGeometry(a, b, h, this.fine ? Math.min(n, 6 - this.fine) : n, this.fine ? 1 : up) }
  plain(g: THREE.BufferGeometry, colour: number, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], kind: Kind = 'plain') { const c = new THREE.Color(colour); this.put(kind, g, [c.r, c.g, c.b], p, r) }
  /** A shape with its own colour in each corner. */
  painted(g: THREE.BufferGeometry, own: (i: number) => V3, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], kind: Kind = 'plain', thin = 0) { this.put(kind, g, [1, 1, 1], p, r, false, 0.2, own, thin) }
  merged(kind: Kind) { this.#end(); const l = this.#list.get(kind); return l ? mergeGeometries(l) : null }
  /** All parts of a material as one shape, for each material. */
  all(): Made { return new Map(KINDS.flatMap(k => { const g = this.merged(k); return g ? [[k, g] as const] : [] })) }
  /** Adds a mesh for each material to a group. */
  into(to: THREE.Object3D, materials: Record<Kind, THREE.Material>) {
    for (const k of KINDS) { const g = this.merged(k); if (g) { const a = new THREE.Mesh(g, materials[k]); a.castShadow = k !== 'glow'; a.receiveShadow = true; to.add(a) } }
  }
}
