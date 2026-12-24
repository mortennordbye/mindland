/**
 * What stands out in the land, so that he can see it from far away, remember it and give it a name: a lake, a ford, a cave, a great tree.
 * They come from the land itself, piece by piece. The same piece always has the same ones, with the same ids.
 */
import { asMade, blockedByLand as blocked, caveToWorld, cellPt, ground, keeper, land, nearestFree, reachedFrom, STAGE, waterNear, WADE, WATER, type Grid, type Place, type Pt, type Work } from './land.ts'
import { LOOKS as OLD, oldIn, storiesAhead, type OldName } from './stories.ts'
import { PIECE, terrain, type Piece, type Terrain } from './terrain.ts'

export const LANDMARKS = ['lake', 'pool', 'river', 'ford', 'cave', 'great tree', 'tall rocks', 'thick pines', 'berry bushes', 'clay bank', 'long grass', 'stream'] as const // a stream is no landmark of the land: he knows it from where he drank
/** Also the places with a story. */
export type LandmarkName = (typeof LANDMARKS)[number] | OldName
export type Landmark = Required<Omit<Place, 'surface' | 'name'>> & { name: LandmarkName }
/** high and far: how tall it is, and from how far he can see it on a clear day. */
const LOOKS: Record<LandmarkName, [high: number, far: number]> = {
  lake: [0.1, 34], pool: [0.1, 24], river: [0.1, 20], ford: [0.2, 16], cave: [1.6, 28], 'great tree': [8, 45], 'tall rocks': [3, 32], 'thick pines': [8, 36], 'berry bushes': [1.3, 30], 'clay bank': [0.6, 24], 'long grass': [1, 28], stream: [0.1, 20], ...OLD,
}
/** Where there is water to drink. A ford is a part of a river, and there is water too, but it is not where he goes to drink. */
export const WET: ReadonlySet<string> = new Set<LandmarkName>(['lake', 'pool', 'river', 'stream'])
/** He can see a landmark from no further away than this. */
export const FURTHEST = Math.max(...Object.values(LOOKS).map(l => l[1]))

/** The nearest spot where he can stand. water: with water within his reach. */
function standBy([x, z]: Pt, most: number, water = false): Pt | null {
  for (let r = 0; r <= most; r += 0.5) for (let i = 0, n = Math.max(1, Math.ceil(r * 5)); i < n; i++) {
    const a = (i / n) * 6.283, p: Pt = [x + Math.cos(a) * r, z + Math.sin(a) * r]
    if (!blocked(...p) && ground(...p) > (water ? -0.3 : -0.1) && !blocked(p[0] + 0.3, p[1]) && !blocked(p[0] - 0.3, p[1]) && !blocked(p[0], p[1] + 0.3) && !blocked(p[0], p[1] - 0.3) && (!water || waterNear(...p, 1))) return p
  }
  return null
}

function find(p: Piece): Landmark[] {
  const out: Landmark[] = [], x0 = p.i * PIECE, z0 = p.j * PIECE
  const add = (name: LandmarkName, at: Pt, stand: Pt | null) => { if (stand) out.push({ id: `${p.i},${p.j}:${name}`, name, at, stand, high: LOOKS[name][0], far: LOOKS[name][1] }) }
  const middle = (of: Pt[]): Pt => { const m = [of.reduce((s, a) => s + a[0], 0) / of.length, of.reduce((s, a) => s + a[1], 0) / of.length]; return of.reduce((a, b) => (Math.hypot(b[0] - m[0]!, b[1] - m[1]!) < Math.hypot(a[0] - m[0]!, a[1] - m[1]!) ? b : a)) }
  // The widest water in the piece. A river is never so wide as a pool.
  const R = 24, deep = new Uint8Array(R * R), wide = new Uint8Array(R * R), spot = (c: number): Pt => [x0 + (c % R) * 2 + 1, z0 + Math.floor(c / R) * 2 + 1]
  let best = -1
  for (let c = 0; c < R * R; c++) deep[c] = ground(...spot(c)) < WATER ? 1 : 0
  for (let c = 0; c < R * R; c++) if (deep[c]) {
    const [x, z] = spot(c)
    let r = 1
    while (r < 9 && [0, 1, 2, 3, 4, 5, 6, 7].every(i => { const a = i * 0.7854; return ground(x + Math.cos(a) * (r + 1), z + Math.sin(a) * (r + 1)) < WATER })) r++
    wide[c] = r
    if (best < 0 || r > wide[best]!) best = c
  }
  if (best >= 0) add(wide[best]! >= 7 ? 'lake' : wide[best]! >= 3 ? 'pool' : 'river', spot(best), standBy(spot(best), 20, true))
  // A ford: shallow water all the way from one bank to the other, and deep water up or down the river.
  ford: for (let z = z0 + 1; z < z0 + PIECE; z++) for (let x = x0 + 1; x < x0 + PIECE; x++) {
    const h = ground(x, z)
    if (h > WATER || h < WADE) continue
    for (const [a, b] of [[1, 0], [0, 1], [0.7, 0.7], [0.7, -0.7]] as const) {
      const over = (d: number) => ground(x + a * d, z + b * d) > 0 && ground(x - a * d, z - b * d) > 0, through = [-4, -3, -2, -1.5, -1, -0.5, 0.5, 1, 1.5, 2, 3, 4].every(d => ground(x + a * d, z + b * d) > WADE), along = [4, 6, 8, 10].some(d => ground(x - b * d, z + a * d) < WADE || ground(x + b * d, z - a * d) < WADE)
      if ([2.5, 4].some(over) && through && along && !blocked(x, z)) { add('ford', [x, z], standBy([x + a * 3, z + b * 3], 3)); break ford }
    }
  }
  const [c] = p.caves
  if (c) add('cave', caveToWorld(c, 0, 0.6), caveToWorld(c, 0, 0))
  const great = p.trees.filter(t => t.model === 'great').sort((a, b) => b.size - a.size)[0]
  if (great) add('great tree', [great.x, great.z], standBy([great.x, great.z], great.trunk + 3))
  const rock = p.rocks.reduce((a, b) => (b.size > a.size ? b : a), { x: 0, z: 0, size: 0, r: 0 })
  if (rock.size > 3.9) add('tall rocks', [rock.x, rock.z], standBy([rock.x, rock.z], rock.r + 3))
  const pines = p.trees.filter(t => t.model === 'pine').map((t): Pt => [t.x, t.z])
  if (pines.length >= 30) { const m = middle(pines); add('thick pines', m, standBy(m, 4)) }
  const of = (what: string, area?: string) => p.sources.filter(s => s.what === what && (!area || s.area === area)).map((s): Pt => [...s.at]), berries = of('berries'), clay = of('clay'), grass = of('grass', 'wild meadow')
  if (berries.length >= 4) { const m = middle(berries); add('berry bushes', m, standBy(m, 4)) }
  if (clay.length >= 2) { const m = middle(clay); add('clay bank', m, standBy(m, 4)) }
  if (grass.length >= 4) { const m = middle(grass); add('long grass', m, standBy(m, 4)) }
  for (const o of oldIn(p.i, p.j)) out.push({ id: o.id, name: o.name, at: o.at, stand: o.stand, high: OLD[o.name][0], far: OLD[o.name][1] })
  return out
}
const all = new WeakMap<Terrain, (i: number, j: number) => Landmark[]>()
export function landmarksOf(i: number, j: number): Landmark[] {
  const land = terrain()
  let of = all.get(land)
  if (!of) all.set(land, of = keeper(300, (i, j) => asMade(() => find(land.piece(i, j)))))
  return of(i, j)
}
/** Looks for the landmarks that he can come to see on the next part of a walk, piece by piece, before he needs them. */
export function* landmarksAhead([x, z]: Pt, r = STAGE + FURTHEST): Work {
  yield* storiesAhead(x, z, r + PIECE)
  for (let j = Math.floor((z - r) / PIECE); j <= Math.floor((z + r) / PIECE); j++) for (let i = Math.floor((x - r) / PIECE); i <= Math.floor((x + r) / PIECE); i++) { landmarksOf(i, j); yield }
}
/** All landmarks within r metres, the nearest one first. */
export function landmarksNear(x: number, z: number, r: number): Landmark[] {
  const out: [number, Landmark][] = []
  for (let j = Math.floor((z - r) / PIECE); j <= Math.floor((z + r) / PIECE); j++) for (let i = Math.floor((x - r) / PIECE); i <= Math.floor((x + r) / PIECE); i++) for (const l of landmarksOf(i, j)) { const d = Math.hypot(l.at[0] - x, l.at[1] - z); if (d <= r) out.push([d, l]) }
  return out.sort((a, b) => a[0] - b[0]).map(o => o[1])
}
/** A landmark by its id: the piece and what it is. */
export function landmark(id: string): Landmark | undefined { const [i, j] = id.split(':')[0]!.split(',').map(Number); return Number.isInteger(i) && Number.isInteger(j) ? landmarksOf(i!, j!).find(l => l.id === id) : undefined }
/** Where he stands at a landmark when he comes from there: a river has two banks, and only one of them may be on his side. */
export function standFrom(me: Pt, p: { at: Pt; stand: Pt }, wet: boolean, g: Grid = land()): Pt {
  if (Math.hypot(p.at[0] - me[0], p.at[1] - me[1]) > 90) return p.stand // he sees that when he is nearer
  const there = reachedFrom(me, g), can = (q: Pt) => { const c = nearestFree(...q, g, undefined, 2); return !!c && there(c) && !g.blocked(...cellPt(c)) }
  if (can(p.stand)) return p.stand
  for (let r = 0.5; r < 24; r += 0.5) for (let i = 0, n = Math.ceil(r * 5); i < n; i++) {
    const a = (i / n) * 6.283, q: Pt = [p.at[0] + Math.cos(a) * r, p.at[1] + Math.sin(a) * r]
    if (!g.blocked(...q) && (!wet || waterNear(...q, 1)) && can(q)) return q
  }
  return p.stand
}
