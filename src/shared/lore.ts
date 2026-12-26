/** What he knows of places: where each kind of stuff grew or lay when he saw or took it, and what this season does not give. Only with "lore". */
import { waterAlong, type Way } from './bank.ts'
import { plainOf, stuffIn } from './craft.ts'
import type { Pt } from './land.ts'
import { beforeSeason, inSeason, type Material } from './nature.ts'
import { seasonOf } from './seasons.ts'
import type { Known } from './seen.ts'
import type { State } from './state.ts'

/** n: how often. none: when he last saw it, nothing of this kind was left there. All of it is what he saw himself, and not how the land is today. */
export type Spot = { x: number; z: number; at: number; n: number; by: 'took' | 'saw'; none?: true }
/** By the key of the stuff. day: the day on which he last heard of a place. heard: how often he heard the same of the same place. */
export type LoreFile = { v: 1; spots: Record<string, Spot[]>; day?: number; heard?: Record<string, number> }
/** So many spots of one kind, so many kinds, and so many places that he heard of. */
export const MOST_SPOTS = 4, MOST_KINDS = 60, MOST_HEARD = 240
/** Metres: two spots nearer than this are one. */
export const ONE_SPOT = 6

const off = (p: { x: number; z: number }, [x, z]: Pt) => Math.hypot(p.x - x, p.z - z)
/** Where it goes in its list: what he took before what he only saw, and then the newest. The last ones are let go. */
const first = (a: Spot, b: Spot) => Number(b.by === 'took') - Number(a.by === 'took') || b.at - a.at
/** He took or saw this kind there. The same time again counts once. The same list comes back when that says nothing new. */
export function keepSpot(spots: Record<string, Spot[]>, what: string, p: Spot, again = 0): Record<string, Spot[]> {
  const all = spots[what] ?? [], had = all.filter(o => off(o, [p.x, p.z]) < ONE_SPOT).sort((a, b) => off(a, [p.x, p.z]) - off(b, [p.x, p.z]))[0]
  let next: Spot[]
  if (!had) next = [...all, p]
  else if (p.by === 'took' && had.by === 'saw') next = all.map(o => (o === had ? { ...p, ...(had.none && p.none === undefined && { none: true as const }) } : o))
  else if (p.by !== had.by || p.at <= had.at + again) return spots
  else next = all.map(o => (o === had ? { ...had, at: p.at, n: had.n + 1 } : o))
  next = next.sort(first).slice(0, MOST_SPOTS)
  if (!had && !next.includes(p)) return spots
  const out = { ...spots, [what]: next }, kinds = Object.entries(out)
  return kinds.length > MOST_KINDS ? Object.fromEntries(kinds.sort((a, b) => first(a[1][0]!, b[1][0]!)).slice(0, MOST_KINDS)) : out
}

// ---- where that is, in words

const nameOf = (k: Known) => k.name ?? k.what, own = (name: string) => /^\p{Lu}/u.test(name)
/** "the ford", "a pool" when he knows two of them, "Quiet Bend". */
function called(k: Known, all: Known[]): string {
  const name = nameOf(k)
  return own(name) ? name : all.filter(o => nameOf(o) === name).length < 2 ? `the ${name}` : /(?:[^s]s|grass)$/.test(name) ? `some ${name}` : `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`
}
// A stream or a river is long, and "down the stream from the stream" says nothing. So only a ford, or a place at it with a name of its own.
const RUNNING = new Set<string>(['ford', 'river', 'stream']), POINT = (k: Known) => k.what === 'ford' || own(nameOf(k)), FURTHEST = 90, BESIDE = 4 // metres from one to the other, and from the middle of the water to the spot
/** Is the spot up or down the running water from this place? undefined: not at this water, or too far to say. */
function alongFrom(k: Known, p: Pt): Way | undefined {
  if (Math.hypot(k.spot[0] - p[0], k.spot[1] - p[1]) > FURTHEST) return
  const wide = (q: Pt) => Math.hypot(q[0] - p[0], q[1] - p[1])
  if (wide(k.spot) < ONE_SPOT) return
  for (const d of [1, -1] as Way[]) for (let at = k.spot, gone = 0; gone < FURTHEST;) {
    const on = waterAlong({ at, stand: at, way: [0, 0] }, d), end = on.at(-1)
    if (on.some(q => wide(q) < BESIDE)) return d
    if (!end || Math.hypot(end[0] - at[0], end[1] - at[1]) < 6) break
    gone += Math.hypot(end[0] - at[0], end[1] - at[1]); at = end
  }
}
/** "at the pool, down the stream from the ford": from the nearest place that he knows (seen.places) and the way from it. Never a number. Empty when he knows no place. what: a place with the name of the stuff itself says nothing. */
export function whereWords(p: Pick<Spot, 'x' | 'z'>, s: State, what?: string): string {
  const at: Pt = [p.x, p.z], all = Object.values(s.seen.places), far = (k: Known) => Math.min(off(p, k.spot), off(p, k.stand)), near = all.filter(k => !what || nameOf(k) !== plainOf(what)).sort((a, b) => far(a) - far(b)), k = near[0]
  if (!k) return ''
  const d = far(k), says = `${d < ONE_SPOT ? 'at' : d < 25 ? 'near' : d < 70 ? 'some way from' : 'far from'} ${called(k, all)}`
  for (const o of near.filter(o => RUNNING.has(o.what) && POINT(o)).slice(0, 2)) { const way = alongFrom(o, at); if (way) return `${says}, ${way > 0 ? 'down' : 'up'} the stream from ${o === k ? 'it' : called(o, all)}` }
  return says
}
const GREW = new Set(['fern', 'grass', 'reed', 'vine', 'fruit', 'berries', 'nuts', 'roots', 'mushrooms', 'herbs', 'seeds'])
const were = (name: string) => (/(?:[^s]s)$/.test(name) ? 'were' : 'was')
/** What a walk to a spot goes to: "the place where the reeds were". It does not say that they are there today. */
export const wasThere = (what: string): string => `the place where the ${plainOf(what)} ${were(plainOf(what))}`
/** What he knows of this spot, in one sentence or two. It is about the time when he saw it, so it stays true when the land is another one since then. where: false leaves the place out. */
export function spotSays(what: string, p: Spot, s: State, where = true): string | undefined {
  const name = plainOf(what), did = GREW.has(what) ? 'grew' : what === 'fish' ? 'swam' : what === 'resin' ? were(name) : 'lay', w = where ? whereWords(p, s, what) : ''
  if (p.none) return `You know where ${name} ${did}${w && `, ${w}`}. When you last looked, no ${name} ${were(name)} left there.`
  if (p.by === 'took') return `You know where ${name} ${did} when you last were there${w && `, ${w}`}.`
  return w ? `You saw ${name} ${w}.` : undefined
}

// ---- what the season does not give

/** The words for what is there for a part of the year only, and what is true of it in the rest of the year. "yet" comes after it when its time comes later in this year. */
const PART: Partial<Record<Material, [word: RegExp, says: string]>> = {
  nuts: [/(?<!dried |cooked )\bnuts?\b/, 'no nuts hang on the trees'],
  berries: [/(?<!dried |cooked )\b(?:berries|berry(?! bush))\b/, 'no berries hang on the bushes'],
  fruit: [/(?<!dried |cooked )\bfruits?\b/, 'no fruit hangs on the trees'],
  roots: [/(?<!dried |cooked |trees? |tree's )\broots?\b(?! of)/, 'what is left of the wild roots is brown and soft'],
  mushrooms: [/(?<!dried |cooked )\bmushrooms?\b/, 'no mushrooms grow'],
  herbs: [/(?<!dried |cooked )\bherbs?\b/, 'no herbs grow'],
  seeds: [/\bseeds?\b/, 'the wild plants carry no seeds'],
}
/** All kinds with a season of their own that this text names. */
export const allNamed = (text: string): Material[] => (Object.entries(PART) as [Material, [RegExp, string]][]).filter(([, [word]]) => word.test(text.toLowerCase())).map(([k]) => k)
const GETS = /\b(?:find|look\b.*\bfor|search\w*|gather|pick|collect|fetch|get|gets|bring|harvest|eat|follow)\b/, WORK = /\b(?:build\w*|mak(?:e|ing)|weav\w*|carv\w*|dig\w*|clear|water|plant\w*|prepar\w*|clean|draw|ask|learn|remember|climb|cook|dry|stor\w*|keep (?!watch|an eye|my|still|quiet)\w*|holes?|places? (?:for|to)|fire)\b/
const KINDS = '(?:nuts?|berr(?:y|ies)|fruits?|roots?|mushrooms?|herbs?|seeds?)', ASIDE = new RegExp(`\\b(?:no|not|without|beside|about|than|for the|near) (?:the |any |only )?${KINDS}\\b|\\b${KINDS} (?:trees?|bush(?:es)?|ground|grew)\\b`)
/** Is this step only about finding or eating the kinds with a season that it names? Other stuff, other work, or a kind that is named beside it: no. */
export function onlyGets(text: string): boolean {
  const t = text.toLowerCase(), own = new Set<string>(allNamed(t))
  return GETS.test(t) && !WORK.test(t) && !ASIDE.test(t) && !(t.match(/[a-z]+/g) ?? []).some(w => { const k = stuffIn(w); return k && !own.has(k) })
}
/** All kinds that this text names and that the land does not give at this time of the year, as they stand in it. */
export function allNotNow(text: string, s: State, now: number): Material[] {
  const t = text.toLowerCase()
  return (Object.entries(PART) as [Material, [RegExp, string]][]).map(([k, [word]]) => ({ k, at: t.search(word) })).filter(o => o.at >= 0 && !inSeason(o.k, now, s)).sort((a, b) => a.at - b.at).map(o => o.k)
}
/** The stuff that this text names and that the land does not give in this season. */
export const notNow = (text: string, s: State, now: number): string | undefined => allNotNow(text, s, now)[0]
/** "It is spring, and no nuts hang on the trees yet." Only for kinds of notNow(). */
export function seasonSays(kinds: Material[], s: State, now: number): string {
  const [one, ...more] = kinds.map(k => `${PART[k]![1]}${beforeSeason(k, now, s) ? ' yet' : ''}.`)
  return [`It is ${seasonOf(now, s)}, and ${one}`, ...more.map(t => t[0]!.toUpperCase() + t.slice(1))].join(' ')
}
