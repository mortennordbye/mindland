/** How his questions come to an end: what a crumb does on his tongue, what the animals eat, how a shy animal gets used to him, and where fish stand. Only with "learns". */
import type { State } from './state.ts'

export type Tongue = 'mild' | 'bitter' | 'burns' | 'sour'
/** What a crumb of this stuff does on his tongue. From `risk`, `food` and `bites` of the stuff, so it is true for new kinds too. */
export function tongueOf(_what: string): Tongue { return 'mild' }
/** What each animal eats, of the stuff that he can eat too. */
export const EATS: Record<'hedgehog' | 'squirrel' | 'mouse' | 'fox' | 'magpie' | 'duck', readonly string[]> = { hedgehog: [], squirrel: [], mouse: [], fox: [], magpie: [], duck: [] }
/** The steps of trust below 25, each with its own sentence. */
export function earlyStep(_trust: number): 0 | 1 | 2 | 3 { return 0 }
/** How many fish stand within 12 m of this point of the bank now. The same rule as the catch of a trap there. */
export function fishSeen(_s: State, _x: number, _z: number, _now: number): { n: number; where: 'here' | 'upstream' | 'downstream' | 'none' } { return { n: 0, where: 'none' } }
