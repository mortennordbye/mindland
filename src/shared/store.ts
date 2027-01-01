/**
 * Places that keep his things: one rule for all of them. What a place is and where it stands gives it four qualities, each from 0 to 1: dry, cool, high and closed.
 * They decide how fast the food in it gets old (state.ts) and which animal can come to it (beasts.ts). No other file has a list of such places. Pure functions, for the world and the windows.
 */
import { HAULS } from './cart.ts'
import { stuff } from './craft.ts'
import { grows } from './grow.ts'
import { builtBy, design, exposure, homesOf, roofed, vesselOf, within, type Batch, type Built, type DesignName, type Goods, type Heap, type Home } from './made.ts'
import { does, isOwn, partsIn } from './own.ts'
import { CARRIES, isPegs, MOST_PEGS } from './pegs.ts'
import { isWood, rainIn, STACK } from './stack.ts'

/** rain: how much of the rain comes to it, so dry is the rest of it. under: it hangs under the roof of a home. */
export type Place = { dry: number; cool: number; high: number; closed: number; rain: number; under?: true }
/** What a thing does for what is in it, wherever it stands. on: a thing lies on it and not in it. hangs: things hang on it, in the air, and food dries there by itself. under: a part of a home, and they hang under its roof. How much goes there is in hung.ts, because its cover decides. open: sticks with places between them, so small loose things fall through. */
type Keeper = { kg?: number; cool?: number; high?: number; closed?: number; on?: true; hangs?: true; under?: true; open?: true }
const KEEPERS: Partial<Record<DesignName, Keeper>> = {
  'cold pit': { cool: 1, closed: 1 }, storehouse: { high: 1, closed: 1 }, shelf: { high: 0.6, on: true }, box: { closed: 1 }, 'fish trap': { closed: 1 }, 'drying rack': { high: 1, on: true, hangs: true }, line: { high: 1, on: true, hangs: true },
  frame: { high: 0.6, hangs: true, under: true }, beams: { high: 0.6, hangs: true, under: true },
}
/** What stands on the ground with things in it: an open basket, and a pot with a narrow mouth. */
export const VESSELS: Record<string, { kg: number; closed: number }> = { basket: { kg: 9, closed: 0.2 }, pot: { kg: 4, closed: 0.6 }, 'dry pot': { kg: 4, closed: 0.6 } }
const HOLLOW = 8, FOR_ONE = 5, FOR_STICK = 0.5, MOST = 25 // kilos: in an own thing with room in it, on each flat piece of one, on each stick of a row, and at the most
const ROW = 4, TIED = 2, HOLDS = 0.4 // so many sticks side by side, bound at both ends, that do not slip: what is larger than a handful lies across them
const known = new WeakMap<Built['mix'], Keeper | null>()
/** An own thing keeps what its parts say: a hollow one has room, and a flat one carries something on its upper side. So does a low row of sticks that is well bound. */
function ownKeeper(b: Built): Keeper | undefined {
  let k = known.get(b.mix)
  if (k === undefined) {
    const h = partsIn(b), d = does(b), n = (f: (k: string) => unknown) => Object.entries(h).reduce((n, [k, m]) => n + (f(k) ? m : 0), 0), flat = n(k => (stuff(k).flat ?? 0) >= 0.7 && !stuff(k).food), legs = n(k => (stuff(k).long ?? 0) >= 0.5 && (stuff(k).stiff ?? 0) > 0.5 && !stuff(k).flat)
    k = d.room ? { kg: HOLLOW, closed: 0.3, high: d.high ? 1 : 0 } : flat >= 2 && b.how !== 'weave' && b.how !== 'press' ? { kg: Math.min(MOST, FOR_ONE * flat), on: true, high: legs >= 3 ? 0.6 : 0 }
      : (b.how === 'tie' || b.how === 'weave') && !d.high && legs >= ROW && n(k => (stuff(k).bend ?? 0) >= 0.6) >= TIED && (b.mix.body?.fit ?? 0) >= HOLDS ? { kg: Math.min(MOST, FOR_STICK * legs), on: true, open: true } : null
    known.set(b.mix, k)
  }
  return k ?? undefined
}
const LOADS = Object.fromEntries(Object.entries(HAULS).map(([k, h]) => [k, { kg: h.kg, on: true as const }]))
const WOOD: Keeper = { kg: STACK.kg }, PEGS: Keeper = { kg: MOST_PEGS * CARRIES, high: 1, on: true, hangs: true } // how many things go there is in pegs.ts
const keeper = (b: Built): Keeper | undefined => (b.store ? WOOD : isPegs(b) ? PEGS : b.haul ? LOADS[b.haul] : isOwn(b) ? ownKeeper(b) : KEEPERS[b.what])
/** The kilos that he can lay into it or on it. 0: he can lay nothing there. The trap keeps only what swam into it. */
export const roomIn = (b: Built) => (b.left > 0 || (keeper(b)?.open && !grows('sense')) ? 0 : keeper(b)?.kg ?? design(b.what).keeps ?? 0)
/** A handful of small things, or a grub, does not stay on a row of sticks. */
export const fallsThrough = (b: Built, what: string) => !!keeper(b)?.open && (/^handful /.test(stuff(what).one) || stuff(what).kg < 0.02)
/** The wood stack holds wood, and all the rest falls down between it. */
export const staysIn = (b: Built, what: string) => !b.store || isWood(what)
export const hangsOn = (b: Built) => !!keeper(b)?.hangs
/** Does it carry what hangs under a roof? */
export const isUnder = (b: Built) => !!keeper(b)?.under
/** "on the shelf", "in the box", "under the roof". name: what he calls it. built: when the roof can be gone, for then only the sticks or the beams are there. */
export const inOn = (b: Built, name: string, built?: Built[]) => (isUnder(b) ? (built && !homesOf(built).some(h => h.id === b.site && roofed(h)) ? `on the ${b.what === 'beams' ? 'beams' : 'sticks'}` : 'under the roof') : `${keeper(b)?.on ? 'on' : 'in'} the ${name}${isPegs(b) ? ` in the ${b.pegs!.side} wall` : ''}`)

/** The home with a roof in which a line hangs. Without one it has nothing to hang from. */
export const roofOver = (built: Built[], p: { x: number; z: number }, d = 0): Home | undefined => homesOf(built).find(h => within(h, p.x, p.z, d) && roofed(h))

/** What he can lay over a basket so that the rain runs off. */
export const isLid = (what: string) => ['fern', 'leaves', 'bark'].includes(what)
const LETS_IN = 0.2 // of the rain, through such a lid
const lidded = (h: Partial<Heap>) => grows('sense') && h.into === 'basket' && Object.keys(h.has ?? {}).some(isLid) && Object.keys(h.has ?? {}).some(k => k !== 'basket' && !isLid(k))

const SAFE: Place = { dry: 1, cool: 0, high: 0, closed: 1, rain: 0 }
/** The four qualities of the place where a heap is. What was in a thing that is gone lies on the open ground. */
export function placeAt(built: Built[], h: Pick<Heap, 'x' | 'z' | 'in' | 'into'> & Partial<Heap>): Place {
  const b = builtBy(built, h.in || undefined), k = b && keeper(b)
  if (!b) { const closed = VESSELS[vesselOf(h) ?? '']?.closed ?? 0, rain = exposure(built, h.x, h.z).rain * (1 - closed) * (lidded(h) ? LETS_IN : 1); return { dry: 1 - rain, cool: 0, high: 0, closed, rain } }
  if (!k) return SAFE
  const closed = k.closed ?? 0, rain = closed >= 1 ? 0 : exposure(built, b.x, b.z).rain * (b.store ? rainIn(b) : 1 - closed)
  return { dry: 1 - rain, cool: k.cool ?? 0, high: k.high ?? 0, closed, rain, ...(k.under && { under: true as const }) }
}
/** Which animal comes to what is there. The fox takes only what lies low and open. A mouse climbs up to a shelf, but not to what hangs, and it goes in where the fox does not. */
export const reaches = (who: 'fox' | 'mouse', p: Place) => (who === 'fox' ? p.high < 0.5 && p.closed < 0.3 : p.high < 0.8 && p.closed < 0.5)
/** How much of the time counts for food there. air: the same for the cold of the air. What lies up from the ground or is closed in keeps two times as long. */
export const ages = (p: Place, air: number) => (p.closed >= 0.5 || p.high >= 0.5 ? 0.5 : 1 - 0.5 * p.closed) * (p.cool ? Math.min(air, 1 - 0.65 * p.cool) : air)

// ---- drying by itself

/** Hours of sun and wind until it is hard and dry. */
const DRIES: Record<string, number> = { herbs: 6, mushrooms: 7, fish: 9, berries: 10, fruit: 12 }
export const driesUp = (what: string) => what in DRIES
export const isDried = (what: string) => what.startsWith('dried ')
/** The air round what hangs. wet: how much it rains. sun: is it day. fire: how near one is. air: degrees. wind: 0 to 1. */
export type Air = { wet: number; sun: boolean; fire: number; air: number; wind: number }
/** How much of an hour in good sun and wind this hour is. Rain on it and the damp air of the night do nothing for it. Under a roof there is only the wind, and when it rains round his shelter the air there is damp. */
export const dryness = (p: Place, a: Air) => (a.wet * p.rain > 0.05 ? 0 : (a.sun ? (0.55 + 0.3 * p.rain + 0.3 * a.wind) * (a.air < 3 ? 0.4 : 1) * (p.under ? 1 - 0.45 * a.wet : 1) : 0) + 0.9 * a.fire)
/** Some hours on the rack or the line, after it got older: what is dry now becomes dried food. done: what became dry in this time. */
export function dried(has: Goods, h: number, good: number, done: string[]): Goods {
  if (!Object.keys(has).some(driesUp)) return has
  let out: Goods = {}
  for (const [k, b] of Object.entries(has)) {
    const air = driesUp(k) ? (b.air ?? 0) + (b.wet > 0.3 ? 0 : (h * good) / DRIES[k]!) : 0 // the water of the rain goes first
    if (air >= 1) { done.push(k); out = joined(out, `dried ${k}`, { n: b.n, old: 0, wet: b.wet }) }
    else out = joined(out, k, air ? { ...b, air } : b)
  }
  return out
}
/** More of the same comes to what is there. */
export function joined(g: Goods, what: string, b: Batch): Goods {
  const a = g[what]
  if (!a) return { ...g, [what]: b }
  const n = a.n + b.n, mid = (x = 0, y = 0) => (x * a.n + y * b.n) / n, air = mid(a.air, b.air)
  return { ...g, [what]: { n, old: mid(a.old, b.old), wet: mid(a.wet, b.wet), ...(air && { air }) } }
}

// ---- his food at home

export const AT_HOME = 6 // metres: what lies so near to a home belongs to it
type At = { x: number; z: number }
const off = (a: At, b: At) => Math.hypot(a.x - b.x, a.z - b.z)
export const atHome = (p: At, h: Home) => off(p, h) < AT_HOME
/** The home that he means: one with a roof before one without, then the nearest. */
export const homeOf = (s: At & { built: Built[] }): Home | undefined => [...homesOf(s.built)].sort((a, b) => Number(roofed(b)) - Number(roofed(a)) || off(a, s) - off(b, s))[0]
/** That home, and each other one with a roof. What is in one of them does not lie outside. */
export const homesWith = (s: At & { built: Built[] }, home = homeOf(s)): Home[] => (home ? [home, ...homesOf(s.built).filter(h => h !== home && roofed(h)).sort((a, b) => off(a, s) - off(b, s))] : [])
const foods = (g: Goods) => Object.entries(g).some(([k, b]) => stuff(k)?.food && b.n > 0)
/** His heaps. all: as he last saw them. Not what swam into a trap or what the water or a hand laid somewhere: he cannot know that. */
export function hisHeaps(s: { built: Built[]; heaps: Heap[]; hand?: { signs: { kind: string; of: string }[] } | undefined }, all: readonly Heap[] = s.heaps): Heap[] {
  const traps = new Set(s.built.filter(b => b.what === 'fish trap').map(b => b.id)), strange = new Set(s.hand?.signs.filter(g => g.kind === 'here').map(g => g.of))
  return all.filter(h => !(h.in && traps.has(h.in)) && !h.id.startsWith('w') && !strange.has(h.id))
}
/** The ones with food in them. */
export const foodHeaps = (s: Parameters<typeof hisHeaps>[0], all?: readonly Heap[]): Heap[] => hisHeaps(s, all).filter(h => foods(h.has))
/** The food of each of his homes, his main one first. The line about his food and the sign about his store both count here, so they cannot say two things. */
export const larders = (s: At & { built: Built[] }, all: readonly Heap[], homes = homesWith(s)): { h: Home; heaps: Heap[] }[] => homes.map(h => ({ h, heaps: all.filter(o => homes.find(h => atHome(o, h)) === h) }))

/** The thing is gone: what was in it or on it lies on the ground there. */
export const spilled = (heaps: Heap[], id: string): Heap[] => heaps.map(h => { if (h.in !== id) return h; const { in: _, ...rest } = h; return rest })

/** Can it hang on a rack or a line? Food that dries, what is soft or bends, and small tools. Stones, wood and small loose things fall down. */
export function hangs(what: string): boolean {
  const s = stuff(what)
  return driesUp(what) || isDried(what) || what === 'basket' || !!s.cloth || (!s.food && !s.hard && !s.sticky && !(s.stiff && s.stiff > 0.5) && ((s.bend ?? 0) >= 0.4 || (s.leafy ?? 0) >= 0.4)) || ['stone axe', 'digging stick', 'spear'].includes(what) || /blanket|cloak/.test(what)
}
/** What is in the basket or the pot that stands there, without the basket or the pot itself. */
export const inside = (h: Heap): Goods => { const v = vesselOf(h); if (!v) return h.has; const { [v]: own, ...rest } = h.has; return own!.n > 1 ? { ...rest, [v]: { ...own!, n: own!.n - 1 } } : rest }

/** How dry it is, for who sees or feels it. Empty for what does not dry. */
export function dampOf(what: string, b: Batch, on: boolean): string {
  if (isDried(what)) return b.wet > 0.3 ? 'wet on the outside' : 'hard and dry'
  if (!driesUp(what)) return ''
  const air = b.air ?? 0
  return b.wet > 0.3 ? 'wet' : air >= 0.75 ? 'almost dry' : air >= 0.3 ? 'still damp' : on ? 'still fresh and wet inside' : ''
}
