/** Keeps the other raccoon: when she came, how much she trusts him, and what he knows of her. other.json in the folder of his life. Only with "other". */
import type { Being } from '../shared/being.ts'
import type { Pt } from '../shared/land.ts'
import type { OtherShown } from '../shared/other.ts'
import type { State } from '../shared/state.ts'
import type { Fact, Lends, Part } from './part.ts'

export type OtherFile = { v: 1; being: Being; shown: OtherShown; knows: { smoke?: number; prints?: number; camp?: number; her?: number }; times: number }
export class Other implements Part {
  readonly name = 'other' as const
  #l: Lends
  constructor(l: Lends) { this.#l = l }
  /** For walk_to: "smoke" gives a point one stage (110 m at most) on the way to it; "camp" and "raccoon" give the camp, only when he has seen it. */
  find(_target: string, _s: State, _now: number): Pt | undefined { return undefined }
  /** For look_at: what he sees of the smoke, the prints, the camp or her from where he stands. undefined: nothing of it is in sight. */
  look(_target: string, _s: State, _now: number): string | undefined { return undefined }
  tell(_s: State, _now: number): Fact[] { return [] }
  told(_keys: readonly string[], _now: number): void {}
  pulse(_s: State, _now: number, _event?: string): void {}
  shows(): OtherShown | undefined { return undefined }
  held(_by: number): void {}
  wentBack(_now: number, _by: number): void {}
  close(): void {}
}
