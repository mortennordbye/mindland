/**
 * Where the raw kinds of the canon lie in the land: sand at the inner side of a bend, shells at a pool, ochre in a slope, ore in the stony hills. Pure functions of the number of the land.
 * They came later than the land, so they have ids of their own ("3,-2:d4") and chances of their own. Nothing of nature.ts, landmarks.ts or stories.ts moves or changes for them: each looks for a spot that is free.
 * Common ones are decided piece by piece. A rare one is decided for a large square: a quick look at the shape of the land chooses one piece of it, and only that piece is made and searched. So a question about one place never makes far land.
 * Only + - * / and Math.sqrt here, as in terrain.ts, or two windows could have one place at two spots.
 */
import { DAY } from './clock.ts'
import type { Pt } from './land.ts'
import { firstSourcesNear as sourcesNear } from './nature.ts'
import { squaresNear, wideOf, type Solid } from './stories.ts'
import { openedLand, PIECE, terrain, WADE, WATER, type Kind as Area, type Terrain } from './terrain.ts'

/** The place in this list is a part of each id: a new kind goes to the end. */
export const RAWS = ['sand', 'gravel', 'shell', 'salt', 'chalk', 'red ochre', 'yellow ochre', 'ash', 'magnetite', 'malachite', 'bitumen'] as const
export type RawName = (typeof RAWS)[number]
/** How it lies there. bank: at the water, along its edge. scar: bare earth in a slope, where the grass slid down. vein: in rock that looks out of a hill. crust: on flat ground. bed: a soft, flat heap. seep: it comes out of the ground and runs down. wash: small round pieces that a stream carried down from a slope, see washed.ts. */
export type Lie = 'bank' | 'scar' | 'vein' | 'crust' | 'bed' | 'seep' | 'wash'
/** way: along its long side. In a slope that is level, and down is the way down. long and wide: from end to end, in metres. stand: where he stands to take of it. */
export type Deposit = { id: string; what: RawName; lie: Lie; at: Pt; stand: Pt; way: Pt; down: Pt; long: number; wide: number; area: Area; n: number }
/** What he took, only for places that he touched: when, and how much he left there. */
export type Dug = Record<string, { at: number; left: number }>

type High = (x: number, z: number) => number
type Look = { land: Terrain; high: High; x: number; z: number; h: number; is: (...a: Area[]) => number }
/**
 * most: pieces at one place. back: his days until an empty one is full again, 0: never. far: from how many metres he can see it.
 * square: one place in so many by so many pieces of the land, if luck says so. from: not nearer than this to where his life began.
 * fits: does it make sense here? It gives the long side.
 */
type Rule = { lie: Lie; most: number; back: number; far: number; long: [number, number]; wide: [number, number]; square: number; luck: number; from: number; fits: (o: Look) => Pt | null }
const D = 0.7071067811865476, WAYS: readonly Pt[] = [[1, 0], [D, D], [0, 1], [-D, D], [-1, 0], [-D, -D], [0, -1], [D, -D]]
const len = (a: number, b: number) => Math.sqrt(a * a + b * b)
const far = (a: Readonly<Pt>, b: Readonly<Pt>) => len(a[0] - b[0], a[1] - b[1])
/** The way down here, and how steep it is over two metres. */
function slope({ high, x, z }: Look): { down: Pt; steep: number } { const a = high(x - 1, z) - high(x + 1, z), b = high(x, z - 1) - high(x, z + 1), l = len(a, b); return { down: l < 1e-6 ? [1, 0] : [a / l, b / l], steep: l / 2 } }
const level = ([a, b]: Pt): Pt => [-b, a]
/** At the edge of the water, on a side that is not steep. The way to the water. */
function shore(o: Look): Pt | null {
  if (o.h < -0.42 || o.h > 0.12 || slope(o).steep > 0.55) return null
  return WAYS.find(([a, b]) => o.high(o.x + 2.2 * a, o.z + 2.2 * b) < WATER - 0.06) ?? null
}
/** How much a river turns towards this spot, in parts of a circle for each metre. More than 0: this is the inner side, where the water is slow and lays down what it carries. */
function bend({ land, x, z }: Look): { way: Pt; turn: number } | null {
  const f = land.flow(x, z)
  if (!f) return null
  const { way: w, off } = f, s = off > 0 ? 1 : -1, a = land.flow(x - s * w[1] * Math.abs(off) + 5 * w[0], z + s * w[0] * Math.abs(off) + 5 * w[1]), b = land.flow(x - s * w[1] * Math.abs(off) - 5 * w[0], z + s * w[0] * Math.abs(off) - 5 * w[1])
  return { way: w, turn: a && b ? ((a.way[0] - b.way[0]) * w[1] * s - (a.way[1] - b.way[1]) * w[0] * s) / 10 : 0 }
}
/** Bare earth shows where a slope is so steep that grass slides down, and he can still stand on it. */
const scar = (o: Look, least: number, land: number): Pt | null => { if (land < 0.55 || o.h < 0.25) return null; const s = slope(o); return s.steep > least && s.steep < 0.85 ? level(s.down) : null }
const flat = (o: Look, r: number, most: number) => WAYS.every(([a, b]) => Math.abs(o.high(o.x + a * r, o.z + b * r) - o.h) < most)

export const RULES: Record<RawName, Rule> = {
  sand: { lie: 'bank', most: 12, back: 6, far: 22, long: [6, 8.5], wide: [2.6, 3.6], square: 1, luck: 0.85, from: 14, fits: o => { if (!shore(o)) return null; const b = bend(o); return b && b.turn > 0.012 ? b.way : null } },
  // Where the water is shallow it runs fast: it takes the sand away, and the small stones stay.
  gravel: { lie: 'bank', most: 10, back: 16, far: 20, long: [5, 7.5], wide: [2.4, 3.2], square: 1, luck: 1, from: 14, fits: o => { const w = shore(o), b = w && bend(o); return b && [2.5, 3.5].every(d => o.high(o.x + w[0] * d, o.z + w[1] * d) > WADE - 0.2) ? b.way : null } },
  shell: { lie: 'bank', most: 8, back: 24, far: 12, long: [3, 4.5], wide: [1.4, 2], square: 1, luck: 0.7, from: 14, fits: o => { const w = shore(o); return w && o.h < -0.18 && !o.land.flow(o.x, o.z) && [3.5, 5, 6.5].every(d => o.high(o.x + w[0] * d, o.z + w[1] * d) < -0.75) ? level(w) : null } },
  // Water stands there after the rain, and the sun takes it away.
  salt: { lie: 'crust', most: 5, back: 12, far: 26, long: [5, 7.5], wide: [4, 5.5], square: 3, luck: 1, from: 60, fits: o => (o.h > 0.08 && o.h < 1 && o.is('stone hill', 'clay bank') > 0.6 && flat(o, 2.5, 0.16) && flat(o, 4, 0.32) ? [1, 0] : null) },
  chalk: { lie: 'scar', most: 14, back: 0, far: 34, long: [5, 8], wide: [2.2, 3.2], square: 3, luck: 0.85, from: 40, fits: o => scar(o, 0.36, o.is('berry slope', 'wild meadow', 'pine slope', 'garden')) },
  'red ochre': { lie: 'scar', most: 9, back: 0, far: 28, long: [4, 6.5], wide: [1.8, 2.6], square: 4, luck: 0.85, from: 60, fits: o => scar(o, 0.36, o.is('clay bank', 'pine slope', 'stone hill')) },
  'yellow ochre': { lie: 'scar', most: 9, back: 0, far: 28, long: [4, 6.5], wide: [1.8, 2.6], square: 3, luck: 0.85, from: 40, fits: o => scar(o, 0.34, o.is('clay bank', 'pine slope', 'old forest')) },
  // Lightning burnt a tree there, long ago.
  ash: { lie: 'bed', most: 8, back: 0, far: 18, long: [3.2, 4.2], wide: [2.8, 3.6], square: 4, luck: 0.8, from: 60, fits: o => (o.h > 0.15 && o.is('old forest', 'pine slope') > 0.7 && slope(o).steep < 0.2 && flat(o, 2, 0.4) ? [1, 0] : null) },
  magnetite: { lie: 'vein', most: 5, back: 0, far: 20, long: [3.2, 4.4], wide: [2, 2.6], square: 8, luck: 1, from: 160, fits: o => scar(o, 0.38, o.is('stone hill') > 0.85 ? 1 : 0) },
  malachite: { lie: 'vein', most: 5, back: 0, far: 22, long: [3, 4.2], wide: [2, 2.6], square: 9, luck: 1, from: 200, fits: o => scar(o, 0.38, o.is('stone hill') > 0.85 ? 1 : 0) },
  bitumen: { lie: 'seep', most: 4, back: 30, far: 16, long: [3.2, 4.2], wide: [2, 2.6], square: 14, luck: 1, from: 280, fits: o => { const s = slope(o); return o.h > 0.1 && s.steep > 0.05 && s.steep < 0.22 && o.is('clay bank') > 0.7 ? s.down : null } },
}
/** What a stream carried down: at most so many pieces at one spot, his days until the water has brought them again, and from how many metres he sees them. */
export const WASH = { most: 3, back: 12, far: 8 }
export const isWash = (id: string) => /^-?\d+,-?\d+:w-?\d+\.-?\d+\.\d+:d\d+$/.test(id)
/** From how many metres he can see it. */
export const farOf = (d: Deposit): number => (d.lie === 'wash' ? WASH : RULES[d.what]).far
const backOf = (id: string) => (isWash(id) ? WASH : RULES[RAWS[Number(id.split(':d')[1])]!])?.back
const TRIES = 40, LOOKS = 90, IN = 5.2 // IN: so far from the side of a piece, so that it needs no other piece

const at2 = (v: number) => Math.round(v * 100) / 100
const look = (land: Terrain, high: High, x: number, z: number): Look => { let k: Record<Area, number> | undefined; return { land, high, x, z, h: high(x, z), is: (...a) => { k ??= land.kinds(x, z); return a.reduce((s, q) => s + k![q], 0) } } }
type Store = { pieces: Map<string, Deposit[]>; squares: Map<string, { i: number; j: number; x: number; z: number } | null> }
const stores = new WeakMap<Terrain, Store>()
const storeOf = (land: Terrain): Store => { let s = stores.get(land); if (!s) stores.set(land, s = { pieces: new Map(), squares: new Map() }); return s }

/** The piece of a large square that has the rare kind, and the spot that spoke for it. It asks only for the shape of the land and makes none of it. */
function chosen(land: Terrain, k: number, i: number, j: number): { i: number; j: number; x: number; z: number } | null {
  const rule = RULES[RAWS[k]!], n = rule.square, p = land.from[0] / PIECE, q = land.from[1] / PIECE, a = Math.floor((i + p) / n), b = Math.floor((j + q) / n), all = storeOf(land).squares, key = `${k}:${a},${b}`, had = all.get(key)
  if (had !== undefined) return had
  const luck = (m: number) => land.chance(a, b, 8000 + 400 * k + m), home = openedLand().at
  let out: { i: number; j: number; x: number; z: number } | null = null
  if (luck(0) < rule.luck) for (let t = 0; t < LOOKS && !out; t++) {
    const u = luck(1 + 4 * t) * n, v = luck(2 + 4 * t) * n, i = a * n + Math.floor(u) - p, j = b * n + Math.floor(v) - q, x = at2(i * PIECE + IN + (u - Math.floor(u)) * (PIECE - 2 * IN)), z = at2(j * PIECE + IN + (v - Math.floor(v)) * (PIECE - 2 * IN))
    if (far([x, z], home) > rule.from + 8 && rule.fits(look(land, (x, z) => land.shape(x, z), x, z))) out = { i, j, x, z }
  }
  if (all.size >= 4000) all.clear()
  all.set(key, out)
  return out
}
/** Can he stand there? Not in deep water, not on a wall, not in a trunk or a rock. */
function stands(land: Terrain, x: number, z: number): boolean {
  const g = land.ground(x, z)
  if (g < -0.35 || len(land.ground(x + 0.3, z) - land.ground(x - 0.3, z), land.ground(x, z + 0.3) - land.ground(x, z - 0.3)) > 0.5) return false
  return !land.treesNear(x, z, 3).some(t => len(t.x - x, t.z - z) < t.trunk + 0.35) && !land.rocksNear(x, z, 3).some(o => len(o.x - x, o.z - z) < o.r + 0.35)
}
/** The spot where he stands: beside it on the lower side, or on it. */
export function standBy(land: Terrain, at: Pt, down: Pt): Pt | null {
  for (const r of [1.1, 0.7, 0.3]) for (const [a, b] of [...WAYS].sort((p, q) => q[0] * down[0] + q[1] * down[1] - p[0] * down[0] - p[1] * down[1])) { const p: Pt = [at2(at[0] + a * r), at2(at[1] + b * r)]; if (stands(land, ...p)) return p }
  return null
}

/** All of them in one piece of the land: at most one of each kind. */
export function depositsIn(i: number, j: number): Deposit[] {
  const land = terrain(), all = storeOf(land).pieces, key = `${i},${j}`, had = all.get(key)
  if (had) return had
  const out: Deposit[] = [], I = i + land.from[0] / PIECE, J = j + land.from[1] / PIECE, home = openedLand().at
  RAWS.forEach((what, k) => {
    const rule = RULES[what], luck = (m: number) => land.chance(I, J, 13000 + 400 * k + m), rare = rule.square > 1 ? chosen(land, k, i, j) : undefined
    if (rare === null || (rare ? rare.i !== i || rare.j !== j : luck(0) >= rule.luck)) return
    for (let t = 0; t < TRIES * (rare ? 3 : 1); t++) {
      const x = rare && !t ? rare.x : at2(i * PIECE + IN + luck(2 + 4 * t) * (PIECE - 2 * IN)), z = rare && !t ? rare.z : at2(j * PIECE + IN + luck(3 + 4 * t) * (PIECE - 2 * IN)), o = look(land, (x, z) => land.ground(x, z), x, z), way = far([x, z], home) > rule.from ? rule.fits(o) : null
      if (!way) continue
      const n = luck(4 + 4 * t), long = at2(rule.long[0] + n * (rule.long[1] - rule.long[0])), wide = at2(rule.wide[0] + luck(5 + 4 * t) * (rule.wide[1] - rule.wide[0])), half = long / 2
      // Nothing of the land stands in it, and nothing else lies in it.
      const inIt = (x1: number, z1: number, r: number) => { const a = x1 - x, b = z1 - z, u = Math.max(0, Math.abs(a * way[0] + b * way[1]) - half), v = Math.max(0, Math.abs(b * way[0] - a * way[1]) - wide / 2); return len(u, v) < r }
      if (land.treesNear(x, z, half + 3).some(q => inIt(q.x, q.z, q.trunk + 0.1)) || land.rocksNear(x, z, half + 3).some(q => inIt(q.x, q.z, q.r + 0.1)) || land.cavesNear(x, z, half + 5).length || sourcesNear([x, z], half + 0.6).some(q => inIt(q.at[0], q.at[1], 0.5))) continue
      if (out.some(q => far(q.at, [x, z]) < (q.long + long) / 2 + 2)) continue
      if (squaresNear((i + 0.5) * PIECE, (j + 0.5) * PIECE, 0).some(s => s.all.some(q => far(q.at, [x, z]) < half + wideOf(q.name) + 0.6) || s.story?.trail.some(p => inIt(p[0], p[1], 0.7)))) continue
      const down = slope(o).down, stand = standBy(land, [x, z], down)
      if (!stand) continue
      out.push({ id: `${key}:d${k}`, what, lie: rule.lie, at: [x, z], stand, way, down, long, wide, area: land.kindAt(x, z), n })
      return
    }
  })
  if (all.size >= 600) all.clear()
  all.set(key, out)
  return out
}
/** Metres from its edge. 0: the point is on it. */
export function offIt(d: Deposit, x: number, z: number): number { const a = x - d.at[0], b = z - d.at[1], u = Math.abs(a * d.way[0] + b * d.way[1]), v = Math.abs(b * d.way[0] - a * d.way[1]), l = len((2 * u) / d.long, (2 * v) / d.wide); return l <= 1 ? 0 : len(u, v) * (1 - 1 / l) }
/** All with their middle within r metres. clear: where something of his life is already. None is there. */
export function depositsNear([x, z]: Pt, r: number, clear: readonly Solid[] = openedLand().clear ?? []): Deposit[] {
  const out: Deposit[] = []
  for (let j = Math.floor((z - r) / PIECE); j <= Math.floor((z + r) / PIECE); j++) for (let i = Math.floor((x - r) / PIECE); i <= Math.floor((x + r) / PIECE); i++) for (const d of depositsIn(i, j)) if (far(d.at, [x, z]) <= r && !clear.some(c => offIt(d, c.x, c.z) < c.r)) out.push(d)
  return out
}
/** All places of one kind within r metres, the nearest first. A rare kind is quick to find: only the pieces that have it are made. may: only the pieces of the land where it is true, the others are not made. */
export function findAll(what: RawName, at: Pt, r: number, may: (i: number, j: number) => boolean = () => true): Deposit[] {
  const gap = (v: number, i: number) => Math.max(0, i * PIECE - v, v - (i + 1) * PIECE), tooFar = (i: number, j: number) => far([gap(at[0], i), gap(at[1], j)], [0, 0]) > r // no spot of that piece is near enough
  const land = terrain(), k = RAWS.indexOf(what), n = RULES[what].square, out = new Map<string, Deposit>(), lo = [Math.floor((at[0] - r) / PIECE), Math.floor((at[1] - r) / PIECE)] as const, hi = [Math.floor((at[0] + r) / PIECE), Math.floor((at[1] + r) / PIECE)] as const
  for (let j = lo[1]; j < hi[1] + n; j += n) for (let i = lo[0]; i < hi[0] + n; i += n) { const c = n > 1 ? chosen(land, k, i, j) : { i, j }, d = c && !tooFar(c.i, c.j) && may(c.i, c.j) && depositsIn(c.i, c.j).find(d => d.what === what); if (d && far(d.at, at) <= r) out.set(d.id, d) }
  return [...out.values()].sort((a, b) => far(a.at, at) - far(b.at, at))
}
export function depositOf(id: string): Deposit | undefined { const m = /^(-?\d+),(-?\d+):d\d+$/.exec(id); return m ? depositsIn(Number(m[1]), Number(m[2])).find(d => d.id === id) : undefined }

/** How many pieces a place has when nobody touched it: a large one has more. */
export const mostAt = (d: Deposit): number => (d.lie === 'wash' ? Math.min(WASH.most, 1 + Math.floor(WASH.most * d.n)) : Math.round(RULES[d.what].most * (0.75 + 0.5 * d.n)))
/** How many pieces are there now. */
export function lies(d: Deposit, dug: Dug, now: number): number {
  const t = dug[d.id], most = mostAt(d), back = backOf(d.id)
  return !t ? most : Math.floor(Math.min(most, t.left + (back ? (most * Math.max(0, now - t.at)) / (back * DAY) : 0)) + 1e-6)
}
/** He takes up to so many. A place that is full again is forgotten. One that does not come back is kept for ever, so his land remembers it. */
export function dig(d: Deposit, many: number, dug: Dug, now: number): { got: number; dug: Dug } {
  const there = lies(d, dug, now), got = Math.max(0, Math.min(there, Math.floor(many)))
  if (!got) return { got: 0, dug }
  const kept = Object.entries(dug).filter(([id, t]) => { const back = backOf(id); return !back || now - t.at < back * DAY })
  return { got, dug: { ...Object.fromEntries(kept), [d.id]: { at: now, left: there - got } } }
}
