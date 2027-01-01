/** How the places that keep his things look, and the real things on them, as many as he has: the rack, the line under his roof. */
import * as THREE from 'three'
import { stuff } from '../shared/craft.ts'
import type { Built, Goods } from '../shared/made.ts'
import { hooks } from '../shared/hung.ts'
import { isDried, isUnder } from '../shared/store.ts'
import { OVER } from '../shared/clothes.ts'
import { onPegs, PEG, pegAt, pegsLeft, pegsOf } from '../shared/pegs.ts'
import { coverIn, openIn, STACK } from '../shared/stack.ts'
import { DRY, FROND, LEAF, piece, REED, STRAW, tieColour } from './goods.ts'
import { farmed, harvestOf } from './harvest.ts'
import { kindPiece, sizeOf } from './newkind.ts'
import { madeOf, tieOf } from './home.ts'
import { BARK, DARK, turned, WOOD, type Parts, type V3 } from './parts.ts'

const H = Math.PI / 2, STRING = 0xb59a6c, DOWN = 0.3, MOST = 14, ALL = 34 // pieces of one kind, and of all kinds: more is not seen as more
/** One bar or line that things hang from. sag: how much lower its middle is. */
type Bar = { a: V3; b: V3; sag: number }
const on = ({ a, b, sag }: Bar, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]

const TOP = 1.12, LOW = 0.86, W = 0.5
const RACK: Bar[] = [{ a: [-W - 0.08, TOP, 0], b: [W + 0.08, TOP, 0], sag: 0 }, { a: [-W - 0.06, LOW, 0.17], b: [W + 0.06, LOW, 0.17], sag: 0 }, { a: [-W - 0.06, LOW, -0.17], b: [W + 0.06, LOW, -0.17], sag: 0 }]
/** In a shelter it goes along under the leaning sticks, in a house from wall to wall. */
const lines = (house: boolean): Bar[] => [house ? { a: [-1.72, 1.42, 0], b: [1.72, 1.42, 0], sag: 0.1 } : { a: [-0.98, 0.94, 0], b: [0.98, 0.95, 0], sag: 0.05 }]
const barsOf = (b: Built, house: boolean) => (b.what === 'line' ? lines(house) : RACK)

export function rack(o: Parts, b: Built) {
  const tie = tieOf(b)
  for (const s of [-1, 1]) for (const z of [-1, 1]) o.pole([s * W, -DOWN, z * (0.27 + DOWN * 0.24)], [s * (W - 0.02), TOP + 0.13, -z * 0.045], 0.026)
  for (const { a, b } of RACK) { o.pole(a, b, a[2] ? 0.017 : 0.022, BARK); if (tie !== null) for (const s of [-1, 1]) o.lash([s * (W - 0.01), a[1] + 0.005, a[2] * 0.98], [1, 0, 0], [0, 1, a[2] ? -Math.sign(a[2]) * 0.28 : 0], a[2] ? 0.019 : 0.026, 0.028, tie, a[2] ? 2 : 3) }
}
export function line(o: Parts, b: Built, house: boolean) {
  const [l] = lines(house) as [Bar], curve = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => new THREE.Vector3(...on(l, i / 8)))), tie = tieColour(madeOf(b, 'line')), rope = !!b.mix.line?.parts?.rope
  o.plain(new THREE.TubeGeometry(curve, 24, rope ? 0.009 : 0.0075, 5), tie)
  for (const p of [l.a, l.b]) o.lash([p[0] - Math.sign(p[0]) * 0.012, p[1], p[2]], [1, 0, 0], null, 0.03, 0.03, tie, 3)
}

const cord = (o: Parts, p: V3, l: number) => o.plain(new THREE.CylinderGeometry(0.0028, 0.0028, l, 4), STRING, [p[0], p[1] - l / 2, p[2]])
/** A lid over a hole that he dug. One end of it is pushed aside, so that one sees into it. rim: how high the edge of the hole is over its bottom. */
export function pit(o: Parts, b: Built, rim: number) {
  const of = madeOf(b, 'lid'), n = of === 'board' ? 9 : of === 'pole' || of === 'log' ? 13 : 24, wide = 1.45 / n, long = of === 'stick' ? 1.02 : 2.05
  for (let i = 0; i < n; i++) {
    const z = -0.95 + wide * (i + 0.5), y = rim + 0.045 + (i % 2) * 0.008
    if (of === 'board') o.board(long, 0.03, wide - 0.012, [0.03 * Math.sin(i * 5), y, z])
    else if (of === 'stick') for (const s of [-1, 1]) o.pole([s * 1.03, y, z], [s * -0.02, y + 0.02 * (i % 2), z + 0.02 * s], 0.026)
    else o.pole([-long / 2, y + 0.02, z], [long / 2, y + 0.02, z + 0.03 * Math.sin(i * 7)], wide * 0.48)
  }
  for (const s of [-0.75, 0.75]) o.pole([s, rim + 0.1, -1.0], [s * 0.96, rim + 0.1, 0.55], 0.03, BARK)
  for (const [x, z] of [[-0.45, -0.6], [0.35, -0.2], [0.1, 0.35]] as const) o.stone(0.085, [x, rim + 0.11, z], 0.7)
}
const UP = 0.62, WALL = 0.62, U = 0.62, V = 0.47 // the floor of the storehouse over the ground, how high its sides are, and half of its width and depth
/** A small house for his things on four posts, open at the front, with a ladder. */
export function storehouse(o: Parts, b: Built) {
  const under = madeOf(b, 'floor'), side = madeOf(b, 'sides'), cover = madeOf(b, 'cover'), top = UP + WALL
  const tie = tieOf(b)
  for (const x of [-1, 1]) for (const z of [-1, 1]) o.pole([x * U, -DOWN, z * V], [x * U, top + 0.02, z * V], 0.05)
  for (const z of [-1, 1]) { o.pole([-U - 0.1, UP - 0.05, z * V], [U + 0.1, UP - 0.05, z * V], 0.04, BARK); if (tie !== null) for (const x of [-U, U]) o.lash([x, UP - 0.05, z * V], [1, 0, 0], [0, 1, 0], 0.045, 0.055, tie, 3) }
  if (under === 'board' || under === 'bark') for (let i = 0; i < 7; i++) o.board(2 * U + 0.14, 0.03, 0.142, [0, UP, (i - 3) * 0.147])
  else for (let i = 0; i < 12; i++) o.pole([-U - 0.06, UP - 0.01, (i - 5.5) * 0.085], [U + 0.06, UP - 0.01, (i - 5.5) * 0.085], 0.04)
  // The back and the two ends are closed, and at the front there is only a low edge.
  const rows = (a: V3, c: V3, high: number) => { const flat = side === 'board' || side === 'bark', step = flat ? 0.13 : side === 'pole' ? 0.082 : 0.055; for (let y = UP + 0.04 + step / 2, i = 0; y < UP + high; y += step, i++) { if (flat) o.board(Math.hypot(c[0] - a[0], c[2] - a[2]), step - 0.008, 0.024, [(a[0] + c[0]) / 2, y, (a[2] + c[2]) / 2], undefined, [0, a[0] === c[0] ? H : 0, 0]); else o.pole([a[0], y, a[2]], [c[0], y + 0.006 * Math.sin(i * 4), c[2]], step * 0.52) } }
  rows([-U, 0, -V], [U, 0, -V], WALL); for (const x of [-U, U]) rows([x, 0, -V], [x, 0, V], WALL); rows([-U, 0, V], [U, 0, V], 0.17)
  // The roof goes down to the front and to the back.
  const ridge = top + 0.34, out_ = V + 0.2, fall = Math.atan2(0.4, out_), long = Math.hypot(0.4, out_)
  o.pole([-U - 0.2, ridge, 0], [U + 0.2, ridge, 0], 0.036)
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.33; o.pole([x, ridge, 0], [x, ridge - 0.4, s * out_], 0.022) }
  for (const s of [-1, 1]) for (let row = 0; row < 4; row++) {
    const t = 1 - row * 0.25, y = ridge + 0.035 + 0.014 * (3 - row) - 0.4 * (t - 0.25), z = s * out_ * (t - 0.25)
    if (cover === 'board') o.board(2 * U + 0.46, 0.022, long * 0.29, [0, ridge + 0.045 - 0.4 * (t - 0.125) + 0.01 * row, s * out_ * (t - 0.125)], undefined, [s * fall, 0, 0])
    else if (cover === 'bark') for (let i = 0; i < 4; i++) o.board(0.41, 0.014, long * 0.31, [(i - 1.5) * 0.42, ridge + 0.045 - 0.4 * (t - 0.125) + 0.01 * row, s * out_ * (t - 0.125)], DARK, [s * fall, 0, 0.02 * Math.sin(i * 5 + row)])
    else for (let i = 0; i < 5; i++) o.thatch(0.42, long * 0.42, [(i - 2) * 0.33, y + (s < 0 ? 0.03 : 0), z], [s * (-H + fall), 0, 0], cover === 'fern' || cover === 'leaves' ? [0x4f6d2c, 0x5d7a34, 0x6b7f3a] : [0xa9985a, 0xb8a668, 0x94854c, 0xc4b47a], 13)
  }
  for (const x of [-0.17, 0.17]) o.pole([x, -DOWN * 0.5, V + 0.42], [x, UP + 0.12, V + 0.05], 0.024, BARK)
  for (let i = 0; i < 4; i++) { const t = (i + 0.6) / 4.4; o.pole([-0.2, UP * t, V + 0.37 - 0.32 * t], [0.2, UP * t, V + 0.37 - 0.32 * t], 0.018, BARK); if (tie !== null) for (const x of [-0.17, 0.17]) o.lash([x, UP * t, V + 0.37 - 0.32 * t], [1, 0, 0], [0, 1, -0.5], 0.021, 0.027, tie, 1) }
}
/** What is in the storehouse: one small heap for each kind, the first ones at the front. */
export function stored(o: Parts, has: Goods) {
  Object.entries(has).slice(0, 12).forEach(([what, g], k) => { for (let n = 0; n < Math.min(9, g.n); n++) o.at(turned([-0.45 + (k % 4) * 0.3 + ((n % 3) - 1) * 0.055, UP + 0.02 + Math.floor(n / 6) * 0.05, 0.27 - Math.floor(k / 4) * 0.28 + ((Math.floor(n / 3) % 2) - 0.5) * 0.09], [0, H + n * 1.3, 0]).scale(new THREE.Vector3(0.55, 0.55, 0.55)), () => piece(o, what, n)) })
}

/** How far food is on its way to dry, in steps that one can see. */
export const airOf = (b: Goods[string]) => Math.round((b.air ?? 0) * 5) / 5
type Piece = { what: string; n: number; i: number }
/** One of them, from the point p down. k: its number among all, for the way it is turned. pale: under a roof food gets lighter when it dries. */
function oneHangs(o: Parts, has: Goods, it: Piece, p: V3, k: number, j: number, pale?: V3) {
  const raw = it.what.replace('dried ', ''), s = stuff(it.what), way = 0.5 * Math.sin(k * 2.4), dries = DRY[it.what] && (pale ?? DRY[it.what]), food = (q: number) => { const was = o.dye; if (pale && isDried(it.what)) o.dye = pale; o.dry = dries ? { to: dries, k: 0.85 * airOf(has[it.what]!) } : null; piece(o, it.what, q); o.dry = null; o.dye = was }
  if (s.cloth || OVER[it.what]) drape(o, p, it.what)
  else if (it.n > 1 || ['berries', 'mushrooms', 'fruit'].includes(raw)) { cord(o, p, 0.06 + 0.11 * it.n); for (let q = 0; q < it.n; q++) o.at(turned([p[0], p[1] - 0.12 - 0.115 * q, p[2]], [0, q * 1.7 + j, 0]).scale(new THREE.Vector3(0.8, 0.8, 0.8)), () => food(q)) }
  else if (raw === 'fish') { cord(o, p, 0.05); o.at(turned([p[0], p[1] - 0.22, p[2]], [0, H + way, 0]).multiply(turned([-0.03, 0, 0], [0, 0, -H])), () => food(it.i)) }
  else if (raw === 'herbs') { cord(o, p, 0.05); o.at(turned([p[0], p[1] - 0.16, p[2]], [0, way * 3, 0]).multiply(turned([-0.05, 0, 0], [0, 0, -H])), () => food(it.i)) }
  else if (it.what === 'vine' || it.what === 'rope') o.at(turned([p[0], p[1] - 0.11, p[2]], [H, 0, H + way]).multiply(turned([0, -0.02, 0], [0, 0, 0])), () => piece(o, it.what, it.i))
  else if (it.what === 'basket') o.at(turned([p[0], p[1] - 0.32, p[2]], [0, way, 0]), () => piece(o, it.what, it.i))
  else { cord(o, p, 0.06); o.at(turned([p[0], p[1] - (it.what === 'stone axe' ? 0.29 : s.tool ? 0.4 : harvestOf(it.what) ? (harvestOf(it.what)!.long ? 0.22 : 0.13) : 0.3), p[2]], [0, H + way, 0]).multiply(turned([-0.03, 0, 0], [0, 0, -H])).scale(new THREE.Vector3(0.75, 0.9, 0.9)), () => piece(o, it.what, it.i)) }
}
/** The colours of what became dry in the shade, over the light of what was fresh: straw, and not brown. */
const PALE: Record<string, V3> = { herbs: [1.75, 1.38, 0.68], fish: [1.5, 1.05, 0.68], mushrooms: [1.25, 1.0, 0.72], berries: [1.0, 0.55, 0.55], fruit: [1.35, 0.75, 0.5] }
/** Under the roof of a shelter or a house: each bunch from its own spot. It gets smaller while the water goes out of it. */
function underRoof(o: Parts, has: Goods, b: Built, built: readonly Built[], all: Piece[]) {
  hooks(b, built).forEach(({ x, y, z }, k) => {
    const it = all[k]
    if (!it) return
    const raw = it.what.replace('dried ', ''), size = isDried(it.what) ? 0.92 : 1.12 - (DRY[raw] ? 0.3 * airOf(has[it.what]!) : 0)
    // A loop round the beam, and a string down from it. In a house a wall stands under the beam, so there it comes down on the inner side.
    const beams = b.what === 'beams', r = beams ? 0.115 : 0.052, down = r + 0.05, u = beams ? x - Math.sign(x) * 0.14 : x
    o.lash([x, y, z], beams ? [0, 0, 1] : [1, 0, 0], null, r, r, STRING, 2)
    o.plain(new THREE.CylinderGeometry(0.004, 0.004, down, 5), STRING, [u, y - down / 2, z])
    o.at(turned([u, y - down, z], [0, 0, 0]).scale(new THREE.Vector3(size, size, size)), () => oneHangs(o, has, it, [0, 0, 0], k, k, PALE[raw]))
  })
}
/** What hangs there: fish by the tail, herbs with the flowers down, small food in a row on a string, cloth over the bar. */
export function hung(o: Parts, has: Goods, b: Built, house: boolean, built: readonly Built[] = []) {
  const bars = barsOf(b, house), list: Piece[] = []
  for (const [what, g] of Object.entries(has)) { const raw = what.replace('dried ', ''), row = ['berries', 'mushrooms', 'fruit'].includes(raw) ? 3 : 1, all = Math.min(MOST, g.n); for (let i = 0; i < all; i += row) list.push({ what, n: Math.min(row, all - i), i }) }
  if (isUnder(b)) return underRoof(o, has, b, built, list.sort((a, b) => a.i - b.i)) // some of each kind
  const shown = list.slice(0, ALL), long = bars.map(({ a, b }) => Math.hypot(a[0] - b[0], a[1] - b[1])), sum = long.reduce((a, n) => a + n, 0)
  // The upper bar is filled first, and then the lower ones, each with the same room between two pieces.
  let from = 0
  bars.forEach((bar, k) => {
    const n = k === bars.length - 1 ? shown.length - from : Math.min(shown.length - from, Math.ceil(Math.max(shown.length, 5) * (long[k]! / sum)))
    for (let j = 0; j < n; j++) {
      oneHangs(o, has, shown[from + j]!, on(bar, 0.12 + 0.76 * (n > 1 ? j / (n - 1) : 0.5)), from + j, j)
    }
    from += n
  })
}
/** Where this peg comes out of the wall, and its end. Each looks up a little, and none as the one beside it. */
const pegLine = (n: number, i: number, long: number): [V3, V3] => { const { u, y } = pegAt(n, i), way = 0.045 * Math.sin(i * 5.3 + n); return [[u - way * 0.4, y - 0.02, 0.01 - PEG.off], [u + way, y + 0.035 + 0.012 * Math.sin(i * 3.1), long - PEG.off]] }
/** Short sticks in the wall. The ones that broke are short ends. */
export function pegs(o: Parts, b: Built) {
  const n = pegsOf(b), left = pegsLeft(b)
  for (let i = 0; i < n; i++) { const [a, c] = pegLine(n, i, i < left ? 0.05 + PEG.out + 0.02 * Math.sin(i * 7) : 0.085); o.pole(a, c, 0.0175 + 0.003 * Math.sin(i * 4.3), i % 2 ? [1.75, 1.3, 0.95] : [1.5, 1.12, 0.84]) }
}
/** Cloth that hangs over one peg or over two: narrow and in folds at the top, and wide below. apart: metres between the two pegs. */
function gathered(o: Parts, [x, y, z]: V3, apart: number, what: string) {
  const big = !!OVER[what], long = big ? 0.66 : 0.4, low = (big ? 0.13 : 0.09) + apart * 0.5, top = 0.022 + apart * 0.5, g = new THREE.PlaneGeometry(2, 1, o.fine ? 10 : 20, o.fine ? 4 : 8), a = g.attributes.position!
  for (let i = 0; i < a.count; i++) {
    const u = a.getX(i), v = 0.5 - a.getY(i), wide = top + (low - top) * Math.sqrt(v), sag = apart * 0.22 * (1 - u * u) * (1 - v), fold = Math.cos(u * 9.4 + 0.8 * Math.sin(v * 3)) * (0.012 + 0.016 * v)
    a.setXYZ(i, u * wide + 0.012 * Math.sin(v * 5), 0.02 - sag - v * long * (1 + 0.07 * Math.sin(u * 2.1 + 1)), fold + 0.03 * Math.sqrt(v))
  }
  g.computeVertexNormals(); o.plain(g, what.startsWith('woven') ? 0xa9985a : 0xc9b893, [x, y, z])
}
/** Each thing on its own peg: what is soft lies over it, and a tool hangs from a loop. */
export function onThePegs(o: Parts, has: Goods, b: Built) {
  const n = pegsOf(b)
  for (const { what, i, at, to } of onPegs(b, has)) {
    const [a, c] = pegLine(n, at, 0.05 + PEG.out), [e, f] = pegLine(n, to, 0.05 + PEG.out), k = 0.72, p = [0, 1, 2].map(j => (a[j]! + (c[j]! - a[j]!) * k + e[j]! + (f[j]! - e[j]!) * k) / 2) as V3
    if (stuff(what).cloth || OVER[what]) gathered(o, p, c[1] === f[1] ? 0 : Math.hypot(f[0] - c[0], f[1] - c[1]), what)
    else oneHangs(o, has, { what, n: 1, i }, [p[0], p[1] + 0.01, p[2]], at, at)
  }
}
const DEEP: Record<string, { r: number; from: number; to: number }> = { basket: { r: 0.105, from: 0.03, to: 0.165 }, pot: { r: 0.07, from: 0.05, to: 0.2 }, 'dry pot': { r: 0.07, from: 0.05, to: 0.2 } }
/** A basket or a pot that stands there, with his things in it: one sees more of them the fuller it is. Long things stand in it and look out. */
export function filled(o: Parts, has: Goods, vessel: string, full: number) {
  const { r, from, to } = DEEP[vessel] ?? DEEP.basket!, up = from + (to - from) * Math.min(1, 0.25 + 0.75 * full)
  o.at(turned([0, -0.015, 0], [0, 0, 0]), () => piece(o, vessel, 0))
  let i = 0
  // With "farm" flour and grain lie in it as one mound up to its sides.
  const mound = (what: string) => farmed.on && what[0] === '~' && sizeOf(what).loose
  for (const [what] of Object.entries(has)) if (mound(what)) { const k = (r * 1.05) / sizeOf(what).size; o.at(turned([0, from + (to - from) * Math.min(1, 0.75 + 0.25 * full), 0], [0, i++, 0]).scale(new THREE.Vector3(k, k * 0.9, k)), () => kindPiece(o, what, 0, 2)) }
  for (const [what, g] of Object.entries(has)) if (!mound(what)) for (let n = 0; n < Math.min(MOST, g.n) && i < ALL; n++, i++) {
    const s = stuff(what), t = i * 2.4, long = (s.long ?? 0) >= 0.5 && !s.bend, q = r * Math.sqrt(((i * 7) % 11 + 0.5) / 12) * (long ? 0.8 : 1), small = vessel === 'basket' ? 0.72 : 0.55
    const m = turned([Math.cos(t) * q, up + 0.012 * (i % 3), Math.sin(t) * q], long ? [0.25 * Math.sin(t), 0, H - 0.25 * Math.cos(t)] : [0.3 * Math.sin(t * 3), t * 1.7, 0.3 * Math.cos(t * 2)])
    o.at(m.scale(new THREE.Vector3(small, small, small)), () => piece(o, what, n))
  }
}
/** A piece of cloth or a blanket over the bar, with the two sides down. */
function drape(o: Parts, [x, y, z]: V3, what: string) {
  const wide = OVER[what] ? 0.5 : 0.3, long = OVER[what] ? 0.42 : 0.28, g = new THREE.PlaneGeometry(wide, 2 * long, 8, 14), a = g.attributes.position!
  for (let i = 0; i < a.count; i++) { const u = a.getX(i), v = a.getY(i), d = Math.abs(v); a.setXYZ(i, u, 0.014 - Math.max(0, d - 0.02), Math.sign(v) * Math.min(0.02, d) + Math.sign(v) * 0.018 * Math.sin(u * 22) * Math.min(1, d * 6)) }
  g.computeVertexNormals(); o.plain(g, what.startsWith('woven') ? 0xa9985a : 0xc9b893, [x, y, z])
}

// ---- the wood stack. Its back is to the wall, and the cut ends look to the front

const SU = STACK.w / 2 - 0.1, SV = STACK.d / 2 - 0.13, BACK = 0.74, FRONT = 0.52, UNDER = 0.07 // half of the way between its uprights, how high they stand, and the wood that it lies on
/** A piece of wood with both ends cut, from p along z. From far away it has few sides, but never an open end. */
function split(o: Parts, r: number, l: number, [x, y, z]: V3, colour: V3, yaw: number) {
  if (!o.fine) return o.branch(r, l, [x + yaw * l / 2, y, z - l / 2], colour, [H, 0, -yaw])
  o.rnd()
  const n = o.fine === 1 ? 5 : 4, g = new THREE.CylinderGeometry(r, r, l, n, 1), uv = g.attributes.uv!, skin = (n + 1) * 2
  for (let i = 0; i < skin; i++) uv.setXY(i, uv.getX(i) * 0.35 + x, uv.getY(i) * l)
  o.put('wood', g, colour, [x, y, z], [H, 0, -yaw], false, 0.28, i => (i < skin ? WOOD.bark : WOOD.cut))
}
/** Four uprights, the wood under the rows, and a low cover that falls to the front. Each part as he had it: no two are as long, and none is straight. */
export function stack(o: Parts, b: Built) {
  const h = b.mix.body?.parts ?? {}, cover = coverIn(h), tie = tieColour(h.rope ? 'rope' : h.vine ? 'vine' : 'grass'), thick = (h.stick ?? 0) >= 4 ? 0.024 : 0.036, lean = [0.05, -0.03, 0.02, 0.06]
  const top = (i: number): V3 => { const s = i % 2 ? 1 : -1, back = i < 2; return [s * SU + lean[i]!, (back ? BACK : FRONT) * (cover ? 1 : [0.72, 0.8, 0.94, 0.78][i]!), (back ? -SV : SV) + lean[3 - i]! * 0.5] }
  if ((h['flat stone'] ?? 0) >= 2) for (let i = 0; i < Math.min(6, h['flat stone']!); i++) o.stone(0.13, [((i % 3) - 1) * 0.44 + o.rr(-0.04, 0.04), 0.02, i < 3 ? 0.18 : -0.2], 0.3)
  else for (const [i, z] of [0.2, -0.22].entries()) { const r = h.log ? 0.07 : h.pole ? 0.042 : 0.03; if (h.log || h.pole || i * 2 < (h.stick ?? 0)) o.pole([-SU - 0.12 - 0.07 * i, r * 0.6, z + 0.03], [SU + 0.16 - 0.1 * i, r * 0.6, z - 0.02], r, DARK) }
  for (let i = 0; i < 4; i++) { const [x, y, z] = top(i); o.pole([x - lean[i]! * 1.4, -0.2, z], [x, y + 0.05 + 0.03 * (i % 3), z], thick * (1 + 0.16 * (i % 2)), BARK) }
  if (!cover) return
  // Two bars, sticks across them, and the cover in rows, the lower one first.
  for (const [i, k] of [[0, 1], [2, 3]] as const) { const a = top(i), c = top(k); o.pole([a[0] - 0.14, a[1], a[2] + 0.03], [c[0] + 0.11, c[1] + 0.02, c[2] + 0.03], 0.02, BARK); for (const p of [a, c]) o.lash([p[0], p[1], p[2] + 0.015], [1, 0, 0], [0, 1, 0], 0.022, 0.026, tie, 2, 0.03) }
  const z0 = -SV - 0.13, z1 = SV + 0.2, fall = (BACK - FRONT) / (2 * SV), at = (x: number, z: number, up: number): V3 => [x, BACK + 0.03 - fall * (z + SV) + up, z], tilt = Math.atan(fall), long = Math.hypot(z1 - z0, fall * (z1 - z0))
  for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.37 + lean[i]!; o.pole(at(x, z0 + 0.02 * i, 0.01), at(x + lean[3 - i]!, z1 - 0.03 * i, 0.01), 0.015, BARK) }
  const bark = cover.of === 'bark' || cover.of === 'board', ROWS = bark ? 2 : 3, m = Math.max(1, Math.round(Math.min(bark ? 8 : 18, cover.n * (bark ? 1.4 : 2.6)) / ROWS)), colours = cover.of === 'reed' ? REED : cover.of === 'grass' ? STRAW : cover.of === 'fern' ? FROND : LEAF
  // Each row is full. What the weather took, or what he never had, is missing in step with the words for it, and not by chance.
  const holds = (i: number) => ((i + 1) * 0.618034) % 1 + 0.4 * Math.floor(i / m) // the lower edge goes first: there no other row lies over it
  const order = Array.from({ length: ROWS * m }, (_, i) => i).sort((a, b) => holds(a) - holds(b)), { much } = openIn(b), gone = new Set(order.slice(0, Math.ceil(much * order.length)))
  for (let i = 0; i < ROWS * m; i++) {
    const row = Math.floor(i / m), k = i % m, wide = (STACK.w + 0.16) / m, x = (k + 0.5 - m / 2) * wide + o.rr(-0.03, 0.03), yaw = o.rr(-0.09, 0.09), half = long * (bark ? 0.6 : 0.5), from = z1 - 0.03 - (row + 1) * (z1 - z0) / ROWS
    if (gone.has(i)) continue
    if (bark) o.bark(wide * 1.14, half, at(x, row ? z0 + half * 0.46 : z1 - half * 0.46, 0.045 + 0.035 * row), [-H + tilt, 0, yaw], [1.0, 0.76, 0.56], false)
    else o.with(() => o.thatch(wide * 1.25, half * (row ? 1.05 : 0.95), at(x, from, 0.035 + 0.022 * row), [-H + tilt, 0, yaw], colours, 24))
  }
  // Something heavy lies on it, so that the wind does not take it.
  o.pole(at(-SU - 0.12, -0.13, 0.1), at(SU + 0.04, -0.08, 0.1), 0.02, BARK); if (h['flat stone'] || h.stone) o.stone(0.09, at(0.3, -0.05, 0.13), 0.5)
}
/** The wood in it: each piece that is there, as thick as such a piece is, the thick ones below. */
export function stacked(o: Parts, has: Goods) {
  const n = (k: string) => Math.round(has[k]?.n ?? 0), wide = 2 * SU - 0.07
  let y = UNDER
  for (let i = 0, m = Math.min(16, n('pole')); i < m; i++) { const row = Math.floor(i / 6), k = i % 6; o.pole([-0.85 + o.rr(-0.06, 0.06), y + 0.042 + row * 0.075, (k - 2.5) * 0.092 + (row % 2) * 0.03], [0.85 + o.rr(-0.06, 0.06), y + 0.042 + row * 0.075, (k - 2.5) * 0.092], 0.04 + o.rr(-0.006, 0.006), BARK) }
  y += Math.ceil(Math.min(16, n('pole')) / 6) * 0.078
  /** Each piece rolls down to where it lies lowest between those that are there, so the thick ones are below, and what is not full is higher at one side. */
  const lies: { x: number; y: number; r: number }[] = [], tones: V3[] = [[2.6, 1.6, 0.92], [2.25, 1.35, 0.76], [3.0, 1.9, 1.1], [2.45, 1.45, 0.8], [2.55, 1.75, 1.1]] // warm and light: under the cover only the blue of the sky falls on it
  const roll = (m: number, r0: number, l: number, vary: number) => {
    for (let i = 0; i < m; i++) {
      const r = r0 * (1 + o.rr(-vary, vary)), room = wide / 2 - r, push = o.rr(0, 0.05)
      let best = { x: 0, y: Infinity, is: Infinity }
      for (let k = 0; k <= 60; k++) { const x = room * (k / 30 - 1); let up = y + r; for (const p of lies) { const d = Math.abs(p.x - x), R = p.r + r; if (d < R) up = Math.max(up, p.y + Math.sqrt(R * R - d * d)) } const is = up + (0.1 + push) * (x + room) * 0.6; if (is < best.is) best = { x, y: up, is } }
      lies.push({ x: best.x, y: best.y, r })
      split(o, r, l * o.rr(0.92, 1.06), [best.x, best.y, o.rr(-0.04, 0.05)], tones[i % 5]!, o.rr(-0.045, 0.045))
    }
  }
  roll(Math.min(5, n('log')), 0.09, 0.96, 0.12)
  roll(Math.min(84, n('stick')), 0.0265, 0.75, 0.25)
  for (const p of lies) y = Math.max(y, p.y + p.r)
  for (let i = 0, m = Math.min(12, n('board')); i < m; i++) o.board(0.15, 0.028, 0.85, [((i % 6) - 2.5) * 0.17, y + 0.015 + Math.floor(i / 6) * 0.03, o.rr(-0.04, 0.04)])
  for (let i = 0, m = Math.min(6, n('bark')); i < m; i++) o.bark(0.24, 0.5, [((i % 4) - 1.5) * 0.25, y + 0.02 + 0.02 * i, o.rr(-0.06, 0.06)], [-H, 0, o.rr(-0.2, 0.2)], [0.95, 0.68, 0.5], false)
}
