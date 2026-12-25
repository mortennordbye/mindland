/** Who else lives in this land, and what a mind of rules is. Only types: the seam for all who come later. */
import type { Pt } from './land.ts'
import type { Does } from './other.ts'
import type { State } from './state.ts'

export type Move = { name: string; input: Record<string, unknown> } // the same as in tools/minds.ts
export type Being = { id: string; kind: 'raccoon'; home: Pt; came: number; trust: number; met: boolean }
export type RuleMind = (b: Being, s: State, now: number) => Does
