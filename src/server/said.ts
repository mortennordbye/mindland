/** One voice for all parts: which of their facts he hears in one look, and which he has heard. said.json in the folder of his life. */
import { join } from 'node:path'
import { HOUR } from '../shared/clock.ts'
import { mayReachHim } from '../shared/grow.ts'
import type { State } from '../shared/state.ts'
import { loadPart, saveLater } from './keep.ts'
import { asked, type Fact, type Part } from './part.ts'
import { setBack } from './pause.ts'

export type SaidFile = { v: 1; said: Record<string, number> } // when he heard the fact with this key
/** In one look: so many lines, and so many words in all of them. */
export const MOST_LINES = 3, MOST_WORDS = 45
/** Metres: so near to each other two spots are one place for him. */
const ONE_PLACE = 10
/** So many keys. The ones that he heard first go first. */
export const MOST_SAID = 400
/** Words of advice. A fact has none of them. */
export const ADVICE = /\b(should|could|must|maybe|perhaps|need|better|try|now)\b/i
/** May this sentence of a part reach him? */
export const isFact = (text: string): boolean => mayReachHim(text) && !ADVICE.test(text)
const wordsIn = (text: string) => text.split(/\s+/).length

export class Said {
  #file: string
  #f: SaidFile
  #next = new Map<Part, string[]>() // the keys of the last look, until told()
  #refused = new Set<string>()
  /** The facts of the last look. */
  now: readonly string[] = []
  constructor(dir: string) { this.#file = join(dir, 'said.json'); this.#f = { v: 1, said: {}, ...loadPart<SaidFile>(this.#file) } }
  /** How many facts were no plain facts. Each one counts once. */
  get refused(): number { return this.#refused.size }

  /** When he heard this one the last time. */
  when(key: string): number | undefined { return Object.hasOwn(this.#f.said, key) ? this.#f.said[key] : undefined }
  /** May he hear this one now? */
  may(f: Fact, now: number): boolean {
    const at = Object.hasOwn(this.#f.said, f.key) ? this.#f.said[f.key] : undefined
    if (at !== undefined && (f.again === undefined || now - at < f.again * HOUR)) return false
    if (isFact(f.text)) return true
    if (this.#refused.size < MOST_SAID) this.#refused.add(f.key)
    return false
  }
  /** What he hears in this look: the heaviest first, one line of each part at most, and one about each place. He has heard it only after told(). With no part it takes back what was not told. */
  lines(parts: readonly Part[], s: State, now: number): string[] {
    this.#next.clear()
    const all = parts.flatMap(p => (asked(p, () => p.tell(s, now)) ?? []).map(f => ({ p, f }))).filter(o => this.may(o.f, now)).sort((a, b) => b.f.weight - a.f.weight), out: string[] = []
    let room = MOST_WORDS
    const spots: NonNullable<Fact['spots']>[number][] = []
    for (const { p, f } of all) {
      const n = wordsIn(f.text)
      if (out.length >= MOST_LINES || n > room || this.#next.has(p)) continue
      if (f.spots?.some(a => spots.some(b => Math.hypot(a[0] - b[0], a[1] - b[1]) < ONE_PLACE))) continue
      spots.push(...(f.spots ?? [])); this.#next.set(p, [f.key]); out.push(f.text); room -= n
    }
    return this.now = out
  }
  /** The lines of the last look reached him. */
  told(now: number): void { const all = [...this.#next]; this.#next.clear(); for (const [p, keys] of all) this.heard(p, keys, now) }
  /** These facts of this part reached him, in a look or in another way. */
  heard(p: Part, keys: readonly string[], now: number): void {
    const said = { ...this.#f.said }
    for (const k of keys) said[k] = now
    this.#set(said); asked(p, () => p.told(keys, now))
  }

  /** For so long he could not act because of us: that is no time for him. */
  held(by: number): void { if (by > 0) this.#set(Object.fromEntries(Object.entries(this.#f.said).map(([k, at]) => [k, at + by]))) }
  wentBack(now: number, by: number): void { this.#set(setBack(this.#f.said, now, by)) }
  close(): void { this.#next.clear() }

  #set(said: Record<string, number>) {
    const all = Object.entries(said)
    if (!all.length) return // before the first fact there is no file
    this.#f = { ...this.#f, said: all.length > MOST_SAID ? Object.fromEntries(all.sort((a, b) => a[1] - b[1]).slice(-MOST_SAID)) : said }
    saveLater(this.#file, this.#f)
  }
}
