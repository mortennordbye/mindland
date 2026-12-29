/** Keeps where he took and saw each kind of stuff: lore.json in the folder of his life. Only with "lore". It knows only what he saw himself: what is there today it never says. */
import { join } from 'node:path'
import { DAY, dayOf, HOUR } from '../shared/clock.ts'
import { STUFF, stuffIn } from '../shared/craft.ts'
import { allNamed, allNotNow, onlyGets, keepSpot, MOST_HEARD, ONE_SPOT, seasonSays, spotSays, type LoreFile, type Spot } from '../shared/lore.ts'
import { inSeason, MATERIALS, sourceOf, sourcesNear, type Material } from '../shared/nature.ts'
import { isRawPlace, keyOf, rawAt, rawOf } from '../shared/raws.ts'
import { grows } from '../shared/grow.ts'
import { isLight } from '../shared/seasons.ts'
import type { State } from '../shared/state.ts'
import { load, saveLater } from './keep.ts'
import type { Body } from './making.ts'
import type { Fact, Lends, Part } from './part.ts'
import { alike } from './alike.ts'
import { HERE as NAMED } from './around.ts'
import { setBack } from './pause.ts'
import { placeForWork } from './present.ts'
import { isFact } from './said.ts'
import { BUILT } from './sights.ts'

const PIECES = 2 // so many pieces of the land in one pulse, for what he knew before: a new piece takes some milliseconds
const APART = 6 * HOUR // to see the same place again after so long is one time more
const BACK = 3 * DAY // after so long he can go and look at an empty place again: the same as wayTo() in sights.ts
const HERE = 12, KINDS_TOLD = 4 // metres; so many kinds take turns
const AGAIN = [72, 72, 216] // his hours until he hears of a kind again, by how often he has heard the same of it. After the last one he hears it only when it is another place, or stands otherwise there
const NO_STUFF = /\b(bush(es)?|traps?|racks?|baskets?|heaps?|piles?)\b/i // words with which the name of a stuff means something else

const isMaterial = (k: string): k is Material => (MATERIALS as readonly string[]).includes(k)
const given = (k: string, s: State, now: number) => !isMaterial(k) || inSeason(k, now, s) > 0
type At = { x: number; z: number }
const off = (p: Spot, s: At) => Math.hypot(p.x - s.x, p.z - s.z)
const isSpot = (p: Partial<Spot> | null) => !!p && [p.x, p.z, p.at, p.n].every(Number.isFinite)
/** Most of it comes again from what he took and saw. So a broken file is an empty one, and it never holds up the start of his life. */
function read(file: string): LoreFile {
  let f: Partial<LoreFile> | null = null
  try { f = load<Partial<LoreFile> | null>(file, null) } catch (e) { if (!(e instanceof SyntaxError)) throw e }
  const spots = Object.entries(f?.spots ?? {}).filter(([, all]) => Array.isArray(all) && all.length && all.every(isSpot))
  return { v: 1, spots: Object.fromEntries(spots), ...(typeof f?.day === 'number' && { day: f.day }), ...(f?.heard && typeof f.heard === 'object' && !Array.isArray(f.heard) && { heard: f.heard }) }
}
type News = { id: string; at: number; by: Spot['by']; many?: number }

export class Lore implements Part {
  readonly name = 'lore' as const
  #file: string
  #f: LoreFile
  #things: State['seen']['things'] | undefined // as they were at the last pulse
  #taken: State['taken'] | undefined
  #dug: State['dug']
  #old: News[] = [] // what he knew before this start, and what is not looked up yet
  #about = new Map<string, string>() // which place each fact of the last look was about
  #words = new WeakMap<Spot, { places: State['seen']['places']; text: string | undefined }>()
  /** Did he take this one himself at that time? An animal can take some too. */
  mine: (id: string, at: number) => boolean = (id, at) => !this.#body.grown?.by('learns', l => l.others(id, at))
  #body: Body
  constructor(l: Lends) { this.#body = l.body; this.#file = join(l.dir, 'lore.json'); this.#f = read(this.#file) }
  get file(): LoreFile { return this.#f }

  /** Which kind his words mean, when they mean only the stuff. */
  #kind(target: string): string | undefined { return NO_STUFF.test(target) || BUILT.test(target) ? undefined : stuffIn(target) }
  #spots(what: string | undefined, s: At): Spot[] { return what && Object.hasOwn(this.#f.spots, what) ? [...this.#f.spots[what]!].sort((a, b) => off(a, s) - off(b, s)) : [] }
  /** The nearest spot that he knows for this word. Not where he saw that nothing was left a short time ago or stands now, and not when the season gives none. For walk_to. */
  find(target: string, s: State, now: number): { x: number; z: number } | undefined {
    const what = this.#kind(target), p = this.#spots(what, s).find(p => !p.none || (now - p.at > BACK && off(p, s) > ONE_SPOT))
    return p && given(what!, s, now) ? { x: p.x, z: p.z } : undefined
  }
  /** What he knows of the nearest place with this, when find() gives none: for "You do not know a place with ...", which is not true then. With now also why he does not go, when the season is why. */
  knows(target: string, s: State, now?: number): string | undefined {
    const what = this.#kind(target), p = this.#spots(what, s)[0]
    return p && this.#why(what!, p, s, now)
  }
  #why(what: string, p: Spot, s: State, now?: number): string | undefined {
    const says = this.#says(what, p, s)
    return says && now !== undefined && isMaterial(what) && !given(what, s, now) ? `${says} ${seasonSays([what], s, now)}` : says
  }
  /** One sentence for a work that lacks stuff: where he knew it. lacks: see works() in present.ts. The first part of which he knows a place that was not empty, and of its kinds the place nearest to the work: not to him, so it is the same at each step. Only when there is none, an empty place. Nothing when he stands so near to such a place that his look names what lies there. */
  forWork(lacks: readonly (readonly string[])[], work: At, s: State, now: number): { kind: string; says: string } | undefined {
    const all = lacks.flatMap((names, part) => [...new Set(names.map(n => this.#kind(n)))].flatMap(k => this.#spots(k, work).map(p => ({ k: k!, p, part, none: !!p.none || !given(k!, s, now) })))).sort((a, b) => Number(a.none) - Number(b.none) || a.part - b.part || off(a.p, work) - off(b.p, work))
    const it = all.find(o => this.#says(o.k, o.p, s))
    return !it || all.some(o => o.part === it.part && (o === it || !o.none) && off(o.p, s) < NAMED) ? undefined : { kind: it.k, says: this.#why(it.k, it.p, s, now)! }
  }
  /** The sentence without the place, when the name that he gave the place cannot stand in a fact. */
  #says(what: string, p: Spot, s: State): string | undefined {
    const had = this.#words.get(p), { places } = s.seen
    if (had?.places === places) return had.text
    const text = [true, false].map(where => spotSays(what, p, s, where)).find(t => t && isFact(t))
    this.#words.set(p, { places, text }); return text
  }

  /** A fact for the first open step of the plan he works on, when the step names what the season does not give and he has none of it. */
  step(text: string, s: State, now: number): Fact | undefined {
    const none = allNotNow(text, s, now).filter(k => !has(s, k)).slice(0, 2)
    return none.length ? { key: `step ${text.slice(0, 80)} ${none.join()} ${seasonSays(none, s, now).split(',')[0]}`, text: seasonSays(none, s, now), weight: 0.2 } : undefined
  }

  /** Why this step waits: it is about finding or eating what the land gives in another part of the year, it names nothing else, and he has none of it. In doubt it does not wait. */
  waits(text: string, s: State, now: number): string | undefined {
    const none = allNotNow(text, s, now)
    return none.length && onlyGets(text) && allNamed(text).length === none.length && !none.some(k => has(s, k)) ? seasonSays(none.slice(0, 2), s, now) : undefined
  }

  /** Once a day, in the light: one of the kinds that he took most often, has none of, and does not stand at. Not the one that stands beside his work in this look, and nothing in nearly the same words: that would be left out there, and the fact of this day would be gone. */
  tell(s: State, now: number): Fact[] {
    if (this.#f.day === dayOf(now) || !isLight(now, s)) return []
    const work = grows('sense') ? placeForWork(s, this, now) : undefined, all = Object.entries(this.#f.spots).map(([k, all]) => ({ k, all, n: all.reduce((n, p) => n + (p.by === 'took' ? p.n : 0), 0) })).filter(o => o.n && STUFF[o.k] && o.k !== work?.kind && given(o.k, s, now) && !has(s, o.k) && !o.all.some(p => off(p, s) < HERE))
      .map(({ k, n }) => { const all = this.#spots(k, s), p = all.find(p => !p.none && p.by === 'took') ?? all.find(p => !p.none) ?? all[0]!, id = `${k} ${Math.round(p.x)},${Math.round(p.z)}${p.none ? ' none' : ''}`; return { k, n, p, id, times: this.#f.heard?.[id] ?? 0 } }).filter(o => o.times < AGAIN.length).sort((a, b) => b.n - a.n || (a.k < b.k ? -1 : 1)), often: typeof all = []
    for (const o of all) { if (often.length === KINDS_TOLD) break; if (!work || !alike(this.#says(o.k, o.p, s) ?? '', work.says)) often.push(o) } // one after the other: each sentence takes time
    this.#about = new Map(often.map(o => [`where ${o.k}`, o.id]))
    return often.flatMap(({ k, p, times }, i) => {
      const text = this.#says(k, p, s)
      return text ? [{ key: `where ${k}`, text, weight: 0.3 - 0.01 * i, again: AGAIN[times]!, spots: [[p.x, p.z]] }] : []
    })
  }
  told(keys: readonly string[], now: number): void {
    const heard = { ...this.#f.heard }, all = keys.filter(k => k.startsWith('where '))
    for (const k of all) { const id = this.#about.get(k), n = id && heard[id]; if (id) { delete heard[id]; heard[id] = (n || 0) + 1 } }
    if (all.length) this.#set({ ...this.#f, day: dayOf(now), heard: Object.fromEntries(Object.entries(heard).slice(-MOST_HEARD)) })
  }

  /** What he took and saw since the last pulse. At the first one also all from before. */
  pulse(s: State, now: number): void {
    const { taken, dug } = s, { things } = s.seen, start = !this.#things
    if (things === this.#things && taken === this.#taken && dug === this.#dug && !this.#old.length) return
    const news: News[] = []
    for (const [now_, was] of [[taken, this.#taken], [dug, this.#dug]] as const) if (now_ && now_ !== was) for (const [id, t] of Object.entries(now_)) if (was?.[id]?.at !== t.at && this.mine(id, t.at)) news.push({ id, at: this.#body.grown?.by('sprout', p => p.when(id)) ?? t.at, by: 'took', many: things[id] })
    news.sort((a, b) => a.at - b.at)
    if (things !== this.#things) for (const id in things) if (things[id] !== this.#things?.[id]) news.push({ id, at: start ? s.born : now, by: 'saw', many: things[id] })
    this.#things = things; this.#taken = taken; this.#dug = dug
    let spots = this.#f.spots
    if (start) this.#old = news
    else for (const o of news) spots = this.#learn(spots, o, s)
    if (this.#old.length) {
      const pieces = new Set<string>(), rest: News[] = []
      for (const o of this.#old) { const piece = o.id.split(':')[0]!; if (pieces.size < PIECES) pieces.add(piece); if (pieces.has(piece)) spots = this.#learn(spots, o, s); else rest.push(o) }
      this.#old = rest
    }
    if (spots !== this.#f.spots) this.#set({ ...this.#f, spots })
  }
  #learn(spots: LoreFile['spots'], { id, at, by, many }: News, s: State): LoreFile['spots'] {
    if (id.endsWith(':far')) return spots // only a colour far away
    const raw = isRawPlace(id), src = raw ? undefined : sourceOf(id), d = raw ? rawOf(id) : undefined, what = src?.what ?? (d && keyOf(rawAt(id)!)), p = src?.at ?? d?.stand
    if (!what || !p) return spots // grubs, and a raw kind that he has never had
    if (what === 'fish') by = 'saw' // his trap takes fish too, when he is not there
    const [x, z] = p, seen = s.seen.things[id] ?? many
    if (by === 'took' || seen) spots = keepSpot(spots, what, { x, z, at, n: 1, by }, by === 'saw' ? APART : 0)
    const had = spots[what]?.find(o => Math.hypot(o.x - x, o.z - z) < ONE_SPOT)
    if (!had || seen === undefined) return spots
    const none = !seen && (raw || !sourcesNear([had.x, had.z], ONE_SPOT).some(o => o.what === what && s.seen.things[o.id]! > 0))
    if (none === !!had.none) return spots
    const { none: _, ...rest } = had
    return { ...spots, [what]: spots[what]!.map(o => (o === had ? { ...rest, ...(none && { none: true as const, at: Math.max(had.at, at) }) } : o)) }
  }

  held(): void {} // the land went on in that time, as it does for state.taken
  wentBack(now: number, by: number): void { this.#set({ ...this.#f, spots: setBack(this.#f.spots, now, by) }) }
  close(): void { this.#old = [] }
  #set(f: LoreFile) { this.#f = f; if (Object.keys(f.spots).length) saveLater(this.#file, f) } // before the first spot there is no file
}
/** Does he have some of it: in his paws or in a heap of his, also dried or cooked? */
const has = (s: State, what: string): boolean => [s.carry, ...s.heaps.map(h => h.has)].some(g => Object.keys(g).some(k => k === what || k === `dried ${what}` || k === `cooked ${what}`))
