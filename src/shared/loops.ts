/** Where his life goes round: the same act on the same thing with the same answer. It reads his journal, and no word of his is in what it says. */

/** One loop. No word of his is in it. of: a key of STUFF, a kind of built thing, a kind of place or animal, else 'thing'. says: the first 8 letters of a hash of the answer. kind: what sort of answer it was. */
export type Loop = { act: string; of: string; says: string; kind: 'same words' | 'nothing came' | 'out of reach' | 'not there' | 'fell apart' | 'other'; times: number; days: number; hours: number }
/** The acts of a journal, each once (a thought is written twice: take the later line of each id). */
export function actsOf(_lines: Iterable<string>): { at: number; day: number; act: string; of: string; says: string }[] { return [] }
/** A loop: the same act on the same thing with the same answer, 3 times and more on one day, or 6 times and more in all. The longest first. At most 50. */
export function loopsOf(_acts: ReturnType<typeof actsOf>): Loop[] { return [] }
/** One number for a life: the share of acts that are in a loop. */
export function share(_acts: ReturnType<typeof actsOf>): number { return 0 }
