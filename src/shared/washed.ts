/**
 * Small pieces of chalk and ochre at the edge of a stream. The stream runs below a slope of that colour, the rain brings some of it down, and the water carries it on and makes it round.
 * So each piece has a slope that is really there, all lie downstream of it, and the further down, the fewer there are: who follows them up the stream comes to the slope.
 * They are the same raw kinds as in the slope. They came later than all else in the land, so they look for spots that are free, have ids of their own ("3,-2:w-1.0.4:d5"), and nothing moves for them.
 * The way of the water is read from the shape of the land alone, so a question about one place makes no land along the stream. Only + - * / and Math.sqrt here, as in terrain.ts.
 */
import { depositsNear, findAll, isWash, offIt, standBy, type Deposit, type RawName } from './deposits.ts'
import type { Pt } from './land.ts'
import { sourcesNear } from './nature.ts'
import { squaresNear, type Solid } from './stories.ts'
import { openedLand, PIECE, terrain, WADE, WATER, type Terrain } from './terrain.ts'

/** Metres from the middle of a slope to the stream below it, and how far down the stream the last pieces lie. */
export const BELOW = 25, CARRIED = 90
/** So much of the slope the land may rise again before the water. */
const RISES = 0.3
/** Metres between two looks along the water, and between two spots where some can lie. */
const STEP = 1.5, GAP = 5
/** Of the spots right below the slope so many have some. */
const SHARE = 0.85
const COLOURED: readonly RawName[] = ['chalk', 'red ochre', 'yellow ochre']
/** So far from the side of its piece of the land, so that it needs no other piece. */
const IN = 3.2, LONG = 0.9, WIDE = 0.5
const len = (a: number, b: number) => Math.sqrt(a * a + b * b), at2 = (v: number) => Math.round(v * 100) / 100

/** The middle of the stream that runs here, and where it goes. null: no water, or it stands. The same as across() in play.ts, but it makes no land. */
function runs(land: Terrain, x: number, z: number): { at: Pt; way: Pt } | null {
  let f = land.flow(x, z)
  if (!f || Math.abs(f.off) > 5) return null
  for (let i = 0; i < 3 && f; i++) { x -= f.way[1] * f.off; z += f.way[0] * f.off; f = land.flow(x, z) }
  if (!f || land.shape(x, z) > WATER - 0.03) return null
  const { way } = f
  return [1, -1].every(s => land.shape(x + way[1] * 3.4 * s, z - way[0] * 3.4 * s) < WATER) ? null : { at: [x, z], way } // wet so far to both sides: a lake
}
/** Where what comes down from this slope gets into a stream: the nearest running water below it, with no hill between. */
export function below(d: Deposit, land: Terrain = terrain()): { at: Pt; way: Pt } | null {
  const top = land.shape(...d.at) + RISES, [a, b] = d.down
  for (let r = 1.5; r <= BELOW; r += 1.5) for (const k of [0, 0.35, -0.35, 0.8, -0.8, 1.7, -1.7]) {
    const l = len(1, k), u = (a - k * b) / l, v = (b + k * a) / l, w = runs(land, d.at[0] + r * u, d.at[1] + r * v), far = w ? len(w.at[0] - d.at[0], w.at[1] - d.at[1]) : 0
    if (!w || far > BELOW || (w.at[0] - d.at[0]) * a + (w.at[1] - d.at[1]) * b <= 0) continue
    let free = true
    for (let s = 1; s < far && free; s++) free = land.shape(d.at[0] + ((w.at[0] - d.at[0]) * s) / far, d.at[1] + ((w.at[1] - d.at[1]) * s) / far) < top
    if (free) return w
  }
  return null
}

/** One step further down, or up. null: it is no stream any more. */
function after(land: Terrain, { at: [x, z], way }: { at: Pt; way: Pt }, to: 1 | -1 = 1) {
  const next = runs(land, x + way[0] * STEP * to, z + way[1] * STEP * to), far = next ? len(next.at[0] - x, next.at[1] - z) : 0
  return far > 0.4 && far < 3 * STEP ? next : null
}

type Spot = { s: number; at: Pt; way: Pt; n: number; side: 1 | -1 }
type Store = { slopes: Map<string, Spot[]>; pieces: Map<string, Deposit[]> }
const stores = new WeakMap<Terrain, Store>()
const storeOf = (land: Terrain): Store => { let s = stores.get(land); if (!s) stores.set(land, s = { slopes: new Map(), pieces: new Map() }); return s }
const pieceOf = (id: string) => id.split(':')[0]!.split(',').map(Number) as [number, number]
/** The spots in the water where some of this slope stays: downstream of it, up to where the water stands. n: more than 0, up to 1, and less the further down. */
function spotsOf(d: Deposit): Spot[] {
  const land = terrain(), all = storeOf(land).slopes, had = all.get(d.id)
  if (had) return had
  const out: Spot[] = [], [i, j] = pieceOf(d.id), k = COLOURED.indexOf(d.what), luck = (m: number) => land.chance(i + land.from[0] / PIECE, j + land.from[1] / PIECE, 19000 + 400 * k + m)
  let p: ReturnType<typeof runs> = below(d, land), gone = 0
  for (let s = 0; p && (s + 1) * GAP <= CARRIED; s++) {
    const to = (s + 0.4 + 0.6 * luck(4 * s)) * GAP, less = 1 - to / CARRIED
    for (; p && gone < to; gone += STEP) p = after(land, p)
    if (p && luck(4 * s + 1) < SHARE * less * less) out.push({ s, ...p, n: less * (0.4 + 0.6 * luck(4 * s + 2)), side: luck(4 * s + 3) < 0.5 ? 1 : -1 })
  }
  if (all.size >= 600) all.clear()
  all.set(d.id, out)
  return out
}
/** The streams of a piece of the land, and from where their water comes: all that a slope can lie at. It makes no land. */
function upFrom(land: Terrain, x0: number, z0: number): Pt[] {
  const out: Pt[] = []
  for (let q = 0; q < 64; q++) {
    let p = runs(land, x0 + ((q % 8) + 0.5) * 6, z0 + (Math.floor(q / 8) + 0.5) * 6)
    for (let gone = 0; p && gone < CARRIED + PIECE && !out.some(o => len(o[0] - p!.at[0], o[1] - p!.at[1]) < STEP / 2); gone += STEP) { out.push(p.at); p = after(land, p, -1) }
  }
  return out
}
/** The edge of the water on one side of its middle: where the ground comes out of it. */
function edge(land: Terrain, o: Spot, side: number): Pt | null {
  for (let r = 0.3; r < 4; r += 0.1) { const x = o.at[0] + o.way[1] * r * side, z = o.at[1] - o.way[0] * r * side; if (land.shape(x, z) > WATER - 0.03) return [at2(x), at2(z)] }
  return null
}

/** All in one piece of the land. */
export function washesIn(i: number, j: number): Deposit[] {
  const land = terrain(), all = storeOf(land).pieces, key = `${i},${j}`, had = all.get(key)
  if (had) return had
  const out: Deposit[] = [], x0 = i * PIECE, z0 = j * PIECE, within = (v: number, from: number) => v > from + IN && v < from + PIECE - IN
  // To find a slope makes the land round it. So only those are asked that can lie at this water or further up, and none where no stream runs.
  const water = upFrom(land, x0, z0), gap = (v: number, i: number) => Math.max(0, i * PIECE - v, v - (i + 1) * PIECE), may = (i: number, j: number) => water.some(p => len(gap(p[0], i), gap(p[1], j)) < BELOW)
  if (water.length) for (const what of COLOURED) for (const d of findAll(what, [x0 + PIECE / 2, z0 + PIECE / 2], BELOW + CARRIED + PIECE * 0.71, may)) for (const o of spotsOf(d)) for (const side of [o.side, -o.side]) {
    const at = edge(land, o, side)
    if (!at || !within(at[0], x0) || !within(at[1], z0) || land.ground(...at) < WADE) continue
    const [x, z] = at, down: Pt = [-o.way[1] * side, o.way[0] * side], near = (q: Readonly<Pt>, r: number) => len(q[0] - x, q[1] - z) < r
    if (land.treesNear(x, z, 3).some(t => near([t.x, t.z], t.trunk + 0.4)) || land.rocksNear(x, z, 3).some(q => near([q.x, q.z], q.r + 0.4)) || land.cavesNear(x, z, 5).length || sourcesNear(at, 0.8).length || out.some(q => near(q.at, 2)) || depositsNear(at, 6, []).some(q => offIt(q, x, z) < 0.6)
      || squaresNear(x, z, 0).some(s => s.all.some(q => q.solids.some(c => near([c.x, c.z], c.r + 0.6))) || s.story?.trail.some(p => near(p, 0.8)))) continue
    const stand = standBy(land, at, [-down[0], -down[1]])
    if (!stand) continue
    const [a, b] = pieceOf(d.id)
    out.push({ id: `${key}:w${a - i}.${b - j}.${o.s}:${d.id.split(':')[1]}`, what, lie: 'wash', at, stand, way: o.way, down, long: LONG, wide: WIDE, area: land.kindAt(x, z), n: o.n })
    break
  }
  if (all.size >= 600) all.clear()
  all.set(key, out)
  return out
}
/** All within r metres. clear: where something of his life is already. */
export function washesNear([x, z]: Pt, r: number, clear: readonly Solid[] = openedLand().clear ?? []): Deposit[] {
  const out: Deposit[] = []
  for (let j = Math.floor((z - r) / PIECE); j <= Math.floor((z + r) / PIECE); j++) for (let i = Math.floor((x - r) / PIECE); i <= Math.floor((x + r) / PIECE); i++) for (const d of washesIn(i, j)) if (len(d.at[0] - x, d.at[1] - z) <= r && !clear.some(c => offIt(d, c.x, c.z) < c.r)) out.push(d)
  return out
}
export const washOf = (id: string): Deposit | undefined => (isWash(id) ? washesIn(...pieceOf(id)).find(d => d.id === id) : undefined)
