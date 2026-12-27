/** Rafts and boats: what wood carries on the water, how fast it goes, where it can go, and the words for it. No state and no clock, so the world and each window know the same. Only with "boat". See src/server/boat.ts. */
import { ground, land, nearestFree, cellPt, reachedFrom, Walk, WATER, type Grid, type Pt } from './land.ts'
import { wind } from './seasons.ts'
import type { Raw } from './stone.ts'

// ---- the thing on the water

/** logs: one log, some that lie side by side, or a raft. boat: a log that he makes hollow. */
export type Craft = {
  id: string; kind: 'logs' | 'boat'; n: number // how many logs
  tied: number // so many of them are fast to each other
  hold: number // how well the ropes hold, 0 to 1
  soak: number // how much water is in the wood, 0 to 1
  x: number; z: number; turn: number
  up?: true // it lies on dry land
  moored?: true // a rope holds it at the shore
  line?: string // what this rope is, when it is no rope
  beams?: true // two poles lie across
  hollow?: number; char?: number // how deep the hollow is, 0 to 1, and how much black wood is in it that nobody scraped out
  load?: string // the heap that lies on it
  drift?: Drift
  from?: Pt // while he is on the water or on an island with it: the shore from which he set out
  left?: Pt // where he left it, until he knows that it is not there any more
}
/** It goes slowly by itself, in metres each second, from this moment to that one. */
export type Drift = { vx: number; vz: number; from: number; until: number }
/** He is on the water, or on land that has water on all sides. Then this stands in his state. shore: the dry land from which he set out: a file of his life always says that he stands there, so no program can lose him. */
export type Afloat = {
  on: string; shore: Pt; deck: number // deck: metres from the water to his feet
  land?: true // he stands on land from which he cannot walk back to that shore
  isle?: true // and it has water on all sides
  wide?: true // a raft: he reaches the water only at the side where he sits
  drift?: Drift
  file?: { x: number; z: number; heading: number; activity: unknown; at: number } // only in the file: where he really is. at: the time of his body, so that a file that another program wrote on is known
}
/** What a voyage is made of. It stands in the walk that he is on. by: what moves it. */
export type By = 'paws' | 'pole' | 'paddle' | 'log'
export type Trip = { on: string; by: By; goal: Pt; name: string; face?: Pt; sea?: Pt[]; land?: Pt; stays?: true; fish?: true } // sea: the way over the water that is still before him. land: where he steps out. stays: he stops on the water

/** What a window gets. */
export type BoatShown = { key: string; all: (Pick<Craft, 'id' | 'kind' | 'n' | 'tied' | 'x' | 'z' | 'turn' | 'up' | 'moored' | 'beams' | 'drift'> & { loose?: true; sink: number; hollow?: number; char?: true; has?: Record<string, number> })[] }

export const MOST_LOGS = 7, CARRIES = 3 // logs in one raft, and so many carry him
const HIM = 8, EACH = 4.6, WET = 0.55, HULL = 17 // kilos: his body, what a dry log carries, the part of it that is gone when the wood is full of water, and what a hollow log carries
/** Kilos that it carries before the water comes over it. */
export const lift = (c: Pick<Craft, 'kind' | 'n' | 'soak'>): number => (c.kind === 'boat' ? HULL : c.n * EACH) * (1 - WET * c.soak)
/** Kilos that are left when he is on it with what he has there. Under 0 the water comes over it. */
export const spare = (c: Pick<Craft, 'kind' | 'n' | 'soak'>, load: number): number => lift(c) - HIM - load
/** Metres from the water to his feet. */
/** How high his feet are between the shore and the wood, off metres from its middle: he goes through the shallow water, and up on the wood. Never on the ground of the lake under it. */
export const steps = (bed: number, off: number, top = WATER + 0.07): number => { const k = Math.min(1, Math.max(0, (1.15 - off) / 0.45)), low = WATER - 0.28; return k >= 1 ? top : Math.max(bed, low + (top - low) * k * k * (3 - 2 * k)) }
export const deckOf = (c: Pick<Craft, 'kind' | 'n' | 'soak'>, load: number): number => (c.kind === 'boat' ? 0.03 : 0.04 + 0.08 * Math.min(1, Math.max(-1, spare(c, load) / lift(c))))
/** It carries him, and it does not turn over under him. */
export const isRaft = (c: Craft): boolean => c.kind === 'logs' && c.n >= CARRIES && c.tied >= c.n
export const isBoat = (c: Craft): boolean => c.kind === 'boat' && (c.hollow ?? 0) >= 0.999
export const goes = (c: Craft): boolean => isRaft(c) || isBoat(c)
export const nameOf = (c: Craft): string => (c.kind === 'boat' ? (isBoat(c) ? 'boat' : 'log') : isRaft(c) ? 'raft' : c.n > 1 ? 'logs' : 'log')
/** How wide it is and how long, in metres. */
export const LOG = { r: 0.105, long: 1.75 }, HULLS = { long: 2.1, wide: 0.56, high: 0.3 }
export const wide = (c: Pick<Craft, 'kind' | 'n'>): number => (c.kind === 'boat' ? HULLS.wide : c.n * LOG.r * 2)

/** Metres each second. He walks with 0.55. */
const FAST: Record<'logs' | 'boat', Record<By, number>> = { logs: { paws: 0.11, pole: 0.28, paddle: 0.32, log: 0.09 }, boat: { paws: 0.22, pole: 0.5, paddle: 0.72, log: 0.09 } }
/** wind: 0 to 1. with: 1 when it comes from behind, and -1 when it blows into his face. */
export const speed = (c: Pick<Craft, 'kind' | 'n' | 'soak'>, by: By, load: number, wind = 0, along = 0): number => FAST[c.kind][by] * (1 - 0.3 * Math.min(1, Math.max(0, load / lift(c)))) * (1 + 0.35 * wind * along)

export const ROUGH = 0.78 // a wind that makes high waves
export const FROZEN = 0.55 // so much of the winter, and ice lies on still water
export const HOLDS_BAD = 0.35, PARTS = 0.1 // ropes that hang loose, and ropes that let go
export const FULL_OF_WATER = 14 // days in the water until the wood takes no more
export const DEEPER = 0.2 // each time that he burns it, so much of the wood gets black

/** A flat piece of wood with a handle. */
export const PADDLE: Raw = { is: 'paddle', one: 'paddle', many: 'paddles', kg: 0.8, shape: 'rod', hue: 'brown', long: 1, stiff: 0.85, flat: 0.8, burns: 0.7, heavy: 0.3, depth: 2, of: ['board'], law: 'boat' }

// ---- where it can go

const M = 1, DRAWS = 0.22, ROOM = [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5], [0.36, 0.36], [-0.36, 0.36], [0.36, -0.36], [-0.36, -0.36]] as const
/** Deep enough for it, also some steps round the point. */
export const floatsAt = (x: number, z: number): boolean => ROOM.every(([a, b]) => ground(x + a, z + b) < WATER - DRAWS)
const key = (i: number, j: number) => (i + 5e6) * 1e7 + (j + 5e6)
/** All water that hangs together with this point, by the shortest way to it. most: so many square metres at the most. */
export class Sea {
  readonly from: Pt
  #way = new Map<number, { i: number; j: number; so: number; by: number }>()
  constructor(x: number, z: number, most = 26000) {
    let start: Pt | undefined
    for (let r = 0; r <= 4 && !start; r += 0.5) for (let k = 0; k < (r ? 16 : 1) && !start; k++) { const p: Pt = [Math.round((x + Math.sin(k * 0.3927) * r) / M), Math.round((z + Math.cos(k * 0.3927) * r) / M)]; if (floatsAt(p[0] * M, p[1] * M)) start = p }
    this.from = start ? [start[0] * M, start[1] * M] : [x, z]
    if (!start) return
    // Steps are 1 or the root of 2, so a ring of buckets keeps them in their order.
    let now: { i: number; j: number; so: number; by: number }[][] = [[{ i: start[0], j: start[1], so: 0, by: 0 }]]
    for (let d = 0; d < now.length && this.#way.size < most; d++) for (const o of (now[d] ?? []).sort((a, b) => a.so - b.so)) {
      const k = key(o.i, o.j), had = this.#way.get(k)
      if (had && had.so <= o.so) continue
      if (!had && !floatsAt(o.i * M, o.j * M)) continue
      this.#way.set(k, o)
      for (const [a, b, l] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]] as const) { const so = o.so + l, e = Math.floor(so); if (!this.#way.has(key(o.i + a, o.j + b))) (now[e] ??= []).push({ i: o.i + a, j: o.j + b, so, by: k }) }
    }
    now = []
  }
  /** Square metres. */
  get size(): number { return this.#way.size * M * M }
  has(p: Pt): boolean { return this.#way.has(key(Math.round(p[0] / M), Math.round(p[1] / M))) }
  far(p: Pt): number { return this.#way.get(key(Math.round(p[0] / M), Math.round(p[1] / M)))?.so ?? Infinity }
  *all(): Generator<{ at: Pt; so: number }> { for (const o of this.#way.values()) yield { at: [o.i * M, o.j * M], so: o.so * M } }
  /** The water nearest to a point, and not further from it than so. */
  near(p: Pt, most = Infinity): Pt | undefined { let best: Pt | undefined, d = most; for (const o of this.all()) { const f = Math.hypot(o.at[0] - p[0], o.at[1] - p[1]); if (f < d) { d = f; best = o.at } } return best }
  /** The way over the water to a point of it, in long straight pieces. */
  to(p: Pt): Pt[] {
    const all: Pt[] = []
    for (let o = this.#way.get(key(Math.round(p[0] / M), Math.round(p[1] / M))); o; o = o.by ? this.#way.get(o.by) : undefined) all.push([o.i * M, o.j * M])
    all.reverse()
    const out: Pt[] = all.length ? [all[0]!] : []
    for (let i = 0; i < all.length - 1;) { let k = Math.min(all.length - 1, i + 60); while (k > i + 1 && !clear(all[i]!, all[k]!)) k--; out.push(all[k]!); i = k }
    return out
  }
}
export const clear = (a: Pt, b: Pt): boolean => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5) || 1; for (let i = 0; i <= n; i++) if (!floatsAt(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)) return false; return true }

/** Where he steps on dry land from a point on the water: some steps of shallow water at the most. */
export function landing([x, z]: Pt, g: Grid = land(), most = 2.6): Pt | undefined {
  for (let r = 0.8; r <= most; r += 0.3) for (let i = 0; i < 16; i++) { const p: Pt = [x + Math.sin(i * 0.3927) * r, z + Math.cos(i * 0.3927) * r]; if (!g.blocked(...p) && ground(...p) > WATER - 0.12 && nearestFree(...p, g, undefined, 1)) return p }
}
const SMALL = 5000 // square metres: land with water on all sides that is smaller than this is an island
/** Square metres that he can walk on from here. It stops when it is no island any more. */
export function roomRound([x, z]: Pt, g: Grid = land()): number {
  const seen = new Set<number>(), list: Pt[] = [-1, 0, 1].flatMap(a => [-1, 0, 1].map((b): Pt => [Math.floor(x) + a, Math.floor(z) + b])) // one of them is free, also when he stands at the very edge
  const free = (i: number, j: number) => ([[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]] as const).some(([a, b]) => !g.blocked(i + a, j + b))
  while (list.length && seen.size <= SMALL) { const [i, j] = list.pop()!, k = key(i, j); if (seen.has(k) || !free(i, j)) continue; seen.add(k); list.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]) }
  return seen.size
}
export const isIsland = (p: Pt, g: Grid = land()): boolean => {
  if (roomRound(p, g) > SMALL) return false
  // The count goes in steps of a metre and does not find each narrow way. So the way on the ground says it: from an island he comes to no place far off.
  const can = reachedFrom(p, g)
  return !Array.from({ length: 12 }, (_, i) => nearestFree(p[0] + 75 * Math.sin(i * 0.5236), p[1] + 75 * Math.cos(i * 0.5236), g, undefined, 40)).some(c => c && can(c))
}
/** Can he walk from one to the other? Looked up in the land not too far round. */
export const hangs = (a: Pt, b: Pt, g: Grid = land()): boolean => { const c = nearestFree(...b, g, undefined, 12); return !!c && reachedFrom(a, g)(c) }
/** The same, however far it is: he would come there on foot. It asks for the way itself, so it takes longer. */
export function canWalk(a: Pt, b: Pt, g: Grid = land()): boolean {
  if (hangs(a, b, g)) return true
  const to = freeAt(b, g)
  if (!to) return false
  const way = new Walk(to, g)
  for (let at = a, i = 0; i < 30; i++) {
    const work = way.next(at); let r = work.next(); while (!r.done) r = work.next()
    const end = r.value.path.at(-1)!
    if (Math.hypot(end[0] - to[0], end[1] - to[1]) < 0.6) return true
    if (!r.value.more || Math.hypot(end[0] - at[0], end[1] - at[1]) < 0.15) return false
    at = end
  }
  return false
}
export const freeAt = (p: Pt, g: Grid = land(), most = 12): Pt | undefined => { const c = nearestFree(...p, g, undefined, most); return c ? cellPt(c) : undefined }

// ---- where it is

export const adrift = (o: { x: number; z: number; drift?: Drift }, now: number): Pt => { const d = o.drift; if (!d) return [o.x, o.z]; const t = Math.max(0, Math.min(now, d.until) - d.from) / 1000; return [o.x + d.vx * t, o.z + d.vz * t] }
/** How it rocks at a time: up and down in metres, to the side and to the front in radians. waves: 0 to 1. */
export const rocks = (id: number, now: number, waves: number) => { const t = (now / 1000) % 100000, a = 0.008 + 0.05 * waves; return { up: a * Math.sin(t * 1.15 + id), roll: a * 0.9 * Math.sin(t * 0.83 + id * 2), pitch: a * 0.7 * Math.sin(t * 0.97 + id * 3) } }
/** Each one rocks in its own time. */
export const bobOf = (id: string): number => (Number(id.replace(/\D/g, '')) || 0) * 1.7
/** How high the small waves are, 0 to 1. */
export const wavesOf = (now: number, s: Parameters<typeof wind>[1]): number => Math.max(0, wind(now, s) - 0.3)

// ---- words

const SMALL_PLAY = /\b(toy|little|small|tiny|mini\w*|model|bark|leaf|leaves|shell|paper)\b/
/** Does he speak of something that carries him over the water? Not of a small one to play with, and not of the old boat that lies in the land. */
export const isCraftWord = (t: string): boolean => /\b(rafts?|canoes?|dug ?outs?|row ?boats?|boats?)\b/.test(t.replace(/\bold boat\b/g, '')) && !SMALL_PLAY.test(t)
export const BOAT_WORD = /\b(canoe|dug ?out|boat|row ?boat)s?\b/
export const GOES = /^(paddle|row|sail|pole|punt|steer|cross|ferry|embark|board|drift)$/
/** Over the water, as the end of a way. */
export const OVER_WATER = /\b((across|over) (the |this |to )?(\w+ )?(lake|water|pond|pool|other|far)|(other|far|opposite|another) (side|shore|bank)|(out )?(on|onto|to) the (open |deep )?(lake|water)|out (on|to|into) |middle of the (lake|water|pond|pool)|island|deep water|along the (shore|bank|lake))/
/** Is this a place on the water or behind it, and nothing else? The other side of a hill or of a stream is a place on the land. */
const ONLY_WATER = /^\s*(?:(?:the|an?|this|that|my|go|to|on|onto|in|into|over|across|out|of|from|with|by|and|other|far|opposite|another|side|shore|bank|lake|water|pond|pool|open|deep|middle|raft|boat|canoe|island|along|small|little|piece of land)\b\s*)*$/
export const overWater = (t: string): boolean => OVER_WATER.test(t) && ONLY_WATER.test(t)
export const FISHING = /\b(fish\w*|catch\w*|angl\w*)\b/
export const HOLLOW = /\b(hollow\w*|dig(ging)? (it |the log )?out|dug ?out|canoe|scoop\w*|boat)\b/
export const PADDLES = /\b(paddles?|oars?)\b/
