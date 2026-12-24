/** His changes to the land, as data for each square of it. Pure: no disk. */
import type { Hue } from './matter.ts'
import { PIECE, STEP } from './terrain.ts' // 48 m, 0.5 m

export const AREA = 4 * PIECE                    // 192 m: one file
export const DEEPEST = -1.5, HIGHEST = 1.5       // metres that he can take away or add at one point
export const STEEPEST = 1.2                      // the most that two points beside each other may differ after a change
/** Points along one side of an area: 0 to N - 1. The point on the edge belongs only to the next area, so no height is stored twice. */
export const N = AREA / STEP
/** Cubic metres of one load: one centimetre at one point, about 4 kilos. All heights are whole centimetres, so loads are whole numbers and no earth is lost by rounding. */
export const LOAD = 0.01 * STEP * STEP
/** His changes in one square of the land. The key of each record is "cx,cz": the point inside the area, in steps of 0.5 m. high: metres added to the land of the seed. laid: the kind that lies on the ground there. hue: a colour on it. day: the day on which a point was worked on for the last time, or on which he last stood on it. Never change one in place: the heights are read once and kept. */
export type AreaFile = { v: 1; i: number; j: number; high: Record<string, number>; laid: Record<string, string>; hue: Record<string, Hue>; day: Record<string, number> }
/** Only during a change over an edge: the points round the circle, of all the areas that it touches. box: the first and last point on each axis, counted from the corner of the area (i, j). It is never saved. */
export type Patch = AreaFile & { box: Box }
export type Box = readonly [x0: number, z0: number, x1: number, z1: number]
const OWN: Box = [0, 0, N - 1, N - 1]
const boxOf = (a: AreaFile): Box => (a as Partial<Patch>).box ?? OWN

/** Over the whole points and not over metres, so that a number just beside an edge never falls between two areas. The 0 takes the sign from a -0. */
export const areaOf = (x: number, z: number): [i: number, j: number] => [Math.floor(Math.floor(x / STEP) / N) + 0, Math.floor(Math.floor(z / STEP) / N) + 0]
export const fileOf = (i: number, j: number): string => `area.${i}_${j}.json`
/** Does this circle touch the area? A change reaches one step over its low edges, because the ground goes evenly from point to point. */
export const touches = (a: Pick<AreaFile, 'i' | 'j'>, x: number, z: number, r: number): boolean => { const off = (p: number, i: number) => Math.max(i * AREA - STEP - p, 0, p - (i + 1) * AREA); return Math.hypot(off(x, a.i), off(z, a.j)) <= r }
export const emptyArea = (i: number, j: number): AreaFile => ({ v: 1, i, j, high: {}, laid: {}, hue: {}, day: {} })
export const isEmpty = (a: AreaFile): boolean => { for (const r of [a.high, a.laid, a.hue, a.day]) for (const _ in r) return false; return true }
export const pointOf = (key: string): [cx: number, cz: number] => { const c = key.indexOf(','); return [Number(key.slice(0, c)), Number(key.slice(c + 1))] }

// The heights of an area in blocks of 16 by 16 points. To look up a text key for each corner is several times slower.
const SIDE = 16
type Grid = { x0: number; z0: number; wide: number; deep: number; row: number; blocks: (Float64Array | undefined)[] }
const grids = new WeakMap<AreaFile['high'], Grid>()
function gridOf(a: AreaFile): Grid {
  let g = grids.get(a.high)
  if (g) return g
  const [x0, z0, x1, z1] = boxOf(a), row = Math.ceil((x1 - x0 + 1) / SIDE)
  g = { x0, z0, wide: x1 - x0 + 1, deep: z1 - z0 + 1, row, blocks: [] }
  for (const key in a.high) {
    const [cx, cz] = pointOf(key), u = cx - x0, v = cz - z0
    if (u >= 0 && v >= 0 && u < g.wide && v < g.deep) (g.blocks[(v >> 4) * row + (u >> 4)] ??= new Float64Array(SIDE * SIDE))[(v & 15) * SIDE + (u & 15)] = a.high[key]!
  }
  grids.set(a.high, g)
  return g
}
function point(g: Grid, cx: number, cz: number): number {
  const u = cx - g.x0, v = cz - g.z0
  if (!(u >= 0 && v >= 0 && u < g.wide && v < g.deep)) return 0
  const b = g.blocks[(v >> 4) * g.row + (u >> 4)]
  return b ? b[(v & 15) * SIDE + (u & 15)]! : 0
}
const between = (a: number, b: number, c: number, d: number, p: number, q: number) => (a * (1 - p) + b * p) * (1 - q) + (c * (1 - p) + d * p) * q

/** Metres to add to the ground of the seed at a point, between the points of the grid. 0 where nothing was changed. It knows only this area: in the last half metre before the next one the other side counts as 0. highOver() knows both. */
export function highAt(a: AreaFile | undefined, x: number, z: number): number {
  if (!a) return 0
  const gx = Math.floor(x / STEP), gz = Math.floor(z / STEP), cx = gx - a.i * N, cz = gz - a.j * N, g = gridOf(a)
  return between(point(g, cx, cz), point(g, cx + 1, cz), point(g, cx, cz + 1), point(g, cx + 1, cz + 1), x / STEP - gx, z / STEP - gz)
}
/** The same over all areas, without a jump at an edge or a corner. at: the area with these numbers, or undefined when nothing was changed there. */
export function highOver(at: (i: number, j: number) => AreaFile | undefined, x: number, z: number): number {
  const gx = Math.floor(x / STEP), gz = Math.floor(z / STEP), i = Math.floor(gx / N), j = Math.floor(gz / N), cx = gx - i * N, cz = gz - j * N
  if (cx < N - 1 && cz < N - 1) return highAt(at(i, j), x, z)
  const h = (u: number, v: number) => { const di = u === N ? 1 : 0, dj = v === N ? 1 : 0, a = at(i + di, j + dj); return a ? point(gridOf(a), u - di * N, v - dj * N) : 0 }
  return between(h(cx, cz), h(cx + 1, cz), h(cx, cz + 1), h(cx + 1, cz + 1), x / STEP - gx, z / STEP - gz)
}

/** The points of a circle that are in this area, and how far each is from the middle, in steps. The circle always holds at least one point of the land. */
function circle(a: AreaFile, x: number, z: number, r: number): { cx: number; cz: number; d: number }[] {
  const [x0, z0, x1, z1] = boxOf(a), u = x / STEP - a.i * N, v = z / STEP - a.j * N, R = Math.max(r, STEP) / STEP, out: { cx: number; cz: number; d: number }[] = []
  if (![u, v, R].every(Number.isFinite)) return out
  for (let cz = Math.max(z0, Math.ceil(v - R)); cz <= Math.min(z1, Math.floor(v + R)); cz++) for (let cx = Math.max(x0, Math.ceil(u - R)); cx <= Math.min(x1, Math.floor(u + R)); cx++) {
    const d = Math.hypot(cx - u, cz - v)
    if (d < R) out.push({ cx, cz, d })
  }
  return out
}

const CM = 100, LOW = Math.round(DEEPEST * CM), TOP = Math.round(HIGHEST * CM), STEEP = Math.round(STEEPEST * CM)
const RIM = 0.1 // at the edge of the circle he works a tenth as much as in the middle
/**
 * Moves loads one by one: sign -1 takes, 1 gives. The work is a bowl, and it grows by one centimetre in the middle in each round.
 * A point that would be too deep, too high or too steep waits, and goes on when its neighbour has moved. So a fill with the loads of a dig that met no limit gives back the same land.
 */
function work(a: AreaFile, x: number, z: number, r: number, sign: -1 | 1, rounds: number, most: number): { area: AreaFile; n: number } {
  const points = circle(a, x, z, r)
  if (!points.length || !(rounds >= 1) || !(most >= 1)) return { area: a, n: 0 }
  // The heights of the box round the circle, with one more point on each side, in centimetres.
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
  for (const p of points) { x0 = Math.min(x0, p.cx); z0 = Math.min(z0, p.cz); x1 = Math.max(x1, p.cx); z1 = Math.max(z1, p.cz) }
  const row = x1 - x0 + 3, h = new Int32Array(row * (z1 - z0 + 3)), g = gridOf(a), R = Math.max(r, STEP) / STEP
  for (let cz = z0 - 1, k = 0; cz <= z1 + 1; cz++) for (let cx = x0 - 1; cx <= x1 + 1; cx++, k++) h[k] = Math.round(point(g, cx, cz) * CM)
  const all = points.map(p => ({ key: `${p.cx},${p.cz}`, k: (p.cz - z0 + 1) * row + p.cx - x0 + 1, w: Math.max(RIM, 1 - (p.d / R) ** 2), done: 0 }))
  const limit = (k: number) => (sign < 0 ? h[k]! <= LOW : h[k]! >= TOP), steep = (k: number) => { const to = h[k]! + sign; return [k - 1, k + 1, k - row, k + row].some(q => sign * (to - h[q]!) > STEEP) }
  let n = 0
  // At the edge a point wants to move once in ten rounds. After more rounds than that without a load, none can ever move again.
  for (let round = 1, idle = 0; round <= rounds && idle <= 1 / RIM + 1 && n < most; round++) {
    const was = n
    for (let again = true; again && n < most;) {
      const before = n; again = false
      for (const p of all) {
        const want = Math.round(p.w * round)
        while (p.done < want && n < most && !limit(p.k)) { if (steep(p.k)) { again = true; break } h[p.k]! += sign; p.done++; n++ }
      }
      again &&= n > before
    }
    idle = n > was ? 0 : idle + 1
  }
  if (!n) return { area: a, n }
  const high = { ...a.high }
  for (const p of all) if (p.done) { if (h[p.k]) high[p.key] = h[p.k]! / CM; else delete high[p.key] }
  return { area: { ...a, high }, n }
}
/** He takes earth away in a circle. deep: metres in the middle. earth: how many loads came out. It gives back the same area when nothing can be taken. Pure. */
export function dig(a: AreaFile, x: number, z: number, r: number, deep: number): { area: AreaFile; earth: number } {
  const { area, n } = work(a, x, z, r, -1, Math.min(Math.round(deep * CM), TOP - LOW), Infinity)
  return { area, earth: n }
}
/** He puts earth there. used: how many of the loads went in, whole loads only. */
export function fill(a: AreaFile, x: number, z: number, r: number, loads: number): { area: AreaFile; used: number } {
  const { area, n } = work(a, x, z, r, 1, Infinity, Math.floor(loads))
  return { area, used: n }
}
export const COVERS = 0.25
/** How far from the middle n pieces reach. Areas.change needs it as r when he lays them. */
export const reachOf = (n: number): number => Math.sqrt((Math.max(0, n) * COVERS) / Math.PI) + 0.75 * STEP // the half of a square of points on top, so that all n find a point
/** He lays a kind on the ground. One piece covers COVERS = 0.25 square metres: one point. The nearest points come first. Where something lies already it stays, and the pieces that find no place are not used. */
export function lay(a: AreaFile, x: number, z: number, kind: string, n: number, ok: (x: number, z: number) => boolean = () => true, r = reachOf(Math.floor(n))): { area: AreaFile; used: number } { // ok: may something lie there? r: how far he looks for a place
  const most = Math.floor(n)
  if (!kind || !(most >= 1)) return { area: a, used: 0 }
  const free = circle(a, x, z, r).map(p => ({ key: `${p.cx},${p.cz}`, d: p.d, at: [(a.i * N + p.cx) * STEP, (a.j * N + p.cz) * STEP] as const })).filter(p => !Object.hasOwn(a.laid, p.key) && ok(...p.at)).sort((p, q) => p.d - q.d).slice(0, most)
  return free.length ? { area: { ...a, laid: { ...a.laid, ...Object.fromEntries(free.map(p => [p.key, kind])) } }, used: free.length } : { area: a, used: 0 }
}
/**
 * Moves earth inside a circle, from the points that are higher than they should be to those that are lower. No earth comes or goes: what is taken at one point lies at another one.
 * want: the change of the ground that a point should have, in metres. undefined: he leaves it as it is. land: the land of the seed. may: false where he cannot work, for the height that the ground would get there, in metres of the land.
 * most: loads. No step gets steeper than EASY on the way, so he can always walk out of what he dug, and a bank that was steeper before does not get worse.
 */
export const EASY = 0.36
export function even(a: AreaFile, x: number, z: number, r: number, want: (x: number, z: number) => number | undefined, most: number, land: (x: number, z: number) => number, may: (x: number, z: number, y: number, up: boolean) => boolean = () => true, steep = EASY): { area: AreaFile; moved: number; left: number } {
  const g = gridOf(a), all = new Map<number, { key: string; x: number; z: number; h: number; was: number; to: number | undefined; base: number }>(), id = (cx: number, cz: number) => (cz + 4096) * 8192 + cx + 4096, step = [1, -1, 8192, -8192], easy = steep * CM
  const add = (cx: number, cz: number, to: number | undefined) => { const k = id(cx, cz), px = (a.i * N + cx) * STEP, pz = (a.j * N + cz) * STEP, h = Math.round(point(g, cx, cz) * CM), o = all.get(k); if (o) o.to ??= to; else all.set(k, { key: `${cx},${cz}`, x: px, z: pz, h, was: h, to, base: land(px, pz) * CM }) }
  for (const p of circle(a, x, z, r)) { const w = want((a.i * N + p.cx) * STEP, (a.j * N + p.cz) * STEP); if (w === undefined) continue; add(p.cx, p.cz, Math.max(LOW, Math.min(TOP, Math.round(w * CM)))); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) add(p.cx + u, p.cz + v, undefined) }
  const points = [...all].filter(([, o]) => o.to !== undefined).map(([k, o]) => ({ k, o })), near = (k: number) => step.map(s => all.get(k + s)!)
  const can = (k: number, by: 1 | -1) => { const o = all.get(k)!, y = o.base + o.h; return may(o.x, o.z, (y + by) / CM, by > 0) && near(k).every(q => { const to = q.base + q.h, d = Math.abs(y + by - to); return Math.abs(o.h + by - q.h) <= STEEP && (d <= easy || d <= Math.abs(y - to)) }) }
  // The one that is furthest from where it should be comes first. One that cannot move waits until something beside it has moved.
  const best = (by: 1 | -1) => { let top = 0, it: number | undefined; for (const { k, o } of points) { const d = (o.to! - o.h) * by; if (d > top && can(k, by)) { top = d; it = k } } return it }
  let moved = 0
  while (moved < Math.floor(most)) { const from = best(-1); if (from === undefined) break; all.get(from)!.h--; const to = best(1); if (to === undefined) { all.get(from)!.h++; break } all.get(to)!.h++; moved++ }
  const over = (by: 1 | -1) => points.reduce((n, { o }) => n + Math.max(0, (o.to! - o.h) * by), 0), left = Math.min(over(1), over(-1))
  if (!moved) return { area: a, moved, left }
  const high = { ...a.high }
  for (const { o } of points) if (o.h !== o.was) { if (o.h) high[o.key] = o.h / CM; else delete high[o.key] }
  return { area: { ...a, high }, moved, left }
}
/** He takes up what lies in a circle, the nearest first. got: how many of each kind. */
export function lift(a: AreaFile, x: number, z: number, r: number, n = Infinity): { area: AreaFile; got: Record<string, number> } {
  const all = circle(a, x, z, r).map(p => ({ key: `${p.cx},${p.cz}`, d: p.d })).filter(p => Object.hasOwn(a.laid, p.key)).sort((p, q) => p.d - q.d).slice(0, Math.max(0, n)), got: Record<string, number> = {}
  if (!all.length) return { area: a, got }
  const laid = { ...a.laid }
  for (const { key } of all) { got[laid[key]!] = (got[laid[key]!] ?? 0) + 1; delete laid[key] }
  return { area: { ...a, laid }, got }
}
/** The points that are not the same in two states of an area get this day. */
export function dated(was: AreaFile, now: AreaFile, day: number): AreaFile {
  const keys = (['high', 'laid', 'hue'] as const).flatMap(l => (was[l] === now[l] ? [] : [...new Set([...Object.keys(was[l]), ...Object.keys(now[l])])].filter(k => was[l][k] !== now[l][k])))
  return keys.length ? { ...now, day: { ...now.day, ...Object.fromEntries(keys.map(k => [k, day])) } } : now
}
/** How much of the open earth is left where nobody worked or walked for so many days: 1 open, 0 all green again. */
export const BARE = 12, GREEN = 60
export const openStill = (days: number): number => Math.min(1, Math.max(0, (GREEN - days) / (GREEN - BARE)))
/** What a window gets of the ground round him. rise: how much higher the water stands behind a wall of earth now, in metres. up: the way against the stream. today: the day, for the grass that comes back. */
export type Pool = { id: string; x: number; z: number; up: readonly [number, number]; rise: number }
export type Grounds = { areas: Record<string, AreaFile>; pools: Pool[]; today: number }

/** A colour on the ground. A clear one leaves nothing to see, so it changes nothing. */
export function colour(a: AreaFile, x: number, z: number, r: number, hue: Hue): AreaFile {
  const keys = hue === 'clear' ? [] : circle(a, x, z, r).map(p => `${p.cx},${p.cz}`).filter(k => a.hue[k] !== hue)
  return keys.length ? { ...a, hue: { ...a.hue, ...Object.fromEntries(keys.map(k => [k, hue])) } } : a
}
/** Square metres that he changed. */
export const changed = (a: AreaFile): number => new Set([a.high, a.laid, a.hue].flatMap(r => Object.keys(r))).size * STEP * STEP
