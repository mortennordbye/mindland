/** Tells him what makes his work go faster: a tool that helped, and when his paws know a work. swift.json in the folder of his life. The rule is in src/shared/swift.ts. Only with "swift". */
import type { State } from '../shared/state.ts'
import type { Fact, Lends, Part } from './part.ts'

export class Swift implements Part {
  readonly name = 'swift' as const
  #l: Lends
  constructor(l: Lends) { this.#l = l }
  tell(_s: State, _now: number): Fact[] { return [] }
  told(_keys: readonly string[], _now: number): void {}
  pulse(_s: State, _now: number, _event?: string): void {}
  held(_by: number): void {}
  wentBack(_now: number, _by: number): void {}
  close(): void {}
}
