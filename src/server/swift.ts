/** Tells him what makes his work go faster: a tool that helped, and when a work went faster than one before it. swift.json in the folder of his life. The rule is in src/shared/swift.ts. Only with "swift". */
import { join } from 'node:path'
import { HOUR } from '../shared/clock.ts'
import { plainOf, STUFF, stuff, type FormName } from '../shared/craft.ts'
import type { Built } from '../shared/made.ts'
import { isOwn } from '../shared/own.ts'
import type { State } from '../shared/state.ts'
import { swift, woodIn, workOf } from '../shared/swift.ts'
import { called } from './begun.ts'
import { load, saveLater } from './keep.ts'
import type { Fact, Lends, Part } from './part.ts'
import { setBack } from './pause.ts'

/** first: how fast the first one of each kind of work went, and what it was. fresh: what he did and has not heard yet. */
export type SwiftFile = { v: 1; first: Record<string, { id: string; name: string; rate: number }>; fresh: (Fact & { at: number })[] }
export const MOST_KINDS = 60, MOST_FRESH = 6 // kinds of work, and facts that wait. There are fewer forms than the first
const FASTER = 1.25, STALE = 6 * HOUR // so much faster is something that he can notice, and so long it is still in his mind
const WELL = 2 // a tool that helps less than this does not go through the work as the words say
const fresh = (): SwiftFile => ({ v: 1, first: {}, fresh: [] })
const the = (name: string) => (/^(the |\p{Lu})/u.test(name) ? name : `the ${name}`), big = (t: string) => t[0]!.toUpperCase() + t.slice(1)

export class Swift implements Part {
  readonly name = 'swift' as const
  #file: string
  #f: SwiftFile
  #seen: unknown // the work that he looked at last: it goes at one rate from its begin to its end
  constructor(l: Lends) { this.#file = join(l.dir, 'swift.json'); this.#f = this.#read() }
  /** These are only small facts: a file that is broken begins again, and his world does not stop for it. */
  #read(): SwiftFile {
    try { const f = { ...fresh(), ...load<Partial<SwiftFile>>(this.#file, {}) }; return { ...f, first: f.first && typeof f.first === 'object' ? f.first : {}, fresh: Array.isArray(f.fresh) ? f.fresh : [] } } catch (e) { if (e instanceof SyntaxError) return fresh(); throw e }
  }

  tell(_s: State, now: number): Fact[] { return this.#f.fresh.filter(f => now - f.at < STALE).map(({ at: _, ...f }) => f) }
  told(keys: readonly string[], _now: number): void { if (this.#f.fresh.some(f => keys.includes(f.key))) this.#set({ ...this.#f, fresh: this.#f.fresh.filter(f => !keys.includes(f.key)) }) }
  pulse(s: State, now: number): void {
    const a = s.activity
    if (a.kind !== 'work' || a.mend || a === this.#seen || now - a.start < HOUR / 7) return // before that he has not done enough of it to know
    this.#seen = a
    const b = s.built.find(b => b.id === a.id)
    if (!b || isOwn(b) || !(a.rate > 0)) return
    const facts = [this.#tool(s, b, now), this.#faster(b, a.rate)].filter(f => f !== undefined), old = this.#f.fresh.filter(f => now - f.at < STALE && !facts.some(o => o.key === f.key))
    if (facts.length) this.#set({ ...this.#f, fresh: [...old, ...facts.map(f => ({ ...f, at: now }))].slice(-MOST_FRESH) })
  }
  /** What the tool that helps does in this work. He sees it while he works. */
  #tool(s: State, b: Built, now: number): Fact | undefined {
    const work = workOf(b.what as FormName, b.mix), { act } = work, wood = woodIn(work.stuff), { by, rate } = swift({ ...s, skills: {} }, work, now)
    if (!by || rate < WELL) return
    const thin = work.stuff.find(k => STUFF[k] && stuff(k).stiff)
    return { key: `tool ${by} ${act} ${act === 'cut' ? wood : ''}`.trim(), weight: 0.45, text: act === 'dig' ? `${big(the(by))} goes deep into the ground, and the earth comes loose in large pieces.` : wood === 'thick' ? `${big(the(by))} goes through the wood in a few strokes.` : `${big(the(by))} takes the ends off the ${plainOf(thin!)} in one stroke each.` }
  }
  /** Only what he lived: he did this work before, and it goes faster than that one went. It can be his paws, a tool or the light, so the words name no cause. */
  #faster(b: Built, rate: number): Fact | undefined {
    const first = Object.hasOwn(this.#f.first, b.what) ? this.#f.first[b.what] : undefined, name = called(b)
    if (!first) { if (Object.keys(this.#f.first).length < MOST_KINDS) this.#set({ ...this.#f, first: { ...this.#f.first, [b.what]: { id: b.id, name, rate } } }); return }
    if (first.id === b.id || rate < first.rate * FASTER) return
    return { key: `faster ${b.what}`, weight: 0.5, text: `The work on ${the(name)} went faster than the work on ${first.name === name ? 'an earlier one' : the(first.name)}.` }
  }
  held(by: number): void { if (by > 0 && this.#f.fresh.length) this.#set({ ...this.#f, fresh: this.#f.fresh.map(f => ({ ...f, at: f.at + by })) }) }
  wentBack(now: number, by: number): void { if (this.#f.fresh.length) this.#set(setBack(this.#f, now, by)) }
  close(): void {}
  #set(f: SwiftFile) { this.#f = f; saveLater(this.#file, f) }
}
