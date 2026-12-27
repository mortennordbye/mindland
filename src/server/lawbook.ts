import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { CANON_LAWS } from '../shared/canon.ts'
import { COPPER_LAWS } from '../shared/copper.ts'
import { grows } from '../shared/grow.ts'
import { apply, covers, find, keyOf, kindFrom, lawful, plenty, real, type Law, type Question } from '../shared/laws.ts'
import type { Kind, Matter } from '../shared/matter.ts'
import { load, save, saveLater } from './keep.ts'

export type Open = { key: string; q: Question; times: number; at: number; last: number; why: 'no money' | 'no answer' | 'refused' }
/** refused: the questions that were paid and gave no law, each as twelve signs, for ever. open is only what the workshop reads, and forgets.
 * canon: what this world says about the laws of the canon: how often each was used, and which are off. */
export type LawFile = { v: 1; next: number; laws: Law[]; open: Open[]; day: string; spent: number; asked: number; canon?: Record<string, { used: number; off?: true }>; refused?: string[] }
export const MOST_OPEN = 200
const FILE = 'laws.json'
const short = (key: string) => createHash('sha256').update(key).digest('hex').slice(0, 12)
const saying = (l: Pick<Law, 'act' | 'inputs' | 'around'>) => JSON.stringify([l.act, l.inputs, l.around])
/** laws.json in the folder of his world, and the canon. Written only when something changed. open is capped at MOST_OPEN = 200, the one that was asked longest ago goes. */
export class LawBook {
  #file: string
  #f: LawFile
  #all: readonly Law[] = []
  #matter: Matter
  #refused: Set<string>
  #new = false // something is not in the file yet
  #kindOf: (is: string) => Kind | undefined
  constructor(dir: string, matter: Matter) {
    this.#file = join(dir, FILE)
    this.#f = load<LawFile>(this.#file, { v: 1, next: 1, laws: [], open: [], day: '', spent: 0, asked: 0 })
    if (this.#f.v !== 1) throw new Error(`${this.#file} has the form ${this.#f.v}, and this version knows only 1`)
    this.#matter = matter
    this.#refused = new Set(this.#f.refused)
    this.#kindOf = is => matter.byIs(is)
    this.#list([...CANON_LAWS, ...(grows('stone') ? COPPER_LAWS : [])].map(l => { const c = this.#f.canon?.[l.id]; return { ...l, used: c?.used ?? 0, on: l.on && !c?.off } }))
  }
  /** A new list for each new law: find() keeps the old one in order. */
  #list(canon: readonly Law[] = this.#all.filter(l => l.source === 'canon')) { this.#all = [...canon, ...this.#f.laws] }
  #law(id: string) { return this.#all.find(l => l.id === id) }
  /** What the file says of one law of the canon. It changes nothing in the law. */
  #canon(l: Law) { (this.#f.canon ??= {})[l.id] = { used: l.used, ...(!l.on && { off: true }) } }
  /** Canon, then local. Those that are off are in it too. */
  get all(): readonly Law[] { return this.#all }
  find(q: Question): { law: Law; rounds: number } | undefined { return find(this.#all, q, this.#kindOf) }
  /** Has it an answer already, also from a law that is off, or one that needs more than he holds? Then nobody is asked again. */
  knows(q: Question): boolean { const all = plenty(q); return find(this.#all, all, this.#kindOf) !== undefined || this.#all.some(l => l.act === q.act && covers(l, all, this.#kindOf)) }
  /** There is a law that makes something of this, and he only holds too little for it. */
  tooLittle(q: Question): boolean { return !this.find(q) && !!find(this.#all, plenty(q), this.#kindOf)?.law.gives.length }
  /**
   * All of one try: the law, what it does with all that he holds, and the new kinds in the table. gives: by the key in STUFF, ready for his paws.
   * undefined: no law covers it, or the table of kinds is full. Both are "nothing comes of it", and nothing is used up. It never throws for a law of the book.
   */
  work(q: Question, now: number): { law: Law; rounds: number; uses: Record<string, number>; gives: Record<string, number>; hours: number; sees: string } | undefined {
    const f = this.find(q)
    if (!f) return
    const r = apply(f.law, q, f.rounds, this.#kindOf), gives: Record<string, number> = {}
    if (r.gives.filter(g => !this.#kindOf(g.is)).length > this.#matter.room) return
    for (const g of r.gives) {
      const made = this.#kindOf(g.is) ? undefined : kindFrom(g, r.uses, this.#kindOf, f.law.id), k = this.#kindOf(g.is) ?? (made && this.#matter.add(made, now))
      if (!k) return
      gives[k.id] = (gives[k.id] ?? 0) + g.n
    }
    this.used(f.law.id)
    return { ...f, uses: Object.fromEntries(Object.entries(r.uses).map(([is, n]) => [this.#kindOf(is)!.id, n])), gives, hours: r.hours, sees: r.sees }
  }
  /** A text: why it is not lawful. The questions that it answers are no longer open. */
  add(l: Omit<Law, 'id' | 'used' | 'on'>): Law | string {
    if (l.source === 'canon') return 'the canon is in the code'
    const law: Law = structuredClone({ ...l, id: `${l.source === 'owner' ? 'o' : 'j'}:${this.#f.next}`, used: 0, on: true })
    const ok = lawful(law, this.#kindOf)
    if (ok !== true) return ok
    const old = this.#f.laws.find(o => (o.on || o.source === law.source) && saying(o) === saying(law))
    if (old) return `${old.id} says something about this already`
    this.#f.next++
    this.#f.laws.push(law)
    this.#f.open = this.#f.open.filter(o => !covers(law, o.q, this.#kindOf))
    this.#list()
    this.#write()
    return law
  }
  used(id: string): void {
    const l = this.#law(id)
    if (!l) return
    l.used++
    if (l.source === 'canon') this.#canon(l)
    this.#new = true
    if (!this.#over) saveLater(this.#file, this.#f)
  }
  /** The owner switches a law. Off: it gives nothing more. What was made stays. A canon law can be switched off for this world too. */
  turn(id: string, on: boolean): void {
    const l = this.#law(id)
    if (!l || l.on === on) return
    l.on = on
    if (l.source === 'canon') this.#canon(l)
    this.#write()
  }
  wall(q: Question, why: Open['why'], now: number): void {
    const key = keyOf(q), old = this.#f.open.find(o => o.key === key)
    if (old) Object.assign(old, { times: old.times + 1, last: now, why })
    else this.#f.open.push({ key, q: structuredClone({ ...q, of: q.of.map(o => ({ ...o, is: real(o.is) })) }), times: 1, at: now, last: now, why })
    while (this.#f.open.length > MOST_OPEN) { const o = this.#f.open.reduce((a, b) => (b.last < a.last ? b : a)); this.#f.open = this.#f.open.filter(p => p !== o) }
    this.#write()
  }
  /** It was asked and paid, and the answer could be no law. It is never asked again. */
  refuse(q: Question, now: number): void {
    const key = short(keyOf(q))
    if (!this.#refused.has(key)) { this.#refused.add(key); (this.#f.refused ??= []).push(key) }
    this.wall(q, 'refused', now)
  }
  refused(q: Question): boolean { return this.#refused.has(short(keyOf(q))) }
  get open(): readonly Open[] { return this.#f.open }
  /** The money of the judge on the last day that it was asked. day: that day. On another day it is nothing yet. */
  get today(): { spent: number; asked: number; day: string } { const { spent, asked, day } = this.#f; return { spent, asked, day } }
  /** One question is paid. The judge calls it before it sends, with the most that the question can cost, so a crash cannot make it free. */
  paid(usd: number, day: string): void {
    if (!(usd >= 0 && usd < Infinity)) throw new Error(`${usd} dollars`)
    const f = this.#f
    if (f.day !== day) Object.assign(f, { day, spent: 0, asked: 0 })
    f.spent += usd
    f.asked++
    this.#write()
  }
  /** What the question cost after all. less: so many dollars less than was paid. never: it was not even sent, so it does not count. On another day nothing is given back. */
  repaid(less: number, day: string, never = false): void {
    const f = this.#f
    if (f.day !== day || !Number.isFinite(less)) return
    f.spent = Math.max(0, f.spent - less)
    if (never) f.asked = Math.max(0, f.asked - 1)
    this.#write()
  }
  /** Nothing more goes to the disk from here: the folder holds another hour of this life now. */
  end(): { spent: number; asked: number; day: string } { this.#over = true; return this.today }
  #over = false
  /** The money of today is spent, also when he went back to an hour before it. */
  carry(t: { spent: number; asked: number; day: string }): void {
    const f = this.#f
    if (t.day < f.day || !t.day) return
    if (t.day === f.day) Object.assign(f, { spent: Math.max(f.spent, t.spent), asked: Math.max(f.asked, t.asked) }); else Object.assign(f, t)
    this.#write()
  }
  #write() { this.#new = true; this.save() }
  save(): void { if (this.#new && !this.#over) { save(this.#file, this.#f); this.#new = false } }
}
