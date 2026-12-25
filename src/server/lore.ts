/** Keeps where he took and saw each kind of stuff: lore.json in the folder of his life. Only with "lore". */
import type { State } from '../shared/state.ts'
import type { Fact, Lends, Part } from './part.ts'

export class Lore implements Part {
  readonly name = 'lore' as const
  #l: Lends
  constructor(l: Lends) { this.#l = l }
  /** The nearest spot that he knows for this word, when it has something now. For walk_to. */
  find(_target: string, _s: State, _now: number): { x: number; z: number } | undefined { return undefined }
  /** A fact for the first open step of the plan he works on, when the step names what the season does not give. */
  step(_text: string, _s: State, _now: number): Fact | undefined { return undefined }
  tell(_s: State, _now: number): Fact[] { return [] }
  told(_keys: readonly string[], _now: number): void {}
  pulse(_s: State, _now: number, _event?: string): void {}
  held(_by: number): void {}
  wentBack(_now: number, _by: number): void {}
  close(): void {}
}
