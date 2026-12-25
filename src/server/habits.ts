import { DAY, dayOf, HOUR, hourOf, partOfDay } from '../shared/clock.ts'
import { asAlways, notices, strengthOf, STRONG, told, type Habit } from '../shared/habits.ts'
import { stuff } from '../shared/craft.ts'
import { waterNear, type Place, type Pt } from '../shared/land.ts'
import { WET } from '../shared/landmarks.ts'
import { exposure, hash } from '../shared/made.ts'
import { knownPlaces, placesFrom } from '../shared/seen.ts'
import { rainAt } from '../shared/seasons.ts'
import { isSpeech } from '../shared/speech.ts'
import { STARTLED, needs, pathLength, poseAt, type Activity, type State } from '../shared/state.ts'
import { chance } from '../shared/weather.ts'
import { aside, step } from './faults.ts'
import type { Clock } from './time.ts'

// What he does himself, as the events of the world tell it.
const DID: [RegExp, string][] = [
  [/^Drank water/, 'drink'], [/^Washed/, 'wash'], [/^Sat down/, 'rest'], [/^Used the latrine/, 'toilet'], [/^Ate /, 'eat'], [/^Drew a picture/, 'draw'], [/^(Built|Worked on|Mended)/, 'build'], [/^(Gathered|Harvested)/, 'gather'],
  [/^Cooked/, 'cook'], [/^Wrote (?!in the diary)/, 'write'], [/^Sang/, 'sing'], [/^Planted/, 'plant'], [/^Watered/, 'water'], [/^Made a fire/, 'light'], [/^Made /, 'craft'],
]
const GROWS = 0.22, MOST = 60, SHORT = 1.5 * HOUR // so long after a thing the next one belongs to it
export const A_DAY = 3, BETWEEN = 1.5 * HOUR // how often the body does something alone in one of his days, and the time between
const LOOK = 15_000, FREE = 25_000 // it looks so often, and he must have been free for so long
const QUIET = 4 * 60_000 // after a talk

export type Host = {
  state: State; now(): number; clock: Clock; readonly busy: boolean; changed(): void
  walkTo(target: string): string; drink(): string; wash(): string; eat(): string; relieve(): string; rest(minutes: number): string
  nameOf(on: string): string; standAt(name: string): Pt | undefined; emit(event: string, text: string): unknown; goesOn(): void
}

/** Habits come only from what he does himself. A strong one can start alone, while his mind is quiet. No requests to Claude. */
export class HabitKeeper {
  #w: Host
  #timer: (() => void) | undefined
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
      if (h.visit && now - h.visit.at > 75_000) this.#count('visit', h.visit.place, undefined, h.visit.at)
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

  #count(act: string, place: string, minutes?: number, at = this.#w.now()) {
    const h = this.#h, now = this.#w.now(), day = dayOf(at), p = partOfDay(at).replace('late morning', 'morning'), last = h.last
    const whens = [`in ${p}`, ...(last && last.act !== act && at - last.at >= 0 && at - last.at < SHORT ? [`after ${last.act}`] : [])]
    for (const when of whens) {
      let one = h.all.find(o => o.when === when && o.act === act && o.place === place)
      if (!one) h.all.push(one = { when, act, place, strength: 0, at, days: [], hour: hourOf(at) })
      if (one.days.at(-1) === day) continue // ten times on one day is still one day
      const s = strengthOf(one, at)
      Object.assign(one, { strength: s + (1 - s) * GROWS, at, days: [...one.days, day].slice(-14), hour: one.hour + (hourOf(at) - one.hour) * 0.3 })
      if (minutes) one.minutes = Math.round(one.minutes ? one.minutes + (minutes - one.minutes) * 0.3 : minutes)
    }
    h.last = { act, at }
    if (h.all.length > MOST) h.all = h.all.map(o => [strengthOf(o, now), o] as const).sort((a, b) => b[0] - a[0]).slice(0, MOST).map(o => o[1])
    this.#notice(act, place, now)
  }

  /** One fact about himself, once for each thing that he does. */
  #notice(act: string, place: string, now: number) {
    const same = this.#h.all.filter(o => o.act === act && o.place === place)
    if (act === 'toilet' || same.some(o => o.noticed)) return
    const one = same.filter(o => strengthOf(o, now) >= STRONG).sort((a, b) => strengthOf(b, now) - strengthOf(a, now))[0]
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

  // ---- the body alone

  /** Starts a habit, when it fits to this moment and nothing speaks against it. */
  consider(): boolean {
    if (this.#w.state.died) return false
    const w = this.#w, s = w.state, h = s.habits, now = w.now(), a = s.activity, today = dayOf(now), hour = hourOf(now)
    if (h.day !== today) Object.assign(h, { day: today, today: 0 })
    if (h.doing || a.kind !== 'idle' || a.start === undefined || now - a.start < FREE || w.busy || s.unheard.length || h.today >= A_DAY || now - h.ran < BETWEEN) return false
    if (now - (s.heard.at(-1) ?? -Infinity) < QUIET || now - (s.said?.at ?? -Infinity) < QUIET / 2 || s.built.some(b => b.held)) return false
    if (hour < 5 || hour > 22.5 || needs(s, now).sleep < 12) return false
    const fits = h.all.filter(o => {
      const after = o.when.startsWith('after ') && o.when.slice(6)
      return strengthOf(o, now) >= STRONG && o.ran !== today && o.days.at(-1) !== today && this.#can(o, now)
        && (after ? h.last?.act === after && now - h.last.at < SHORT : `in ${partOfDay(now).replace('late morning', 'morning')}` === o.when && Math.abs(hour - o.hour) < 1)
        && chance(today, hash(`${o.when} ${o.act} ${o.place}`) % 1e6) < strengthOf(o, now) * 0.75 // not every day
        && !h.all.some(p => p.act === o.act && p.place === o.place && (p.ran === today || (p.days.at(-1) === today && now - p.at < 3 * HOUR)))
    }).sort((x, y) => strengthOf(y, now) - strengthOf(x, now))
    return fits[0] ? this.#begin(fits[0], now) : false
  }

  /** Only small things that change nothing for others, and only when the body can use them. */
  #can(o: Habit, now: number): boolean {
    const w = this.#w, s = w.state, n = needs(s, now), stand = w.standAt(o.place)
    if (!stand || (o.place === 'fire' && !s.fires.some(f => f.until > now && Math.hypot(f.x - stand[0], f.z - stand[1]) < 1.6))) return false
    const dry = (x: number, z: number) => exposure(s.built, x, z).rain < 0.4
    if (o.act !== 'toilet' && rainAt(now, s) > 0.1 && !(dry(...stand) && dry(s.x, s.z))) return false
    switch (o.act) {
      case 'visit': return Math.hypot(stand[0] - s.x, stand[1] - s.z) > 1
      case 'rest': return true
      case 'drink': return this.#water(o.place) && n.water < 92
      case 'wash': return this.#water(o.place) && n.clean < 97
      case 'toilet': return n.toilet < 70
      case 'eat': return !s.holding && n.food < 75 && s.heaps.some(h => Math.hypot(h.x - stand[0], h.z - stand[1]) < 2.5 && Object.entries(h.has).some(([k, b]) => stuff(k).food && !stuff(k).risk && k !== 'seeds' && b.old < 0.7 && b.n > 5)) // only when there is enough
      default: return false
    }
  }

  #begin(o: Habit, now: number): boolean {
    const w = this.#w, h = this.#h, stand = w.standAt(o.place)!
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
  #as() { const d = this.#h.doing!, o = this.#h.all.find(o => o.when === d.when && o.act === d.act && o.place === d.place); return o ? asAlways(o, this.#w.now()) : '' }

  /** The body is free: the next step of the habit, if there is one. */
  next(): boolean { let is = false; this.#safe(() => { is = this.#next() }, true); return is }
  #next(): boolean {
    const w = this.#w, h = this.#h, d = h.doing, was = w.state.activity
    if (!d || was.kind !== 'idle') return false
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
  #done() { const h = this.#h, d = h.doing!; if (d.told !== 'yes') this.#tell(told(d, this.#as(), 'done')); h.doing = null }

  /** Something else begins. What the body did until now is still a fact. */
  leave() {
    const h = this.#h, d = h.doing
    if (!d) return
    this.#safe(() => { if (d.told === 'no') this.#tell(told(d, this.#as(), d.step === 'act' ? 'done' : 'went')) })
    h.doing = null
  }

  /** For describe(): the facts that he has not been told. */
  tell(): string {
    const h = this.#h, d = h.doing, facts = h.facts, out = [...facts], is = d?.step === 'walk' && d.told === 'no' ? 'on the way' as const : d?.step === 'act' && d.told !== 'yes' ? 'yes' as const : undefined
    if (d && is) out.push(told(d, this.#as(), is === 'yes' ? 'done' : 'going'))
    this.#read = () => { const h = this.#h; h.facts = h.facts.filter(f => !facts.includes(f)); if (d && is) d.told = is }
    return out.filter(Boolean).join(' ')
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
