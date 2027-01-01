/**
 * How the ground looks where he changed it: the land of the seed with his changes on top, in squares of 4 m. Pure: no three.js and no page, so a test can read all of it.
 * Every number here comes from a point of the whole land and never from a square, so two squares, or two areas, always agree at their edge.
 */
import { CANON_KINDS } from '../shared/canon.ts'
import { HOUR } from '../shared/clock.ts'
import { STUFF } from '../shared/craft.ts'
import { highAt, N, type AreaFile, openStill } from '../shared/ground.ts'
import type { Hue, More } from '../shared/matter.ts'
import { pondOf, type Pond } from '../shared/pond.ts'
import { wetness } from '../shared/seasons.ts'
import { shapeOf } from '../shared/shape.ts'
import { PIECE, STEP, terrain, WATER } from '../shared/terrain.ts'
import { CELLS, COARSE, MIX, ROW, type Made } from './worker.ts'

/** Metres and points along one side of a square, and how many finer ones there are between two points of the land. */
export const TILE = 4, SIDE = TILE / STEP, FINER = 4, FINE = SIDE * FINER
/** How many points round a square can have a part in it. */
const M = 10, W = SIDE + 2 * M + 1
/** Squares along one side of a piece of the land. */
export const PER = PIECE / TILE
/** The land of the seed: metres at a point of the grid. */
export type Seed = (gx: number, gz: number) => number
export type Pt = [x: number, z: number]
export type { Pond }

// ---- numbers that look like chance, the same in each window

export function chance(i: number, j: number, k: number): number {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k + 1, 1274126177)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}
const soft = (t: number) => t * t * (3 - 2 * t), clamp = (v: number) => Math.min(1, Math.max(0, v)), ease = (a: number, b: number, v: number) => soft(clamp((v - a) / (b - a)))
function noise(x: number, z: number, k: number): number {
  const i = Math.floor(x), j = Math.floor(z), u = soft(x - i), v = soft(z - j)
  return (chance(i, j, k) * (1 - u) + chance(i + 1, j, k) * u) * (1 - v) + (chance(i, j + 1, k) * (1 - u) + chance(i + 1, j + 1, k) * u) * v
}
/** Where his paws took earth: round dents beside each other, with a small ridge between two. 0 to 1. */
function scoops(x: number, z: number): number {
  const s = 0.2, i = Math.floor(x / s), j = Math.floor(z / s)
  let best = 0
  for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
    const dx = x - (a + 0.15 + 0.7 * chance(a, b, 1)) * s, dz = z - (b + 0.15 + 0.7 * chance(a, b, 2)) * s, r = s * (0.62 + 0.3 * chance(a, b, 3)), k = 1 - (dx * dx + dz * dz) / (r * r)
    if (k > best) best = k
  }
  return best
}

// ---- what lies on the ground

/** What a kind becomes on the ground. flat: stones with a level top. round: small ones, close together. wood: pieces across the way. grit: bits that he can count, and fine: no bits at all; these two are the ground itself. */
export type Bed = { how: 'flat' | 'round' | 'wood' | 'grit' | 'fine'; colour: [number, number, number]; board?: true }
const light = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const rgb = (c: number): [number, number, number] => [light((c >> 16) / 255), light(((c >> 8) & 255) / 255), light((c & 255) / 255)]
const beds = new Map<string, Bed>()
export function bedOf(kind: string): Bed {
  const had = beds.get(kind)
  if (had) return had
  const k = STUFF[kind] ?? CANON_KINDS.find(c => c.is === kind) ?? { one: kind, many: kind, kg: 1, hard: 0.7 }, s = shapeOf(k), colour = rgb(s.colour)
  const how = s.base === 'grain' ? ((k as More).grain! > 0.75 ? 'fine' : 'grit') : s.base === 'sheet' || s.base === 'thread' || s.base === 'drop' ? 'fine' : s.base === 'rod' || s.streak > 0.4 ? 'wood' : s.base === 'plate' || s.base === 'block' ? 'flat' : 'round'
  const bed: Bed = { how, colour, ...(how === 'wood' && s.base !== 'rod' && { board: true as const }) }
  if (STUFF[kind] === k) beds.set(kind, bed) // a kind that comes later may still get its place in the table
  return bed
}
const MOSS = [0.075, 0.105, 0.028].map(c => Math.round(255 * Math.sqrt(c)))
const solid = (kind: string | undefined) => { if (!kind) return false; const h = bedOf(kind).how; return h === 'flat' || h === 'round' }
const hues = new Map<Hue, [number, number, number]>()
const hueOf = (h: Hue) => { let c = hues.get(h); if (!c) hues.set(h, c = rgb(shapeOf({ one: '', many: '', kg: 1, hue: h }).colour)); return c }

/** One thing that lies in the ground. line: its outline from above, to the left all the way round. rim and foot: the height of its upper and lower edge at each point of the line. */
export type Laid = { x: number; z: number; how: 'flat' | 'round' | 'wood'; line: Pt[]; rim: number[]; foot: number[]; top: number; base: number; tilt: Pt; colour: [number, number, number]; seed: number; along?: Pt }
type Outline = { gx: number; gz: number; how: 'flat' | 'round' | 'wood'; x: number; z: number; r: number; line: Pt[]; kind: string; seed: number; along?: Pt; little?: boolean }

/** What is left of a form on this side of a line. */
function cut(line: Pt[], nx: number, nz: number, d: number): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i < line.length; i++) {
    const a = line[i]!, b = line[(i + 1) % line.length]!, p = a[0] * nx + a[1] * nz - d, q = b[0] * nx + b[1] * nz - d
    if (p <= 0) out.push(a)
    if (p < 0 !== q < 0 && p !== q) { const t = p / (p - q); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]) }
  }
  return out
}
/** No stone has a corner like a knife. */
const rounded = (line: Pt[], k: number) => line.flatMap((b, i): Pt[] => { const a = line[(i + line.length - 1) % line.length]!, c = line[(i + 1) % line.length]!; return [[b[0] + (a[0] - b[0]) * k, b[1] + (a[1] - b[1]) * k], [b[0] + (c[0] - b[0]) * k, b[1] + (c[1] - b[1]) * k]] })
/** Metres to the edge of a form: below 0 inside it. */
export function outside(line: Pt[], x: number, z: number): number {
  let far = -Infinity
  for (let i = 0; i < line.length; i++) { const a = line[i]!, b = line[(i + 1) % line.length]!, dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l > 1e-6) far = Math.max(far, ((x - a[0]) * dz - (z - a[1]) * dx) / l) } // the outlines go from +x to +z
  return far
}

// ---- one square

/** All that one square needs to know: the points of the land in it and round it. */
type Window = { S: Float64Array; H: Float64Array; T: Float64Array; b: Float64Array; laid: (string | undefined)[]; hue: (Hue | undefined)[]; any: boolean; sign: string }
/** The ground of one square, FINE + 1 points to each side. wild: 0 as it was, 1 all bare. shut: how dark it is in a gap. grit and fine: what lies there. deep: -1 to 1, how far under or over the old ground. tint: a colour, and how much of it. */
export type Tile = { i: number; j: number; high: Float32Array; normal: Int8Array; wild: Uint8Array; shut: Uint8Array; grit: Uint8Array; fine: Uint8Array; deep: Uint8Array; tint: Uint8Array; laid: Laid[]; bits: Bit[]; sign: string }
/** A clod or a pebble that lies loose. */
export type Bit = { x: number; y: number; z: number; size: number; colour: [number, number, number]; seed: number }

const FOOT: readonly Pt[] = [[0, 0], [0.05, 0], [-0.05, 0], [0, 0.05], [0, -0.05]]
const at = (a: number, b: number) => (b + M) * W + a + M
const mod = (v: number, n: number) => ((v % n) + n) % n
export const tileKey = (i: number, j: number) => `${i},${j}`

/** The land of the seed and his changes, together. */
export class Changes {
  /** The changed areas that are there now. */
  #areas = new Map<string, AreaFile>()
  #seed: Seed
  #windows = new Map<string, Window>()
  #tiles = new Map<string, Tile>()
  /** How many changed points are near a square. Most of the land has none, and then nothing has to be looked up. */
  #marks = new Map<string, number>()
  #holes = new Map<string, Uint8Array | null>()
  /** The day now: the grass comes back where nobody worked or went for long. */
  today = 0
  constructor(seed: Seed) { this.#seed = seed }
  #area = (i: number, j: number) => this.#areas.get(`${i},${j}`)
  /** Is nothing changed here at all? Then all questions about the ground are answered at once. */
  get empty() { return this.#areas.size === 0 }

  /** It counts up with each change. */
  version = 0
  /** All points that are open, laid or higher and lower than before, for the map. */
  each(f: (x: number, z: number, laid: boolean) => void): void {
    for (const a of this.#areas.values()) for (const [r, laid] of [[a.high, false], [a.laid, true]] as const) for (const k in r) if (laid || Math.abs(a.high[k]!) > 0.03) { const c = k.indexOf(','); f((a.i * N + Number(k.slice(0, c))) * STEP, (a.j * N + Number(k.slice(c + 1))) * STEP, laid) }
    for (const a of this.#areas.values()) for (const k in a.day) if (!a.high[k] && !a.laid[k]) { const c = k.indexOf(','), x = a.i * N + Number(k.slice(0, c)), z = a.j * N + Number(k.slice(c + 1)); if (this.#open(x, z) > 0.5) f(x * STEP, z * STEP, false) }
  }

  /** Another state of one area. It gives the squares that look different now, and only those. gone: the area is not needed any more. */
  set(a: AreaFile, gone = false): [i: number, j: number][] {
    const key = `${a.i},${a.j}`, old = this.#areas.get(key), near = new Set<string>()
    // A point has a part in the squares up to M points away.
    for (const [r, was] of [[a.high, old?.high], [a.laid, old?.laid], [a.hue, old?.hue], [a.day, old?.day]] as const) for (const [p, q] of [[gone ? {} : r, was ?? {}], [was ?? {}, gone ? {} : r]] as [Record<string, unknown>, Record<string, unknown>][]) for (const k in p) if (p[k] !== q[k]) {
      const c = k.indexOf(','), gx = a.i * N + Number(k.slice(0, c)), gz = a.j * N + Number(k.slice(c + 1))
      for (let j = Math.floor((gz - M) / SIDE); j <= Math.floor((gz + M) / SIDE); j++) for (let i = Math.floor((gx - M) / SIDE); i <= Math.floor((gx + M) / SIDE); i++) near.add(tileKey(i, j))
    }
    const before = new Map([...near].map(k => [k, this.#window(...(k.split(',').map(Number) as [number, number]))]))
    if (gone) this.#areas.delete(key); else this.#areas.set(key, a)
    this.version++
    for (const [r, was] of [[a.high, old?.high], [a.laid, old?.laid], [a.hue, old?.hue], [a.day, old?.day]] as [Record<string, unknown> | undefined, Record<string, unknown> | undefined][]) { // one more or one less for all squares round a point
      const to = gone ? {} : r ?? {}, from = was ?? {}
      for (const [p, q, by] of [[to, from, 1], [from, to, -1]] as const) for (const k in p) if (!(k in q)) this.#mark(a.i * N + Number(k.slice(0, k.indexOf(','))), a.j * N + Number(k.slice(k.indexOf(',') + 1)), by)
    }
    const out: [number, number][] = []
    for (const [k, w] of before) {
      const [i, j] = k.split(',').map(Number) as [number, number]
      this.#windows.delete(k); this.#holes.delete(tileKey(Math.floor(i / PER), Math.floor(j / PER)))
      const now = this.#window(i, j)
      if (now.sign === w.sign) this.#windows.set(k, w); else { this.#tiles.delete(k); if (now.any || w.any) out.push([i, j]) }
    }
    return out
  }

  #high(gx: number, gz: number): number { const a = this.#area(Math.floor(gx / N), Math.floor(gz / N)); return a ? highAt(a, gx * STEP, gz * STEP) : 0 }
  #laid(gx: number, gz: number): string | undefined { return this.#area(Math.floor(gx / N), Math.floor(gz / N))?.laid[`${mod(gx, N)},${mod(gz, N)}`] }
  /** What he laid at the point that is nearest to this one. */
  laid(x: number, z: number): string | undefined { return this.#laid(Math.round(x / STEP), Math.round(z / STEP)) }
  #worked(gx: number, gz: number): boolean { return this.#area(Math.floor(gx / N), Math.floor(gz / N))?.day?.[`${mod(gx, N)},${mod(gz, N)}`] !== undefined }
  /** How open the earth still is, 0 to 1. */
  #open(gx: number, gz: number): number { const d = this.#area(Math.floor(gx / N), Math.floor(gz / N))?.day?.[`${mod(gx, N)},${mod(gz, N)}`]; return d === undefined || !this.today ? 1 : Math.round(openStill(this.today - d) * 20) / 20 }
  #hue(gx: number, gz: number): Hue | undefined { return this.#area(Math.floor(gx / N), Math.floor(gz / N))?.hue[`${mod(gx, N)},${mod(gz, N)}`] }
  /** Metres at a point of the grid, with his changes. */
  point(gx: number, gz: number): number { return this.#seed(gx, gz) + this.#high(gx, gz) }
  /** Metres to add to the land of the seed, for ground() in land.ts. */
  high(x: number, z: number): number {
    if (this.empty) return 0
    const u = x / STEP, v = z / STEP, a = Math.floor(u), b = Math.floor(v), p = u - a, q = v - b
    return (this.#high(a, b) * (1 - p) + this.#high(a + 1, b) * p) * (1 - q) + (this.#high(a, b + 1) * (1 - p) + this.#high(a + 1, b + 1) * p) * q
  }

  #mark(gx: number, gz: number, by: number) {
    for (let j = Math.floor((gz - M) / SIDE); j <= Math.floor((gz + M) / SIDE); j++) for (let i = Math.floor((gx - M) / SIDE); i <= Math.floor((gx + M) / SIDE); i++) {
      const k = tileKey(i, j), n = (this.#marks.get(k) ?? 0) + by
      if (n > 0) this.#marks.set(k, n); else this.#marks.delete(k)
    }
  }
  #window(i: number, j: number): Window {
    const key = tileKey(i, j), had = this.#windows.get(key)
    if (had) return had
    if (!this.#marks.has(key)) return PLAIN
    const w: Window = { ...PLAIN }
    {
      const x = i * SIDE, z = j * SIDE, raw = new Float64Array(W * W), H = new Float64Array(W * W), laid: Window['laid'] = [], hue: Window['hue'] = [], sign: string[] = []
      let some = false
      for (let b = -M, k = 0; b <= SIDE + M; b++) for (let a = -M; a <= SIDE + M; a++, k++) {
        H[k] = this.#high(x + a, z + b); laid[k] = this.#laid(x + a, z + b); hue[k] = this.#hue(x + a, z + b)
        const was = !H[k] && !laid[k] && this.#worked(x + a, z + b), open = (H[k] || was) && !laid[k] ? this.#open(x + a, z + b) : 1 // was: it is as high as before, but the grass is gone: he took up what lay there, or closed a hole
        raw[k] = laid[k] ? 1 : open * (was ? 1 : ease(0.012, 0.075, Math.abs(H[k]!)))
        if (H[k] || laid[k] || hue[k] || (was && open > 0)) { some = true; sign.push(`${k}:${H[k]},${laid[k] ?? ''},${hue[k] ?? ''}${was || open < 1 ? `,${open}` : ''}`) }
      }
      if (some) {
        // A gap of one point between two changes is trodden down too. Then the edge gets soft.
        const step = (from: Float64Array, f: (k: number) => number) => { const out = new Float64Array(W * W); for (let b = 1; b < W - 1; b++) for (let a = 1; a < W - 1; a++) out[b * W + a] = f(b * W + a); return out }, round = (o: Float64Array, k: number, f: (...v: number[]) => number) => f(o[k - W - 1]!, o[k - W]!, o[k - W + 1]!, o[k - 1]!, o[k]!, o[k + 1]!, o[k + W - 1]!, o[k + W]!, o[k + W + 1]!)
        const wide = step(raw, k => round(raw, k, Math.max)), closed = step(wide, k => round(wide, k, Math.min)), b = step(closed, k => Math.max(closed[k]! * 0.75, (4 * closed[k]! + 2 * (closed[k - 1]! + closed[k + 1]! + closed[k - W]! + closed[k + W]!) + closed[k - W - 1]! + closed[k - W + 1]! + closed[k + W - 1]! + closed[k + W + 1]!) / 16))
        let any = false
        for (let q = 0; q <= SIDE; q++) for (let p = 0; p <= SIDE; p++) if (b[at(p, q)]! > 0 || hue[at(p, q)]) any = true
        w.sign = sign.join(';')
        const S = new Float64Array(W * W), T = new Float64Array(W * W)
        for (let q = -M, k = 0; q <= SIDE + M; q++) for (let p = -M; p <= SIDE + M; p++, k++) { S[k] = this.#seed(x + p, z + q); T[k] = S[k]! + H[k]! }
        Object.assign(w, { S, H, T, b, laid, hue, any })
      }
    }
    if (this.#windows.size > 1500) this.#windows.clear()
    this.#windows.set(key, w)
    return w
  }
  /** Is this square drawn by us, and not by the usual ground? */
  covers(i: number, j: number): boolean { return this.#window(i, j).any }
  /** The covered squares of a piece of the land, one after the other from its corner, or null when there are none. */
  hole(pi: number, pj: number): Uint8Array | null {
    if (this.empty) return null
    const key = tileKey(pi, pj), had = this.#holes.get(key)
    if (had !== undefined) return had
    let any = false
    const out = new Uint8Array(PER * PER)
    for (let b = 0; b < PER; b++) for (let a = 0; a < PER; a++) if (this.covers(pi * PER + a, pj * PER + b)) { out[b * PER + a] = 1; any = true }
    const hole = any ? out : null
    if (this.#holes.size > 4000) this.#holes.clear()
    this.#holes.set(key, hole)
    return hole
  }

  // ---- the surface

  /** Between the points: how bare it is, and the height. u and v count points from the corner of the square. */
  #bare(w: Window, u: number, v: number): number { const a = Math.floor(u), b = Math.floor(v); return mixed(w.b, at(a, b), u - a, v - b) }
  #surface(w: Window, x: number, z: number, i: number, j: number): number {
    const u = x / STEP - i * SIDE, v = z / STEP - j * SIDE, a = Math.floor(u), b = Math.floor(v), k = at(a, b), p = u - a, q = v - b, plain = mixed(w.T, k, p, q), bare = mixed(w.b, k, p, q)
    if (bare <= 0) return plain
    // The points are half a metre from each other: a smooth line goes through them, and not one that is quite straight. On top are the marks of his paws.
    const wx = (noise(x * 2.3, z * 2.3, 11) - 0.5) * 0.24 * bare, wz = (noise(x * 2.3, z * 2.3, 12) - 0.5) * 0.24 * bare, c = u + wx, d = v + wz, m = Math.floor(c), n = Math.floor(d)
    const smooth = cubic(w.T, at(m, n), c - m, d - n), h = mixed(w.H, k, p, q), laid = (w.laid[k] ? (1 - p) * (1 - q) : 0) + (w.laid[k + 1] ? p * (1 - q) : 0) + (w.laid[k + W] ? (1 - p) * q : 0) + (w.laid[k + W + 1] ? p * q : 0), rough = 1 - 0.75 * laid
    const dug = ease(0, 0.12, -h), put = ease(0, 0.12, h), clods = noise(x * 5.1, z * 5.1, 13) * 0.6 + noise(x * 11, z * 11, 14) * 0.4 - 0.5
    return plain + bare * (smooth - plain + rough * (dug * (0.038 - 0.095 * scoops(x, z)) + 0.016 * clods + put * (0.1 * clods + 0.07 * (noise(x * 2.7, z * 2.7, 16) - 0.5) + 0.02 - 0.04 * scoops(x + 31, z))))
  }
  /** The height that is drawn. Outside of his changes it is the same as the ground that he walks on. */
  drawn(x: number, z: number): number {
    const i = Math.floor(x / TILE), j = Math.floor(z / TILE), w = this.#window(i, j)
    if (w.any) return this.#surface(w, x, z, i, j)
    const u = x / STEP, v = z / STEP, a = Math.floor(u), b = Math.floor(v), p = u - a, q = v - b
    return (this.point(a, b) * (1 - p) + this.point(a + 1, b) * p) * (1 - q) + (this.point(a, b + 1) * (1 - p) + this.point(a + 1, b + 1) * p) * q
  }

  /** Where feet stand in the picture: on the stones, the boards and the clods. In metres over the ground that all calculate with, which knows only the points half a metre apart. A foot is wider than a point, so an edge is no sharp step. */
  feet(x: number, z: number): number {
    if (this.empty || !this.#window(Math.floor(x / TILE), Math.floor(z / TILE)).any) return 0
    let sum = 0
    for (const [a, b] of FOOT) sum += this.#top(x + a, z + b)
    const u = x / STEP, v = z / STEP, a = Math.floor(u), b = Math.floor(v), p = u - a, q = v - b
    return sum / FOOT.length - ((this.point(a, b) * (1 - p) + this.point(a + 1, b) * p) * (1 - q) + (this.point(a, b + 1) * (1 - p) + this.point(a + 1, b + 1) * p) * q)
  }
  #top(x: number, z: number): number {
    const i = Math.floor(x / TILE), j = Math.floor(z / TILE)
    let y = this.drawn(x, z)
    for (let n = -1; n <= 1; n++) for (let m = -1; m <= 1; m++) { // a stone can lie over the edge of its square
      if ((m && Math.floor((x + m) / TILE) !== i + m) || (n && Math.floor((z + n) / TILE) !== j + n) || !this.covers(i + m, j + n)) continue
      for (const o of this.tile(i + m, j + n).laid) {
        if (Math.abs(o.x - x) > 1 || Math.abs(o.z - z) > 1) continue
        const r = -outside(o.line, x, z)
        if (r > 0) y = Math.max(y, o.base + (x - o.x) * o.tilt[0] + (z - o.z) * o.tilt[1] + (o.top - o.base) * (1 - (1 - Math.min(1, r / 0.09)) ** 2))
      }
    }
    return y
  }

  /**
   * What happens to a blade of grass or a flower here. null: it does not grow. small: how much of its size is left, and it leans this far to x and z: over the edge, to where the ground is open.
   * luck: a number of its own from 0 to 1. undefined: he changed nothing here.
   */
  growth(x: number, z: number, luck: number): { small: number; lean: Pt; y: number } | null | undefined {
    if (this.empty) return undefined
    const i = Math.floor(x / TILE), j = Math.floor(z / TILE), w = this.#window(i, j)
    if (!w.any) return undefined
    const u = x / STEP - i * SIDE, v = z / STEP - j * SIDE, bare = this.#bare(w, u, v)
    if (bare <= 0) return undefined
    const k = at(Math.round(u), Math.round(v)), y = this.#surface(w, x, z, i, j), e = bare + 0.5 * (noise(x * 3.1, z * 3.1, 15) - 0.5) + 0.22 * (luck - 0.5)
    if (e > 0.25 && this.#outlines(w, i, j).some(o => outside(o.line, x, z) < 0.015)) return null
    if (e > 0.64) { // a few come up again between his stones
      if (luck > 0.22 || !solid(w.laid[k])) return null
      return { small: 0.3 + 1.4 * luck, lean: [0, 0], y }
    }
    const d = 0.4, gx = this.#bare(w, u + d, v) - this.#bare(w, u - d, v), gz = this.#bare(w, u, v + d) - this.#bare(w, u, v - d), l = Math.hypot(gx, gz) || 1, t = 0.75 * ease(0.2, 0.6, e)
    return { small: 1 - 0.25 * ease(0.2, 0.6, e), lean: [(gx / l) * t, (gz / l) * t], y }
  }

  // ---- stones and wood

  #lines = new WeakMap<Window, Outline[]>()
  /** The outlines of all that lies in this square, and of what lies so near that it reaches into it. */
  #outlines(w: Window, i: number, j: number): Outline[] {
    let out = this.#lines.get(w)
    if (out) return out
    this.#lines.set(w, out = [])
    if (!w.any) return out
    const kind = (a: number, b: number) => (Math.min(a, b) < -M || Math.max(a, b) > SIDE + M ? undefined : w.laid[at(a, b)]), x = i * SIDE, z = j * SIDE
    /** Where a stone lies, a good way off its point, and how large it is. small: one that he put into the hole between four others. */
    const spot = (a: number, b: number) => { const gx = x + a, gz = z + b, flat = bedOf(kind(a, b)!).how === 'flat', off = flat ? 0.5 : 0.34, big = chance(gx, gz, 23); return { x: (gx + (chance(gx, gz, 21) - 0.5) * off) * STEP, z: (gz + (chance(gx, gz, 22) - 0.5) * off) * STEP, r: flat ? 0.17 + 0.26 * big : 0.16 + 0.14 * big } }
    const small = (a: number, b: number) => {
      const gx = x + a, gz = z + b, all = [kind(a, b), kind(a + 1, b), kind(a, b + 1), kind(a + 1, b + 1)].filter(solid)
      return all.length > 2 && chance(gx, gz, 33) < 0.72 ? { x: (gx + 0.5 + 0.36 * (chance(gx, gz, 34) - 0.5)) * STEP, z: (gz + 0.5 + 0.36 * (chance(gx, gz, 35) - 0.5)) * STEP, r: 0.06 + 0.075 * chance(gx, gz, 36), kind: all[Math.floor(chance(gx, gz, 37) * all.length)]! } : null
    }
    const stone = (o: { x: number; z: number; r: number }, a: number, b: number, what: string, little: boolean) => {
      const gx = x + a, gz = z + b, f = little ? 60 : 0, r = (k: number) => chance(gx, gz, k + f), flat = bedOf(what).how === 'flat', n = little ? 6 : flat ? 7 : 8, from = r(24) * 6.283, long = 1 + 0.45 * r(25), way = r(26) * 3.1416
      let line: Pt[] = Array.from({ length: n }, (_, q) => {
        const t = from + ((q + 0.6 * (chance(gx * 8 + q, gz, 27 + f) - 0.5)) / n) * 6.283, s = o.r * (0.82 + 0.34 * chance(gx * 8 + q, gz, 28 + f)), c = Math.cos(t - way) * s * long, d = Math.sin(t - way) * s
        return [o.x + c * Math.cos(way) - d * Math.sin(way), o.z + c * Math.sin(way) + d * Math.cos(way)]
      })
      // He turned it until it lay well beside its neighbours. The larger one of two takes more room, and the gaps are not the same.
      const beside = (s: { x: number; z: number; r: number } | null) => {
        if (!s) return
        const dx = s.x - o.x, dz = s.z - o.z, l = Math.hypot(dx, dz)
        if (l > 1.2 || l < 0.01) return
        const nx = dx / l, nz = dz / l, gap = 0.008 + 0.03 * chance(Math.round((o.x + s.x) * 100), Math.round((o.z + s.z) * 100), 29), share = Math.max(0.22, Math.min(0.78, 0.5 + (0.3 * (o.r * o.r - s.r * s.r)) / (l * l)))
        line = cut(line, nx, nz, o.x * nx + o.z * nz + l * share - gap)
      }
      for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) { if ((p || q || little) && solid(kind(a + p, b + q))) beside(spot(a + p, b + q)); if (p || q || !little) beside(small(a + p, b + q)) }
      const size = line.reduce((n, p, i) => { const q = line[(i + 1) % line.length]!; return n + p[0] * q[1] - p[1] * q[0] }, 0) / 2
      if (line.length < 3 || size < 0.004) return // no room was left for it
      const m = line.reduce((s, p) => [s[0] + p[0] / line.length, s[1] + p[1] / line.length], [0, 0]); o = { x: m[0]!, z: m[1]!, r: Math.min(o.r, Math.sqrt(size / 3)) } // its middle is where it lies now
      // On a steep side it lies along the slope, so from above it looks short.
      const p = Math.round(o.x / STEP - x), q = Math.round(o.z / STEP - z), sx = w.T[at(p + 1, q)]! - w.T[at(p - 1, q)]!, sz = w.T[at(p, q + 1)]! - w.T[at(p, q - 1)]!, s = Math.hypot(sx, sz), less = 1 - 1 / Math.sqrt(1 + s * s * 1.3)
      if (s > 0.05) line = line.map(([a, b]): Pt => { const d = (((a - o.x) * sx + (b - o.z) * sz) / s) * less; return [a - (d * sx) / s, b - (d * sz) / s] })
      out.push({ gx, gz, how: flat ? 'flat' : 'round', x: o.x, z: o.z, r: o.r, line: rounded(line, flat ? 0.16 : 0.27), kind: what, seed: r(30), ...(little && { little }) })
    }
    for (let b = -3; b <= SIDE + 2; b++) for (let a = -3; a <= SIDE + 2; a++) {
      const what = kind(a, b), little = Math.min(a, b) > -3 ? small(a, b) : null
      if (what && bedOf(what).how === 'wood') out.push(...this.#wood(w, kind, a, b, x + a, z + b, what))
      else if (solid(what) && Math.min(a, b) > -3) stone(spot(a, b), a, b, what!, false)
      if (little) stone(little, a, b, little.kind, true)
    }
    return out
  }
  /**
   * Poles and boards lie across the way that he laid, two beside each other for each point, and one piece goes over up to four points. The joints of two rows are not in one line.
   * On a slope they turn until they lie level, as the steps of a stair, and none lies quite as its neighbour.
   */
  #wood(w: Window, kind: (a: number, b: number) => string | undefined, a: number, b: number, gx: number, gz: number, what: string): Outline[] {
    const run = (p: number, q: number, dx: number, dz: number) => { let n = 0; while (n < 3 && kind(p + dx * (n + 1), q + dz * (n + 1)) === what) n++; return n }, way = (p: number, q: number) => { const fx = Math.abs(w.T[at(p + 1, q)]! - w.T[at(p - 1, q)]!), fz = Math.abs(w.T[at(p, q + 1)]! - w.T[at(p, q - 1)]!); return Math.max(fx, fz) > 0.4 ? fx < fz : run(p, q, 1, 0) + run(p, q, -1, 0) <= run(p, q, 0, 1) + run(p, q, 0, -1) }, across = way(a, b), [dx, dz] = across ? [1, 0] : [0, 1], same = (n: number) => kind(a + dx * n, b + dz * n) === what && way(a + dx * n, b + dz * n) === across
    // A row that one piece can go over has no joint. In a longer one the joints of two rows are not in one line.
    let back = 0, on = 0; while (back < 4 && same(-back - 1)) back++; while (on < 4 && same(on + 1)) on++
    const row = across ? gz : gx, first = (n: number) => back + on > 3 && !mod((across ? gx : gz) + n + Math.floor(4 * chance(row, 7, 39)), 4)
    if (!first(0) && same(-1)) return [] // it is part of the piece that begins before it
    let more = 0; while (more < 3 && !first(more + 1) && same(more + 1)) more++
    const board = !!bedOf(what).board, T = (u: number, v: number) => { const p = Math.max(-M, Math.min(SIDE + M - 1, Math.floor(u))), q = Math.max(-M, Math.min(SIDE + M - 1, Math.floor(v))); return mixed(w.T, at(p, q), clamp(u - p), clamp(v - q)) }
    const ma = a + (dx * more) / 2, mb = b + (dz * more) / 2, along = (T(ma + dx, mb + dz) - T(ma - dx, mb - dz)) / 2, over = (T(ma - dz, mb + dx) - T(ma + dz, mb - dx)) / 2, steep = Math.hypot(along, over)
    // The turn that makes it level: it goes a little to the side where the land falls less.
    const turn = ease(0.08, 0.3, steep) * Math.max(-0.75, Math.min(0.75, Math.abs(over) < 1e-6 ? (along ? 0.75 : 0) : Math.atan(-along / over)))
    const c = Math.cos(turn), d = Math.sin(turn), ex = dx * c - dz * d, ez = dz * c + dx * d, h = (n: number) => T(ma + ex * n, mb + ez * n), bend = more > 1 && Math.abs(h(-more / 2) - 2 * h(0) + h(more / 2)) > 0.36 // over a sharp bend he took two short ones
    return [0, 1].flatMap(q => (bend ? [-1, 1] : [0]).map(part => {
      const r = (k: number) => chance(gx * 2 + q, gz, k + 40 + 20 * (part + 1)), full = (more + 1) * 0.25, half = (part ? full / 2 : full) + 0.02 + 0.11 * r(1), wide = board ? 0.094 + 0.018 * r(2) : 0.062 + 0.045 * r(2), mid = (part * full) / 2 + 0.12 * (r(3) - 0.5), side = ((q - 0.5) * 0.25 + 0.02 * (r(4) - 0.5)) * c, t = (r(5) > 0.8 ? 0.16 : 0.07) * (r(6) - 0.5) * Math.min(1, 1 / half)
      const l = Math.hypot(ex - ez * t, ez + ex * t), ux = (ex - ez * t) / l, uz = (ez + ex * t) / l, x = (gx + (dx * more) / 2) * STEP + ex * mid - ez * side, z = (gz + (dz * more) / 2) * STEP + ez * mid + ex * side, p = (u: number, v: number): Pt => [x + ux * u - uz * v, z + uz * u + ux * v]
      // Its ends are worn: no corner is left, and one side is shorter.
      const e = (k: number) => 0.012 + 0.05 * r(k), n = half - 0.05 * r(12), taper = 0.86 + 0.14 * r(7)
      const line = [p(-half + e(8), -wide), p(n - e(9), -wide * taper), p(n, -wide * 0.45), p(n - 0.01, wide * 0.4), p(n - e(10), wide * taper), p(-half + e(11), wide), p(-half, wide * 0.5), p(-half + 0.012, -wide * 0.4)]
      return { gx, gz, how: 'wood' as const, x, z, r: half, line, kind: what, seed: r(13), along: [ux, uz] as Pt }
    }))
  }
  /** Puts a form into the ground: it leans with the land, its foot is under the earth all round, and its top looks out. */
  #lie(o: Outline): Laid {
    const h = (x: number, z: number) => this.drawn(x, z), e = o.how === 'wood' ? Math.min(0.4, o.r * 0.7) : o.r * 0.6
    const most = o.how === 'wood' ? 1.8 : 0.9, tame = (up: number, l: number) => Math.max(-most, Math.min(most, up / l)) // no stone stands on its edge
    const [ax, az] = o.along ?? [1, 0], sa = tame(h(o.x + ax * e, o.z + az * e) - h(o.x - ax * e, o.z - az * e), 2 * e), f = o.how === 'wood' ? 0.09 : e, sb = tame(h(o.x - az * f, o.z + ax * f) - h(o.x + az * f, o.z - ax * f), 2 * f)
    // Some lie deep, and some have one edge up. A board is a step on a steep bank: level from its front to its back.
    const own = (k: number) => chance(o.gx, o.gz, k + (o.little ? 60 : 0)) - 0.5, lean = o.how === 'wood' ? 0.02 : own(38) > 0.22 ? (o.how === 'flat' ? 0.2 : 0.1) : 0.07, up = o.how === 'flat' ? 0.007 + 0.034 * o.seed ** 1.6 : o.how === 'round' ? 0.02 + 0.03 * o.seed : 0.022 + 0.02 * o.seed, flat = o.how === 'wood' ? 0.95 - 0.5 * ease(0.3, 0.75, Math.abs(sb)) : 0.95
    const ground = o.line.map(p => h(p[0], p[1])), plane = (x: number, z: number) => { const u = (x - o.x) * ax + (z - o.z) * az, v = -(x - o.x) * az + (z - o.z) * ax; return u * (sa * 0.95 + lean * own(31)) + v * (sb * flat + lean * own(32)) }
    // As high as the ground in the middle of its edge: not on the highest clod and not in the deepest dent.
    const over = ground.map((g, i) => g - plane(...o.line[i]!)).sort((p, q) => p - q), high = Math.max(over[over.length >> 1]!, h(o.x, o.z) - 0.004, over.at(-1)! - (o.how === 'flat' ? 0.012 : 0.035)) + up, base = o.how === 'flat' ? high : Math.max(Math.min(high, over[0]! + 0.3), h(o.x, o.z) + 0.01) // over a bend it goes into the earth at one end
    const rim = o.line.map(p => base + plane(...p)), tilt: Pt = [plane(o.x + 1, o.z), plane(o.x, o.z + 1)]
    return { x: o.x, z: o.z, how: o.how, line: o.line, rim, foot: rim.map((y, i) => Math.min(y - 0.05, ground[i]! - 0.05)), top: base + (o.how === 'round' ? 0.35 * o.r * (0.5 + 0.4 * o.seed) : 0), base, tilt, colour: bedOf(o.kind).colour, seed: o.seed, ...(o.along && { along: o.along }) }
  }

  /** The whole square, ready to draw. The same data always gives the same numbers. */
  tile(i: number, j: number): Tile {
    const key = tileKey(i, j), had = this.#tiles.get(key)
    if (had) return had
    const w = this.#window(i, j), n = FINE + 1, x0 = i * TILE, z0 = j * TILE, d = STEP / FINER, row = n + 2, wide = new Float64Array(row * row)
    if (!w.any) throw new Error(`nothing is changed in the square ${key}`)
    for (let b = -1, k = 0; b <= n; b++) for (let a = -1; a <= n; a++, k++) wide[k] = this.drawn(x0 + a * d, z0 + b * d)
    const t: Tile = { i, j, high: new Float32Array(n * n), normal: new Int8Array(n * n * 3), wild: new Uint8Array(n * n), shut: new Uint8Array(n * n), grit: new Uint8Array(n * n), fine: new Uint8Array(n * n), deep: new Uint8Array(n * n), tint: new Uint8Array(n * n * 4), laid: [], bits: [], sign: w.sign }
    // The light on the usual ground: the slope at each point, as makePiece() in worker.ts gives it.
    const slope = new Float64Array((SIDE + 1) ** 2 * 2)
    for (let b = 0, k = 0; b <= SIDE; b++) for (let a = 0; a <= SIDE; a++, k += 2) slope.set(slopeOf(w.T[at(a - 1, b)]! - w.T[at(a + 1, b)]!, w.T[at(a, b - 1)]! - w.T[at(a, b + 1)]!), k)
    const lines = this.#outlines(w, i, j), F = new Float64Array(W * W), G = new Float64Array(W * W), C = [0, 1, 2].map(() => new Float64Array(W * W)), D = new Float64Array(W * W)
    for (let k = 0; k < W * W; k++) {
      const bed = w.laid[k] ? bedOf(w.laid[k]!) : undefined, hue = w.hue[k]
      if (bed?.how === 'fine') F[k] = 1
      if (bed?.how === 'grit') G[k] = 1
      const c = hue ? hueOf(hue) : bed && (F[k] || G[k]) ? bed.colour : undefined
      if (c) { D[k] = 1; for (let q = 0; q < 3; q++) C[q]![k] = c[q]! }
    }
    for (let b = 0, o = 0; b < n; b++) for (let a = 0; a < n; a++, o++) {
      const x = x0 + a * d, z = z0 + b * d, p = Math.min(SIDE - 1, Math.floor(a / FINER)), q = Math.min(SIDE - 1, Math.floor(b / FINER)), u = a / FINER - p, v = b / FINER - q, k = at(p, q), m = (b + 1) * row + a + 1, bare = mixed(w.b, k, u, v), y = wide[m]!
      const s = 2 * (q * (SIDE + 1) + p), up = 2 * (SIDE + 1), plain = (e: number) => (slope[s + e]! * (1 - u) + slope[s + 2 + e]! * u) * (1 - v) + (slope[s + up + e]! * (1 - u) + slope[s + up + 2 + e]! * u) * v
      const dx = wide[m - 1]! - wide[m + 1]!, dz = wide[m - row]! - wide[m + row]!, l = Math.hypot(dx, dz, 2 * d), own = clamp(bare * 3), nx = plain(0) * (1 - own) + (dx / l) * 127 * own, nz = plain(1) * (1 - own) + (dz / l) * 127 * own
      t.normal[3 * o] = Math.round(nx); t.normal[3 * o + 2] = Math.round(nz); t.normal[3 * o + 1] = Math.sqrt(Math.max(0, 16129 - nx * nx - nz * nz))
      t.wild[o] = Math.round(255 * bare)
      // Dark where it is lower than round it, and in the gap beside a stone.
      let shut = clamp(((wide[m - 1]! + wide[m + 1]! + wide[m - row]! + wide[m + row]!) / 4 - y) * 22) * clamp(bare * 2), near = 1
      if (lines.length) for (const e of lines) { if (Math.abs(e.x - x) > 1.3 || Math.abs(e.z - z) > 1.3) continue; const f = outside(e.line, x, z); if (f < near) near = f }
      shut = Math.max(shut, 0.85 * (1 - ease(-0.02, 0.13, near)) * clamp(bare * 2))
      t.high[o] = y - 0.04 * (1 - ease(-0.09, -0.02, near)) // under a stone the earth is pressed down, so it never comes through
      t.shut[o] = Math.round(255 * shut)
      t.grit[o] = Math.round(255 * mixed(G, k, u, v)); t.fine[o] = Math.round(255 * mixed(F, k, u, v)); t.deep[o] = Math.round(127.5 + 127.5 * Math.max(-1, Math.min(1, mixed(w.H, k, u, v))))
      const much = mixed(D, k, u, v), stones = (solid(w.laid[k]) ? (1 - u) * (1 - v) : 0) + (solid(w.laid[k + 1]) ? u * (1 - v) : 0) + (solid(w.laid[k + W]) ? (1 - u) * v : 0) + (solid(w.laid[k + W + 1]) ? u * v : 0)
      if (!much && stones > 0) t.tint.set([...MOSS, Math.round(200 * stones * ease(0.42, 0.68, noise(x * 1.6, z * 1.6, 17)))], 4 * o) // moss comes into some of the gaps
      if (much > 0) t.tint.set([...C.map(c => Math.round(255 * Math.sqrt(mixed(c, k, u, v) / much))), Math.round(255 * much)], 4 * o)
    }
    for (const o of lines) if (o.gx >= i * SIDE && o.gx < (i + 1) * SIDE && o.gz >= j * SIDE && o.gz < (j + 1) * SIDE) t.laid.push(this.#lie(o))
    this.#bits(w, i, j, lines, t.bits)
    if (this.#tiles.size > 1500) this.#tiles.clear()
    this.#tiles.set(key, t)
    return t
  }

  /** Earth that fell from his paws, and the larger stones in gravel. Half of each is in the ground. */
  #bits(w: Window, i: number, j: number, lines: Outline[], out: Bit[]): void {
    for (let b = 0; b < SIDE; b++) for (let a = 0; a < SIDE; a++) {
      const k = at(a, b), gx = i * SIDE + a, gz = j * SIDE + b, bed = w.laid[k] ? bedOf(w.laid[k]!) : undefined, grit = bed?.how === 'grit', bare = w.b[k]!, moved = Math.min(1, Math.abs(w.H[k]!) * 5)
      if (bare < 0.15 || bed?.how === 'fine' || bed?.how === 'wood') continue
      const many = grit ? 22 : bed ? 2 : 3 + 11 * moved * chance(gx, gz, 50)
      for (let q = 0; q < many; q++) {
        const r = (n: number) => chance(gx * 32 + q, gz, 51 + n), x = (gx + r(0) - 0.5) * STEP, z = (gz + r(1) - 0.5) * STEP, size = grit ? 0.011 + 0.026 * r(2) ** 2 : 0.008 + 0.036 * r(2) ** 4
        const u = x / STEP - i * SIDE, v = z / STEP - j * SIDE
        if (u < 0 || v < 0 || u >= SIDE || v >= SIDE || this.#bare(w, u, v) < 0.3 || lines.some(o => outside(o.line, x, z) < size * 0.6)) continue
        const l = (grit ? 1.1 : 0.65) + 0.6 * r(3), c: Bit['colour'] = grit ? [bed!.colour[0] * l * (0.95 + 0.25 * r(5)), bed!.colour[1] * l, bed!.colour[2] * l * (0.8 + 0.25 * r(5))] : [0.185 * l, 0.125 * l, 0.075 * l]
        out.push({ x, y: this.#surface(w, x, z, i, j) + size * 0.12, z, size, colour: c, seed: r(4) })
      }
    }
  }

  // ---- the usual ground

  /** A piece of the land with his changes in it, for the usual ground, the water and all that stands on it. Without a change it is the same one. */
  piece(m: Made): Made {
    const { i, j } = m.piece, x0 = (i * PIECE) / STEP, z0 = (j * PIECE) / STEP, h = new Int16Array(m.piece.heights), slopes = new Int8Array(m.slopes), wide = new Int8Array(m.wide)
    if (this.empty) return m
    let any = false
    const moved = new Set<number>()
    for (let b = -4; b < ROW + 4; b++) for (let a = -4; a < ROW + 4; a++) {
      const v = this.#high(x0 + a, z0 + b)
      if (!v) continue
      any = true; moved.add((b + 4) * (ROW + 8) + a + 4)
      if (a >= 0 && b >= 0 && a < ROW && b < ROW) h[b * ROW + a] = h[b * ROW + a]! + Math.round(v * 1000)
    }
    if (!any) return m
    const mm = (a: number, b: number) => (a >= 0 && b >= 0 && a < ROW && b < ROW ? h[b * ROW + a]! / 1000 : this.point(x0 + a, z0 + b)), did = (a: number, b: number) => moved.has((b + 4) * (ROW + 8) + a + 4)
    for (let b = 0, k = 0; b < ROW; b++) for (let a = 0; a < ROW; a++, k++) if (did(a - 1, b) || did(a + 1, b) || did(a, b - 1) || did(a, b + 1)) slopes.set(slopeOf(mm(a - 1, b) - mm(a + 1, b), mm(a, b - 1) - mm(a, b + 1)), 2 * k)
    for (let b = 0, k = 0; b < ROW; b += 4) for (let a = 0; a < ROW; a += 4, k += 2) if (did(a - 4, b) || did(a + 4, b) || did(a, b - 4) || did(a, b + 4)) wide.set(slopeOf(mm(a - 4, b) - mm(a + 4, b), mm(a, b - 4) - mm(a, b + 4), 4), k)
    const wet: Made['wet'] = []
    for (let b = 0; b < 8; b++) for (let a = 0; a < 8; a++) { let low = 1e6; for (let y = b * 12; y <= b * 12 + 12; y++) for (let x = a * 12; x <= a * 12 + 12; x++) low = Math.min(low, h[y * ROW + x]!); if (low < WATER * 1000) wet.push([i * PIECE + a * 6 + 3, j * PIECE + b * 6 + 3]) }
    return { ...m, piece: { ...m.piece, heights: h }, slopes, wide, wet }
  }
  /** What kind of land it is at the points of a square, for the colour: the same numbers as the usual ground has. K: forest, stone, pines, meadow. L: berries, clay, shade. */
  static land(m: Made, t: Tile, a: number, b: number, out: Float64Array): void {
    const ti = mod(t.i, PER), tj = mod(t.j, PER), u = a / FINE, v = b / FINE, c = (tj * CELLS + ti) * MIX.length, R = CELLS * MIX.length, n = MIX.length, y = t.high[b * (FINE + 1) + a]!
    for (let q = 0; q < 6; q++) out[q] = (m.mix[c + q]! * (1 - u) + m.mix[c + n + q]! * u) * (1 - v) + (m.mix[c + R + q]! * (1 - u) + m.mix[c + R + n + q]! * u) * v
    out[5] = out[5]! * Math.min(1, Math.max(0.3, 2 - y * 0.7))
    const p = Math.min(SIDE - 1, Math.floor(a / FINER)), q = Math.min(SIDE - 1, Math.floor(b / FINER)), e = a / FINER - p, f = b / FINER - q, k = (tj * SIDE + q) * ROW + ti * SIDE + p
    out[6] = (m.shade[k]! * (1 - e) + m.shade[k + 1]! * e) * (1 - f) + (m.shade[k + ROW]! * (1 - e) + m.shade[k + ROW + 1]! * e) * f
  }

  // ---- water behind a dam

  /** The pool behind a wall of earth: see pond.ts. */
  pond(x: number, z: number, up: readonly [number, number], most?: number): Pond | null { return pondOf((a, b) => this.point(a, b), this.#seed, x, z, up, most) }
}
const NOTHING = new Float64Array(0), PLAIN: Window = { S: NOTHING, H: NOTHING, T: NOTHING, b: NOTHING, laid: [], hue: [], any: false, sign: '' }
/** How wet the open ground is, 0 to 1: it is wet at once in the rain, and dries over some hours. */
export function damp(now: number, life: Parameters<typeof wetness>[1]): number { let k = 0; for (let h = 0; h < 8; h += 0.5) k = Math.max(k, Math.min(1, wetness(now - h * HOUR, life) * 2.2) * (1 - h / 8)); return k }
const slopeOf = (dx: number, dz: number, k = 1): [number, number] => { const l = Math.hypot(dx, dz, 2 * k * STEP); return [Math.round((dx / l) * 127), Math.round((dz / l) * 127)] }
const mixed = (o: Float64Array, k: number, p: number, q: number) => (o[k]! * (1 - p) + o[k + 1]! * p) * (1 - q) + (o[k + W]! * (1 - p) + o[k + W + 1]! * p) * q
/** A smooth line through four points. */
const curve = (a: number, b: number, c: number, d: number, t: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
const cubic = (o: Float64Array, k: number, p: number, q: number) => { const r = (e: number) => curve(o[k + e - 1]!, o[k + e]!, o[k + e + 1]!, o[k + e + 2]!, p); return curve(r(-W), r(0), r(W), r(2 * W), q) }

/** The land of the window with his changes. Everything in the window asks here. */
export const changes = new Changes((gx, gz) => terrain().ground(gx * STEP, gz * STEP))
