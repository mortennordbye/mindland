/** Keeps what his tongue told him, which animal he saw eat what, and which question came to its end: learns.json in the folder of his life. Only with "learns". */
import type { State } from '../shared/state.ts'
import type { Tongue } from '../shared/learns.ts'
import type { Fact, Lends, Part } from './part.ts'

export type LearnsFile = { v: 1; tongue: Record<string, Tongue>; ate: Record<string, string>; asked: Record<string, { n: number; day: number }>; ended: string[] }
// tongue: at most 80 kinds. ate: kind of food -> the animal that he saw eat it, at most 80. asked: at most 200 keys, the oldest goes. ended: at most 200.
export class Learns implements Part {
  readonly name = 'learns' as const
  #l: Lends
  constructor(l: Lends) { this.#l = l }
  /** A crumb, a lick, a nibble, a small bite of this thing. undefined: the words do not say so. */
  crumb(_words: string): string | undefined { return undefined }
  /** He got this answer to this act on this thing. On the third time on one day: the closing fact for it, once. Else undefined. */
  asked(_act: string, _of: string, _says: string, _now: number): string | undefined { return undefined }
  /** An animal ate this, and he could see it (within its SIGHT and awake). */
  sawEat(_animal: string, _what: string, _now: number): void {}
  /** What he sees in the water when he looks at it from the bank. undefined: dark, rain, or too far. */
  water(_s: State, _now: number): string | undefined { return undefined }
  tell(_s: State, _now: number): Fact[] { return [] }
  told(_keys: readonly string[], _now: number): void {}
  pulse(_s: State, _now: number, _event?: string): void {}
  held(_by: number): void {}
  wentBack(_now: number, _by: number): void {}
  close(): void {}
}
