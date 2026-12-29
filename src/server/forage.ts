/**
 * How he looks for food, as an animal does: what he comes upon on his way, where he last saw food, which places he has emptied and since when, how much of the land he has not seen, and how each food filled him.
 * Facts that he saw or felt himself, never what grows where he has not been. It reads, and changes nothing. Only with "sense".
 */
import { DAY, dayNumber } from '../shared/clock.ts'
import { list, plainOf, stuff, STUFF } from '../shared/craft.ts'
import { blocked, canReach, type Pt } from '../shared/land.ts'
import { walkable, type Goods } from '../shared/made.ts'
import { amountAt, FOODS, KINDS, sourcesNear, type Material, type Source } from '../shared/nature.ts'
import { clearness, knownSources, sees } from '../shared/seen.ts'
import { needs, type State } from '../shared/state.ts'
import { homeOf } from '../shared/store.ts'
import type { Fact } from './part.ts'
import { howFar, sideOf } from './sights.ts'
import { AGO } from './today.ts'

/** Metres: so far he goes in one walk without "sense" and with it, and so many pieces of the bank in one walk along the water. Only on a walk that is longer than the short one new food stops him: a short one has a goal of its own. */
export const SHORT_WALK = 20, FAR_WALK = 60, PIECES = 3
const WALKS_WIDE = 1.9 // so far he looks to each side on a walk, as looked() in seen.ts
const HUNGRY = 55, EYE = 1.42 * Math.max(...FOODS.map(k => KINDS[k].far)), HANDS = 1 // the level from which he feels hunger, as EDGES.food in need.ts; metres; the food at his feet is no find
const LOOKS_GOOD: readonly Material[] = ['fruit', 'berries', 'nuts'] // what anybody takes for food. All else he must have eaten first
const RING = [25, 70] as const, ENOUGH = 6, LITTLE = 1 / 4, PROBE = 35, ONE_START = 15, LEASH = 120 // metres round him, from so many things on the land there says something, from which share on he knows it, how far out he must be able to go there and to have gone, so near two walks begin at one spot, and so far from his home no empty side comes to his mind
/** The sides that sideOf() speaks of: where the middle of each lies from where he is turned. */
const SIDES = [0, Math.PI / 2, -Math.PI / 2, Math.PI], TURNS = [0, 0.3, -0.3]

const far = (s: { x: number; z: number }, [x, z]: Pt) => Math.hypot(x - s.x, z - s.z), dried = (k: string) => k.replace(/^(dried|cooked) /, '')
/** He ate it and was well. Of a food that only made him ill, he knows no more than that. */
const ate = (s: State, k: string) => !!s.known[`well ${k}`] || (s.known[`ate ${k}`] ?? -Infinity) > (s.known[`ill ${k}`] ?? -Infinity)
const isFood = (s: State, k: Material) => FOODS.includes(k) && (LOOKS_GOOD.includes(k) || ate(s, k))
const where = (s: State, at: Pt) => { const d = far(s, at); return `${d < 12 ? howFar(d) : d < 25 ? 'some way off' : 'far from here'}, ${sideOf(s, ...at)}` }

/** New food comes in sight on this way, and he is hungry: the way until there, and he turns to it. undefined: nothing new, or he does not look for it. */
export function untilFood(s: State, path: Pt[], now: number): Pt[] | undefined {
  if (needs(s, now).food >= HUNGRY) return
  const clear = clearness(now, s), land = walkable(s.built)
  for (let i = 1, gone = 0; i < path.length; i++) {
    const [a, b] = [path[i - 1]!, path[i]!], long = Math.hypot(b[0] - a[0], b[1] - a[1]), heading = Math.atan2(b[0] - a[0], b[1] - a[1])
    for (let k = 1, n = Math.ceil(long); k <= n; k++) {
      const p: Pt = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], me = { x: p[0], z: p[1], heading, wide: WALKS_WIDE }
      if (gone + (long * k) / n <= HANDS) continue
      for (const o of sourcesNear(p, EYE)) {
        const most = KINDS[o.what].far
        if (!isFood(s, o.what) || s.seen.things[o.id] || far(me, o.at) > most || !amountAt(o, s.taken, now, s) || !sees(me, o.at, 0.4, most, clear)) continue
        const d = far(me, o.at) || 1, e: Pt = [p[0] + ((o.at[0] - p[0]) / d) * 0.05, p[1] + ((o.at[1] - p[1]) / d) * 0.05], to = land.blocked(...e) ? p : e, turned = to === e ? Math.atan2(o.at[0] - p[0], o.at[1] - p[1]) : heading
        if (sees({ x: to[0], z: to[1], heading: turned, wide: 1 }, o.at, 0.4, most, clear)) return [...path.slice(0, i), p, ...(to === e ? [e] : [])]
      }
    }
    gone += long
  }
}
/** Food that he has seen and did not know of. "again": he knew the place, and it was empty. */
export type Finds = Record<string, 'new' | 'again'>
/** What came in sight since then. before: the things that he knew at the start of the walk. */
export const findsOf = (s: State, before: State['seen']['things']): Finds => Object.fromEntries(knownSources(s).filter(o => isFood(s, o.what) && s.seen.things[o.id]! > 0 && !before[o.id]).map(o => [o.id, before[o.id] === undefined ? 'new' as const : 'again' as const]))
/** The words for it, from where he is when he hears them. */
export function cameUpon(s: State, finds: Finds): string | undefined {
  const all = knownSources(s).filter(o => finds[o.id] && s.seen.things[o.id]! > 0).sort((a, b) => far(s, a.at) - far(s, b.at)), kinds = all.filter((o, i) => all.findIndex(p => p.what === o.what) === i)
  return kinds.length ? `On the way you came upon ${list(kinds.slice(0, 3).map(o => `${plainOf(o.what)}${finds[o.id] === 'again' ? ' that grew again' : ''} (${where(s, o.at)})`))}.` : undefined
}

/** A long walk that he began, and to which side of the world. */
export type Tried = { x: number; z: number; to: number }
/** Where his feet have been: the cells of trails.ts. */
export type Worn = Readonly<Record<string, number>>
let had: { key: string; things: State['seen']['things']; at: Pt | undefined } | undefined
/** A spot on the side of him where he has seen the least of the land. Only a side where he can go, and none where he has gone already: then he knows what is there, or that he does not get there. */
function unseen(s: State, now: number, worn: Worn, tried: readonly Tried[]): Pt | undefined {
  const key = `${s.x} ${s.z} ${s.heading.toFixed(2)} ${Math.floor((8 * now) / DAY)} ${Object.keys(worn).length} ${tried.length} ${tried.at(-1)?.x} ${tried.at(-1)?.to} ${homeOf(s)?.id}`
  if (had?.things === s.seen.things && had.key === key) return had.at
  const sides = SIDES.map(turn => ({ turn: s.heading + turn, says: '', all: 0, seen: 0, gone: false })), at = (a: number): Pt => [s.x + Math.sin(a) * PROBE, s.z + Math.cos(a) * PROBE]
  for (const o of sides) o.says = sideOf(s, ...at(o.turn))
  const of = ([x, z]: Pt) => { const says = sideOf(s, x, z); return sides.find(o => o.says === says)! }
  for (const o of sourcesNear([s.x, s.z], RING[1])) if (far(s, o.at) > RING[0] && amountAt(o, s.taken, now, s) > 0) { const side = of(o.at); side.all++; if (s.seen.things[o.id] !== undefined) side.seen++ }
  for (const k in worn) { const [i, j] = k.split(',') as [string, string], p: Pt = [Number(i) + 0.5, Number(j) + 0.5], d = far(s, p); if (d >= PROBE && d <= RING[1]) of(p).gone = true }
  for (const o of tried) if (far(s, [o.x, o.z]) < ONE_START) of(at(o.to)).gone = true
  const can = canReach([s.x, s.z], walkable(s.built)), home = homeOf(s), back = home ? far(s, [home.x, home.z]) : 0
  const near = (p: Pt) => !home || far(home, p) <= Math.max(LEASH, back) // from further away only what brings him nearer to it
  const free = (turn: number) => TURNS.map(t => at(turn + t)).find(p => near(p) && !blocked(...p) && can(p))
  const best = sides.filter(o => !o.gone && o.all >= ENOUGH && o.seen <= LITTLE * o.all).sort((a, b) => a.seen / a.all - b.seen / b.all).map(o => free(o.turn)).find(Boolean)
  had = { key, things: s.seen.things, at: best }
  return best
}
const nearest = (s: State, all: Source[]) => all.reduce((a, b) => (far(s, b.at) < far(s, a.at) ? b : a))
/** Where he knows of food, what he emptied and since when, and where he has seen little. others: an animal took it, and not he. told: a line of this moment that names food already. */
export function knowsFood(s: State, now: number, { others = () => false, worn = {}, tried = [], told = '' }: { others?: (id: string, at: number) => boolean; worn?: Worn; tried?: readonly Tried[]; told?: string } = {}): string | undefined {
  const all = knownSources(s).filter(o => isFood(s, o.what)), kinds = [...new Set(all.map(o => o.what))].sort((a, b) => stuff(b).food! - stuff(a).food!), of = (k: Material, some: boolean) => all.filter(o => o.what === k && s.seen.things[o.id]! > 0 === some)
  const there = kinds.flatMap(k => { const some = of(k, true); return some.length && !told.toLowerCase().includes(plainOf(k)) ? [`${plainOf(k)} ${k === 'fish' ? '' : 'that grow '}${where(s, nearest(s, some).at)}`] : [] }).slice(0, 2)
  const bare = kinds.flatMap(k => { if (k === 'fish') return []; const none = of(k, false).filter(o => s.taken[o.id] && !others(o.id, s.taken[o.id]!.at)); return of(k, true).length || !none.length ? [] : [{ k, o: none.reduce((a, b) => (s.taken[b.id]!.at < s.taken[a.id]!.at ? b : a)), n: none.length }] })[0]
  const out = [there.length && `You know of ${there.join(', and of ')}.`], land = unseen(s, now, worn, tried)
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
const AS_MUCH = [[0.35, 'far less than one'], [0.75, 'less than one'], [1.5, 'about as much as one'], [2.6, 'about as much as two']] as const
/** What a store of small food, such as herbs, is worth against the best that he ate: "All the herbs here together fill you less than one cooked fish." goods: what is beside him and in his paws. Once until it is another word. */
export function worthOf(s: State, goods: readonly Goods[]): Fact[] {
  const best = Object.keys(STUFF).filter(k => (stuff(k).food ?? 0) >= FILLS[1][0] && /^(cooked )?(fish|roots|carrots|fruit)$/.test(k) && ate(s, k)).sort((a, b) => stuff(b).food! - stuff(a).food!)[0]
  if (!best) return []
  return [...new Set(goods.flatMap(g => Object.keys(g)).map(dried))].filter(k => stuff(k).food && stuff(k).food! < FILLS[1][0] && (ate(s, k) || ate(s, `dried ${k}`))).flatMap(k => {
    const all = goods.flatMap(g => [k, `dried ${k}`].flatMap(o => (g[o] ? [{ n: g[o].n, food: g[o].n * stuff(o).food! }] : []))), n = all.reduce((a, o) => a + o.n, 0), part = all.reduce((a, o) => a + o.food, 0) / stuff(best).food!, says = AS_MUCH.find(([most]) => part < most)?.[1]
    return n < 3 || !says ? [] : [{ key: `worth ${k} ${says} ${best}`, text: `All the ${plainOf(k).replace(/^(bunches|handfuls) of /, '')} here together fill you ${says} ${says.endsWith('two') && best !== 'fish' && best !== 'cooked fish' ? stuff(best).many : stuff(best).one}.`, weight: 0.45, again: 4 * 24 }]
  })
}
