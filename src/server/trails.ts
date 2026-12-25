/** Keeps how his feet wear the ground: trails.json in the folder of his life. Only with "trails". */
import type { State } from '../shared/state.ts'
import type { TrailsShown } from '../shared/trails.ts'
import type { Fact, Lends, Part } from './part.ts'

export class Trails implements Part {
  readonly name = 'trails' as const
  #l: Lends
  constructor(l: Lends) { this.#l = l }
  tell(_s: State, _now: number): Fact[] { return [] }
  told(_keys: readonly string[], _now: number): void {}
  pulse(_s: State, _now: number, _event?: string): void {}
  shows(): TrailsShown | undefined { return undefined }
  held(_by: number): void {}
  wentBack(_now: number, _by: number): void {}
  close(): void {}
}
