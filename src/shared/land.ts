/**
 * The land that he walks on: what is in the way, and the way round it. The land itself comes from terrain.ts, piece by piece.
 * Each function looks only near a point. What it works out for a piece stays in memory for some time, and never for too many pieces.
 */
import { KINDS, PIECE, STEP, terrain, WADE, WATER, type Cave, type Kind, type Rock, type Terrain, type Tree } from './terrain.ts'
import { solidsNear, storiesAhead } from './stories.ts'
import { outcropsIn } from './outcrops.ts'
import { grows } from './grow.ts'
import { solidOf, standsNow, Woods, type Felled } from './felled.ts'
import { bushesNear as thickBushes, groveNow, KNOWN, newTreesNear, setGrove, stands, thickIn, type Bush, type Grove } from './grove.ts'

export { WADE, WATER, type Bush, type Cave, type Rock, type Tree }
export type Pt = [x: number, z: number]
/** high and far: how tall it is, and from how far he can see it. Only for natural places. id: its landmark, see landmarks.ts. */
export type Place = { name: string; at: Pt; stand: Pt; surface?: number; high?: number; far?: number; id?: string }

// ---- what he changed

/** What he added to the land or took away, in metres, and how much higher the water stands at a point behind a wall of his. The world and the window each put their own here: see earth.ts and ground-live.ts. */
type Over = { high(x: number, z: number): number; water(x: number, z: number): number; laid?(x: number, z: number): string | undefined; path?(x: number, z: number): boolean; feet?(x: number, z: number): number } // feet: only in a picture. How much higher the stones and clods are there than the ground that all calculate with
const NONE: Over = { high: () => 0, water: () => 0 }
let over = NONE, made = false
/** The trees that he cut down. */
const ALL = new Woods([])
let woods = ALL, said: readonly Felled[] | undefined
/** What he changed is part of what anybody asks for now. */
const changed = () => over !== NONE || woods !== ALL || planted.length > 0 || !!groveNow()
/** The trees that he planted himself and that are large enough to stand in his way. The land that the seed made knows nothing of them. */
let planted: readonly Tree[] = []
export const plantedNow = (): readonly Tree[] => planted
/** From now on this is what he changed. undefined: nothing. */
export function putOver(o?: Over, only?: Over): void { // only: take this one away, and leave another one
  if ((over === NONE && !o) || (only && only !== over)) return
  over = o ?? NONE; changedWays = new WeakMap(); of = null
}
/** The land as the seed made it, for all that is chosen once and must stay: the landmarks, and where the animals live. */
export function asMade<T>(f: () => T): T { if (made || !changed()) return f(); made = true; try { return f() } finally { made = false } }
/** How high the water stands at a point, when it is in the water there. */
export const water = (x: number, z: number): number => WATER + (made ? 0 : over.water(x, z))
/** What he laid into the ground at this point, such as flat stones. His feet do not come to the earth there. */
export const laidAt = (x: number, z: number): string | undefined => (made ? undefined : over.laid?.(x, z))
/** Is this a part of a path that he laid? */
export const onPath = (x: number, z: number): boolean => !made && !!over.path?.(x, z)
/** Is there water at this point? */
export const isWet = (x: number, z: number): boolean => ground(x, z) < water(x, z)

/** The kinds of land. These words are for us: he sees what is there, and gives his own names. */
export const AREAS = KINDS
export type Area = Kind
export const areaAt = (x: number, z: number): Area => terrain().kindAt(x, z)
/** How much a point belongs to a kind of land, 0 to 1. */
export const belongs = (a: Area, x: number, z: number): number => terrain().kinds(x, z)[a]
/** Height of the bare ground, also under water. */
export const ground = (x: number, z: number): number => terrain().ground(x, z) + (made ? 0 : over.high(x, z))
/** Height of what he stands on. At a ford that is the bed of the river. What he built is in standing(), see made.ts. */
export const height = (x: number, z: number): number => ground(x, z) + (made ? 0 : over.feet?.(x, z) ?? 0)
/** How steep the ground is: metres up for each metre. */
export const steep = (x: number, z: number) => { const a = ground(x + 0.3, z) - ground(x - 0.3, z), b = ground(x, z + 0.3) - ground(x, z - 0.3); return Math.sqrt(a * a + b * b) / 0.6 }
export const treesNear = (x: number, z: number, r: number): Tree[] => { let all = terrain().treesNear(x, z, r); if (made) return all; if (groveNow()) all = [...all, ...newTreesNear(x, z, r).filter(t => stands(t))]; if (planted.length) all = [...all, ...planted.filter(t => Math.hypot(t.x - x, t.z - z) <= r)]; return woods === ALL ? all : standing(all) }
/** The bushes that he walks round. They are no trees: nothing hangs on them, and nobody cuts them down. Berry bushes are sources, see nature.ts. */
export const bushesNear = (x: number, z: number, r: number): Bush[] => (made ? [] : thickBushes(x, z, r))
/** The tree at just this place as it was before he cut it down: one of the first land, or a later one. */
export const treeAt = (x: number, z: number): Tree | undefined => { const same = (t: Tree) => t.x === x && t.z === z; return terrain().treesNear(x, z, 0.5).find(same) ?? newTreesNear(x, z, 0.5).find(same) ?? planted.find(same) }
/** The same trees without the ones that he cut down, and with the young ones as large as they are now. */
export const standing = (all: readonly Tree[]): Tree[] => all.flatMap(t => standsNow(t, woods.at(t)) ?? [])
/** Is this the foot of a tree that he cut down? Nothing hangs there any more. */
export const bareFoot = (x: number, z: number): boolean => !made && woods.list.some(f => Math.hypot(f.x - x, f.z - z) < 1.7)
/** Another value each time that other trees stand. */
export const woodsNow = (): Woods => woods
/** What he did to the tree at this place. undefined: it stands as the land made it. */
export const felledAt = (t: { x: number; z: number }): Felled | undefined => (made ? undefined : woods.at(t))
export const rocksNear = (x: number, z: number, r: number): Rock[] => terrain().rocksNear(x, z, r)
/** Numbers that are the same in every window. */
export function numbers(seed: number) { const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; return { rnd, rr: (a: number, b: number) => a + (b - a) * rnd() } }

// ---- a cave. Its own directions: u to the right, v to the front, where it is open.

/** The room in each cave, in metres from its middle, and how far the rock round it goes. */
export const CAVE = { wide: 1.35, deep: 1.7, out: 2.9 }
/** The turn of a cave for the picture: 0 looks to +z. */
export const caveTurn = (c: Cave) => Math.atan2(c.out[0], c.out[1])
export const caveToWorld = (c: Cave, u: number, v: number): Pt => [c.x + u * c.out[1] + v * c.out[0], c.z - u * c.out[0] + v * c.out[1]]
const toCave = (c: Cave, x: number, z: number): Pt => { const a = x - c.x, b = z - c.z; return [a * c.out[1] - b * c.out[0], a * c.out[0] + b * c.out[1]] }
/** Under the roof of a cave. */
export const inCave = (x: number, z: number) => ways().caves(x, z).some(c => { const [u, v] = toCave(c, x, z); return Math.abs(u) < CAVE.wide + 0.3 && v > -CAVE.deep - 0.3 && v < CAVE.deep })

// ---- what he can walk on

const CELL = 0.25, S = PIECE / CELL, CELLS = S * S, SQUARE = 4, Q = PIECE / SQUARE
/** No pocket smaller than this, where he would stand and find no way out. */
const LEAST = 24
const pieceOf = (c: number) => Math.floor(c / S)
/** A cell of the whole land: its number to the east and to the south. */
export type Cell = readonly [cx: number, cz: number]
export const cellPt = ([cx, cz]: Cell): Pt => [cx * CELL, cz * CELL]
/** For each cell of a piece: which part of the piece it belongs to (0: not free), and how many cells it is to the nearest one that is not free. */
type Nav = { part: Uint8Array; room: Uint8Array }
/** Where he can go from one piece into the next one. x, z: the cell on the side of the piece, a and b: the parts on both sides. */
type Door = { i: number; j: number; down: boolean; x: number; z: number; a: number; b: number }
/** Where he can walk. The things that he built make another one from it, see made.ts. */
export type Grid = {
  blocked(x: number, z: number): boolean; nav(i: number, j: number): Nav; doors(i: number, j: number, down: boolean): Door[]
  /** Makes what nav(), or all doors() of a piece, will need. It stops after each larger bit of work, so that a long search can let other things run. */
  ready(i: number, j: number, doors?: boolean): Work
}
/** Work in small steps. Between two steps something else may run. */
export type Work<T = void> = Generator<void, T, void>
/** All of it at once. */
function now<T>(work: Work<T>): T { for (;;) { const r = work.next(); if (r.done) return r.value } }

const CALM = PIECE / STEP
/** The squares between the points of the ground where it is surely dry and not steep, also in the squares round them. Not on the side of a piece: that needs the next one. */
function calmOf(h: ArrayLike<number>): Uint8Array {
  const flat = new Uint8Array(CALM * CALM), out = new Uint8Array(CALM * CALM), row = CALM + 1, most = 0.73 * 1000 * STEP // so steep to one side, and as steep to the other, is less than what stops him
  for (let b = 0; b < CALM; b++) for (let a = 0; a < CALM; a++) {
    const k = b * row + a, p = h[k]!, q = h[k + 1]!, r = h[k + row]!, s = h[k + row + 1]!
    if (p > 100 && q > 100 && r > 100 && s > 100 && Math.abs(p - q) < most && Math.abs(r - s) < most && Math.abs(p - r) < most && Math.abs(q - s) < most) flat[b * CALM + a] = 1
  }
  for (let b = 1; b < CALM - 1; b++) for (let a = 1; a < CALM - 1; a++) {
    const k = b * CALM + a
    if (flat[k - CALM - 1] && flat[k - CALM] && flat[k - CALM + 1] && flat[k - 1] && flat[k] && flat[k + 1] && flat[k + CALM - 1] && flat[k + CALM] && flat[k + CALM + 1]) out[k] = 1
  }
  return out
}
const open = new Int32Array(CELLS)
function navOf(free: Uint8Array): Nav {
  const part = new Uint8Array(CELLS), room = new Uint8Array(CELLS)
  let many = 0
  for (let c = 0; c < CELLS; c++) {
    if (!free[c] || part[c] || many >= 254) continue
    const n = ++many
    let end = 1, edge = false
    part[c] = n; open[0] = c
    for (let i = 0; i < end; i++) { // straight steps are enough: a slanted one needs both cells beside it
      const o = open[i]!, x = o % S
      if (x === 0 || x === S - 1 || o < S || o >= CELLS - S) edge = true
      if (x && free[o - 1] && !part[o - 1]) { part[o - 1] = n; open[end++] = o - 1 }
      if (x < S - 1 && free[o + 1] && !part[o + 1]) { part[o + 1] = n; open[end++] = o + 1 }
      if (o >= S && free[o - S] && !part[o - S]) { part[o - S] = n; open[end++] = o - S }
      if (o + S < CELLS && free[o + S] && !part[o + S]) { part[o + S] = n; open[end++] = o + S }
    }
    if (!edge && end < LEAST) { for (let i = 0; i < end; i++) { free[open[i]!] = 0; part[open[i]!] = 0 } many-- }
  }
  for (let c = 0; c < CELLS; c++) { const x = c % S; if (part[c]) room[c] = x && x < S - 1 && c >= S ? Math.min(254, room[c - 1]!, room[c - S]!, room[c - S - 1]!, room[c - S + 1]!) + 1 : 1 }
  for (let c = CELLS - 1; c >= 0; c--) { const x = c % S; if (part[c]) room[c] = x && x < S - 1 && c < CELLS - S ? Math.min(room[c]!, Math.min(254, room[c + 1]!, room[c + S]!, room[c + S - 1]!, room[c + S + 1]!) + 1) : 1 }
  return { part, room }
}
function doorsOf(g: Grid, i: number, j: number, down: boolean): Door[] {
  const a = g.nav(i, j).part, b = g.nav(down ? i : i + 1, down ? j + 1 : j).part, out: Door[] = []
  const one = (k: number) => (down ? a[CELLS - S + k]! : a[k * S + S - 1]!), two = (k: number) => (down ? b[k]! : b[k * S]!)
  for (let k = 0; k < S; k++) {
    if (!one(k) || !two(k)) continue
    let n = k + 1
    while (n < S && n - k < 8 && one(n) && two(n)) n++
    const m = (k + n - 1) >> 1
    out.push({ i, j, down, x: down ? i * S + m : i * S + S - 1, z: down ? j * S + S - 1 : j * S + m, a: one(m), b: two(m) })
    k = n - 1
  }
  return out
}
/** A small store for pieces: what nobody asked for the longest time goes first. */
export function keeper<T>(most: number, make: (i: number, j: number) => T): ((i: number, j: number) => T) & { has(i: number, j: number): boolean; forget(i: number, j: number): void } {
  const all = new Map<number, T>()
  let last: T | undefined, at = NaN
  const get = (i: number, j: number) => {
    const key = i * 4194304 + j
    if (key === at) return last!
    let v = all.get(key)
    if (v === undefined) { v = make(i, j); if (all.size >= most) all.delete(all.keys().next().value!) } else all.delete(key)
    all.set(key, v); at = key
    return last = v
  }
  return Object.assign(get, { has: (i: number, j: number) => all.has(i * 4194304 + j), forget: (i: number, j: number) => { if (all.delete(i * 4194304 + j)) at = NaN } })
}

const KEEP = 200, KEEP_DOORS = 4000 // doors are small, and a long way needs many of them
type Things = { squares: { x: number; z: number; r: number }[][]; caves: Cave[] }
/** The bare land with its trees and rocks. */
class Ways implements Grid {
  #t: Terrain
  /** Trees and rocks of a piece by squares of 4 m, so that a point looks only at what is near it. */
  #things = keeper<Things>(KEEP, (i, j) => {
    const x0 = i * PIECE, z0 = j * PIECE, squares: Things['squares'] = Array.from({ length: Q * Q }, () => []), all: { x: number; z: number; r: number }[] = []
    for (const p of this.#t.piecesNear(x0 + PIECE / 2, z0 + PIECE / 2, PIECE / 2 + 3)) { for (const t of p.trees) all.push({ x: t.x, z: t.z, r: this.#own ? solidOf(t, woods.at(t)) : t.trunk }); for (const o of p.rocks) all.push(o) }
    if (this.#own) { const g = thickIn(i, j); for (const t of g.trees) all.push({ x: t.x, z: t.z, r: solidOf(t, woods.at(t)) }); all.push(...g.bushes) } // the later trees and bushes, none of which goes over the side of its piece
    if (this.#own) for (const t of planted) all.push({ x: t.x, z: t.z, r: solidOf(t, woods.at(t)) })
    if (this.#old) all.push(...solidsNear(i, j)) // the places with a story
    if (this.#raw) all.push(...outcropsIn(i, j)) // the large stones of a vein, only with "matter"
    for (const o of all) for (let b = Math.max(0, Math.floor((o.z - o.r - z0) / SQUARE)); b <= Math.min(Q - 1, Math.floor((o.z + o.r - z0) / SQUARE)); b++) for (let a = Math.max(0, Math.floor((o.x - o.r - x0) / SQUARE)); a <= Math.min(Q - 1, Math.floor((o.x + o.r - x0) / SQUARE)); a++) squares[b * Q + a]!.push(o)
    return { squares, caves: this.#t.cavesNear(x0 + PIECE / 2, z0 + PIECE / 2, PIECE * 0.71 + 5) }
  })
  #old: boolean
  #own: boolean // with what he changed
  #raw: boolean // with the large stones of raw kinds
  constructor(t: Terrain, old = true, own = false, raw = false) { this.#t = t; this.#old = old; this.#own = own; this.#raw = raw }
  #ground = (x: number, z: number) => (this.#own ? this.#t.ground(x, z) + over.high(x, z) : this.#t.ground(x, z))
  /** The ground of this piece is another one now. */
  forget(i: number, j: number) { this.nav.forget(i, j); for (const d of [this.#right, this.#down]) d.forget(i, j); this.#right.forget(i - 1, j); this.#down.forget(i, j - 1) }
  /** A tree came down in it, or grew. */
  forgetTrees(i: number, j: number) { this.#things.forget(i, j); this.forget(i, j) }
  /** The heights of a piece in millimetres, at each point. */
  #heights(i: number, j: number): ArrayLike<number> {
    const h = this.#t.piece(i, j).heights
    return this.#own ? Float64Array.from(h, (v, k) => v + 1000 * over.high((i * CALM + (k % (CALM + 1))) * STEP, (j * CALM + Math.floor(k / (CALM + 1))) * STEP)) : h
  }
  caves(x: number, z: number): Cave[] { const { caves } = this.#things(Math.floor(x / PIECE), Math.floor(z / PIECE)); return caves.length ? caves.filter(c => Math.abs(c.x - x) <= 4 && Math.abs(c.z - z) <= 4) : caves }
  blocked = (x: number, z: number): boolean => {
    const t = this.#t, i = Math.floor(x / PIECE), j = Math.floor(z / PIECE), near = this.#things(i, j)
    for (const o of near.squares[Math.min(Q - 1, Math.floor((z - j * PIECE) / SQUARE)) * Q + Math.min(Q - 1, Math.floor((x - i * PIECE) / SQUARE))]!) if ((x - o.x) * (x - o.x) + (z - o.z) * (z - o.z) < o.r * o.r) return true
    for (const c of near.caves) { // rock all round, and a floor in it
      if (Math.abs(x - c.x) > 4 || Math.abs(z - c.z) > 4) continue
      const [u, v] = toCave(c, x, z)
      if (u * u + v * v <= (CAVE.out + 0.15) ** 2) return !(v > 0 ? Math.abs(u) < 1.05 : (u / CAVE.wide) ** 2 + (v / CAVE.deep) ** 2 < 0.8)
    }
    const h = this.#ground, g = h(x, z), low = this.#own ? WADE + over.water(x, z) : WADE // behind a wall of his the water is deeper
    if (g < 0.1 && (g < low || h(x + 0.2, z) < low || h(x - 0.2, z) < low || h(x, z + 0.2) < low || h(x, z - 0.2) < low)) return true
    const a = h(x + 0.3, z) - h(x - 0.3, z), b = h(x, z + 0.3) - h(x, z - 0.3)
    return Math.sqrt(a * a + b * b) / 0.6 > 1.05
  }
  nav = keeper<Nav>(KEEP, (i, j) => {
    const free = new Uint8Array(CELLS), calm = calmOf(this.#heights(i, j)), { squares, caves } = this.#things(i, j), wide = SQUARE / CELL
    for (let b = 0, c = 0; b < S; b++) for (let a = 0; a < S; a++, c++) {
      const x = (i * S + a) * CELL, z = (j * S + b) * CELL
      // On flat, dry ground only the trees and rocks can be in the way. This is most of the land, and it is much quicker.
      if (!calm[(b >> 1) * CALM + (a >> 1)] || caves.some(c => Math.abs(x - c.x) <= 4 && Math.abs(z - c.z) <= 4)) { free[c] = this.blocked(x, z) ? 0 : 1; continue }
      free[c] = 1
      for (const o of squares[Math.floor(b / wide) * Q + Math.floor(a / wide)]!) if ((x - o.x) * (x - o.x) + (z - o.z) * (z - o.z) < o.r * o.r) { free[c] = 0; break }
    }
    return navOf(free)
  })
  #right = keeper<Door[]>(KEEP_DOORS, (i, j) => doorsOf(this, i, j, false))
  #down = keeper<Door[]>(KEEP_DOORS, (i, j) => doorsOf(this, i, j, true))
  doors = (i: number, j: number, down: boolean) => (down ? this.#down : this.#right)(i, j);
  *ready(i: number, j: number, doors = false): Work {
    if (doors && this.#right.has(i, j) && this.#down.has(i, j) && this.#right.has(i - 1, j) && this.#down.has(i, j - 1)) return
    for (const [a, b] of doors ? [[i, j], [i + 1, j], [i, j + 1], [i - 1, j], [i, j - 1]] as const : [[i, j]] as const) {
      if (this.nav.has(a, b)) continue
      for (let q = b - 1; q <= b + 1; q++) for (let p = a - 1; p <= a + 1; p++) if (!this.#t.has(p, q)) { this.#t.piece(p, q); yield }
      if (this.#old) yield* storiesAhead((a + 0.5) * PIECE, (b + 0.5) * PIECE, PIECE / 2 + 7)
      this.nav(a, b); yield
    }
  }
}
const plain = new WeakMap<Terrain, Ways>(), withRaw = new WeakMap<Terrain, Ways>()
let changedWays = new WeakMap<Terrain, { ways: Ways; grid: Grid; raw: boolean }>()
let last: Ways | null = null, of: Terrain | null = null, was = false
const bare = (t: Terrain): Ways => { const raw = grows('matter'), all = raw ? withRaw : plain; let w = all.get(t); if (!w) all.set(t, w = new Ways(t, true, false, raw)); return w }
const gridOf = (w: Ways): Grid => ({ blocked: w.blocked, nav: w.nav, doors: w.doors, ready: (i, j, doors) => w.ready(i, j, doors) })
function changedNow(t: Terrain) { const raw = grows('matter'); let w = changedWays.get(t); if (!w || w.raw !== raw) { const ways = new Ways(t, true, true, raw); changedWays.set(t, w = { ways, grid: gridOf(ways), raw }) } return w }
function ways(): Ways {
  const t = terrain(), raw = grows('matter')
  if (made) return bare(t)
  if (t === of && raw === was) return last!
  of = t; was = raw
  return last = !changed() ? bare(t) : changedNow(t).ways
}
/** Where he can walk on the bare land. After a change of the ground it is another object, because all ways that were found before are kept with the old one. */
export const land = (): Grid => (made || !changed() ? ways() : changedNow(terrain()).grid)
/** He changed the ground in this circle, or the water there stands higher or lower: only these pieces are looked at again. */
export function groundIsNew(x: number, z: number, r: number): void {
  if (over === NONE) return
  const w = changedNow(terrain()), d = r + 0.8 // the slope of a point comes from what is beside it
  for (let j = Math.floor((z - d) / PIECE); j <= Math.floor((z + d) / PIECE); j++) for (let i = Math.floor((x - d) / PIECE); i <= Math.floor((x + d) / PIECE); i++) w.ways.forget(i, j)
  w.grid = gridOf(w.ways)
}
/** The trees that he cut down, as they are at the moment that is shown. It gives back where something is another way now. The same list again costs nothing. */
export function putFelled(list?: readonly Felled[]): { x: number; z: number }[] {
  if (list === said) return []
  said = list
  const was = woods, now = list?.length ? new Woods(list) : ALL, other = now.other(was)
  if (!other.length) return other
  woods = now.list.length ? now : ALL
  of = null
  if (!changed()) { changedWays = new WeakMap(); return other }
  const w = changedNow(terrain()), D = 3.5 // a piece also knows the trees that stand a little beside it
  for (const p of other) for (let j = Math.floor((p.z - D) / PIECE); j <= Math.floor((p.z + D) / PIECE); j++) for (let i = Math.floor((p.x - D) / PIECE); i <= Math.floor((p.x + D) / PIECE); i++) w.ways.forgetTrees(i, j)
  w.grid = gridOf(w.ways)
  return other
}
/** The trees and bushes that came later, as they are at the moment that is shown. true: some of them are another way now. The same record again costs nothing. */
export function putGrove(g?: Grove): boolean {
  const was = groveNow()
  if (g === was) return false
  // The record of a window is a new object with each message. And when they grew last is nothing that anybody sees: it moves while his world waits.
  if (g && was && g.up === was.up && g.gone.join() === was.gone.join() && g.home.join() === was.home.join()) return false
  setGrove(g); of = null
  if (!g || !was || g.home.join() !== was.home.join()) { changedWays = new WeakMap(); return true }
  // Only near his home do they grow, and only there does one of them go.
  const pieces = new Set<string>(), w = changedNow(terrain()), side = (a: number) => Math.floor((a * KNOWN) / PIECE)
  for (let k = 0; k < g.home.length; k += 2) pieces.add(`${side(g.home[k]!)},${side(g.home[k + 1]!)}`)
  for (const id of [...g.gone, ...was.gone]) pieces.add(id.split(':')[0]!)
  for (const key of pieces) { const [i, j] = key.split(',').map(Number); w.ways.forgetTrees(i!, j!) }
  w.grid = gridOf(w.ways)
  return true
}
/** The same for the trees that he planted. */
export function putPlanted(list: readonly Tree[] = []): boolean {
  const say = (t: Tree) => `${t.x},${t.z},${t.trunk.toFixed(2)},${t.size.toFixed(3)}`, was = new Set(planted.map(say)), now = new Set(list.map(say)), other = [...planted.filter(t => !now.has(say(t))), ...list.filter(t => !was.has(say(t)))]
  if (!other.length) return false
  planted = [...list]; of = null
  if (!changed()) { changedWays = new WeakMap(); return true }
  const w = changedNow(terrain()), D = 1.5
  for (const p of other) for (let j = Math.floor((p.z - D) / PIECE); j <= Math.floor((p.z + D) / PIECE); j++) for (let i = Math.floor((p.x - D) / PIECE); i <= Math.floor((p.x + D) / PIECE); i++) w.ways.forgetTrees(i, j)
  w.grid = gridOf(w.ways)
  return true
}
export const blocked = (x: number, z: number): boolean => ways().blocked(x, z)
const first = new WeakMap<Terrain, Ways>()
/** The same without the places with a story. The landmarks of the land ask here, so that none of them moves for such a place. */
export const blockedByLand = (x: number, z: number): boolean => { const t = terrain(); let w = first.get(t); if (!w) first.set(t, w = new Ways(t, false)); return w.blocked(x, z) }

/** Pieces with things in them, for each piece of the land under them. With one thing more in one piece, the others are still the same. */
const same = new WeakMap<Nav, Map<string, Nav>>()
/** The land with other rules near some spots: only the cells there are looked at again. what: all that the rules in a piece come from, when another grid with the same text there is the same there. */
export function landWith(at: (x: number, z: number) => boolean, spots: { x: number; z: number; r: number }[], base: Grid = land(), what?: (i: number, j: number) => string): Grid {
  const mine = new Map<string, typeof spots>(), navs = new Map<string, Nav>(), doors = new Map<string, Door[]>()
  for (const s of spots) for (let j = Math.floor((s.z - s.r) / PIECE); j <= Math.floor((s.z + s.r) / PIECE); j++) for (let i = Math.floor((s.x - s.r) / PIECE); i <= Math.floor((s.x + s.r) / PIECE); i++) { const key = `${i},${j}`, all = mine.get(key); if (all) all.push(s); else mine.set(key, [s]) }
  const g: Grid = {
    blocked: at,
    ready: (i, j, doors) => base.ready(i, j, doors),
    nav(i, j) {
      const key = `${i},${j}`, near = mine.get(key)
      if (!near) return base.nav(i, j)
      let n = navs.get(key)
      if (!n) {
        const bare = base.nav(i, j), text = what?.(i, j), had = same.get(bare) ?? new Map<string, Nav>()
        if (text !== undefined && (n = had.get(text))) { navs.set(key, n); return n }
        const free = bare.part.map(p => (p ? 1 : 0))
        for (const s of near) for (let b = Math.max(0, Math.floor((s.z - s.r) / CELL) - j * S); b <= Math.min(S - 1, Math.ceil((s.z + s.r) / CELL) - j * S); b++) for (let a = Math.max(0, Math.floor((s.x - s.r) / CELL) - i * S); a <= Math.min(S - 1, Math.ceil((s.x + s.r) / CELL) - i * S); a++) free[b * S + a] = at((i * S + a) * CELL, (j * S + b) * CELL) ? 0 : 1
        navs.set(key, n = navOf(free))
        if (text !== undefined) { if (had.size >= 6) had.delete(had.keys().next().value!); had.set(text, n); same.set(bare, had) }
      }
      return n
    },
    doors(i, j, down) {
      if (!mine.has(`${i},${j}`) && !mine.has(down ? `${i},${j + 1}` : `${i + 1},${j}`)) return base.doors(i, j, down)
      const key = `${i},${j},${down}`
      let d = doors.get(key)
      if (!d) doors.set(key, d = doorsOf(g, i, j, down))
      return d
    },
  }
  return g
}

const wides = new WeakMap<Grid, Grid[]>()
const WIDER: Record<1 | 2, readonly (readonly [number, number])[]> = { 1: [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]], 2: [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [2, 1], [-2, 1], [2, -1], [-2, -1], [1, 2], [-1, 2], [1, -2], [-1, -2]] }
/** The same land for something wider than he is, like a cart: each step has so many cells of free ground more on all sides. */
export function wideGrid(base: Grid, more: 1 | 2): Grid {
  const had = wides.get(base) ?? [], round = WIDER[more]
  if (!had.length) wides.set(base, had)
  if (had[more]) return had[more]
  const g: Grid = {
    blocked: (x, z) => base.blocked(x, z) || !partAt(g, [Math.round(x / CELL), Math.round(z / CELL)]),
    nav: keeper<Nav>(24, (i, j) => {
      const { part } = base.nav(i, j), free = new Uint8Array(CELLS), in_ = (k: number) => k >= more && k < S - more
      for (let b = 0, c = 0; b < S; b++) for (let a = 0; a < S; a++, c++) if (part[c]) free[c] = Number(in_(a) && in_(b) ? round.every(([p, q]) => part[c + q * S + p]) : round.every(([p, q]) => partAt(base, [i * S + a + p, j * S + b + q])))
      return navOf(free)
    }),
    doors: (() => { const [across, down] = [false, true].map(d => keeper<Door[]>(200, (i, j) => doorsOf(g, i, j, d))) as [ReturnType<typeof keeper<Door[]>>, ReturnType<typeof keeper<Door[]>>]; return (i, j, d) => (d ? down : across)(i, j) })(),
    *ready(i, j, doors) { for (const [a, b] of doors ? [[i, j], [i + 1, j], [i, j + 1], [i - 1, j], [i, j - 1]] as const : [[i, j]] as const) { yield* base.ready(a, b, true); g.nav(a, b); yield } },
  }
  return had[more] = g
}

const others = new WeakMap<Grid, Grid>()
/** The same land for a large animal: free(x, z, was) says for each cell if it can stand there. One for each land, so it is asked once. */
export function gridFor(base: Grid, free: (x: number, z: number, was: boolean) => boolean): Grid {
  const had = others.get(base)
  if (had) return had
  const g: Grid = {
    blocked: (x, z) => !free(x, z, !base.blocked(x, z)),
    nav: keeper<Nav>(24, (i, j) => { const { part } = base.nav(i, j), out = new Uint8Array(CELLS); for (let b = 0, c = 0; b < S; b++) for (let a = 0; a < S; a++, c++) out[c] = free((i * S + a) * CELL, (j * S + b) * CELL, part[c]! > 0) ? 1 : 0; return navOf(out) }),
    doors: (() => { const [across, down] = [false, true].map(d => keeper<Door[]>(200, (i, j) => doorsOf(g, i, j, d))) as [ReturnType<typeof keeper<Door[]>>, ReturnType<typeof keeper<Door[]>>]; return (i, j, d) => (d ? down : across)(i, j) })(),
    *ready(i, j, doors) { for (const [a, b] of doors ? [[i, j], [i + 1, j], [i, j + 1], [i - 1, j], [i, j - 1]] as const : [[i, j]] as const) { yield* base.ready(a, b, true); g.nav(a, b); yield } },
  }
  others.set(base, g)
  return g
}

/** The nearest water within reach, or null. */
export function waterNear(x: number, z: number, reach: number): Pt | null {
  for (let r = 0.2; r <= reach; r += 0.1) for (let i = 0; i < 24; i++) {
    const p: Pt = [x + Math.cos(i * 0.2618) * r, z + Math.sin(i * 0.2618) * r]
    if (isWet(...p)) return p
  }
  return null
}

// ---- which parts of the land hang together

const partAt = (g: Grid, [cx, cz]: Cell) => { const i = pieceOf(cx), j = pieceOf(cz); return g.nav(i, j).part[(cz - j * S) * S + cx - i * S]! }
const nodeOf = (i: number, j: number, part: number) => ((i + 500000) * 1000000 + j + 500000) * 256 + part
const nodeAt = (g: Grid, c: Cell) => nodeOf(pieceOf(c[0]), pieceOf(c[1]), partAt(g, c))
/** All doors out of a part of a piece. */
function outOf(g: Grid, i: number, j: number, part: number, each: (d: Door) => void) {
  for (const d of g.doors(i, j, false)) if (d.a === part) each(d)
  for (const d of g.doors(i, j, true)) if (d.a === part) each(d)
  for (const d of g.doors(i - 1, j, false)) if (d.b === part) each(d)
  for (const d of g.doors(i, j - 1, true)) if (d.b === part) each(d)
}
/** The nearest cell where he can stand. It looks in rings round the point. good: only such cells count. most: so many cells away. */
export function nearestFree(x: number, z: number, g: Grid = land(), good?: (c: Cell) => boolean, most = 160): Cell | null {
  const cx = Math.round(x / CELL), cz = Math.round(z / CELL), off = Math.hypot(cx * CELL - x, cz * CELL - z)
  let best: Cell | null = null, bd = Infinity
  for (let r = 0; r <= most && r * CELL - off <= bd; r++) for (let j = cz - r; j <= cz + r; j++) {
    const row = j === cz - r || j === cz + r
    for (let i = cx - r; i <= cx + r; i += row || !r ? 1 : 2 * r) {
      const d = Math.hypot(i * CELL - x, j * CELL - z)
      if (d < bd && partAt(g, [i, j]) && (!good || good([i, j]))) { bd = d; best = [i, j] }
    }
  }
  return best
}
const reached = new WeakMap<Grid, Map<number, Set<number>>>()
/** All that he can reach from a point, not further than so many pieces away. The answer says yes or no for a cell. */
export function reachedFrom(from: Pt, g: Grid = land(), round = 2): (c: Cell) => boolean {
  const start = nearestFree(...from, g)
  if (!start) return () => false
  let old = reached.get(g)
  if (!old) reached.set(g, old = new Map())
  const key = nodeAt(g, start) * 4 + round, had = old.get(key), seen = had ?? new Set<number>()
  if (had) return c => had.has(nodeAt(g, c))
  if (old.size >= 40) old.clear()
  old.set(key, seen)
  const si = pieceOf(start[0]), sj = pieceOf(start[1]), list: [number, number, number][] = [[si, sj, partAt(g, start)]]
  seen.add(nodeOf(...list[0]!))
  while (list.length) {
    const [i, j, p] = list.pop()!
    // A door to a piece that is too far away is not opened, so that no land is made for it.
    for (const [a, b, down, far] of [[i, j, false, i + 1 - si > round], [i, j, true, j + 1 - sj > round], [i - 1, j, false, si - i + 1 > round], [i, j - 1, true, sj - j + 1 > round]] as const) {
      if (far) continue
      for (const d of g.doors(a, b, down)) {
        const fore = a === i && b === j
        if ((fore ? d.a : d.b) !== p) continue
        const n: [number, number, number] = fore ? (down ? [i, j + 1, d.b] : [i + 1, j, d.b]) : [a, b, d.a], key = nodeOf(...n)
        if (!seen.has(key)) { seen.add(key); list.push(n) }
      }
    }
  }
  return c => seen.has(nodeAt(g, c))
}
type Entry = [x: number, z: number, so: number]
const routes = new WeakMap<Grid, Map<string, Map<number, Entry[]>>>()
/** The doors through which he comes into each part of the land near him, and how far it is to them. */
function routesFrom(start: Cell, g: Grid): Map<number, Entry[]> {
  let old = routes.get(g)
  if (!old) routes.set(g, old = new Map())
  const key = `${Math.round(start[0] / 8)},${Math.round(start[1] / 8)},${nodeAt(g, start)}`, had = old.get(key)
  if (had) return had
  if (old.size >= 40) old.clear()
  const out = new Map<number, Entry[]>(), best = new Map<Door, number>(), done = new Set<Door>(), heap = new Heap<[Door, boolean]>(), most = (STAGE + ROUND) / CELL
  const into = (i: number, j: number, part: number, x: number, z: number, so: number) => {
    const n = nodeOf(i, j, part), all = out.get(n)
    if (all) all.push([x, z, so]); else out.set(n, [[x, z, so]])
    outOf(g, i, j, part, d => {
      const s = so + Math.hypot(d.x - x, d.z - z) + 1
      if (done.has(d) || s > most || s >= (best.get(d) ?? Infinity) || Math.hypot(d.x - start[0], d.z - start[1]) * CELL > STAGE + PIECE) return
      best.set(d, s); heap.put([d, d.i === i && d.j === j], s)
    })
  }
  into(pieceOf(start[0]), pieceOf(start[1]), partAt(g, start), ...start, 0)
  while (heap.size) {
    const [d, fore] = heap.take()
    if (done.has(d)) continue
    done.add(d)
    if (fore) into(d.down ? d.i : d.i + 1, d.down ? d.j + 1 : d.j, d.b, d.x, d.z, best.get(d)!); else into(d.i, d.j, d.a, d.x, d.z, best.get(d)!)
  }
  old.set(key, out)
  return out
}
/** Which points he can reach from here, or come so near that his paws reach them. No: there is no way, or it is a very long way round. */
export function canReach(from: Pt, g: Grid = land()): (p: Pt) => boolean {
  const start = nearestFree(...from, g)
  if (!start) return () => false
  const all = routesFrom(start, g), most = (ROUND - 15) / CELL
  return p => {
    const straight = Math.hypot(p[0] / CELL - start[0], p[1] / CELL - start[1])
    return !!nearestFree(...p, g, c => !!all.get(nodeAt(g, c))?.some(([x, z, so]) => so + Math.hypot(c[0] - x, c[1] - z) <= straight + most), 4)
  }
}
/** Can he walk from one point to the other, without a very long way round? */
export function connected(a: Pt, b: Pt, g: Grid = land()): boolean { const c = nearestFree(...b, g); return !!c && reachedFrom(a, g)(c) }

/** A tree near him, and a spot behind it, seen from where he is. null: there is no tree near. */
export function behindTree([x, z]: Pt, g: Grid = land()): { at: Pt; stand: Pt } | null {
  const trees = treesNear(x, z, 40).filter(t => t.trunk > 0.25).sort((a, b) => Math.hypot(a.x - x, a.z - z) - a.trunk - Math.hypot(b.x - x, b.z - z) + b.trunk).slice(0, 8), there = reachedFrom([x, z], g, 1)
  for (const t of trees) for (const turn of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
    const a = Math.atan2(t.x - x, t.z - z) + turn, r = t.trunk + 0.35, stand: Pt = [t.x + Math.sin(a) * r, t.z + Math.cos(a) * r], c = g.blocked(...stand) ? null : nearestFree(...stand, g, undefined, 2)
    if (c && Math.hypot(c[0] * CELL - stand[0], c[1] * CELL - stand[1]) < 0.4 && there(c)) return { at: [t.x, t.z], stand }
  }
  return null
}

// ---- the way

function clear(a: Pt, b: Pt, g: Grid): boolean {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(long / 0.08), step = long / n
  for (let i = 1; i < n;) {
    const x = a[0] + ((b[0] - a[0]) * i) / n, z = a[1] + ((b[1] - a[1]) * i) / n, cx = Math.round(x / CELL), cz = Math.round(z / CELL), pi = pieceOf(cx), pj = pieceOf(cz)
    // Far from everything it needs no look at each step. No thing is so thin that it lies between two cells.
    const far = g.nav(pi, pj).room[(cz - pj * S) * S + cx - pi * S]!
    if (far > 2) { i += Math.max(1, Math.floor(((far - 2) * CELL) / step)); continue }
    if (g.blocked(x, z)) return false
    i++
  }
  return true
}

/** A list with the lowest sum on top. */
class Heap<T> {
  #what: T[] = []; #sum: number[] = []
  get size() { return this.#what.length }
  put(what: T, sum: number) {
    let i = this.#what.length
    this.#what.push(what); this.#sum.push(sum)
    while (i && this.#sum[(i - 1) >> 1]! > sum) { this.#what[i] = this.#what[(i - 1) >> 1]!; this.#sum[i] = this.#sum[(i - 1) >> 1]!; i = (i - 1) >> 1 }
    this.#what[i] = what; this.#sum[i] = sum
  }
  take(): T {
    const top = this.#what[0]!, last = this.#what.pop()!, ls = this.#sum.pop()!, size = this.#what.length
    for (let i = 0; size;) {
      let k = 2 * i + 1
      if (k + 1 < size && this.#sum[k + 1]! < this.#sum[k]!) k++
      if (k >= size || this.#sum[k]! >= ls) { this.#what[i] = last; this.#sum[i] = ls; break }
      this.#what[i] = this.#what[k]!; this.#sum[i] = this.#sum[k]!; i = k
    }
    return top
  }
}

const cost = new Float32Array(CELLS), prev = new Int32Array(CELLS), mark = new Int32Array(CELLS)
let round = 0
/** The way between two cells of the same part of one piece. The cells come out in order, without the first one. */
function inside(part: Uint8Array, start: number, goal: number): number[] {
  const p = part[start]!, gx = goal % S, gz = Math.floor(goal / S), seen = 2 * ++round, done = seen + 1, heap = new Heap<number>()
  const left = (c: number) => { const x = Math.abs((c % S) - gx), z = Math.abs(Math.floor(c / S) - gz); return x > z ? x + 0.41421 * z : z + 0.41421 * x }
  heap.put(start, left(start)); cost[start] = 0; prev[start] = -1; mark[start] = seen
  while (heap.size) {
    const c = heap.take()
    if (mark[c] === done) continue
    mark[c] = done
    if (c === goal) break
    const cx = c % S, cz = Math.floor(c / S)
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx, z = cz + dz, n = z * S + x
      if ((!dx && !dz) || x < 0 || z < 0 || x >= S || z >= S || part[n] !== p || mark[n] === done) continue
      if (dx && dz && (!part[cz * S + x] || !part[z * S + cx])) continue // not through a corner
      const k = cost[c]! + (dx && dz ? 1.41421 : 1)
      if (mark[n] === seen && k >= cost[n]!) continue
      cost[n] = k; prev[n] = c; mark[n] = seen
      heap.put(n, k + left(n))
    }
  }
  const out: number[] = []
  for (let c = goal; c !== start && c !== -1; c = prev[c]!) out.push(c)
  return out.reverse()
}

/** A walk is planned in parts of about this length. The next part comes when he is there: see World. */
export const STAGE = 110
/** So much further than the straight line he goes round something, when it is only to come nearer. */
const ROUND = 150
/** And so much further when there is no shorter way: his home can be on the other side of a river, and he must be able to come back to it. */
const FAR_ROUND = 600
/** So many pieces he looks at in one plan. A longer way needs more than one plan. */
const MOST_PIECES = 400
/** A part of the land that has no way out within so many parts is a pocket. */
const POCKET = 40
type Step = { d: Door; fore: boolean } // fore: he comes to the door from the side of its own piece
const across = ({ d, fore }: Step): [number, number, number] => (fore ? (d.down ? [d.i, d.j + 1, d.b] : [d.i + 1, d.j, d.b]) : [d.i, d.j, d.a])
const doorKey = (d: Door) => ((d.x + 2e7) * 4e7 + d.z + 2e7) * 2 + (d.down ? 1 : 0)
/** The pieces that a square round a point touches. */
function* readyRound([x, z]: Pt, r: number, g: Grid, doors = false): Work {
  const all: [number, number][] = [], i0 = Math.floor((x - r) / PIECE), j0 = Math.floor((z - r) / PIECE)
  for (let j = j0; j <= Math.floor((z + r) / PIECE); j++) for (let i = i0; i <= Math.floor((x + r) / PIECE); i++) all.push([i, j])
  const off = ([i, j]: [number, number]) => Math.hypot((i + 0.5) * PIECE - x, (j + 0.5) * PIECE - z)
  for (const [i, j] of all.sort((a, b) => off(a) - off(b))) yield* g.ready(i, j, doors)
}
/** Makes the land ready that canReach() and a walk from here need, so that nobody has to wait for it. */
export const lookAhead = (at: Pt, g: Grid = land()): Work => readyRound(at, STAGE + PIECE, g, true)

/**
 * One walk to a point, as far away as it may be. First the way from piece to piece through the doors between them, then the steps in each piece.
 * What it found out stays for the next part of the walk, so he never goes back and forth. When there is no way, it ends at the nearest point that he can reach.
 */
export class Walk {
  readonly to: Pt
  readonly grid: Grid
  #plan: Step[] = []
  #end: { cell: Cell; spot: Pt | null } | null = null // where the plan ends. null: it ends at its last door, and there he looks further
  #planned = false
  #parts = Infinity // metres of one part
  #left = Infinity // metres that he still goes for this
  /** From places where he has looked round: so far it is to the goal at least. */
  #atLeast = new Map<number, number>()
  constructor(to: Pt, grid: Grid = land()) { this.to = to; this.grid = grid }

  /** The next part, from where he is. more: it does not end there. The same point twice: there is no way that brings him nearer. */
  *next(from: Pt): Work<{ path: Pt[]; more: boolean }> {
    const g = this.grid, to = this.to, straight = Math.hypot(to[0] - from[0], to[1] - from[1])
    yield* readyRound(from, 1, g)
    const start = nearestFree(...from, g)
    if (!start) return { path: [from, from], more: false }
    if (this.#left === Infinity) { this.#left = straight + Math.max(FAR_ROUND, straight); if (straight > STAGE * 1.5) this.#parts = STAGE }
    if (this.#planned && !this.#fits(start)) this.#planned = false
    if (!this.#planned) {
      yield* readyRound(to, 1, g)
      if (!partAt(g, [Math.round(to[0] / CELL), Math.round(to[1] / CELL)])) yield* readyRound(to, 40, g)
      const goal = nearestFree(...to, g), spot = goal && !g.blocked(...to) && Math.hypot(goal[0] * CELL - to[0], goal[1] * CELL - to[1]) < 0.6 ? to : null
      if (spot && straight <= STAGE * 1.5) {
        for (let k = 1, n = Math.ceil(straight / 20); k < n; k++) yield* readyRound([from[0] + ((to[0] - from[0]) * k) / n, from[1] + ((to[1] - from[1]) * k) / n], 1, g)
        if (clear(from, spot, g)) return { path: [from, spot], more: false }
      }
      if (!(yield* this.#look(start, goal, spot))) return { path: [from, from], more: false }
      this.#planned = true
    }
    // ---- the steps in each piece
    const pts: Pt[] = [from]
    let at: Cell = start, gone = 0
    const walk = (c: Cell) => {
      const i = pieceOf(c[0]), j = pieceOf(c[1])
      for (const n of inside(g.nav(i, j).part, (at[1] - j * S) * S + at[0] - i * S, (c[1] - j * S) * S + c[0] - i * S)) pts.push([(i * S + (n % S)) * CELL, (j * S + Math.floor(n / S)) * CELL])
      at = c
    }
    while (this.#plan.length && gone < this.#parts) {
      const { d, fore } = this.#plan.shift()!, here: Cell = [d.x, d.z], there: Cell = d.down ? [d.x, d.z + 1] : [d.x + 1, d.z], was = at
      yield* g.ready(pieceOf(at[0]), pieceOf(at[1]))
      walk(fore ? here : there)
      at = fore ? there : here
      pts.push(cellPt(at))
      gone += Math.hypot(at[0] - was[0], at[1] - was[1]) * CELL
      yield
    }
    let more = true
    if (!this.#plan.length) {
      if (this.#end && gone < this.#parts) {
        const { cell, spot } = this.#end
        yield* g.ready(pieceOf(cell[0]), pieceOf(cell[1]))
        walk(cell)
        if (spot) { if (pts.length > 1) pts.pop(); pts.push(spot) }
        more = false
      } else if (!this.#end) this.#planned = false
    }
    if (pts.length === 1) pts.push(cellPt(at))
    const path: Pt[] = [from]
    for (let i = 0, last = cellPt([0, 0]); i < pts.length - 1;) { // the furthest point in sight: large steps first, then smaller ones
      let j = i + 1
      const p = pts[i]!
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 20) { yield* readyRound(p, 40, g); last = p }
      for (let step = 64; step; step >>= 1) while (j + step < pts.length && clear(p, pts[j + step]!, g)) j += step
      path.push(pts[j]!); i = j
      yield
    }
    for (let i = 1; i < path.length; i++) this.#left -= Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1])
    return { path, more }
  }

  /** Is he where the rest of the plan begins? */
  #fits(start: Cell): boolean {
    const [i, j, part] = [pieceOf(start[0]), pieceOf(start[1]), partAt(this.grid, start)], s = this.#plan[0], cell = this.#end?.cell
    if (s) return s.fore ? s.d.i === i && s.d.j === j && s.d.a === part : (s.d.down ? s.d.i === i && s.d.j + 1 === j : s.d.i + 1 === i && s.d.j === j) && s.d.b === part
    return !!cell && pieceOf(cell[0]) === i && pieceOf(cell[1]) === j && partAt(this.grid, cell) === part
  }

  /** Is the goal in a small part of the land that is closed all round? Then no search from here can find a way into it. */
  *#pocket(goal: Cell, start: Cell): Work<boolean> {
    const g = this.grid, home = nodeAt(g, start), first: [number, number, number] = [pieceOf(goal[0]), pieceOf(goal[1]), partAt(g, goal)], seen = new Set([nodeOf(...first)]), list = [first]
    for (const [i, j, part] of list) {
      if (list.length > POCKET || seen.has(home)) return false
      yield* g.ready(i, j, true)
      outOf(g, i, j, part, d => { const n = across({ d, fore: d.i === i && d.j === j }), key = nodeOf(...n); if (!seen.has(key)) { seen.add(key); list.push(n) } })
    }
    return !seen.has(home)
  }

  /** From door to door. false: there is no way that brings him nearer. */
  *#look(start: Cell, goal: Cell | null, spot: Pt | null, again = false): Work<boolean> {
    const g = this.grid, to = this.to, aim: Cell = goal ?? [Math.round(to[0] / CELL), Math.round(to[1] / CELL)], sp = partAt(g, start), si = pieceOf(start[0]), sj = pieceOf(start[1])
    const gi = pieceOf(aim[0]), gj = pieceOf(aim[1]), gp = goal ? partAt(g, goal) : 0, straight = Math.hypot(aim[0] - start[0], aim[1] - start[1])
    this.#plan = []; this.#end = goal && { cell: goal, spot }
    if (goal && gi === si && gj === sj && gp === sp) return true
    type By = { so: number; by: Door | null; fore: boolean }
    const way = new Map<Door, By>(), done = new Set<Door>(), heap = new Heap<Door | null>(), parts = new Set<number>(), pieces = new Set<number>()
    const limit = !again && (!goal || (yield* this.#pocket(goal, start))) ? Math.min(this.#left / CELL, straight + ROUND / CELL) : this.#left / CELL
    const left = (d: Door) => Math.hypot(d.x - aim[0], d.z - aim[1]), least = (d: Door) => Math.max(left(d), this.#atLeast.get(doorKey(d)) ?? 0)
    let found: Door | null = null, last: Door | null = null, best = Infinity, over = false, n = 0
    const step = (i: number, j: number, part: number, x: number, z: number, so: number, by: Door | null) => {
      parts.add(nodeOf(i, j, part))
      if (goal && i === gi && j === gj && part === gp) { const s = so + Math.hypot(x - goal[0], z - goal[1]); if (s < best) { best = s; last = by; heap.put(null, s) } }
      outOf(g, i, j, part, d => {
        if (done.has(d)) return
        const s = so + Math.hypot(d.x - x, d.z - z) + 1, had = way.get(d), all = s + least(d)
        if ((had && had.so <= s) || all > limit) return
        way.set(d, { so: s, by, fore: d.i === i && d.j === j }); heap.put(d, all)
      })
    }
    pieces.add(si * 4194304 + sj); yield* g.ready(si, sj, true)
    step(si, sj, sp, ...start, 0, null)
    while (heap.size) {
      const d = heap.take()
      if (!d) { found = last; over = true; break }
      if (done.has(d)) continue
      const { so, fore } = way.get(d)!, [i, j, part] = across({ d, fore })
      if (!pieces.has(i * 4194304 + j)) {
        if (pieces.size >= MOST_PIECES) { // far enough for one plan. He goes to the best door, and what lies behind him now counts as further away than it looks
          const all = so + least(d)
          for (const o of done) this.#atLeast.set(doorKey(o), Math.max(least(o), all - way.get(o)!.so))
          found = d; over = true; this.#end = null
          break
        }
        pieces.add(i * 4194304 + j); yield* g.ready(i, j, true)
      }
      done.add(d)
      step(i, j, part, d.x, d.z, so, d)
      if (++n % 50 === 0) yield
    }
    if (!over) { // there is no way: as near as it goes
      const near = goal && !again ? nearestFree(...to, g, c => parts.has(nodeAt(g, c)), 60) : null
      if (near) return yield* this.#look(start, near, null, true)
      for (const o of done) if (!found || left(o) < left(found)) found = o
      if (!found || left(found) > straight - 4) return false
      this.#end = { cell: this.#beyond({ d: found, fore: way.get(found)!.fore }), spot: null }
    }
    for (let d: Door | null = found; d; d = way.get(d)!.by) this.#plan.push({ d, fore: way.get(d)!.fore })
    this.#plan.reverse()
    return true
  }
  /** The cell on the other side of a door. */
  #beyond({ d, fore }: Step): Cell { return !fore ? [d.x, d.z] : d.down ? [d.x, d.z + 1] : [d.x + 1, d.z] }
}
/** A walkable path round the obstacles, all at once. It ends at the target, or at the nearest point that he can reach. Of a way to a target that is far away it is only the first part. */
export const findPath = (from: Pt, to: Pt, g: Grid = land()): Pt[] => now(new Walk(to, g).next(from)).path
