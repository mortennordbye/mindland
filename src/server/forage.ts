/**
 * How he looks for food, as an animal does: what he comes upon on his way, where he last saw food, which places he has emptied and since when, how much of the land he has not seen, and how each food filled him.
 * Facts that he saw or felt himself, never what grows where he has not been. It reads, and changes nothing. Only with "sense".
 */
import { DAY, dayNumber } from '../shared/clock.ts'
import { list, plainOf, stuff } from '../shared/craft.ts'
import { blocked, canReach, type Pt } from '../shared/land.ts'
import { walkable } from '../shared/made.ts'
import { amountAt, FOODS, KINDS, sourcesNear, type Material, type Source } from '../shared/nature.ts'
import { clearness, knownSources, sees } from '../shared/seen.ts'
import { needs, type State } from '../shared/state.ts'
import { howFar, sideOf } from './sights.ts'
import { AGO } from './today.ts'

/** Metres: so far he goes in one walk without "sense" and with it, and so many pieces of the bank in one walk along the water. Only on a walk that is longer than the short one new food stops him: a short one has a goal of its own. */
export const SHORT_WALK = 20, FAR_WALK = 60, PIECES = 3
const HUNGRY = 55, EYE = 1.42 * Math.max(...FOODS.map(k => KINDS[k].far)), HANDS = 1 // the level from which he feels hunger, as EDGES.food in need.ts; metres; the food at his feet is no find
const LOOKS_GOOD: readonly Material[] = ['fruit', 'berries', 'nuts'] // what anybody takes for food. All else he must have eaten first
const RING = [25, 70] as const, WAYS = 8, ENOUGH = 6, LITTLE = 1 / 4, PROBE = 35 // metres round him, the sides that he looks to, and from which share on he knows the land there

const far = (s: { x: number; z: number }, [x, z]: Pt) => Math.hypot(x - s.x, z - s.z), dried = (k: string) => k.replace(/^(dried|cooked) /, '')
const ate = (s: State, k: string) => !!(s.known[`well ${k}`] || s.known[`ill ${k}`] || s.known[`ate ${k}`])
const isFood = (s: State, k: Material) => FOODS.includes(k) && (LOOKS_GOOD.includes(k) || ate(s, k))
const where = (s: State, at: Pt) => { const d = far(s, at); return `${d < 12 ? howFar(d) : d < 25 ? 'some way off' : 'far from here'}, ${sideOf(s, ...at)}` }

/** Food that he did not know of comes in sight on this way, and he is hungry: the way until there. undefined: nothing new, or he does not look for it. */
export function untilFood(s: State, path: Pt[], now: number): Pt[] | undefined {
  if (needs(s, now).food >= HUNGRY) return
  const clear = clearness(now, s)
  for (let i = 1, gone = 0; i < path.length; i++) {
    const [a, b] = [path[i - 1]!, path[i]!], long = Math.hypot(b[0] - a[0], b[1] - a[1]), heading = Math.atan2(b[0] - a[0], b[1] - a[1])
    for (let k = 1, n = Math.ceil(long); k <= n; k++) {
      const p: Pt = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], me = { x: p[0], z: p[1], heading, wide: 1 }
      if (gone + (long * k) / n > HANDS && sourcesNear(p, EYE).some(o => isFood(s, o.what) && !s.seen.things[o.id] && far(me, o.at) <= KINDS[o.what].far && amountAt(o, s.taken, now, s) > 0 && sees(me, o.at, 0.4, KINDS[o.what].far, clear))) return [...path.slice(0, i), p]
    }
    gone += long
  }
}
/** What he came upon since then. before: the things that he knew at the start of the walk. */
export function cameUpon(s: State, before: State['seen']['things']): string | undefined {
  const found = knownSources(s).filter(o => isFood(s, o.what) && s.seen.things[o.id]! > 0 && !before[o.id]).sort((a, b) => far(s, a.at) - far(s, b.at)), kinds = found.filter((o, i) => found.findIndex(p => p.what === o.what) === i)
  return kinds.length ? `On the way you came upon ${list(kinds.slice(0, 3).map(o => `${plainOf(o.what)} (${where(s, o.at)})`))}.` : undefined
}

let had: { things: State['seen']['things']; x: number; z: number; now: number; at: Pt | undefined } | undefined
/** The middle of the side of the land round him of which he has seen the least. Only a side where he can walk, and none when he knows them all. */
function unseen(s: State, now: number): Pt | undefined {
  if (had?.things === s.seen.things && had.x === s.x && had.z === s.z && Math.abs(now - had.now) < DAY / 8) return had.at
  const all = sourcesNear([s.x, s.z], RING[1]).filter(o => far(s, o.at) > RING[0] && amountAt(o, s.taken, now, s) > 0), can = canReach([s.x, s.z], walkable(s.built)), sides = Array.from({ length: WAYS }, () => ({ all: 0, seen: 0 }))
  for (const o of all) { const side = sides[(Math.round((Math.atan2(o.at[0] - s.x, o.at[1] - s.z) / (2 * Math.PI)) * WAYS) + WAYS) % WAYS]!; side.all++; if (s.seen.things[o.id] !== undefined) side.seen++ }
  const [best] = sides.map((o, i) => ({ share: o.seen / o.all, all: o.all, at: [s.x + Math.sin((i * 2 * Math.PI) / WAYS) * PROBE, s.z + Math.cos((i * 2 * Math.PI) / WAYS) * PROBE] as Pt })).filter(o => o.all >= ENOUGH && o.share <= LITTLE && !blocked(...o.at) && can(o.at)).sort((a, b) => a.share - b.share)
  had = { things: s.seen.things, x: s.x, z: s.z, now, at: best?.at }
  return best?.at
}
const nearest = (s: State, all: Source[]) => all.reduce((a, b) => (far(s, b.at) < far(s, a.at) ? b : a))
/** Where he last saw food, what he emptied and since when, and where he has seen little. others: an animal took it, and not he. */
export function knowsFood(s: State, now: number, others: (id: string, at: number) => boolean = () => false): string | undefined {
  const all = knownSources(s).filter(o => isFood(s, o.what)), kinds = [...new Set(all.map(o => o.what))].sort((a, b) => stuff(b).food! - stuff(a).food!), of = (k: Material, some: boolean) => all.filter(o => o.what === k && s.seen.things[o.id]! > 0 === some)
  const there = kinds.flatMap(k => { const some = of(k, true); return some.length ? [`${plainOf(k)} ${where(s, nearest(s, some).at)}`] : [] }).slice(0, 2)
  const bare = kinds.flatMap(k => { if (k === 'fish') return []; const none = of(k, false).filter(o => s.taken[o.id] && !others(o.id, s.taken[o.id]!.at)); return of(k, true).length || !none.length ? [] : [{ k, o: none.reduce((a, b) => (s.taken[b.id]!.at < s.taken[a.id]!.at ? b : a)), n: none.length }] })[0]
  const out = [there.length && `You last saw ${there.join(', and ')}.`], land = unseen(s, now)
  if (bare) out.push(`${bare.n > 1 ? `The places where you took ${plainOf(bare.k)} were` : `The place where you took ${plainOf(bare.k)} was`} empty when you last looked. ${bare.n > 1 ? `At one of them, ${where(s, bare.o.at)}, you last took some` : `It is ${where(s, bare.o.at)}, and you last took some there`} ${AGO[dayNumber(s.born, now) - dayNumber(s.born, s.taken[bare.o.id]!.at)] ?? 'many days ago'}.`)
  if (land) out.push(`You have seen little of the land further off ${sideOf(s, ...land)}.`)
  return out.filter(Boolean).join(' ') || undefined
}

const FILLS = [[12, 'fill you well'], [5, 'fill you a little'], [0, 'hardly fill you']] as const
/** How the foods that he has filled him, when they are not the same. Only what he ate. */
export function howFills(s: State, has: readonly string[]): string | undefined {
  const all = [...new Set(has.map(dried))].filter(k => ate(s, k) || ate(s, `dried ${k}`) || ate(s, `cooked ${k}`)), by = FILLS.map(([least, says], i) => ({ says, of: all.filter(k => { const f = stuff(k).food ?? 0; return f >= least && f < (FILLS[i - 1]?.[0] ?? Infinity) }) })).filter(o => o.of.length)
  if (!by.length || (by.length < 2 && by[0]!.says !== FILLS[2][1])) return
  const big = by[0]!.of[0]!, small = by.at(-1)!.of[0]!, many = by.length > 1 && stuff(big).food! >= 6 * stuff(small).food!
  const says = list(by.map(o => `${list(o.of.map(plainOf)).replace(/\b(bunches|handfuls) of /g, '')} ${o.says}`))
  return `${says[0]!.toUpperCase()}${says.slice(1)}.${many ? ` It takes many ${stuff(small).many} to feel as full as after one ${stuff(big).one}.` : ''}`
}
