import { isHis } from '../shared/visible.ts'
import { join } from 'node:path'
import { readFileSync, rmSync } from 'node:fs'
import { hogAt } from '../shared/animals.ts'
import { treesNear } from '../shared/land.ts'
import { GREY, GROWN, yearsOf } from '../shared/age.ts'
import { DAY, dayNumber, dayOf, HOUR, hourOf } from '../shared/clock.ts'
import { groundOf } from '../shared/craft.ts'
import { homeAt, homesOf, roofed } from '../shared/made.ts'
import { dayStart, indexAt, OFF, wayOf, type Break, type Mark, type Moment } from '../shared/past.ts'
import { degreesAt, rainAt, rainbow, snowfall, sunAt } from '../shared/seasons.ts'
import { knownPlaces } from '../shared/seen.ts'
import { live, needs, pathLength, poseAt, SPEED } from '../shared/state.ts'
import { about, daysFor, largestNew, numberOf, OF, sentence, tell, type Best, type Big, type Facts, type Of, type Own, type Scene, type Spot, type Story, type Tale } from '../shared/story.ts'
import { called } from './begun.ts'
import { append } from './keep.ts'
import type { Kept } from './past.ts'
import { eventsOf, plainFood, scenesOf } from './scenes.ts'

/** Raise this when the facts of a day are found in another way. Then they are made again, one day at a time. */
const RULE = 5
const STEP = 2 * 60_000 // it looks at the day in such steps
const NEAR = 9, CLOSE = 2.6, KEEP = 12, SCENES = 10 // metres to a place, metres to the hedgehog, moments of one day, and scenes of it for the time away
const FIRST = ', for the first time', FIRSTS = new RegExp(`${FIRST}$`)

/** What an event counts as, how good it is for a story, and what it is about. Only events that a window gets come here. A new kind of event needs nothing here: its first time is told in its own words. */
const KINDS: [key: string, is: RegExp, k: number][] = [
  ['built', /^(?:Built|Finished) (.+)$/, 46], ['nofire', /^Tried to make a fire/, 0], ['fire', /^Made a fire/, 20], ['made', /^Made (.+)$/, 40], ['fail', /^Tried (?:something|to (.+))\. It did not work/, 0],
  ['nofish', /^Caught no fish/, 0], ['fish', /^Caught (?:a|\d+) fish|^Gathered \d+ fish/, 30], ['fed', /^(?:Gave food to|Put food on the grass for) (.+)$/, 38], ['cooked', /^Cooked (.+?)(?: over the fire)?$/, 27], ['mended', /^Mended (.+)$/, 24],
  ['song', /^Sang a song/, 25], ['drew', /^Drew a picture/, 36], ['planted', /^Planted /, 33], ['harvest', /^Harvested (.+)$/, 36], ['letter', /^Put a letter in the mailbox/, 40], ['wrote', /^Wrote /, 0], ['drank', /^Drank water/, 0], ['washed', /^Washed/, 0], ['ate', /^Ate (.+)$/, 0],
]
const FIRST_K: Record<string, number> = { built: 70, made: 66, fire: 72, fish: 64, cooked: 60, drew: 60, song: 50, planted: 56, harvest: 58, letter: 56, fed: 60 }
const DULL = /^(Tried|Changed|Caught no|Ate|Drank|Gathered|Worked|Laid|Put|Picked|Said|Walked|Washed|Wrote)\b/ // a first time of these is on the list, or not even there. What he changed is told by no word and seen in no picture
/** Can one see far from here, away from the sun, where a rainbow stands? */
const free = (p: { x: number; z: number }, sun: number) => { const a = (sun * Math.PI) / 180, [dx, dz] = [Math.sin(a), -Math.cos(a)]; return !treesNear(p.x, p.z, 16).some(t => { const on = (t.x - p.x) * dx + (t.z - p.z) * dz; return on > -8 && Math.abs((t.x - p.x) * dz - (t.z - p.z) * dx) < 1.8 + 0.7 * Math.max(0, on) }) }
/** The best step of a scene, under the name of the scene. Of two as good the newest, so of a new house its door and not its first post. */
const bestOfScene = ({ name, steps }: Scene): Best[] => { const s = [...steps].sort((a, b) => b.k - a.k || b.shot.at - a.shot.at)[0]; return s ? [{ line: name, big: s.big, theme: s.theme, k: s.k, shot: s.shot }] : [] }
const inc = (r: Record<string, number>, k: string, n = 1) => { r[k] = (r[k] ?? 0) + n }
const round = (n: number, k = 100) => Math.round(n * k) / k
const tidyAll = (r: Record<string, number>) => Object.fromEntries(Object.entries(r).map(([k, n]) => [k, round(n)]))

/**
 * What a day, or a part of it, was. list: the moments of that day as a window may know them, so nothing private can get into a story by mistake. marks: the big moments, as a window gets them.
 */
export function factsOf(list: Moment<Kept>[], marks: Mark[], from: number, to: number): Facts | null {
  const inside = list.filter(m => m.t < to), last = inside.at(-1)
  if (!last || to <= from) return null
  const s1 = last.v.state, begin = inside[Math.max(0, indexAt(inside, from))]!.v.state, noon = Math.min(dayStart(dayOf(from)) + DAY / 2, to)
  const f: Facts = {
    v: RULE, d: dayOf(from), from, to, day: dayNumber(s1.born, from), age: round(Math.max(0, (noon - (s1.away ?? 0) - (s1.born - hourOf(s1.born) * HOUR)) / DAY)),
    hours: { seen: 0, asleep: 0, rain: 0, wet: 0, snow: 0, hog: 0 }, cold: 99, walked: 0, happy: 0, stands: 0, made: s1.made ?? 0, voices: 0, far: { m: 0, name: '' },
    did: {}, ate: {}, mended: {}, spots: {}, gone: [], firsts: [], hog: s1.wild.hog.name, step: yearsOf(s1, to) < GROWN ? 'young' : yearsOf(s1, to) < GREY ? 'grown' : 'old', big: [], said: [], drew: [], view: null,
  }
  const big: Big[] = [], put = (b: Big) => void big.push({ ...b, x: round(b.x, 10), z: round(b.z, 10) }), hogName = f.hog ?? 'the hedgehog'
  const at = (t: number) => { const s = inside[Math.max(0, indexAt(inside, t))]!.v.state, p = poseAt(s, t); return { x: p.x, z: p.z } }

  // ---- what he did
  const seen: string[] = [], row: Record<string, { n: number; from: number; at: number; won?: true; acts: string[] }> = {}
  const news = new Set(marks.filter(m => FIRSTS.test(m.text)).map(m => `${m.at} ${m.text.replace(FIRSTS, '')}`))
  for (const { at: t, text, i } of eventsOf(inside, from, to)) {
    seen.push(text)
    const m = inside[i]!, e = { at: t }, said = /^Said: "([^]*)"$/.exec(text)
    if (said) { f.said.push({ at: e.at, text: said[1]! }); continue }
    const a = inside[i - 1]?.v.state.activity, start = a && 'start' in a && typeof a.start === 'number' && a.kind !== 'idle' ? Math.max(a.start, e.at - 6 * HOUR) : e.at - 15_000
    const here = at(e.at), first = news.has(`${e.at} ${text}`), hit = KINDS.map(([key, is, k]) => { const g = is.exec(text); return g && { key, k, of: g[1] } }).find(Boolean)
    if (a?.kind === 'walk' && text.startsWith('Walked to ')) {
      const n = pathLength(a.path) + (a.before ?? 0)
      if (n >= 60) put({ key: 'far', at: e.at, from: e.at - Math.min(90, n / (SPEED * (a.tempo ?? 1))) * 1000, ...here, k: Math.min(60, 26 + n / 14), of: a.to, n: Math.round(n) })
    }
    if (/^(Sat down|Laid down to rest)/.test(text)) inc(f.did, 'rest')
    // What he built is found by its name and its time, so the story knows how large it is and if it still stands.
    const thing = hit?.key === 'built' ? m.v.state.built.find(b => b.left <= 0 && Math.abs(b.at - e.at) < 1000 && `the ${called(b)}` === hit.of) : undefined, home = thing?.site && homesOf(m.v.state.built).find(h => h.id === thing.site)
    const more = { ...(thing && { thing: thing.site ?? thing.id, size: round(groundOf(thing)) }) }, whose = home ? ` of his ${home.kind}` : '', good = home || /house|roof|door|shelter|cover/.test(text) ? 14 : 0
    if (first && isHis(text) && !DULL.test(text)) { f.firsts.push(text); put({ key: 'first', at: e.at, from: start, ...here, k: (FIRST_K[hit?.key ?? ''] ?? 48) + (hit?.key === 'built' || hit?.key === 'made' ? good : 0), of: text.slice(0, 1).toLowerCase() + text.slice(1) + whose, ...more }) }
    if (!hit) continue
    const { key, of } = hit
    inc(f.did, key)
    if (key === 'ate') inc(f.ate, plainFood(of!))
    if (key === 'mended') inc(f.mended, of!)
    if (key === 'fail' && of) inc((f.tried ??= {}), of)
    if (key === 'drew') f.drew.push(e.at)
    if (key === 'fail' || key === 'nofire' || key === 'nofish') {
      const r = (row[key] ??= { n: 0, from: start, at: e.at, acts: [] })
      if (!r.won) { r.n++; r.at = e.at; if (a?.kind === 'try') r.acts.push(a.act) }
    } else if (key === 'fire' && row.nofire) { if (!row.nofire.won) Object.assign(row.nofire, { won: true, at: e.at }) } else if (key === 'fish' && row.nofish) { if (!row.nofish.won) Object.assign(row.nofish, { won: true, at: e.at }) }
    if (hit.k && !first) put({ key, at: e.at, from: start, ...here, k: hit.k + (key === 'built' || key === 'made' ? good : 0), ...(of && { of: of + whose }), ...more, ...(key === 'mended' && { n: 1 }) })
  }
  for (const [key, r] of Object.entries(row)) if (r.n >= 3) {
    // One name for what he tried only when it was always the same.
    const acts = new Set(r.acts)
    put({ key, at: r.at, from: Math.max(r.from, r.at - HOUR), ...at(r.at), k: Math.min(62, 30 + 4 * r.n + (r.won ? 6 : 0)), n: r.n, ...(key === 'fail' && acts.size === 1 && r.acts.length === r.n && { of: r.acts[0] }), ...(r.won && { won: true }) })
  }
  for (const m of marks) if (m.at >= from && m.at < to) {
    if (m.kind === 'end' || m.kind === 'back') { inc(f.did, m.kind); put({ key: m.kind, at: m.at, from: m.at - 20_000, ...at(m.at), k: 100, of: m.text.replace(FIRSTS, '').slice(0, 1).toLowerCase() + m.text.replace(FIRSTS, '').slice(1) }) }
    if (m.kind === 'ill' && /^Was (in danger|almost dead) from/.test(m.text)) put({ key: 'danger', at: m.at, from: m.at - 20_000, ...at(m.at), k: 80, of: m.text.replace(FIRSTS, '').replace(/^W/, 'w') })
  }
  f.walked = Math.round(wayOf(inside.map(m => ({ t: m.t, s: m.v.state })), to, SPEED).reduce((n, w) => n + pathLength(w), 0) - wayOf(inside.map(m => ({ t: m.t, s: m.v.state })), from, SPEED).reduce((n, w) => n + pathLength(w), 0))

  // ---- somebody spoke. Only when, never what.
  const heard = [...new Set(inside.flatMap(m => m.v.state.heard))].filter(t => t >= from && t < to).sort((a, b) => a - b)
  heard.forEach((t, i) => {
    if (i && t - heard[i - 1]! < HOUR) return
    const reply = f.said.find(e => e.at > t && e.at - t < HOUR / 3 && e.text.length < 120)
    f.voices++
    put({ key: 'visit', at: reply?.at ?? t, from: t - 4000, ...at(reply?.at ?? t), k: reply ? 45 : 33, ...(reply && { of: reply.text }) })
  })

  // ---- how the day was, one look every few minutes
  const home = homesOf(s1.built)[0], [hx, hz] = home ? [home.x, home.z] : s1.land.at
  let places: ReturnType<typeof knownPlaces> = [], of: Kept | undefined, hogNear = 0, viewed = -1, wet = 0, snow = 0, best = 0
  for (let t = from + STEP / 2; t < to; t += STEP) {
    const i = indexAt(inside, t), m = inside[i]
    if (!m || t - m.t > OFF || m.v.state.died) continue
    const s = m.v.state, h = STEP / HOUR, p = poseAt(s, t), asleep = s.activity.kind === 'sleep', roof = homeAt(s.built, p.x, p.z), out = !(roof && roofed(roof)), rain = rainAt(t, s), white = snowfall(t, s)
    f.hours.seen += h; if (asleep) f.hours.asleep += h
    if (rain > 0.1) { f.hours.rain += h; if (out) f.hours.wet += h }
    if (white > 0.1) f.hours.snow += h
    f.cold = Math.min(f.cold, round(degreesAt(t, s), 10))
    if (Math.floor(t / STEP) % 6 === 0) { const l = live(s, t); f.happy += needs(l, t).happy; viewed++ }
    if (of !== m.v) { of = m.v; places = knownPlaces(s) }
    if (!asleep) {
      let spot: string | undefined, least = NEAR
      for (const o of places) if (!/\bheap$/.test(o.name)) { const d = Math.hypot(o.at[0] - p.x, o.at[1] - p.z); if (d < least) { least = d; spot = o.name } }
      if (spot) inc(f.spots, spot, h)
      const away = Math.hypot(p.x - hx, p.z - hz)
      if (away > f.far.m) f.far = { m: Math.round(away), name: spot ?? '' }
    }
    const g = hogAt(s.wild.hog, t, s.built)
    if (g.does !== 'den' && Math.hypot(g.x - p.x, g.z - p.z) < CLOSE) { f.hours.hog += h; if (!hogNear && !asleep) put({ key: 'hog', at: hogNear = t, from: t - 25_000, x: p.x, z: p.z, k: 37, of: hogName }) }
    if (rain > 0.25 && out && !asleep && ++wet === 3) put({ key: 'rain', at: t, from: t - 60_000, x: p.x, z: p.z, k: 31 })
    if (rain > 0.25 && out && asleep && !f.did.wetsleep) { inc(f.did, 'wetsleep'); put({ key: 'wetsleep', at: t, from: t - 60_000, x: p.x, z: p.z, k: 34 }) }
    if (white > 0.25 && out && !asleep && ++snow === 2) put({ key: 'snow', at: t, from: t - 60_000, x: p.x, z: p.z, k: 40 })
    if (!asleep && !f.did.rainbow && rainbow(t, s) > 0.45 && free(p, sunAt(t, s).azimuth)) { inc(f.did, 'rainbow'); put({ key: 'rainbow', at: t, from: t - 30_000, x: p.x, z: p.z, k: 48 }) }
    // The best light for a still picture: low sun, no rain, and he is awake under the sky.
    const sun = sunAt(t, s).elevation, good = (sun > 4 && sun < 24 ? 3 : sun >= 24 ? 1.5 : 0) + (asleep ? 0 : 2) + (rain > 0.05 ? 0 : 1) + (out ? 0.8 : 0) - (roof ? 1.5 : 0) + (['idle', 'rest', 'eat', 'draw', 'sing', 'work', 'try'].includes(s.activity.kind) ? 0.7 : 0) + (Math.hypot(p.x - hx, p.z - hz) < 14 ? 0.8 : 0)
    if (good > best) { best = good; f.view = { at: Math.round(t), x: round(p.x, 10), z: round(p.z, 10) } satisfies Spot }
  }
  f.happy = viewed >= 0 ? round(f.happy / (viewed + 1), 1) : 0
  const now = new Map(s1.built.map(b => [b.id, b]))
  f.there = [...new Set(s1.built.filter(b => !b.held).map(b => b.site ?? b.id))]
  f.stands = s1.built.filter(b => !b.held && b.what !== 'mailbox').length
  f.gone = [...new Set(begin.built.filter(b => !now.has(b.id) && !seen.includes(`Took the ${b.name} apart`)).map(b => b.name))].slice(0, 6)
  for (const k of ['hours', 'did', 'ate', 'mended', 'spots'] as const) Object.assign(f, { [k]: k === 'spots' ? Object.fromEntries(Object.entries(tidyAll(f.spots)).sort((a, b) => b[1] - a[1]).slice(0, 8)) : tidyAll(f[k]) })
  // Mending the same thing again is one moment, and no more than some of one kind stay.
  const mends = big.filter(b => b.key === 'mended'), much = Object.entries(f.mended).sort((a, b) => b[1] - a[1])[0], rest = big.filter(b => b.key !== 'mended'), m = much && mends.findLast(b => b.of === much[0])
  if (m) rest.push({ ...m, n: much[1], k: m.k + 4 * (much[1] - 1) })
  const many = new Map<string, number>(), sure = largestNew(rest, f.there)
  f.big = rest.sort((a, b) => Number(b === sure) - Number(a === sure) || b.k - a.k || b.at - a.at).filter(b => { const kind = about(b), n = (many.get(kind) ?? 0) + 1; many.set(kind, n); return n <= (b.key === 'first' || ['built', 'made'].includes(b.key) ? 4 : 1) }).slice(0, KEEP).map(b => ({ ...b, k: Math.round(b.k), at: Math.round(b.at), from: Math.round(Math.max(from, Math.min(b.from, b.at - 4000))) }))
  f.said = f.said.sort((a, b) => sentence(b.text) - sentence(a.text)).slice(0, 2)
  f.drew = f.drew.slice(-1)
  f.best = scenesOf(list, marks, from, to, f.big).scenes.flatMap(bestOfScene).sort((a, b) => b.k - a.k).slice(0, SCENES).sort((a, b) => a.shot.at - b.shot.at)
  return f
}

type Source = { days(): number[]; today(): number; now(): number; open(d: number): { list: Moment<Kept>[]; marks: Mark[] }; name(): string; born(): number; breaks(): Break[] }

/** Keeps the facts of each day that is over in one line of DATA_DIR/past/wrapped.jsonl, and makes the stories from them. The file can always be made again. */
export class Wrapped {
  #file: string
  #from: Source
  #days = new Map<number, Facts | null>() // null: a day that cannot be read
  #ready = new Map<string, Story>()

  constructor(folder: string, from: Source) {
    this.#file = join(folder, 'wrapped.jsonl'); this.#from = from
    let text = '', old = false
    try { text = readFileSync(this.#file, 'utf8') } catch { /* not there yet */ }
    for (const l of text.split('\n')) if (l) try { const f = JSON.parse(l) as Facts; if (f.v === RULE) this.#days.set(f.d, f); else old = true } catch { /* cut by a crash */ }
    if (old && !this.#days.size) rmSync(this.#file, { force: true })
  }

  /** Makes the facts of one day that has none yet, the newest first. True when it did something, so ask again after a rest. */
  work(): boolean {
    const today = this.#from.today(), d = this.#from.days().filter(d => d < today && !this.#days.has(d)).sort((a, b) => b - a)[0]
    if (d === undefined) return false
    const f = this.#of(d, dayStart(d), dayStart(d + 1))
    this.#days.set(d, f)
    if (f) append(this.#file, JSON.stringify(f) + '\n')
    this.#ready.clear()
    return true
  }
  /** full: with all its scenes, for the story of that day. They are not on the disk, because a story of a year reads the facts of all its days. */
  #open(d: number, from: number, to: number, full = false, had?: Facts): { facts: Facts; tale?: Tale } | null {
    try {
      const { list, marks } = this.#from.open(d), start = had?.from ?? Math.max(from, list[0]?.t ?? from), facts = had ?? factsOf(list, marks, start, to)
      return facts && { facts, ...(full && { tale: scenesOf(list, marks, start, to, facts.big) }) }
    } catch (e) { console.error(`Day ${d} could not be told:`, e instanceof Error ? e.message : e); return null }
  }
  #of(d: number, from: number, to: number): Facts | null { return this.#open(d, from, to)?.facts ?? null }

  /** The story of a time, or null when there is nothing to tell yet. since: only for "away". own: what only the owner gets, for a time. */
  story(of: Of, since = 0, own?: (from: number, to: number) => Own, which?: number): Story | null {
    const now = this.#from.now(), today = this.#from.today(), key = `${of} ${of === 'away' ? since : ''} ${!!own} ${which ?? ''}`, had = this.#ready.get(key)
    // What was taken back later, he did not live, so it is in no story.
    const breaks = this.#from.breaks(), real = (f: Facts | null): f is Facts => !!f && !breaks.some(b => (f.from + f.to) / 2 > b.to && (f.from + f.to) / 2 < b.at)
    const full = [...this.#days.values()].filter(real).sort((a, b) => a.d - b.d)
    // The day that is not over yet can be asked for as soon as there is something of it.
    const going = this.#from.days().includes(today) && now - dayStart(today) > HOUR / 2 ? dayNumber(this.#from.born(), now) : undefined
    /** Which others can be told changes also while a story stays the same, so it is no part of what is kept. */
    const beside = (s: Story): Story => {
      if (of === 'away') return s
      const no = numberOf(of), more = of === 'day' && going !== undefined
      return { ...s, others: [...new Set([...full.filter(f => f.hours.seen > 0).map(no), s.which!, ...(more ? [going] : [])])].sort((a, b) => a - b), ...(more && { now: going }) }
    }
    if (had) return beside(had)
    let days: Facts[] = [], before: Facts[] = [], all = false, tale: Tale | undefined
    const soFar = () => { const o = this.#open(today, dayStart(today), now, of === 'day'); tale = o?.tale; days = [o?.facts ?? null].filter(real); all = false }
    if (of === 'away') {
      const from = Math.max(since || now - 3 * DAY, now - 48 * DAY), first = dayOf(from)
      const part = (d: number) => (this.#from.days().includes(d) ? [this.#of(d, Math.max(from, dayStart(d)), Math.min(now, dayStart(d + 1)))].filter(real) : [])
      days = [...part(first), ...full.filter(f => f.d > first && f.d < today), ...(first === today ? [] : part(today))]
    } else if (of === 'day' && which !== undefined && which === going) soFar()
    else {
      ({ days, before, all } = daysFor(of, full, which))
      if (!days.length && which === undefined) soFar() // his first day is not over yet
      else if (of === 'day' && days[0]) tale = this.#open(days[0].d, days[0].from, days[0].to, true, days[0])?.tale
    }
    days = days.filter(f => f.hours.seen > 0 || f.big.length)
    if (!days.length) return null
    const told = tell({ of, name: this.#from.name(), born: this.#from.born(), days, before, all, since: since > 0, ...(tale && { tale }), own: own?.(days[0]!.from, days.at(-1)!.to) })
    if (of !== 'away') told.which = numberOf(of)(days.at(-1)!)
    if (all) this.#ready.set(key, told)
    return beside(told)
  }
  /** For GET past/wrapped. */
  asked(ask: URLSearchParams, own?: (from: number, to: number) => Own): Story | null {
    const of = (ask.get('of') ?? 'day') as Of, since = ask.get('since') ?? '', n = ask.get('n') ?? '', now = this.#from.now()
    if (!OF.includes(of) || (since && !/^\d{13}$/.test(since)) || (n && !/^\d{1,6}$/.test(n))) return null
    return this.story(of, since ? Math.floor(Math.min(now - HOUR / 2, Number(since)) / 60_000) * 60_000 : 0, own, n ? Number(n) : undefined)
  }
}

/** The best line that he said to himself in a time, and his last dream in it. */
export function ownOf(steps: Iterable<{ at: number; kind: string; self?: string[] }>, dreams: readonly { at: number; text: string }[], from: number, to: number): Own {
  let thought: Own['thought'], most = 1
  for (const s of steps) { if (s.at < from) break; if (s.kind === 'thought' && s.at < to) for (const text of s.self ?? []) { const k = sentence(text); if (k > most) { most = k; thought = { at: s.at, text } } } }
  const dream = dreams.findLast(d => d.at >= from && d.at < to + DAY / 2)
  return { ...(thought && { thought }), ...(dream && { dream: { at: dream.at, text: dream.text } }) }
}
