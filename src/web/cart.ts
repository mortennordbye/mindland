/** What he pulls: a cart, a sled, two wheels on a pole, and a round slice of wood. The wheels turn with the way that they roll, the shafts come up to his paws, and what lies on it is what the world says. The rules are in src/shared/cart.ts, and it was a picture first: plan/living-land. */
import * as THREE from 'three'
import { HAULS, HORSE_AT, tripAt, WHEEL, type CartShown, type Haul, type Pose } from '../shared/cart.ts'
import { ground } from '../shared/land.ts'
import { hash, type Built, type Goods } from '../shared/made.ts'
import { partsIn } from '../shared/own.ts'
import { lowest } from '../shared/pets.ts'
import { poseAt, type State } from '../shared/state.ts'
import type { Doing, V3 as At } from '../shared/work.ts'
import { heap } from './goods.ts'
import { Parts, turned, type Kind } from './parts.ts'
import { blend, clamp, fbm, lash, mix, noise, smooth, TAU, timber, tint, UP, V, Wood, type P3 } from './timber.ts'

const AXLE = 0.036, PAW = 0.475, HALF = HAULS.cart.half, X = V(1, 0, 0), Z = V(0, 0, 1)
/** Metres from the camera: fewer corners, and gone. */
const NEAR = 16, GONE = 170, SEEN = 60
const TIES: Record<string, P3> = { vine: [0.33, 0.24, 0.13], rope: [0.46, 0.37, 0.21], grass: [0.46, 0.4, 0.2], bark: [0.3, 0.2, 0.12] }

/** A thick slice of a log, not quite round, with its middle at 0 and its axis along x. Bark is left on it where it does not touch the ground much. old: grey. */
function slice(o: Wood, x: number, thick: number, seed: number, dirt = 1, R0 = WHEEL) {
  const s = seed % 97, C = (w: number) => Math.cos(w * TAU), S = (w: number) => Math.sin(w * TAU), R = (w: number) => R0 * (1 + 0.012 * Math.sin(w * TAU * 2 + s) + 0.008 * Math.sin(w * TAU * 5 + s * 2) + 0.005 * Math.sin(w * TAU * 9)), sides = o.fine ? 20 : 44
  const mud = (w: number, h: number) => dirt * smooth(fbm(C(w) * 3 + s + h * 2, S(w) * 3 + h * 5 + 9), 0.28, 0.55), bark = (w: number) => 0.011 * smooth(noise(C(w) * 4.5 + s, S(w) * 4.5 + 9), 0.25, 0.5), at = (w: number, k: number, h: number) => V(x + h, C(w) * k, S(w) * k)
  o.of('pine').sheet(sides, o.fine ? 2 : 6, (w, v) => { const h = (v - 0.5) * thick, q = Math.abs(v - 0.5) * 2, k = R(w) + bark(w) * (1 - smooth(q, 0.8, 1)) - 0.006 * smooth(q, 0.86, 1) + 0.006 * (noise(C(w) * 11 + 20, S(w) * 11 + v * 5) - 0.5); return { p: at(w, k, h), uv: [w * 5, v * thick * 2.4], c: tint(blend(blend([1, 0.86, 0.76], [1.7, 1.3, 0.9], 1 - smooth(bark(w), 0.001, 0.006)), [0.62, 0.46, 0.33], mud(w, v) * 0.8), 0.85) } }, true)
  for (const k of [-1, 1]) o.of('end').sheet(sides, o.fine ? 2 : 7, (u, v) => { const w = k > 0 ? u : 1 - u, q = 1 - v, m = mud(w, 5 + v * 3) * smooth(q, 0.52, 0.95) + dirt * 0.5 * smooth(q, 0.3, 1) * (fbm(C(w) * 6 + s, S(w) * 6 + v * 6 + 9) - 0.2), hub = dirt * (1 - smooth(q, 0.13, 0.26)); return { p: at(w, (R(w) - 0.006) * q, k * (thick / 2 + 0.006 * (1 - q * q)) - k * 0.004 * smooth(q, 0.95, 1)), uv: [0.5 + 0.49 * q * Math.cos(w * TAU + s), 0.5 + 0.49 * q * Math.sin(w * TAU + s)], c: tint(blend([1.05, 1, 0.93], [0.3, 0.235, 0.175], clamp(m, 0, 1)), 1 - 0.55 * hub) } }, true)
}
/** Two wheels, the pole through them, and a peg and a ring of wood at each end of it. one: only the left wheel is left. */
function wheels(o: Wood, seed: number, one = false) {
  for (const e of one ? [1] : [-1, 1]) slice(o, e * HALF, e > 0 ? 0.12 : 0.11, seed + e * 2 + 9)
  const L = HALF + 0.155
  timber(o, V(-L, 0, 0), V(L, 0, 0), AXLE, AXLE * 0.97, { skin: 'wood', c: [1.35, 1.05, 0.78], bend: 0.002, rough: 0.05, sides: 12, end: [1.2, 1.12, 1] })
  if (!o.fine) for (const e of [-1, 1]) {
    const q = e * (HALF + 0.083), wide = [AXLE + 0.002, 0.062, 0.066, 0.064, 0.058, AXLE + 0.001], off = [-0.011, -0.011, -0.006, 0.006, 0.012, 0.012]
    o.of('wood').sheet(14, 5, (u, v) => { const t = Math.round(v * 5), w = u * TAU; return { p: V(q + off[t]!, Math.cos(w) * wide[t]! * (1 + 0.05 * Math.sin(w * 3)), Math.sin(w) * wide[t]! * (1 + 0.04 * Math.cos(w * 2))), uv: [u, v * 0.3], c: [1.55, 1.2, 0.85] } }, true)
    timber(o, V(e * (HALF + 0.117), -0.075, 0.012), V(e * (HALF + 0.119), 0.092, -0.014), 0.0098, 0.0125, { skin: 'wood', c: [2, 1.55, 1.1], bend: 0, sides: 6, steps: 2, end: [1.2, 1.1, 1] })
  }
}
const shaft = (e: number, v: number) => V(e * (0.315 - 0.03 * smooth(v, 0.5, 1.6)), AXLE + 0.034, v)

type Round = { x: number; y: number; r: number; long: number }
/** What lies on it, and how high. Each long piece rolls to the lowest free spot, so it always lies on something. The rest is a heap on top. */
function load(o: Wood, goods: Goods, floor: number, half: number, back = 0.03): Round[] {
  const { rr, rnd } = o.r, on: Round[] = [], high = (x: number, r: number) => on.reduce((y, q) => { const d = (r + q.r) ** 2 - (x - q.x) ** 2; return d > 0 ? Math.max(y, q.y + Math.sqrt(d)) : y }, floor + r)
  const each: [string, number, () => [r: number, long: number]][] = [['log', 12, () => [rr(0.07, 0.096), rr(1.12, 1.34)]], ['pole', 16, () => [rr(0.02, 0.028), rr(1.35, 1.6)]], ['board', 12, () => [0.02, rr(0.9, 1.05)]], ['stick', 16, () => [rr(0.009, 0.014), rr(0.6, 0.85)]]]
  for (const [what, most, size] of each) for (let i = 0; i < Math.min(most, goods[what]?.n ?? 0); i++) {
    const [r, long] = size()
    let x = 0, y = Infinity
    for (let k = -half + r; k <= half - r + 1e-6; k += 0.006) { const h = high(k, r); if (h < y - 1e-4) { y = h; x = k } }
    on.push({ x, y, r, long })
    const z = rr(-0.05, 0.05) - back, pine = rnd() < 0.55, c = tint(what === 'log' ? (pine ? [1.05, 0.95, 0.9] : [1, 0.93, 0.86]) : [1, 0.94, 0.86], rr(0.8, 1.12))
    timber(o, V(x, y, z - long / 2), V(x, y - r * 0.06, z + long / 2), r, r * 0.89, { skin: what === 'board' ? 'wood' : what === 'log' && pine ? 'pine' : 'bark', c, bend: what === 'log' ? 0.002 : 0.004, rough: 0.045, ...(what === 'log' && { sides: 16, steps: 10, stubs: rnd() < 0.5 ? 1 : 0 }), ...(what === 'board' && { split: 0.6 }), end: [1.25, 1.18, 1.05] })
  }
  return on
}
/** Vine round all that lies there and the two long poles, so it does not roll off. */
function rounds(o: Wood, on: Round[], sides: Round[]) {
  const T = 0.0075, cross = (p: number[], q: number[], s: number[]) => (q[0]! - p[0]!) * (s[1]! - p[1]!) - (q[1]! - p[1]!) * (s[0]! - p[0]!)
  const pts = [...on, ...sides].flatMap(l => Array.from({ length: 14 }, (_, i): [number, number] => [l.x + Math.cos((i / 14) * TAU) * (l.r * 1.03 + T), l.y + Math.sin((i / 14) * TAU) * (l.r * 1.03 + T)])).sort((p, q) => p[0] - q[0] || p[1] - q[1])
  const half = (l: typeof pts) => { const h: typeof pts = []; for (const p of l) { while (h.length > 1 && cross(h.at(-2)!, h.at(-1)!, p) <= 0) h.pop(); h.push(p) } h.pop(); return h }, hull = [...half(pts), ...half([...pts].reverse())]
  for (const v of [-0.25, 0.27]) for (const d of [-0.008, 0.008]) o.of('rope').tube([...hull, hull[0]!, hull[1]!].map(([x, y], i) => V(x, y, v + d + 0.002 * Math.sin(i))), T, 5, t => tint(o.tie, 0.95 + 0.35 * noise(t * 30, d * 100)), { steps: 56, long: 14, wrap: 1 })
}
type Look = { bars: number; goods: Goods; old?: { boards: boolean; poles: boolean } }
/** The frame of a cart, round its axle: two shafts, bars across them and stakes at the corners. */
function frame(o: Wood, { bars: many, goods, old }: Look): number {
  const { rr, rnd } = o.r, Y = AXLE + 0.034, grey: P3 = old ? [0.78, 0.8, 0.78] : [1, 1, 1], by = (c: P3): P3 => [c[0] * grey[0], c[1] * grey[1], c[2] * grey[2]], tops: number[] = []
  for (const e of [-1, 1]) timber(o, shaft(e, -0.76), shaft(e, old && !old.poles ? 0.72 : old && e < 0 ? 1.05 : 1.7), 0.034, 0.024, { bend: 0, c: by(tint([1.05, 0.95, 0.85], e > 0 ? 1 : 0.86)), split: e > 0 ? 0.3 : 0, steps: 18, ...(!old && { worn: [0.8, 0.99] as [number, number] }), stubs: 2, rough: 0.09 })
  for (const e of [-1, 1]) lash(o, V(e * 0.315, AXLE * 0.5 + 0.005, 0), Z, X, 0.034, 0.036, { turns: 4, thick: 0.0062, apart: UP })
  for (let i = 0; i < many; i++) {
    const v = mix(-0.62, 0.63, many > 1 ? i / (many - 1) : 0.5), rb = rr(0.021, 0.028), y = Y + 0.03 + rb, w = [rr(0.37, 0.44), rr(0.37, 0.44)] as const, skew = old ? rr(-0.05, 0.05) : rr(-0.02, 0.02)
    tops.push(y + rb)
    if (old && ((i === 1 && old.boards) || i === 4)) continue // it fell off, or he took it
    timber(o, V(-w[0], y, v + skew), V(w[1], y, v - skew), rb, rb * 0.88, { bend: 0.006, c: by(tint(blend([1.05, 0.95, 0.8], [0.8, 0.82, 0.8], rnd()), rr(0.8, 1.1))), split: rnd() < 0.5 ? 0.35 : 0, steps: 6 })
    for (const e of [-1, 1]) lash(o, V(e * 0.313, Y + 0.012 + rb * 0.5, v), Z, X, mix(0.034, 0.025, (v + 0.76) / 2.46) * 0.97, rb * 0.94, { turns: 3, thick: 0.0056, apart: UP })
  }
  const floor = Math.max(...tops, Y + 0.04) - 0.003
  for (const e of [-1, 1]) for (const v of [-0.5, 0.51]) { if (old && e < 0 && v > 0) continue; timber(o, V(e * 0.366, Y - 0.07, v), V(e * 0.401, Y + rr(0.36, 0.43), v + rr(-0.02, 0.02)), 0.0195, 0.015, { c: by(tint([1, 0.9, 0.78], rr(0.8, 1.1))), bend: 0.014, tip: rnd() < 0.5 ? 'point' : 'cut', steps: 5 }); lash(o, V(e * 0.342, Y + 0.004, v), Z, UP, 0.031, 0.0195, { turns: 3, thick: 0.0056, apart: V(e, 0, 0) }) }
  const on = load(o, goods, floor, 0.33)
  if ((goods.log?.n ?? 0) > 2 && !o.fine) rounds(o, on, [-1, 1].map(e => ({ x: e * 0.315, y: Y, r: 0.036, long: 0 })))
  return Math.max(floor, ...on.filter(l => Math.abs(l.x) < 0.2).map(l => l.y + l.r))
}
/** A sled: two smooth poles that bend up in front, bars across them, and a bar between their ends. */
function runners(o: Wood, { bars: many, goods }: Look): number {
  const { rr, rnd } = o.r, H = 0.3, tops: number[] = []
  for (const e of [-1, 1]) o.of('wood').tube([V(e * H, 0.03, -0.78), V(e * H, 0.026, -0.3), V(e * H, 0.026, 0.3), V(e * H * 0.98, 0.05, 0.58), V(e * H * 0.94, 0.14, 0.76), V(e * H * 0.9, 0.27, 0.86)], (t, w) => mix(0.034, 0.026, t) * (1 + 0.05 * Math.sin(w * TAU * 2 + e)), o.fine ? 6 : 10, (t, w) => tint([1.5, 1.2, 0.86], 0.8 + 0.3 * noise(t * 9 + e, w * 4)), { steps: o.fine ? 10 : 22 })
  for (let i = 0; i < many; i++) { const v = mix(-0.64, 0.42, many > 1 ? i / (many - 1) : 0.5), rb = rr(0.02, 0.026), y = 0.052 + rb; tops.push(y + rb); timber(o, V(-rr(0.36, 0.41), y, v), V(rr(0.36, 0.41), y, v + rr(-0.03, 0.03)), rb, rb * 0.88, { bend: 0.006, c: tint([1.02, 0.94, 0.82], rr(0.8, 1.1)), split: rnd() < 0.5 ? 0.35 : 0, steps: 6 }); for (const e of [-1, 1]) lash(o, V(e * H, 0.05 + rb * 0.5, v), Z, X, 0.03, rb * 0.94, { turns: 3, thick: 0.0056, apart: UP }) }
  timber(o, V(-0.36, 0.245, 0.835), V(0.36, 0.25, 0.835), 0.021, 0.019, { c: [1.05, 0.95, 0.8], steps: 5 }); for (const e of [-1, 1]) lash(o, V(e * 0.273, 0.24, 0.84), V(0, 0.8, 0.6), X, 0.026, 0.02, { turns: 3, thick: 0.0056 })
  const floor = Math.max(...tops, 0.09), on = load(o, goods, floor, 0.3, 0.13)
  if ((goods.log?.n ?? 0) > 2 && !o.fine) rounds(o, on, [-1, 1].map(e => ({ x: e * H, y: 0.03, r: 0.034, long: 0 })))
  return Math.max(floor, ...on.filter(l => Math.abs(l.x) < 0.2).map(l => l.y + l.r))
}
/** The rope from the sled to his paws, or on the ground before it. */
function leash(o: Wood, held: number, paws: [THREE.Vector3, THREE.Vector3]) {
  for (const [i, e] of [1, -1].entries()) { const a = V(e * 0.2, 0.25, 0.85), rest = V(e * 0.1, 0.02, 1.15), b = rest.clone().lerp(paws[i]!, held), m = a.clone().lerp(b, 0.5); m.y -= mix(0.09, 0.02, held); o.of('rope').tube(held < 0.5 ? [a, V(e * 0.22, 0.03, 0.96), V(e * 0.16, 0.015, 1.2), V(e * 0.02, 0.015, 1.3)] : [a, m, b, b.clone().add(V(0, -0.1, 0.03))], 0.008, 5, o.tie, { steps: 12, long: 14 }) }
}

type Horse = { id?: string; size?: number; thin?: number }
/** The rope round the horse as it stands on flat ground: to its side, up from the ground, and forwards from its middle. */
const RING = [[0.34, 0.844, -0.53], [0.365, 1.02, -0.57], [0.365, 1.215, -0.615], [0.315, 1.38, -0.65], [0.16, 1.44, -0.66], [0, 1.447, -0.66], [-0.16, 1.44, -0.66], [-0.315, 1.38, -0.65], [-0.365, 1.215, -0.615], [-0.365, 1.02, -0.57], [-0.34, 0.844, -0.53]] as const
/** The same rope on this horse, on this ground: it is smaller when it is young, and it leans with the ground as the horse does. G: the ground so far to the side and so far before the cart. */
export function ringOn({ size = 1, thin = 0 }: Horse, G: (u: number, v: number) => number): THREE.Vector3[] {
  const L = 0.55 * size, tips = Math.atan2(G(0, HORSE_AT + L) - G(0, HORSE_AT - L), 2 * L), leans = Math.atan2(G(L / 2, HORSE_AT) - G(-L / 2, HORSE_AT), L), turn = Q.setFromEuler(E.set(-tips, 0, leans))
  return RING.map(([x, y, z]) => V(x * (1 - 0.1 * thin), y, z).multiplyScalar(size).applyQuaternion(turn).add(V(0, Math.max(G(0, HORSE_AT), lowest('horse', size)), HORSE_AT)))
}
/** The rope over the back of the horse, from shaft to shaft. */
function girth(o: Wood, ring: THREE.Vector3[]) {
  const at = (e: number) => shaft(e, 1.5)
  for (const d of [0, 0.02]) o.of('rope').tube([at(1), ...ring.map(p => V(p.x, p.y, p.z + d)), at(-1)], 0.0085, 5, o.tie, { steps: 30, long: 14 })
  for (const e of [-1, 1]) lash(o, at(e), Z, X, 0.026, 0.012, { turns: 3, thick: 0.007 })
}

/** The old cart that lies far away: one round slice is left, the other side is on the ground, and moss and years are on it. */
export function oldCart(id: string, boards: boolean, poles: boolean): THREE.Object3D {
  const g = new THREE.Group(), a = new Wood(hash(id) % 9999 + 1, false, [0.24, 0.21, 0.15]), b = new Wood(hash(id) % 997 + 1, false, [0.24, 0.21, 0.15]), tip = new THREE.Group()
  wheels(a, 23, true); frame(b, { bars: 6, goods: {}, old: { boards, poles } })
  const w = a.mesh('old wheel'), f = b.mesh('old cart')
  f.rotation.x = 0.1; tip.add(w, f); tip.position.set(0, 0.165, 0); tip.rotation.set(0, 0, Math.asin((WHEEL - 0.05) / (2 * HALF + 0.15)) + 0.02); g.add(tip); g.rotation.y = 0.5
  // years in the weather: all of it is grey, and green on its upper side
  for (const m of [w, f]) { const c = m.geometry.attributes.color!, n = m.geometry.attributes.normal!, p = m.geometry.attributes.position!; for (let i = 0; i < c.count; i++) { const l = 0.45 * (c.getX(i) + c.getY(i) + c.getZ(i)) / 3 + 0.3 * c.getY(i), k = clamp(n.getY(i), 0, 1) * smooth(fbm(p.getX(i) * 6 + 7, p.getZ(i) * 6 + p.getY(i) * 5), 0.36, 0.6); c.setXYZ(i, mix(l * 1.02, 0.5, k), mix(l, 0.72, k), mix(l * 0.93, 0.2, k)) } }
  return g
}

type One = { key: string; on: THREE.Group; wheels?: THREE.Mesh; body: THREE.Group; rope?: THREE.Mesh; roped: number; end: THREE.Vector3; roll: number; trip: number; base: number; up: number }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler()
export class Carts {
  root = new THREE.Group()
  /** The shadows must be drawn again. */
  changed = 0
  #m: Record<Kind, THREE.Material>
  #all = new Map<string, One>()
  #slices = new Map<string, { key: string; mesh: THREE.Mesh }>()
  constructor(materials: Record<Kind, THREE.Material>) { this.#m = materials }

  #drop(o: THREE.Object3D) { o.removeFromParent(); o.traverse(m => { if (m instanceof THREE.Mesh) m.geometry.dispose() }) }
  #make(b: Built, haul: Haul, goods: Goods, fine: boolean, key: string): One {
    const parts = partsIn(b), of = (is: (k: string) => boolean) => Object.entries(parts).reduce((n, [k, v]) => n + (is(k) ? v : 0), 0), tie = TIES[Object.keys(parts).find(k => TIES[k]) ?? 'vine']!, seed = hash(b.id) % 9973 + 1, look: Look = { bars: clamp(of(k => k === 'pole' || k === 'stick' || k === 'board') - (haul === 'sled' ? 2 : 3), 3, 6), goods }
    const on = new THREE.Group(), body = new THREE.Group(), one: One = { key, on, body, roped: -1, end: new THREE.Vector3(), roll: 0, trip: 0, base: 0, up: 0 }
    if (haul !== 'sled') { const w = new Wood(seed, fine, tie); wheels(w, seed); on.add(one.wheels = w.mesh('wheels')) }
    if (haul !== 'axle') {
      const w = new Wood(seed + 5, fine, tie), top = haul === 'cart' ? frame(w, look) : runners(w, look), rest: Goods = Object.fromEntries(Object.entries(goods).filter(([k]) => !['log', 'pole', 'board', 'stick'].includes(k)))
      body.add(w.mesh(haul))
      if (Object.keys(rest).length) { const o = new Parts(seed, fine ? 1 : 0); o.at(turned([0, top, 0], [0, 0, 0]).scale(new THREE.Vector3(0.8, 0.8, 0.8)), () => heap(o, rest, 0.7)); o.into(body, this.#m) }
    }
    on.add(body); this.root.add(on)
    return one
  }
  /** Where each one is in this moment. What comes back is what his paws do when he pulls. */
  update(s: State, next: CartShown | undefined, now: number, dt: number, eye: THREE.Vector3, horses: readonly Horse[] = []): Doing | null {
    let job: Doing | null = null
    const here = new Set<string>(), a = s.activity, he = poseAt(s, now)
    for (const b of s.built) {
      if (!b.haul || b.held) continue
      const far = Math.hypot(b.x - eye.x, b.z - eye.z), haul = b.haul
      if (far > GONE) continue
      here.add(b.id)
      const goods = s.heaps.find(h => h.in === b.id)?.has ?? {}, fine = far > NEAR * (this.#all.get(b.id)?.key.startsWith(`${haul}true`) ? 0.88 : 1), /* and it goes back a little nearer */ key = `${haul}${fine}${Object.entries(partsIn(b)).join()}|${Object.entries(goods).map(([k, g]) => `${k}${Math.min(16, g.n)}`).join()}`
      let one = this.#all.get(b.id)
      if (one?.key !== key) { const was = one; if (was) this.#drop(was.on); this.#all.set(b.id, one = this.#make(b, haul, goods, fine, key)); if (was) Object.assign(one, { roll: was.roll, trip: was.trip, base: was.base, up: was.up }); this.changed++ }
      // Its pose: where the world has it, or on its way behind him.
      const mine = next?.pull?.id === b.id, trip = mine && a.kind === 'walk' ? next?.pull?.trip : undefined, tied = next?.tied?.[b.id], horse = tied !== undefined && (horses.find(o => o.id === tied) ?? {}), long = HAULS[haul].him
      let p: Pose = b, moves = false, held = mine && (a.kind === 'idle' || a.kind === 'walk')
      if (trip && a.kind === 'walk') {
        const at = tripAt({ ...trip, path: a.path, from: b }, he.walked); p = at
        if (one.trip !== trip.start) { one.base = one.roll; one.trip = trip.start }
        one.roll = one.base + at.roll; moves = he.walked > trip.lag; held = he.walked >= trip.lag - 0.05
      } else if (held && Math.hypot(b.x + Math.sin(b.turn) * long - s.x, b.z + Math.cos(b.turn) * long - s.z) > 0.6) held = false // he is still on his way to it
      one.up = dt > 0.5 ? Number(held || !!horse) : mix(one.up, Number(held || !!horse), 1 - Math.exp(-dt * 9))
      job = this.#stand(one, haul, p, held && !horse, one.up, horse, Object.keys(goods).length > 0, moves) ?? job
      if (moves) this.changed++
    }
    for (const [id, o] of this.#all) if (!here.has(id)) { this.#drop(o.on); this.#all.delete(id); this.changed++ }
    this.#loose(s, next?.wheel, eye)
    return job
  }
  #stand(one: One, haul: Haul, p: Pose, held: boolean, up: number, horse: false | Horse, full: boolean, moves: boolean): Doing | null {
    const c = Math.cos(p.turn), q = Math.sin(p.turn), to = (u: number, v: number): [number, number] => [p.x + u * c + v * q, p.z - u * q + v * c], G = (u: number, v: number) => ground(...to(u, v)), half = HAULS[haul].half, long = HAULS[haul].him
    if (haul === 'sled') { // it lies on the ground with both poles
      const f = V(q * 1.1, G(0, 0.55) - G(0, -0.55), c * 1.1).normalize(), l = V(c * 2 * half, G(half, 0) - G(-half, 0), -q * 2 * half).normalize(), y = f.clone().cross(l).normalize(); l.crossVectors(y, f)
      one.on.matrix.makeBasis(l, y, f).setPosition(p.x, Math.max(G(0, 0), (G(0, 0.6) + G(0, -0.6)) / 2) + 0.004, p.z); one.on.matrixAutoUpdate = false; one.on.updateMatrixWorld(true)
      const him = to(0, long), paws = [1, -1].map(e => V(...((): [number, number, number] => { const [x, z] = to(e * 0.285, long + 0.03); return [x, ground(...him) + PAW, z] })())) as [THREE.Vector3, THREE.Vector3], near = Math.round(up * 6) / 6
      const inv = M.copy(one.on.matrix).invert(), ends = paws.map(v => v.clone().applyMatrix4(inv)) as typeof paws, off = near ? ends[0].distanceTo(one.end) : 0
      if (one.roped !== near || off > 0.012) { const w = new Wood(7); leash(w, near, ends); if (one.rope) this.#drop(one.rope); one.on.add(one.rope = w.mesh('rope')); one.roped = near; one.end.copy(ends[0]); this.changed++ }
      return held ? this.#pulls(him, p.turn, paws, full ? 0.6 : 0.42) : null
    }
    const yL = G(half, 0), yR = G(-half, 0), side = V(c * 2 * half, yL - yR, -q * 2 * half).normalize(), front = V(q, 0, c), top = front.clone().cross(side).normalize(), mid = (yL + yR) / 2 + WHEEL
    one.on.matrixAutoUpdate = false; one.on.matrix.makeBasis(side, top, front).setPosition(p.x, mid - 0.012, p.z)
    one.wheels!.rotation.x = one.roll / WHEEL
    const him = to(0, long), y = ground(...him)
    if (haul === 'axle') { one.on.updateMatrixWorld(true); return held ? this.#pulls(him, p.turn, [1, -1].map(e => V(e * 0.27, 0, 0).applyMatrix4(one.on.matrix)) as [THREE.Vector3, THREE.Vector3], 0.3, true) : null }
    const from = AXLE + 0.034, end = 1.68, low = ground(...to(0, end)) + 0.03, lift = mix(Math.atan2(low - mid - from, end), Math.atan2(y + (horse ? 0.7 : PAW) - mid - from, long - 0.02), up)
    one.body.rotation.x = -lift; one.on.updateMatrixWorld(true)
    if (haul === 'cart' && !horse && one.rope) { this.#drop(one.rope); delete one.rope; this.changed++ }
    if (haul === 'cart' && horse) {
      const inv = M.copy(one.body.matrixWorld).invert(), ring = ringOn(horse, G).map(o => { const [x, z] = to(o.x, o.z); return V(x, o.y, z).applyMatrix4(inv) })
      if (!one.rope || ring[5]!.distanceTo(one.end) > 0.015) { const w = new Wood(7); girth(w, ring); if (one.rope) this.#drop(one.rope); one.body.add(one.rope = w.mesh('rope')); one.end.copy(ring[5]!); this.changed++ }
    }
    if (moves) one.body.rotation.x += 0.004 * Math.sin(one.roll * 23)
    const grips = [1, -1].map(e => shaft(e, long + 0.03).applyMatrix4(one.body.matrixWorld)) as [THREE.Vector3, THREE.Vector3]
    return held ? this.#pulls(him, p.turn, grips, full ? 0.55 : 0.4) : null
  }
  #pulls(him: [number, number], heading: number, [l, r]: [THREE.Vector3, THREE.Vector3], lean: number, behind = false): Doing {
    const hold = (v: THREE.Vector3) => ({ at: [v.x, v.y + 0.012, v.z] as At, k: 1, close: 1, elbow: (behind ? [0.7, 0.2, -1] : [0.75, -0.25, -0.75]) as At, palm: (behind ? [-0.5, -0.8, -0.3] : [-0.85, -0.45, 0.1]) as At })
    return { kind: 'pull', x: him[0], z: him[1], heading, lean, yaw: 0, crouch: behind ? 0.13 : 0.02, look: -0.16, L: hold(l), R: hold(r), holds: {} }
  }
  /** The slices that lie on the ground. */
  #loose(s: State, wheel: string | undefined, eye: THREE.Vector3) {
    const near = new Map(wheel ? s.heaps.filter(h => !h.in && h.has[wheel] && Math.hypot(h.x - eye.x, h.z - eye.z) < SEEN).map(h => [h.id, h]) : [])
    for (const [id, o] of this.#slices) if (!near.has(id)) { this.#drop(o.mesh); this.#slices.delete(id); this.changed++ }
    for (const [id, h] of near) {
      const n = Math.min(6, h.has[wheel!]!.n), key = `${n},${h.x},${h.z}`, had = this.#slices.get(id); if (had?.key === key) continue
      if (had) this.#drop(had.mesh)
      const o = new Wood(hash(id) % 9973 + 1), t0 = o.r.rnd() * 6, lies = Object.keys(h.has).length > 1 ? 0.42 : 0
      for (let i = 0; i < n; i++) { // flat on each other, and the last one leans on them
        const leans = i === n - 1 && n > 1, x = Math.sin(t0) * lies + (leans ? Math.cos(t0) * 0.3 : o.r.rr(-0.02, 0.02)), z = Math.cos(t0) * lies - (leans ? Math.sin(t0) * 0.3 : o.r.rr(-0.02, 0.02)), y = ground(h.x + x, h.z + z) - ground(h.x, h.z)
        o.at(new THREE.Matrix4().makeTranslation(x, y + (leans ? 0.225 : 0.055 + 0.112 * i), z).multiply(M.makeRotationY(t0)).multiply(new THREE.Matrix4().makeRotationZ(leans ? 0.72 : Math.PI / 2 + o.r.rr(-0.03, 0.03)))); slice(o, 0, 0.11, hash(id) + i * 7, 0.15)
      }
      const mesh = o.mesh('slices'); mesh.position.set(h.x, ground(h.x, h.z), h.z); this.root.add(mesh); this.#slices.set(id, { key, mesh }); this.changed++
    }
  }
}
