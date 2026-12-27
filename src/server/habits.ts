import { DAY, dayOf, HOUR, hourOf, MINUTE, partOfDay } from '../shared/clock.ts'
import { asAlways, gaveNothing, notices, ofThings, strengthOf, STRONG, told, type Doing, type Habit, type Habits, type KeptHabits } from '../shared/habits.ts'
import { stuff } from '../shared/craft.ts'
import { waterNear, type Place, type Pt } from '../shared/land.ts'
import { WET } from '../shared/landmarks.ts'
import { exposure, hash } from '../shared/made.ts'
import { knownPlaces, placesFrom } from '../shared/seen.ts'
import { grows } from '../shared/grow.ts'
import { isLight, rainAt } from '../shared/seasons.ts'
import { isSpeech } from '../shared/speech.ts'
import { STARTLED, needs, pathLength, poseAt, type Activity, type State } from '../shared/state.ts'
import { chance } from '../shared/weather.ts'
import { aside, step } from './faults.ts'
import type { Clock } from './time.ts'
import type { NeedKey, Worst } from '../shared/need.ts'
import { HELPS, type Gave, type Tended, type Tending, type Tie } from '../shared/ties.ts'
import { EACH_AT, type Each } from './wishes.ts'

// What he does himself, as the events of the world tell it.
const DID: [RegExp, string][] = [
  [/^Drank water/, 'drink'], [/^Washed/, 'wash'], [/^Sat down/, 'rest'], [/^Used the latrine/, 'toilet'], [/^Ate /, 'eat'], [/^Drew a picture/, 'draw'], [/^(Built|Worked on|Mended)/, 'build'], [/^(Gathered|Harvested)/, 'gather'],
  [/^Cooked/, 'cook'], [/^Wrote (?!in the diary)/, 'write'], [/^Sang/, 'sing'], [/^Planted/, 'plant'], [/^Watered/, 'water'], [/^Made a fire/, 'light'], [/^Made /, 'craft'],
]
const GROWS = 0.22, MOST = 60, SHORT = 1.5 * HOUR // so long after a thing the next one belongs to it
export const A_DAY = 3, BETWEEN = 1.5 * HOUR // how often the body does something alone in one of his days, and the time between
const LOOK = 15_000, FREE = 25_000 // it looks so often, and he must have been free for so long
const QUIET = 4 * 60_000 // after a talk
// With "needs":
export const MEANT = 0.3 // the strength of a habit that he decided himself
export const GREW = { gave: 0.33, empty: 0.11 } as const // so much of the rest it grows on a day with a run that gave something, or nothing
export const TIRED_OF = 4, FURTHEST_ALONE = 150, A_DAY_TENDS = 5 // empty runs in a row until the body does it no more, metres, and how often the body does something alone in a day
const FEEDS: ReadonlySet<string> = new Set(['fish trap', 'garden bed']) // they are there for food, also when they gave none yet
const MEAN = 0.3 // so far the slow mean moves with one day
const OVER = HOUR // so long after he came, what it gave has been taken
const EASES: Partial<Record<string, NeedKey>> = { drink: 'water', eat: 'food', toilet: 'toilet', wash: 'clean' } // the small things that end a need
type Thing = Pick<Tie, 'id' | 'name'>
/** The same thing done, at whatever time. Two of his things can have one name, so there the id counts. */
const same = (a: Pick<Habit, 'act' | 'place' | 'tie'>, b: Pick<Habit, 'act' | 'place' | 'tie'>) => a.act === b.act && (a.act === 'tend' ? a.tie === b.tie : a.place === b.place)
const partIn = (at: number) => partOfDay(at).replace('late morning', 'morning')

export type Host = {
  state: State; now(): number; clock: Clock; readonly busy: boolean; changed(): void
  walkTo(target: string): string; drink(): string; wash(): string; eat(): string; relieve(): string; rest(minutes: number): string
  nameOf(on: string): string; standAt(name: string): Pt | undefined; emit(event: string, text: string): unknown; goesOn(): void
  // Only with "needs". Without them the body never looks after a thing alone:
  tend?(tie: string): Tending | undefined // begins nothing yet: next() does. undefined: he has no usual way with it
  tieOf?(tie: string): Tie | undefined
  worst?(): Worst | undefined // his worst need now
}

/** Habits come only from what he does himself. A strong one can start alone, while his mind is quiet. No requests to Claude. */
export class HabitKeeper {
  #w: Host
  #timer: (() => void) | undefined
  #tending: Tending | undefined // the run of doing. A new start of the program has none: then the habit ends where he stands
  #ending = false
  #not = { day: 0, ties: new Set<string>() } // no way there today, or too far
  constructor(world: Host) { this.#w = world; this.#beat() }
  get #h() { return this.#w.state.habits }
  stop() { this.#timer?.() }
  #beat(least = 0) { this.#timer = step(this.#w.clock, 'his habits', () => Math.max(LOOK, least), () => this.#tries(() => { this.consider() }, true), least => this.#beat(least)) }
  /** A habit that broke before it began is no habit that he does, and the next one waits as after a good one. */
  #tries(what: () => void, moves = false) { try { what() } catch (e) { const h = this.#h; h.ran = this.#w.now(); if (this.#w.state.activity.kind === 'idle') h.doing = null; else if (moves) this.#w.goesOn(); throw e } }
  /** A fault here must not stop his body. */
  #safe(what: () => void, moves = false) { aside('his habits', () => this.#tries(what, moves)) }

  // ---- counting

  /** Each event of the world goes through here. What the body does alone does not count. */
  saw(text: string) { this.#safe(() => this.#saw(text)) }
  #saw(text: string) {
    const h = this.#h, s = this.#w.state, now = this.#w.now(), a = s.activity
    if (h.doing || isSpeech(text)) return
    if (text === 'Woke up' || text === STARTLED) { h.last = { act: 'wake', at: now }; h.visit = null; return }
    const act = DID.find(([r]) => r.test(text))?.[1], place = /^Walked to/.test(text) ? knownPlaces(s).find(p => `Walked to the ${p.name}` === text || `Walked to ${p.name}` === text)?.name : undefined
    if (act) {
      h.visit = null
      if (act !== 'rest') return this.#count(act, this.#place(act))
      if (a.kind !== 'rest' || a.deep || a.until - a.start < HOUR / 20) return
      this.#count(act, a.on ? this.#w.nameOf(a.on) : this.#place(act), ((a.until - a.start) / HOUR) * 60)
    } else if (/^(Walked to|Went to sleep|Fell asleep)/.test(text)) {
      if (h.visit && now - h.visit.at > 75_000 && !h.all.some(o => o.act === 'tend' && o.place === h.visit!.place && o.went! >= h.visit!.at - MINUTE)) this.#count('visit', h.visit.place, undefined, h.visit.at)
      h.visit = place && !['bed', 'bed of leaves', 'latrine', 'shelf', 'table', 'heap', 'posts'].includes(place) ? { place, at: now } : null
    }
  }

  #place(act: string): string {
    const { x, z } = this.#w.state
    const near = placesFrom(this.#w.state).map(p => [Math.hypot(p.stand[0] - x, p.stand[1] - z), p] as const).sort((a, b) => a[0] - b[0])
    // Along the bank of a lake each spot is the lake.
    const water = (act === 'drink' || act === 'wash') && waterNear(x, z, 1.4) ? near.find(([d, p]) => d < 12 && this.#wet(p)) : undefined
    return water ? water[1].name : near[0] && near[0][0] < 2.2 ? near[0][1].name : ''
  }

  #wet(p: Place) { return !!p.id && WET.has(this.#w.state.seen.places[p.id]!.what) }
  /** Is there water at the place with this name? */
  #water(name: string) { return knownPlaces(this.#w.state).some(p => p.name === name && this.#wet(p)) }

  /** The times that an act now belongs to. */
  #whens(act: string, at: number) { const { last } = this.#h; return [`in ${partIn(at)}`, ...(last && last.act !== act && at - last.at >= 0 && at - last.at < SHORT ? [`after ${last.act}`] : [])] }

  /** of: the thing that he looked after. known: only what is a habit already counts. */
  #count(act: string, place: string, minutes?: number, at = this.#w.now(), of?: { tie: string; grew: number; known: boolean }) {
    const h = this.#h, now = this.#w.now(), day = dayOf(at)
    for (const when of this.#whens(act, at)) {
      let one = h.all.find(o => o.when === when && same(o, { act, place, tie: of?.tie }))
      if (!one && of?.known) continue
      if (!one) h.all.push(one = { when, act, place, strength: 0, at, days: [], hour: hourOf(at), ...(of && { tie: of.tie }) })
      if (one.days.at(-1) === day) continue // ten times on one day is still one day
      const s = strengthOf(one, at)
      Object.assign(one, { strength: s + (1 - s) * (of?.grew ?? GROWS), at, days: [...one.days, day].slice(-14), hour: one.days.length ? one.hour + (hourOf(at) - one.hour) * 0.3 : hourOf(at) })
      if (minutes) one.minutes = Math.round(one.minutes ? one.minutes + (minutes - one.minutes) * 0.3 : minutes)
    }
    h.last = { act, at }
    this.#few(now)
    this.#notice({ act, place, ...(of && { tie: of.tie }) }, now)
  }
  /** The weakest go. What he decided stays as long as he wants it. */
  #few(now: number) { const h = this.#h; if (h.all.length > MOST) h.all = h.all.map(o => [strengthOf(o, now) + (o.meant === undefined ? 0 : 1), o] as const).sort((a, b) => b[0] - a[0]).slice(0, MOST).map(o => o[1]) }

  /** One fact about himself, once for each thing that he does. */
  #notice(what: Pick<Habit, 'act' | 'place' | 'tie'>, now: number) {
    const all = this.#h.all.filter(o => same(o, what))
    if (what.act === 'toilet' || all.some(o => o.noticed)) return
    const one = all.filter(o => strengthOf(o, now) >= STRONG && (what.act !== 'tend' || o.days.length > 2)).sort((a, b) => strengthOf(b, now) - strengthOf(a, now))[0]
    if (!one) return
    one.noticed = true
    this.#tell(notices(one, now), true)
  }
  /** kept: it becomes a memory too. It goes only to him, not to the windows. */
  #tell(text: string, kept = false) {
    if (!text) return
    const h = this.#h
    h.facts = [...h.facts, text].slice(-4)
    if (kept) this.#w.emit('habit', text)
  }

  // ---- what he looks after (only with "needs")

  /** Ties calls it, by onTended(). came: he only stands beside it, and that counts when he meant to go there. seen: he looked into it or took from it: that is the run, and it counts as an empty one until it gives, when it is a thing that gives food. used: he put something into it, so it is not empty. gave: this run gave something. gone: the thing is not there any more, and its habits end. After TIRED_OF days with nothing in a row he hears of it once, with tell(). What the body does alone changes only gave and empty. */
  tended(tie: Thing, how: Tended, at: number): void { this.#safe(() => this.#tended(tie, how, at)) }
  #tended(tie: Thing, how: Tended, at: number) {
    const h = this.#h, of = () => h.all.filter(o => o.tie === tie.id)
    if (how === 'gone') { if (of().length) h.all = h.all.filter(o => o.tie !== tie.id); return }
    for (const o of of()) o.place = tie.name // he can call it something else now
    if (how === 'gave') {
      for (const o of of()) {
        if (o.went === undefined || at < o.went || at - o.went >= SHORT || o.well === dayOf(o.went)) continue
        Object.assign(o, { well: dayOf(o.went), gave: (o.gave ?? 0.5) + MEAN, empty: 0 }); delete o.tired
        // The day counted as an empty one until now.
        if (o.days.at(-1) === o.well) Object.assign(o, { strength: 1 - (1 - strengthOf(o, at)) * (1 - GREW.gave) / (1 - GREW.empty), at })
      }
      return this.#notice({ act: 'tend', place: tie.name, tie: tie.id }, at)
    }
    if (how === 'came' && !h.doing && !of().some(o => o.meant !== undefined)) return
    const land = this.#ofLand(tie.id), gives = this.#w.tieOf?.(tie.id)?.gave, food = !!(gives?.food || gives?.keeps) || this.#w.state.built.some(b => b.id === tie.id && FEEDS.has(b.what)) // a roof and a workbench are never empty
    if (land && !of().length) return // what he does at a place of the land is a habit of its own already
    const whens = this.#whens('tend', at)
    h.visit = null
    if (h.doing) h.last = { act: 'tend', at } // what he does next follows this, as after a walk of his own
    else { this.#settle(tie.id, at); this.#count('tend', tie.name, undefined, at, { tie: tie.id, grew: food ? GREW.empty : GROWS, known: land }) }
    for (const o of of()) {
      if (!whens.includes(o.when) && !(h.doing?.tie === tie.id && h.doing.when === o.when)) { if (o.meant !== undefined) o.went = at; continue } // at another hour he did it all the same
      if (food && (o.went === undefined || dayOf(o.went) !== dayOf(at))) Object.assign(o, { gave: (o.gave ?? 0.5) * (1 - MEAN), empty: (o.empty ?? 0) + 1 })
      o.went = at
      if (how === 'used' && o.empty) { o.empty = 0; delete o.tired }
    }
  }
  #ofLand(id: string) { const s = this.#w.state; return !s.built.some(b => b.id === id || b.site === id) && ![...s.fires, ...s.heaps].some(o => o.id === id) }
  /** "each day" has no time of its own. It gets the one in which he does it. */
  #settle(tie: string, at: number) {
    const h = this.#h, one = h.all.find(o => o.free && o.tie === tie), when = `in ${partIn(at)}`
    if (!one) return
    const had = h.all.find(o => o !== one && o.tie === tie && o.when === when)
    delete one.free
    if (!had) { one.when = when; return }
    Object.assign(had, { meant: one.meant, strength: Math.max(strengthOf(had, at), strengthOf(one, at)), at })
    h.all = h.all.filter(o => o !== one)
  }
  /** A run is over and gave nothing, again. */
  #tired(now: number) {
    for (const o of this.#h.all) if (o.when.startsWith('in ') && !o.tired && (o.empty ?? 0) >= TIRED_OF && now - o.went! > OVER) { o.tired = true; this.#tell(gaveNothing(o), true) }
  }

  /** A wish with "each ..." names this thing, one for each wish: the habit begins at MEANT. The same wish again with another time or another thing begins a new one, and what he did until now stays a plain habit. */
  means(wish: number, each: Each, tie: Thing, now: number): void {
    this.#safe(() => {
      const h = this.#h, when = each === 'day' ? undefined : `in ${each === 'night' ? 'evening' : each}`, had = h.all.find(o => o.meant === wish)
      if (had?.tie === tie.id && (!when || (!had.free && had.when === when))) { had.place = tie.name; return }
      this.#meansNot(wish)
      const one = h.all.filter(o => o.tie === tie.id && (when ? o.when === when : o.when.startsWith('in '))).sort((a, b) => strengthOf(b, now) - strengthOf(a, now))[0]
      if (one) { Object.assign(one, { meant: wish, place: tie.name, strength: Math.max(strengthOf(one, now), MEANT), at: now }); if (when) delete one.free; return }
      h.all.push({ when: when ?? 'in morning', act: 'tend', place: tie.name, strength: MEANT, at: now, days: [], hour: EACH_AT[each], tie: tie.id, meant: wish, ...(!when && { free: true as const }), ...(this.#ofLand(tie.id) && { land: true as const }) })
      this.#few(now)
    })
  }
  /** That wish is over, or it is a plain one again. What he does all the same stays a habit. */
  meansNot(wish: number): void { this.#safe(() => this.#meansNot(wish)) }
  #meansNot(wish: number) { const h = this.#h; for (const o of h.all.filter(o => o.meant === wish)) if (o.days.length) delete o.meant; else h.all = h.all.filter(p => p !== o) }
  /** Only these wishes have "each ..." now. A wish can end in many ways: by his word, in a dream, for a stronger one, or because he does not remember that day. */
  meansOnly(wishes: readonly number[]): void { for (const o of [...this.#h.all]) if (o.meant !== undefined && !wishes.includes(o.meant)) this.meansNot(o.meant) }
  /** The habit that this wish means. */
  meantBy(wish: number): Habit | undefined { return this.#h.all.find(o => o.meant === wish) }
  /** Did he do what he meant with this wish on the day of this time, or since then? At another hour of the day it counts too, and so does what his body did alone. undefined: no habit belongs to it, so nobody can say. */
  kept(wish: number, at: number): boolean | undefined {
    const h = this.#h, one = h.all.find(o => o.meant === wish), from = dayOf(at), today = dayOf(this.#w.now()), is = (d: number) => d >= from && d <= today
    if (!one) return undefined
    return h.all.some(o => o.tie === one.tie && (o.days.some(is) || (o.went !== undefined && is(dayOf(o.went))))) || (h.doing?.tie === one.tie && today >= from)
  }
  /** All habits with this thing, the strongest first. For the page and for the facts. */
  of(tie: string): readonly Habit[] { const now = this.#w.now(); return this.#h.all.filter(o => o.tie === tie).sort((a, b) => strengthOf(b, now) - strengthOf(a, now)) }

  // ---- the body alone

  /** Starts a habit, when it fits to this moment and nothing speaks against it. atOnce: he need not have stood free for some time first. For the mind, just before a thought. */
  consider(atOnce = false): boolean {
    if (this.#w.state.died || this.#w.state.afloat) return false // on the water and on an island nothing is as always
    const w = this.#w, s = w.state, h = s.habits, now = w.now(), a = s.activity, today = dayOf(now), hour = hourOf(now)
    const on = grows('needs'), worst = on ? w.worst?.() : undefined, hurts = worst && worst.step >= 3 ? worst.key : undefined
    if (on) this.#safe(() => this.#tired(now))
    if (h.day !== today) Object.assign(h, { day: today, today: 0 })
    if (h.doing || a.kind !== 'idle' || a.start === undefined || (!atOnce && now - a.start < FREE) || w.busy || s.unheard.length || h.today >= (on ? A_DAY_TENDS : A_DAY) || now - h.ran < BETWEEN) return false
    if (now - (s.heard.at(-1) ?? -Infinity) < QUIET || now - (s.said?.at ?? -Infinity) < QUIET / 2 || s.built.some(b => b.held)) return false
    if (hour < 5 || hour > 22.5 || needs(s, now).sleep < 12) return false
    const fits = h.all.filter(o => {
      const after = o.when.startsWith('after ') && o.when.slice(6)
      return strengthOf(o, now) >= STRONG && o.ran !== today && o.days.at(-1) !== today && (!hurts || this.#eases(o, hurts))
        && (after ? h.last?.act === after && now - h.last.at < SHORT : `in ${partOfDay(now).replace('late morning', 'morning')}` === o.when && Math.abs(hour - o.hour) < 1)
        && (hurts || chance(today, hash(`${o.when} ${o.act} ${o.place}${o.tie ?? ''}`) % 1e6) < strengthOf(o, now) * 0.75) // not every day
        && !h.all.some(p => same(p, o) && (p.ran === today || (p.days.at(-1) === today && now - p.at < 3 * HOUR)))
        && this.#can(o, now)
    }).sort((x, y) => strengthOf(y, now) - strengthOf(x, now))
    return fits[0] ? this.#begin(fits[0], now) : false
  }

  /** When something hurts, the body goes alone only to what helps. */
  #eases(o: Habit, key: NeedKey) { return o.act === 'tend' ? HELPS[key].some(g => this.#w.tieOf?.(o.tie!)?.gave[g]) : EASES[o.act] === key }

  /** Only small things that change nothing for others, and only when the body can use them. */
  #can(o: Habit, now: number): boolean {
    const w = this.#w, s = w.state, n = needs(s, now), on = grows('needs'), tie = o.act === 'tend' ? w.tieOf?.(o.tie!) : undefined, stand: Pt | undefined = o.act === 'tend' ? tie && [tie.x, tie.z] : w.standAt(o.place)
    if (stand && on && Math.hypot(stand[0] - s.x, stand[1] - s.z) > FURTHEST_ALONE) return false
    if (!stand || (o.act !== 'tend' && (o.place === 'fire' && !s.fires.some(f => f.until > now && Math.hypot(f.x - stand[0], f.z - stand[1]) < 1.6)))) return false
    const dry = (x: number, z: number) => exposure(s.built, x, z).rain < 0.4
    if (o.act !== 'toilet' && rainAt(now, s) > 0.1 && !(dry(...stand) && dry(s.x, s.z))) return false
    switch (o.act) {
      case 'visit': return Math.hypot(stand[0] - s.x, stand[1] - s.z) > 1
      case 'rest': return true
      case 'drink': return this.#water(o.place) && n.water < 92
      case 'wash': return this.#water(o.place) && n.clean < 97
      case 'toilet': return n.toilet < 70
      case 'eat': return !s.holding && n.food < 75 && s.heaps.some(h => Math.hypot(h.x - stand[0], h.z - stand[1]) < 2.5 && Object.entries(h.has).some(([k, b]) => stuff(k).food && !stuff(k).risk && k !== 'seeds' && b.old < 0.7 && b.n > 5)) // only when there is enough
      case 'tend': return on && (o.empty ?? 0) < TIRED_OF && isLight(now, s) && !(this.#not.day === dayOf(now) && this.#not.ties.has(o.tie!)) && !!w.tend?.(o.tie!)
      default: return false
    }
  }

  #begin(o: Habit, now: number): boolean {
    const w = this.#w, h = this.#h
    if (o.act === 'tend') return this.#beginTend(o, now)
    const stand = w.standAt(o.place)!
    h.doing = { when: o.when, act: o.act, place: o.place, step: 'walk', walked: true, told: 'no', ...(o.ran === undefined && { first: true as const }) }
    w.walkTo(o.place)
    const a = w.state.activity as Activity
    if (a.kind === 'walk') {
      const end = a.path.at(-1)!
      if (Math.hypot(end[0] - stand[0], end[1] - stand[1]) > 0.6) { h.doing = null; w.state.activity = { kind: 'idle', start: now }; w.changed(); return false } // there is no way
    } else { h.doing.walked = false; if (!this.next()) return false }
    Object.assign(h, { ran: now, today: h.today + 1 })
    o.ran = dayOf(now)
    return true
  }
  /** The usual way with a thing of his. Its first act is most often the walk. */
  #beginTend(o: Habit, now: number): boolean {
    const w = this.#w, h = this.#h, run = w.tend!(o.tie!)
    if (!run) return false
    const d: Doing = h.doing = { when: o.when, act: 'tend', place: o.place, tie: o.tie!, ...(o.land && { land: true as const }), step: 'walk', walked: true, told: 'no', ...(o.ran === undefined && { first: true as const }) }
    this.#tending = run; this.#ending = false
    const goes = run.next(), a = w.state.activity as Activity
    if (!goes || (a.kind === 'walk' && pathLength(a.path) > FURTHEST_ALONE)) {
      if (this.#not.day !== dayOf(now)) this.#not = { day: dayOf(now), ties: new Set() }
      this.#not.ties.add(o.tie!) // not again and again
      h.doing = null; this.#tending = undefined
      if (goes) { w.state.activity = { kind: 'idle', start: now }; w.changed() }
      return false
    }
    if (a.kind !== 'walk') Object.assign(d, { walked: false, step: 'act' })
    Object.assign(h, { ran: now, today: h.today + 1 })
    o.ran = dayOf(now)
    return true
  }
  /** Before his own will ends an act that has an end of its own, such as a bite in his mouth: after it the usual way does not go on. */
  ends() { this.#ending = true }
  #as() { const d = this.#h.doing!, o = this.#h.all.find(o => o.when === d.when && same(o, d)); return o ? asAlways(o, this.#w.now()) : '' }

  /** The body is free: the next step of the habit, if there is one. */
  next(): boolean { let is = false; this.#safe(() => { is = this.#next() }, true); return is }
  #next(): boolean {
    const w = this.#w, h = this.#h, d = h.doing, was = w.state.activity
    if (!d || was.kind !== 'idle') return false
    if (d.act === 'tend') {
      const run = this.#tending, goes = !!run && !this.#ending && run.next()
      if (run?.says) d.saw = run.says
      if (goes) { if ((w.state.activity as Activity).kind !== 'walk') d.step = 'act'; return true }
      if (d.first) { const first = told({ ...d, told: 'no' }, this.#as(), 'done'); if (first) w.emit('habit', first) }
      this.#done(); return false
    }
    if (d.step === 'act') { this.#done(); return false }
    const first = d.first && told({ ...d, told: 'no' }, this.#as(), 'done'), stays = () => { if (first) w.emit('habit', first) } // the first time stays with him, but only when it really began
    if (d.act === 'visit') { stays(); this.#done(); return false }
    d.step = 'act'
    const o = h.all.find(o => o.when === d.when && o.act === d.act && o.place === d.place)
    if (d.act === 'drink') w.drink(); else if (d.act === 'wash') w.wash(); else if (d.act === 'eat') w.eat(); else if (d.act === 'toilet') w.relieve()
    else w.rest(Math.min(20, Math.max(5, o?.minutes ?? 10)))
    if ((w.state.activity as Activity).kind !== 'idle') { stays(); return true }
    h.doing = null // it did not work out
    return false
  }
  #done() { const h = this.#h, d = h.doing!; if (d.told !== 'yes') this.#tell(told(d, this.#as(), 'done')); h.doing = null; this.#tending = undefined; this.#ending = false }

  /** The fact of what it did until now, when it ends here. */
  #until(d: Doing): string { if (d.act === 'tend' && this.#tending?.says) d.saw = this.#tending.says; return d.told === 'no' || d.saw ? told(d, this.#as(), d.step === 'act' || d.saw ? 'done' : 'went') : '' }
  /** Something else begins. What the body did until now is still a fact. */
  leave() {
    const h = this.#h, d = h.doing
    if (!d) return
    this.#safe(() => this.#tell(this.#until(d)))
    h.doing = null; this.#tending = undefined; this.#ending = false
  }

  /** For the disk. A program from before "needs" knows no habit with a thing, so world.json gets the first part, which it can read, and ties.json the second. A run is over there: after a start it does not go on, and what it did is a fact. */
  apart(): [Habits, KeptHabits] {
    const h = this.#h, d = h.doing && ofThings(h.doing) ? h.doing : undefined, fact = d && this.#until({ ...d }), last = h.last && ofThings(h.last) ? h.last : undefined
    return [{ ...h, all: h.all.filter(o => !ofThings(o)), ...(last && { last: null }), ...(d && { doing: null }), ...(fact && { facts: [...h.facts, fact].slice(-4) }) }, { all: h.all.filter(ofThings), ...(last && { last }) }]
  }
  /** After a start: what ties.json kept is with the others again. */
  joins(o: KeptHabits | undefined) {
    const h = this.#h
    if (!o) return
    h.all = [...h.all, ...o.all.filter(k => !h.all.some(p => p.when === k.when && same(p, k)))]
    if (o.last && o.last.at > (h.last?.at ?? -Infinity)) h.last = o.last
  }

  /** For describe(): the facts that he has not been told. With "needs" each is a line of its own, and only those come that fit in this thought, the oldest first. The others wait. big: a fact that waits alone and is too long for any thought may come now. Where his legs take him just now he always knows. */
  tell(fits?: (line: string) => boolean, big = () => false): string {
    const h = this.#h, d = h.doing, some = fits ? h.facts.filter(fits) : h.facts, facts = !some.length && h.facts.length === 1 && big() ? h.facts : some, out = [...facts], is = d?.step === 'walk' && d.told === 'no' ? 'on the way' as const : d?.step === 'act' && d.told !== 'yes' ? (d.act !== 'tend' ? 'yes' as const : d.told === 'no' && d.walked ? 'on the way' as const : undefined) : undefined // what he sees there he hears when it is over
    if (d && is) out.push(told({ ...d, saw: undefined }, this.#as(), d.step === 'act' ? 'done' : 'going'))
    this.#read = () => { const h = this.#h; h.facts = h.facts.filter(f => !facts.includes(f)); if (d && is) d.told = is }
    return out.filter(Boolean).join(fits ? '\n' : ' ')
  }
  #read = () => {}
  /** The facts of the last tell() have reached him. */
  told() { this.#read(); this.#read = () => {} }
}

/** The rest of a walk, from where he is now. The steps go on without a jump. */
export function onward(s: State, now: number): Pick<State, 'x' | 'z' | 'heading' | 'activity'> | null {
  const a = s.activity
  if (a.kind !== 'walk' || now <= a.start) return null
  const p = poseAt(s, now)
  let left = p.walked - (a.before ?? 0), i = 1
  while (i < a.path.length - 1 && left > pathLength(a.path.slice(i - 1, i + 1))) left -= pathLength(a.path.slice(i - 1, ++i))
  return { x: p.x, z: p.z, heading: p.heading, activity: { ...a, path: [[p.x, p.z], ...a.path.slice(i)], start: now, before: p.walked } }
}
