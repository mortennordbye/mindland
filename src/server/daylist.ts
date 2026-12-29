/** What he wants of the day, as his dream left it, and his rules as they stand in his thoughts on this day: day.json in the folder of his life. Only with "wise". A broken file counts as none: he wakes without a list. */
import { join } from 'node:path'
import { DAY, HOUR } from '../shared/clock.ts'
import { list } from '../shared/craft.ts'
import { grows, mayReachHim } from '../shared/grow.ts'
import type { State } from '../shared/state.ts'
import type { Grade } from '../shared/wise.ts'
import { loadPart, save, saveLater } from './keep.ts'
import { alike, words } from './alike.ts'
import { didOf } from './didof.ts'
import { onlyDreamt } from './night.ts'
import { setBack } from './pause.ts'

/** night: when he lay down for the sleep in which it came. at: when it came. next: for the day after it, or for some days. cold: for the time of frost. free: what he feels like doing for no use, with "idle". over: those of today that he did, because what happened is not kept for long. read: it has come to him. */
type List = { night: number; at: number; today: string[]; next?: string; cold?: string; free?: string; read?: true; over?: string[] }
/** rules: as they were at the first thought after he woke. They change only then, so that the first text of his day stays in the cache. woke: when that was. */
type Day = { v: 1; rules: string[]; woke?: number; list?: List }
/** What a dream says of it, not looked at yet. */
export type Wanted = { for_the_day?: unknown; after_it?: unknown; before_the_cold?: unknown; for_no_use?: unknown }

export const MOST_TODAY = 3
/** From which grade on he also looks at the day after, at some days, and at the winter. */
export const NEXT_FROM: Grade = 2, DAYS_FROM: Grade = 3, COLD_FROM: Grade = 4
const LONG = 110, SAME_NIGHT = 10 * HOUR, LASTS = DAY + 6 * HOUR // so many letters, so far the sleeps after one evening can lie apart, and so long a list lasts when no night comes

/** His own words as one plain sentence, or nothing when they cannot reach him or are too long. */
export const sentence = (text: unknown): string | undefined => plainly(text, LONG)
/** The same with another limit: so many letters. */
export function plainly(text: unknown, most: number): string | undefined {
  if (typeof text !== 'string') return
  const t = text.replace(/["“”„]/g, '').replace(/\s*[:;–—]\s*|\s+-\s+/g, ', ').replace(/(\p{L})-(?=\p{L})/gu, '$1 ').replace(/’/g, "'").replace(/\s+/g, ' ').trim().replace(/[!?]$|(?<![.!?])$/, '.'), is = t.charAt(0).toUpperCase() + t.slice(1)
  return t.length <= most && mayReachHim(is) ? is : undefined
}
/** Is it made of what he knows, and not only of the dream? awake: the words of all that the dream was given. */
export function isKnown(text: string, dreamt: Set<string>, awake: Set<string>): boolean { const has = words(text); return has.size > 0 && [...has].filter(w => awake.has(w)).length * 2 >= has.size && !onlyDreamt(has, dreamt, awake) }

export class DayList {
  #file: string
  #f: Day
  constructor(dir: string) {
    this.#file = join(dir, 'day.json')
    const f = loadPart<Day>(this.#file), l = f?.list, ok = f?.v === 1 && Array.isArray(f.rules) && (!l || (Array.isArray(l.today) && Number.isFinite(l.night) && Number.isFinite(l.at)))
    this.#f = ok ? f as Day : { v: 1, rules: [] }
  }
  get rules(): readonly string[] { return this.#f.rules }
  /** The first thought after he woke: his rules as they are then, for all of this day. */
  wakes(woke: number, rules: () => string[]): void {
    if (this.#f.woke === woke) return
    this.#f = { ...this.#f, woke, rules: rules() }
    saveLater(this.#file, this.#f)
  }

  /** The list, while it counts: until his next night, and not after a death or in another life. last: when his last night began. */
  #is(s: State, now: number, last = 0): List | undefined {
    const l = this.#f.list
    return l && l.at >= Math.max(s.born, s.back.at(-1)?.at ?? 0) && now - l.night < LASTS && last - l.night < SAME_NIGHT ? l : undefined
  }
  /** As he reads it, in one line. What he did since then is gone from it, and what he did a part of says so. again: a new conversation, and he does not have it in his head any more. came: it reached him. */
  tell(s: State, now: number, last: number | undefined, again: boolean): { text: string; came(): void } | undefined {
    const l = this.#is(s, now, last)
    if (!l || (l.read && !again)) return
    const since = s.events.filter(e => e.at > l.at).map(e => e.text), all = l.today.filter(t => !l.over?.includes(t)).map(t => ({ t, ...didOf(t, since) })), over = all.filter(o => o.whole).map(o => o.t)
    if (over.length) { l.over = [...l.over ?? [], ...over]; saveLater(this.#file, this.#f) }
    const text = this.#says({ ...l, today: all.filter(o => !o.whole).map(o => `${o.t}${o.did.length ? ` Since then ${list(o.did)}.` : ''}`) }, 'Before you slept you wanted this for the day: ')
    return text ? { text, came: () => { if (!l.read) { l.read = true; saveLater(this.#file, this.#f) } } } : undefined
  }
  /** For the next dream: what he wanted of the day that is over. night: when he lay down. */
  over(s: State, night: number, last: number | undefined): string | undefined { const l = this.#is(s, night, last); return l && night - l.night >= SAME_NIGHT ? this.#says(l, 'What you wanted for this day, before it came: ') : undefined }
  #says({ today, next, cold, free }: List, head: string): string { return [today.length > 0 && `${head}${today.join(' ')}`, free && `What you felt like doing, for no use at all: ${free}`, next && `What you want for after that: ${next}`, cold && `What you want before the cold time: ${cold}`].filter(Boolean).join(' ') }

  /** What the dream leaves. Only what is known, short and in plain words stays, and the rest is left out. It gives what he has now, for the log. */
  leaves(d: Wanted, night: number, now: number, grade: Grade, known: (text: string) => boolean): string[] {
    const all: string[] = [], one = (v: unknown) => { const t = sentence(v); if (!t || !known(t) || all.some(o => alike(o, t))) return; all.push(t); return t }
    const today = (Array.isArray(d.for_the_day) ? d.for_the_day : []).slice(0, 2 * MOST_TODAY).map(v => (all.length < MOST_TODAY ? one(v) : undefined)).filter(t => t !== undefined), next = grade >= NEXT_FROM ? one(d.after_it) : undefined, cold = grade >= COLD_FROM ? one(d.before_the_cold) : undefined, free = grows('idle') ? one(d.for_no_use) : undefined
    const { list: had, ...rest } = this.#f, list: List | undefined = all.length ? { night, at: now, today, ...(next && { next }), ...(cold && { cold }), ...(free && { free }) } : had && night - had.night < SAME_NIGHT ? had : undefined // a second dream of the same night takes nothing away
    this.#f = { ...rest, ...(list && { list }) }
    save(this.#file, this.#f)
    return [...today, ...(next ? [`${next} (after that)`] : []), ...(cold ? [`${cold} (before the cold time)`] : []), ...(free ? [`${free} (for no use)`] : [])]
  }
  wentBack(now: number, by: number): void { this.#f = setBack(this.#f, now, by); saveLater(this.#file, this.#f) }
}
