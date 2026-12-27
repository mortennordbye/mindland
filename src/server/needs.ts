/**
 * Keeps the needs of his body: needs.json in the folder of his life. Since when each step goes on, what he heard of it, and his last bad times. The words are in src/shared/need.ts. Only with "needs".
 * What he slept through he did not feel: a pain that came in his sleep begins when he wakes up. When nobody knows since when it is so (the first start, another program in between, a long stop), no line says it, and no bad time begins there.
 */
import { join } from 'node:path'
import type { Body } from '../shared/body.ts'
import { DAY, dayNumber, dayOf, HOUR, hourOf } from '../shared/clock.ts'
import { grows, mayReachHim } from '../shared/grow.ts'
import type { Heap } from '../shared/made.ts'
import { EATS } from '../shared/learns.ts'
import { wasThere } from '../shared/lore.ts'
import { eases, EDGES, episodeEvent, FEELS, foodFor, isDull, lessonSays, MOST_NEEDS, NEED_KEYS, needLines, needStep, PULSE, pulseOf, SAID_BY, strays, tomorrowSays, worstFirst, type Episode, type NeedKey, type NeedNow, type NeedStep, type Worst } from '../shared/need.ts'
import { list, parse, plainOf, stuff, stuffIn } from '../shared/craft.ts'
import { bedBeside, bedSays, eveningSays, isSore, loses, NIGHT_WORDS, slept, soreFor, soreSays, underAt, type BedAt, type Night } from '../shared/nights.ts'
import { builtBy, homeAt } from '../shared/made.ts'
import { lasts } from '../shared/signs.ts'
import { needs, whyNow, type State } from '../shared/state.ts'
import { atHome, driesUp, foodHeaps, hangsOn, homesWith } from '../shared/store.ts'
import { NEAR, type Tie } from '../shared/ties.ts'
import { GIFTS, LOST, WARMTH } from './angel.ts'
import { called } from './begun.ts'
import { load, saveLater } from './keep.ts'
import { setBack } from './pause.ts'
import { amount } from './present.ts'
import { aboutNeed } from './wishes.ts'

export const KEEPS = 3 // bad times of each need
export const PLAN_IN_PAIN = 6 * HOUR // so often the plan comes back when the pain is dull
export const EVENING = 18 // from this hour he can think of tomorrow
export const OVER_AFTER = 6 * HOUR // so long without pain, and the bad time is over, also when he is still hungry
export const LEAST_BAD = HOUR // a shorter pain without fear of death is no bad time
export const LESSON_AGAIN = 4 * DAY // until he remembers the same bad time once more
/** New lines of this file in one thought, and words. One line more is left for what he depends on: section 11 of the design. At critical the second numbers. */
export const NEW_LINES = [2, 3] as const, NEW_WORDS = [60, 90] as const
const JUST = HOUR // so long the end of a pain is news
const ENDS_IN = 3 * HOUR // what did him good so long before the pain ended can have ended it
const UNSEEN = 2 * HOUR // so long after the last word of this file nobody knows what was in between
const STRAYS_AGAIN = 3 * HOUR // so long without pain until his thoughts can turn away anew
const GOOD_AGAIN = 6 * DAY // a good night is news after a hard one, and else so often
const evening = (now: number) => dayOf(now - 6 * HOUR) // the hours after midnight belong to the evening before
const WORK_LASTS = 2 * DAY, MOST_HELPS = 12
const AWAY = HOUR, FORGETS = 7 * DAY, MOST_LEFT = 6 // so long he was not there, or what is gone was no news; so long, and of so many places at the most, he still knows where food lay that is bad by now
/** His words for food that he left somewhere, and the name of such a place in the answers. */
const THAT_LEFT = /\b(?:(?:that|which|where) )?(?:you|i) (?:(?:have |had )?(?:last )?(?:left|laid|put|dropped)|last saw)\b/i, A_SPOT = /^(?:(?:the|that|my|your|a) )*(?:place|spot|heap|pile)?$/i, AT_HOME = /\b(?:home|house|hut|shelter|cabin|den)\b/i, WHERE_WAS = /\bplace where the .+ (?:was|were)$/i

/** A heap as he last saw it. at: when. told: when he last heard of it. Only with "sense": a file of an older program has neither. */
export type Kept = Heap & { at?: number; told?: number }
/** Food of his that he cannot find any more. old: it is bad by now, and he can know that from far away. here: he came there, and it is gone. at: when he last saw it. n: how much there was of each. */
type Left = { id: string; x: number; z: number; at: number; n: Record<string, number>; is: 'old' | 'here'; told?: true }

/** One thing that did him good while it hurt. stale: how long he had not looked at the thing that it came from when the pain began. */
type Help = { what: string; gave: number; at: number; tie?: { id: string; name: string }; stale?: number }
/** A bad time that goes on. to: when it last hurt. ended: when he felt that the pain was over. held: how long the world waited in it. */
type Bad = Episode & { helps?: Help[]; ended?: number; held?: number }
/**
 * from: since when it is at this step or worse, for each step up to now. guess: up to this step nobody knows since when. held: how long the world waited in it. told: the pulse that reached him.
 * said: the words of reasons() that reached him, and in which pulse. hush: until then this line would be too much. mute: he comes from a worse step, so "notices" is no news.
 */
type Now = Omit<NeedNow, 'key'> & { from: Partial<Record<NeedStep, number>>; guess?: NeedStep; held?: number; told?: { step: NeedStep; pulse: number }; said?: { words: string; step: NeedStep; pulse: number }; hush?: number; mute?: true }
/**
 * open: a bad time that goes on. by: until when this file was kept. asleep: when he fell asleep, as long as he sleeps. heard: when he last heard of each step. eased: the pains that are over and that he has not heard of yet.
 * events: bad times that are over, and the world has not been told. lessons: which bad time he last remembered, and when. evening: the day on which he last heard of tomorrow. plan: when the plan last came in pain. strayed: when he heard that his thoughts turn away.
 * hurt: when a need last hurt. silent: his other thoughts were silent in the last thought that reached him.
 * stores: his food as he last saw it, in each heap. What went bad or was taken while he was away he does not know. But with "sense" he knows how long food keeps, and what must be bad by now goes to left.
 * night: his last night, see nights.ts. lay: when he last felt that a night was good. bed: the evening on which he last heard what is under him.
 */
export type NeedsFile = {
  v: 1; now: Partial<Record<NeedKey, Now>>; open: Partial<Record<NeedKey, Bad>>; past: Episode[]; by?: number; asleep?: number; heard?: Partial<Record<NeedKey, Partial<Record<NeedStep, number>>>>
  eased?: { key: NeedKey; at: number }[]; events?: string[]; lessons?: Partial<Record<NeedKey, { to: number; at: number }>>; evening?: number; plan?: number; strayed?: number; hurt?: number; silent?: true; stores?: Kept[]; left?: Left[]; night?: Night; lay?: number; bed?: number
}
/** lines: each is a line of its own in what he reads, the most important first: the needs, the thoughts that go away, the relief, the lesson, tomorrow. worst: undefined when all is well. room: how many new lines and words are left in this thought for what he depends on and his routines. */
export type Felt = { lines: string[]; worst: Worst | undefined; quiet: boolean; room: { lines: number; words: number } }
/** guess: nobody knows since when. */
export type NeedIs = NeedNow & { guess?: true }

/** What this file says itself, beside need.ts. For the dream. */
export const NIGHT_SAYS = { still: 'It was not over when you fell asleep.', slept: 'You were … when you fell asleep.' } as const

const words = (t: string) => t.split(/\s+/).length
/** With "sense" that he is hungry stands in present.ts, in each thought. Here is only how it feels: "Your belly is hollow." */
const plainly = (line: string) => (grows('sense') ? line.replace(/^You are (hungry|thirsty|tired|cold|dirty)(\.|, and) (your|it|you)/i, (_, __, ___, w: string) => w[0]!.toUpperCase() + w.slice(1)) : line)
const sleeps = (s: State, now: number) => s.activity.kind === 'sleep' && s.activity.until > now
const gifted = (s: State, key: NeedKey) => s.news.some(n => n === GIFTS[key] || n === GIFTS.all || n === WARMTH)
/** Since when he is so dirty: his fur knows it. undefined: a time without him lies in between. */
function dirtySince(s: State, step: NeedStep, now: number): number | undefined {
  let from = s.washed, to = now
  while (to - from > 60_000) { const mid = (from + to) / 2; if (needs(s, mid).clean < EDGES.clean[step - 1]!) to = mid; else from = mid }
  return to >= s.slept && s.washed > 0 ? to : undefined
}

/** Must this food be bad by now? By the time that it keeps at that place, as if no rain fell on it: rain only makes it faster. What hangs in the air gets dry before that. */
function isBad(s: State, now: number, h: Kept, what: string): boolean {
  const b = h.has[what]!, { keeps } = stuff(what), hours = (now - h.at!) / HOUR, on = builtBy(s.built, h.in || undefined)
  return !!keeps && b.old + hours / keeps >= 1 && !(on && hangsOn(on) && driesUp(what)) && lasts(s, h.at!, what, { ...b, wet: 0 }, h, hours + 1) <= hours - 1 // an hour later, for his world counts in smaller steps
}
/** A file of an older program does not say when he saw it. When it still lies there, its age says it. When it is gone, the kinds that no animal eats went bad, and that takes a known time: these come back. Of the others nobody knows what became of them. */
function since(s: State, now: number, h: Kept, kinds: string[]): string[] | undefined {
  const is = s.heaps.find(o => o.id === h.id), ago = (hours: number) => { h.at = Math.max(s.born, now - Math.max(0, hours) * HOUR) }
  if (is) { const k = kinds.find(k => stuff(k).keeps && is.has[k]); return void ago(k ? (is.has[k]!.old - h.has[k]!.old) * stuff(k).keeps! : 0) }
  const bad = kinds.filter(k => stuff(k).keeps && (1 - h.has[k]!.old) * stuff(k).keeps! * HOUR < now - s.born && !Object.values(EATS).some(e => e.includes(k)))
  ago(Math.max(0, ...bad.map(k => (1 - h.has[k]!.old) * stuff(k).keeps!)))
  return bad
}
const nameIn = (n: Record<string, number>) => list(Object.entries(n).map(([k, m]) => (m === 1 ? stuff(k).one : plainOf(k)))), areMany = (n: Record<string, number>) => Object.keys(n).length > 1 || Object.values(n)[0]! > 1
/** "You left four bunches of herbs behind some days ago, and herbs do not stay good so long." */
function isOld(o: Left, s: State, now: number): string {
  const kinds = Object.keys(o.n), what = list(kinds.map(plainOf)), days = dayNumber(s.born, now) - dayNumber(s.born, o.at)
  return `You left ${list(kinds.map(k => amount(k, o.n[k]!)))} behind ${days < 1 ? 'many hours ago' : days < 2 ? 'yesterday' : days < 7 ? 'some days ago' : 'many days ago'}, and ${what} ${kinds.length > 1 || /[^s]s$/.test(what) ? 'do' : 'does'} not stay good so long.`
}
/** "The herbs that you left here are gone." */
const isGone = (o: Left): string => `The ${nameIn(o.n)} that you left here ${areMany(o.n) ? 'are' : 'is'} gone.`

export class NeedKeeper {
  #file: string
  #f: NeedsFile
  #body: Pick<Body, 'food' | 'water' | 'warm'> | undefined
  #sleep: Partial<Record<NeedKey, NeedStep>> | undefined // the steps in his sleep, of what he felt before it. What comes in his sleep he feels when he wakes up
  #last: Set<NeedKey> | undefined // the needs of the last thought that reached him
  #then: (() => void) | undefined
  constructor(dir: string) { this.#file = join(dir, 'needs.json'); this.#f = { v: 1, now: {}, open: {}, past: [], ...load<Partial<NeedsFile>>(this.#file, {}) } }
  #keep() { saveLater(this.#file, this.#f) }
  /** All needs that are not well, the worst first. */
  get all(): readonly NeedIs[] {
    const all = NEED_KEYS.flatMap(key => { const o = this.#f.now[key], step = this.#sleep?.[key] ?? o?.step ?? 0; return o && step ? [{ key, step, since: o.from[step] ?? o.since, pulse: o.pulse, at: o.at, level: o.level, before: o.before, ...((o.guess ?? 0) >= step && { guess: true as const }) }] : [] })
    const level = (k: NeedKey) => this.#f.now[k]?.level ?? 100
    return worstFirst(all, this.#body ?? { food: level('food'), water: level('water'), warm: level('warm') })
  }
  get worst(): Worst | undefined { const o = this.all[0]; return o && { key: o.key, step: o.step, pulse: o.pulse } }
  /** The step of his worst need. For slows() and for the pace. */
  get step(): NeedStep { return this.worst?.step ?? 0 }
  /** It hurts: his other thoughts are silent. */
  get quiet(): boolean { return this.step >= 3 }
  /** Nothing hurts any more, and he has not been told yet: then the full plan stands before him in this thought. */
  get relieved(): boolean { return !!this.#f.silent && !this.quiet }
  get episodes(): readonly Episode[] { return this.#f.past }
  /** His heaps with food as he last saw them, for present.ts. undefined: nobody wrote it down yet. */
  get stores(): readonly Kept[] | undefined { return this.#f.stores }
  /** He heard of the food in this heap. It comes again only after some time, see present.ts. */
  heardOf(id: string, now: number): void { const h = this.#f.stores?.find(h => h.id === id); if (h) { h.told = now; this.#keep() } }
  /** What he left and what is bad by now, for the dream. */
  goneBad(s: State, now: number): string[] { return (this.#f.left ?? []).filter(o => o.is === 'old').map(o => isOld(o, s, now)) }
  /** "The herbs that you left": the spot where they lay as far as he knows, also when they are bad by now, and not where other herbs are. What can still be good comes first, then what lies outside. undefined: he means something else, such as the rack on which he left them, or berries that he only saw grow. */
  leftAt(target: string, s: State): { x: number; z: number; name: string } | string | undefined {
    const says = THAT_LEFT.exec(target), before = target.slice(0, says?.index).trim(), named = stuffIn(before), what = named ?? stuffIn(target)
    if (says && !named && !A_SPOT.test(before)) return
    if (!what || !stuff(what).food || /\btrap\b/i.test(target)) return
    const homes = homesWith(s), out = (h: { x: number; z: number }) => !homes.some(o => atHome(h, o)), far = (h: { x: number; z: number }) => Math.hypot(h.x - s.x, h.z - s.z)
    const all = [...foodHeaps(s, this.#f.stores).map(h => ({ x: h.x, z: h.z, n: h.has[what]?.n ?? 0, bad: 0 })), ...(this.#f.left ?? []).map(o => ({ x: o.x, z: o.z, n: o.n[what] ?? 0, bad: 1 }))].filter(h => h.n > 0 && !(AT_HOME.test(target) && out(h))).sort((a, b) => a.bad - b.bad || Number(out(b)) - Number(out(a)) || far(a) - far(b))
    if (!says && !WHERE_WAS.test(target)) { // "four bunches of herbs", as the line about them says it, and he has no other four
      const n = parse(target)?.n ?? 0, same = all.filter(h => h.n === n)
      return n > 1 && same.length && same.every(out) ? { ...same[0]!, name: wasThere(what) } : undefined
    }
    return all[0] ? { ...all[0], name: wasThere(what) } : says && !/saw$/i.test(says[0]) ? `You do not know of ${plainOf(what)} that you left somewhere.` : undefined
  }
  /** May this plan or wish come now? When it hurts, only one that is about a need that hurts. */
  stays(text: string): boolean { return !this.quiet || this.all.some(o => o.step >= 3 && aboutNeed(text, o.key)) }

  // ---- what happens

  /** Brings the steps to now. World#live calls it after each step of his body, also in his sleep. It gives an event for World.changed() when a bad time is over. When two are over at once, the next call gives the other one. */
  goesOn(s: State, now: number): string | undefined {
    const f = this.#f
    if (s.died || !s.woke || s.waits) return
    const { by } = f, back = by !== undefined && s.back.some(b => b.at > by), fresh = by === undefined || back || now - by > UNSEEN
    if (fresh) { // nobody knows what was in between. Who came back from death does not know his last day
      this.#f = { v: 1, now: {}, open: {}, past: back ? f.past.filter(e => e.to < by! - LOST) : f.past, ...(!back && { lessons: f.lessons, evening: f.evening, events: f.events }) }
      this.#last = this.#then = undefined
    }
    this.#f.by = now
    const n = needs(s, now)
    this.#body = { food: n.food, water: n.water, warm: n.warm }
    this.#sleep = undefined
    if (sleeps(s, now)) {
      this.#sleep = Object.fromEntries(NEED_KEYS.map(k => [k, needStep(k, n[k], this.#f.now[k]?.step)]))
      this.#f.asleep ??= Math.max(by === undefined || fresh ? now : by, Math.min(now, s.activity.kind === 'sleep' ? s.activity.start : now))
    } else {
      const woke = this.#f.asleep !== undefined
      if (woke) { delete this.#f.asleep; this.#last = undefined; for (const h of Object.values(this.#f.heard ?? {})) delete h[1]; for (const o of Object.values(this.#f.now)) { delete o.hush; delete o.mute } } // a new morning: he can feel it anew
      for (const k of NEED_KEYS) this.#moves(s, k, n[k], now, fresh, woke)
      this.#stores(s, now)
      if (this.quiet) this.#f.hurt = now
      else if (this.#f.strayed !== undefined && now - (this.#f.hurt ?? 0) > STRAYS_AGAIN) delete this.#f.strayed
      if (this.#f.eased) this.#f.eased = this.#f.eased.filter(e => now - e.at <= JUST && (this.#f.now[e.key]?.step ?? 0) < 3)
    }
    this.#keep()
    return this.#f.events?.shift()
  }
  #moves(s: State, key: NeedKey, level: number, now: number, fresh: boolean, woke: boolean) {
    const f = this.#f, was = f.now[key]?.step ?? 0, step = needStep(key, level, was), o: Now = f.now[key] ?? { step: 0, since: now, pulse: 0, at: now, level, before: level, from: {} }
    if (step > was) for (let i = (was + 1) as NeedStep; i <= step; i++) {
      const since = !fresh ? now : key === 'clean' ? dirtySince(s, i, now) : undefined
      o.from[i] = since ?? now
      if (since === undefined) o.guess = i
    }
    const hurt = o.from[3], reached = Math.max(f.heard?.[key]?.[3] ?? 0, f.heard?.[key]?.[4] ?? 0)
    if (step < was) { for (let i = (step + 1) as NeedStep; i <= was; i++) delete o.from[i]; if (o.guess !== undefined) o.guess = Math.min(o.guess, step) as NeedStep }
    if (step) {
      if (step !== was) {
        const since = o.from[step]!, heard = f.heard?.[key]?.[step]
        Object.assign(o, { step, since, pulse: pulseOf(step, since, now), at: now, before: step < was ? o.level : level, level }) // the first line after a better step compares with the last one
        delete o.hush
        if (step > 1 && heard !== undefined && !woke && heard + PULSE[step] > now) o.hush = heard + PULSE[step] // to and fro at an edge: he does not hear the same step sooner than one pulse later
        if (step === 1 && was > 1 && !woke) o.mute = true; else delete o.mute
      } else { const pulse = pulseOf(step, o.since, now); if (pulse > o.pulse) Object.assign(o, { pulse, at: now, before: o.level, level }) }
      f.now[key] = o
    } else delete f.now[key]
    // The pain, and the bad time that it makes.
    const e = f.open[key]
    if (step >= 3) {
      if (e) { e.to = now; e.worst = Math.max(e.worst, step) as 3 | 4; delete e.ended }
      else if ((o.guess ?? 0) < 3) f.open[key] = { need: key, from: o.from[3]!, to: now, worst: step as 3 | 4, helped: '', small: [] }
      return
    }
    const gift = gifted(s, key)
    if (was >= 3) {
      if (hurt !== undefined && reached >= hurt && !gift) (f.eased ??= []).push({ key, at: now })
      if (e) { if (!woke) e.to = now; e.ended = now; if (gift) e.helps = [] }
    }
    if (e && (step <= 1 || now - e.to > OVER_AFTER)) this.#over(e, gift && was >= 3)
  }
  /** A bad time is over: the world gets an event, and he can remember it. */
  #over(e: Bad, gift: boolean) {
    const f = this.#f
    delete f.open[e.need]
    if ((e.held ?? 0) > DAY || (e.worst < 4 && e.to - e.from < LEAST_BAD)) return
    const past = this.#whole(e, gift)
    f.past = NEED_KEYS.flatMap(k => [...f.past, past].filter(o => o.need === k).slice(-KEEPS))
    ;(f.events ??= []).push(episodeEvent(past))
  }
  /** What gave the most near its end has ended it. The rest did not fill him. */
  #whole(e: Bad, gift = false): Episode {
    const { helps = [], ended = e.to, held: _, ...is } = e, sum = new Map<string, number>()
    const near = helps.filter(h => h.at >= e.to - ENDS_IN && h.at <= ended + JUST)
    for (const h of near) sum.set(h.what, (sum.get(h.what) ?? 0) + h.gave)
    const best = [...sum].sort((a, b) => b[1] - a[1])[0]?.[0], by = near.filter(h => h.what === best).sort((a, b) => b.gave - a.gave)[0]
    return { ...is, helped: best ?? (e.need === 'sleep' && !gift ? 'sleep' : ''), ...(by?.tie && { tie: by.tie }), ...(by?.stale !== undefined && { stale: by.stale }), small: e.need === 'food' ? [...new Set(helps.filter(h => h.at <= e.to).map(h => h.what))].filter(w => w !== best).slice(-3) : [] }
  }
  /** Something did him good. what: as he reads it inside a sentence ("fish", "water", "the fire"). gave: points. tie: where it came from. Before goesOn(), so that the end of a bad time knows it. */
  helped(key: NeedKey, what: string, gave: number, now: number, tie?: Tie): void {
    const e = this.#f.open[key]
    if (!e || !(gave > 0) || !what) return
    const all = (e.helps ??= []), same = all.find(h => h.what === what && h.tie?.id === tie?.id && now - h.at < HOUR)
    if (same) { same.gave += gave; same.at = now } else {
      const seen = !tie || tie.guess ? undefined : [tie.seen, tie.prev].find(t => t !== undefined && t <= e.from) // his last look before the pain. He looked again when he took it
      all.push({ what, gave, at: now, ...(tie && { tie: { id: tie.id, name: tie.name } }), ...(seen !== undefined && { stale: e.from - seen }) })
      if (all.length > MOST_HELPS) all.shift()
    }
    this.#keep()
  }

  /** A sleep is over, and he still lies where he slept. on: what was under him. cold: his body was cold then. It gives the hours of being awake that are still in him, and how his mood moves. */
  woke(from: number, to: number, on: ReturnType<typeof underAt>, cold: boolean): { hours: number; mood: number } {
    const f = this.#f, was = f.night, n = slept(was, from, to, on, cold)
    if (!n) return { hours: 0, mood: 0 }
    f.night = n; this.#keep()
    return { hours: loses(n), mood: n.n ? -n.lack * (2 + Math.min(n.n, 3)) : n.was ? 3 : 0 }
  }
  /** His back is stiff from the last night. */
  sore(now: number): boolean { return isSore(this.#f.night, now) }
  /** He hears now where his bed is, so this evening it is not said once more. */
  toldBed(now: number): boolean { if (this.#f.bed === evening(now)) return true; this.#f.bed = evening(now); this.#keep(); return false }
  /** The night, one time when he wakes up, one time when the stiffness goes, and one time in the evening when he gets tired. free: his back takes no room from the routine of his morning. */
  #nights(s: State, now: number, once: (line: string | undefined, then: () => void) => void, free: (line: string, then: () => void) => void, bed: BedAt | undefined) {
    const f = this.#f, n = f.night, set = (more: Partial<Night>) => () => { if (f.night === n) f.night = { ...n!, ...more } }
    if (n?.n && !n.told && isSore(n, now)) return free(soreSays(n), set({ told: true }))
    const well = !s.body.sick && s.body.hurt <= 0.1 && s.body.health >= 45 // else nobody can say that nothing hurts and that he is light
    if (n?.n && n.told && !n.eased && !isSore(n, now)) { if (well && now - n.at < soreFor(n) + 2 * JUST) free(NIGHT_WORDS.eases[dayOf(n.at) % 4]!, set({ eased: true })); return }
    if (well && n && !n.n && !n.told && now - n.at < JUST && n.lack < 0.1 && (n.was || now - (f.lay ?? 0) >= GOOD_AGAIN)) free(NIGHT_WORDS.good[dayOf(n.at) % 4]!, () => { set({ told: true })(); f.lay = now })
    const h = hourOf(now), on = underAt(s, now).on, home = homeAt(s.built, s.x, s.z), last = n?.n && now - n.at < DAY ? n : undefined
    if ((h < EVENING && h > 4) || f.bed === evening(now) || on === 'layer' || !(this.#f.now.sleep?.step) || bedBeside(s, s)) return
    if (bed?.sure && home && homeAt(s.built, bed.x, bed.z)?.id === home.id) return // it is in here
    if (last || (home && bed)) once(eveningSays(s, now, on, bed, last), () => { f.bed = evening(now) })
  }

  // ---- what he hears

  /** For describe(), after goesOn(). When reasons() begins to say it in its own words, the line of this need stays out for that pulse, see SAID_BY. After that it comes again. plan: the wish that he works on. bed: where he last saw his bed. It keeps nothing: told() does. */
  tell(s: State, now: number, plan?: string, bed?: BedAt): Felt {
    const f = this.#f, all = this.all, worst = this.worst, quiet = this.quiet, most = Number((worst?.step ?? 0) >= 4), done: (() => void)[] = [], lines: string[] = []
    let left: number = NEW_LINES[most], left_ = NEW_WORDS[most] as number
    this.#then = undefined
    if (s.died || sleeps(s, now)) return { lines, worst, quiet, room: { lines: 0, words: 0 } }
    const why = new Map(whyNow(s, now).flatMap(r => (r.words && SAID_BY[r.why] ? [[SAID_BY[r.why]!, r.words] as const] : [])))
    const relief = f.eased?.[0], keys = new Set<NeedKey>()
    let need: NeedIs | undefined // the first need that is new to him now, for what he remembers of it
    for (const o of all) {
      if (keys.size >= MOST_NEEDS) break
      const is = f.now[o.key]!, says = why.get(o.key), at = { step: o.step, pulse: o.pulse }, had = is.told?.step === o.step && is.told.pulse === o.pulse
      if (says && (is.said?.words !== says || (is.said.step === o.step && is.said.pulse === o.pulse))) { // the world says it, with words that never change
        keys.add(o.key); done.push(() => { is.said = { words: says, ...at }; this.#heard(o.key, is, at, now) })
        if (is.said?.words !== says) { left--; left_ -= words(says) }
        continue
      }
      if (o.step === 1 ? quiet || is.mute || f.heard?.[o.key]?.[1] !== undefined : (is.hush ?? 0) > now || relief?.key === o.key || (had && this.#last && !this.#last.has(o.key))) continue
      if (o.step === 1 && grows('sense')) continue // "You are a little hungry" stands before him in each thought: present.ts
      const line = plainly(needLines([o.guess ? { ...o, pulse: 2 * o.pulse } : o])[0]!) // an even pulse does not say since when
      if (!had && (left < 1 || (lines.length > 0 && words(line) > left_))) continue
      if (!had) { left--; left_ -= words(line) }
      if (!o.pulse && o.step >= 2) need ??= o
      keys.add(o.key); lines.push(line); done.push(() => this.#heard(o.key, is, at, now))
    }
    /** What he hears one time. What has no room now comes in the next thought, if it is still so. */
    const once = (line: string | undefined, then: () => void) => { if (line && left > 0 && words(line) <= left_) { left--; left_ -= words(line); lines.push(line); done.push(then) } }
    if (quiet && f.strayed === undefined) once(this.#strays(s, now, worst!.key, plan), () => { f.strayed = now })
    if (relief) once(eases(relief.key, dayOf(relief.at)), () => { f.eased = f.eased?.filter(e => e !== relief); const o = f.now[relief.key]; if (o) o.hush = now + JUST })
    let gone = false // one such line in a thought: the next one comes while he is still there
    if (grows('sense')) for (const o of f.left ?? []) if (!o.told) {
      const heard = () => { if (o.is === 'old') o.told = true; else f.left = f.left?.filter(p => p !== o) }
      if (o.is === 'here') { if (!gone) { lines.push(isGone(o)); done.push(heard) } gone = true } else if (!quiet || worst!.key === 'food') once(isOld(o, s, now), heard)
    }
    if (!quiet) this.#nights(s, now, once, (line, then) => { lines.push(line); done.push(then) }, bed)
    if (!s.unheard.length) { // somebody speaks to him: then the past and tomorrow wait
      const e = need && (!quiet || need.key === worst!.key) && (need.step === 3 || !f.open[need.key]) ? f.past.findLast(e => e.need === need!.key) : undefined, last = e && f.lessons?.[e.need]
      if (e && !(last?.to === e.to && now - last.at < LESSON_AGAIN)) once(lessonSays(e), () => { (f.lessons ??= {})[e.need] = { to: e.to, at: now } })
      if (!quiet && hourOf(now) >= EVENING && f.evening !== dayOf(now)) once(this.#tomorrow(s, now), () => { f.evening = dayOf(now) })
    }
    this.#then = () => { for (const d of done) d(); this.#last = keys; if (quiet) f.silent = true; else delete f.silent }
    return { lines, worst, quiet, room: { lines: Math.max(0, left + 1), words: Math.max(0, left_) } }
  }
  /** His heaps with food, as he last saw them. At first he knows them all: nobody wrote down what he saw before. */
  #stores(s: State, now: number): void {
    if (grows('sense')) return this.#remembers(s, now)
    const f = this.#f, food = s.heaps.filter(h => Object.keys(h.has).some(k => stuff(k)?.food)), sees = (h: Heap) => Math.hypot(h.x - s.x, h.z - s.z) < NEAR
    f.stores = [...(f.stores ?? []).filter(h => !sees(h) && !food.some(o => o.id === h.id && sees(o))), ...structuredClone(f.stores ? food.filter(sees) : food)]
  }
  #hour = -1
  /** The same with "sense": he knows when he last saw each heap. What must be bad by now he does not count on any more, and when he comes to a spot and the food is gone, he sees that. */
  #remembers(s: State, now: number): void {
    const f = this.#f, food = s.heaps.filter(h => Object.keys(h.has).some(k => stuff(k)?.food)), sees = (h: { x: number; z: number }) => Math.hypot(h.x - s.x, h.z - s.z) < NEAR, hour = Math.floor(now / HOUR), looks = hour !== this.#hour, left: Left[] = [], stores: Kept[] = []
    const there = new Set(food.filter(sees).flatMap(h => Object.keys(h.has))) // what lies here, in another heap too: of that he does not hear that it is gone
    const stillGone = (o: Left): Left[] => { const n = Object.fromEntries(Object.entries(o.n).filter(([k]) => !there.has(k))); return !sees(o) || !Object.keys(n).length ? [] : o.is === 'here' && Object.keys(n).length === Object.keys(o.n).length ? [o] : [{ id: o.id, x: o.x, z: o.z, at: o.at, n, is: 'here' }] } // the same object as long as nothing changes: tell() holds it until it reached him
    const leaves = (h: Kept, kinds: string[], is: Left['is']) => { if (kinds.length && foodHeaps(s, [h]).length) left.push({ id: h.id, x: h.x, z: h.z, at: h.at!, n: Object.fromEntries(kinds.map(k => [k, h.has[k]!.n])), is }) }
    this.#hour = hour
    for (const h of f.stores ?? food.map((h): Kept => ({ ...structuredClone(h), at: now }))) {
      if (food.some(o => o.id === h.id && sees(o))) continue
      const kinds = Object.keys(h.has).filter(k => stuff(k)?.food)
      if (h.at === undefined) { const bad = since(s, now, h, kinds); if (bad) { if (!sees(h)) leaves(h, bad, 'old'); continue } }
      if (sees(h)) { if (now - h.at! >= AWAY && !s.news.some(t => /cannot eat that any more/.test(t) && kinds.some(k => t.includes(plainOf(k))))) leaves(h, kinds.filter(k => !there.has(k)), 'here'); continue } // he does not hear it once more when he smelled it
      const bad = looks ? kinds.filter(k => isBad(s, now, h, k)) : []
      if (!bad.length) { stores.push(h); continue }
      leaves(h, bad, 'old')
      if (bad.length < kinds.length) stores.push({ ...h, has: Object.fromEntries(Object.entries(h.has).filter(([k]) => !bad.includes(k))) })
    }
    f.stores = [...stores, ...food.filter(sees).map((h): Kept => ({ ...structuredClone(h), at: now }))]
    const all = [...(f.left ?? []).flatMap((o): Left[] => (o.is === 'here' || sees(o) ? stillGone(o) : now - o.at < FORGETS + DAY * Number(!o.told) ? [o] : [])), ...left].slice(-MOST_LEFT)
    if (all.length) f.left = all; else delete f.left
  }
  /** What he has for tomorrow, by what he last saw. When it is another one now, he hears nothing: the one would not be true, and the other one he cannot know. */
  #tomorrow(s: State, now: number): string | undefined { const says = (heaps: Heap[]) => tomorrowSays(foodFor({ ...s, heaps }, now), dayOf(now)), known = says(this.#f.stores ?? s.heaps); return known === says(s.heaps) ? known : undefined }
  told(): void { if (this.#then) { this.#then(); this.#then = undefined; this.#keep() } }
  #heard(key: NeedKey, o: Now, at: { step: NeedStep; pulse: number }, now: number) {
    if (o.told?.step === at.step && o.told.pulse === at.pulse) return
    o.told = at; ((this.#f.heard ??= {})[key] ??= {})[at.step] = now
  }
  /** What his thoughts turn away from: the last thing that he began and that is not done, else his plan. undefined: he works on nothing, or it is for this need. */
  #strays(s: State, now: number, key: NeedKey, plan?: string): string | undefined {
    const b = s.built.filter(b => b.left > 0 && !b.held && now - b.at < WORK_LASTS && !aboutNeed(called(b), key)).sort((a, b) => b.at - a.at)[0], name = b && called(b).replace(/^(the|my|your|an?) /i, '')
    return name ? strays(key, /^\p{Lu}/u.test(name) ? name : `the ${name}`, dayOf(now)) : plan && this.stays(plan) === false ? strays(key, undefined, dayOf(now)) : undefined
  }
  /** May the plan come in this thought, although it hurts? Each PLAN_IN_PAIN when the pain is dull. True when it does not hurt. Kept after planCame(). A plan about the need always may: stays(). */
  plans(now: number): boolean { const o = this.all[0]; return !this.quiet || (isDull(o!.step, o!.since, now) && now - (this.#f.plan ?? 0) >= PLAN_IN_PAIN) }
  planCame(now: number): void { if (this.quiet) { this.#f.plan = now; this.#keep() } }
  /** For the dream: how his body was since then. A bad time, what he had not looked at and what did not fill him, what was not over when he fell asleep, and a hard night with where his bed is. */
  forNight(from: number, now = from, s?: State, bed?: BedAt): string[] {
    const f = this.#f, out: string[] = [], n = f.night, you = (e: Episode) => `${episodeEvent(e).replace(/^Was /, 'You were ').replace(/^Held/, 'You held')}.`
    /** A lesson says it too, but a long one has no room for it. So here it is about a short pain, on a day with short words. */
    const why = (e: Episode) => { const to = e.to - (dayOf(e.to) % 4) * DAY, o = { ...e, worst: 3 as const, from: to, to }; return [...new Set([o, { ...o, tie: undefined, stale: undefined }].flatMap(o => lessonSays(o).match(/(You had not looked at [^.]*|[A-Z][^.]* did not fill you then)\./g) ?? []))].join(' ') }
    for (const e of f.past) if (e.to >= from) out.push(you(e), why(e))
    for (const e of Object.values(f.open)) if (e.to >= from) { if (e.ended !== undefined) out.push(you(this.#whole(e)), why(this.#whole(e))); else out.push(`${you({ ...e, helped: '' })} ${NIGHT_SAYS.still}`) }
    for (const k of NEED_KEYS) { const { bad } = FEELS[k], o = f.now[k]; if (o && o.step >= 2 && k !== 'sleep' && bad && (!f.open[k] || f.open[k].ended !== undefined)) out.push(NIGHT_SAYS.slept.replace('…', bad)) }
    if (n?.n && n.at >= from && n.at < now) out.push(NIGHT_WORDS.dream.replace('{on}', n.on === 'layer' ? 'the thin layer' : `the ${n.on}`), ...(s && s.activity.kind === 'sleep' && !s.activity.on ? [underAt(s, now).on === 'layer' ? '' : NIGHT_WORDS.still.replace('{under}', underAt(s, now).on), bed ? bedSays(s, bed) : ''] : []))
    return out.filter(t => t && mayReachHim(t))
  }

  // ---- the clock

  /** For so long he could not act because of us, and his body stood still. That is no pain. After a long one nobody says since when it is so. */
  held(by: number): void {
    const f = this.#f
    if (!(by > 0) || f.by === undefined) return
    f.by += by
    for (const o of Object.values(f.now)) { o.since += by; o.at += by; for (const k of Object.keys(o.from)) o.from[Number(k) as NeedStep]! += by; o.held = (o.held ?? 0) + by; if (o.held >= HOUR) o.guess = o.step }
    for (const e of Object.values(f.open)) e.held = (e.held ?? 0) + by // the days in it are the days of his world, so its times stay
    for (const e of f.eased ?? []) e.at += by
    if (f.night) f.night = { ...f.night, at: f.night.at + by }
    for (const h of [...f.stores ?? [], ...f.left ?? []]) { if (h.at !== undefined) h.at += by; if (typeof h.told === 'number') h.told += by } // what he keeps does not get older then
    for (const k of ['plan', 'strayed', 'hurt'] as const) if (f[k] !== undefined) f[k] += by
    this.#keep()
  }
  /** The clock was wrong, and his world went back with it: see pause.ts. */
  wentBack(now: number, by: number): void {
    const f = this.#f = setBack(this.#f, now, by)
    for (const o of Object.values(f.now)) { o.pulse = pulseOf(o.step, o.since, now); o.at = Math.max(o.since, Math.min(o.at, now)) }
    for (const e of Object.values(f.open)) e.to = Math.max(e.from, e.to)
    this.#then = undefined; this.#keep()
  }
}
