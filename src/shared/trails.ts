/** The paths that his feet make: how each metre of ground wears and grows green again, and the lines that come of it. Only with "trails". */
import { DAY } from './clock.ts'
import type { Pt } from './land.ts'
import { placesFrom } from './seen.ts'
import type { State } from './state.ts'

export const CELL = 1 // metre
export const STEP_ADDS = 0.04 // one walk over a cell
export const FLAT = 0.3, BARE = 0.65 // from here the grass lies flat; from here the earth is bare
export const MOST_WEAR = 3 // so deep it is after months of many walks each day: from 1 to here a path only gets wider
export const HALF = 12 // of his days: half of the wear is gone
export const MOST_CELLS = 5000 // the faintest go first
const GONE = 0.015 // less than half a walk: nobody can say that somebody went there
/** Where the paths go: so many lines, so many points in all of them, and so many letters when they go to a window. */
export const MOST_PATHS = 40, MOST_POINTS = 400, MOST_LETTERS = 7000
const SHORT = 4 // metres: a shorter piece that leads nowhere is no path, he only stood there

/** One path that he heard of. step: how far it was then. n: how often it began. at: a point in the middle of it. */
export type Heard = { step: 'flat' | 'bare' | 'gone'; n: number; at: [x: number, z: number]; day: number }
/** heard: by its two ends, "shelter>stream". */
export type TrailsFile = { v: 1; at: number; wear: Record<string, number>; last?: [x: number, z: number]; heard?: Record<string, Heard> } // wear: key "i,j" of the cell
export const freshTrails = (at: number): TrailsFile => ({ v: 1, at, wear: {} })
const key = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`
const neat = (v: number) => Math.round(v * 1e4) / 1e4

/** Beside a path, so near, he puts his feet on the path. Else two ways one step apart never become one. */
const TRODDEN = 3 * STEP_ADDS - 0.02
/** He went from here to there in a straight line. Each cell wears once. The one where he stood already does not wear again. */
export function tread(f: TrailsFile, from: Pt, to: Pt, much = STEP_ADDS): void {
  const n = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / (CELL / 5))), had = new Set<string>(), sides = Math.abs(to[0] - from[0]) > Math.abs(to[1] - from[1]) ? [[0, 1], [0, -1]] as const : [[1, 0], [-1, 0]] as const, feet = (x: number, z: number) => {
    let k = key(x, z), most = Math.max(f.wear[k] ?? 0, TRODDEN)
    for (const [a, b] of sides) { const o = key(x + a * CELL, z + b * CELL), v = f.wear[o] ?? 0; if (v > most) { most = v; k = o } }
    return k
  }
  if (f.last) had.add(feet(...f.last))
  let was = ''
  for (let i = 0; i <= n; i++) {
    const x = from[0] + ((to[0] - from[0]) * i) / n, z = from[1] + ((to[1] - from[1]) * i) / n, in_ = key(x, z)
    if (in_ === was) continue
    was = in_
    const k = feet(x, z)
    if (!had.has(k)) { had.add(k); f.wear[k] = neat(Math.min(MOST_WEAR, (f.wear[k] ?? 0) + much)) }
  }
  f.last = [to[0], to[1]]
  const all = Object.keys(f.wear)
  if (all.length > MOST_CELLS) for (const k of all.sort((a, b) => f.wear[a]! - f.wear[b]!).slice(0, all.length - Math.floor(MOST_CELLS * 0.95))) delete f.wear[k]
}
/** The grass grows back until now. */
export function fade(f: TrailsFile, now: number): void {
  if (now <= f.at) return
  const left = 0.5 ** ((now - f.at) / (HALF * DAY))
  f.at = now
  for (const k in f.wear) { const v = f.wear[k]! * left; if (v < GONE) delete f.wear[k]; else f.wear[k] = Math.round(v * 1e5) / 1e5 } // finer than what one hour takes from the faintest
}
export function wearAt(f: TrailsFile, x: number, z: number): number { return f.wear[key(x, z)] ?? 0 }

/** The paths as lines, for a window and the map: joined cells of FLAT and more, made simple. At most 40 lines and 400 points. w: 0 to MOST_WEAR. */
export type TrailsShown = { key: string; lines: [x: number, z: number, w: number][][] }
type Line = TrailsShown['lines'][number]
const MANY = 2 ** 21, word = (i: number, j: number) => (i + MANY / 2) * MANY + j + MANY / 2, back = (k: number): [number, number] => [Math.floor(k / MANY) - MANY / 2, (k % MANY) - MANY / 2]
const ROUND = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]] as const // clockwise, straight and slanted in turn
const STEPS = ROUND.map(([a, b]) => a * MANY + b) // the same, from the word of a cell to the word of the one beside it
const long = (l: Line) => l.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - l[i - 1]![0], p[1] - l[i - 1]![1]) : 0), 0)

/** Walks beside each other are one broad band. Only its middle stays, one cell wide, and what was joined stays joined. */
function middle(on: Set<number>): void {
  const round = (k: number) => STEPS.map(d => on.has(k + d))
  for (const k of [...on]) for (const d of STEPS) { const o = k + d; if (!on.has(o) && round(o).filter((v, q) => v && q % 2 === 0).length >= 3) on.add(o) } // a hole in it is no island
  for (let more = true; more;) {
    more = false
    for (const turn of [0, 1]) {
      const off: number[] = []
      for (const k of on) {
        const p = round(k)
        let n = 0; for (const v of p) if (v) n++
        if (n < 2 || n > 6 || p.filter((v, q) => !v && p[(q + 1) % 8]).length !== 1) continue
        const [a, b, c, d] = [p[0], p[2], p[4], p[6]]
        if (turn ? (a && b && d) || (a && c && d) : (a && b && c) || (b && c && d)) continue
        off.push(k)
      }
      for (const k of off) { on.delete(k); more = true }
    }
  }
}
/** The cells beside this one on its line. A slanted one only when no straight one leads there. */
function beside(on: Set<number>, k: number): number[] {
  const has = STEPS.map(d => on.has(k + d))
  return STEPS.flatMap((d, q) => (has[q] && (q % 2 === 0 || (!has[q - 1] && !has[(q + 1) % 8])) ? [k + d] : []))
}
/** From each end and each crossing to the next one. */
function follow(on: Set<number>): number[][] {
  const next = new Map([...on].map(k => [k, beside(on, k)])), out: number[][] = [], had = new Set<string>(), left = new Set(on), step = (a: number, b: number) => (a < b ? `${a} ${b}` : `${b} ${a}`)
  const go = (from: number, to: number) => {
    if (had.has(step(from, to))) return
    const line = [from]
    for (let a = from, b = to; ;) { had.add(step(a, b)); line.push(b); left.delete(b); const n = next.get(b)!; if (n.length !== 2 || b === from) break; const c = n[0] === a ? n[1]! : n[0]!; a = b; b = c }
    left.delete(from); out.push(line)
  }
  for (const [k, n] of next) if (n.length !== 2) { left.delete(k); for (const o of n) go(k, o) }
  for (const k of [...left]) if (left.has(k)) go(k, next.get(k)![0]!) // a ring
  return out
}
/** Fewer points, and never further off than this. */
function simple(l: Line, off: number): Line {
  if (l.length < 3) return l
  const a = l[0]!, b = l.at(-1)!, dx = b[0] - a[0], dz = b[1] - a[1], d2 = dx * dx + dz * dz
  let most = 0, at = 0
  for (let i = 1; i < l.length - 1; i++) { const p = l[i]!, t = d2 ? Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / d2)) : 0, d = Math.max(Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t), Math.abs(p[2] - a[2] - (b[2] - a[2]) * t) * (p[2] < 1 ? 2 : 0.7)); if (d > most) { most = d; at = i } }
  return most <= off ? [a, b] : [...simple(l.slice(0, at + 1), off).slice(0, -1), ...simple(l.slice(at), off)]
}
export function linesOf(f: TrailsFile): TrailsShown {
  const worn = new Map<number, number>(), on = new Set<number>()
  for (const [k, w] of Object.entries(f.wear)) { const [i, j] = k.split(',').map(Number) as [number, number]; worn.set(word(i, j), w); if (w >= FLAT) on.add(word(i, j)) }
  middle(on)
  let lines = follow(on)
  for (let k = 0; k < 3; k++) { // what leads a few steps to the side and ends there is no way of its own
    const ends = new Map<number, number>()
    for (const l of lines) for (const e of [l[0]!, l.at(-1)!]) ends.set(e, (ends.get(e) ?? 0) + 1)
    const stubs = lines.filter(l => l.length <= 3 && (ends.get(l[0]!) === 1) !== (ends.get(l.at(-1)!) === 1))
    if (!stubs.length) break
    for (const l of stubs) for (const c of l) if (c !== (ends.get(l[0]!) === 1 ? l.at(-1) : l[0])) on.delete(c)
    lines = follow(on)
  }
  // Each point goes to where the ground round it is worn most, so the line is no stair of squares.
  const at = (k: number): Line[number] => {
    const [i, j] = back(k); let x = 0, z = 0, sum = 0, w = 0
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const v = worn.get(word(i + a, j + b)) ?? 0; if (v < FLAT) continue; x += v * (i + a + 0.5); z += v * (j + b + 0.5); sum += v; w = Math.max(w, v) }
    return [(x / sum) * CELL, (z / sum) * CELL, w]
  }
  const soft = (l: Line): Line => l.map((p, i) => { const a = l[i - 1], b = l[i + 1]; return a && b ? [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4, (a[2] + 2 * p[2] + b[2]) / 4] : p })
  const free = new Map<number, number>(); for (const l of lines) for (const e of [l[0]!, l.at(-1)!]) free.set(e, (free.get(e) ?? 0) + 1)
  const all = lines.map(l => ({ l: soft(soft(l.map(at))), alone: free.get(l[0]!) === 1 && free.get(l.at(-1)!) === 1 })).map(o => ({ ...o, long: long(o.l) })).filter(o => o.long >= (o.alone ? SHORT : 0.5))
    .sort((a, b) => b.long - a.long).slice(0, MOST_PATHS)
  for (let off = 0.22; ; off *= 1.4) {
    const out = all.map(o => simple(o.l, off).map(([x, z, w]): Line[number] => [Math.round(x * 10) / 10, Math.round(z * 10) / 10, Math.round(w * 20) / 20])), text = JSON.stringify(out)
    if ((out.reduce((n, l) => n + l.length, 0) <= MOST_POINTS && text.length <= MOST_LETTERS) || off > 50) return { key: text === '[]' ? '' : sign(text), lines: out }
  }
}
/** A short word for a text: another text has another one. */
function sign(t: string): string { let a = 7, b = 13; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b + c, 0x5bd1e995) ^ (b >>> 13) } return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}` }

const NEAR = 8 // metres from the end of a line to the place
const HOMES = new Set(['shelter', 'house', 'posts'])
/** A place as he calls it. The lower rank is said first. */
export type End = { word: string; rank: number }
/** The place that he knows within 8 m of this end of a line. A stream beside the river that he knows is that river, or he hears of one path twice. It asks for each bank of running water that he knows, and that takes some milliseconds. */
export function endAt([x, z]: Line[number], s: State): End | undefined {
  let best: End | undefined, least = Infinity
  const all = placesFrom({ ...s, x, z }), river = (at: readonly number[]) => all.some(o => o.id && s.seen.places[o.id]?.what === 'river' && Math.hypot(o.at[0] - at[0]!, o.at[1] - at[1]!) < 30)
  for (const p of all) {
    const known = p.id ? s.seen.places[p.id] : undefined
    if (!known && (p.id || p.name === 'heap' || p.name === 'fire')) continue
    const what = known?.what, d = Math.min(Math.hypot(p.at[0] - x, p.at[1] - z), Math.hypot(p.stand[0] - x, p.stand[1] - z)), home = !what && s.built.some(b => b.site && Math.hypot(b.x - p.at[0], b.z - p.at[1]) < 0.1), rank = home ? 0 : what ? 1 : 2, much = d + rank * 1.5 // a mat at the water: he goes to the water
    if (d <= NEAR && much < least) { least = much; best = { word: what ? `the ${what === 'stream' && river(p.at) ? 'river' : what}` : `your ${home && !HOMES.has(p.name) ? 'home' : p.name}`, rank } }
  }
  return best
}
/** The two places that he knows (seen.places, his home) at the ends of a line, when both ends are within 8 m of one. His own things are "your ...", the land is "the ...". His home comes first. */
export function joins(line: Line, s: State, end: (p: Line[number]) => End | undefined = p => endAt(p, s)): [from: string, to: string] | undefined {
  const a = end(line[0]!), b = end(line.at(-1)!)
  if (!a || !b || a.word === b.word) return undefined
  return a.rank < b.rank || (a.rank === b.rank && a.word < b.word) ? [a.word, b.word] : [b.word, a.word]
}
