/** He sits on his horse. What a window gets of it (View.next.ride), how fast it goes, and where a horse can go. The part itself: src/server/ride.ts. The picture: src/web/ride.ts.
 *  No position is sent. While he sits up there his own way is the way of the horse: the same path, start and pace, so both are at the same place at each moment. */
import { areaAt, blocked, bushesNear, gridFor, ground, inCave, rocksNear, steep, treesNear, wideGrid, water, type Grid, type Pt } from './land.ts'
import { distanceTo, homeAt, type Built } from './made.ts'

/** up: he gets on. slip: he jumps, and slides down again. down: he gets off. fall: he falls off. */
export type RideMove = 'up' | 'slip' | 'down' | 'fall'
export type RideShown = {
  on?: string // the id of the horse that carries him
  move?: { how: RideMove; id: string; at: number; from: readonly [x: number, z: number, heading: number] } // the last time that he got on or off. up and slip: where he stood. down and fall: where the horse stood
  gear?: Record<string, { rope?: true; cloth?: true }> // what the horses wear: a rope round the head, a cloth on the back
}
/** So long is each of them, in milliseconds. */
export const MOVES: Record<RideMove, number> = { up: 1700, slip: 1500, down: 1300, fall: 900 }
/** Metres each second. On foot he goes about 0.55. */
export const WALK = 1.25, TROT = 2.3, FORD = 0.7, WOOD = 0.95, SNOW = 0.9, HILL = 0.9
/** A horse stands in water that is so deep at the most, and goes up ground that is so steep. */
export const DEEP = 0.45, STEEP = 0.62

/** Does this place slow its feet? */
export const inWood = (x: number, z: number): boolean => { const a = areaAt(x, z); return a === 'old forest' || a === 'pine slope' }
const hits = (x: number, z: number) => treesNear(x, z, 2).some(t => Math.hypot(t.x - x, t.z - z) < t.trunk + 0.15) || rocksNear(x, z, 2).some(o => Math.hypot(o.x - x, o.z - z) < o.r + 0.1) || bushesNear(x, z, 2).some(o => Math.hypot(o.x - x, o.z - z) < o.r)
/** Where a horse can go: also through water that is not deep, never into a home or a cave, and only where there is room on both sides of it. walk: where he can go on foot. */
export function horseLand(walk: Grid, built: readonly Built[]): Grid {
  const low = [...built], free = (x: number, z: number, was: boolean): boolean => {
    if (was) return !homeAt(low, x, z, 0.3) && !inCave(x, z)
    const g = ground(x, z)
    if (g > 0.1 || !blocked(x, z)) return false // no water stops him there
    const top = water(x, z)
    if (top - g < 0.05 || [[0, 0], [0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]].some(([a, b]) => top - ground(x + a!, z + b!) > DEEP)) return false
    return steep(x, z) < 1.05 && !hits(x, z) && !low.some(b => !b.held && Math.abs(b.x - x) < 4 && Math.abs(b.z - z) < 4 && distanceTo(b, x, z) < 0.35)
  }
  return wideGrid(gridFor(walk, free), 1)
}
export const lengthOf = (p: readonly Pt[]): number => p.reduce((n, q, i) => n + (i ? Math.hypot(q[0] - p[i - 1]![0], q[1] - p[i - 1]![1]) : 0), 0)
