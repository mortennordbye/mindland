/**
 * The shapes of the trees and bushes, made by the code when the page opens: a trunk and limbs of round wood, and cards that wear a painted twig each (assets/garden/twigs.webp, see tools/build_twigs.py).
 * Each tree has two forms: a fine one for near, and one with fewer and larger cards for the middle distance and the shadow. trees.ts and bushes.ts say where they stand.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { numbers } from '../shared/land.ts'

/** The cells of the picture with the twigs. */
export const TWIG = { spruce: 0, spruce2: 1, pine: 2, oak: 3, oak2: 4, hazel: 5, willow: 6, juniper: 7, blueberry: 8, heather: 9, bramble: 10, rose: 11 }
/** leaves: whole cards in random order, so that the first part of them is a thinner crown. stem: only the trunk, to lay something on it. */
export type Shape = { leaves: THREE.BufferGeometry; wood: THREE.BufferGeometry; stem: THREE.BufferGeometry }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0)
type Tone = (t: number) => readonly [number, number, number]
type Card = { bend?: number; fold?: number; segs?: number; light?: readonly [number, number]; side?: THREE.Vector3; up?: number }

/** Collects cards and wood. The colour of a point is how much light comes there: it is dark inside a crown. */
class Growth {
  #p: number[] = []; #n: number[] = []; #uv: number[] = []; #c: number[] = []
  #cards: number[][] = []
  #wood: THREE.BufferGeometry[] = []
  #mid: THREE.Vector3
  #luck: ReturnType<typeof numbers>
  rnd = () => this.#luck.rnd()
  rr = (a: number, b: number) => this.#luck.rr(a, b)
  /** mid: the middle of the crown. The light falls on it as on a round thing. */
  constructor(seed: number, mid: THREE.Vector3) { this.#luck = numbers(seed); this.#mid = mid }
  /** From here on with other chances: a limb is the same one in both forms of a tree. */
  again(seed: number) { this.#luck = numbers(seed) }

  /** A twig from p in the direction d, bent down by `bend`, and folded as a roof by `fold`. light: at its start and at its end. */
  card(p: THREE.Vector3, d: THREE.Vector3, long: number, wide: number, cell: number, { bend = 0.1, fold = 0.15, segs = 2, light = [0.6, 1], side, up = 0.35 }: Card = {}) {
    const { rr } = this, dir = d.clone().normalize(), across = (side?.clone() ?? V(rr(-1, 1), rr(-0.5, 0.5), rr(-1, 1)).cross(dir)).normalize(), out = across.clone().cross(dir).normalize(), from = this.#p.length / 3, all: number[] = []
    if (out.y < 0) out.negate()
    for (let i = 0; i <= segs; i++) for (let k = 0; k < 3; k++) {
      const t = i / segs, e = k - 1, q = p.clone().addScaledVector(dir, long * t).addScaledVector(across, (e * wide) / 2), l = light[0] + (light[1] - light[0]) * t
      q.y -= bend * long * t * t; if (e) q.addScaledVector(out, -fold * wide * 0.5)
      const n = q.clone().sub(this.#mid).normalize(); n.y = n.y * 0.7 + up; n.addScaledVector(out, 0.35).normalize()
      this.#p.push(q.x, q.y, q.z); this.#n.push(n.x, n.y, n.z); this.#uv.push(((cell % 4) + 0.015 + 0.485 * k) / 4, (Math.floor(cell / 4) + 0.99 - 0.98 * t) / 4); this.#c.push(l, l, l)
      if (i < segs && k < 2) { const a = from + i * 3 + k; all.push(a, a + 1, a + 4, a, a + 4, a + 3) }
    }
    this.#cards.push(all)
  }
  /** Round wood along points. r: how thick it is at a part of its length and at a side. */
  tube(points: THREE.Vector3[], r: (t: number, a: number) => number, sides: number, segs: number, tone: Tone = () => [1, 1, 1], tile = 1) {
    const line = new THREE.CatmullRomCurve3(points)
    line.arcLengthDivisions = segs * 6 // the trees are made while the page opens
    const long = line.getLength(), { normals, binormals } = line.computeFrenetFrames(segs), p: number[] = [], uv: number[] = [], c: number[] = [], index: number[] = [], round = Math.max(1, Math.round(r(0.3, 0) * 6.28 * tile))
    for (let i = 0; i <= segs; i++) for (let j = 0, t = i / segs, m = line.getPointAt(t); j <= sides; j++) {
      const a = (j / sides) * 6.2832, q = m.clone().addScaledVector(normals[i]!, r(t, a) * Math.cos(a)).addScaledVector(binormals[i]!, r(t, a) * Math.sin(a)), k = i * (sides + 1) + j
      p.push(q.x, q.y, q.z); uv.push((j / sides) * round, t * long * tile); c.push(...tone(t))
      if (i < segs && j < sides) index.push(k, k + 1, k + sides + 1, k + sides + 1, k + 1, k + sides + 2)
    }
    this.#wood.push(solid(p, uv, c, index))
    return line
  }
  /** The lower end of the trunk is closed with pale wood in three rings: trees.ts knows it by its light colour, and gives it its form when the tree falls. Before that it is under the ground. */
  butt(sides: number) {
    const g = this.#wood[0]!, p = g.attributes.position!, at = [...Array(sides).keys()].map(i => V(p.getX(i), p.getY(i), p.getZ(i))), mid = at.reduce((a, b) => a.add(b), V(0, 0, 0)).divideScalar(sides), on = (i: number, k: number) => mid.clone().lerp(at[i % sides]!, k / 3), all = at.flatMap((_, i) => [0, 1, 2].flatMap(k => [on(i, k), on(i, k + 1), on(i + 1, k + 1), on(i, k), on(i + 1, k + 1), on(i + 1, k)]))
    this.#wood.push(solid(all.flatMap(q => [q.x, q.y, q.z]), all.flatMap(q => [q.x * 0.3, q.z * 0.3]), all.flatMap(() => [2.6, 1.9, 1.15]), all.flatMap((_, i) => (i % 3 ? [i + (i % 3 === 1 ? 1 : -1)] : [i])), all.flatMap(() => [0, -1, 0])))
  }
  /** size: metres in the end for one metre here. */
  done(size = 1): Shape {
    for (let i = this.#cards.length - 1; i > 0; i--) { const k = Math.floor(this.rnd() * (i + 1)), o = this.#cards[i]!; this.#cards[i] = this.#cards[k]!; this.#cards[k] = o }
    const leaves = solid(this.#p, this.#uv, this.#c, this.#cards.flat(), this.#n), stem = this.#wood[0] ?? new THREE.BufferGeometry(), wood = this.#wood.length ? mergeGeometries(this.#wood) : stem
    if (size !== 1) for (const g of [leaves, wood, stem]) g.scale(size, size, size)
    return { leaves, wood, stem }
  }
}
function solid(p: number[], uv: number[], c: number[], index: number[], n?: number[]) {
  const g = new THREE.BufferGeometry()
  for (const [k, a, size] of [['position', p, 3], ['uv', uv, 2], ['color', c, 3], ...(n ? [['normal', n, 3] as const] : [])] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, size))
  g.setIndex(index)
  if (!n) g.computeVertexNormals()
  return g
}
/** The foot of a trunk goes out in roots. */
const roots = (t: number, a: number, much: number, high: number) => 1 + much * Math.exp((-t * high) / (0.12 + 0.022 * high)) * (0.55 + 0.45 * Math.cos(a * 5 + 1) + 0.3 * Math.cos(a * 3))

/** A spruce of 1 m, drawn at 9 m. low: how far up its lowest branches are, full: how many of its branches it has. */
export function spruce(seed: number, coarse: boolean, low = 0.5, full = 1): Shape {
  const H = 9, o = new Growth(seed, V(0, H * 0.35, 0)), { rr, rnd } = o, x = rr(-0.1, 0.1), rows = coarse ? 19 : 23, wide = rr(0.17, 0.205) * H, from = 0.07 * low
  o.tube([V(0, -0.35, 0), V(x, H * 0.3, 0), V(-x * 0.5, H * 0.7, x), V(0, H * 0.98, 0)], (t, a) => (0.164 * (1 - t) ** 0.9 + 0.008) * roots(t, a, 0.8, H), coarse ? 6 : 12, coarse ? 4 : 16, t => { const k = 0.55 + 0.45 * Math.min(1, t * 6); return [k, k, k] }, 0.8)
  if (!coarse) o.butt(12)
  for (let i = 0; i < rows; i++) {
    const k = (i + rr(0, 0.5)) / rows, y = H * (from + (0.97 - from) * k ** 0.95), long = (wide * (1 - k) ** 0.8 * (k < 0.12 ? 0.8 + k * 1.6 : 1) + 0.12) * rr(0.86, 1.12), start = rnd() * 6.28
    for (let j = 0; j < 6; j++) {
      if (rnd() > full) continue
      const a = start + (j / 6) * 6.283 + rr(-0.25, 0.25), l = long * rr(0.72, 1.15) * (coarse ? 1.1 : 1), d = V(Math.cos(a), 0.75 * k ** 1.6 - 0.22 * (1 - k) + rr(-0.08, 0.08), Math.sin(a))
      o.card(V(d.x * 0.03, y, d.z * 0.03), d, l, l * (coarse ? 1.05 : 0.86), rnd() < 0.5 ? TWIG.spruce : TWIG.spruce2, { bend: 0.16 * (1 - k) - 0.06, fold: 0.55, segs: coarse ? 1 : 3, light: [0.38 + 0.2 * k, 0.95 + 0.2 * k], side: V(-Math.sin(a), rr(-0.2, 0.2), Math.cos(a)), up: 0.28 })
    }
  }
  o.card(V(0, H * 0.93, 0), UP, H * 0.07, 0.2, TWIG.juniper, { bend: 0, segs: 1 })
  return o.done(1 / H)
}
/** A Scots pine of 1 m, drawn at 10 m: a bare trunk that gets red higher up, and its needles in clouds round the top. */
export function scots(seed: number, coarse: boolean): Shape {
  const H = 10, o = new Growth(seed, V(0, H * 0.72, 0)), { rr, rnd } = o, off = () => rr(-0.35, 0.35), many = 17
  const red: Tone = t => { const k = THREE.MathUtils.smoothstep(t, 0.25, 0.6), d = 0.5 + 0.5 * Math.min(1, t * 8); return [(0.8 + 0.5 * k) * d, (0.8 + 0.02 * k) * d, (0.8 - 0.22 * k) * d] }, bough: Tone = () => [1.15, 0.74, 0.54]
  const stem = o.tube([V(0, -0.35, 0), V(off() * 0.5, H * 0.3, off() * 0.5), V(off(), H * 0.62, off()), V(off(), H * 0.9, off())], (t, a) => 0.2 * (1 - t * 0.82) * roots(t, a, 0.6, H), coarse ? 6 : 12, coarse ? 4 : 16, red, 0.7)
  if (!coarse) o.butt(12)
  for (let i = 0; i < many; i++) {
    o.again(seed * 50 + i)
    const k = i / (many - 1), t = 0.5 + 0.48 * k, at = stem.getPointAt(t), a = i * 2.4 + rr(-0.4, 0.4), l = H * (0.2 * (1 - k) ** 0.6 + 0.045) * rr(0.7, 1.2), d = V(Math.cos(a), 0.25 + 0.5 * k + rr(-0.15, 0.2), Math.sin(a)), end = at.clone().addScaledVector(d, l), half = at.clone().addScaledVector(d, l * 0.55)
    half.y -= l * 0.07
    o.tube([at, half, end], u => 0.063 * (1.15 - t) * (1.1 - u) + 0.008, coarse ? 3 : 5, coarse ? 2 : 4, bough)
    for (let q = 0; q < (coarse ? 9 : 20); q++) { const s = H * 0.085 * rr(0.8, 1.2) * (coarse ? 1.3 : 1); o.card(at.clone().lerp(end, 0.35 + 0.7 * rnd()), V(d.x + rr(-0.9, 0.9), 0.5 + rr(-0.1, 0.6), d.z + rr(-0.9, 0.9)), s, s * 0.95, TWIG.pine, { bend: 0.05, fold: 0.5, segs: 1, light: [0.45, 1.05] }) }
  }
  for (let q = 0; q < 5; q++) o.card(stem.getPointAt(0.98), V(rr(-0.5, 0.5), 1, rr(-0.5, 0.5)), H * 0.09, H * 0.09, TWIG.pine, { segs: 1, fold: 0.5 })
  return o.done(1 / H)
}
/** Here a bird sits on a tree of this kind: see wildlife.ts. One limb of each oak goes through it. */
const PERCH = { out: 4.973, up: 8.956, turn: Math.atan2(-4.956, -0.413) }
/** An oak of 23 m, drawn at 13 m. */
export function oak(seed: number, coarse: boolean): Shape {
  const H = 13, size = 23 / H, o = new Growth(seed, V(0, H * 0.55, 0)), { rr, rnd } = o, R = 0.028 * H, limbs = 13, foot = 0.4, top = H * 0.86
  const bark: Tone = t => { const k = 0.6 + 0.4 * Math.min(1, t * 4), g = Math.max(0, 1 - t * 7); return [k * (1 - 0.35 * g), k * (1 + 0.1 * g), k * (1 - 0.5 * g)] }, bough: Tone = t => { const k = 1 - 0.16 * Math.min(1, t * 3); return [k, k, k] }
  const thick = (y: number) => R * (1 - (0.95 * (y + foot)) / (top + foot))
  const stem = o.tube([V(0, -foot, 0), V(rr(-0.1, 0.1), H * 0.12, 0), V(rr(-0.2, 0.2), H * 0.27, rr(-0.2, 0.2)), V(rr(-0.4, 0.4), H * 0.45, rr(-0.4, 0.4)), V(rr(-0.6, 0.6), top, rr(-0.6, 0.6))], (t, a) => R * (1 - 0.95 * t) * roots(t, a, 0.5, H * 0.8) * (1 + 0.05 * Math.sin(a * 7 + t * 9)), coarse ? 8 : 18, coarse ? 6 : 24, bark, 0.5)
  if (!coarse) o.butt(18)
  for (let i = 0; i < limbs; i++) {
    o.again(seed * 50 + i)
    const k = i / (limbs - 1), perch = i === 2, y = H * (0.2 + 0.52 * k), a = PERCH.turn + (i - 2) * 2.4 + (perch ? 0 : rr(-0.3, 0.3)), long = H * (0.36 - 0.18 * k) * rr(0.85, 1.15), way = (d: number, h: number, off = 0) => V(Math.cos(a) * d + rr(-off, off), h, Math.sin(a) * d + rr(-off, off)), low = perch ? H * 0.235 : y - R * 1.2, heart = stem.getPointAt((low + foot) / (top + foot)).setY(low), r0 = thick(y) * rr(0.5, 0.62)
    // It starts in the heart of the trunk, which is not straight, and goes up out of it, so that no edge shows where they meet.
    const line = o.tube(perch
      ? [heart, way(H * 0.09, H * 0.32), way(PERCH.out / size, PERCH.up / size - r0 * 0.45), way(H * 0.34, H * 0.42)]
      : [heart, way(long * 0.3, y + long * 0.22), way(long * 0.68, y + long * (0.36 + 0.3 * k), 0.5), way(long, y + long * (0.42 + 0.6 * k))], t => r0 * (1 - 0.88 * t) * (1 + 0.55 * Math.exp(-t * 11)), coarse ? 5 : 9, coarse ? 4 : 11, bough, 0.5), twigs = coarse ? 4 : 9
    for (let j = 0; j < twigs; j++) {
      const t = Math.min(0.99, 0.32 + (0.68 * (j + 0.6)) / twigs), at = line.getPointAt(t), l = long * 0.36 * rr(0.7, 1.2) * (1.25 - t * 0.6), d = line.getTangentAt(t).add(V(rr(-1, 1), rr(-0.25, 0.9), rr(-1, 1))).normalize(), end = at.clone().addScaledVector(d, l)
      o.tube([at, at.clone().addScaledVector(d, l * 0.5).add(V(0, l * 0.06, 0)), end], u => r0 * 0.3 * (1.1 - t) * (1.1 - u) + 0.008, coarse ? 3 : 5, coarse ? 2 : 3, () => [0.84, 0.84, 0.84])
      for (let q = 0; q < (coarse ? 9 : 20); q++) {
        const s = at.clone().lerp(end, 0.25 + 0.8 * rnd()).add(V(rr(-1, 1), rr(-0.6, 0.8), rr(-1, 1)).multiplyScalar(0.022 * H)), w = s.clone().sub(V(0, H * 0.45, 0)).normalize().add(V(rr(-0.9, 0.9), rr(-0.7, 0.5), rr(-0.9, 0.9))), leaf = H * (coarse ? 0.094 : 0.058) * rr(0.8, 1.25), out = Math.min(1, s.distanceTo(V(0, H * 0.5, 0)) / (H * 0.36))
        o.card(s, w, leaf, leaf, rnd() < 0.5 ? TWIG.oak : TWIG.oak2, { bend: 0.15, fold: 0.35, segs: 1, light: [0.35 + 0.4 * out, 0.55 + 0.55 * out] })
      }
    }
  }
  return o.done(size)
}

/** How many of the bunches hang there, of the leaves of the season. A bunch is large, so the last few fall too, and in full winter none is left. */
export const bunches = (leaves: number) => Math.max(0, leaves - 0.12) / 0.88
/** A point of the picture with the twigs that is wood and nothing else. */
const WOOD = [(2 + 0.5) / 4, 0.93 / 4] as const
/** Wood and leaves as one form, for one draw call: the wood has only its colour, and no bark. It is the first `userData.wood` corners of the list, and stays when the leaves are gone. light: how light it is. */
export function whole({ leaves, wood }: Shape, light = 1): THREE.BufferGeometry {
  const w = wood.clone(), c = w.attributes.color!.array
  for (let i = 0; i < c.length; i++) c[i]! *= light
  for (let i = 0, uv = w.attributes.uv!; i < uv.count; i++) uv.setXY(i, ...WOOD)
  return Object.assign(mergeGeometries([w, leaves]), { userData: { wood: w.index!.count } })
}
type Look = { stems?: number; rise?: number; bend?: number; fold?: number; segs?: number; dark?: number; low?: number }
/** A bush or a low plant: n twigs in a dome of radius R and height H. rise: how steep they stand, low: how high the lowest ones start, dark: how much light comes to its foot. */
export function bush(seed: number, cells: readonly number[], n: number, R: number, H: number, long: number, { stems = 0, rise = 0.8, bend = 0.2, fold = 0.3, segs = 1, dark = 0.4, low = 0.1 }: Look = {}): THREE.BufferGeometry {
  const o = new Growth(seed, V(0, H * 0.3, 0)), { rr, rnd } = o
  for (let i = 0; i < stems; i++) for (let j = 0, a = i * 2.4, r = R * 0.75 * Math.sqrt((i + 0.5) / stems), at = (k: number, h: number, b = a) => V(Math.cos(b) * r * k, h, Math.sin(b) * r * k); j < 2; j++) o.tube(j ? [at(0.5, H * 0.45), at(0.8, H * 0.62, a + 0.6), at(1.1, H * 0.74, a + 1)] : [at(0.12, -0.1), at(0.45, H * 0.38), at(1, H * 0.72)], t => (0.006 * H + 0.004) * (1.1 - t) * (j ? 0.6 : 1), 3, segs + 1, () => [0.75, 0.7, 0.62])
  for (let i = 0; i < n; i++) {
    const k = Math.sqrt((i + 0.5) / n), a = i * 2.399 + rr(-0.3, 0.3), y = H * (low + (0.82 - low) * Math.sqrt(Math.max(0, 1 - k * k)) * rr(0.45, 1)), r = R * k * 0.72, out = 0.35 + 0.8 * k, l = long * rr(0.78, 1.2), h = y / H
    o.card(V(Math.cos(a) * r, y - l * 0.25, Math.sin(a) * r), V(Math.cos(a) * out, rise * rr(0.5, 1.3) * (1.15 - 0.6 * k), Math.sin(a) * out), l, l * 0.95, cells[Math.floor(rnd() * cells.length)]!, { bend, fold, segs, light: [dark + 0.25 * h, 0.7 + 0.4 * h] })
  }
  const shape = o.done()
  return stems ? whole(shape) : shape.leaves
}
