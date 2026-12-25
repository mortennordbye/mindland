/** The paths that his feet make: how each metre of ground wears and grows green again, and the lines that come of it. Only with "trails". */
import type { Pt } from './land.ts'
import type { State } from './state.ts'

export const CELL = 1 // metre
export const STEP_ADDS = 0.04 // one walk over a cell
export const FLAT = 0.3, BARE = 0.65 // from here the grass lies flat; from here the earth is bare
export const HALF = 12 // of his days: half of the wear is gone
export const MOST_CELLS = 5000 // the faintest go first
export type TrailsFile = { v: 1; at: number; wear: Record<string, number>; last?: [x: number, z: number] } // key "i,j" of the cell
export function tread(_f: TrailsFile, _from: Pt, _to: Pt, _much?: number): void {}
export function fade(_f: TrailsFile, _now: number): void {}
export function wearAt(_f: TrailsFile, _x: number, _z: number): number { return 0 }
/** The paths as lines, for a window and the map: joined cells of FLAT and more, made simple. At most 40 lines and 400 points. w: 0 to 1. */
export type TrailsShown = { key: string; lines: [x: number, z: number, w: number][][] }
export function linesOf(_f: TrailsFile): TrailsShown { return { key: '', lines: [] } }
/** The two places that he knows (seen.places, his home) at the ends of a line, when both ends are within 8 m of one. */
export function joins(_line: TrailsShown['lines'][number], _s: State): [from: string, to: string] | undefined { return undefined }
