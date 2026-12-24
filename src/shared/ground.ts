/** His changes to the land, as data for each square of it. Pure: no disk. */
import type { Hue } from './matter.ts'
import { PIECE } from './terrain.ts' // 48 m

export const AREA = 4 * PIECE                    // 192 m: one file
export const DEEPEST = -1.5, HIGHEST = 1.5       // metres that he can take away or add at one point
export const STEEPEST = 1.2                      // the most that two points beside each other may differ after a change
/** His changes in one square of the land. The key of each record is "cx,cz": the point inside the area, in steps of 0.5 m. high: metres added to the land of the seed. laid: the kind that lies on the ground there. hue: a colour on it. */
export type AreaFile = { v: 1; i: number; j: number; high: Record<string, number>; laid: Record<string, string>; hue: Record<string, Hue> }
export const areaOf: (x: number, z: number) => [i: number, j: number] = () => { throw new Error('not built yet') }
export const fileOf: (i: number, j: number) => string = () => { throw new Error('not built yet') } // "area.3_-2.json"
export const emptyArea: (i: number, j: number) => AreaFile = () => { throw new Error('not built yet') }
/** Metres to add to the ground of the seed at a point, between the points of the grid. 0 where nothing was changed. */
export function highAt(a: AreaFile | undefined, x: number, z: number): number { throw new Error('not built yet') }
/** He takes earth away in a circle. earth: how many loads came out. It gives back the same area when nothing can be taken. Pure. */
export function dig(a: AreaFile, x: number, z: number, r: number, deep: number): { area: AreaFile; earth: number } { throw new Error('not built yet') }
/** He puts earth there. used: how many of the loads went in. */
export function fill(a: AreaFile, x: number, z: number, r: number, loads: number): { area: AreaFile; used: number } { throw new Error('not built yet') }
export const COVERS = 0.25
/** He lays a kind on the ground. One piece covers COVERS = 0.25 square metres. */
export function lay(a: AreaFile, x: number, z: number, kind: string, n: number): { area: AreaFile; used: number } { throw new Error('not built yet') }
export function colour(a: AreaFile, x: number, z: number, r: number, hue: Hue): AreaFile { throw new Error('not built yet') }
/** Square metres that he changed. */
export function changed(a: AreaFile): number { throw new Error('not built yet') }
