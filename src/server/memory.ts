import { join } from 'node:path'
import { DAY, dayNumber, HOUR, timeWords } from '../shared/clock.ts'
import { load, save, saveLater } from './keep.ts'
import { setBack } from './pause.ts'
import { PALE_FOR, sleepsIn, THOUGHT, WRONG, sorted, stays, UNCLEAR, weigh, wornOf, type Know, type Night, type Part, type Sleep } from './night.ts'
import { piece } from './angel.ts'
import { People } from './people.ts'
import { Shelf } from './shelf.ts'
import { isSpeech } from '../shared/speech.ts'
import { Tastes } from './taste.ts'
import { Will } from './will.ts'
import { Wishes } from './wishes.ts'

export type Moment = {
  id: number; at: number; text: string
  kind: 'happened' | 'kept' | 'night' | 'dream' | 'small' // by itself, on purpose, what stayed after a night, a dream, what each day has
  place: string; feeling: string; mood: number
  strength: number // when it was made, 0 to 1
  back: number // how often it came to mind
  last: number // when it last did
  deep?: true // he was near death: it never fades far
  with?: string[] // the smells and sounds of that time
  but?: string // what he kept in the same moment in which something did not work: what came of that
  held?: true // of the day: no sleep has stored it yet. See night.ts
  times?: number // how often it happened on this day
  worn?: number // 0 to 1: how unclear it is after a bad sleep
  dim?: number // when he woke up too early, and it was unclear
  pale?: number // when a night let it go. For some days a piece of it can still come back
  piece?: true // only a piece is left: he does not know from when or where. See angel.ts
}
/** A moment as it comes. */
export type Fresh = Pick<Moment, 'at' | 'text' | 'kind' | 'place' | 'feeling' | 'mood' | 'strength' | 'deep' | 'held'>
export type Self = { at: number; text: string }
type File = {
  next: number; moments: Moment[]; selves: Self[]; dreams: Self[]; dreamed: number
  slept: number // the end of the last sleep that has sorted his day
  waited: number // how long he had waited in all at that time: see State.away
  last?: Sleep // his last night, whole or not. A nap is none
  part?: Part // the last night, when it is not whole yet
  nights?: Night[] // on their way to the log
}

const MOST = 4000, MOST_SPOKEN = 400
const MOST_BACK = 8, PALE = 0.25, YEARS = 72 // how often counts, what stays of it in the end, and the days (a year and a half) until half of the rest is gone
const WEEKS = 12 * DAY
const VERY_PALE = 0.02 // under all that can come to mind by itself
const NIGHTS = 40 // so many dreams and pictures of himself stay in this file, and the older ones go to the shelf
/** What somebody said to him, as it came. What he kept of it on purpose is his own. */
const speech = (m: Moment) => m.kind === 'happened' && isSpeech(m.text)
const COMMON = new Set('a an and are as at be been but by can did do does for from had has have he her him his how i if in is it its me my not of on or our say says she so some that the their them then there they this to too up us was we were what when where which who will with would you your about just very now here day today voice want like tell know remember said'.split(' '))
/** The words that carry meaning, without their endings. */
export function words(text: string): Set<string> {
  const out = new Set<string>()
  for (const w of text.toLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]+/gu) ?? []) {
    if (COMMON.has(w)) continue
    const stem = w.length > 4 ? w.replace(/(ings?|ed|es|s)$/, '') : w.length > 3 ? w.replace(/s$/, '') : w
    out.add(stem.replace(/(.)\1$/, '$1').replace(/e$/, ''))
  }
  return out
}

const mine = (text: string) => text.replace(THOUGHT, '')
/** Does the older one say nearly the same as the newer one? More than half of its words are in it. */
export function alike(older: string, newer: string): boolean { const a = words(mine(older)), b = words(mine(newer)); return a.size > 0 && [...a].filter(w => b.has(w)).length > a.size / 2 }

/** How a piece without a time stands before its words. */
export const PIECE = '(only a piece, and you do not know from when)'

/** What he remembers. Strong moments stay, weak ones fade, and what comes to mind often gets stronger. */
export class Memory {
  #file: string
  #words = new WeakMap<Moment, Set<string>>()
  #f!: File
  #dreams!: Shelf<Self>
  #selves!: Shelf<Self>
  #spoken = 0 // how many of the moments are what somebody said

  readonly dir: string
  wishes!: Wishes
  people!: People
  tastes!: Tastes
  will!: Will
  air: string[] = [] // what he smells and hears now. It stays with what he keeps
  away = 0 // how long he has waited in all: see State.away. In that time nothing gets unclear

  constructor(dir: string) {
    this.dir = dir
    this.#file = join(dir, 'memory.json')
    this.again()
  }
  /** Reads his files. Also when they are others now, because he came back from death. */
  again() {
    const { dir } = this
    this.wishes = new Wishes(dir); this.people = new People(dir); this.tastes = new Tastes(dir); this.will = new Will(dir)
    this.#dreams = new Shelf(dir, 'dreams'); this.#selves = new Shelf(dir, 'selves')
    this.#f = load(this.#file, { next: 1, moments: [], selves: [], dreams: [], dreamed: 0, slept: 0, waited: 0 })
    this.#spoken = this.#f.moments.filter(speech).length
  }

  /** The clock of the computer was ahead and is right again: his times go back, as those of his world do. Else his last dream would lie days ahead, and he would not dream until then. */
  wentBack(now: number, by: number) {
    this.#save() // what still waits for the disk goes first
    for (const name of ['memory', 'wishes', 'people', 'tastes', 'will']) { const file = join(this.dir, `${name}.json`), o = load<unknown>(file, undefined); if (o) save(file, setBack(o, now, by)) }
    this.again()
  }

  #save() { save(this.#file, this.#f) }

  get moments(): readonly Moment[] { return this.#f.moments }
  get selves(): readonly Self[] { return this.#selves.with(this.#f.selves) }
  get dreams(): readonly Self[] { return this.#dreams.with(this.#f.dreams) }
  /** The start of the last sleep in which he dreamed. */
  get dreamed() { return this.#f.dreamed }
  get self() { return this.#f.selves.at(-1)?.text ?? '' }

  /** To take 4000 memories apart again at each thought is slow, and their text never changes. */
  #wordsOf(m: Moment) { let w = this.#words.get(m); if (!w) this.#words.set(m, w = words(m.text)); return w }

  /**
   * How strong a moment is now. Half is gone after 3 of his days, and later when it came back on many days: a week, a season, but never for ever.
   * And all of it gets paler with the years, also what comes back often. A part of what was strong from the beginning stays for life, as the first years do.
   */
  strength(m: Moment, now: number) {
    if (m.pale) return now - m.pale < PALE_FOR ? VERY_PALE : 0
    const half = 3 * (1 + Math.min(m.back, MOST_BACK)) * (0.5 + 2 * m.strength), old = Math.max(0, now - m.at) / DAY
    const is = m.strength * 0.5 ** ((now - m.last) / DAY / half) * (PALE + (1 - PALE) * 0.5 ** (old / YEARS))
    const worn = this.worn(m, now)
    return worn >= 1 ? 0 : (1 - 0.7 * worn) * Math.max(m.deep ? 0.6 * m.strength : m.strength > 0.7 && m.back > 2 ? 0.3 * m.strength : 0, is)
  }
  /** How unclear it is, from 0 to 1. From UNCLEAR on he does not know when and where it was. */
  worn(m: Moment, now: number) { return m.held || m.worn ? wornOf(m, now, Math.max(0, this.away - this.#f.waited)) : 0 }

  /** held: it is of the day, and only a sleep can store it. */
  keep(m: Fresh): Moment { const made = this.#add(m); if (m.kind === 'small') saveLater(this.#file, this.#f); else this.#save(); return made }
  /** A thought that he kept. When it says nearly the same as another one of this day, the new one takes its place: his diary has both. */
  thought(m: Fresh): Moment {
    const old = this.#f.moments.find(o => o.held && THOUGHT.test(o.text) && m.at - o.at < DAY && alike(o.text, m.text))
    if (!old) return this.keep(m)
    Object.assign(old, m, { last: m.at })
    delete old.but; delete old.worn; delete old.dim // a new thought is clear, whatever a bad night did to the old one
    this.#words.delete(old)
    this.#save()
    return old
  }
  #add(m: Fresh): Moment {
    const f = this.#f, small = m.kind === 'small', same = f.moments.find(o => o.text === m.text && m.at - o.at < 2 * DAY && !o.pale && (!small || (o.held && o.place === m.place)))
    if (same) { if (!small) same.back++; delete same.but; if (same.held) same.times = (same.times ?? 1) + 1; same.last = m.at; return same } // the same thing again makes it stronger, not double
    // A strong feeling, good or bad, makes a strong memory.
    const made: Moment = { ...m, id: f.next++, strength: Math.min(1, m.strength + Math.abs(m.mood - 55) / 200), back: 0, last: m.at, ...(this.air.length && { with: this.air }) }
    f.moments.push(made)
    if (speech(made)) this.#spoken++
    // Many voices push out only other voices, never his own life.
    if (this.#spoken > MOST_SPOKEN) this.#fade(m.at, speech)
    else if (f.moments.length > MOST) this.#fade(m.at, o => !stays(o))
    return made
  }

  /** The weakest moment of this kind goes. */
  #fade(now: number, of: (m: Moment) => boolean) {
    const all = this.#f.moments, low = all.reduce((low, o, i) => (of(o) && (low < 0 || this.strength(o, now) < this.strength(all[low]!, now)) ? i : low), -1)
    if (low >= 0 && speech(all.splice(low, 1)[0]!)) this.#spoken--
  }

  /** The moments that fit to what is there now. Each one that comes back gets stronger: came() does that when they have reached him. */
  recall(about: string, place: string, mood: number, now: number, not: Set<number>, most: number, pull: (m: Moment) => number = () => 0): Moment[] {
    const want = words(about), all = this.#f.moments, seen = new Map<string, number>(), have = all.map(m => this.#wordsOf(m)), resting = all.some(m => m.pale && m.last > m.pale && now - m.last < 3 * HOUR)
    let pale = 0
    for (const set of have) for (const w of set) seen.set(w, (seen.get(w) ?? 0) + 1)
    return all.flatMap((m, i) => {
      if (not.has(m.id)) return []
      let fits = 0
      for (const w of want) if (have[i]!.has(w)) fits += 1 / (1 + Math.log(seen.get(w)!)) // a rare word says more
      const strong = this.strength(m, now), here = place && m.place === place ? 0.25 : 0, more = pull(m)
      if (m.pale) return strong && !resting && m.last <= m.pale && (fits >= 0.8 || (more >= 0.4 && (fits > 0.3 || here)) || (here && fits > 0.5)) ? [{ m, score: 0.5 * (fits + more) + here }] : []
      if (m.kind === 'small' && fits < 0.4) return [] // a walk to the water comes back only when that is what it is about
      if (strong < 0.04 || (!fits && more < 0.3 && !(here && strong > 0.3))) return []
      const again = m.back ? 0.8 * 0.5 ** ((now - m.last) / DAY / 3) : 0 // what was in his mind some hours ago does not come at once again
      return [{ m, score: fits * (0.25 + 1.2 * strong) + here + more + 0.6 * strong + 0.15 * (1 - Math.abs(m.mood - mood) / 100) - again }]
    }).sort((a, b) => b.score - a.score).filter(f => !f.m.pale || !pale++).slice(0, most).map(f => f.m) // one piece at a time, and each one comes once
  }

  /** They came to him. The file is large, and each thought does this: it can wait for the next thing that is saved, the end of this thought at the latest. */
  came(found: readonly Moment[], now: number) { for (const m of found) { if (!m.pale && (!m.back || now - m.last > DAY / 2)) m.back++; m.last = now } if (found.length) saveLater(this.#file, this.#f) }

  strongest(now: number, most: number) { return [...this.#f.moments].sort((a, b) => this.strength(b, now) - this.strength(a, now)).slice(0, most) }
  /** What a night is made of, besides the day itself: what was strong in the last weeks, and a few from long ago, never always the same. chance: from 0 to 1. */
  forNight(from: number, now: number, not: (m: Moment) => boolean, chance: () => number = Math.random): Moment[] {
    const all = this.#f.moments.filter(m => m.at < from && m.kind !== 'dream' && m.kind !== 'small' && !m.pale && !not(m) && !(m.piece && chance() < 0.6)), near = all.filter(m => from - m.at < WEEKS), far = all.filter(m => from - m.at >= WEEKS)
    // The stronger one comes more easily, but each one can come. A piece from before a hole comes only in some nights.
    const some = (l: Moment[], n: number, plain = 0) => l.map(m => ({ m, lot: chance() ** (1 / (plain + this.strength(m, now))) })).sort((a, b) => b.lot - a.lot).slice(0, n).map(o => o.m)
    return [...some(near, 6), ...some(far, 3), ...some(far, 2, 1)].filter((m, i, l) => l.indexOf(m) === i).sort((a, b) => a.at - b.at)
  }
  since(at: number) { return this.#f.moments.filter(m => m.at >= at) }

  /** What a sleep needs to know to weigh the day. */
  #know(): Know { return { wishes: this.wishes.open.map(w => ({ text: w.text, words: words(w.text) })), names: this.people.all.filter(p => p.visits).map(p => p.name), words: m => this.#wordsOf(m), waited: Math.max(0, this.away - this.#f.waited) } }
  /** The day as it is held now, and how much each moment weighs: the strongest first. For the dream. */
  day(now: number): { m: Moment; weight: number }[] {
    const all = this.#f.moments, know = this.#know(), before = all.filter(m => !m.held && !m.pale)
    return all.filter(m => m.held && this.worn(m, now) < 1).map(m => ({ m, weight: weigh(m, before, know).weight })).sort((a, b) => b.weight - a.weight)
  }
  /**
   * After each sleep: the day is stored, joined or let go. One write, so a cut leaves him before it or after it, and the next call goes on.
   * It is asked again and again, and does something only when there is a sleep that has not sorted his day yet. log: gets each night once, also after a cut, when it says true for one that it has.
   */
  sort(events: readonly { at: number; text: string }[], slept: number, now: number, log?: { has(n: Night): boolean; put(n: Night): void }): void {
    const f = this.#f, after = f.slept > now ? 0 : f.slept // the clock went back
    for (const sleep of sleepsIn(events, slept, after)) this.#sleep(sleep)
    if (!f.nights?.length || !log) return
    for (const n of f.nights) if (!log.has(n)) log.put(n)
    delete f.nights
    this.#save()
  }
  #sleep(sleep: Sleep) {
    const f = this.#f, { moments, next, night, part } = sorted(f.moments, sleep, this.#know(), f.next, f.part)
    Object.assign(f, { moments, next, slept: sleep.end, waited: this.away, part, ...(night.how !== 'nap' && { last: sleep }) })
    if (night.lines.length) f.nights = [...(f.nights ?? []), night]
    this.#spoken = moments.filter(speech).length
    this.#save()
  }

  /** His last night. All from before it is only what the night made of it. */
  get last(): Readonly<Sleep> | undefined { return this.#f.last }
  /** What is left of the day before his last night: the strongest, in the order of time. And what stayed with him from the dream. */
  yesterday(now: number, most: number): Moment[] {
    const { last, moments } = this.#f
    if (!last || now - last.end > DAY) return []
    return moments.filter(m => (m.kind === 'night' || m.at <= last.start) && last.start - m.at < DAY && m.kind !== 'small' && m.kind !== 'dream' && !m.pale && !m.piece).map(m => ({ m, s: this.strength(m, now) })).filter(o => o.s > 0.04).sort((a, b) => b.s - a.s).slice(0, most).map(o => o.m).sort((a, b) => a.at - b.at)
  }
  /** Something that he tried in the moment of these thoughts did not work. So what he kept is not taken for what happened. */
  failed(ids: readonly number[], but: string) { for (const m of this.#f.moments) if (ids.includes(m.id)) m.but = but; this.#save() }
  /** The words of a memory, and what came of that moment when it did not work. */
  textOf(m: Moment) { return m.but ? `${m.text} (In the same moment something did not work: ${m.but})` : m.text }
  /** A memory in words for him, or nothing when nothing of it is left. */
  say(m: Moment, born: number, now: number): string {
    if (m.pale) { const p = piece(m); return p && `${PIECE} ${p}` }
    if (m.piece) return `${PIECE} ${m.text}`
    if (this.worn(m, now) >= UNCLEAR) return `(you do not know any more when or where it was) ${this.textOf(m)}`
    return `(day ${dayNumber(born, m.at)}, ${timeWords(m.at)}${m.place ? `, ${m.place}` : ''}${m.kind === 'dream' ? ', a dream' : ''}) ${this.textOf(m)}`
  }

  /** After a night: the dream, what stays with him, and who he is now, when that is new. All in one write.
   *  wrong: what the day showed to be not so. It gets weaker, and it says what he thought and what he found instead. */
  night(start: number, now: number, dream: string, self: string, stays: readonly Fresh[] = [], wrong: readonly { m: Moment; found: string }[] = []) {
    for (const { m: { id }, found } of wrong) { const m = this.#f.moments.find(o => o.id === id); if (!m) continue; m.text = `${WRONG}"${mine(m.text)}" Later you found: ${found}`; m.strength /= 2; this.#words.delete(m) }
    for (const m of stays) this.#add(m)
    this.#f.dreamed = start
    if (dream) this.#f.dreams.push({ at: now, text: dream })
    if (self && self !== this.self) this.#f.selves.push({ at: now, text: self })
    this.#f.dreams = this.#dreams.less(this.#f.dreams, NIGHTS); this.#f.selves = this.#selves.less(this.#f.selves, NIGHTS)
    this.#save()
  }
}
