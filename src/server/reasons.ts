/**
 * Only with "knack": a pile that he laid down for something keeps the reason, in his own words. His body does not burn or use up such a pile for another thing. Only when he names what it is for, or takes it up himself, it is free.
 * Pure. The pile itself is a Heap with `for`, and an older version leaves that word alone.
 */
import { DAY, HOUR } from '../shared/clock.ts'
import { list, some, stuff, stuffIn } from '../shared/craft.ts'
import { grows } from '../shared/grow.ts'
import { homesOf, isStray, type Heap } from '../shared/made.ts'
import { isLight } from '../shared/seasons.ts'
import type { State } from '../shared/state.ts'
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

/** The works that the world knows for certain, and the words for each. A time, a place or the name of the stuff itself is none of them. parts: how many of each part make it whole. */
type Work = { is: RegExp; parts?: Partial<Record<string, number>>; form?: string }
const WORKS: readonly Work[] = [
  { is: /\b(?:fires?|firewood|campfire|flames?|sparks?|strik\w*|ash(?:es)?|embers?|coals?|glow\w*|tinder|kindling|burn\w*|cook\w*|roast\w*)\b/i },
  { is: /\bposts?\b/i, parts: { post: 4 } }, { is: /\bbeams?\b/i, parts: { beams: 1 } }, { is: /\b(?:roof|rafters?)\b/i, parts: { roof: 2 } }, { is: /\bwalls?\b/i, parts: { wall: 4 } }, { is: /\bfloor\b/i, parts: { floor: 1 } }, { is: /\bdoor\b/i, parts: { door: 1 } },
  { is: /\b(?:house|hut|cabin)\b/i, parts: { post: 4, beams: 1, roof: 2, wall: 4, floor: 1, door: 1 } },
  { is: /\b(?:shelter|lean-to)\b/i, parts: { frame: 1, cover: 1 } },
  { is: /\b(?:bed|mat)\b/i, form: 'bed' }, { is: /\b(?:ropes?|cords?|twine)\b/i, form: 'rope' }, { is: /\bbaskets?\b/i, form: 'basket' }, { is: /\b(?:fish )?trap\b/i, form: 'fish trap' }, { is: /\b(?:drying )?rack\b/i, form: 'drying rack' },
]
const FIRE = WORKS[0]!, isHouse = (w: Work) => !!w.parts && !w.parts.frame
/** Behind these words stands where or when, and not for what: "the fire after the rain", "the pile under my roof". */
const PLACE = /\s+(?:under|below|by|beside|near|next to|at|in|into|on|onto|inside|outside|behind|after|before|from|with|when|while|until|of|so|that|which|where|i|you)\s.*$/i
/** "Roots to lay by in the basket": the basket is not what he makes. */
const WHERE = /\b(?:(?:in|into|inside|under|by|beside|near|at|from|over|on|onto)\s+)+(?:(?:the|my|a|your|old|cold|damp)\s+)*\w+/gi
const worksIn = (text: string) => WORKS.filter(w => w.is.test(text)), worksOf = (why: string) => worksIn(why.replace(PLACE, ''))
const HOLDS = 2 * DAY // so long a reason counts for a work that nobody sees yet
type Mine = Pick<State, 'built' | 'ways' | 'body' | 'fires' | 'heaps' | 'carry' | 'x' | 'z'>
/** Is this work still to do? A work that is whole or that he made since then needs no pile any more, and one that never began holds it for two days. */
function open(s: Mine, w: Work, since: number | undefined): boolean {
  if (w === FIRE) return true // it eats each day
  const { parts, form } = w, young = since !== undefined && s.body.at - since < HOLDS
  if (parts) {
    const homes = homesOf(s.built).filter(h => h.kind === (isHouse(w) ? 'house' : 'shelter') && !isStray(h, s.built))
    return homes.length ? !homes.some(h => Object.entries(parts).every(([k, n]) => h.parts.filter(p => p.what === k && p.left <= 0).length >= n!)) : isHouse(w) && young
  }
  const all = s.built.filter(b => !b.held && (form === 'bed' ? /^bed/.test(b.what) : b.what === form))
  if (form === 'basket' && [s.carry, ...s.heaps.map(h => h.has)].some(g => g.basket)) return false // he has one, so it can be the place for it
  return all.some(b => b.left > 0) || (!all.length && young && !s.ways.some(o => (form === 'bed' ? /^bed/.test(o.key) : o.key === form) && o.at > since!))
}
const KEEPS = /\b(?:winter|stor\w+|keep\w*|kept|dry|lay by|laid by|later|sav\w+)\b/i
/** Words that say nothing of a work, of a person or of another thing. */
const PLAIN = /^(?:winter|stor\w+|keep\w*|kept|dry\w*|dried|lay\w*|laid|by|later|sav\w+|hold\w*|food|stuff|things?|supply|supplies|heaps?|piles?|for|the|an?|of|and|or|your|it|them|they|to|so|out|from|rain|snow|cold|wet|safe|always|waiting|ready|next|until|now|then|some|more|all|days?|times?|tomorrow|evening|what|s)$/i
/** Does it only say that he lays it by? "The dog's spot, soft and dry", "Ada, when she comes later" and "the fence, later" say what it is for. What comes behind a place or a time does not count. */
const lays = (why: string) => KEEPS.test(why) && why.replace(PLACE, '').split(/[,;.:]/)[0]!.split(/[^\p{L}]+/u).filter(Boolean).every(w => PLAIN.test(w) || !!stuffIn(w))
/** Only with "order": he lays it by, and it is for no work. under: he wants it under his roof, and then dry wood for a fire is laid by too. */
export const onlyKeeps = (why: string | undefined, under = false): boolean => { const all = why ? worksOf(why) : []; return !why || (all.length ? under && all.every(w => w === FIRE) : lays(why)) }
/** The work that his words are for. "A prop standing up under the beam" names one only in the place, and that counts when nothing else is named and it is for nobody. */
const SOMEBODY = /\b(?:dog|cat|horse|bird|fox|deer|animal|friend|visitor|guest|somebody|someone|gift|present)s?\b|\p{Lu}\p{L}+/u
const forWork = (why: string) => { const all = worksOf(why); return all.length || SOMEBODY.test(why) ? all : worksIn(why) }
/** Only with "order": may what he lays down for this lie in that heap, and what is the heap for then? The same words, or both only laid by, or both for one work that the world knows. Words that are true for only a half of it go, and the name of the work stays. undefined: two heaps for two things stay two. */
export function together(was: string | undefined, why: string | undefined): { for?: string } | undefined {
  if (sameReason(was, why)) return why ? { for: why } : {}
  if (onlyKeeps(was) && onlyKeeps(why)) return was && why && [was, why].every(t => /\bwinter\b/i.test(t)) ? { for: 'winter' } : {}
  if (!was || !why) return
  const a = forWork(was), b = forWork(why), work = a.find(w => b.includes(w)), name = work && work.is.exec(was)?.[0].toLowerCase()
  return work && !(isHouse(work) && /^(?:house|hut|cabin)$/.test(name!)) ? { for: work === FIRE ? 'the fire' : `the ${name}` } : a.some(isHouse) && b.some(isHouse) ? { for: 'the house' } : undefined // each part is for the house
}
/** What the heap is for, as long as that is so. Only with "order" a reason ends: when it is old and the world knows that this work is done, or that nobody began it. */
export const reasonOf = (s: Mine, h: Pile): string | undefined => { const all = h.for && grows('order') && h.since !== undefined && s.body.at - h.since >= HOLDS ? worksOf(h.for) : []; return all.length && !all.some(w => open(s, w, h.since)) ? undefined : h.for }
/** He freezes, or it is night and his fire is about to go out or went out just now. Then he burns what is there. */
const COLD = 45, LOW = HOUR, OUT = 3 * HOUR, NEAR = 12
const urgent = (s: Mine) => s.body.warm < COLD || (!isLight(s.body.at, s as State) && s.fires.some(f => Math.hypot(f.x - s.x, f.z - s.z) < NEAR && f.until - s.body.at < LOW && s.body.at - f.until < OUT) && !s.fires.some(f => Math.hypot(f.x - s.x, f.z - s.z) < NEAR && f.until - s.body.at >= LOW))

type Pile = Pick<Heap, 'for' | 'has' | 'since'>
/** Does it lie there for this work? */
export const isFor = (h: Pile, work: string): boolean => { const all = h.for ? worksOf(h.for) : [], is = worksIn(work); return all.some(w => is.some(o => o === w || (isHouse(o) && isHouse(w)))) }
/** Is it kept for another work? Only when the world knows for certain what it is for, that this is still to do, and that he does something else now. In doubt it locks nothing. said: all that he says of what he does. */
export function kept(s: Mine, h: Pile, said: string): boolean {
  if (!h.for || !grows('knack')) return false
  const all = worksOf(h.for).filter(w => open(s, w, h.since))
  return all.length > 0 && worksIn(said.replace(WHERE, ' ')).length > 0 && !isFor(h, said)
}
/** Can this use take from the heap? */
export const mayTake = (s: Mine, h: Pile, said: string): boolean => !kept(s, h, said) || (FIRE.is.test(said) && urgent(s))
/** What of the heap he can use now. Stones that he kept for another work can still strike a spark: they stay as they are. */
export const openIn = (s: Mine, h: Pile, said: string): Pile['has'] => (mayTake(s, h, said) ? h.has : FIRE.is.test(said) ? Object.fromEntries(Object.entries(h.has).filter(([k]) => k === 'flint' || k === 'stone')) : {})
/** "The 2 poles beside you lie there for the beams." */
export function liesFor(h: Pick<Heap, 'for' | 'has'>, kinds = Object.keys(h.has)): string {
  const all = kinds.filter(k => h.has[k]), one = all.length === 1 && h.has[all[0]!]!.n === 1
  return `The ${list(all.map(k => (h.has[k]!.n === 1 ? stuff(k).one : some(h.has[k]!.n, k))))} beside you ${one ? 'lies' : 'lie'} there ${forWords(h.for!)}.`
}
