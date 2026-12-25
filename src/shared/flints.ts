/**
 * Dark smooth stones at the edge of the water. A stream washes the earth off them, and there they lie bare, wet and shiny.
 * They came later than the first land, so they have ids of their own ("i,j:f12") and nothing of the first land moves: a life that is saved keeps all that it knows.
 * The places with a story and the raw kinds are chosen without them and before them, see firstSourcesNear() in nature.ts.
 */
import { depositsNear, offIt } from './deposits.ts'
import { PIECE, WATER, type Source, type Terrain } from './terrain.ts'

const SIDE = 6, N = PIECE / SIDE
/** In how many of the squares of 6 m with a wet edge in them one lies. */
const SHARE = 0.2
/** The ground there: just under the water, or so little over it that each wave comes to it. */
const LOW = WATER - 0.06, HIGH = WATER + 0.2
const all = new WeakMap<Terrain, Map<string, Source[]>>()
export const isFlint = (id: string) => /^-?\d+,-?\d+:f\d+$/.test(id)

export function flintsOf(land: Terrain, i: number, j: number): Source[] {
  let made = all.get(land)
  if (!made) all.set(land, made = new Map())
  const key = `${i},${j}`, had = made.get(key)
  if (had) return had
  const out: Source[] = [], far = (at: readonly [number, number], x: number, z: number) => Math.sqrt((at[0] - x) * (at[0] - x) + (at[1] - z) * (at[1] - z))
  const free = (x: number, z: number) => {
    const h = land.ground(x, z)
    if (h < LOW || h > HIGH || ![[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].some(([a, b]) => land.ground(x + a!, z + b!) < WATER - 0.05)) return false
    return !land.treesNear(x, z, 4).some(t => far([t.x, t.z], x, z) < t.trunk + 0.4) && !land.rocksNear(x, z, 5).some(o => far([o.x, o.z], x, z) < o.r + 0.4) && !land.cavesNear(x, z, 5).length && !land.sourcesNear(x, z, 1.6).length && !depositsNear([x, z], 9, []).some(d => offIt(d, x, z) < 0.4)
  }
  for (let q = 0; q < N * N; q++) {
    const a = q % N, b = (q - a) / N, luck = (k: number) => land.chance(i * N + a + land.from[0] / SIDE, j * N + b + land.from[1] / SIDE, k)
    if (luck(540) < SHARE) for (let k = 0; k < 14; k++) {
      const x = Math.round((i * PIECE + (a + luck(541 + 2 * k)) * SIDE) * 100) / 100, z = Math.round((j * PIECE + (b + luck(542 + 2 * k)) * SIDE) * 100) / 100
      if (x > i * PIECE && x < (i + 1) * PIECE && z > j * PIECE && z < (j + 1) * PIECE && free(x, z)) { out.push({ id: `${key}:f${q}`, what: 'flint', at: [x, z], area: land.kindAt(x, z) }); break }
    }
  }
  if (made.size >= 600) made.clear()
  made.set(key, out)
  return out
}
