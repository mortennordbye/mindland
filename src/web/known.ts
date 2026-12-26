/** What he knows of the land, for the map. */
import type { Pt } from '../shared/land.ts'
import { calledPlace } from '../shared/made.ts'
import { sourceOf } from '../shared/nature.ts'
import { SQUARE, squaresOf, thingsOf, type Been } from '../shared/past.ts'
import { knownPlaces } from '../shared/seen.ts'
import type { State } from '../shared/state.ts'
import { PIECE, terrain } from '../shared/terrain.ts'

export type Named = { name: string; at: Pt }
export const seenOf = (s: State) => s.seen
export const places = (s: State): Named[] => knownPlaces(s).map(p => ({ name: calledPlace(s, p), at: p.at }))
/** Where things are that he remembers. They never move. */
const spots = new Map<string, Pt | null>()
/** Circles that are open in the mist: what he knows, what he made, and where he walked. Only what is in this part of the map.
 *  more: some places are not known yet, ask again. To find a place far away, that piece of land must be made, so it finds one piece at a time. */
export function open(s: State, been: Been, a: { x: number; z: number; across: number }): { open: [x: number, z: number, metres: number][]; more: boolean } {
  const out: [number, number, number][] = [], near = (x: number, z: number, more: number) => Math.max(Math.abs(x - a.x), Math.abs(z - a.z)) < a.across / 2 + more
  const add = (x: number, z: number, r: number) => { if (near(x, z, 2 * r)) out.push([x, z, r]) }
  let made = false, more = false
  add(s.x, s.z, 24)
  for (const p of places(s)) add(...p.at, 14)
  for (const id of Object.keys(seenOf(s).things)) {
    let at = spots.get(id)
    if (at === undefined) {
      const [i, j] = id.split(':')[0]!.split(',').map(Number) as Pt
      if (!near((i + 0.5) * PIECE, (j + 0.5) * PIECE, PIECE)) continue
      if (!terrain().has(i, j)) { if (made) { more = true; continue } made = true }
      spots.set(id, at = sourceOf(id)?.at ?? null)
    }
    if (at) add(...at, 9)
  }
  for (const t of Object.values(thingsOf(s)).flat()) add(t.x as number, t.z as number, 10)
  for (const [x, z] of squaresOf(been)) add(x, z, SQUARE * 2.4)
  return { open: out, more }
}
