/** How his questions come to an end: what a crumb does on his tongue, what the animals eat, how a shy animal gets used to him, and where fish stand. Only with "learns". */
import { MEAT, NIBBLES } from './beasts.ts'
import { stuff } from './craft.ts'
import type { Kind } from './matter.ts'
import { waterNear } from './land.ts'
import { amountAt, sourcesNear, type Source } from './nature.ts'
import { flowAt } from './play.ts'
import type { State } from './state.ts'

export type Tongue = 'mild' | 'bitter' | 'burns' | 'sour'
/** From this risk on it can make him ill, and his tongue feels it. A root has less: only the earth on it makes him ill, and that seldom. */
export const FELT = 0.02
const STRONG = 0.1, STINGS = 0.3
/** What a crumb of this stuff does on his tongue. From `risk`, `food` and `bites` of the stuff, so it is true for new kinds too. What is mild does not make him ill. Raw flesh is sour, and not bitter. */
export function tongueOf(what: string): Tongue {
  const s = stuff(what), risk = s.risk ?? 0
  if (((s as Kind).bites ?? 0) >= STINGS) return 'burns'
  return risk < FELT ? 'mild' : MEAT.includes(what) ? 'sour' : risk >= STRONG ? 'burns' : 'bitter'
}
/** What each animal eats, of the stuff that he can eat too. The squirrel finds its own in the land, the mouse and the fox go to his heaps, and the others eat what he puts down. */
export const EATS: Record<'hedgehog' | 'squirrel' | 'mouse' | 'fox' | 'magpie' | 'duck', readonly string[]> = { hedgehog: ['grubs', 'fruit', 'berries'], squirrel: ['mushrooms', 'nuts'], mouse: NIBBLES, fox: MEAT, magpie: ['grubs', 'fruit', 'berries', 'seeds'], duck: ['seeds', 'grubs'] }
/** The steps of trust below 25, each with its own sentence. 3: it is past them, and the sentences of before begin. */
export function earlyStep(trust: number): 0 | 1 | 2 | 3 { return trust < 12 ? 0 : trust < 18 ? 1 : trust < 25 ? 2 : 3 }
/** How the animal is to him below 25. still: it stays on its spot just now, so that nothing is said that is not so. */
export function earlyWords(trust: number, still: boolean): string {
  const step = still ? earlyStep(trust) : 0
  return step === 1 ? 'It lifts its head and watches you, and it stays where it is.' : step >= 2 ? 'It looks up at you for a moment, and then it goes on with what it does.' : 'It watches you and keeps away.'
}

/** Metres along the bank: so far he sees fish. */
export const SEEN = 12
const AT_HAND = 3 // so near live the fish that swim into a trap
const far = (o: Source, x: number, z: number) => Math.hypot(o.at[0] - x, o.at[1] - z)
/** The place of fish that a trap at this point takes from. */
export const trapFish = (x: number, z: number): Source | undefined => sourcesNear([x, z], AT_HAND).find(o => o.what === 'fish')
/** How many fish stand within 12 m of this point of the bank now, at the nearest side that has some. It counts the same places and the same fish as the catch of a trap there. */
export function fishSeen(s: State, x: number, z: number, now: number): { n: number; where: 'here' | 'upstream' | 'downstream' | 'none' } {
  const p = waterNear(x, z, AT_HAND), f = p && flowAt(...p)
  const all = sourcesNear([x, z], SEEN).filter(o => o.what === 'fish').map(o => ({ d: far(o, x, z), n: amountAt(o, s.taken, now, s), where: far(o, x, z) <= AT_HAND || !f ? 'here' as const : (o.at[0] - x) * f.way[0] + (o.at[1] - z) * f.way[1] < 0 ? 'upstream' as const : 'downstream' as const })).filter(o => o.n > 0).sort((a, b) => a.d - b.d), first = all[0]
  return first ? { n: all.filter(o => o.where === first.where).reduce((n, o) => n + o.n, 0), where: first.where } : { n: 0, where: 'none' }
}
