/**
 * The other raccoon: where her camp is, what stands there, and where she is at a time. The server and the page work out the same. Only with "other".
 * Her day comes from the time, the season, the weather and chances of her own, one step after the other. So nobody has to send where she is, and a look back shows the same day.
 * Where she can go was looked for once, and it stands in OtherShown. Only the search for a camp and what he sees of her smoke ask the land.
 */
import { DAY, dayOf, HOUR, hourOf } from './clock.ts'
import { blocked, ground, inCave, isWet, steep, treesNear, Walk, waterNear, type Pt, type Work } from './land.ts'
import { exposure, homesOf } from './made.ts'
import { firstSourcesNear, FOODS } from './nature.ts'
import { chance } from './weather.ts'
import { degreesAt, isLight, lightHours, mist, moonLight, rainAt, seasonOf, snowfall, wetness, type Since } from './seasons.ts'
import { landRound, oldNear, storiesAhead } from './stories.ts'
import { tall } from './felled.ts'
import { PIECE, terrain } from './terrain.ts'
import { poseAt, type State } from './state.ts'

export type Does = 'sleep' | 'sit' | 'tend' | 'walk' | 'forage' | 'drink' | 'watch'
export type CampThing = { what: 'fire ring' | 'bed of leaves' | 'frame' | 'cover' | 'drying rack' | 'heap'; x: number; z: number; turn: number; done: number } // done: 0 to 1
export type OtherShown = { camp: Pt; came: number; spots: Pt[]; ways: Pt[][]; wary: number; near?: { at: number; from: Pt; till?: number; p?: Pt }; known?: true }
// spots: water and up to 3 places where she forages. ways[i]: the way from the camp to spots[i], found once. wary: 0 to 1, from her trust. near: he came near at this time, from this side. till: and he was still near at this time. p: where she was then, when that was not in her plan. known: he has seen the camp, so the map shows it.

/** So high her smoke stands over the ground. It is what he sees from far, so the picture draws it as high. */
export const SMOKE_HIGH = 45
/** From so many metres he can see it. */
export const SMOKE_FAR = 420
/** So near he comes until she notices him, and so long she looks after him. */
export const NOTICES = 25, NEAR_FOR = HOUR / 2
/** When he stays for longer than this, she goes on with her day while he is there. She has to eat. */
const PATIENT = 2 * HOUR
/** Until when she looks after him, or keeps still because of him. */
export const minds = ({ near }: Pick<OtherShown, 'near'>): number => (near ? Math.min(Math.max(near.at, near.till ?? 0) + NEAR_FOR, near.at + PATIENT) : -Infinity)
/** Above the first one she goes away from him. Above the second one she stops and looks at him. Below it she goes on with her work. */
export const SHY = 0.85, CALM = 0.55
const PACE = 0.5 / 1000 // metres each millisecond, a little slower than he
/** Free ground round her fire, and how far from it she stands when she watches. */
export const ROOM = 5.5
const EDGE = 5

const off = (a: Readonly<Pt>, b: Readonly<Pt>) => Math.hypot(a[0] - b[0], a[1] - b[1])
const to = (a: Readonly<Pt>, b: Readonly<Pt>) => Math.atan2(b[0] - a[0], b[1] - a[1])
const by = ([x, z]: Readonly<Pt>, turn: number, r: number): Pt => [x + Math.sin(turn) * r, z + Math.cos(turn) * r]
const between = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
/** A number of her own, from where she lives. */
const seedOf = (o: Pick<OtherShown, 'camp'>) => (Math.round(o.camp[0] * 10) * 73856093) ^ (Math.round(o.camp[1] * 10) * 19349663)

// ---- her camp

/** Where the things of her camp are. The bed lies away from the water, and the shelter over it is open to the fire. */
function plan(o: Pick<OtherShown, 'camp' | 'spots'>) {
  const wet = o.spots[0] ? to(o.camp, o.spots[0]) : 0, side = chance(seedOf(o), 301) < 0.5 ? 1 : -1
  return { ring: o.camp, bed: by(o.camp, wet + Math.PI, 2.3), rack: by(o.camp, wet + side * 1.75, 2.9), heap: by(o.camp, wet - side * 2, 2.4), sit: by(o.camp, wet + Math.PI + side * 0.75, 1.15), work: by(o.camp, wet - side * 0.6, 1.05), turn: wet, side }
}
/** The days of work at her camp. It goes on in the light of the day, and in the night it stands still. */
const worked = (now: number) => dayOf(now) + between((hourOf(now) - 9) / 8)
/** What stands at her camp now: by the whole days since she came. Day 0: fire ring and bed of leaves. Day 3: a frame. Day 6: its cover. Day 12: a drying rack. Day 20 and on: nothing more for now. */
export function campAt(o: OtherShown, now: number): CampThing[] {
  if (now < o.came) return []
  const p = plan(o), age = worked(now) - worked(o.came), out: CampThing[] = []
  const thing = (what: CampThing['what'], [x, z]: Pt, turn: number, from: number, days: number, least = 0.15) => { if (age >= from) out.push({ what, x, z, turn, done: between(least + ((1 - least) * (age - from)) / days) }) }
  thing('fire ring', p.ring, p.turn, 0, 1, 0.6); thing('bed of leaves', p.bed, p.turn, 0, 2, 0.5)
  thing('heap', p.heap, p.turn + p.side, 1, 19) // sticks for her fire
  thing('frame', p.bed, p.turn, 3, 1.5); thing('cover', p.bed, p.turn, 6, 2)
  thing('drying rack', p.rack, to(p.rack, p.ring), 12, 1.5)
  return out
}

// ---- her day

/** Where she is. way: on which of her ways, and so many metres from the camp on it. -1: at the camp. */
type Place = { p: Pt; way: number; m: number }
type Leg = { from: number; to: number; does: Does; at: Place; face: number; path?: Pt[]; end?: Place }
type Day = { legs: Leg[]; lit: { from: number; to: number; rain: boolean }[] } // rain: the rain put the fire out

const long = (p: readonly Pt[]) => { let m = 0; for (let i = 1; i < p.length; i++) m += off(p[i - 1]!, p[i]!); return m }
/** The point after so many metres, and the way that it goes on there. */
function along(p: readonly Pt[], m: number): { p: Pt; turn: number } {
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1]!, b = p[i]!, d = off(a, b)
    if (d < 1e-6) continue
    if (m <= d) return { p: [a[0] + ((b[0] - a[0]) * m) / d, a[1] + ((b[1] - a[1]) * m) / d], turn: to(a, b) }
    m -= d
  }
  const n = p.length, a = p.findLast(q => off(q, p[n - 1]!) > 1e-6)
  return { p: p[n - 1]!, turn: a ? to(a, p[n - 1]!) : 0 }
}
/** The points of a way between two distances from the camp, without the ends. */
function part(way: readonly Pt[], a: number, b: number): Pt[] {
  const out: Pt[] = [], low = Math.min(a, b), high = Math.max(a, b)
  let m = 0
  for (let i = 0; i < way.length; i++) { if (i) m += off(way[i - 1]!, way[i]!); if (m > low && m < high) out.push(way[i]!) }
  return a <= b ? out : out.reverse()
}
/** Round the fire and the things of her camp, not through them. */
function skirt(o: OtherShown, path: Pt[]): Pt[] {
  const p = plan(o), out: Pt[] = [path[0]!]
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!, b = path[i]!, d = off(a, b)
    if (d > 0.1) {
      const round = ([[p.ring, 0.85], [p.bed, 1.25], [p.rack, 0.8], [p.heap, 0.75]] as const).flatMap(([c, r]) => {
        const s = ((c[0] - a[0]) * (b[0] - a[0]) + (c[1] - a[1]) * (b[1] - a[1])) / d
        if (s <= 0 || s >= d || off(a, c) < r || off(b, c) < r) return []
        const q: Pt = [a[0] + ((b[0] - a[0]) * s) / d, a[1] + ((b[1] - a[1]) * s) / d], h = off(q, c)
        return h >= r ? [] : [{ s, q: by(c, h > 0.05 ? to(c, q) : to(a, b) + Math.PI / 2, r + 0.25) }]
      })
      out.push(...round.sort((x, y) => x.s - y.s).map(o => o.q))
    }
    out.push(b)
  }
  return out
}
/** How she goes from one place to another: always on her ways, so never through water, a rock or a tree. */
function route(o: OtherShown, a: Place, b: Place): Pt[] {
  if (a.way === b.way && a.way >= 0) return [a.p, ...part(o.ways[a.way]!, a.m, b.m), b.p]
  return skirt(o, [a.p, ...(a.way < 0 ? [] : part(o.ways[a.way]!, a.m, 1.2)), ...(b.way < 0 ? [] : part(o.ways[b.way]!, 1.2, b.m)), b.p])
}
/** Food in the land, by the season: how fast she gets it. */
const FINDS = { spring: 0.5, summer: 0.8, autumn: 0.95, winter: 0.34 }

/** One whole day of hers, from midnight to midnight. Each step asks only for the weather of its own moment, so what comes later changes nothing of what was. */
function dayFor(o: OtherShown, day: number, life: Since): Day {
  const t0 = dayStart(day), noon = t0 + 12 * HOUR, seed = seedOf(o), p = plan(o), luck = (k: number) => chance((Math.imul(day, 2654435) + seed) | 0, 310 + k)
  let n = 20 // each question to her luck is another one
  const some = (a: number, b: number) => a + (b - a) * luck(n++), at = (h: number) => t0 + h * HOUR, light = lightHours(noon, life), rich = FINDS[seasonOf(noon, life)] * (0.75 + 0.5 * luck(1))
  const camp = (q: Pt): Place => ({ p: q, way: -1, m: 0 }), built = campAt(o, noon), roof = built.some(c => c.what === 'cover' && c.done > 0.3), busy = built.filter(c => c.done < 1 && c.what !== 'heap' && c.what !== 'fire ring')
  const legs: Leg[] = [], lit: Day['lit'] = [], bed = camp(p.bed), ends = o.ways.map((w, i): Place => ({ p: w.at(-1)!, way: i, m: long(w) }))
  // A wet day before this one kept her at the camp, so she wakes up hungrier.
  let wetBefore = 0
  for (let h = 7; h < 20; h++) if (rainAt(t0 - DAY + h * HOUR, life) > 0.2) wetBefore += 1 / 13
  let hunger = 0.4 + 0.25 * luck(2) + 0.5 * wetBefore, thirst = 0.5 + 0.2 * luck(3), t = 0, here = bed, last = -1, dawnFire = false, duskFire = false, works = Math.floor(3 * luck(4)) + (busy.length ? 2 : 1), napped = false
  const wake = Math.max(4, light.from - 0.4 + 1.2 * luck(5) + (degreesAt(at(light.from), life) < 2 ? 0.5 : 0) + (rainAt(at(light.from), life) > 0.3 && roof ? 0.7 : 0)), night = Math.min(23.2, light.to + 0.4 + 1.2 * luck(6) + 0.6 * moonLight(noon, life))
  const goOn = (h: number) => { hunger = Math.min(1, hunger + 0.055 * h); thirst = Math.min(1, thirst + (0.065 + 0.002 * Math.max(0, degreesAt(at(t), life) - 12)) * h) }
  const stay = (does: Does, h: number, face: number) => { legs.push({ from: at(t), to: at(t + h), does, at: here, face }); t += h; if (does !== 'sleep') goOn(h) }
  const go = (q: Place) => {
    const path = route(o, here, q), h = long(path) / PACE / HOUR
    if (h > 1e-4) { legs.push({ from: at(t), to: at(t + h), does: 'walk', at: here, face: 0, path, end: q }); t += h; goOn(h) }
    here = q
  }
  const rains = (h = t) => rainAt(at(h), life), ring = () => to(here.p, p.ring)
  /** She lights her fire, and it burns until it is over or the rain puts it out. */
  const fire = (h: number): boolean => {
    go(camp(p.work)); stay('tend', some(0.2, 0.4), ring())
    const from = at(t - 0.1); let end = at(t + h), rain = false
    for (let q = from; q < end; q += HOUR / 12) if (wetness(q, life) > 0.35) { end = q; rain = true; break }
    lit.push({ from, to: end, rain })
    return !rain
  }
  stay('sleep', wake, p.turn)
  stay('sit', some(0.1, 0.35), p.turn)
  while (t < night && legs.length < 200) {
    const late = t > light.to - 1.2 - 0.7 * luck(7), dark = t > light.to - 0.6
    if (rains() > 0.25 && (hunger < 0.85 || dark)) { go(roof ? bed : camp(p.sit)); stay('sit', some(0.2, 0.35), roof ? p.turn : ring()); continue } // under her cover, or wet beside the ring
    if (late && !duskFire) { duskFire = true; fire(Math.max(0.5, night - t + 0.3)); continue }
    if (!late && !dawnFire && t < light.from + 4.5) { if (fire(some(1.5, 2.9))) dawnFire = true; go(camp(p.sit)); stay('sit', some(0.15, 0.5), ring()); continue }
    if (thirst > (dark ? 0.8 : 0.5) && ends[0]) { go(ends[0]); stay('drink', some(0.07, 0.15), to(here.p, o.spots[0]!)); thirst = 0; continue }
    if (hunger > 0.5 && !dark && ends.length > 1) { // to one of her places, and not to the same one again when there is another
      const all = ends.slice(1).filter(e => e.way !== last), e = all.length ? all[Math.floor(some(0, all.length - 1e-9))]! : ends[1]!, until = t + some(0.9, 2)
      go(e); last = e.way
      while (t < until && hunger > 0.12 && t < light.to - 0.5 && (rains() < 0.3 || hunger > 0.8)) {
        const h = some(0.09, 0.22)
        stay('forage', h, some(-Math.PI, Math.PI)); hunger = Math.max(0, hunger - (rich + 0.055) * h)
        go({ ...e, p: by(e.p, some(-Math.PI, Math.PI), some(0.2, 1.1)) }) // some steps on, on free ground
      }
      continue
    }
    if (works > 0 && !late && t > 9) { // what she builds now, or sticks for the fire
      const c = busy.at(-1), q = c ? by([c.x, c.z], to([c.x, c.z], p.ring) + (c.what === 'drying rack' ? 0 : 0.9 * p.side), c.what === 'drying rack' ? 0.9 : 1.35) : by(p.heap, to(p.heap, p.ring), 0.85)
      works--; go(camp(q)); stay('tend', some(0.4, 1.1), to(q, c ? [c.x, c.z] : p.heap)); continue
    }
    if (!napped && !late && t > 11.5 && t < 16 && hunger < 0.4) { napped = true; if (some(0, 1) < (degreesAt(at(t), life) > 14 ? 0.6 : 0.2)) { go(bed); stay('sleep', some(0.5, 1.3), p.turn); continue } }
    if (!late && some(0, 1) < 0.25) { const a = p.turn + p.side * some(-0.5, 0.5); go(camp(by(o.camp, a, EDGE - 0.5))); stay('watch', some(0.1, 0.3), a); continue } // she looks out over the land
    go(camp(p.sit)); stay('sit', Math.max(0.05, Math.min(some(0.2, 0.55), night - t)), ring())
  }
  go(bed); stay('sleep', Math.max(0.01, 24 - t), p.turn)
  return { legs, lit }
}
const dayStart = (day: number) => day * DAY + MIDNIGHT0
const MIDNIGHT0 = (() => { const d = dayOf(0); return -hourOf(0) * HOUR - d * DAY })()

const days = new Map<string, Day>(), MOST_DAYS = 6 // a look back jumps, and the evening before is asked too
let lastKey: { camp: Pt; came: number; ways: Pt[][]; born: number; away: number | undefined; sky: Since['sky']; day: number; is: Day } | undefined
function dayOfHers(o: OtherShown, now: number, life: Since): Day {
  const day = dayOf(now), l = lastKey
  if (l && l.day === day && l.ways === o.ways && l.camp === o.camp && l.came === o.came && l.born === life.born && l.away === life.away && l.sky === life.sky) return l.is
  const key = JSON.stringify([day, o.camp, o.came, o.ways.length, life.born, life.away ?? 0, life.sky ?? []])
  let is = days.get(key)
  if (!is) { is = dayFor(o, day, life); if (days.size >= MOST_DAYS) days.delete(days.keys().next().value!); days.set(key, is) }
  lastKey = { camp: o.camp, came: o.came, ways: o.ways, born: life.born, away: life.away, sky: life.sky, day, is }
  return is
}
type Pose = { at: Place; heading: number; does: Does }
/** Where her day has her now, when nobody disturbs her. */
function planned(o: OtherShown, now: number, life: Since): Pose {
  const { legs } = dayOfHers(o, now, life), l = legs.find(l => now < l.to) ?? legs.at(-1)!
  if (!l.path) return { at: l.at, heading: l.face, does: l.does }
  const m = Math.max(0, now - l.from) * PACE, { p, turn } = along(l.path, m)
  // How far along her way that is: near the way itself, so the nearest point of it counts.
  const way = l.end!.way >= 0 && (l.at.way < 0 || off(p, l.end!.p) < off(p, l.at.p)) ? l.end!.way : l.at.way >= 0 ? l.at.way : l.end!.way
  return { at: placeOn(o, p, way), heading: turn, does: 'walk' }
}
function placeOn(o: OtherShown, p: Pt, way: number): Place {
  if (way < 0 || off(p, o.camp) < 3.2) return { p, way: -1, m: 0 }
  const w = o.ways[way]!
  let best = Infinity, at = 0, m = 0
  for (let i = 1; i < w.length; i++) {
    const a = w[i - 1]!, b = w[i]!, d = off(a, b) || 1e-9, s = between(((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / d, 0, d), q = Math.hypot(a[0] + ((b[0] - a[0]) * s) / d - p[0], a[1] + ((b[1] - a[1]) * s) / d - p[1])
    if (q < best) { best = q; at = m + s }
    m += d
  }
  return { p, way, m: at }
}
/** The same for any point: at the camp, or on the way that is nearest. */
const spotOf = (o: OtherShown, p: Pt): Place => (off(p, o.camp) <= EDGE + 0.2 ? { p, way: -1, m: 0 } : o.ways.map((_, i) => placeOn(o, p, i)).sort((a, b) => off(along(o.ways[a.way]!, a.m).p, p) - off(along(o.ways[b.way]!, b.m).p, p))[0] ?? { p, way: -1, m: 0 })
/** Some metres on the way from one place to another. */
function going(o: OtherShown, a: Place, b: Place, ms: number): { at: Place; heading: number; there: boolean } {
  const path = route(o, a, b), all = long(path), m = ms * PACE * 1.2
  if (m >= all) return { at: b, heading: 0, there: true }
  const { p, turn } = along(path, m)
  return { at: placeOn(o, p, b.way >= 0 && (a.way < 0 || off(p, b.p) < off(p, a.p)) ? b.way : Math.max(a.way, b.way)), heading: turn, there: false }
}
function poseOf(o: OtherShown, now: number, life: Since): Pose {
  const { near } = o, until = minds(o)
  if (!near || now < near.at || now > until + HOUR) return planned(o, now, life)
  const was: Pose = near.p ? { at: spotOf(o, near.p), heading: 0, does: 'watch' } : planned(o, near.at, life), shy = o.wary >= SHY
  if (o.wary <= CALM) { // he does not disturb her. But she can be where she stood before
    if (!near.p) return planned(o, now, life)
    const then = planned(o, now, life), g = going(o, was.at, then.at, now - near.at)
    return g.there ? then : { at: g.at, heading: g.heading, does: 'walk' }
  }
  if (!shy && was.does === 'sleep') return planned(o, now, life) // she knows his steps
  let stands = was.at
  if (shy) {
    if (was.at.way < 0) stands = { p: by(o.camp, to(near.from, o.camp), EDGE), way: -1, m: 0 }
    else { const w = o.ways[was.at.way]!, m = Math.max(0, was.at.m - 8), q = along(w, m).p; if (off(q, near.from) > off(was.at.p, near.from) + 3) stands = m < 3.2 ? { p: q, way: -1, m: 0 } : { p: q, way: was.at.way, m } } // some steps back to her camp, when he does not stand there
  }
  if (now <= until) {
    const g = going(o, was.at, stands, now - near.at)
    return g.there ? { at: stands, heading: to(stands.p, near.from), does: 'watch' } : { at: g.at, heading: g.heading, does: 'walk' }
  }
  const then = planned(o, now, life), g = going(o, stands, then.at, now - until) // and back to what she did
  return g.there ? then : { at: g.at, heading: g.heading, does: 'walk' }
}
/** Where she is and what she does. By the hour, the season, the weather and the day number, with chance(n, salt). When `near` is younger than half an hour of his and she is shy, she stands at the far edge of the camp, turned to him. */
export function otherAt(o: OtherShown, now: number, life: Since): { x: number; z: number; heading: number; does: Does } {
  const { at: { p: [x, z] }, heading, does } = poseOf(o, now, life)
  return { x, z, heading, does }
}

// ---- her fire

/** The ring of her fire: it burns, its ash is still warm, or it is cold. */
export function fireAt(o: OtherShown, now: number, life: Since): 'burns' | 'warm' | 'cold' {
  if (now < o.came) return 'cold'
  const all = [...dayOfHers(o, now, life).lit, ...(hourOf(now) < 9 && now - DAY >= o.came ? dayOfHers(o, now - DAY, life).lit : [])]
  return all.some(f => now >= f.from && now < f.to && f.from >= o.came) ? 'burns' : all.some(f => now >= f.to && f.from >= o.came && !f.rain && now - f.to < 6 * HOUR) ? 'warm' : 'cold'
}
/** Her fire burns and gives smoke: in the morning and the evening, not in rain. */
export const smokes = (o: OtherShown, now: number, life: Since): boolean => now >= o.came && wetness(now, life) < 0.1 && fireAt(o, now, life) === 'burns'

/** How broad the crown of a tree is, by its height. */
const TALLEST = 40, crown = (high: number) => Math.min(3.5, 0.16 * high)
/** Can somebody see the upper part of her smoke from this spot? Hills and the crowns of trees can stand before it. */
export function opens([x, z]: Pt, camp: Pt): boolean {
  const d = off([x, z], camp), from = ground(x, z) + 0.7, rise = (ground(...camp) + SMOKE_HIGH * 0.7 - from) / d, dx = (camp[0] - x) / d, dz = (camp[1] - z) / d
  if (d > SMOKE_FAR || d < 1) return d < 1
  for (let m = 2; m < d; m += 4) if (ground(x + dx * m, z + dz * m) > from + rise * m) return false
  const reach = Math.min(d, TALLEST / Math.max(0.02, rise)) // further on no tree is so high
  for (let m = 0; m < reach; m += 12) for (const t of treesNear(x + dx * (m + 6), z + dz * (m + 6), 10)) {
    const s = (t.x - x) * dx + (t.z - z) * dz, h = tall(t)
    if (s < Math.max(m, 0.5) || s >= m + 12 || Math.abs((t.x - x) * dz - (t.z - z) * dx) > crown(h)) continue
    if (ground(t.x, t.z) + h > from + rise * s && ground(t.x, t.z) + h * 0.25 < from + rise * s) return false
  }
  return true
}
/** Do more trees stand round him than he can look through? */
const inWood = (x: number, z: number) => treesNear(x, z, 7).filter(t => tall(t) > 3).length > 3
const roofAt = (s: State, x: number, z: number) => { const { home, rain } = exposure(s.built, x, z); return !!home && rain < 0.9 } // a tree alone is no roof: opens() asks for its crown
let looked: { x: number; z: number; camp: string; woods: number; free: boolean } | undefined
/** He can see the smoke from here: it smokes, it is light, no rain or fog, he is under no roof and no thick trees, nothing stands before it, and it is within 420 m. */
export function seesSmoke(o: OtherShown, s: State, now: number): boolean {
  if (!isLight(now, s) || mist(now, s) > 0.35 || rainAt(now, s) > 0.05 || snowfall(now, s) > 0.05 || !smokes(o, now, s)) return false
  const { x, z } = poseAt(s, now)
  if (off([x, z], o.camp) > SMOKE_FAR || roofAt(s, x, z) || inCave(x, z)) return false
  const camp = o.camp.join(), woods = s.woods?.length ?? 0
  if (looked && looked.camp === camp && looked.woods === woods && off([looked.x, looked.z], [x, z]) < 0.5) return looked.free
  looked = { x, z, camp, woods, free: !inWood(x, z) && opens([x, z], o.camp) }
  return looked.free
}
/** Where her prints are in the mud today: at most 2 points at her water, never nearer than 60 m to his home. */
export function printsAt(o: OtherShown, now: number): Pt[] {
  const w = o.ways[0]
  if (!w || now < o.came + DAY / 3) return [] // she has been to the water by then
  const m = long(w)
  return [along(w, m).p, along(w, Math.max(0, m - 1.1)).p]
}

// ---- where she lives

export const LEAST = 180, MOST = 260
const FAR_STORY = 30, WATER_AT = 40, FOOD_AT = 42, MOST_WAY = 480
const SOLIDS = 1.5 * PIECE // so far round a point blocked() asks for the places with a story
/** His home: the first one that he built, else a bed, else where his life began. */
export const homeOf = (s: State): Pt => { const h = homesOf(s.built)[0] ?? s.built.find(b => /^bed/.test(b.what) && b.left <= 0); return h ? [h.x, h.z] : [...s.land.at] }
/** Free, even, dry ground round a point. */
function free(c: Pt, r: number): boolean {
  const h = ground(...c)
  if (h < 0.15 || blocked(...c) || steep(...c) > 0.25) return false
  for (let q = r; q > 0.4; q -= 0.6) for (let i = 0, n = Math.ceil(q * 10); i < n; i++) { const p = by(c, (i / n) * 2 * Math.PI, q); // no trunk is thin enough to stand between them
    if (blocked(...p) || Math.abs(ground(...p) - h) > 0.17 * q + 0.1 || ground(...p) < -0.1) return false }
  return true
}
function* wayOf(from: Pt, goal: Pt, near: number): Work<Pt[] | undefined> {
  const w = new Walk(goal), all: Pt[] = [from]
  for (let n = 0; n < 12; n++) {
    const { path, more } = yield* w.next(all.at(-1)!)
    if (path.length < 2 || off(path[0]!, path.at(-1)!) < 0.01 && !more) break
    all.push(...path.slice(1))
    if (!more) break
  }
  return off(all.at(-1)!, goal) <= near ? all : undefined
}
const short = (w: Pt[]): Pt[] => w.map(([x, z]): Pt => [Math.round(x * 100) / 100, Math.round(z * 100) / 100])
/** What the search finds: the camp, and the way to it from his home, over her water. */
export type Found = { camp: Pt; road: Pt[]; spots: Pt[]; ways: Pt[][]; seen: number } // seen: from how much of the ground round his home one can see her smoke, 0 to 1
type Fair = { p: Pt; wet: Pt; seen: number; good: number }
/** How far the search for the place is. It goes to the disk, so a new start of the program goes on from there. home: round this place. looked: at so many spots. fair: the best of them. tried: so many of these had no water or no way. */
export type Sought = { home: Pt; looked: number; fair: Fair[]; tried: number }
export const unsought = (s: State): Sought => ({ home: homeOf(s), looked: 0, fair: [], tried: 0 })
const BEST = 30
/** A fair place for her, in small steps. It takes about two seconds in all, because the land there was never made before. It writes into "far" what it has done. */
export function* campAhead(s: State, far = unsought(s)): Work<Found | undefined> {
  const { home } = far, start: Pt = [...s.land.at], t = terrain(), seed = s.land.seed, all: { p: Pt; wet: Pt }[] = []
  const inRing = (p: Pt) => off(p, home) >= LEAST && off(p, home) <= MOST && off(p, start) >= LEAST - Math.min(60, off(home, start)) && off(p, start) <= MOST + Math.min(60, off(home, start))
  // First by the bare form of the land, which costs little.
  for (let k = 0; k < 1200; k++) {
    const p = by(home, (k * 2.39996) % (2 * Math.PI), LEAST + 4 + (MOST - LEAST - 8) * chance(k + seed, 321)), h = t.shape(...p)
    if (k % 24 === 23) yield
    if (!inRing(p) || h < 0.25) continue
    if ([0, 1, 2, 3, 4, 5, 6, 7].some(i => Math.abs(t.shape(...by(p, i * 0.785, 4)) - h) > 0.8)) continue
    let wet: Pt | undefined
    for (let r = ROOM + 4; r <= WATER_AT - 4 && !wet; r += 2.5) for (let i = 0; i < 16 && !wet; i++) { const q = by(p, i * 0.3927, r); if (t.shape(...q) < -0.6) wet = q }
    if (wet) all.push({ p, wet })
  }
  if (far.looked < all.length) { yield* landRound(t, home, 60); yield* storiesAhead(...home, 24 + SOLIDS) }
  // Where he is: round his home, and at each thing of his.
  const his = [...s.built, ...(s.heaps ?? [])].map((b): Pt => [b.x, b.z]).filter(p => off(p, home) < 45).reduce<Pt[]>((all, p) => (all.length < 14 && all.every(q => off(p, q) > 3) ? [...all, p] : all), [])
  const round = [...his, ...his, home, ...[9, 15, 24].flatMap(r => Array.from({ length: 8 }, (_, i) => by(home, i * 0.785, r)))].filter(p => ground(...p) > 0 && !blocked(...p) && !inWood(...p))
  for (; far.looked < all.length; far.looked++) {
    const c = all[far.looked]!, d = off(home, c.p)
    // The land that one looks over from his home to there, so that no later step has to make many pieces at once.
    for (let m = 0; m <= d; m += PIECE / 2) yield* landRound(t, [home[0] + ((c.p[0] - home[0]) * m) / d, home[1] + ((c.p[1] - home[1]) * m) / d], 20 + 30 * (1 - m / d))
    yield* landRound(t, c.p, ROOM + PIECE); yield* storiesAhead(...c.p, ROOM + SOLIDS)
    if (!free(c.p, ROOM) || oldNear(...c.p, FAR_STORY).length) { yield; continue }
    const trees = treesNear(...c.p, 13).length
    let over = false, seen = 0
    for (let m = 10; m < d - 10 && !over; m += 3) if (t.shape(home[0] + ((c.p[0] - home[0]) * m) / d, home[1] + ((c.p[1] - home[1]) * m) / d) < -0.6) over = true
    for (const [i, q] of round.entries()) { if (opens(q, c.p)) seen += 1 / round.length; if (i % 5 === 4) yield }
    far.fair.push({ ...c, seen, good: 3 * Math.min(0.8, seen) + (over ? 0.5 : 0) + 0.12 * Math.min(4, trees) + 0.2 * chance(Math.round(c.p[0] * 7 + c.p[1]), 322) })
    far.fair = far.fair.sort((a, b) => b.good - a.good).slice(0, BEST)
    yield
  }
  for (; far.tried < far.fair.length; far.tried++) {
    const c = far.fair[far.tried]!, camp = short([c.p])[0]!
    yield* landRound(t, camp, FOOD_AT + PIECE); yield* storiesAhead(...camp, FOOD_AT + SOLIDS)
    const water = yield* bankOf(camp, c.wet)
    if (!water) continue
    const road = yield* wayOf(home, water.way.at(-1)!, 0.6)
    if (!road || long(road) > MOST_WAY) continue
    const spots = [water.at], ways = [water.way]
    // Places with food, not too near to each other.
    for (const o of firstSourcesNear(camp, FOOD_AT).filter(o => FOODS.includes(o.what) && o.what !== 'fish' && off(o.at, camp) > 12).sort((a, b) => chance(Math.round(a.at[0] * 9 + a.at[1]), 323) - chance(Math.round(b.at[0] * 9 + b.at[1]), 323))) {
      if (spots.length > 3) break
      const p: Pt = [...o.at]
      if (spots.some(q => off(q, p) < 11) || !free(p, 1.4)) continue
      const way = yield* wayOf(camp, p, 0.6)
      yield
      if (way && long(way) < 75) { spots.push(short([p])[0]!); ways.push(short(way)) }
    }
    if (spots.length < 2) continue
    return { camp, road: short([...road, ...[...water.way].reverse().slice(1)]), spots, ways, seen: c.seen }
  }
  return undefined
}
/** Where she drinks: a dry spot at the edge, and the water before it. */
function* bankOf(camp: Pt, wet: Pt): Work<{ at: Pt; way: Pt[] } | undefined> {
  const turn = to(camp, wet), all: Pt[] = []
  for (let i = 0; i < 24; i++) for (let r = ROOM + 2; r < WATER_AT; r += 0.5) { const q = by(camp, turn + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.12, r); if (isWet(...q)) { all.push(q); break } }
  for (const q of all.sort((a, b) => off(a, camp) - off(b, camp))) {
    for (let b = 0.4; b < 2.2; b += 0.2) {
      const p = by(q, to(q, camp), b)
      if (blocked(...p) || isWet(...p)) continue
      const way = yield* wayOf(camp, p, 0.4), at = waterNear(...p, 1.6)
      if (way && at && long(way) < 60 && !isWet(...way.at(-1)!)) return { at: short([at])[0]!, way: short(way) }
      break
    }
    yield
  }
  return undefined
}
/** A fair place for her camp: dry, even, free, 180 to 260 m from his home and from where his life began, water within 40 m, a way to it on foot, no place with a story within 30 m. undefined: the land has none; then she never comes. */
export function campFor(s: State): Pt | undefined { const w = campAhead(s); for (;;) { const r = w.next(); if (r.done) return r.value?.camp } }
