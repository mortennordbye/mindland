import { join } from 'node:path'
import { DAY } from '../shared/clock.ts'
import { load, save, saveLater } from './keep.ts'
import { People } from './people.ts'
import { Shelf } from './shelf.ts'
import { isSpeech } from './speech.ts'
import { Tastes } from './taste.ts'
import { Will } from './will.ts'
import { Wishes } from './wishes.ts'

export type Moment = {
  id: number; at: number; text: string
  kind: 'happened' | 'kept' | 'night' | 'dream' // by itself, on purpose, what stayed after a night, a dream
  place: string; feeling: string; mood: number
  strength: number // when it was made, 0 to 1
  back: number // how often it came to mind
  last: number // when it last did
  deep?: true // he was near death: it never fades far
  with?: string[] // the smells and sounds of that time
  piece?: true // only a piece is left: he does not know from when or where. See angel.ts
}
export type Self = { at: number; text: string }
type File = { next: number; moments: Moment[]; selves: Self[]; dreams: Self[]; dreamed: number }

const MOST = 4000, MOST_SPOKEN = 400
const MOST_BACK = 8, PALE = 0.25, YEARS = 72 // how often counts, what stays of it in the end, and the days (a year and a half) until half of the rest is gone
const WEEKS = 12 * DAY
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
    this.#f = load(this.#file, { next: 1, moments: [], selves: [], dreams: [], dreamed: 0 })
    this.#spoken = this.#f.moments.filter(speech).length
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
    const half = 3 * (1 + Math.min(m.back, MOST_BACK)) * (0.5 + 2 * m.strength), old = Math.max(0, now - m.at) / DAY
    const is = m.strength * 0.5 ** ((now - m.last) / DAY / half) * (PALE + (1 - PALE) * 0.5 ** (old / YEARS))
    return Math.max(m.deep ? 0.6 * m.strength : m.strength > 0.7 && m.back > 2 ? 0.3 * m.strength : 0, is)
  }

  keep(m: Pick<Moment, 'at' | 'text' | 'kind' | 'place' | 'feeling' | 'mood' | 'strength' | 'deep'>): Moment {
    const f = this.#f, same = f.moments.find(o => o.text === m.text && m.at - o.at < 2 * DAY)
    if (same) { same.back++; same.last = m.at; this.#save(); return same } // the same thing again makes it stronger, not double
    // A strong feeling, good or bad, makes a strong memory.
    const made: Moment = { ...m, id: f.next++, strength: Math.min(1, m.strength + Math.abs(m.mood - 55) / 200), back: 0, last: m.at, ...(this.air.length && { with: this.air }) }
    f.moments.push(made)
    if (speech(made)) this.#spoken++
    // Many voices push out only other voices, never his own life.
    if (this.#spoken > MOST_SPOKEN) this.#fade(m.at, speech)
    else if (f.moments.length > MOST) this.#fade(m.at, () => true)
    this.#save()
    return made
  }

  /** The weakest moment of this kind goes. */
  #fade(now: number, of: (m: Moment) => boolean) {
    const all = this.#f.moments, low = all.reduce((low, o, i) => (of(o) && (low < 0 || this.strength(o, now) < this.strength(all[low]!, now)) ? i : low), -1)
    if (low >= 0 && speech(all.splice(low, 1)[0]!)) this.#spoken--
  }

  /** The moments that fit to what is there now. Each one that comes back gets stronger: came() does that when they have reached him. */
  recall(about: string, place: string, mood: number, now: number, not: Set<number>, most: number, pull: (m: Moment) => number = () => 0): Moment[] {
    const want = words(about), all = this.#f.moments, seen = new Map<string, number>(), have = all.map(m => this.#wordsOf(m))
    for (const set of have) for (const w of set) seen.set(w, (seen.get(w) ?? 0) + 1)
    return all.flatMap((m, i) => {
      if (not.has(m.id)) return []
      let fits = 0
      for (const w of want) if (have[i]!.has(w)) fits += 1 / (1 + Math.log(seen.get(w)!)) // a rare word says more
      const strong = this.strength(m, now), here = place && m.place === place ? 0.25 : 0, more = pull(m)
      if (strong < 0.04 || (!fits && more < 0.3 && !(here && strong > 0.3))) return []
      const again = m.back ? 0.8 * 0.5 ** ((now - m.last) / DAY / 3) : 0 // what was in his mind some hours ago does not come at once again
      return [{ m, score: fits * (0.25 + 1.2 * strong) + here + more + 0.6 * strong + 0.15 * (1 - Math.abs(m.mood - mood) / 100) - again }]
    }).sort((a, b) => b.score - a.score).slice(0, most).map(f => f.m)
  }

  /** They came to him. The file is large, and each thought does this: it can wait for the next thing that is saved, the end of this thought at the latest. */
  came(found: readonly Moment[], now: number) { for (const m of found) { if (!m.back || now - m.last > DAY / 2) m.back++; m.last = now } if (found.length) saveLater(this.#file, this.#f) }

  strongest(now: number, most: number) { return [...this.#f.moments].sort((a, b) => this.strength(b, now) - this.strength(a, now)).slice(0, most) }
  /** What a night is made of, besides the day itself: what was strong in the last weeks, and a few from long ago, never always the same. chance: from 0 to 1. */
  forNight(from: number, now: number, not: (m: Moment) => boolean, chance: () => number = Math.random): Moment[] {
    const all = this.#f.moments.filter(m => m.at < from && m.kind !== 'dream' && !not(m) && !(m.piece && chance() < 0.6)), near = all.filter(m => from - m.at < WEEKS), far = all.filter(m => from - m.at >= WEEKS)
    // The stronger one comes more easily, but each one can come. A piece from before a hole comes only in some nights.
    const some = (l: Moment[], n: number, plain = 0) => l.map(m => ({ m, lot: chance() ** (1 / (plain + this.strength(m, now))) })).sort((a, b) => b.lot - a.lot).slice(0, n).map(o => o.m)
    return [...some(near, 6), ...some(far, 3), ...some(far, 2, 1)].filter((m, i, l) => l.indexOf(m) === i).sort((a, b) => a.at - b.at)
  }
  since(at: number) { return this.#f.moments.filter(m => m.at >= at) }

  /** After a night: the dream, and who he is now, when that is new. */
  night(start: number, now: number, dream: string, self: string) {
    this.#f.dreamed = start
    if (dream) this.#f.dreams.push({ at: now, text: dream })
    if (self && self !== this.self) this.#f.selves.push({ at: now, text: self })
    this.#f.dreams = this.#dreams.less(this.#f.dreams, NIGHTS); this.#f.selves = this.#selves.less(this.#f.selves, NIGHTS)
    this.#save()
  }
}
