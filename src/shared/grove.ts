/**
 * The trees and bushes that came later than the land: birches, rowans, young trees, dead trees that still stand, and large bushes of hazel, wild rose and willow. Only with "birch".
 * They come from the same number as the land, with chances of their own, so no tree, source or landmark of the first land moves and each new plant has its own id. terrain.ts knows nothing of them.
 * Each one stands alone on free ground: all round it is a ring where he can walk, so none can close a way.
 * Where he has been he knows each tree. So there the new ones begin as small shoots and grow, day by day, and only where he has never been are they grown already. What he did and how far they are is one small record in the state as "grove".
 */
import { offIt, depositsIn } from './deposits.ts'
import { sourcesNear } from './nature.ts'
import type { Year } from './seasons.ts'
import { oldIn, wideOf } from './stories.ts'
import { outcropsIn } from './outcrops.ts'
import { PIECE, terrain, WATER, type Kind, type Terrain, type Tree } from './terrain.ts'

/** at: when they grew last. up: how many steps those near his home have grown. home: the squares of KNOWN metres that he knew before they came, two numbers for each. gone: the ones that are no more, by id. steps: when they came, and when each step was. */
export type Grove = { at: number; up: number; home: readonly number[]; gone: readonly string[]; steps?: readonly number[] }
/** The same at a moment of the past. undefined: they were not there yet. */
export function groveAt(g: Grove | undefined, now: number): Grove | undefined {
  if (!g?.steps?.length || now >= g.steps.at(-1)!) return g
  const up = g.steps.filter(t => t <= now).length - 1
  return up < 0 ? undefined : { ...g, up, at: g.steps[up]! }
}
export const BUSHES = ['hazel', 'rose', 'willow'] as const
/** r: the stems in the middle of it. He walks round them, and the twigs outside of them give way. size: how high it is, in metres. */
export type Bush = { id: string; kind: (typeof BUSHES)[number]; x: number; z: number; size: number; turn: number; r: number }
export type NewTree = Tree & { id: string }
export type Plants = { trees: readonly NewTree[]; bushes: readonly Bush[] }

/** So many steps until a tree and a bush are grown, and each one takes so many of his days without frost. */
export const TREE_STEPS = 12, BUSH_STEPS = 6, STEP_DAYS = 2
/** From this part of its size on it stands in his way, and is a tree or a bush for his eyes. Before that he walks over it. */
export const STANDS = 0.35
export const KNOWN = 24 // metres of a square that he knows or not
const grown = (up: number, steps: number, from: number) => { const k = Math.min(1, up / steps); return from + (1 - from) * k * Math.sqrt(k) }
/** How large they are near his home after so many steps, of the whole plant. */
export const treeShare = (up: number) => grown(up, TREE_STEPS, 0.07), bushShare = (up: number) => grown(up, BUSH_STEPS, 0.12)

/** The wild rose has its flowers in the early summer. */
export const roseOpen = (y: Pick<Year, 'warm' | 'fall'>) => y.warm > 3.2 && y.fall < 0.04

// ---- where they stand

const far = (ax: number, az: number, bx: number, bz: number) => Math.sqrt((ax - bx) * (ax - bx) + (az - bz) * (az - bz))
const D = 0.7071067811865476, ROUND = [[1, 0], [D, D], [0, 1], [-D, D], [-1, 0], [-D, -D], [0, -1], [D, -D]] as const
const LUCK = 8205400 // chances that nothing else in the land uses
const PASS = 1.25 // metres that stay free between two of them, and between one of them and all that stood there before
const SIDE = 1.7 // none stands so near to the side of its piece, so each piece can be made alone
/** Soft noise, 0 to 1: it makes the groups. */
function groups(t: Terrain, x: number, z: number, wide: number, k: number): number {
  const a = (x + t.from[0]) / wide, b = (z + t.from[1]) / wide, i = Math.floor(a), j = Math.floor(b), ease = (v: number) => v * v * (3 - 2 * v), u = ease(a - i), v = ease(b - j), c = (p: number, q: number) => t.chance(i + p, j + q, LUCK + k)
  return (c(0, 0) * (1 - u) + c(1, 0) * u) * (1 - v) + (c(0, 1) * (1 - u) + c(1, 1) * u) * v
}
/** wood, open: how much of each is there. edge: how near the border between the two is. damp: at the water. slope: metres up for each metre. */
type Spot = { w: Record<Kind, number>; open: number; edge: number; damp: boolean; slope: number }
/** cell: one place at the most in a square of so many metres. much: how likely it is there. group: how wide its groups are, and from which height of the noise on it grows. size: metres high. r: metres of the trunk or the stems that stop him. */
type Rule = { what: Tree['model'] | Bush['kind']; cell: number; much: (s: Spot) => number; group?: [wide: number, from: number]; size: [number, number]; r: (size: number) => number; steep: number; apart: number }
/** The number of a rule is in its chances and in the ids of its plants: a new one goes to the end, and none ever changes. */
const RULES: Rule[] = [
  { what: 'birch', cell: 6, much: ({ w, open, edge, damp }) => 0.22 * w['pine slope'] + 0.7 * edge + 0.34 * w['old forest'] + 0.07 * open + 0.16 * w['clay bank'] + 0.14 * w['stone hill'] + (damp ? 0.35 : 0), group: [22, 0.42], size: [6, 11], r: s => 0.12 + 0.018 * s, steep: 0.5, apart: 2.4 },
  { what: 'rowan', cell: 12, much: ({ w, open, edge, slope }) => 0.22 * w['pine slope'] + 0.5 * edge + 0.25 * w['old forest'] + 0.05 * open + (slope > 0.14 ? 0.35 : 0), size: [3.2, 5.6], r: () => 0.24, steep: 0.6, apart: 3 },
  { what: 'dead', cell: 24, much: ({ w }) => 0.5 * w['pine slope'] + 0.3 * w['old forest'], size: [4.5, 7], r: () => 0.24, steep: 0.4, apart: 2 },
  { what: 'birch', cell: 6, much: ({ w, open, edge }) => 0.3 * w['pine slope'] + 0.55 * edge + 0.5 * w['old forest'] + 0.08 * open + 0.2 * w['stone hill'], group: [13, 0.52], size: [1.7, 3.6], r: () => 0.14, steep: 0.6, apart: 1.2 },
  { what: 'pine', cell: 6, much: ({ w, edge }) => 0.6 * w['pine slope'] + 0.5 * edge + 0.14 * w['old forest'] + 0.35 * w['stone hill'], group: [14, 0.5], size: [1.4, 3.4], r: () => 0.16, steep: 0.6, apart: 1 },
  { what: 'hazel', cell: 4, much: ({ w, open, edge }) => 0.9 * edge + 0.75 * w['old forest'] + 0.3 * w['pine slope'] + 0.3 * w['stone hill'] + 0.7 * open + 0.3 * w['clay bank'], group: [15, 0.52], size: [1.6, 2.5], r: s => 0.3 * s, steep: 0.5, apart: 1 },
  { what: 'willow', cell: 4, much: ({ damp }) => (damp ? 0.9 : 0), group: [12, 0.4], size: [1.4, 2.3], r: s => 0.3 * s, steep: 0.6, apart: 1 },
  { what: 'rose', cell: 4, much: ({ w, open, edge }) => 0.75 * edge + 0.8 * open + 0.2 * w['old forest'] + 0.3 * w['clay bank'], group: [14, 0.52], size: [1.2, 1.8], r: s => 0.36 * s, steep: 0.5, apart: 1 },
]
const isBush = (what: Rule['what']): what is Bush['kind'] => (BUSHES as readonly string[]).includes(what)

const made = new WeakMap<Terrain, Map<string, Plants>>(), KEEP = 300
/** All of them in one piece of the land, grown. The same number always gives the same ones. */
export function plantsOf(i: number, j: number, t: Terrain = terrain()): Plants {
  let all = made.get(t)
  if (!all) made.set(t, all = new Map())
  const key = `${i},${j}`, had = all.get(key)
  if (had) return had
  if (all.size >= KEEP) all.clear()
  const out = grow(t, i, j)
  all.set(key, out)
  return out
}
function grow(t: Terrain, i: number, j: number): Plants {
  const x0 = i * PIECE, z0 = j * PIECE, mx = x0 + PIECE / 2, mz = z0 + PIECE / 2, R = PIECE * 0.71 + 3, trees: NewTree[] = [], bushes: Bush[] = [], mine: { x: number; z: number; r: number; apart: number }[] = []
  // What stands or lies there: he must reach each source and each place with a story, so a little more stays free round those.
  const solid = [...t.treesNear(mx, mz, R + 3).map(o => ({ x: o.x, z: o.z, r: o.trunk + PASS })), ...t.rocksNear(mx, mz, R + 4).map(o => ({ x: o.x, z: o.z, r: o.r + PASS })), ...outcropsIn(i, j).map(o => ({ x: o.x, z: o.z, r: o.r + PASS })),
    ...t.cavesNear(mx, mz, R + 7).map(c => ({ x: c.x + c.out[0] * 1.5, z: c.z + c.out[1] * 1.5, r: 6 })), ...sourcesNear([mx, mz], R + 2).map(o => ({ x: o.at[0], z: o.at[1], r: 0.95 }))]
  for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) for (const o of oldIn(i + p, j + q)) solid.push({ x: o.at[0], z: o.at[1], r: wideOf(o.name) + 2 }, { x: o.stand[0], z: o.stand[1], r: 2 })
  const raw = depositsIn(i, j)
  RULES.forEach((rule, n) => {
    const { cell, size: [low, high], group } = rule, many = PIECE / cell, a0 = Math.round((x0 + t.from[0]) / cell), b0 = Math.round((z0 + t.from[1]) / cell)
    for (let b = 0; b < many; b++) for (let a = 0; a < many; a++) {
      const luck = (k: number) => t.chance(a0 + a, b0 + b, LUCK + 20 * (n + 1) + k), x = Math.round((x0 + (a + 0.08 + 0.84 * luck(0)) * cell) * 100) / 100, z = Math.round((z0 + (b + 0.08 + 0.84 * luck(1)) * cell) * 100) / 100
      if (x < x0 + SIDE || z < z0 + SIDE || x > x0 + PIECE - SIDE || z > z0 + PIECE - SIDE) continue
      if (group && groups(t, x, z, group[0], n) < group[1]) continue
      const h = t.ground(x, z), damp = h < 0.6 && ROUND.some(([p, q]) => t.ground(x + 3 * p, z + 3 * q) < WATER)
      if (h < (rule.what === 'willow' ? -0.3 : 0.02)) continue
      const w = t.kinds(x, z), wood = (k: Record<Kind, number>) => k['old forest'] + k['pine slope'], open = w.garden + w['wild meadow'] + 0.5 * w['berry slope'], slope = Math.max(Math.abs(t.ground(x + 0.5, z) - t.ground(x - 0.5, z)), Math.abs(t.ground(x, z + 0.5) - t.ground(x, z - 0.5)))
      const edge = open > 0.4 && ROUND.some(([p, q], o) => o % 2 === 0 && wood(t.kinds(x + 6 * p, z + 6 * q)) > 0.5) ? 0.7 : 4 * w['pine slope'] * (1 - w['pine slope'])
      if (slope > rule.steep || luck(2) >= rule.much({ w, open, edge, damp, slope })) continue
      const size = Math.round((low + (high - low) * luck(3)) * 100) / 100, r = Math.round(rule.r(size) * 100) / 100
      if (solid.some(o => far(o.x, o.z, x, z) < o.r + r) || mine.some(o => far(o.x, o.z, x, z) < o.r + r + Math.max(PASS, Math.min(rule.apart, o.apart))) || raw.some(d => offIt(d, x, z) < r + 0.5)) continue
      // The ring all round it, where his feet go: dry enough, and not too steep.
      if (ROUND.some(([p, q]) => [0.35, 0.9].some(e => { const g = t.ground(x + p * (r + e), z + q * (r + e)); return g < WATER - 0.08 || Math.abs(g - h) > 0.75 * (r + e) }))) continue
      const id = `${i},${j}:g${n * 1000 + b * many + a}`, turn = Math.round(luck(4) * 628) / 100
      mine.push({ x, z, r, apart: rule.apart })
      if (isBush(rule.what)) bushes.push({ id, kind: rule.what, x, z, size, turn, r }); else trees.push({ id, model: rule.what, x, z, size, turn, trunk: r })
    }
  })
  return { trees, bushes }
}

// ---- how they are now

const NONE: Plants = { trees: [], bushes: [] }
let now: Grove | undefined, home = new Set<string>(), gone: ReadonlySet<string> = new Set(), of: Terrain | undefined
const kept = new Map<string, Plants>()
const square = (x: number, z: number) => `${Math.floor(x / KNOWN)},${Math.floor(z / KNOWN)}`
/** Did he know this place before they came? */
export const isHome = (x: number, z: number): boolean => home.has(square(x, z))
export const groveNow = (): Grove | undefined => now
/** From now on they are like this. undefined: none of them is there. land.ts calls it, see putGrove. */
export function setGrove(g?: Grove): void {
  now = g; kept.clear(); gone = new Set(g?.gone); home = new Set()
  if (g) for (let k = 0; k < g.home.length; k += 2) home.add(`${g.home[k]},${g.home[k + 1]}`)
}
/** Those of one piece as they are now: the small ones too, with the size that they have. */
export function growing(i: number, j: number): Plants {
  if (!now) return NONE
  const t = terrain()
  if (of !== t) { kept.clear(); of = t }
  const key = `${i},${j}`, had = kept.get(key)
  if (had) return had
  if (kept.size >= KEEP) kept.clear()
  const all = plantsOf(i, j, t), { up } = now, tree = treeShare(up), bush = bushShare(up)
  const out = { trees: all.trees.flatMap(o => gone.has(o.id) ? [] : tree < 1 && isHome(o.x, o.z) ? [{ ...o, size: o.size * tree, trunk: o.trunk * tree }] : [o]), bushes: all.bushes.flatMap(o => gone.has(o.id) ? [] : bush < 1 && isHome(o.x, o.z) ? [{ ...o, size: o.size * bush, r: o.r * bush }] : [o]) }
  kept.set(key, out)
  return out
}
/** Is it so large that it stands in his way? Near his home all trees are equally far, and all bushes. */
export const stands = (o: { x: number; z: number }, bush = false): boolean => !!now && (!isHome(o.x, o.z) || (bush ? bushShare(now.up) : treeShare(now.up)) >= STANDS)
function near<T extends { x: number; z: number }>(x: number, z: number, r: number, of: (p: Plants) => readonly T[]): T[] {
  const out: T[] = []
  if (now) for (let j = Math.floor((z - r) / PIECE); j <= Math.floor((z + r) / PIECE); j++) for (let i = Math.floor((x - r) / PIECE); i <= Math.floor((x + r) / PIECE); i++) for (const o of of(growing(i, j))) if (far(o.x, o.z, x, z) <= r) out.push(o)
  return out
}
/** Small and large ones round a point. */
export const newTreesNear = (x: number, z: number, r: number): NewTree[] => near(x, z, r, p => p.trees)
export const newBushesNear = (x: number, z: number, r: number): Bush[] => near(x, z, r, p => p.bushes)
/** The bushes that he cannot walk through. */
export const bushesNear = (x: number, z: number, r: number): Bush[] => newBushesNear(x, z, r).filter(o => stands(o, true))
/** What stops his feet in one piece. */
export const thickIn = (i: number, j: number): { trees: NewTree[]; bushes: Bush[] } => { const p = growing(i, j); return { trees: p.trees.filter(o => stands(o)), bushes: p.bushes.filter(o => stands(o, true)) } }
export const bushName = (k: Bush['kind']) => (k === 'rose' ? 'wild rose' : k)
/** One word for a tree. */
export const treeName = (t: Pick<Tree, 'model'>) => (t.model === 'pine' ? 'pine' : t.model === 'birch' ? 'birch' : t.model === 'rowan' ? 'rowan' : t.model === 'dead' ? 'dead tree' : 'tree')
