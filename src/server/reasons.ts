/**
 * Only with "knack": a pile that he laid down for something keeps the reason, in his own words. His body does not burn or use up such a pile for another thing. Only when he names what it is for, or takes it up himself, it is free.
 * Pure. The pile itself is a Heap with `for`, and an older version leaves that word alone.
 */
import { list, some, stuff } from '../shared/craft.ts'
import { grows } from '../shared/grow.ts'
import type { Heap } from '../shared/made.ts'
import { words } from './alike.ts'
import { sayable } from './sayable.ts'
import { cut } from './speech.ts'

const LONGEST = 60
/** His words for what a pile is for, short and seen from him: "for the beams of my house" is "the beams of your house". undefined: he gave none. */
export function reasonIn(said: unknown): string | undefined {
  if (typeof said !== 'string') return
  const plain = sayable(said).replace(/["“”\n]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:(?:it is|it's|they are|they're) )?for (?=\S)/i, '').replace(/[\s.,;:!]+$/, '')
  if (!plain || /^(?:null|none|nothing|undefined|n\/a|-+)$/i.test(plain)) return
  const his = plain.replace(/\bmy\b/gi, 'your').replace(/\b(?:I'm|I am)\b/g, 'you are').replace(/\bI\b/g, 'you').replace(/\bme\b/gi, 'you').replace(/\bmyself\b/gi, 'yourself')
  return cut(/^(?:The|A|An|Your|To|This|Later)\b/.test(his) ? his[0]!.toLowerCase() + his.slice(1) : his, LONGEST)
}
/** "for the beams", "to make beams". */
export const forWords = (why: string) => (/^(?:to|so|because|if|when|until) /i.test(why) ? why : `for ${why}`)
export const sameReason = (a: string | undefined, b: string | undefined) => (a ?? '').toLowerCase() === (b ?? '').toLowerCase()

/** Words that belong together: the parts of a house, a fire and the cold night, a meal, a bed, what binds, what holds things. */
const SAME = [
  /\b(?:house|hut|cabin|home|building|posts?|beams?|rafters?|roof|walls?|floor|door)\b/i, /\b(?:shelter|lean-to|cover|frame|leaning)\b/i, /\b(?:fire|firewood|campfire|flames?|burn\w*|tinder|kindling|warm\w*|heat|cook\w*|roast\w*|night|tonight|evening|cold)\b/i,
  /\b(?:food|eat\w*|meal|breakfast|lunch|dinner|supper|soup|stew|cook\w*|roast\w*|hungry|hunger)\b/i, /\b(?:bed|mat|sleep\w*|pillow|blanket)\b/i, /\b(?:ropes?|cords?|strings?|twine|lines?|bind\w*|tie|tying)\b/i, /\b(?:baskets?|bags?|weav\w*)\b/i, /\b(?:garden|plant\w*|sow\w*|field|seeds?)\b/i,
]
/** Is this use what the pile is for? said: all that he says of the act, or the name of the work. */
export function isFor(h: Pick<Heap, 'for' | 'has'>, said: string): boolean {
  const why = h.for
  if (!why || SAME.some(r => r.test(why) && r.test(said))) return true
  const own = new Set(Object.keys(h.has).flatMap(k => [...words(`${stuff(k).one} ${stuff(k).many}`)])), is = words(said)
  return [...words(why)].some(w => !own.has(w) && is.has(w)) // "poles" names each pole, and not this pile
}
/** Can this work take from the heap? Without the switch each heap is for all. */
export const goesInto = (h: Pick<Heap, 'for' | 'has'>, work: string): boolean => !grows('knack') || isFor(h, work)
/** "The 2 poles beside you lie there for the beams." */
export function liesFor(h: Pick<Heap, 'for' | 'has'>, kinds = Object.keys(h.has)): string {
  const all = kinds.filter(k => h.has[k]), one = all.length === 1 && h.has[all[0]!]!.n === 1
  return `The ${list(all.map(k => (h.has[k]!.n === 1 ? stuff(k).one : some(h.has[k]!.n, k))))} beside you ${one ? 'lies' : 'lie'} there ${forWords(h.for!)}.`
}
