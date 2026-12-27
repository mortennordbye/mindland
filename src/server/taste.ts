import { join } from 'node:path'
import { DAY, HOUR } from '../shared/clock.ts'
import { chance } from '../shared/weather.ts'
import { load, save } from './keep.ts'

/** One thing he can like or not: a place, a food, a smell, a person. */
export type Taste = {
  name: string // how it stands after "You like"
  v: number // -1 to 1. It starts near 0, by chance, and only what he feels moves it
  n: number // how many times he was with it
  first: number; last: number
  full: number; at: number // 0 to 1: how much he has had of it lately, at this time
  told: -1 | 0 | 1 // what he has noticed about it
  from: { at: number; felt: number; place: string }[] // the strongest times
}
/** Something that is with him now. much: how far what he feels can come from it. */
export type With = { key: string; name: string; much: number }

const RATE = 0.07, MOST = 400, CLEAR = 0.3, TIMES = 6, SELDOM = 2 * DAY
const hash = (s: string) => { let h = 7; for (const c of s) h = (Math.imul(h, 31) + c.codePointAt(0)!) | 0; return h }
const clamp = (v: number, a = -1, b = 1) => Math.min(b, Math.max(a, v))

/** What he likes and does not like. It grows only out of his own life. */
export class Tastes {
  #file: string
  #f: { usual: number; told: number; tastes: Record<string, Taste> }

  constructor(dir: string) { this.#file = join(dir, 'tastes.json'); this.#f = load(this.#file, { usual: 0, told: 0, tastes: {} }) }

  get all(): readonly (Taste & { key: string })[] { return Object.entries(this.#f.tastes).map(([key, t]) => ({ key, ...t })) }
  #full(t: Taste, now: number) { return t.full * 0.5 ** ((now - t.at) / DAY) }
  /** How much he likes it now. Too much of it makes it a little dull, and a rest brings it back. */
  like(key: string, now: number) { const t = Object.hasOwn(this.#f.tastes, key) ? this.#f.tastes[key] : undefined; return t ? t.v - 0.25 * Math.max(0, t.v) * this.#full(t, now) - 0.06 * this.#full(t, now) : 0 }

  /** He was with these things, and felt this, from -1 to 1. Gives back how much he likes what he has just met. */
  live(things: With[], felt: number, place: string, now: number, born: number): number {
    const f = this.#f, more = clamp(1.5 * (felt - f.usual)), strong = Math.abs(more) > 0.6 // what is as good as always says nothing
    let met = 0
    for (const { key, name, much } of things) {
      // A tiny start by chance, another one in each life.
      const t = Object.hasOwn(f.tastes, key) ? f.tastes[key]! : (f.tastes[key] = { name, v: 0.24 * (chance(hash(key), Math.floor(born / 1000) % 1e6) - 0.5), n: 0, first: now, last: -Infinity, full: 0, at: now, told: 0, from: [] })
      const again = now - t.last < HOUR // still the same time with it
      if (!again) { t.n++; met += this.like(key, now) * Math.min(1, much) }
      t.v += Math.min(0.5, RATE * much * (strong ? 2.5 : 1) * (again ? 0.15 : 1)) * (more - t.v)
      t.full = Math.min(1, this.#full(t, now) + (again ? 0.02 : 0.15)); t.at = now
      t.last = now; t.name = name
      if (Math.abs(more) > 0.15) t.from = [...t.from, { at: now, felt: Math.round(more * 100) / 100, place }].sort((a, b) => Math.abs(b.felt) - Math.abs(a.felt)).slice(0, 4)
    }
    f.usual += 0.04 * (clamp(felt, -0.3, 0.3) - f.usual)
    const keys = Object.keys(f.tastes)
    if (keys.length > MOST) for (const k of keys.sort((a, b) => f.tastes[a]!.n - f.tastes[b]!.n || f.tastes[a]!.last - f.tastes[b]!.last).slice(0, keys.length - MOST)) delete f.tastes[k]
    this.#save()
    return met
  }

  #is(t: Taste) { return t.n >= TIMES && t.last - t.first > DAY && Math.abs(t.v) >= CLEAR ? Math.sign(t.v) as 1 | -1 : 0 }
  /** What he knows about himself: the clear ones, the strongest first. */
  clear() { return this.all.filter(t => t.told !== 0).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)) }
  /** A taste that has become clear, or is not true any more. Once, and not often. */
  news(now: number): string | undefined {
    const f = this.#f
    if (now - f.told < SELDOM) return undefined
    const t = Object.values(f.tastes).filter(t => (t.told === 0 ? this.#is(t) !== 0 : t.told * t.v < 0.08)).sort((a, b) => Math.abs(b.v) - Math.abs(a.v))[0]
    if (!t) return undefined
    const was = t.told, is = this.#is(t)
    const last = f.told
    this.#back = () => { f.told = last; t.told = was }
    f.told = now; t.told = is
    return is ? `You notice that you ${is > 0 ? 'like' : 'do not like'} ${t.name}${was ? ' now' : ''}.` : was > 0 ? `You notice that you do not like ${t.name} as much as before.` : `You notice that you do not mind ${t.name} any more.`
  }
  #back: (() => void) | undefined
  /** The news has reached him, or it has not and comes again. */
  told() { if (this.#back) { this.#back = undefined; this.#save() } }
  undo() { this.#back?.(); this.#back = undefined }
  /** For the night. acts: also what he likes to do. With "turns" his drive says that better. */
  words(acts = true): string { const say = (is: number) => this.clear().filter(t => t.told === is && (acts || !t.name.startsWith('to '))).slice(0, 8).map(t => t.name).join(', '), a = say(1), b = say(-1); return [a && `You like: ${a}.`, b && `You do not like: ${b}.`].filter(Boolean).join('\n') }
  #save() { save(this.#file, this.#f) }
}

const GOOD = /\b(happy|content|calm|peace\w*|glad|joy\w*|warm|cosy|cozy|safe|love\w*|like|lovely|beautiful|pretty|sweet|delight\w*|proud|curious|good|great|nice|fun|playful|excit\w*|wonder\w*|grateful|soft|relieved|enjoy\w*|favou?rite)\b/gi
const BAD = /\b(sad|lonely|alone|cold|chilly|bored|boring|dull|tired|afraid|scared|angry|annoy\w*|frustrat\w*|worried|uneasy|restless|low|bad|ugly|hate\w*|hurt\w*|wet|dirty|disappoint\w*|sorry|sick|stress\w*|empty|sour|miserable)\b/gi
const NOT = /\b(not|no|never|don't|doesn't|didn't|isn't|wasn't|without)\W+(\w+\W+)?$/i
/** What his own words say about how he feels, from -1 to 1. */
export function tone(text: string): number {
  const count = (r: RegExp) => [...text.matchAll(r)].reduce((n, m) => n + (NOT.test(text.slice(0, m.index)) ? -1 : 1), 0), good = count(GOOD) - count(BAD)
  return good / (1 + Math.abs(good))
}
