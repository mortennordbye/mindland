/**
 * What he does for no use at all: idle.json in the folder of his life. Only with "idle".
 * What his paws and his mouth do while he sits is his own, in his own words. When the world has that act, it is done for real. In a free moment he sees at times what lies there: the whistle, or charcoal that draws. Facts only, and never what he could do with it.
 */
import { join } from 'node:path'
import { DAY, dayNumber, HOUR } from '../shared/clock.ts'
import type { State } from '../shared/state.ts'
import { plainly } from './daylist.ts'
import { isFree, toHim, type Came, type Done } from './interests.ts'
import { loadPart, saveLater } from './keep.ts'
import type { Body } from './making.ts'
import type { Fact, Lends, Part } from './part.ts'
import { setBack } from './pause.ts'
import type { Try } from './trying.ts'

/** last: when something lay there for him. what: which one. day, n: how often on that day. */
type File = { v: 1; last?: number; what?: string; day?: number; n?: number; at: Record<string, number> }
const APART = 4 * HOUR, EACH = 1.5 * DAY, MOST = 2, NEAR = 1.4 // so long between two of them, so long until the same one again, so many in a day, and metres
const NONE = /\b(?:nothing|not|never|no|if|maybe|could|would|silently|in my (?:head|mind)|without)\b|n't\b/
// Each begins with what he does himself: "while the blackbird sings" is the bird, and "leaning on the pile of stones" moves none of them.
const SELF = String.raw`^(?:(?:i(?:'m| am)?|just|then|slowly|softly|quietly|(?:try|trying) to) )*`, SOME = String.raw`(?:(?:an?|the|some|few|my|small|little|flat|round|two|three|\d+) )*`
const BLOWS = new RegExp(String.raw`${SELF}(?:(?:blow|blowing|toot|tooting)(?: \w+ly)?(?: an?(?: \w+)? (?:note|tone|tune))?(?: once| again)?(?: into| in| on)?|(?:try|trying|play|playing)(?: on)?) (?:the|my|a) (?:\w+ )?whistle\b(?! (?:clean|dry|off)\b)`)
const SINGS = new RegExp(String.raw`${SELF}(?:hum|humming|sing|singing)(?: (?:to|an?|the|my|softly|quietly|low|under|something|some|with|along|old|that|it|about|over|for|again|now|one)\b| "|$)`)
const THROWS = new RegExp(String.raw`${SELF}(?:throw|toss|chuck|skip|lob)(?:p?ing)? ${SOME}(?:stone|pebble)s?(?: away| (?:in|into|on|over|across) (?:the|a) (?:water|stream|pool|pond|lake|river))?$`), STACKS = new RegExp(String.raw`${SELF}(?:stack|stacking|pil(?:e|ing) up|balanc(?:e|ing)) (?:up )?${SOME}(?:stones|pebbles)(?: (?:on|on top of) each other| one on (?:the|another)(?: other)?)?$`)

/** The act of the world that he means with what he does while he sits. undefined: only his paws know it. In doubt it is that: a thing that flies away or falls down without his will would be a lie. */
export function realOf(words: string): Try | { sing: string } | undefined {
  const all = words.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"'), own = /"([^"]{3,})"/.exec(words.replace(/[“”]/g, '"'))?.[1]
  for (const t of all.split(/[,.;]| and | while /).map(p => p.trim())) {
    if (NONE.test(t.replace(/".*$/, ''))) continue
    if (BLOWS.test(t)) return { action: 'blow', things: ['whistle'], idea: 'a note' }
    if (SINGS.test(t)) return { sing: own ?? 'Hm, hm, hmm' }
    if (/\bcatch\w*\b/.test(all)) continue // it comes back into his paw
    if (THROWS.test(t)) return { action: 'throw', things: ['stone'], idea: /\b(?:water|stream|pool|pond|lake|river)\b/.test(t) ? 'into the water' : 'away' }
    if (STACKS.test(t)) return { action: 'stack', things: ['3 stones'], idea: 'one on the other' }
  }
  return undefined
}
/** Stones that he throws or stacks while he sits are those in his paws. What lies in a pile waits for a work, and stays. */
export const hasFor = (real: Try, s: Pick<State, 'carry'>, heaps: readonly { has: State['carry'] }[]): boolean => !['throw', 'stack'].includes(real.action) || ((s.carry.stone?.n ?? 0) >= (real.action === 'stack' ? 3 : 1) && !heaps.some(h => h.has.stone))
/** What came of the act that he did just before he sat down, as an act of its own: his question about the whistle has its answer. undefined: he only rested. */
export function didIt({ name, input, result, news, failed }: Came): Came | undefined {
  const real = name === 'rest' && typeof input.meanwhile === 'string' ? realOf(input.meanwhile) : undefined, says = result.replace(/ ?\bYou rested\b.*$/s, '')
  return real && !('sing' in real) && says ? { name: 'try', input: { ...real }, result: says, news, failed } : undefined
}
/** His own words for it, as a window shows them: "turning a leaf in my paws". undefined: they cannot be shown. */
export function shown(words: unknown): string | undefined { const t = plainly(words, 90)?.replace(/\.$/, '').replace(/\bmy\b/gi, 'his').replace(/\bme\b/gi, 'him'); return t && !/^(?:nothing|none|no)\b/i.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : undefined }

export class Idle implements Part {
  readonly name = 'idle' as const
  #b: Body
  #file: string
  #f: File
  constructor(l: Lends) {
    this.#b = l.body; this.#file = join(l.dir, 'idle.json')
    const f = loadPart<File>(this.#file), ok = f?.v === 1 && !!f.at && typeof f.at === 'object' && Object.values(f.at).every(Number.isFinite) && [f.last, f.day, f.n].every(n => n === undefined || Number.isFinite(n))
    this.#f = ok ? f as File : { v: 1, at: {} }
  }
  /** What is really here. asks: his own open questions. Beside the whistle stands what he wondered about it. */
  #here(asks: readonly string[]): { what: string; text: string }[] {
    const s: State = this.#b.state, now = this.#b.now(), day = dayNumber(s.born, now), whistle = s.items.find(i => i.id.split('~')[0] === 'whistle' && !i.on && (i.id === s.holding || Math.hypot(i.x - s.x, i.z - s.z) < NEAR)), blew = s.events.findLast(e => /^Blew into .*whistle/.test(e.text))
    // Has he heard it at all in what he still knows of these days?
    const wondered = asks.filter(a => /\bwhistle\b/i.test(a)).map(a => plainly(toHim(a), 120)).find(Boolean), all = s.events[0] && dayNumber(s.born, s.events[0].at) < day, out: { what: string; text: string }[] = []
    if (whistle && !(blew && dayNumber(s.born, blew.at) === day)) out.push({ what: 'whistle', text: `The ${whistle.name} ${whistle.id === s.holding ? 'is in your paws' : 'lies beside you'}.${wondered ? ` You wondered ${wondered.charAt(0).toLowerCase()}${wondered.slice(1)}` : all && !blew ? ' It has been silent for a long time.' : ''}` })
    const ash = s.fires.some(f => (f.coal ?? 0) >= 1 && f.until <= now && Math.hypot(f.x - s.x, f.z - s.z) < NEAR + 0.6)
    if ((ash || this.#b.tries?.().have().charcoal) && !s.drawings.some(d => dayNumber(s.born, d.at) === day)) out.push({ what: 'charcoal', text: `Charcoal lies ${ash ? 'in the ash beside you' : 'here'}. It leaves black lines on what it touches.` })
    return out
  }
  /** One of them, in a free moment. lately: the acts of his last thoughts. It counts only after came(). */
  passing(asks: readonly string[], lately: readonly (readonly Done[])[]): { text: string; came(): void } | undefined {
    const s = this.#b.state, now = this.#b.now(), f = this.#f, day = dayNumber(s.born, now), n = f.day === day ? f.n ?? 0 : 0
    if (s.body.sick || s.body.fear >= 25 || (this.#b.grown?.needs?.step ?? 0) >= 2 || n >= MOST || now - (f.last ?? -Infinity) < APART || !isFree(lately)) return
    const o = this.#here(asks).filter(o => now - (f.at[o.what] ?? -Infinity) >= EACH).sort((a, b) => (f.at[a.what] ?? 0) - (f.at[b.what] ?? 0))[0]
    return o && { text: o.text, came: () => { this.#f = { v: 1, last: now, what: o.what, day, n: n + 1, at: { ...f.at, [o.what]: now } }; saveLater(this.#file, this.#f) } }
  }
  tell(): Fact[] { return [] } // it speaks by itself, see passing()
  told(): void {}
  held(by: number): void { if (this.#f.last !== undefined) this.#f = { ...this.#f, last: this.#f.last + by } }
  wentBack(now: number, by: number): void { this.#f = setBack(this.#f, now, by); saveLater(this.#file, this.#f) }
  close(): void {}
}
