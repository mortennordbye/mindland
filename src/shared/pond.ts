/** The water behind a wall of earth in a stream. Pure: the world and each window work out the same pool from the same ground. */
import { HOLDS, POOL } from './play.ts'
import { STEP, WATER } from './terrain.ts'

export type Pt = [x: number, z: number]
/** Metres at a point of the grid. */
export type Points = (gx: number, gz: number) => number
/** rise: how much higher the water stands at the wall. position, index: its surface for the picture. wet: the points under it, and wide: how far each is from the wall, by the way of the water. */
export type Pond = { rise: number; position: Float32Array; index: number[]; wet: Pt[]; wide: number[] }
const ease = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
/** So much of the rise is left, so many metres from the wall. */
export const slack = (l: number) => 1 - ease(POOL * 0.45, POOL, l)
const surfaceAt = (rise: number, l: number) => WATER - 0.02 + (rise + 0.02) * slack(l)

/**
 * The pool behind a wall of earth near a point, or null when no wall of his stands in the water there. up: the way against the stream. most: so high the water has come until now.
 * It never stands higher than his wall and the banks hold: when it finds a way round, it stays below that. So no water runs over it.
 * The water of this land has one height everywhere, so a pool has no other end up the stream: it goes down to the usual water over POOL metres, as the pools of his small dams do.
 */
export function pondOf(point: Points, seed: Points, x: number, z: number, up: readonly [number, number], most = HOLDS): Pond | null {
  const R = Math.ceil((POOL + 4) / STEP), n = 2 * R + 1, cx = Math.round(x / STEP), cz = Math.round(z / STEP), T = new Float64Array(n * n), wall: number[] = []
  for (let b = 0, k = 0; b < n; b++) for (let a = 0; a < n; a++, k++) {
    const gx = cx + a - R, gz = cz + b - R; T[k] = point(gx, gz)
    if (seed(gx, gz) < WATER && T[k]! > WATER && Math.hypot(a - R, b - R) < 7 / STEP) wall.push(k)
  }
  if (!wall.length) return null
  const side = (k: number) => ((k % n) - R) * STEP * up[0] + (Math.floor(k / n) - R) * STEP * up[1], from: number[] = [], low = Math.max(...wall.map(k => Math.abs(side(k)))) + 1.5
  // It begins in the water just above the wall.
  for (const k of wall) for (let s = 1; s < 8; s++) { const a = Math.round((k % n) + up[0] * s), b = Math.round(Math.floor(k / n) + up[1] * s), c = b * n + a; if (a > 0 && b > 0 && a < n - 1 && b < n - 1 && T[c]! < WATER) { from.push(c); break } }
  if (!from.length) return null
  const flood = (rise: number): Float64Array | null => {
    const way = new Float64Array(n * n).fill(Infinity), open = [...new Set(from)]
    for (const k of open) way[k] = 0
    for (let q = 0; q < open.length; q++) {
      const k = open[q]!, a = k % n, b = (k - a) / n
      if (side(k) < -low && T[k]! < WATER) return null // it found a way round the wall or over it
      for (const e of [1, -1, n, -n]) {
        const c = k + e, l = way[k]! + STEP
        if (a < 1 || b < 1 || a > n - 2 || b > n - 2 || way[c]! <= l || l > POOL) continue
        if (T[c]! < surfaceAt(rise, l)) { way[c] = l; open.push(c) }
      }
    }
    return way
  }
  let rise = 0, way: Float64Array | null = null
  for (let r = 0.02; r <= Math.min(HOLDS, most) + 1e-9; r += 0.02) { const w = flood(r); if (!w) break; rise = r; way = w }
  if (!way) return null
  // A little further than its edge, so that the land cuts it and not the grid.
  const high = new Map<number, number>()
  for (let k = 0; k < n * n; k++) if (way[k]! < Infinity) for (const e of [0, 1, -1, n, -n, n + 1, n - 1, 1 - n, -1 - n]) { const c = k + e; if (way[c] === Infinity || e === 0) high.set(c, Math.min(high.get(c) ?? Infinity, way[k]!)) }
  const p: number[] = [], index: number[] = [], spot = new Map<number, number>(), wet: Pt[] = [], wide: number[] = []
  for (const [k, l] of high) { const gx = cx + (k % n) - R, gz = cz + Math.floor(k / n) - R; spot.set(k, p.length / 3); p.push(gx * STEP, surfaceAt(rise, l), gz * STEP); if (way[k]! < Infinity) { wet.push([gx * STEP, gz * STEP]); wide.push(way[k]!) } }
  for (const k of high.keys()) { const a = spot.get(k)!, b = spot.get(k + 1), c = spot.get(k + n), d = spot.get(k + n + 1); if (b !== undefined && c !== undefined && d !== undefined) index.push(a, c, b, b, c, d) }
  return { rise, position: Float32Array.from(p), index, wet, wide }
}
/** How much higher the water stands at a point than it does in the open stream, with these pools: for putOver() in land.ts. */
export function standing(pools: readonly Pond[]): (x: number, z: number) => number {
  const key = (gx: number, gz: number) => (gz + 2e6) * 4194304 + gx + 2e6, all = new Map<number, number>()
  for (const p of pools) p.wet.forEach(([x, z], i) => { const k = key(Math.round(x / STEP), Math.round(z / STEP)); all.set(k, Math.max(all.get(k) ?? 0, p.rise * slack(p.wide[i]!))) })
  return (x, z) => all.get(key(Math.round(x / STEP), Math.round(z / STEP))) ?? 0
}
