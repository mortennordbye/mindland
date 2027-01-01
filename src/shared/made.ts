/** What he makes with his paws: the parts of his homes, the things in them, dishes, and how his work gets better. Pure functions, for the world and the windows. */
import { blocked, cellPt, ground, height, inCave, land, landWith, nearestFree, onPath, reachedFrom, treesNear, WATER, waterNear, type Grid, type Place, type Pt } from './land.ts'
import { DAY, dayOf, HOUR } from './clock.ts'
import type { Afloat } from './boat.ts'
import { PIECE } from './terrain.ts'
import { grows } from './grow.ts'
import { form, goodness, list, plainOf, type Action, type FormName, type Mix, type Side, type Skill } from './craft.ts'
import { HAULS, type Haul } from './cart.ts'
import { bedAt } from './outcrops.ts'
import { dryUnder, inTheWay, isOwn } from './own.ts'
import { isPegs } from './pegs.ts'
import { STACK } from './stack.ts'

export const CROPS = ['carrots', 'tomatoes', 'beans', 'pumpkins'] as const
export type Crop = (typeof CROPS)[number]
export type DesignName = FormName | 'mailbox'
type Design = { w: number; d: number; seat?: number; surface?: number; keeps?: number; fixed?: true; part?: 'house' | 'shelter' }
const MAILBOX: Design = { w: 0.44, d: 0.44, fixed: true }
export const design = (what: DesignName): Design => (what === 'mailbox' ? MAILBOX : form(what))
/** The ground that it takes: a wood stack is wider than his other own things. */
const sizeOf = (b: Pick<Built, 'what' | 'store'>): { w: number; d: number } => (b.store ? STACK : design(b.what))
/**
 * How much of his can be in the land. Each number is a cost for the one who looks and for each step that he plans, not a rule of his world, so it is far above what one raccoon needs.
 * near: things and parts of homes within round metres of him: about 25 homes with what stands in them. A phone draws so many with no more than a quarter more work than one home (tools/village.ts makes such a land, and src/web/made.ts draws what is far away more simply).
 * land: in all. The whole list goes to each window at each change, and with 1000 it is 60 kB. own: things of his own idea at one time, and the most worn one falls to pieces before there is one more. heaps: with more of them on the ground, what falls to pieces is lost in the grass. fires: places with ash, and the coldest one goes first, never one that burns.
 */
export const ROOM = { near: 300, round: 40, land: 1000, own: 60, heaps: 120, fires: 12 } as const
/** Is there room for one more thing round this place? */
export const roomNear = (s: { built: readonly Built[]; x: number; z: number }) => s.built.filter(b => Math.hypot(b.x - s.x, b.z - s.z) < ROOM.round).length < ROOM.near
/**
 * One thing, or one part of a home. turn: radians, its front looks to +z at 0. craft: how well it was made, 0 to 1. held: he carries it.
 * work: his hours that it takes in all, left: what is left of them. wear: 0 to 1. A part has the place of its whole home, the home (site) and its side. home: his name for the whole home, on one of its parts. water: in a stone basin, 0 to 1. how: the act that put an own thing together, see own.ts.
 */
export type Built = { id: string; what: DesignName; name: string; words?: string; x: number; z: number; turn: number; craft: number; at: number; held?: true; mix: Mix; work: number; left: number; wear: number; site?: string; side?: Side; home?: string; water?: number; how?: Action; haul?: Haul; store?: 'wood'; pegs?: { home: string; side: 'left' | 'right' | 'back' | 'front' } } // store: wood lies in it in rows, see stack.ts. pegs: they look out of this wall of this home, see pegs.ts. haul: it comes along behind him, see cart.ts
export type Batch = { n: number; old: number; wet: number; air?: number } // old: 0 fresh, 1 bad. wet: 0 to 1. air: food on a rack or a line, 0 fresh, 1 hard and dry
export type Goods = Record<string, Batch>
/** What lies somewhere: on the ground, or in or on a thing that keeps it (in). into: the basket or pot of this heap stands there, and all the rest of the heap is in it. for: what he laid it down for, in his own words, and since: when. Only with "knack", and only for the owner. */
export type Heap = { id: string; x: number; z: number; in?: string; into?: string; for?: string; since?: number; has: Goods }
/** The basket or pot that stands there. When it is taken away, what was in it is a heap on the ground. */
export const vesselOf = (h: Pick<Heap, 'in' | 'into'> & Partial<Heap>) => (!h.in && h.into && h.has?.[h.into] ? h.into : undefined)
/** A place where a fire burned. until: when it has eaten its wood. After that the ash is warm for some time. */
export const HOT_ASH = 3 * HOUR // so long the ash of a fire stays warm
export type Fire = { id: string; x: number; z: number; until: number; coal?: number } // coal: pieces of charcoal that lie in it
/** What this file needs to know of the world. */
export type Mine = { built: Built[]; heaps: Heap[]; fires: Fire[] }
export const done = (b: Built) => (b.work ? 1 - b.left / b.work : 1)
/** How good it is now: its material, his paw, what is done and what is worn. */
export function quality(b: Built): number {
  if (b.what === 'mailbox') return 1
  const fit = goodness(form(b.what), b.mix), f = b.mix.fill
  return Math.min(1, fit + (f ? (0.55 * f.has) / f.need : 0)) * (0.7 + 0.3 * b.craft) * done(b) * (1 - b.wear)
}

/** A point in the directions of a thing: to its side, and to its front. */
type At = { x: number; z: number; turn: number }
export const local = (b: At, x: number, z: number): Pt => { const c = Math.cos(b.turn), s = Math.sin(b.turn), a = x - b.x, k = z - b.z; return [a * c - k * s, a * s + k * c] }
export const outOf = (b: At, u: number, v: number): Pt => { const c = Math.cos(b.turn), s = Math.sin(b.turn); return [b.x + u * c + v * s, b.z - u * s + v * c] }

// ---- homes. A house is 3.6 m by 3.4 m, a shelter is small and open to the front

/** Metres that he needs to stand, up to the tips of his ears. */
export const STANDS = 1.45
export const HU = 1.8, HV = 1.7, HIGH = 1.75, TOP = 3.05
const LOW = { u: 1.05, back: -1, front: 0.45 }
export type Home = At & { id: string; kind: 'house' | 'shelter'; parts: Built[] }
/** What is asked of one list again and again is worked out once. A list and its things never change: who changes a thing makes another list. */
const once = <T>(make: (built: Built[]) => T): ((built: Built[]) => T) => { const all = new WeakMap<Built[], { is: T }>(); return built => { let v = all.get(built); if (!v) all.set(built, v = { is: make(built) }); return v.is } }
const names = once(built => { const all = new Map<string, Built>(); for (const b of built) if (!all.has(b.id)) all.set(b.id, b); return all })
export const builtBy = (built: Built[], id: string | undefined) => (id === undefined ? undefined : names(built).get(id))
const steps = once(built => built.filter(b => b.what === 'bridge' || b.what === 'floor')), own = once(built => built.filter(isOwn))
const homes = new WeakMap<Built[], Home[]>()
export function homesOf(built: Built[]): Home[] {
  let all = homes.get(built)
  if (all) return all
  const by = new Map<string, Home>()
  for (const b of built) if (b.site) {
    const h = by.get(b.site) ?? { id: b.site, kind: design(b.what).part!, x: b.x, z: b.z, turn: b.turn, parts: [] }
    h.parts.push(b); by.set(b.site, h)
  }
  homes.set(built, all = [...by.values()])
  return all
}
export const partOf = (h: Home, what: DesignName, side?: Side) => h.parts.find(p => p.what === what && (side === undefined || p.side === side))
/** The height of the floor of a house: a little over the highest corner. */
export const level = (h: At) => Math.max(...[[-HU, -HV], [HU, -HV], [-HU, HV], [HU, HV]].map(([u, v]) => ground(...outOf(h, u!, v!)))) + 0.1
export const within = (h: Home, x: number, z: number, d = 0) => { const [u, v] = local(h, x, z); return h.kind === 'house' ? Math.abs(u) < HU + d && Math.abs(v) < HV + d : Math.abs(u) < LOW.u + d && v > LOW.back - d && v < LOW.front + d }
export const homeAt = (built: Built[], x: number, z: number, d = 0) => { const far = 2.6 + 1.5 * Math.max(0, d); return homesOf(built).find(h => Math.abs(h.x - x) < far && Math.abs(h.z - z) < far && within(h, x, z, d)) }
/** Has it a roof that keeps off some rain? Then it is a home. */
export const roofed = (h: Home) => (h.kind === 'shelter' ? (partOf(h, 'cover') && done(partOf(h, 'cover')!) > 0.6) : ['left', 'right'].every(s => { const r = partOf(h, 'roof', s as Side); return r && done(r) > 0.6 })) || false

/** How much of the rain comes through this half of a roof. */
export const leaks = (roof: Built | undefined): number => 1 - (roof ? Math.min(1, 1.25 * quality(roof)) : 0)
/** This half of the roof is worn, and the rain comes in there. */
export const leaksIn = (b: Built) => b.what === 'roof' && b.left <= 0 && b.wear > 0.2 && leaks(b) > 0.25
/** The half of the roof of his house that the weather has worn, when clearly more rain comes in there than through the other one. */
export function worseHalf(h: Home | undefined): Built | undefined {
  const all = h?.kind === 'house' ? (['left', 'right'] as const).map(d => partOf(h, 'roof', d)) : [], [bad, good] = all.every(p => p && p.left <= 0) ? [...all as Built[]].sort((a, b) => leaks(b) - leaks(a)) : []
  return bad && good && leaksIn(bad) && leaks(bad) - leaks(good) > 0.15 ? bad : undefined
}
/** How much of the rain and the wind comes to a spot, 0 to 1. It follows from the parts round it, so half a roof is half dry. */
export function exposure(built: Built[], x: number, z: number): { rain: number; wind: number; floor: boolean; home?: Home } {
  const h = homeAt(built, x, z)
  let rain = 1, wind = 1, floor = false
  if (h?.kind === 'shelter') { const c = partOf(h, 'cover'), q = c ? Math.min(1, 1.25 * quality(c)) : 0; rain = 1 - q; wind = 1 - 0.7 * q }
  else if (h) {
    const roof = partOf(h, 'roof', local(h, x, z)[0] < 0 ? 'left' : 'right')
    rain = leaks(roof)
    for (const [side, much] of [['back', 0.29], ['left', 0.24], ['right', 0.24], ['front', 0.13]] as const) { const w = partOf(h, 'wall', side); if (w) wind -= much * Math.min(1, 1.2 * quality(w)) }
    const d = partOf(h, 'door')
    if (d) wind -= 0.1 * done(d)
    floor = done(partOf(h, 'floor') ?? { work: 1, left: 1 } as Built) > 0.7
  }
  if (inCave(x, z)) { rain = 0; wind = Math.min(wind, 0.25) }
  if (rain > 0.6 && treesNear(x, z, 5).some(t => Math.hypot(t.x - x, t.z - z) < t.trunk + 2)) rain = 0.6 // the leaves hold some of it back
  for (const b of own(built)) rain *= 1 - dryUnder(b, x, z)
  return { rain, wind, floor, ...(h && { home: h }) }
}

// ---- the space that things take

type Box = [u: number, v: number, w: number, d: number]
const CORNER: Partial<Record<Side, Pt>> = { 'back left': [-HU, -HV], 'back right': [HU, -HV], 'front left': [-HU, HV], 'front right': [HU, HV] }
export const cornerOf = (side: Side | undefined): Pt => CORNER[side ?? ''] ?? [0, 0]
/** The boxes that nobody can walk through, in the directions of the thing. */
export function boxes(b: Built): Box[] {
  const D = design(b.what)
  if (b.held || (b.site && done(b) < 0.1)) return []
  switch (b.what) {
    case 'post': return [[...cornerOf(b.side), 0.2, 0.2]]
    case 'wall': return b.side === 'back' ? [[0, -HV, 2 * HU, 0.14]] : b.side === 'front' ? [[-1.375, HV, 0.85, 0.14], [0.875, HV, 1.85, 0.14]] : [[b.side === 'left' ? -HU : HU, 0, 0.14, 2 * HV]]
    case 'frame': return [[-0.92, 0.32, 0.1, 0.1], [0.92, 0.32, 0.1, 0.1], [0, -0.92, 2.1, 0.3]]
    case 'floor': case 'beams': case 'roof': case 'cover': case 'door': case 'steps': case 'bed of leaves': case 'fish trap': case 'line': case 'cold pit': return []
    case 'own': if (b.haul) { const { w, d } = HAULS[b.haul]; return [[0, 0, w, d]] } if (b.store) return [[0, 0, STACK.w, STACK.d]]; return inTheWay(b) ? [[0, 0, D.w, D.d]] : []
    default: return [[0, 0, D.w, D.d]]
  }
}
const away = (b: Built, x: number, z: number) => { const [u, v] = local(b, x, z); let best = Infinity; for (const [a, c, w, d] of boxes(b)) best = Math.min(best, Math.hypot(Math.max(0, Math.abs(u - a) - w / 2), Math.max(0, Math.abs(v - c) - d / 2))); return best }
/** Metres from the edge of a thing, or of the home that a part belongs to. */
export function distanceTo(b: Built, x: number, z: number): number {
  const [w, d] = halfOf(b), [u, v] = local(b, x, z)
  return Math.hypot(Math.max(0, Math.abs(u) - w), Math.max(0, Math.abs(v) - d))
}
/** Half of the ground that it covers, to its side and to its front. A part of a home covers all of the home. */
export function halfOf(b: Built): [number, number] { if (b.haul) return [HAULS[b.haul].w / 2, HAULS[b.haul].d / 2]; const D = design(b.what), { w, d } = sizeOf(b); return b.site ? (D.part === 'house' ? [HU, HV] : [LOW.u, 1]) : [w / 2, d / 2] }

// ---- the bridge: a low arch over a stream

const DECK = 0.33 // half of the width where he walks
export const deckY = (b: Built, v: number) => {
  const L = design(b.what).d, k = Math.min(1, Math.max(0, v / L + 0.5)), a = ground(...outOf(b, 0, -L / 2)), c = ground(...outOf(b, 0, L / 2))
  return a + (c - a) * k + 0.07 + 0.3 * (1 - (2 * k - 1) ** 2)
}
const open = (b: Built) => b.what === 'bridge' && !b.held && b.left <= 0
export const onDeck = (b: Built, x: number, z: number) => { if (!open(b)) return false; const [u, v] = local(b, x, z); return Math.abs(u) < DECK && Math.abs(v) < design(b.what).d / 2 + 0.1 }
/** Height of what stands or lies at a point: the ground, raw nature on it, a floor, or a bridge. */
export function standing(built: Built[], x: number, z: number): number {
  const h = height(x, z) + bedAt(x, z)
  for (const b of steps(built)) {
    if (b.what === 'bridge' && onDeck(b, x, z)) return Math.max(h, deckY(b, local(b, x, z)[1]))
    if (b.what === 'floor' && done(b) > 0.5) {
      const [u, v] = local(b, x, z)
      if (Math.abs(u) < HU + 0.1 && Math.abs(v) < HV + 0.1) return level(b)
      if (u > -1.15 && u < 0.15 && v >= HV + 0.1 && v < HV + 0.9) return level(b) + (h - level(b)) * ((v - HV - 0.1) / 0.8) // the way up to it
    }
  }
  return h
}

/** The height of what is under his feet: the ground or a floor, and on the water the wood that carries him. */
export const underHim = (s: { built: Built[]; afloat?: Afloat }, x: number, z: number): number => (s.afloat && !s.afloat.land ? WATER + s.afloat.deck : standing(s.built, x, z))

// ---- walking round the things

const BODY = 0.17 // he keeps this far from an edge
/** A thing in the way, ready to be asked about many points. deck: half of the length of a bridge. r: so far from it the ground is looked at again. is: all that counts here, so two with the same text are in the same way. */
type Solid = { x: number; z: number; c: number; s: number; boxes: Box[]; deck: number; r: number; readonly is: string }
function solid(b: Built, bridges: boolean): Solid | undefined {
  const deck = b.what === 'bridge', all = b.held || (deck && !(bridges && b.left <= 0)) ? [] : boxes(b)
  if (!all.length) return
  const D = design(b.what), long = deck ? D.d / 2 + 0.1 : 0, r = (b.site ? 2.5 : Math.hypot(...halfOf(b))) + 0.5
  return { x: b.x, z: b.z, c: Math.cos(b.turn), s: Math.sin(b.turn), boxes: all, deck: long, r, get is() { return `${b.x},${b.z},${b.turn},${long},${r},${all.join()}` } }
}
/** Is it in the way there? null: he stands on a bridge, and then nothing is. */
function hits(o: Solid, x: number, z: number): boolean | null {
  const a = x - o.x, k = z - o.z
  if (Math.abs(a) > FAR || Math.abs(k) > FAR) return false
  const u = a * o.c - k * o.s, v = a * o.s + k * o.c
  if (o.deck) return Math.abs(u) < DECK && Math.abs(v) < o.deck ? null : false
  for (const [p, q, w, d] of o.boxes) if (Math.hypot(Math.max(0, Math.abs(u - p) - w / 2), Math.max(0, Math.abs(v - q) - d / 2)) < BODY) return true
  return false
}
const FAR = 3.2, SQUARE = 8 // no thing is in the way further from its middle than FAR. A square of the land, a part of a piece of it
const squareOf = (i: number, j: number) => i * 4194304 + j
function gridOf(built: Built[], bridges: boolean): Grid {
  const list = built.flatMap(b => solid(b, bridges) ?? []), near = new Map<number, Solid[]>(), at = (v: number) => Math.floor(v / SQUARE), three = PIECE / SQUARE
  if (!list.length) return land()
  for (const o of list) { const r = Math.max(FAR, o.r) + 0.1; for (let j = at(o.z - r); j <= at(o.z + r); j++) for (let i = at(o.x - r); i <= at(o.x + r); i++) { const k = squareOf(i, j), all = near.get(k); if (all) all.push(o); else near.set(k, [o]) } }
  return landWith((x, z) => {
    let hit = false
    for (const o of near.get(squareOf(at(x), at(z))) ?? []) { const h = hits(o, x, z); if (h === null) return false; if (h) hit = true }
    return hit || blocked(x, z)
  }, list, undefined, (i, j) => { const all = new Set<Solid>(); for (let b = 0; b < three; b++) for (let a = 0; a < three; a++) for (const o of near.get(squareOf(i * three + a, j * three + b)) ?? []) all.add(o); return [...all].map(o => o.is).join('|') })
}
const all = new WeakMap<Grid, Map<string, Grid>>() // for each land its own
/** Where he can walk now. Only the places of things count, so work on a wall does not make a new grid. */
export function walkable(built: Built[]): Grid {
  const key = keyFor(built), bare = land()
  let grids = all.get(bare)
  if (!grids) all.set(bare, grids = new Map())
  let g = grids.get(key)
  if (!g) { if (grids.size > 12) grids.delete(grids.keys().next().value!); grids.set(key, g = gridOf(built, true)) }
  return g
}
const keyFor = once(built => built.map(b => (b.held || !(b.what === 'bridge' ? b.left <= 0 : boxes(b).length) ? '' : `${b.what}${b.side ?? ''}${b.x.toFixed(2)},${b.z.toFixed(2)},${b.turn.toFixed(2)}`)).join('|'))

// ---- what stays free, only with "order"

const WAY = { left: -1.3, right: 0.3, in: 1, out: 2.6 }, ROUND_FIRE = 1.1, ROUND_BED = 0.3 // metres: the way through the opening of his house, from the front wall to both sides
/** Nothing is laid or set here by itself: on the way to the door of his house, on a path that he laid, round a fire or its ash, and on his bed. r: so much room the thing needs. may: what belongs there all the same, such as wood at the fire. */
export function keptFree(s: { built: Built[]; fires?: readonly Pick<Fire, 'x' | 'z'>[] }, x: number, z: number, r = 0, may: { fire?: boolean; bed?: boolean } = {}): 'door' | 'path' | 'fire' | 'bed' | undefined {
  if (!grows('order')) return
  if (doorAt(s.built, x, z, r)) return 'door'
  if (onPath(x, z)) return 'path'
  if (!may.fire && s.fires?.some(f => Math.hypot(f.x - x, f.z - z) < ROUND_FIRE + r)) return 'fire'
  return !may.bed && s.built.some(b => (b.what === 'bed' || b.what === 'bed of leaves') && !b.held && distanceTo(b, x, z) < ROUND_BED + r) ? 'bed' : undefined
}
/** The house on whose way to the door this is. */
export const doorAt = (built: Built[], x: number, z: number, r = 0): Home | undefined => homesOf(built).find(h => { if (h.kind !== 'house' || !roofed(h)) return false; const [u, v] = local(h, x, z); return u > WAY.left - r && u < WAY.right + r && v > HV - WAY.in - r && v < HV + WAY.out + r })

const isReached = (seen: ReturnType<typeof reachedFrom>, g: Grid, x: number, z: number, near = 0.5) => { const c = nearestFree(x, z, g, undefined, 8); if (!c) return false; const [a, b] = cellPt(c); return Math.hypot(a - x, b - z) < near && seen(c) }
export const treeNear = (x: number, z: number, more = 1.5) => treesNear(x, z, 4).find(t => Math.hypot(t.x - x, t.z - z) < t.trunk + more)
/** Where he stands to use a thing. */
export function standOf(b: Built, me?: { x: number; z: number }): Pt {
  const D = design(b.what), h: Home = { id: '', kind: D.part ?? 'house', parts: [], x: b.x, z: b.z, turn: b.turn }
  if (b.site) return h.kind === 'shelter' ? outOf(b, 0, 0.05) : outOf(b, -0.5, HV + 0.7)
  if (b.what === 'bed of leaves' || (isOwn(b) && !b.store && !isPegs(b) && !inTheWay(b))) return [b.x, b.z]
  if (isPegs(b)) return outOf(b, 0, 0.5)
  const v = sizeOf(b).d / 2 + (b.what === 'bridge' ? 0.15 : 0.4), a = outOf(b, 0, b.haul ? HAULS[b.haul].him : v), c = outOf(b, 0, b.haul ? -HAULS[b.haul].d / 2 - 0.4 : -v)
  if (b.what === 'fish trap') { const c = nearestFree(b.x, b.z); return c ? cellPt(c) : [b.x, b.z] }
  if (b.what === 'bridge' && me) return Math.hypot(c[0] - me.x, c[1] - me.z) < Math.hypot(a[0] - me.x, a[1] - me.z) ? c : a
  const o = solid(b, true), shut = (p: Pt) => { const h = o ? hits(o, ...p) : false; return h !== null && (h || blocked(...p)) }
  return shut(a) && !shut(c) ? c : a
}

const UNEVEN = 0.35, EVEN = 0.15 // metres between the highest and the lowest ground under a thing: at the most, and where it lies well
const flatEnough = (pts: Pt[], most: number) => { const h = pts.map(p => ground(...p)); return Math.max(...h) - Math.min(...h) <= most }
const spread = (b: At, w: number, d: number, step = 0.12) => { const pts: Pt[] = []; for (let i = 0, n = Math.max(1, Math.ceil(w / step)); i <= n; i++) for (let j = 0, m = Math.max(1, Math.ceil(d / step)); j <= m; j++) pts.push(outOf(b, (i / n - 0.5) * w, (j / m - 0.5) * d)); return pts }
/** Only these can come so near to a thing of this size that it matters. The corners of a home are 2.6 m from its middle. */
const near = (built: Built[], { x, z }: { x: number; z: number }, w: number, d: number) => built.filter(o => { const D = sizeOf(o), r = (o.site ? 2.7 : Math.hypot(D.w, D.d) / 2 + 0.3) + Math.hypot(w, d) / 2 + 0.5; return Math.abs(o.x - x) < r && Math.abs(o.z - z) < r })
/** Can this thing stand here? It is on dry and nearly flat ground, it does not stand in another one, and he can still reach what he could reach before. */
export function fits(b: Built, built: Built[], me: Pt, goals: Pt[], uneven = UNEVEN): boolean {
  const D = sizeOf(b), others = built.filter(o => o.id !== b.id && !o.held), pts = spread(b, D.w, D.d), beside = near(others, b, D.w, D.d)
  if (b.what === 'bridge') {
    const ends = [outOf(b, 0, -D.d / 2), outOf(b, 0, D.d / 2)] as const
    if (ends.some(p => blocked(...p) || ground(...p) < -0.34) || !pts.some(p => ground(...p) < -0.6) || pts.some(p => blocked(...p) && ground(...p) > -0.2)) return false
  } else if (b.what === 'fish trap') return !!waterNear(b.x, b.z, 0.3)
  else if (pts.some(p => blocked(...p) || ground(...p) < -0.3) || !flatEnough(pts, homeAt(built, b.x, b.z) ? 1.2 : uneven)) return false
  if (pts.some(p => beside.some(o => o.what !== 'bed of leaves' && away(o, ...p) < 0.08))) return false
  if (b.what === 'bed of leaves' && pts.some(p => beside.some(o => o.what === 'bed of leaves' && distanceTo(o, ...p) <= 0))) return false // no mat lies on another one
  if (b.what !== 'bed of leaves' && Math.hypot(...local(b, ...me).map((v, i) => Math.max(0, Math.abs(v) - (i ? D.d : D.w) / 2)) as [number, number]) < BODY + 0.04) return false
  if (beside.some(o => o.what === 'bridge' && [-1, 1].some(s => pts.some(p => Math.hypot(outOf(o, 0, s * (design(o.what).d / 2 + 0.3))[0] - p[0], outOf(o, 0, s * (design(o.what).d / 2 + 0.3))[1] - p[1]) < 0.4)))) return false
  if (b.what === 'swing' && !treesNear(b.x, b.z, 5).some(t => !['far', 'birch', 'rowan', 'dead'].includes(t.model) && t.trunk > 0.25 && Math.hypot(t.x - b.x, t.z - b.z) < t.trunk + 1.5)) return false
  const home = homeAt(built, b.x, b.z)
  if (home?.kind === 'house') { const [u, v] = local(home, b.x, b.z); if (u - D.w / 2 < 0.1 && u + D.w / 2 > -1.1 && v + D.d / 2 > HV - 0.75) return false } // the opening stays free
  if (b.what === 'bed of leaves' || !boxes(b).length) return true
  const was = walkable(others), before = reachedFrom(me, was, 1), all = [...others, b], g = gridOf(all, true), seen = reachedFrom(me, g, 1)
  return goals.every(p => !isReached(before, was, ...p, 1.1) || isReached(seen, g, ...p, 1.1)) && [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([u, v]) => isReached(seen, g, ...outOf(b, u! * (D.w / 2 + 0.4), v! * (D.d / 2 + 0.4)), 0.45))
}
// ---- only with "order": what he sets down stands square to his house, and inside along a wall

/** These stand as he turns them, or as the water and the trees let them. */
const AS_IT_GOES: ReadonlySet<DesignName> = new Set(['bridge', 'fish trap', 'line', 'swing', 'fence', 'cold pit', 'latrine', 'storehouse'])
/** What belongs at a fire, or is soft and lies where he sleeps. */
const mayStand = (b: Built) => ({ fire: ['drying rack', 'chair', 'bench', 'table', 'figure', 'own'].includes(b.what), bed: b.what === 'bed of leaves' || b.what === 'bed' })
const inHisWay = (b: Built, s: { built: Built[]; fires?: readonly Pick<Fire, 'x' | 'z'>[] }) => { const D = sizeOf(b); return spread(b, D.w, D.d, 0.25).some(p => keptFree(s, ...p, 0, mayStand(b))) }
/** Would it stand on a path that he laid? Nothing is built there, also when there is no other room. What hangs high and what goes over water does not touch it. */
const onHisPath = (b: Built) => { const D = sizeOf(b); return grows('order') && b.what !== 'line' && b.what !== 'bridge' && spread(b, D.w, D.d, 0.25).some(p => onPath(...p)) }
const SQUARE_TO = 8, WORKS_AT = 1.5 // metres: so near to his house a thing stands square to it, and so near to him, so that he can work on it
const quarter = (to: number, turn: number) => to + Math.round((turn - to) / (Math.PI / 2)) * (Math.PI / 2)
const houseNear = (built: Built[], p: { x: number; z: number }, far: number) => homesOf(built).filter(h => h.kind === 'house' && Math.hypot(h.x - p.x, h.z - p.z) < far).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]
/** Inside: with the long side at the wall and its front to the room, as near to him as it goes. */
function byWall(b: Built, s: { built: Built[]; fires?: readonly Pick<Fire, 'x' | 'z'>[] }, me: { x: number; z: number }, goals: Pt[]): Built | undefined {
  const h = homeAt(s.built, me.x, me.z), D = design(b.what), long = Math.max(D.w, D.d), deep = Math.min(D.w, D.d), lies = D.d > D.w ? Math.PI / 2 : 0
  if (h?.kind !== 'house') return
  const all: Built[] = []
  for (const gap of [0.1, 0.2, 0.3]) for (const [side, wide, far] of [['back', HU, HV], ['left', HV, HU], ['right', HV, HU]] as const) {
    const most = wide - gap - long / 2, to = far - gap - deep / 2
    for (let i = 0, n = Math.max(1, Math.ceil(most / 0.15)); i <= 2 * n; i++) {
      const on = Math.max(0, most) * (i / n - 1), [u, v] = side === 'back' ? [on, -to] : [side === 'left' ? -to : to, on], [x, z] = outOf(h, u, v), is = { ...b, x, z, turn: h.turn + lies + (side === 'back' ? 0 : side === 'left' ? Math.PI / 2 : -Math.PI / 2) }
      delete is.held
      if (distanceTo(is, me.x, me.z) < WORKS_AT) all.push(is)
    }
  }
  return all.sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z)).find(o => !inHisWay(o, s) && fits(o, s.built, [me.x, me.z], goals, UNEVEN))
}

const OUTSIDE = 0.66, SIDES = ['right', 'left', 'back'] as const // metres from the wall to the middle of a stack: the rain from the roof falls behind it
/** With "order": the free places for a wood stack along the outer walls of his house, its back to the wall, the nearest to him first. side: the wall that he named comes before that. */
export function alongWalls(b: Built, h: Home, s: { built: Built[]; fires?: readonly Pick<Fire, 'x' | 'z'>[] }, me: { x: number; z: number }, goals: Pt[], named?: (typeof SIDES)[number]): { at: Built; side: (typeof SIDES)[number] } | undefined {
  const all = SIDES.flatMap(side => [0, 0.35, -0.35, 0.7, -0.7, 1, -1].map(on => {
    const [u, v] = side === 'back' ? [on, -HV - OUTSIDE] : [(HU + OUTSIDE) * (side === 'left' ? -1 : 1), on], [x, z] = outOf(h, u, v), at: Built = { ...b, x, z, turn: h.turn + (side === 'back' ? Math.PI : side === 'left' ? -Math.PI / 2 : Math.PI / 2) }
    return { at, side, far: Math.hypot(x - me.x, z - me.z) + 0.2 * Math.abs(on) + (named && side !== named ? 99 : 0) }
  }))
  return all.sort((a, b) => a.far - b.far).find(o => !inHisWay(o.at, s) && fits(o.at, s.built, standOf(o.at), goals))
}

/** The place for a thing that he puts down, as near to the front of him as it goes. A nearly flat place comes first, and a slope only when there is no flat one in reach. turn: how far the thing turns from him. */
export function placeFor(b: Built, built: Built[], me: { x: number; z: number; heading: number }, turn: number, goals: Pt[], fires: readonly Pick<Fire, 'x' | 'z'>[] = []): Built | null {
  if (!grows('order') || AS_IT_GOES.has(b.what)) return anyPlace(b, built, me, turn, goals)
  const s = { built, fires }, free = (o: Built) => !inHisWay(o, s), to = turn ? undefined : houseNear(built, me, SQUARE_TO)
  return (to && byWall(b, s, me, goals)) ?? anyPlace(b, built, me, turn, goals, to, free) ?? anyPlace(b, built, me, turn, goals, to) ?? anyPlace(b, built, me, turn, goals) // better in the way than not at all
}
function anyPlace(b: Built, built: Built[], me: { x: number; z: number; heading: number }, turn: number, goals: Pt[], square?: Home, free?: (b: Built) => boolean): Built | null {
  const D = sizeOf(b), along = b.what === 'bridge', under = b.what === 'bed of leaves', reach = under ? 0 : D.d / 2 + (along ? 0.15 : 0.5)
  for (const uneven of along ? [UNEVEN] : [EVEN, UNEVEN]) for (const more of along ? [0, 0.3, 0.6, 0.9, 1.2] : free ? [0, 0.3, 0.6, 0.9, 1.4, 2] : [0, 0.3, 0.6, 0.9]) for (const off of [0, 0.35, -0.35, 0.7, -0.7, 1.2, -1.2, 1.9, -1.9, Math.PI]) {
    const h = me.heading + off, home = homeAt(built, me.x, me.z), to = { ...b, x: me.x + Math.sin(h) * (reach + more), z: me.z + Math.cos(h) * (reach + more), turn: home && !along ? home.turn + Math.round((h + Math.PI + turn - home.turn) / (Math.PI / 2)) * (Math.PI / 2) : h + (along ? 0 : Math.PI + turn) }
    if (square && !home) to.turn = quarter(square.turn, h + Math.PI)
    if (under && home?.kind === 'shelter' && !more) [to.x, to.z] = outOf(home, 0, -0.12), to.turn = home.turn
    delete to.held
    if ((!free || free(to)) && !onHisPath(to) && fits(to, built, [me.x, me.z], goals, uneven)) return to
  }
  return null
}
/** The place for a new home in front of him. Its front looks back at him. */
export function siteFor(kind: 'house' | 'shelter', built: Built[], me: { x: number; z: number; heading: number }, goals: Pt[]): At | string {
  const square = grows('order') ? houseNear(built, me, SQUARE_TO * 1.5) : undefined // a second home stands square to the first one
  const w = kind === 'house' ? 2 * HU + 0.3 : 2.2, d = kind === 'house' ? 2 * HV + 0.3 : 1.5, reach = kind === 'house' ? HV + 0.7 : 0.9
  const things = built.filter(b => !b.held && b.what !== 'bed of leaves'), homes = things.some(b => b.site)
  let why = 'There is no room for it here.'
  for (const off of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, ...(kind === 'shelter' ? [1.9, -1.9, 2.5, -2.5, 3.1] : [])]) for (const more of [0, 0.5, 1]) {
    const h = me.heading + off, far = reach + more + (square ? 0.3 : 0), at = { x: me.x + Math.sin(h) * far, z: me.z + Math.cos(h) * far, turn: square ? quarter(square.turn, h + Math.PI) : h + Math.PI }, pts = spread(at, w, d, 0.3), beside = near(things, at, w, d)
    if (pts.some(p => blocked(...p) || ground(...p) < -0.25)) { why = 'There is no room for it here. Water, a tree or a stone is in the way.'; continue }
    if (!flatEnough(pts, kind === 'house' ? 0.9 : 0.55)) { why = 'The ground is too steep here. Everything leans to one side and slides down.'; continue }
    if (pts.some(p => beside.some(b => away(b, ...p) < 0.15) || (homes && homeAt(built, ...p)))) { why = 'Something else that you made stands in the way.'; continue }
    if (grows('order') && pts.some(p => onPath(...p))) { why = 'Here is the path that you laid.'; continue }
    if (square && pts.some(p => doorAt(built, ...p))) { why = 'Here is the way to the door of your house.'; continue }
    if (kind === 'house' && goals.some(p => pts.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.2))) { why = 'Something lies in the way here.'; continue }
    return at
  }
  return why
}

const isWhole = (h: Home) => h.kind === 'shelter' && (['frame', 'cover'] as const).every(w => partOf(h, w)?.left === 0)
/** A shelter that he only began, when another home of his has a whole roof. Nothing without "home". */
export const isStray = (h: Home, built: Built[]): boolean => grows('home') && h.kind === 'shelter' && !isWhole(h) && !roofed(h) && homesOf(built).some(o => o !== h && (isWhole(o) || (o.kind === 'house' && roofed(o))))
/** The places that he made. The nearest one of a name is the one he means. */
export function placesOf(s: Mine): Place[] {
  const out: Place[] = []
  for (const h of homesOf(s.built)) {
    const own = h.parts.find(p => p.home)?.home
    out.push({ name: own ?? (h.kind === 'shelter' ? (isStray(h, s.built) ? 'row of leaning sticks' : 'shelter') : roofed(h) || h.parts.some(p => p.what === 'wall') ? 'house' : 'posts'), at: [h.x, h.z], stand: h.kind === 'shelter' ? outOf(h, 0, 0.05) : outOf(h, -0.5, HV - 0.5) })
  }
  for (const b of s.built) if (!b.site && !b.held) { const D = design(b.what); out.push({ name: b.name, at: [b.x, b.z], stand: standOf(b), ...(D.surface && b.left <= 0 && { surface: D.surface }) }) }
  for (const f of s.fires) out.push({ name: 'fire', at: [f.x, f.z], stand: fireStand(f, s.built) })
  for (const h of s.heaps) if (!h.in) out.push({ name: vesselOf(h) ?? 'heap', at: [h.x, h.z], stand: [h.x, h.z] })
  return out
}
/** A place as it is said and written. What only lies there has the name of the two kinds of which there is most: "sticks and reeds". */
export function calledPlace(s: Pick<Mine, 'heaps'>, p: { name: string; at: Pt }): string {
  const h = p.name === 'heap' ? s.heaps.find(h => !h.in && h.x === p.at[0] && h.z === p.at[1]) : undefined
  return h ? list(Object.entries(h.has).sort((a, b) => b[1].n - a[1].n).slice(0, 2).map(([k]) => plainOf(k))) : p.name
}
const fireStand = (f: Fire, built: Built[]): Pt => { const g = walkable(built); for (let i = 0; i < 12; i++) { const a = 0.6 + i * 0.52, p: Pt = [f.x + Math.sin(a) * 0.95, f.z + Math.cos(a) * 0.95]; if (!g.blocked(...p)) return p } return [f.x, f.z] }

// ---- sitting

export const ROPE = 3.1
/** How far the swing is from hanging straight, in radians. It moves only with him on it. */
export function swingAngle(a: { start: number; until: number } | null, now: number): number {
  if (!a) return 0
  return 0.2 * Math.max(0, Math.min(1, (now - a.start - 900) / 5000, (a.until - 900 - now) / 3000)) * Math.sin(((now - a.start) / 3550) * 2 * Math.PI)
}
export function seatOf(b: Built, a: { start: number; until: number }, now: number, built: Built[] = []): { x: number; y: number; z: number; heading: number } {
  const D = design(b.what), k = b.what === 'swing' ? swingAngle(a, now) : 0, [x, z] = outOf(b, 0, (b.what === 'swing' ? 0 : 0.07) + Math.sin(k) * ROPE)
  return { x, y: standing(built, b.x, b.z) + D.seat! + (1 - Math.cos(k)) * ROPE, z, heading: b.turn }
}

// ---- cooking

export const FOOD = ['fruit', 'berries', 'nuts', 'roots', 'fish', 'herbs', 'mushrooms', ...CROPS] as const
export type Food = (typeof FOOD)[number]
/** From the field, and only with its switch. They go into the pot too, but no saved recipe has them: an older program could not read it. */
const FIELD_FOOD = ['potatoes', 'onions', 'cabbage'] as const
export type InPot = Food | (typeof FIELD_FOOD)[number]
/** How the pot knows a food. is: its name in the land. undefined: it is not for the pot. */
export const potFood = (is: string): InPot | undefined => { const raw = is.replace(/^(cooked|dried|dry) /, ''), k = raw === 'potato' ? 'potatoes' : raw === 'onion' ? 'onions' : raw; return ([...FOOD, ...FIELD_FOOD] as string[]).includes(k) ? k as InPot : undefined }
export const canKeep = (key: string) => key.split('+').every(k => (FOOD as readonly string[]).includes(k))
export type Dish = { key: string; name: string; plain: string; taste: string; good: number; at: number; bowls: number; food?: number; x?: number; z?: number } // food: what one bowl gives. x, z: the fire where the pot hangs
export type Recipe = { key: string; name: string; times: number }
export const DISH_KEEPS = 2 * DAY
export const inPot = (pot: Dish | null, now: number) => (pot && pot.bowls > 0 && now - pot.at < DISH_KEEPS ? pot : null)
// sweet, sour, earthy, fresh, hearty
const TASTE: Record<InPot, readonly [number, number, number, number, number]> = { fruit: [3, 2, 0, 0, 0], berries: [2, 3, 0, 0, 0], nuts: [1, 0, 1, 0, 2], roots: [0, 0, 2, 0, 2], fish: [0, 0, 1, 1, 3], herbs: [0, 0, 0, 3, 0], mushrooms: [0, 0, 3, 0, 1], carrots: [2, 0, 1, 0, 0], tomatoes: [0, 2, 0, 1, 1], beans: [0, 0, 1, 0, 3], pumpkins: [1, 0, 0, 0, 2], potatoes: [0, 0, 2, 0, 2], onions: [1, 0, 0, 2, 0], cabbage: [0, 0, 1, 1, 1] }
const TASTES = ['sweet', 'sour', 'earthy', 'fresh', 'hearty'] as const
const ONE: Record<InPot, string> = { fruit: 'fruit', berries: 'berry', nuts: 'nut', roots: 'root', fish: 'fish', herbs: 'herb', mushrooms: 'mushroom', carrots: 'carrot', tomatoes: 'tomato', beans: 'bean', pumpkins: 'pumpkin', potatoes: 'potato', onions: 'onion', cabbage: 'cabbage' }
// Some things together do something of their own. The same things always do the same.
const TURNS = [
  { good: 0.2, says: 'It turned a deep red and smells of honey.' }, { good: 0.22, says: 'There is a taste in it that none of its parts has.' }, { good: 0.15, says: 'It became thick and smooth like cream.' },
  { good: 0.12, says: 'It has a crust that cracks.' }, { good: -0.18, says: 'The parts do not go together well. It makes the mouth pull.' }, { good: -0.1, says: 'It came out grey, but it is warm.' }, { good: 0.18, says: 'It tastes a little of smoke, like the fire itself.' },
]
export function hash(text: string): number { let h = 7; for (const c of text) h = Math.imul(h ^ c.codePointAt(0)!, 0x5bd1e995) ^ (h >>> 13); return (h ^ (h >>> 15)) >>> 0 }
export const keyOf = (parts: InPot[]) => [...parts].sort().join('+')
/** What comes out of the pot. skill: 0 to 1. */
export function cook(parts: InPot[], skill: number, now: number): Dish {
  const key = keyOf(parts), kinds = [...new Set(parts)], sum = TASTES.map((_, i) => parts.reduce((n, p) => n + TASTE[p][i]!, 0)), order = [...sum.keys()].sort((a, b) => sum[b]! - sum[a]!)
  const main = kinds.sort((a, b) => parts.filter(p => p === b).length - parts.filter(p => p === a).length || (a < b ? -1 : 1)).slice(0, 2).map(p => ONE[p]).join(' and ')
  const form = kinds.length === 1 && kinds[0] === 'herbs' ? 'tea' : kinds.length === 1 && kinds[0] === 'fruit' ? 'compote' : sum[4]! >= 4 ? 'stew' : sum[4]! === 0 && sum[0]! >= 4 ? 'compote' : 'soup'
  const turn = kinds.length > 1 && hash(key) % 5 < 3 ? TURNS[hash(key) % TURNS.length]! : null
  const first = TASTES[order[0]!]!, second = sum[order[1]!]! > 0 ? TASTES[order[1]!]! : '', plain = `${first} ${main} ${form}`
  const good = Math.min(1, Math.max(0.2, 0.42 + 0.06 * kinds.length + 0.32 * skill + (turn?.good ?? 0)))
  return { key, name: plain, plain, taste: [`It is ${first}${second ? ` and a little ${second}` : ''}.`, turn?.says, skill < 0.2 && good < 0.6 ? 'A little of it is burnt.' : ''].filter(Boolean).join(' '), good, at: now, bowls: 2 }
}

// ---- getting better

export type Practice = { level: number; at: number; day: number; times: number; told: number } // times: on that day. told: how many steps he knows of
export const STEPS = [0.25, 0.5, 0.75, 0.9, 0.98] // the last ones need years
/** It stays for some days without use, and then fades slowly. */
export const skillAt = (p: Practice | undefined, now: number) => (p ? p.level * 0.5 ** (Math.max(0, (now - p.at) / DAY - 5) / 40) : 0)
/** With "wise" his paws learn in days that he can feel: more each time, less loss for the same work on one day, and slower when he is almost a master. */
const LEARNS = { more: 4 / 3, again: 0.75, master: 0.75, slow: 0.5 }
/** Once more. The same work many times on one day teaches less each time. */
export function practise(p: Practice | undefined, now: number, much = 0.045): Practice {
  const day = dayOf(now), times = p?.day === day ? p.times : 0, was = skillAt(p, now), wise = grows('wise')
  return { level: was + much * (wise ? LEARNS.more * (was > LEARNS.master ? LEARNS.slow : 1) : 1) * (1 - was) * (wise ? LEARNS.again : 0.6) ** times, at: now, day, times: times + 1, told: p?.told ?? 0 }
}
export const WALL_PLACES = 5 // for drawings on the back wall of his house
