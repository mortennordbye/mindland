/** One measure of a life, the same for all tests. */
export type Measure = {
  days: number; died: boolean
  acts: number; tries: number; walks: number            // counts of his acts
  kinds: number; depth: number                          // new kinds, and the longest chain
  laws: number; walls: number                           // laws used, and open questions
  goals: { set: number; done: number }                  // wishes with a plan, and those that came true
  fun: { mean: number; low: number }; mood: { mean: number; low: number }
  ground: number                                        // square metres changed
  request: { mean: number; most: number }               // size of one request to his mind, as sizeOf() of cost.ts counts it
  isOf: string[]                                        // the real identities of his new kinds, for the comparison of lives
}
export function measure(dir: string): Measure { throw new Error('not built yet') }
/** How much two lives share of their new kinds: 0 nothing, 1 all. */
export function shared(a: Measure, b: Measure): number { throw new Error('not built yet') }
