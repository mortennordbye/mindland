/** How much faster his work goes with a good tool and with practice. Only with "swift". */
import type { Action, FormName } from './craft.ts'
import type { State } from './state.ts'

export const MOST_SWIFT = 4
/** How much faster this work goes with what he has in his paws, on him or beside him, and with his practice: 1 (bare paws, no practice) to MOST_SWIFT. by: the thing that helps, in his words. It changes nothing. */
export function swift(_s: State, _work: { what: FormName | string; act: Action; stuff: readonly string[] }, _now: number): { rate: number; by?: string } { return { rate: 1 } }
