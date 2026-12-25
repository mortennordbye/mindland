import { join } from 'node:path'
import { DAY, dayNumber, HOUR, timeWords } from '../shared/clock.ts'
import { load, save } from './keep.ts'
import { cut } from './speech.ts'

/** Somebody he knows by name. A name is what a voice says about itself, so two people can share one. */
export type Person = {
  id: number; name: string
  first: number; last: number
  before: number | null // the end of the visit before this one
  visits: number; said: number
  kept: { at: number; text: string }[] // what he keeps about them
  missed: number // the last time that he felt they were away
  gap?: number // he forgot what was with them just before this time
}
const MOST = 300, KEEP = 12, VISIT = HOUR, KNOWN = 3, AWAY = 3 * DAY
const plain = (s: string) => s.normalize('NFKC').toLowerCase()
const weight = (p: Person) => p.kept.length * 5 + p.visits

export class People {
  #file: string
  #f: { next: number; people: Person[] }

  constructor(dir: string) { this.#file = join(dir, 'people.json'); this.#f = load(this.#file, { next: 1, people: [] }) }
  #save() { save(this.#file, this.#f) }

  get all(): readonly Person[] { return this.#f.people }
  find(name: string) { return this.#f.people.find(p => plain(p.name) === plain(name)) }

  /** This name speaks. */
  hear(name: string, now: number): Person {
    const p = this.find(name) ?? this.#meet(name, now)
    if (!p.visits) Object.assign(p, { first: now, visits: 1 }) // until now there were only letters
    else if (now - p.last > VISIT) { p.before = p.last; p.visits++ }
    p.last = now
    p.said++
    this.#save()
    return p
  }
  /** A letter with this name. That is no visit, and nobody has spoken. */
  wrote(name: string, now: number): Person { const p = this.find(name) ?? this.#meet(name, now); this.#save(); return p }
  #meet(name: string, now: number): Person {
    const f = this.#f, p = { id: f.next++, name, first: now, last: now, before: null, visits: 0, said: 0, kept: [], missed: 0 }
    // Many invented names must not fill his life: the one he knows least goes first.
    if (f.people.length >= MOST) f.people.splice(f.people.reduce((low, o, i) => (weight(o) < weight(f.people[low]!) ? i : low), 0), 1)
    f.people.push(p)
    return p
  }
  keep(p: Person, text: string, now: number) { p.kept = [...p.kept, { at: now, text: cut(text, 300) }].slice(-KEEP); this.#save() }

  /** What he knows about a person. fresh: how many sentences he hears from them just now, or 0 when it is a letter. */
  about(p: Person, born: number, fresh = 1): string {
    const times = p.visits - (fresh ? 1 : 0), last = fresh ? p.before : p.last, kept = p.kept.length ? ` What you keep about ${p.name}: ${p.kept.slice(-6).map(k => k.text).join(' / ')}` : '', when = (at: number) => `on day ${dayNumber(born, at)}, ${timeWords(at)}`
    if (p.gap && p.said <= fresh) return `You do not remember anybody called ${p.name}.${kept}`
    if (p.gap) return last === null || !times ? `Somebody called ${p.name} has spoken to you before.${kept}` : `You remember somebody called ${p.name}. The last time that you know of was ${when(last)}.${kept}`
    if (p.said <= fresh) return `Nobody called ${p.name} has spoken to you before.${kept}`
    if (last === null || !times) return `Somebody called ${p.name} has spoken to you before, for the first time ${when(p.first)}.${kept}` // it is still the first visit
    return `Somebody called ${p.name} has spoken to you ${times === 1 ? 'once' : times === 2 ? 'twice' : `${times} times`} before, the last time ${when(last)}.${kept}`
  }
  #gone(now: number) { return this.#f.people.filter(p => p.visits >= KNOWN && p.last > (p.gap ?? 0) && now - p.last > AWAY && p.missed < p.last).sort((a, b) => b.visits - a.visits)[0] }
  /** Somebody he knows well who has been away for long. It comes to him once for each time they are away: missed() says that it did. */
  away(now: number, born: number): string | undefined { const p = this.#gone(now); return p && `${p.name} last spoke to you ${dayNumber(born, now) - dayNumber(born, p.last)} days ago.` }
  missed(now: number) { const p = this.#gone(now); if (p) { p.missed = now; this.#save() } }
}
