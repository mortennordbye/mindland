/** Keeps where the land gets thick and what he took from it: sprout.json in the folder of his life. Only with "sprout". */
import type { SproutShown } from '../shared/sprout.ts'
import type { State } from '../shared/state.ts'
import type { Fact, Lends, Part } from './part.ts'

export class Sprout implements Part {
  readonly name = 'sprout' as const
  #l: Lends
  constructor(l: Lends) { this.#l = l }
  /** How fast this source comes back, see src/shared/sprout.ts. */
  rate(_id: string): number { return 1 }
  tell(_s: State, _now: number): Fact[] { return [] }
  told(_keys: readonly string[], _now: number): void {}
  pulse(_s: State, _now: number, _event?: string): void {}
  shows(): SproutShown | undefined { return undefined }
  held(_by: number): void {}
  wentBack(_now: number, _by: number): void {}
  close(): void {}
}
