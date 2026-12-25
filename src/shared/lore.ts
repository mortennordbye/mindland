/** What he knows of places: where each kind of stuff grows or lies, and what this season does not give. Only with "lore". */
import type { State } from './state.ts'

export type Spot = { x: number; z: number; at: number; n: number; by: 'took' | 'saw' } // n: how often
export type LoreFile = { v: 1; spots: Record<string, Spot[]> } // by the key of the stuff. At most 4 spots for a kind, 60 kinds.
/** "at the stream, below the ford": from the nearest place that he knows (seen.places) and the way from it. Never a number. */
export function whereWords(_p: Spot, _s: State): string { return '' }
/** The stuff that this text names and that the land does not give in this season. */
export function notNow(_text: string, _s: State, _now: number): string | undefined { return undefined }
