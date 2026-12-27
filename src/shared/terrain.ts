// The endless land. A number makes all of it, piece by piece, and the same number always makes the same land.
//
// Rules for this file:
// - Only + - * / Math.sqrt, floor, round, min, max and imul. Math.sin, cos, pow and hypot can differ in the last digit
//   between browsers, and then two windows would have a tree at two spots.
// - The land of a living world never changes, and test/terrain.test.ts holds fixed hashes of it. What he took and what he knows points to sources and landmarks by their number in a piece.
// - A change here, or in landmarks.ts, that moves something needs a new VERSION. Then first copy this file and landmarks.ts as they are (terrain1.ts, landmarks1.ts) and never change the copies.
//   openLand() and knowsLand() take the generator of the version that the saved land has, on the server and in the window. Only new worlds get the new one, and the old hashes stay in the test beside the new ones.

import type { Material } from './nature.ts'

export const VERSION = 1
export const PIECE = 48, STEP = 0.5
export const WATER = -0.55
/** He can stand in water that is not deeper than this: it comes up to his knees. */
export const WADE = -0.72
export const KINDS = ['old forest', 'pine slope', 'stone hill', 'berry slope', 'clay bank', 'wild meadow', 'garden'] as const
export type Kind = (typeof KINDS)[number]
export type Tree = { model: 'great' | 'olive' | 'far' | 'pine' | 'birch' | 'rowan' | 'dead'; x: number; z: number; size: number; turn: number; trunk: number }
export type Rock = { x: number; z: number; size: number; turn: number; r: number }
/** A cave: the ground in it and before it is flat. turn: where it opens. out: the direction to the front. */
export type Cave = { x: number; z: number; y: number; out: [number, number] }
/** A place where something grows or lies. The id says the piece and the number in it. */
export type Source = { id: string; what: Material; at: [number, number]; area: Kind }
export type Piece = { i: number; j: number; heights: Int16Array; trees: Tree[]; rocks: Rock[]; caves: Cave[]; sources: Source[] }

type Share = readonly (readonly [Material, number])[]
/** On open ground: how probable each thing is in a square of 6 m. */
const OPEN: Record<Kind, Share> = {
  'old forest': [['stick', 0.12], ['log', 0.07], ['fern', 0.12], ['mushrooms', 0.04], ['vine', 0.05]],
  'pine slope': [['pole', 0.17], ['stick', 0.12], ['mushrooms', 0.03], ['fern', 0.03]],
  'stone hill': [['stone', 0.17], ['flat stone', 0.13], ['flint', 0.1], ['herbs', 0.04], ['stick', 0.05]],
  'berry slope': [['berries', 0.26], ['herbs', 0.13], ['vine', 0.07], ['stick', 0.07], ['grass', 0.05], ['roots', 0.03]],
  'clay bank': [['stone', 0.05], ['roots', 0.05], ['stick', 0.04], ['grass', 0.05]],
  'wild meadow': [['roots', 0.13], ['seeds', 0.13], ['grass', 0.18], ['herbs', 0.05]],
  garden: [['stick', 0.05], ['stone', 0.04], ['grass', 0.06], ['herbs', 0.04], ['fern', 0.03], ['mushrooms', 0.02], ['roots', 0.02], ['log', 0.015]],
}
/** At the foot of a tree. */
const FOOT: Record<Tree['model'], Share> = {
  far: [['leaves', 0.16], ['nuts', 0.18], ['mushrooms', 0.1], ['bark', 0.1], ['vine', 0.06]], olive: [['leaves', 0.12], ['fruit', 0.12], ['vine', 0.08], ['mushrooms', 0.06]],
  great: [['nuts', 0.4], ['fruit', 0.4], ['leaves', 0.2]], pine: [['resin', 0.07], ['mushrooms', 0.02], ['bark', 0.03]],
  birch: [], rowan: [], dead: [], // these came later, see grove.ts: the number of the land makes none of them
}
/** At the water, in a square of 5 m that has a bank in it. */
const BANK: Share = [['reed', 0.16], ['fish', 0.13], ['clay', 0.03]], CLAY_BANK: Share = [['clay', 0.4], ['reed', 0.3], ['fish', 0.2]]
const FOOD = new Set<Material>(['berries', 'nuts', 'mushrooms', 'roots', 'fruit', 'fish', 'seeds', 'herbs'])
const pick = (list: Share, v: number): Material | null => { for (const [what, p] of list) { if (v < p) return what; v -= p } return null }

const N = PIECE / STEP, ROW = N + 1
const clamp = (v: number) => Math.min(1, Math.max(0, v))
const ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const far = (x: number, z: number) => Math.sqrt(x * x + z * z)
const D = 0.7071067811865476, WAYS = [[1, 0], [D, D], [0, 1], [-D, D], [-1, 0], [-D, -D], [0, -1], [D, -D]] as const
const EAST = Float64Array.from(WAYS, w => w[0]), SOUTH = Float64Array.from(WAYS, w => w[1])

export class Terrain {
  readonly seed: number
  /** The middle of his world lies here in the land of the number, always a whole number of 240 m, so that all squares stay in place. */
  readonly from: readonly [number, number]
  #pieces = new Map<string, Piece>()
  #caves = new Map<string, Cave | null>()
  #last: Piece | null = null
  #at = new Int32Array(4 * 4096).fill(-2147483648) // for each square its place, its use, and the directions of its four corners
  constructor(seed: number, from: readonly [number, number] = [0, 0]) { this.seed = seed | 0; this.from = from }

  // ---- numbers that look like chance

  /** 0 to 1, always the same for the same square and the same use k. */
  chance(i: number, j: number, k: number): number {
    let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k + 1, 1274126177) ^ Math.imul(this.seed, 1597334677)
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); h = Math.imul(h ^ (h >>> 15), 0x1b873593)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
  }
  /** Soft hills between about -1 and 1. Each corner of a square has a direction, and the land goes up that way. */
  #noise(x: number, z: number, k: number): number {
    const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j, u = a * a * a * (a * (a * 6 - 15) + 10), v = b * b * b * (b * (b * 6 - 15) + 10)
    // The last squares stay in a table: the points of a piece ask for the same ones many times.
    const at = this.#at, n = (Math.imul(i, 31) + Math.imul(j, 1009) + Math.imul(k, 7919)) & 4095, m = 4 * n
    if (at[m] !== i || at[m + 1] !== j || at[m + 2] !== k) {
      const way = (i: number, j: number) => Math.floor(this.chance(i, j, k) * 8)
      at[m] = i; at[m + 1] = j; at[m + 2] = k; at[m + 3] = way(i, j) | (way(i + 1, j) << 3) | (way(i, j + 1) << 6) | (way(i + 1, j + 1) << 9)
    }
    const d = at[m + 3]!, e = d & 7, f = (d >> 3) & 7, g = (d >> 6) & 7, h = d >> 9
    const p = EAST[e]! * a + SOUTH[e]! * b, q = EAST[f]! * (a - 1) + SOUTH[f]! * b, r = EAST[g]! * a + SOUTH[g]! * (b - 1), s = EAST[h]! * (a - 1) + SOUTH[h]! * (b - 1)
    return 1.5 * ((p * (1 - u) + q * u) * (1 - v) + (r * (1 - u) + s * u) * v)
  }
  #waves(x: number, z: number, k: number, n = 3): number {
    let s = 0, a = 1, f = 1
    for (let i = 0; i < n; i++) { s += a * this.#noise(x * f + i * 17.31 + 0.37, z * f - i * 9.13 + 0.61, k + i); a *= 0.5; f *= 2.03 }
    return s
  }

  // ---- the shape of the land

  /** The slow changes: how rough, wet and sunny it is, and the way to the nearest river in metres (about). */
  #climate(x: number, z: number) {
    x += this.from[0]; z += this.from[1]
    const bx = x + 13 * this.#noise(x / 34, z / 34, 50), bz = z + 13 * this.#noise(x / 34, z / 34, 51)
    return { x, z, bx, bz, rough: this.#waves(bx / 125, bz / 125, 20, 2) }
  }
  /** The river follows the line where a slow wave is zero. The slope of the wave turns its value into metres. */
  #river(x: number, z: number): number {
    const w = (a: number, b: number) => this.#waves(a / 150, b / 150, 40, 2), v = w(x, z)
    if (Math.abs(v) > 0.45) return 40
    const a = w(x + 2, z) - v, b = w(x, z + 2) - v
    return Math.abs(v) / Math.max(0.0045, Math.sqrt(a * a + b * b) / 2)
  }
  /** Which way a river runs at a spot: along the line of its wave, so it is one way all along it. off: metres to its middle, less than 0 on the left bank. null: no river is near. It only reads the land and moves nothing in it. */
  flow(x: number, z: number): { way: [number, number]; off: number } | null {
    const v = (a: number, b: number) => { const c = this.#climate(a, b); return this.#waves(c.bx / 150, c.bz / 150, 40, 2) }, a = (v(x + 1, z) - v(x - 1, z)) / 2, b = (v(x, z + 1) - v(x, z - 1)) / 2, l = far(a, b), off = v(x, z) / Math.max(l, 1e-6)
    return l < 1e-5 || Math.abs(off) > 6 ? null : { way: [-b / l, a / l], off }
  }
  /** How much a spot belongs to each kind of land. Together about 1. */
  kinds(x: number, z: number): Record<Kind, number> { const c = this.#climate(x, z); return this.#kindsOf({ rough: c.rough, wet: this.#waves(c.bx / 105, c.bz / 105, 10, 2), sun: this.#waves(c.bx / 95, c.bz / 95, 30, 2) }) }
  #kindsOf(c: { rough: number; wet: number; sun: number }): Record<Kind, number> {
    const s = 0.05, stone = ease(0.36 - s, 0.36 + s, c.rough), pine = ease(0.1 - s, 0.1 + s, c.rough) * (1 - stone), low = 1 - stone - pine
    const wet = ease(0.14 - s, 0.14 + s, c.wet) * low, dry = low - wet, clay = ease(0.04 + s, 0.04 - s, c.sun)
    const meadow = ease(0.16 - s, 0.16 + s, c.sun) * dry, rest = dry - meadow, garden = ease(-0.2 + s, -0.2 - s, c.wet)
    return { 'stone hill': stone, 'pine slope': pine, 'clay bank': wet * clay, 'berry slope': wet * (1 - clay), 'wild meadow': meadow, garden: rest * garden, 'old forest': rest * (1 - garden) }
  }
  kindAt(x: number, z: number): Kind { const w = this.kinds(x, z); let best: Kind = 'garden'; for (const k of KINDS) if (w[k] > w[best]) best = k; return best }

  /** Height without the flat ground of a cave. */
  #raw(x: number, z: number): number {
    const c = this.#climate(x, z), hill = ease(-0.15, 0.75, c.rough), river = this.#river(c.bx, c.bz); x = c.x; z = c.z
    let h = 0.75 + 0.4 * this.#waves(x / 11, z / 11, 1) + 1.5 * (0.7 + this.#waves(x / 48, z / 48, 4)) * (0.35 + hill) + 9.5 * hill * hill
    if (h < 0.15) h = 0.15 + (h - 0.15) * 0.06
    // A river cuts in: a flat bed, a bank, a valley. At a ford the bed is so high that he can walk through, and the river still runs over it.
    const wide = 1.15 + 0.75 * clamp(0.5 + this.#noise(x / 60, z / 60, 45)), q = river / wide
    if (q < 14) {
      const low = 0.02 + (h - 0.02) * ease(1.1, 4.6 + h * 0.75, q), ford = ease(0.3, 0.48, this.#noise(x / 21, z / 21, 46)), bed = -1.25 + ford * 0.59
      h = q < 1.5 ? bed + (Math.max(low, 0.02) - bed) * ease(0.6, 1.5, q) : low
    }
    const lake = this.#waves(x / 80, z / 80, 60, 2)
    if (lake > 0.46) { const k = lake - 0.46; h = Math.min(h, k < 0.05 ? h + (0.12 - h) * ease(0, 0.05, k) : 0.12 - 1.7 * ease(0.05, 0.12, k)) }
    return h
  }
  /** At most one cave in each square of 120 m, on a stone hill. */
  #cave(i: number, j: number): Cave | null {
    const key = `${i},${j}`, had = this.#caves.get(key)
    if (had !== undefined) return had
    let cave: Cave | null = null
    for (let n = 0; n < 6 && !cave; n++) {
      const x = (i + 0.15 + 0.7 * this.chance(i, j, 80 + n)) * 120 - this.from[0], z = (j + 0.15 + 0.7 * this.chance(i, j, 90 + n)) * 120 - this.from[1]
      if (this.kinds(x, z)['stone hill'] < 0.8) continue
      // It opens to where the ground goes down.
      const a = this.#raw(x - 5, z) - this.#raw(x + 5, z), b = this.#raw(x, z - 5) - this.#raw(x, z + 5), l = far(a, b)
      if (l < 0.5) continue
      const out: [number, number] = [a / l, b / l], y = this.#raw(x + out[0] * 5, z + out[1] * 5)
      if (y > 0.6) cave = { x, z, y, out }
    }
    this.#caves.set(key, cave)
    return cave
  }
  cavesNear(x: number, z: number, r: number): Cave[] {
    const out: Cave[] = [], a = x + this.from[0], b = z + this.from[1]
    for (let j = Math.floor((b - r) / 120); j <= Math.floor((b + r) / 120); j++) for (let i = Math.floor((a - r) / 120); i <= Math.floor((a + r) / 120); i++) { const c = this.#cave(i, j); if (c && far(c.x - x, c.z - z) <= r) out.push(c) }
    return out
  }
  /** The exact height. Slow: use ground(). */
  shape(x: number, z: number): number {
    return this.#shape(x, z, this.cavesNear(x, z, 9))
  }
  /** caves: all that are nearer than 9 m, in the order of cavesNear. More of them do no harm. */
  #shape(x: number, z: number, caves: Cave[]): number {
    let h = this.#raw(x, z)
    for (const c of caves) h += (c.y - h) * (1 - ease(3.6, 9, far(x - c.x, z - c.z)))
    return h
  }

  // ---- pieces

  piece(i: number, j: number): Piece {
    if (this.#last && this.#last.i === i && this.#last.j === j) return this.#last
    const key = `${i},${j}`
    let p = this.#pieces.get(key)
    if (!p) { p = this.#make(i, j); if (this.#pieces.size >= 400) this.#pieces.delete(this.#pieces.keys().next().value!) } else this.#pieces.delete(key)
    this.#pieces.set(key, p) // the one that nobody used for the longest time is first
    return this.#last = p
  }
  has(i: number, j: number): boolean { return this.#pieces.has(`${i},${j}`) }
  /** Takes a piece of this same land that was made elsewhere, such as in a worker of the window. */
  hold(p: Piece): void { const key = `${p.i},${p.j}`; if (this.#pieces.has(key)) return; if (this.#pieces.size >= 400) this.#pieces.delete(this.#pieces.keys().next().value!); this.#pieces.set(key, p) }
  /** Height of the ground, between the points of the grid. */
  ground(x: number, z: number): number {
    const i = Math.floor(x / PIECE), j = Math.floor(z / PIECE), g = this.piece(i, j).heights
    const u = (x - i * PIECE) / STEP, v = (z - j * PIECE) / STEP, a = Math.min(N - 1, Math.floor(u)), b = Math.min(N - 1, Math.floor(v)), p = u - a, q = v - b, k = b * ROW + a
    return ((g[k]! * (1 - p) + g[k + 1]! * p) * (1 - q) + (g[k + ROW]! * (1 - p) + g[k + ROW + 1]! * p) * q) / 1000
  }
  #make(i: number, j: number): Piece {
    const heights = new Int16Array(ROW * ROW), x0 = i * PIECE, z0 = j * PIECE, trees = this.#wood(i, j), rocks: Rock[] = [], caves = this.cavesNear(x0 + PIECE / 2, z0 + PIECE / 2, 48).filter(c => c.x >= x0 && c.x < x0 + PIECE && c.z >= z0 && c.z < z0 + PIECE)
    const round = this.cavesNear(x0 + PIECE / 2, z0 + PIECE / 2, 44)
    for (let b = 0, k = 0; b < ROW; b++) for (let a = 0; a < ROW; a++, k++) heights[k] = Math.round(this.#shape(x0 + a * STEP, z0 + b * STEP, round) * 1000)
    this.#each(6, x0, z0, 120, (x, z, r) => {
      const w = this.kinds(x, z), size = 1 + 2.6 * r(3) * r(3) + (r(4) > 0.93 ? 1.8 : 0)
      if (r(2) < 0.32 * w['stone hill'] + 0.02 && this.#stands(x, z, size * 0.4)) rocks.push({ x, z, size, turn: r(5) * 6.283, r: size * 0.38 })
    })
    const stones = rocks.filter(o => trees.every(t => far(t.x - o.x, t.z - o.z) > t.trunk + o.r + 0.7))
    return { i, j, heights, trees, rocks: stones, caves, sources: this.#sources(i, j, trees, stones) }
  }
  #wood(i: number, j: number): Tree[] {
    const trees: Tree[] = [], x0 = i * PIECE, z0 = j * PIECE
    this.#each(8, x0, z0, 100, (x, z, r) => { const t = this.#tree(x, z, r); if (t) trees.push(t) })
    this.#each(4, x0, z0, 110, (x, z, r) => { const t = this.#pine(x, z, r); if (t) trees.push(t) })
    return trees
  }
  /** Only the trees of a piece. Much quicker than the whole piece. */
  treesOf(i: number, j: number): Tree[] { return this.#pieces.get(`${i},${j}`)?.trees ?? this.#wood(i, j) }
  #sources(i: number, j: number, trees: Tree[], rocks: Rock[]): Source[] {
    const out: Source[] = [], x0 = i * PIECE, z0 = j * PIECE
    const add = (what: Material | null, x: number, z: number, gap = 2) => {
      // Inside the piece, so that two pieces never put two things on one spot.
      if (!what || x < x0 + 0.4 || z < z0 + 0.4 || x > x0 + PIECE - 0.4 || z > z0 + PIECE - 0.4) return
      if (trees.some(t => far(t.x - x, t.z - z) < t.trunk + 0.3) || rocks.some(o => far(o.x - x, o.z - z) < o.r + 0.3) || out.some(s => far(s.at[0] - x, s.at[1] - z) < gap)) return
      if (this.cavesNear(x, z, 4.5).length) return
      out.push({ id: `${i},${j}:${out.length}`, what, at: [Math.round(x * 100) / 100, Math.round(z * 100) / 100], area: this.kindAt(x, z) })
    }
    this.#each(5, x0, z0, 130, (x, z, r) => {
      const h = this.shape(x, z)
      if (h < -0.2 || h > 0.45 || ![[1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]].some(([a, b]) => this.shape(x + a!, z + b!) < -0.6)) return
      add(pick(this.kinds(x, z)['clay bank'] > 0.5 ? CLAY_BANK : BANK, r(2)), x, z)
    })
    for (const t of trees) {
      const n = Math.round(t.x * 100), m = Math.round(t.z * 100), way = this.#way(this.chance(n + this.from[0] * 100, m + this.from[1] * 100, 141)), d = t.trunk + 0.45 + 0.4 * this.chance(n + this.from[0] * 100, m + this.from[1] * 100, 142)
      if (this.shape(t.x + way[0] * d, t.z + way[1] * d) > 0) add(pick(FOOT[t.model], this.chance(n + this.from[0] * 100, m + this.from[1] * 100, 140)), t.x + way[0] * d, t.z + way[1] * d)
    }
    this.#each(6, x0, z0, 150, (x, z, r) => {
      const h = this.shape(x, z), what = pick(OPEN[this.kindAt(x, z)], r(2))
      if (what && h > 0 && Math.max(Math.abs(this.shape(x + 0.5, z) - h), Math.abs(this.shape(x, z + 0.5) - h)) < 0.3) add(what, x, z, 2.6)
    })
    return out
  }
  /** A direction from a number of 0 to 1. */
  #way(v: number): readonly [number, number] { return WAYS[Math.floor(v * 8)]! }
  /** The pieces that touch a circle. */
  piecesNear(x: number, z: number, r: number): Piece[] {
    const out: Piece[] = []
    for (let j = Math.floor((z - r) / PIECE); j <= Math.floor((z + r) / PIECE); j++) for (let i = Math.floor((x - r) / PIECE); i <= Math.floor((x + r) / PIECE); i++) out.push(this.piece(i, j))
    return out
  }
  /** Those of them that are not made yet, and that take a moment. */
  unmade(x: number, z: number, r: number): [number, number][] {
    const out: [number, number][] = []
    for (let j = Math.floor((z - r) / PIECE); j <= Math.floor((z + r) / PIECE); j++) for (let i = Math.floor((x - r) / PIECE); i <= Math.floor((x + r) / PIECE); i++) if (!this.has(i, j)) out.push([i, j])
    return out
  }
  treesNear(x: number, z: number, r: number): Tree[] { return this.piecesNear(x, z, r).flatMap(p => p.trees.filter(t => far(t.x - x, t.z - z) <= r)) }
  rocksNear(x: number, z: number, r: number): Rock[] { return this.piecesNear(x, z, r).flatMap(p => p.rocks.filter(o => far(o.x - x, o.z - z) <= r)) }
  /** A source by its id: the piece and the number in it. */
  source(id: string): Source | undefined { const [i, j] = id.split(':')[0]!.split(',').map(Number); return this.piece(i!, j!).sources.find(s => s.id === id) }
  /** All that grows or lies within r metres. */
  sourcesNear(x: number, z: number, r: number): Source[] {
    const out: Source[] = []
    for (let j = Math.floor((z - r) / PIECE); j <= Math.floor((z + r) / PIECE); j++) for (let i = Math.floor((x - r) / PIECE); i <= Math.floor((x + r) / PIECE); i++) for (const s of this.piece(i, j).sources) if (far(s.at[0] - x, s.at[1] - z) <= r) out.push(s)
    return out
  }

  // ---- a fair start

  /** What is missing for a life that begins here. Empty: a fair spot. Distances are ways on foot. */
  missing(x: number, z: number): string[] {
    const R = 100, n = 2 * R + 1, way = new Float32Array(n * n).fill(Infinity), open = [R * n + R], out: string[] = []
    if (this.ground(x, z) < 0.1) return ['dry ground']
    way[open[0]!] = 0
    let water = Infinity
    for (let k = 0; k < open.length; k++) {
      const c = open[k]!, a = c % n, b = (c - a) / n
      for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const u = a + p, v = b + q, d = v * n + u
        if (u < 0 || v < 0 || u >= n || v >= n || way[d] !== Infinity) continue
        const h = this.ground(x + u - R, z + v - R)
        if (h < WADE) { water = Math.min(water, way[c]! + 1); continue } // deep water: the bank of a lake or a river, and not only a ford
        way[d] = way[c]! + 1; open.push(d)
      }
    }
    const near = this.sourcesNear(x, z, R - 2).map(s => ({ s, d: way[Math.round(s.at[1] - z + R) * n + Math.round(s.at[0] - x + R)]! }))
    const many = (d: number, ...what: Material[]) => near.filter(o => o.d <= d && what.includes(o.s.what)).length
    if (water > 30) out.push('water')
    const food = near.filter(o => o.d <= 70 && FOOD.has(o.s.what))
    if (food.length < 14 || new Set(food.map(o => o.s.what)).size < 5) out.push('food')
    if (many(25, 'berries', 'fruit', 'nuts', 'roots', 'mushrooms') < 2) out.push('food at once')
    if (many(110, 'nuts', 'fish', 'roots') < 6) out.push('food for the winter')
    if (many(60, 'stick') < 4 || many(110, 'log') < 2 || many(110, 'pole') < 3) out.push('wood')
    if (many(110, 'stone', 'flat stone') < 5 || many(110, 'flint') < 1) out.push('stone')
    if (many(80, 'grass', 'leaves', 'fern') < 5 || many(110, 'vine', 'reed') < 3 || many(110, 'clay') < 1) out.push('things for a shelter')
    return out
  }
  /** Even, dry ground with room round it: he does not wake up on a slope, at the edge of the water, in a rock or at a trunk. */
  even(x: number, z: number): boolean {
    let low = Infinity, high = -Infinity
    for (let b = -5; b <= 5; b++) for (let a = -5; a <= 5; a++) if (a * a + b * b <= 25) {
      const h = this.ground(x + a, z + b)
      low = Math.min(low, h); high = Math.max(high, h)
      if (low < 0.1 || high - low > 1) return false
      if (a * a + b * b <= 9 && far(this.ground(x + a + 0.3, z + b) - this.ground(x + a - 0.3, z + b), this.ground(x + a, z + b + 0.3) - this.ground(x + a, z + b - 0.3)) > 0.35 * 0.6) return false
    }
    return !this.cavesNear(x, z, 7).length && !this.treesNear(x, z, 4).some(o => far(o.x - x, o.z - z) < o.trunk + 1) && !this.rocksNear(x, z, 4).some(o => far(o.x - x, o.z - z) < o.r + 0.6)
  }
  /** The nearest even spot to a fair one, that is fair too. null: there is none near it. */
  #beside(x: number, z: number): [number, number] | null {
    if (this.even(x, z)) return [x, z]
    const round: [number, number][] = []
    for (let b = -12; b <= 12; b++) for (let a = -12; a <= 12; a++) if (a * a + b * b <= 144) round.push([a, b])
    for (const [a, b] of round.sort((p, q) => p[0] * p[0] + p[1] * p[1] - q[0] * q[0] - q[1] * q[1])) if (this.even(x + 2 * a, z + 2 * b) && !this.missing(x + 2 * a, z + 2 * b).length) return [x + 2 * a, z + 2 * b]
    return null
  }
  /** The nearest fair spot to the middle of the number: where his world begins. null: this number has none. */
  static begin(seed: number, tries = 60): { from: [number, number]; at: [number, number] } | null {
    const t = new Terrain(seed)
    for (let n = 0, i = 0, j = 0, di = 1, dj = 0, leg = 1, left = 1; n < tries; n++) { // squares in a spiral
      for (let k = 0; k < 2; k++) { const x = (i + 0.2 + 0.6 * t.chance(i, j, 200 + k)) * 240, z = (j + 0.2 + 0.6 * t.chance(i, j, 210 + k)) * 240
        const at = t.missing(x, z).length || t.piece(Math.floor(x / PIECE), Math.floor(z / PIECE)).trees.some(o => far(o.x - x, o.z - z) < o.trunk + 1) ? null : t.#beside(x, z)
        if (at) {
          const from: [number, number] = [Math.round(at[0] / 240) * 240, Math.round(at[1] / 240) * 240]
          return { from, at: [at[0] - from[0], at[1] - from[1]] }
        } }
      i += di; j += dj
      if (--left === 0) { [di, dj] = [-dj, di]; if (dj === 0) leg++; left = leg }
    }
    return null
  }
  /** One spot in each square of the land. Squares are counted from the number's own middle, so each piece can be made alone. */
  #each(size: number, x0: number, z0: number, k: number, f: (x: number, z: number, r: (n: number) => number) => void): void {
    const a = (x0 + this.from[0]) / size, b = (z0 + this.from[1]) / size, n = PIECE / size
    for (let j = b; j < b + n; j++) for (let i = a; i < a + n; i++) { const r = (m: number) => this.chance(i, j, k + m); f((i + 0.15 + 0.7 * r(0)) * size - this.from[0], (j + 0.15 + 0.7 * r(1)) * size - this.from[1], r) }
  }
  /** Not in water, not on a steep bank, not before a cave. */
  #stands(x: number, z: number, d: number): boolean {
    const g = this.shape(x, z), e = 0.6 + d
    if (g < 0.1) return false
    for (const [a, b] of [[e, 0], [-e, 0], [0, e], [0, -e]] as const) { const h = this.shape(x + a, z + b); if (h < -0.15 || Math.abs(h - g) > 0.8 * e) return false }
    for (const c of this.cavesNear(x, z, 12)) { const u = x - c.x, v = z - c.z, front = u * c.out[0] + v * c.out[1], side = Math.abs(u * c.out[1] - v * c.out[0]); if (far(u, v) < 4.6 + d || (front > 0 && front < 9 && side < 2 + d)) return false }
    return true
  }
  #tree(x: number, z: number, r: (n: number) => number): Tree | null {
    const w = this.kinds(x, z), turn = r(5) * 6.283
    const much = 0.92 * w['old forest'] + 0.3 * w.garden + 0.2 * w['berry slope'] + 0.12 * w['clay bank'] + 0.05 * w['wild meadow']
    if (r(2) > much) return null
    const old = r(3) < 0.035 * (w['old forest'] + w.garden), wood = w['old forest'] > 0.5, wide = w['clay bank'] < 0.5 && r(3) < (wood ? 0.5 : 0.45)
    const t: Tree = old ? { model: 'great', x, z, turn, size: 2.6 + 0.6 * r(4), trunk: 2.3 } : wide ? { model: 'olive', x, z, turn, size: 1 + 0.9 * r(4), trunk: 0.6 } : { model: 'far', x, z, turn, size: 0.5 + 0.5 * r(4), trunk: 0.75 }
    return this.#stands(x, z, t.trunk) ? t : null
  }
  #pine(x: number, z: number, r: (n: number) => number): Tree | null {
    const w = this.kinds(x, z), much = 0.8 * w['pine slope'] * (w['pine slope'] > 0.6 ? 1 : 0) + 0.06 * w['stone hill']
    return r(2) < much && this.#stands(x, z, 0.45) ? { model: 'pine', x, z, turn: r(5) * 6.283, size: (w['stone hill'] > 0.5 ? 4 : 6) + (w['stone hill'] > 0.5 ? 3.5 : 6) * r(4), trunk: 0.45 } : null
  }
}

// ---- the land of this world. The server opens it from the saved life, and a window from the news, before anything else asks for it.

/** What a saved world keeps about its land. at: where his life begins. */
/** clear: where his life already was when the places with a story came. None of them stands there. It is set once and stays. See stories.ts. */
export type Homeland = { version: number; seed: number; from: [number, number]; at: [number, number]; clear?: { x: number; z: number; r: number }[] }
let now: Terrain | null = null, home: Homeland | null = null
/** Can this program make that land? The same land, to the last tree. */
export const knowsLand = (h: Pick<Homeland, 'version'>) => h.version === VERSION
export function openLand(h: Homeland): Terrain {
  if (!knowsLand(h)) throw new Error(`the land has version ${h.version}, and this program makes version ${VERSION}`)
  const same = JSON.stringify(home?.clear ?? []) === JSON.stringify(h.clear ?? []), at = home?.at.join() === h.at.join()
  home = h
  if (same && at && now && now.seed === (h.seed | 0) && now.from[0] === h.from[0] && now.from[1] === h.from[1]) return now // it is open already, with all pieces that were made
  return now = new Terrain(h.seed, h.from)
}
export function terrain(): Terrain { if (!now) throw new Error('no land is open yet'); return now }
/** A new homeland from a number, with a fair start. */
export function homeland(seed: number): Homeland { const b = Terrain.begin(seed); if (!b) throw new Error(`the number ${seed} has no fair start`); return { version: VERSION, seed, ...b } }
/** The homeland that is open now. */
export function openedLand(): Homeland { if (!home) throw new Error('no land is open yet'); return home }
