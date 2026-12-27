import * as THREE from 'three'
import { ground, numbers, steep } from '../shared/land.ts'
import { sourcesNear } from '../shared/nature.ts'
import { terrain, type Cave } from '../shared/terrain.ts'
import { chance } from '../shared/weather.ts'
import { changes } from './ground.ts'
import { lean } from './ground-draw.ts'
import { air, image, material, NO_MIRROR, type Extra, type Lines, type Piece, type Quality } from './air.ts'
import { bush, TWIG } from './species.ts'
import { GUST, LIVING, SOFT, twigs } from './twigs.ts'

/**
 * Grass, flowers, ferns, low shrubs and old leaves. They stand only round the camera: squares that are filled when the camera comes near.
 * A square always gets the same plants, so each window shows the same land. One out of view costs nothing, and one far away has fewer copies.
 */
const PATCH = 4 // what grows is the same inside a patch of 4 m
export type Weights = { forest: number; stone: number; pine: number; berry: number; clay: number; meadow: number; middle: number }
/** What grows at a point, from the kinds of land there. */
export function weights(x: number, z: number): Weights { const k = terrain().kinds(x, z); return { forest: k['old forest'], stone: k['stone hill'], pine: k['pine slope'], berry: k['berry slope'], clay: k['clay bank'], meadow: k['wild meadow'], middle: k.garden } }
/** The kinds of land round the camera as a picture for the grass: one dot for each 4 m, and it repeats, so a dot is written again only when the camera has moved on. */
const DOTS = 32
class Round {
  #dots = new Uint8Array(DOTS * DOTS * 4)
  #has = new Array<string>(DOTS * DOTS).fill('')
  #map = new THREE.DataTexture(this.#dots, DOTS, DOTS)
  constructor() { Object.assign(this.#map, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true }); air.kinds.value = this.#map }
  update(x: number, z: number) {
    const ci = Math.floor(x / PATCH), cj = Math.floor(z / PATCH), n = DOTS / 2 - 1
    let fresh = false
    for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) {
      const k = (((j % DOTS) + DOTS) % DOTS) * DOTS + (((i % DOTS) + DOTS) % DOTS), key = `${i},${j}`
      if (this.#has[k] === key) continue
      this.#has[k] = key; fresh = true
      const w = weights((i + 0.5) * PATCH, (j + 0.5) * PATCH)
      this.#dots.set([w.forest * 255, w.stone * 255, w.pine * 255, w.meadow * 255], k * 4)
    }
    if (fresh) this.#map.needsUpdate = true
  }
}
type Kind = {
  g: THREE.BufferGeometry; low?: THREE.BufferGeometry; m: THREE.Material; full: number; end: number; fine: number; most: number // in one square; many() is for 8 m x 8 m
  many: (w: Weights) => number; size: (w: Weights, k: number) => number; over: boolean; thin?: true; far: number; from?: number; what: 'grass' | 'flower' | 'leaf' | 'green' | 'fern'; clump?: number; away?: number; flat?: true; side: number // over: its two forms change by how far it is over the ground, so its height is not counted. away: so far from a fern that he can take. thin: a high one does not get as much wider. full, end: up to how many metres from the camera all of them stand, and where the last ones end. fine: up to where one has its fine form, 0: it has only one. All that are so near are one thing to draw, see near. side: of a square: small for the thick grass, large for the rest, which saves draw calls. from: only further away than this
  free: THREE.InstancedMesh[]; seed: number; near?: Near
}
/** Where nothing grows, because something of his is there. near: the circles in which that is. key: how his things look, where: only the places. */
export type Bare = { key: string; where: string; at: (x: number, z: number) => boolean; near: { x: number; z: number; r: number }[]; low?: (x: number, z: number) => number } // low: how much of its size a plant has there, 0: none
/** The plants of one kind round the camera that have their fine form: all in a small circle (list), and of those the ones in view in the mesh. */
type Near = { mesh: THREE.InstancedMesh; list: number[][] }
type Square = { a: THREE.InstancedMesh; n: number; ranks: Float32Array; kind: Kind; x: number; z: number }

/** A tuft of grass. uv: a number of its own for each blade, and how high the point is. */
function tuft(blades: number, wide: number, seed: number) {
  const { rnd, rr } = numbers(seed), v: number[] = [], n: number[] = [], uv: number[] = []
  for (let i = 0; i < blades; i++) {
    const own = rnd(), a = rnd() * 6.283, r = 0.3 * Math.sqrt(rnd()), h = rr(0.1, 0.27), w = rr(0.005, 0.009) * wide, d = rnd() * 6.283, l = h * rr(0.15, 0.65)
    const x = r * Math.cos(a), z = r * Math.sin(a), sx = -Math.sin(d) * w, sz = Math.cos(d) * w, lx = Math.cos(d) * l, lz = Math.sin(d) * l
    const A = [x - sx, 0, z - sz], B = [x + sx, 0, z + sz], C = [x + lx * 0.35 + sx * 0.75, h * 0.6, z + lz * 0.35 + sz * 0.75], D = [x + lx * 0.35 - sx * 0.75, h * 0.6, z + lz * 0.35 - sz * 0.75], T = [x + lx, h, z + lz]
    const faces: [number[], number][] = wide > 1 ? [[A, 0], [B, 0], [T, 1]] : [[A, 0], [B, 0], [C, 0.6], [A, 0], [C, 0.6], [D, 0.6], [D, 0.6], [C, 0.6], [T, 1]]
    for (const [p, t] of faces) { v.push(...p); n.push(Math.cos(d) * 0.3, 0.95, Math.sin(d) * 0.3); uv.push(own, t) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return g
}
type V3 = [number, number, number]
/** Small plants made of single triangles, all with one material. uv: is it a petal, and how much the wind moves the point. */
class Plant {
  #p: number[] = []; #n: number[] = []; #c: number[] = []; #uv: number[] = []
  tri(a: V3, b: V3, c: V3, colour: V3, n: V3, bend: [number, number, number], petal = 0, dark = 0.55) { // the first point is where it grows from, and darker
    for (const [p, k, w] of [[a, dark, bend[0]], [b, 1, bend[1]], [c, 1, bend[2]]] as const) { this.#p.push(...p); this.#n.push(...n); this.#c.push(colour[0] * k, colour[1] * k, colour[2] * k); this.#uv.push(petal, w) }
  }
  get form() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.#p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.#n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.#c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.#uv, 2))
    return g
  }
}
const up = (x: number, z: number, y = 1): V3 => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l] }
/** The small leaves on both sides of a frond. at: a point of it, wide: how long the small leaves are there. */
function frond(o: Plant, at: (t: number, side: number, lift?: number) => V3, pairs: number, from: number, wide: (t: number) => number, green: V3, n: (e: number) => V3, lift: () => number, wind: number, foot: number, deep = 1) { // deep: how light it is at its foot
  o.tri(at(0, foot), at(0, -foot), at(0.75, 0), [green[0] * 0.9, green[1] * 0.75, green[2]], n(0), [0, 0, 0.5 * wind], 0, 0.7)
  for (let k = 0; k < pairs; k++) { const t = from + ((0.98 - from) * k) / pairs, w = wide(t), step = 0.55 / pairs, d = deep + (1 - deep) * t ** 1.3, own: V3 = [green[0] * d, green[1] * d, green[2] * d]; for (const e of [-1, 1]) o.tri(at(t, 0), at(t + step, 0), at(t + step * 2, e * w, w * lift()), own, n(e), [t * 0.6 * wind, t * 0.6 * wind, t * wind], 0, 0.62) }
  o.tri(at(0.96, 0.01), at(0.96, -0.01), at(1.04, 0), green, n(0), [0.9 * wind, 0.9 * wind, wind], 0, 0.9)
}
/** One part of the fern that he can take: high light green fronds that stand up like a funnel, and one young tip that is still curled. Five parts, each turned a little, make a full one. */
export function clump() {
  const o = new Plant(), { rr } = numbers(56)
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + rr(-0.14, 0.14), l = [0.84, 0.7, 0.78][i]!, wide = [1, 0.62, 1.25][i]!, c = Math.cos(a), s = Math.sin(a), tone = [1.05, 0.78, 0.92][i]!
    frond(o, (t, side, lift = 0) => { const out = 0.04 + wide * (0.14 * t + 0.3 * t ** 2.6) - lift * 0.5, y = l * (1.22 * t - 0.22 * t ** 4) + Math.abs(side) * 0.25; return [c * out - s * side, y, s * out + c * side] }, 22, 0.14, t => 0.145 * Math.min(1, t * 1.55) ** 1.5 * Math.min(1, (1.03 - t) * 2.6) ** 0.8 * rr(0.9, 1.06), [0.33 * tone, 0.60 * tone, 0.075 * tone], e => up(c * 0.5 - s * e * 0.25, s * 0.5 + c * e * 0.25), () => rr(-0.1, 0.4), 1, 0.008, 0.38)
  }
  const a = 1.05, c = Math.cos(a), s = Math.sin(a), high = 0.42, green: V3 = [0.36, 0.50, 0.10], path = (k: number, w: number): V3 => { // a stem, and then a turn and a half that gets smaller
    const q = Math.max(0, k - 3) * 0.95, d = 0.052 * (1 - q / 11), out = k < 3 ? 0.05 + 0.03 * k : 0.14 + 0.05 - Math.cos(q) * d, y = k < 3 ? (high * k) / 3 : high + Math.sin(q) * d, u = k < 3 ? 1 : Math.cos(q), v = k < 3 ? 0 : -Math.sin(q)
    return [c * (out + u * w), y + v * w, s * (out + u * w)] }
  for (let k = 0; k < 12; k++) { const w = 0.009, n = up(c * 0.3, s * 0.3), b = Math.min(1, k / 12) * 0.4; o.tri(path(k, -w), path(k, w), path(k + 1, w), green, n, [b, b, b], 0, 0.9); o.tri(path(k, -w), path(k + 1, w), path(k + 1, -w), green, n, [b, b, b], 0, 0.9) }
  return o.form
}
/** One part of the herbs that he can take, a lavender: thin grey-green stems with narrow leaves, and on each a spike of small blue flowers in rings. Four parts stand together in a full one. */
export function lavender() {
  const o = new Plant(), { rr } = numbers(58), STEMS = 14, blues: V3[] = [[0.15, 0.09, 0.45], [0.22, 0.14, 0.55], [0.11, 0.065, 0.35]], pale: V3 = [0.5, 0.42, 0.8]
  for (let i = 0; i < STEMS; i++) {
    const a = i * 2.4 + rr(-0.3, 0.3), k = Math.sqrt((i + 0.5) / STEMS), c = Math.cos(a), s = Math.sin(a), h = rr(0.3, 0.43) * (1.05 - 0.2 * k), tone = rr(0.8, 1.2), grey: V3 = [0.17 * tone, 0.24 * tone, 0.13 * tone], blue = blues[i % 3]!
    const at = (t: number): V3 => { const out = 0.045 * k + 0.13 * k * t ** 1.3; return [c * out, h * t, s * out] }, by = (p: V3, q: number, d: number, y: number): V3 => [p[0] + Math.cos(q) * d, p[1] + y, p[2] + Math.sin(q) * d]
    for (const q of [a, a + 1.57]) o.tri(by(at(0), q, 0.003, 0), by(at(0), q, -0.003, 0), at(0.98), grey, up(c * 0.4, s * 0.4), [0, 0, 1], 0, 0.6)
    for (let j = 0; j < 8; j++) { const t = 0.03 + 0.068 * j, p = at(t), q = j * 2.2 + i, l = rr(0.05, 0.085) * (1.15 - t), w = 0.0042; const mid = by(p, q, l * 0.45, l * 0.62), side: V3 = [-Math.sin(q) * w, 0, Math.cos(q) * w]; for (const e of [-1, 1]) o.tri(p, [mid[0] + side[0] * e, mid[1], mid[2] + side[2] * e], by(p, q, l * 0.8, l * 0.95), grey, up(Math.cos(q) * 0.4, Math.sin(q) * 0.4), [t * t, t * t, t], 0, 0.6) }
    for (let r = 0; r < 10; r++) for (let j = 0, t = r ? 0.75 + 0.026 * r : 0.68, p = at(t), w = 0.0115 * (0.7 + 0.5 * Math.sin(Math.PI * (0.2 + 0.072 * r))); j < 4; j++) { // one ring stands alone under the spike
      const q = j * 1.571 + r * 0.8 + rr(-0.3, 0.3), petal = by(p, q, w, 0.0095), wide = 0.55, m = rr(0.8, 1.25), own = (j * 2 + r) % 7 === 6 ? pale : blue, n = up(Math.cos(q), Math.sin(q), 0.7)
      o.tri(by(p, q, 0.001, -0.002), by(p, q - wide, w * 0.85, 0.006), petal, [own[0] * m, own[1] * m, own[2] * m], n, [t, t, t], 0, 0.6); o.tri(by(p, q, 0.001, -0.002), petal, by(p, q + wide, w * 0.85, 0.006), [own[0] * m * 0.8, own[1] * m * 0.8, own[2] * m * 0.8], n, [t, t, t], 0, 0.6)
    }
  }
  return o.form
}
/** What he can take keeps its colour all the year, and the snow does not press it down. */
export const clumpSkin = (fade: Lines) => material({ vertexColors: true, side: THREE.DoubleSide }, { dull: true, snow: 0.12, through: 0.85, vhead: GUST, vbody: 'vec2 vP=instanceMatrix[3].xz;transformed.xz+=uv.y*uv.y*(.02+.06*uYear.z*gustAt(vP))*vec2(sin(uTime*1.3+vP.x*3.),cos(uTime*1.1+vP.y*3.));', normal: SOFT, fade })
/** Flowers of the meadow: thin stems, some narrow leaves at the foot, and open flowers with a yellow middle. The shader gives the petals their colour. */
function bloom(stems: number, petals: number) {
  const o = new Plant(), { rnd, rr } = numbers(52), green: V3 = [0.13, 0.27, 0.05]
  for (let i = 0; i < stems; i++) {
    const a = i * 2.4 + rr(-0.4, 0.4), r = rr(0.03, 0.12), h = rr(0.17, 0.33), x = r * Math.cos(a), z = r * Math.sin(a), lx = 0.05 * Math.cos(a), lz = 0.05 * Math.sin(a), X = x + lx, Z = z + lz, wide = rr(0.026, 0.036), tilt = rr(0.1, 0.4), from = rnd() * 6
    o.tri([x - 0.003, 0, z], [X + 0.002, h, Z], [x + 0.003, 0, z + 0.002], green, up(0.2, 0.2), [0, 1, 0])
    const face = (q: number, d: number, y = 0): V3 => { const c = Math.cos(q) * d, s = Math.sin(q) * d; return [X + c, h + y + (c * Math.cos(a) + s * Math.sin(a)) * -tilt, Z + s] }
    for (let k = 0; k < petals; k++) { const q = from + (k / petals) * 6.283, w = 2.4 / petals; o.tri(face(q, 0.003), face(q - w, wide, 0.008), face(q + w, wide, 0.008), [1, 1, 1], up(Math.cos(a) * tilt, Math.sin(a) * tilt), [1, 1, 1], 1, 0.7) }
    for (let k = 0; k < 3; k++) o.tri(face(k * 2.1, 0.008, 0.007), face(k * 2.1 + 2.1, 0.008, 0.007), face(k * 2.1 + 4.2, 0.008, 0.009), [0.62, 0.4, 0.04], [0, 1, 0], [1, 1, 1], 0, 0.9)
    for (let k = 0; k < 2; k++) { const q = a + 1.5 + k * 2.6, l = rr(0.06, 0.12); o.tri([x, 0.01, z], [x + Math.cos(q - 0.12) * l * 0.7, l * 0.7, z + Math.sin(q - 0.12) * l * 0.7], [x + Math.cos(q + 0.06) * l, l * 0.8, z + Math.sin(q + 0.06) * l], green, up(0.1, 0.2), [0, 0.2, 0.3]) }
  }
  return o.form
}
/** Low leaves in threes, close to the ground. */
function clover(many: number) {
  const o = new Plant(), { rnd, rr } = numbers(53)
  for (let i = 0; i < many; i++) {
    const a = i * 2.4, r = 0.17 * Math.sqrt((i + 0.4) / many), x = r * Math.cos(a), z = r * Math.sin(a), h = rr(0.02, 0.055), t = rr(0.75, 1.2), from = rnd() * 6, wide = rr(0.022, 0.034), green: V3 = [0.085 * t, 0.165 * t, 0.034 * t]
    for (let k = 0; k < 3; k++) { const q = from + k * 2.094, p = (d: number, e: number, y: number): V3 => [x + Math.cos(q + e) * d, h + y, z + Math.sin(q + e) * d]; for (const e of [-1, 1]) o.tri(p(0, 0, 0), p(wide * 0.92, 0, 0), p(wide, e * 0.62, 0.008), green, up(Math.cos(q) * 0.2, Math.sin(q) * 0.2), [0.1, 0.1, 0.1], 0, 0.6) }
  }
  return o.form
}
/** High thin stems of grass in bloom, with a light, airy top. */
function plume(stems: number, hairs: number) {
  const o = new Plant(), { rr } = numbers(55)
  for (let i = 0; i < stems; i++) {
    const a = i * 2.4, r = rr(0.02, 0.11), h = rr(0.27, 0.4), x = r * Math.cos(a), z = r * Math.sin(a), lean = rr(0.05, 0.12), at = (t: number): V3 => [x + Math.cos(a) * lean * t * t, h * t, z + Math.sin(a) * lean * t * t]
    o.tri(at(0), [at(1)[0] + 0.001, h, at(1)[2]], [x + 0.0025, 0, z + 0.0025], [0.3, 0.31, 0.12], up(0.2, 0.1), [0, 1, 0])
    for (let k = 0; k < hairs; k++) { const t = 0.68 + (0.32 * k) / hairs, p = at(t), q = k * 2.4 + i, l = 0.05 * (1.2 - (t - 0.68) * 2.6); o.tri(p, [p[0] + Math.cos(q) * l, p[1] + l * 0.9, p[2] + Math.sin(q) * l], [p[0] + Math.cos(q + 0.07) * l * 0.95, p[1] + l * 1.04, p[2] + Math.sin(q + 0.07) * l * 0.95], [0.36, 0.27, 0.17], up(Math.cos(q) * 0.4, Math.sin(q) * 0.4), [t * t, t * t, t * t], 0, 0.8) }
  }
  return o.form
}
/** An old leaf: pointed, and bent along its middle. */
function oldLeaf() {
  const v: number[] = [], line = [[-0.05, 0, 0.004], [-0.022, 0.019, 0.013], [0.014, 0.02, 0.012], [0.052, 0, 0.012]] as const, mid = [[-0.05, 0], [-0.02, 0.002], [0.015, 0.001], [0.052, 0.012]] as const
  for (const e of [-1, 1]) for (let i = 0; i < 3; i++) { const A = [0, mid[i]![1], mid[i]![0]], B = [0, mid[i + 1]![1], mid[i + 1]![0]], C = [e * line[i]![1], line[i]![2], line[i]![0]], D = [e * line[i + 1]![1], line[i + 1]![2], line[i + 1]![0]]; if (i > 0) v.push(...A, ...C, ...B); if (i < 2) v.push(...B, ...C, ...D) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => (i % 3 === 1 ? 1 : i % 3 === 0 ? Math.sign(v[i]!) * 0.35 : 0)), 3))
  return g
}
/** The same plant with fewer triangles, for further away: points that are closer than a 32nd of the plant become one. It has the same data as the whole one, and only another list of triangles. */
function simpler(g: THREE.BufferGeometry, long: number) {
  const p = g.attributes.position!, uv = g.attributes.uv!, from = g.index!, cell = long / 32, first = new Map<string, number>(), list: number[] = [], had = new Set<string>()
  const same = Array.from({ length: p.count }, (_, i) => { const key = [p.getX(i) / cell, p.getY(i) / cell, p.getZ(i) / cell, uv.getX(i) * 10, uv.getY(i) * 10].map(Math.round).join(), k = first.get(key) ?? i; first.set(key, k); return k })
  for (let i = 0; i < from.count; i += 3) { const t = [0, 1, 2].map(q => same[from.getX(i + q)]!), key = [...t].sort().join(); if (new Set(t).size === 3 && !had.has(key)) { had.add(key); list.push(...t) } }
  const out = new THREE.BufferGeometry()
  for (const [k, a] of Object.entries(g.attributes)) out.setAttribute(k, a)
  out.setIndex(list)
  return out
}
/** What he can take from the ground must be easy to see: no plant stands over it, and the grass leaves the middle of it free. */
const LOW = new Set<string>(['stick', 'herbs', 'nuts', 'mushrooms', 'roots', 'stone', 'flat stone', 'flint', 'leaves', 'fern', 'seeds', 'fruit', 'resin', 'bark', 'vine', 'clay'])
/** How far it is from here to the nearest side of a square. */
const edge = (dx: number, dz: number, side: number) => Math.hypot(Math.max(0, Math.abs(dx) - side / 2), Math.max(0, Math.abs(dz) - side / 2))
const drift = (x: number, z: number, o: number) => Math.sin(x * 0.9 + o) * Math.cos(z * 0.8 - o * 2) + 0.5 * Math.sin(x * 2.1 - z * 1.7 + o)

/** Each plant has a number from 0 to 1 that comes from its place. Further away only those with a low number stand there, and the next ones grow up from the ground while one comes nearer. So no plant is there at once. The page has the same sum. */
const RANK = [7.317, 3.739] as const, EASE = 1.5, rank = (x: number, z: number) => { const r = x * RANK[0] + z * RANK[1]; return r - Math.floor(r) }
/** The share of the plants that stand at a distance. */
const share = (d: number, k: Pick<Kind, 'full' | 'end'>) => 1 - Math.min(1, Math.max(0, (d - k.full) / (k.end - k.full))) ** EASE
/** How a plant goes from its fine form to the simple one: grass blade by blade, and those that both forms have stand until the wide ones have grown up round them, what has a picture dot by dot in half a second, and else each one at its own distance. */
type Goes = 'blades' | 'dots' | 'each'
const ALL = { value: 1 }, EARLY = 2 // metres before the first plant of a square is seen it is there
const SAME = 10 // blades of a tuft that both of its forms have
const HALF = 0.55 // in the last part of its fine way a plant goes over to the simple form
const grows = (o: Extra, goes: Goes, uGrow: THREE.IUniform, uMuch: THREE.IUniform): Extra => ({
  ...o, uniforms: { ...o.uniforms, uEye: air.eye, uFade: air.fade, uGrow, uMuch }, vhead: `uniform vec3 uEye;uniform float uFade;uniform vec3 uGrow;uniform float uMuch;attribute float aForm;${o.vhead ?? ''}`,
  ...(goes === 'dots' && { fade: 'vFade=aForm>.5?vec2(0.,fine_):vec2(fine_,1.);' }),
  vbody: `${o.vbody ?? ''}vec3 at_=instanceMatrix[3].xyz;float off_=distance(at_,uEye),rank_=fract(dot(at_.xz,vec2(${RANK.join()}))),fine_=${goes === 'dots' ? `uGrow.z>0.?part_(at_.xz,uGrow.z*${1 - HALF / 2}):0.` : `uGrow.z>0.?clamp((uGrow.z-off_)/max(uGrow.z*(uFade>0.?${HALF}:0.),1e-4),0.,1.):0.`};
    transformed*=clamp((uMuch*(1.-pow(clamp((off_-uGrow.x)/(uGrow.y-uGrow.x),0.,1.),${EASE.toFixed(1)}))*(1.+uFade)-rank_)/max(uFade,1e-4),0.,1.);
    ${goes === 'blades' ? 'float blade_=aForm>1.5?ceil(fine_):clamp((fine_*1.3-uv.x)*3.4,0.,1.);if(aForm<.5)blade_=1.-blade_;if(blade_<=0.)transformed*=0.;else transformed.y*=blade_;' : goes === 'each' ? 'if((fract(rank_*17.)<fine_)!=(aForm>.5))transformed*=0.;' : 'if(aForm>.5?fine_<=0.:fine_>=1.)transformed*=0.;'}`,
})
/** For the shader: 1 is the fine form, and 2 the first points of it, which the simple form has too. */
const marked = (g: THREE.BufferGeometry, same = 0) => { const o = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) o.setAttribute(k, a); o.setIndex(g.index); return o.setAttribute('aForm', new THREE.BufferAttribute(new Float32Array(g.attributes.position!.count).fill(1).fill(2, 0, same), 1)) }

export class Cover {
  root = new THREE.Group()
  #kinds: Kind[] = []
  #squares = new Map<string, Square>()
  #flowers = { value: 1 }
  #leaves = { value: 0 }
  #blue = bush(41, [TWIG.blueberry], 12, 0.27, 0.27, 0.25, { dark: 0.35 }) // the blueberry plants, which lose their leaves
  #at = new THREE.Vector3(1e6, 0, 0)
  #bare: Bare = { key: '', where: '', at: () => false, near: [] }

  constructor(get: (n: string) => Piece[], scan: (n: string, bright?: number, leafy?: boolean, more?: Extra) => THREE.Material, q: Quality) {
    const rich = q.grass / 34000, add = ({ m, goes = 'each', ...k }: Omit<Kind, 'free' | 'seed' | 'most' | 'side' | 'm' | 'full' | 'end' | 'fine' | 'over'> & { side?: number; m: (o: (o: Extra) => Extra) => THREE.Material; goes?: Goes }) => {
      const side = k.side ?? 16, of = k.what === 'grass' ? Math.min(side, 8) : side, full = 0.12 * k.far + 0.7 * of, end = k.far + 0.5 * of - EARLY, fine = k.low && (rich === 1 || q.exact || (k.what !== 'flower' && k.what !== 'leaf')) /* on a small screen these keep the simple form */ ? (rich === 1 ? 1 : 0.7) * (k.what === 'grass' ? 11 : 5 + 0.35 * side) : 0, much = k.what === 'flower' ? this.#flowers : k.what === 'leaf' ? this.#leaves : ALL
      this.#kinds.push({ most: 0, ...k, side, full, end, fine, over: goes === 'dots', m: m(o => grows(o, goes, { value: new THREE.Vector3(full, end, fine) }, much)), free: [], seed: this.#kinds.length + 1 })
    }
    const blades = (grow: (o: Extra) => Extra, far = '') => material({ side: THREE.DoubleSide }, grow({
      dull: true, snow: 0.12, through: 0.75, uniforms: { uSmall: air.small, uTrod: air.trod, uTrods: air.trods, uKinds: air.kinds }, vhead: `varying vec3 vT;varying vec3 vC;uniform vec4 uSmall;uniform vec3 uTrod[8];uniform int uTrods;uniform sampler2D uKinds;${GUST}`,
      // The grass lies down where the hedgehog is, and in the snow. The colour comes from the place, the tuft and the blade, and is worked out here: a blade has few points and many dots.
      vbody: `vec2 vP=instanceMatrix[3].xz;vec4 K=texture2D(uKinds,vP/${(DOTS * PATCH).toFixed(1)});float own=fract(sin(dot(vP,vec2(12.99,78.23)))*43758.5),gust=gustAt(vP);
        transformed.xz+=uv.y*uv.y*(.05+.16*uYear.z*gust)*vec2(sin(uTime*1.3+6.*own+vP.x*.7+vP.y*.4)*.7+1.9*uYear.z*gust,cos(uTime*1.1+4.*own+vP.y*.8)*.7);
        transformed.y*=(1.-.45*uYear.y)*mix(.25,1.,smoothstep(.08,.42,min(distance(vP,uSmall.xy),distance(vP,uSmall.zw))));
        for(int i=0;i<uTrods;i++)transformed.y*=mix(.3,1.,smoothstep(uTrod[i].z*.55,uTrod[i].z*1.25,distance(vP,uTrod[i].xy)));
        float tall_=.5+.25*sin(vP.x*1.1+1.8*sin(vP.y*.9))+.25*sin(vP.y*1.37-vP.x*.6+1.3*sin(vP.x*.45));transformed.y*=(.85+1.05*tall_*tall_)*(.75+.55*fract(own*31.));${far} // high here and low there
        float n=.5+.25*sin(vP.x*.5+sin(vP.y*.37)*2.)+.25*sin(vP.y*.61-vP.x*.23),far_=.5+.5*sin(vP.x*.11+1.7*sin(vP.y*.083))*sin(vP.y*.13-vP.x*.047),wet_=smoothstep(-.12,-.42,instanceMatrix[3].y);
        vec3 high=mix(vec3(.135,.31,.035),vec3(.32,.42,.07),n);high=mix(high,vec3(.10,.24,.05),K.x*.6);high=mix(high,vec3(.27,.33,.13),K.y*.6);high=mix(high,mix(vec3(.22,.38,.055),vec3(.46,.39,.10),far_*.65+n*.35),K.w*.75);
        high=mix(high,vec3(.13,.30,.055),wet_*.7);high*=(.72+.5*own)*(.8+.4*uv.x);high=mix(high,vec3(.50,.40,.17),smoothstep(.80,.98,uv.x)*(.25+.5*K.w));high=mix(high,high*vec3(.65,.95,1.1),smoothstep(.25,.0,uv.x)*.8);
        vC=high*(.66+.55*uYear.z*gust);vT=vec3(uv.y,uYear.x*(.35+.4*n),max(uYear.y,uYear.w*.8)*(fract(uv.x*13.)<.6?.97:.2));`,
      head: 'varying vec3 vT;varying vec3 vC;', body: `diffuseColor.rgb=mix(vec3(.030,.052,.012),vC,.10+.94*smoothstep(.05,1.,vT.x));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.34,.11)*(.25+.75*vT.x),vT.y);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.79,.86),vT.z*smoothstep(.05,.7,vT.x));`, normal: SOFT,
    }))
    add({ g: tuft(24, 1, 11), low: tuft(SAME, 2.5, 11), m: o => blades(o), goes: 'blades', what: 'grass', far: 34, thin: true, many: w => rich * 1000 * (w.middle + 0.95 * w.meadow + 0.75 * w.berry + 0.38 * w.clay + 0.5 * w.stone + 0.36 * w.forest + 0.36 * w.pine), size: (w, k) => (0.6 + 0.65 * k) * (1 + 1.5 * w.meadow + 0.35 * w.clay) })
    // Where the thick grass ends, single wide tufts go on into the distance.
    if (rich === 1) add({ g: tuft(9, 4, 16), m: o => blades(o, 'transformed*=smoothstep(18.,30.,distance(vP,cameraPosition.xz));'), what: 'grass', side: 32, from: 18, far: 60, many: w => 55 * w.middle + 50 * w.meadow + 60 * w.berry + 50 * w.clay + 75 * w.stone + 50 * w.forest + 60 * w.pine, size: (w, k) => (1.1 + 0.9 * k) * (1 + 0.6 * w.meadow) })
    const flowers = (name: string, take: number, small: number, large: number, bright: number, many: (w: Weights) => number, far = 24) => {
      const list = get(name).slice(0, take)
      list.forEach((p, i) => add({ g: p.g, ...(!q.exact && { low: simpler(p.g, p.long) }), m: o => scan(name, bright, true, o({})), goes: 'dots', what: 'flower', side: 24, far, clump: this.#kinds.length * 1.7, many: w => (many(w) * q.flowers) / list.length, size: (w, k) => (small + (large - small) * k) * (1 + 0.9 * w.meadow) }))
    }
    flowers('flower_empodium', 2, 1.4, 2.4, 2, w => 50 * w.middle + 80 * w.meadow + 20 * w.berry)
    flowers('flower_gazania', 1, 0.26, 0.46, 2.2, w => 14 * w.middle + 34 * w.meadow, 20)
    // The other small plants have one material, and each plant has its own number for the wind and its colour. The petals have the colour of the place where they grow: flowers of one kind stand together.
    const plant = (grow: (o: Extra) => Extra) => material({ vertexColors: true, side: THREE.DoubleSide }, grow({
      dull: true, snow: 0.7, through: 0.7, vhead: `varying vec2 vF;varying vec3 vC;${GUST}`,
      vbody: `vec2 vP=instanceMatrix[3].xz;float own=fract(sin(dot(vP,vec2(12.99,78.23)))*43758.5),gust=gustAt(vP);transformed.xz+=uv.y*uv.y*(.018+.07*uYear.z*gust)*vec2(sin(uTime*1.5+6.283*own),cos(uTime*1.2+9.*own));transformed.y*=1.-.75*uYear.y;
        float kind=fract(.5+.5*sin(vP.x*.19+1.3*sin(vP.y*.11))*sin(vP.y*.17-vP.x*.05)+.16*(own-.5));vF=vec2(uv.x,smoothstep(.25,.9,uYear.x*1.2-own*.35));
        vC=uv.x>.5?(kind<.42?vec3(.66,.66,.60):kind<.56?vec3(.72,.46,.02):kind<.74?vec3(.085,.13,.58):vec3(.60,.12,.27)):vec3(.78+.44*own)*mix(vec3(.82,1.04,.9),vec3(1.16,1.,.85),fract(own*7.));`,
      head: 'varying vec2 vF;varying vec3 vC;', body: 'diffuseColor.rgb*=vC;if(vF.x<.5)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.17,.045)*(dot(diffuseColor.rgb,vec3(1.6,2.6,1.))+.15),vF.y*.85);', normal: SOFT,
    }))
    const small = (o: Pick<Kind, 'g' | 'low' | 'far' | 'many' | 'size'> & Partial<Omit<Kind, 'm'>>) => add({ m: plant, what: 'green', ...o, far: o.far * (rich < 1 && !q.exact ? 0.75 : 1) }) // less far on a small screen
    small({ g: bloom(4, 7), low: bloom(4, 4), what: 'flower', far: 25, clump: 3.1, many: w => q.flowers * (105 * w.middle + 150 * w.meadow + 40 * w.berry + 14 * w.clay + 10 * w.stone), size: (w, k) => (0.75 + 0.5 * k) * (1 + 0.75 * w.meadow) })
    // Ferns, herbs and grasses of the woods and the hills, from scans, with one picture. The ferns turn yellow and brown in autumn, and lie down under the snow.
    const wild = (grow: (o: Extra) => Extra) => material({ map: image('wild'), alphaTest: 0.4, side: THREE.DoubleSide, color: new THREE.Color(1.25, 1.32, 1) }, grow({
      dull: true, snow: 0.6, through: 0.6, uniforms: LIVING.uniforms, vhead: `varying float vO,vDry;${LIVING.vhead}`, vbody: `${LIVING.vbody}transformed.y*=1.-.6*uYear.y;vO=fract(sin(dot(instanceMatrix[3].xz,vec2(12.99,78.23)))*4375.5);vDry=smoothstep(.2,.8,uYear.x*1.25-vO*.35);`, head: 'varying float vO,vDry;',
      body: 'diffuseColor.a*=1.4;diffuseColor.rgb*=mix(vec3(.8,.88,.8),vec3(1.2,1.1,.9),vO);{float l_=dot(diffuseColor.rgb,vec3(.3,.6,.1));bool fern_=vMapUv.x<.5&&vMapUv.y<.5;diffuseColor.rgb=mix(diffuseColor.rgb,l_*mix(vec3(2.6,1.15,.22),vec3(1.7,.72,.24),vO),vDry*(fern_?.95:.4));}', normal: SOFT,
    }))
    if (!q.exact) { // his own eyes do without these: no graphics chip draws his picture
      const scans = (name: string, o: Pick<Kind, 'far' | 'many' | 'size'> & Partial<Omit<Kind, 'm'>>) => { const [near, coarse] = get(name); add({ g: near!.g, low: coarse!.g, m: wild, goes: 'dots', what: 'green', side: 32, ...o, far: o.far * (rich < 1 ? 0.7 : 1), many: w => (0.5 + 0.5 * rich) * o.many(w) }) }
      scans('wild_fern', { what: 'fern', away: 2, far: 30, clump: 5.2, many: w => 5 * w.middle + 64 * w.forest + 44 * w.pine + 12 * w.berry + 14 * w.stone, size: (_, k) => 0.6 + 0.5 * k })
      scans('wild_grass', { far: 24, clump: 2.2, many: w => 40 * w.middle + 90 * w.forest + 100 * w.pine + 120 * w.stone + 50 * w.clay, size: (_, k) => 1.1 + 1.3 * k })
      if (rich === 1) scans('wild_tuft', { far: 26, clump: 8.3, many: w => 14 * w.middle + 30 * w.forest + 24 * w.pine + 40 * w.stone + 30 * w.clay + 30 * w.meadow, size: (_, k) => 0.8 + 0.7 * k })
      if (rich === 1) scans('wild_herb', { far: 18, clump: 1.3, many: w => 14 * w.middle + 40 * w.forest + 16 * w.pine + 14 * w.clay, size: (_, k) => 0.8 + 0.7 * k })
      // Blueberry plants and heather in carpets. They have no berries, because he could not take them.
      const low = (o: (o: Extra) => Extra) => twigs([0.95, 1, 0.9], 0.55, o({ ...LIVING, snow: 0.7, vbody: `${LIVING.vbody}transformed.y*=1.-.5*uYear.y;`, leafy: 1 })), heath = (o: (o: Extra) => Extra) => twigs([0.95, 1, 0.9], 0.55, o({ ...LIVING, snow: 0.7, vbody: `${LIVING.vbody}transformed.y*=1.-.3*uYear.y;` }))
      add({ g: this.#blue, m: low, what: 'green', side: 32, far: rich < 1 ? 16 : 34, clump: 9.9, many: w => (0.2 + 0.8 * rich) * (70 * w.forest + 170 * w.pine + 60 * w.stone + 10 * w.clay), size: (_, k) => 0.75 + 0.6 * k })
      add({ g: bush(43, [TWIG.heather], 11, 0.28, 0.26, 0.28, { rise: 1.8, bend: 0, dark: 0.7 }), m: heath, what: 'green', side: 32, far: rich < 1 ? 16 : 34, clump: 14.2, many: w => (0.2 + 0.8 * rich) * (110 * w.stone + 34 * w.pine), size: (_, k) => 0.75 + 0.6 * k })
    }
    small({ ...(rich < 1 && !q.exact ? { g: clover(8) } : { g: clover(16), low: clover(8) }), far: 17, clump: 7.4, many: w => (0.3 + 0.7 * rich) * (70 * w.middle + 190 * w.forest + 90 * w.pine + 60 * w.berry), size: (_, k) => 0.8 + 0.8 * k })
    small({ ...(rich < 1 && !q.exact ? { g: plume(4, 6) } : { g: plume(5, 12), low: plume(4, 6) }), far: 27, clump: 12.3, many: w => (0.4 + 0.6 * rich) * (90 * w.meadow + 5 * w.middle + 26 * w.clay + 22 * w.stone), size: (w, k) => (0.75 + 0.4 * k) * (1 + 0.85 * w.meadow) })
    // Old leaves lie under the trees of the forest all the year.
    const flat = new THREE.BufferGeometry()
    flat.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.05, 0.022, 0.012, 0, 0, 0.006, 0.05, 0, 0, -0.05, 0, 0.006, 0.05, -0.022, 0.012, 0], 3)); flat.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 18 }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3))
    const dry = (grow: (o: Extra) => Extra) => material({ side: THREE.DoubleSide }, grow({ dull: true, vhead: 'varying vec3 vC;varying float vA;', vbody: 'float lk=fract(sin(dot(instanceMatrix[3].xz,vec2(127.1,311.7)))*43758.5);vC=(lk<.4?vec3(.36,.19,.065):lk<.7?vec3(.50,.28,.085):lk<.88?vec3(.27,.145,.06):vec3(.58,.38,.12))*(.75+.5*fract(lk*17.));vA=position.x;', head: 'varying vec3 vC;varying float vA;', body: 'diffuseColor.rgb=vC*(.62+.38*smoothstep(0.,.004,abs(vA)));' }))
    add({ g: oldLeaf(), low: flat, m: dry, what: 'leaf', side: 24, far: 22, flat: true, many: w => (0.4 + 0.6 * rich) * (900 * w.forest + 60 * w.pine + 40 * w.middle), size: (_, k) => 0.8 + 0.7 * k })
    for (const p of get('rock_moss_set_02').slice(0, 1)) add({ side: 24, g: p.g, m: o => scan('rock_moss_set_02', 1, false, o({})), what: 'green', far: 24, many: w => 26 * w.stone ** 2 + 3 * w.clay, size: (_, k) => 0.07 + 0.3 * k ** 4 })
    for (const k of this.#kinds) k.most = Math.ceil(Math.max(...(['forest', 'stone', 'pine', 'berry', 'clay', 'meadow', 'middle'] as const).map(a => k.many({ forest: 0, stone: 0, pine: 0, berry: 0, clay: 0, meadow: 0, middle: 0, [a]: 1 }))) * 1.02 * (k.side / 8) ** 2)
  }

  season(flowers: number, fall: number, leaves: number) { this.#flowers.value = flowers; this.#leaves.value = 0.45 + 0.55 * fall; this.#blue.setDrawRange(0, Math.floor((this.#blue.index!.count * leaves) / 3) * 3) }

  /** No grass grows through his floors, his fires and his things. When they go away, it is there again. */
  clear(bare: Bare) {
    if (bare.where === this.#bare.where) return
    const near = [...this.#bare.near, ...bare.near], hit = (x: number, z: number, side: number) => near.some(p => Math.abs(p.x - x) < p.r + side / 2 && Math.abs(p.z - z) < p.r + side / 2)
    this.#bare = bare
    for (const [key, s] of this.#squares) if (hit(s.x, s.z, s.kind.side)) { s.a.removeFromParent(); s.kind.free.push(s.a); this.#squares.delete(key) }
    for (const [key, [x, z]] of this.#empty) if (hit(x, z, 32)) this.#empty.delete(key)
    this.#todo = true; this.#last = 0 // all at once, so that no hole is seen
  }

  /** The ground is different here now: what grows on it is made again, all at once. */
  again(x: number, z: number, r: number) {
    for (const [key, s] of this.#squares) if (Math.abs(s.x - x) < r + s.kind.side / 2 && Math.abs(s.z - z) < r + s.kind.side / 2) { s.a.removeFromParent(); s.kind.free.push(s.a); this.#squares.delete(key) }
    for (const [key, [a, b]] of this.#empty) if (Math.abs(a - x) < r + 16 && Math.abs(b - z) < r + 16) this.#empty.delete(key)
    this.#todo = true; this.#last = 0
  }
  #fill(kind: Kind, i: number, j: number): Square | null {
    const a = kind.free.pop() ?? new THREE.InstancedMesh(kind.low ?? kind.g, kind.m, kind.most), { rnd } = numbers(1 + Math.floor(chance(i * 1009 + j, kind.seed) * 2147483000)), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), SIDE = kind.side, per = SIDE / PATCH, area = (SIDE / 8) ** 2
    let n = 0
    const put: { rank: number; m: THREE.Matrix4 }[] = []
    const caves: Cave[] = terrain().cavesNear((i + 0.5) * SIDE, (j + 0.5) * SIDE, SIDE + 4)
    const things = sourcesNear([(i + 0.5) * SIDE, (j + 0.5) * SIDE], SIDE * 0.71 + 2).filter(o => LOW.has(o.what)), free = kind.what === 'grass' ? 0.32 : kind.what === 'green' || kind.what === 'fern' ? 0.95 : 0.4, away = kind.away ?? 0
    const corner = Array.from({ length: per * per }, (_, k) => weights(i * SIDE + ((k % per) + 0.5) * PATCH, j * SIDE + (Math.floor(k / per) + 0.5) * PATCH)), many = corner.map(w => kind.many(w) * area)
    if (Math.max(...many) >= 0.5) for (let t = 0; t < kind.most && n < kind.most; t++) {
      const u = rnd(), v = rnd(), keep = rnd(), turn = rnd() * 6.283, big = rnd(), c = Math.floor(u * per) + per * Math.floor(v * per), x = (i + u) * SIDE, z = (j + v) * SIDE
      if (keep * kind.most > many[c]!) continue
      const y = ground(x, z), grass = kind.what === 'grass', bank = grass ? Math.max(0, 1 - Math.abs(y + 0.4) / 0.24) : 0 // high grass stands in the wet earth at the water
      if (y < (grass ? -0.6 : -0.36) || this.#bare.at(x, z) || (kind.clump !== undefined && drift(x, z, kind.clump) < -0.1)) continue
      if (things.some(o => Math.hypot(x - o.at[0], z - o.at[1]) < (o.what === 'fern' ? Math.max(free, away) : o.what === 'flint' ? Math.max(free, 0.6) : free))) continue
      if (caves.some(o => Math.hypot(x - o.x, z - o.z) < 3.4)) continue
      if (grass && steep(x, z) > 1.3) continue
      const grown = changes.growth(x, z, big), low = kind.what === 'leaf' ? 1 : this.#bare.low?.(x, z) ?? 1 // old leaves lie on a path too
      if (grown === null || !low) continue
      const s = kind.size(corner[c]!, big) * low * (grown?.small ?? 1) * (1 + 1.1 * bank), wide = kind.thin ? s ** 0.62 : s
      if (kind.flat) Q.setFromEuler(E.set(rnd() * 0.7 - 0.35, turn, rnd() * 0.7 - 0.35)); else Q.setFromAxisAngle(UP, turn)
      if (grown) lean(Q, grown.lean)
      n++; put.push({ rank: rank(Math.fround(x), Math.fround(z)), m: M.compose(P.set(x, (grown?.y ?? y) + (kind.flat ? 0.02 + 0.03 * rnd() : -0.02), z), Q, S.set(wide, s, wide)).clone() })
    }
    if (!n) { kind.free.push(a); return null }
    put.sort((p, q) => p.rank - q.rank).forEach((p, i) => a.setMatrixAt(i, p.m))
    a.instanceMatrix.needsUpdate = true; a.instanceMatrix.clearUpdateRanges(); a.instanceMatrix.addUpdateRange(0, n * 16)
    a.receiveShadow = true; a.layers.set(NO_MIRROR); a.count = n
    a.boundingSphere ??= new THREE.Sphere()
    a.boundingSphere.set(new THREE.Vector3((i + 0.5) * SIDE, ground((i + 0.5) * SIDE, (j + 0.5) * SIDE), (j + 0.5) * SIDE), SIDE * 0.78 + 1)
    a.name = kind.what; this.root.add(a); this.#made = true
    return { a, n, ranks: Float32Array.from(put, p => p.rank), kind, x: (i + 0.5) * SIDE, z: (j + 0.5) * SIDE }
  }

  #round = new Round()
  update(camera: THREE.Camera, all = false) {
    const { x, y, z } = camera.position, moved = Math.hypot(x - this.#at.x, z - this.#at.z)
    if (moved > 1.5 || this.#todo) {
      const end = all || moved > 40 || performance.now() - this.#last > 500 ? Infinity : performance.now() + 2.5 // some in each frame. After a jump, and for a picture now and then, all at once
      this.#round.update(x, z)
      this.#at.copy(camera.position); this.#todo = false
      for (const [key, s] of this.#squares) if (Math.hypot(s.x - x, s.z - z) > s.kind.far + 2 * s.kind.side) { s.a.removeFromParent(); s.kind.free.push(s.a); this.#squares.delete(key) }
      for (const [key, d] of this.#empty) if (Math.hypot(d[0] - x, d[1] - z) > 90) this.#empty.delete(key)
      const wanted: [number, Kind, number, number, string][] = []
      for (const kind of this.#kinds) {
        const { side, far } = kind, near = Math.ceil(far / side) + 1, ci = Math.floor(x / side), cj = Math.floor(z / side)
        for (let i = ci - near; i <= ci + near; i++) for (let j = cj - near; j <= cj + near; j++) {
          const d = edge((i + 0.5) * side - x, (j + 0.5) * side - z, side), key = `${kind.seed},${i},${j}`
          if (d < kind.end + EARLY && !this.#squares.has(key) && !this.#empty.has(key)) wanted.push([d, kind, i, j, key])
        }
      }
      if (end !== Infinity) wanted.sort((a, b) => a[0] - b[0])
      for (const [, kind, i, j, key] of wanted) { if (performance.now() > end) { this.#todo = true; break } const s = this.#fill(kind, i, j); if (s) this.#squares.set(key, s); else this.#empty.set(key, [(i + 0.5) * kind.side, (j + 0.5) * kind.side]) }
    }
    const fresh = this.#made; this.#made = false; this.#last = performance.now()
    for (const s of this.#squares.values()) {
      const k = s.kind, d = Math.hypot(edge(s.x - x, s.z - z, k.side), Math.max(0, Math.abs(s.a.boundingSphere!.center.y - y) - k.side * 0.35)), much = (k.what === 'flower' ? this.#flowers : k.what === 'leaf' ? this.#leaves : ALL).value * share(d, k) * (1 + air.fade.value) + 0.01
      let low = 0, high = s.n; while (low < high) { const mid = (low + high) >> 1; if (s.ranks[mid]! < much) low = mid + 1; else high = mid } // those that nobody would see are left out: they are the last ones
      s.a.count = low
      s.a.visible = low > 0 && d < k.end && Math.hypot(s.x - x, s.z - z) + k.side * 0.71 > (k.from ?? 0)
    }
    this.#fine(camera, fresh)
  }
  /** The fine ones. The circle is looked through again when the camera has gone half a metre, and what is in view in each frame. */
  #fine(camera: THREE.Camera, fresh: boolean) {
    const { x, y, z } = camera.position, e = camera.matrixWorld.elements, p = (camera as THREE.PerspectiveCamera).projectionMatrix.elements, wide = Math.hypot(1 / p[0]!, 1 / p[5]!)
    fresh ||= Math.hypot(x - this.#from[0]!, z - this.#from[1]!) > 0.5
    if (fresh) this.#from = [x, z]
    else if (this.#eye.equals(camera.matrixWorld)) return
    this.#eye.copy(camera.matrixWorld)
    for (const k of this.#kinds) {
      if (!k.fine) continue
      const R = k.fine + 0.6
      if (fresh) {
        const list: number[][] = []
        for (const s of this.#squares.values()) if (s.kind === k && edge(s.x - x, s.z - z, k.side) < R) { const m = s.a.instanceMatrix.array; for (let i = 0; i < s.n; i++) if (Math.hypot(m[i * 16 + 12]! - x, m[i * 16 + 14]! - z) < R) list.push(Array.prototype.slice.call(m, i * 16, i * 16 + 16)) }
        if (list.length && (!k.near || k.near.mesh.instanceMatrix.count < list.length)) {
          k.near?.mesh.removeFromParent(); k.near?.mesh.dispose()
          const mesh = new THREE.InstancedMesh(k.near?.mesh.geometry ?? marked(k.g, k.what === 'grass' ? SAME * 9 : 0), k.m, Math.ceil(list.length * 1.5))
          Object.assign(mesh, { frustumCulled: false, receiveShadow: true, name: `${k.what} near` }); mesh.layers.set(NO_MIRROR); this.root.add(mesh); k.near = { mesh, list }
        }
        if (k.near) k.near.list = list
      }
      if (!k.near) continue
      const to = k.near.mesh, all = to.instanceMatrix.array; let n = 0
      for (const m of k.near.list) { // a round cone that holds the whole view, and a metre more
        const a = m[12]! - x, b = m[13]! - y, c = m[14]! - z, deep = -(a * e[8]! + b * e[9]! + c * e[10]!)
        if (deep > -1 && a * a + b * b + c * c - deep * deep < (Math.max(0, deep) * wide + 1.2) ** 2 && a * a + (k.over ? 0 : b * b) + c * c < k.fine * k.fine) all.set(m, 16 * n++)
      }
      to.count = n; to.visible = n > 0
      if (n) { to.instanceMatrix.clearUpdateRanges(); to.instanceMatrix.addUpdateRange(0, n * 16); to.instanceMatrix.needsUpdate = true }
    }
  }
  #from = [1e6, 0]
  #eye = new THREE.Matrix4()
  #todo = false
  #last = 0
  #made = true // squares are there that were not there before
  #empty = new Map<string, [number, number]>()
}
