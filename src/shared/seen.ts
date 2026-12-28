/** What he knows of the land. A place or a kind of thing is there for him only after he was near it or could see it. */
import { isLight, mist, moonLight, rainAt, type Since, yearAt } from './seasons.ts'
import { canReach, ground, inCave, rocksNear, treesNear, type Grid, type Place, type Pt, waterNear } from './land.ts'
import { FURTHEST, LANDMARKS, landmarksNear, standFrom, WET, type Landmark, type LandmarkName } from './landmarks.ts'
import { LOOKS as OLD } from './stories.ts'
import type { Olden } from './olden.ts'
import { amountAt, KINDS, sourcesNear, type Material, type Source } from './nature.ts'
import { openedLand, PIECE, terrain, type Terrain } from './terrain.ts'
import { depositsNear, farOf, lies, RULES, WASH, type Deposit } from './deposits.ts'
import { grows } from './grow.ts'
import { alongBank, nearestBank, waterAlong, type Bank, type Way } from './bank.ts'
import { FURTHEST_RAW, NONE } from './raws.ts'
import { washesNear } from './washed.ts'
import { FAR_OFF, farKey, inFront, knownSlopes, slopeOf, slopesNear, spotsOf } from './slopes.ts'
import { homeAt, placesOf, walkable } from './made.ts'
import { poseAt, type State } from './state.ts'

/** A natural place that he knows: when he first saw it, what and where it is, and what he calls it. */
export type Known = { at: number; what: LandmarkName; spot: Pt; stand: Pt; name?: string }
export type Seen = {
  places: Record<string, Known> // by the id of the landmark
  things: Record<string, number> // by the id of the source: how much was there when he last saw it. Also colours far away: see slopes.ts
  own: { name: string; at: Pt }[] // spots that he gave a name
  news: string[] // ids of places and of slopes that he has not been told about yet
  old?: Olden // what he did at the places with a story
}
export const freshSeen = (): Seen => ({ places: {}, things: {}, own: [], news: [] })
const known = (l: Landmark, at: number): Known => ({ at, what: l.name, spot: l.at, stand: l.stand })
/** Two of the same kind so near each other are one place for him. */
const ONE = 45
const DRANK = ':drank'
const isKnown = (places: Seen['places'], l: Landmark) => !!places[l.id] || Object.entries(places).some(([id, o]) => !id.endsWith(DRANK) && (o.what === l.name || (WET.has(o.what) && WET.has(l.name))) && Math.hypot(o.spot[0] - l.at[0], o.spot[1] - l.at[1]) < ONE)
/** For somebody who has lived here for long: he knows all that is near. */
export const allSeen = (at: Pt = openedLand().at, r = 90): Seen => ({ places: landmarksNear(...at, r).reduce<Seen['places']>((all, l) => (isKnown(all, l) ? all : { ...all, [l.id]: known(l, 0) }), {}), things: Object.fromEntries(sourcesNear(at, r).map(o => [o.id, KINDS[o.what].most])), own: [], news: [] })
export const MOST_OWN = 12
/** He remembers so many places and things. What is far from him and from where his life began goes first. */
const MOST_PLACES = 150, MOST_THINGS = 1500
/** So far from him he still knows what lies and grows where. */
export const KNOWS = 110
function forget<T>(all: Record<string, T>, most: number, s: State, stays: (v: T) => boolean = () => false): Record<string, T> {
  const list = Object.entries(all)
  if (list.length <= most) return all
  const middle = openedLand().at, off = (id: string) => { const [i, j] = id.split(':')[0]!.split(',').map(v => (Number(v) + 0.5) * PIECE); return Math.min(Math.hypot(i! - s.x, j! - s.z), Math.hypot(i! - middle[0], j! - middle[1])) }
  return Object.fromEntries(list.map(e => [stays(e[1]) ? -1 : off(e[0]), e] as const).sort((a, b) => a[0] - b[0]).slice(0, Math.floor(most * 0.9)).map(e => e[1]))
}

const EYES = 0.7, EYE = 1.42 * Math.max(...Object.values(KINDS).map(k => k.far)) // the furthest that he sees a thing on the ground
type Look = { x: number; z: number; heading: number; wide: number } // wide: how far he looks to each side, in radians
/** Does he look that way? */
function turned(me: Look, [x, z]: Pt): boolean { const a = Math.atan2(x - me.x, z - me.z) - me.heading; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) <= me.wide }
/** Can he see a thing of this height from there? far: from how many metres on a clear day. */
export function sees(me: Look, [x, z]: Pt, high: number, far: number, clearness: number): boolean {
  const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz)
  if (d < 3) return true
  if (d > far * clearness) return false
  if (!turned(me, [x, z])) return false
  const from = ground(me.x, me.z) + EYES, to = ground(x, z) + high
  for (let s = 1.5; s < d - 1; s += 1.5) if (ground(me.x + (dx * s) / d, me.z + (dz * s) / d) > from + ((to - from) * s) / d) return false // a hill
  // A trunk hides what is behind it. Between many trees he cannot see far.
  let thick = 0
  const mx = me.x + dx / 2, mz = me.z + dz / 2
  for (const [list, much] of [[treesNear(mx, mz, d / 2 + 2), 1], [rocksNear(mx, mz, d / 2 + 2), 2]] as const) for (const t of list) {
    const s = ((t.x - me.x) * dx + (t.z - me.z) * dz) / d, r = 'r' in t ? t.r : t.trunk
    if (s < 0.5 || s > d - r - 0.6) continue
    const off = Math.abs((t.x - me.x) * dz - (t.z - me.z) * dx) / d
    if (off < r * (much === 2 ? 0.8 : 0.45)) thick += high > 2.5 ? 1 : 3
    else if (off < 1.6) thick++
  }
  return thick < (high > 2.5 ? 6 : 3)
}
/** How far he sees now: 1 on a clear day, less at night, in the mist and in the rain. */
export const clearness = (now: number, life: Since) => (isLight(now, life) ? 1 : 0.25 + 0.3 * moonLight(now, life)) * (1 - 0.7 * mist(now, life)) * (1 - 0.35 * rainAt(now, life))

const CLEAR = 0.8, AGAIN = 2 // so clear it must be for a colour far away, and so many metres he goes until he looks over the land again
const lines = new WeakMap<Terrain, Map<string, { x: number; z: number; free: boolean }>>()
/** Does nothing stand between him and this slope? Two of its three spots must be free. What he found out at a spot stays until he goes on, so to stand and to turn costs nothing. */
function freeTo(d: Deposit, x: number, z: number): boolean {
  const land = terrain()
  let all = lines.get(land)
  if (!all) lines.set(land, all = new Map())
  const had = all.get(d.id)
  if (had && Math.hypot(had.x - x, had.z - z) < AGAIN) return had.free
  const me = { x, z, heading: 0, wide: Math.PI }, [a, b, c] = spotsOf(d).map(p => () => sees(me, p, 0.3, FAR_OFF + d.long, 1)) as [() => boolean, () => boolean, () => boolean], free = inFront(d, x, z) && (a() ? b() || c() : b() && c())
  all.set(d.id, { x, z, free })
  return free
}
/** Can the colour of a slope be seen from here now? Not at night, in mist, in heavy rain or under snow, and not from inside. */
const showsFar = (s: State, x: number, z: number, now: number) => isLight(now, s) && clearness(now, s) >= CLEAR && yearAt(now, s).snow < 0.3 && !inCave(x, z) && homeAt(s.built, x, z)?.kind !== 'house'
/** Does he see the colour of this slope from where he stands, when he turns to it? */
export const colourInSight = (s: State, d: Deposit, now: number): boolean => Math.hypot(d.at[0] - s.x, d.at[1] - s.z) <= FAR_OFF * clearness(now, s) && showsFar(s, s.x, s.z, now) && freeTo(d, s.x, s.z)

/** What he sees between two moments: on a walk he looks to all sides, else to where he stands turned. Nothing new gives the same object back. */
export function looked(s: State, from: number, now: number): Seen {
  const a = s.activity
  if (a.kind === 'sleep') return s.seen
  let { places, things, news } = s.seen, last: Pt | null = null
  const step = a.kind === 'walk' ? 2500 : Infinity
  for (let t = Math.max(from, now - 600_000); ; t = Math.min(now, t + step)) {
    const p = poseAt(s, t), me = { x: p.x, z: p.z, heading: p.heading, wide: p.moving ? 1.9 : 1 }
    if (!last || t === now || Math.hypot(p.x - last[0], p.z - last[1]) > 1) {
      last = [p.x, p.z]
      const clear = clearness(t, s)
      for (const n of landmarksNear(p.x, p.z, FURTHEST)) {
        if (places[n.id] || (Math.hypot(n.at[0] - p.x, n.at[1] - p.z) > n.far && Math.hypot(n.stand[0] - p.x, n.stand[1] - p.z) > 2)) continue
        if (isKnown(places, n)) continue
        if (sees(me, n.at, n.high, n.far, clear) || Math.hypot(n.stand[0] - p.x, n.stand[1] - p.z) < 2) { places = { ...places, [n.id]: known(n, t) }; news = [...news, n.id] }
      }
      for (const o of sourcesNear([p.x, p.z], EYE)) {
        const k = KINDS[o.what]
        if (Math.abs(o.at[0] - p.x) > k.far || Math.abs(o.at[1] - p.z) > k.far) continue
        const many = amountAt(o, s.taken, t, s)
        if (things[o.id] !== many && (many || things[o.id]) && sees(me, o.at, 0.4, k.far, clear)) { if (things === s.seen.things) things = { ...things }; things[o.id] = many } // an empty one that he never saw full says nothing to him
      }
      if (grows('matter')) for (const d of [...depositsNear([p.x, p.z], FURTHEST_RAW), ...washesNear([p.x, p.z], WASH.far)]) {
        const many = lies(d, s.dug ?? NONE, t)
        if (things[d.id] !== many && (many || things[d.id]) && sees(me, d.at, 0.3, farOf(d), clear)) { if (things === s.seen.things) things = { ...things }; things[d.id] = many }
      }
      if (grows('matter')) {
        const far = slopesNear(p.x, p.z).filter(d => { const off = Math.hypot(d.at[0] - p.x, d.at[1] - p.z); return things[d.id] === undefined && things[farKey(d)] === undefined && off > RULES[d.what].far && off <= FAR_OFF * clear && turned(me, d.at) })
        if (far.length && showsFar(s, p.x, p.z, t)) for (const d of far) if (freeTo(d, p.x, p.z)) { things = { ...things, [farKey(d)]: 1 }; news = [...news, farKey(d)] }
      }
    }
    if (t >= now) break
  }
  if (places === s.seen.places && things === s.seen.things) return s.seen
  places = forget(places, MOST_PLACES, s, p => !!p.name)
  return { ...s.seen, places, things: forget(things, MOST_THINGS, s), news: news.filter(n => places[n] || slopeOf(n)).slice(-12) }
}

const natural = (id: string, k: Known): Place => ({ name: k.name ?? k.what, at: k.spot, stand: k.stand, id })
const nature = (s: State): Place[] => Object.entries(s.seen.places).map(([id, k]) => natural(id, k))
/** All places that he knows, with the names that he gave them. Two may have the same name: the nearest one is the one he means. */
export const knownPlaces = (s: State): Place[] => [...placesOf(s), ...nature(s), ...s.seen.own.map(o => ({ name: o.name, at: o.at, stand: o.at })), ...knownSlopes(s.seen.things)]
const plain = (t: string) => t.trim().toLowerCase().replace(/^the /, '')
const nearest = <T extends { at: Pt }>(s: State, all: T[]): T | undefined => { const far = (p: T) => Math.hypot(p.at[0] - s.x, p.at[1] - s.z); return all.sort((a, b) => far(a) - far(b))[0] }
/** The nearest place that he knows by this name: his own name, or the plain one. */
export function placeCalled(s: State, name: string): Place | undefined {
  const n = plain(name)
  return nearest(s, knownPlaces(s).filter(p => plain(p.name) === n)) ?? nearest(s, nature(s).filter(p => s.seen.places[p.id!]!.what === n))
}
/** Water that runs. It is long, so one spot of it is not the place. */
export const RUNS: ReadonlySet<string> = new Set<LandmarkName>(['river', 'stream'])
const banks = new WeakMap<Known, { x: number; z: number; land: Grid; bank: Bank | undefined }>()
/** The bank of this water that is nearest to him now. It is looked for once from each spot. */
function bankOf(s: State, k: Known): Bank | undefined {
  const had = banks.get(k), land = walkable(s.built)
  if (had && had.land === land && had.x === s.x && had.z === s.z) return had.bank
  const bank = nearestBank([s.x, s.z], k.spot, land)
  banks.set(k, { x: s.x, z: s.z, land, bank })
  return bank
}
let seenBank: { x: number; z: number; land: Grid; bank: Bank | undefined } | undefined
/** The bank of running water in sight, also when he does not know that water yet. */
function bankInSight(s: State): Bank | undefined {
  const land = walkable(s.built)
  if (seenBank?.land !== land || seenBank.x !== s.x || seenBank.z !== s.z) seenBank = { x: s.x, z: s.z, land, bank: nearestBank([s.x, s.z], undefined, land) }
  return seenBank.bank
}
const nearer = (s: State, a: Bank | undefined, b: Bank | undefined) => { const far = (o: Bank) => Math.hypot(o.stand[0] - s.x, o.stand[1] - s.z); return a && b ? (far(b) < far(a) - 0.3 ? b : a) : a ?? b }
/** The place as it is for him from here: a stream is where its bank is nearest. A spot with a name of his own stays that spot. by: the word that he used. With the plain word he means any such water, so also one in sight that he does not know yet. */
export function from(s: State, p: Place, by?: string): Place {
  const k = p.id ? s.seen.places[p.id] : undefined, plainly = by !== undefined && !!k && plain(by) === k.what
  if (!k || !RUNS.has(k.what) || (k.name && !plainly)) return p
  const bank = plainly ? nearer(s, bankOf(s, k), bankInSight(s)) : bankOf(s, k)
  return bank ? { ...p, at: bank.at, stand: bank.stand } : p
}
/** All places that he knows, as they are for him from here. The same bank of two known pieces of one stream is there once. */
export const placesFrom = (s: State): Place[] => { const had = new Set<string>(); return knownPlaces(s).map(p => from(s, p)).filter(p => { const at = `${p.name} ${p.at}`; return !p.id || (!had.has(at) && !!had.add(at)) }) }
/** Where he stands at this place when he walks there from here. */
export const standAt = (s: State, p: Place, by?: string): Pt => { const k = p.id && s.seen.places[p.id], near = from(s, p, by); return near !== p || !k ? near.stand : standFrom([s.x, s.z], p, WET.has(k.what), walkable(s.built)) }
/** The bank of the nearest running water that he knows or sees. */
export function bankHere(s: State): Bank | undefined {
  const all = Object.values(s.seen.places).filter(k => RUNS.has(k.what)).map(k => bankOf(s, k)).filter(b => !!b), far = (b: Bank) => Math.hypot(b.stand[0] - s.x, b.stand[1] - s.z)
  return nearer(s, all.length ? all.reduce((a, b) => (far(b) < far(a) ? b : a)) : undefined, bankInSight(s))
}
/** Some way along that bank. */
export const bankAlong = (s: State, bank: Bank, way: Way): Bank | undefined => alongBank(bank, way, walkable(s.built))
/** What he has seen grow or lie at the water on the way there, and is still there. */
export function knownAlong(s: State, bank: Bank, way: Way, now: number): Material[] {
  const water = waterAlong(bank, way)
  return [...new Set(knownSources(s).filter(o => s.seen.things[o.id]! > 0 && Math.hypot(o.at[0] - bank.stand[0], o.at[1] - bank.stand[1]) > 5 && water.some(p => Math.hypot(p[0] - o.at[0], p[1] - o.at[1]) < 4) && amountAt(o, s.taken, now, s) > 0).map(o => o.what))]
}
/** The places with water that he knows, the nearest one first. */
export const knownWater = (s: State): Place[] => { const far = (p: Place) => Math.hypot(p.at[0] - s.x, p.at[1] - s.z); return nature(s).filter(p => WET.has(s.seen.places[p.id!]!.what)).sort((a, b) => far(a) - far(b)) }
/** Where he drank he finds water again, also at a small stream that is no landmark. One such place in each piece of the land. */
export function drankAt(s: State): Seen {
  const at = waterNear(s.x, s.z, 1.5), i = Math.floor(s.x / PIECE), j = Math.floor(s.z / PIECE)
  if (!at || knownWater(s).some(p => Math.hypot(p.stand[0] - s.x, p.stand[1] - s.z) < 12)) return s.seen
  const what = landmarksNear(s.x, s.z, 30).find(l => WET.has(l.name))?.name ?? 'stream'
  let id = `${i},${j}${DRANK}`
  for (let n = 2; s.seen.places[id]?.name; n++) id = `${i},${j}:${n}${DRANK}` // a spot with a name of his own stays where it is
  return { ...s.seen, places: { ...s.seen.places, [id]: { ...s.seen.places[id], at: s.body.at, what, spot: [at[0], at[1]], stand: [s.x, s.z] } } }
}
/** Is this a word for a natural place? */
export const isLandmark = (word: string) => (LANDMARKS as readonly string[]).includes(plain(word)) || plain(word) in OLD
/** What he has seen lie or grow in the land round him, also what is empty now. */
export const knownSources = (s: State): Source[] => sourcesNear([s.x, s.z], KNOWS).filter(o => s.seen.things[o.id] !== undefined)
/** The nearest place where he saw something of this kind, and where it was not empty when he last saw it. least: so many of it. */
export function knownSource(s: State, what: Material, least = 1): Source | undefined {
  const all = sourcesNear([s.x, s.z], KNOWS).filter(o => o.what === what && s.seen.things[o.id]! >= least)
  if (all.length < 2) return all[0]
  const can = canReach([s.x, s.z], walkable(s.built)) // one on the other side of the river is no good when there is one here
  return nearest(s, all.filter(o => can(o.at))) ?? nearest(s, all)
}
/** His words for the spot where he stands. */
export const HERE = /^(here|((this|the) )?(place|spot) (here|(where|that) (i|you) (stand|am|are)( on| at| now)?)|this (place|spot)|where (i|you) (stand|am|are)( now)?)$/
/** He gives a place a name. "here" is the spot where he stands. Null when there is no such place. */
export function namePlace(s: State, what: string, name: string): Seen | null {
  const n = what.trim().toLowerCase()
  if (HERE.test(n)) return { ...s.seen, own: [...s.seen.own.filter(o => Math.hypot(o.at[0] - s.x, o.at[1] - s.z) > 1.5), { name, at: [s.x, s.z] as Pt }].slice(-MOST_OWN) }
  const own = s.seen.own.find(o => o.name.toLowerCase() === n)
  if (own) return { ...s.seen, own: s.seen.own.map(o => (o === own ? { ...o, name } : o)) }
  const place = placeCalled(s, n)
  if (place && !place.id && knownSlopes(s.seen.things).some(p => p.name === place.name && p.at === place.at)) return { ...s.seen, own: [...s.seen.own, { name, at: place.stand }].slice(-MOST_OWN) }
  if (!place?.id) return null
  const at = from(s, place), means = from(s, place, n) // the name is for the bank that he means, and it stays there
  if (means !== place && Math.hypot(means.stand[0] - at.stand[0], means.stand[1] - at.stand[1]) > 1) return { ...s.seen, own: [...s.seen.own, { name, at: means.stand }].slice(-MOST_OWN) } // another water, here before him: the one that he knew stays as it was
  return { ...s.seen, places: { ...s.seen.places, [place.id]: { ...s.seen.places[place.id]!, name, ...(at !== place && { spot: at.at, stand: at.stand }) } } }
}
