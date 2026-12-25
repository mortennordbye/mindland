/**
 * Places with a story, and small mysteries that belong together. The number of the land spreads them, square by square, so every window and the world have the same ones,
 * and there are always new ones further out. They came later than the land: nothing of the land moves for them, and each looks for a free spot.
 * Only + - * / and Math.sqrt here, as in terrain.ts, or two windows could have one place at two spots. What they look like, and what he reads there, is in olden.ts.
 */
import { firstSourcesNear as sourcesNear } from './nature.ts'
import { openedLand, PIECE, terrain, WADE, type Cave, type Terrain, type Tree } from './terrain.ts'
import { PRIZES, SIGNS, type Prize, type Sign } from './olden.ts'
import type { Pt } from './land.ts'

/** One square of the plan: 5 pieces wide. */
export const SQUARE = 5 * PIECE
/** high and far: how tall it is, and from how far he can see it on a clear day. */
export const LOOKS = {
  'old boat': [0.9, 34], 'standing stones': [2.4, 45], 'old stump': [0.9, 20], 'old fireplace': [0.4, 20], 'hollow tree': [5, 34], 'broken cart': [1.1, 30], 'old well': [0.9, 26],
  'painted rock': [1.9, 30], 'wooden chest': [0.6, 16], 'marked tree': [1.5, 9], 'marked stone': [0.5, 14], 'stone pile': [0.8, 22], 'low mound': [0.4, 12], 'small den': [0.6, 14], 'grass hollow': [0.3, 12],
} satisfies Record<string, [high: number, far: number]>
export type OldName = keyof typeof LOOKS
/** These stand alone, two in each square. Two squares side by side never have the same one first. */
export const ALONE = ['standing stones', 'old boat', 'hollow tree', 'old fireplace', 'broken cart', 'old well', 'old stump'] as const satisfies readonly OldName[]
export type Solid = { x: number; z: number; r: number }
/** out: the way that it looks. solids: where nobody can walk. n: a number of its own, 0 to 1. */
export type Old = { id: string; name: OldName; at: Pt; stand: Pt; out: Pt; solids: Solid[]; n: number; of: string }
/** A mystery. ids of its places: what tells, what is closed, and where the small things are hidden. trail: spots one after the other that lead to the last place. trees: the marked ones. */
export type Story = {
  kind: 'chest' | 'marks' | 'plate' | 'tracks' | 'feathers'; sign: Sign; prize: Prize
  end: string // the place where the prize is
  hides: string[] // the places where a key or a piece is hidden
  shows?: string // the place that a picture shows
  tells?: string // the place with the picture
  side: Side
  trail: Pt[]
}
export type Side = 'sunrise' | 'sunset' | 'midday' | 'night' // where the sun comes up, goes down, stands high, and never stands
export type Square = { key: string; all: Old[]; story?: Story }

const D = 0.7071067811865476, WAYS: Pt[] = [[1, 0], [D, D], [0, 1], [-D, D], [-1, 0], [-D, -D], [0, -1], [D, -D]]
/** The sun comes up at -x and goes down at +x, and at midday it stands at -z. */
const SIDES: Record<Side, Pt> = { sunrise: [-1, 0], sunset: [1, 0], midday: [0, -1], night: [0, 1] }
const far = (a: Readonly<Pt>, b: Readonly<Pt>) => Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]))
export function sideFrom(from: Pt, to: Pt): Side { const x = to[0] - from[0], z = to[1] - from[1]; return Math.abs(x) > Math.abs(z) ? (x < 0 ? 'sunrise' : 'sunset') : z < 0 ? 'midday' : 'night' }

/** What stands in the way, in the directions of the place: u to its right, v to its front, and how far. wide: all of it. stand: where he stands, before it. */
const SHAPE: Record<OldName, { solid: [u: number, v: number, r: number][]; wide: number; stand: number }> = {
  'old boat': { solid: [[-1.05, 0, 0.5], [-0.35, 0, 0.6], [0.35, 0, 0.6], [1.05, 0, 0.5]], wide: 2.2, stand: 1.25 },
  'standing stones': { solid: [[2.9, 0.95, 0.42], [2.9, -0.95, 0.42], [-2.9, 0.95, 0.42], [-2.9, -0.95, 0.42], [1.7, 2.45, 0.38], [-1.7, 2.45, 0.38], [1.7, -2.45, 0.38], [-1.7, -2.45, 0.38], [0, -3.1, 0.5]], wide: 4, stand: 0 },
  'old stump': { solid: [[0, 0, 0.55]], wide: 1.2, stand: 1.15 }, 'old fireplace': { solid: [[0, 0, 0.5], [1.35, 0.3, 0.32], [-1.3, -0.5, 0.32]], wide: 2, stand: 1.1 },
  'hollow tree': { solid: [[0, 0, 0.95]], wide: 1.8, stand: 1.55 }, 'broken cart': { solid: [[-0.65, 0, 0.6], [0.45, 0, 0.6]], wide: 2.1, stand: 1.25 }, 'old well': { solid: [[0, 0, 0.85]], wide: 1.6, stand: 1.4 },
  'painted rock': { solid: [[-0.85, -0.1, 0.5], [0, -0.1, 0.55], [0.85, -0.1, 0.5]], wide: 1.8, stand: 1.25 }, 'wooden chest': { solid: [[-0.2, 0, 0.35], [0.2, 0, 0.35]], wide: 1.1, stand: 0.95 }, 'marked tree': { solid: [], wide: 0, stand: 0 },
  'marked stone': { solid: [[0, 0, 0.5]], wide: 1.1, stand: 1.1 }, 'stone pile': { solid: [[0, 0, 0.6]], wide: 1.2, stand: 1.2 }, 'low mound': { solid: [], wide: 1.1, stand: 0.9 }, 'small den': { solid: [[0, -0.35, 0.65]], wide: 1.4, stand: 0.95 }, 'grass hollow': { solid: [], wide: 1, stand: 0.7 },
}
export const wideOf = (name: OldName) => SHAPE[name].wide
const START = 95 // metres round the spot where his life began: that land stays as it was

/** Flat, dry and free: no tree, rock, cave or thing to take is there, and nothing of his life. */
function free(t: Terrain, x: number, z: number, r: number, clear: readonly Solid[], slope = 0.2): boolean {
  const h = t.shape(x, z)
  if (h < 0.1) return false
  for (const [a, b] of WAYS) for (const q of [r, r + 1]) { const g = t.shape(x + a * q, z + b * q); if (g < 0.04 || Math.abs(g - h) > slope * q + 0.06) return false }
  const at: Pt = [x, z]
  if (far(at, openedLand().at) < START || clear.some(c => far(at, [c.x, c.z]) < c.r + r)) return false
  return !t.cavesNear(x, z, r + 7).length && !t.treesNear(x, z, r + 3).some(o => far(at, [o.x, o.z]) < o.trunk + r + 0.5) && !t.rocksNear(x, z, r + 5).some(o => far(at, [o.x, o.z]) < o.r + r + 0.4) && !sourcesNear(at, r + 0.6).length
}
/** Can he walk there more or less straight on? A ford is no wall. */
function dry(t: Terrain, a: Pt, b: Pt): boolean { const n = Math.ceil(far(a, b) / 2); for (let k = 1; k < n; k++) if (t.shape(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n) < WADE + 0.05) return false; return true }

/** The pieces of the land round a point, one in each step. */
export function* landRound(t: Terrain, p: Pt, r: number): Generator<void, void, void> { for (const [i, j] of t.unmade(...p, r)) { t.piece(i, j); yield } }
/** The plan of one square, in steps: a spot asks for some pieces of the land, and each takes a moment. */
function* plan(t: Terrain, a: number, b: number, clear: readonly Solid[]): Generator<void, Square, void> {
  const x0 = a * SQUARE - t.from[0], z0 = b * SQUARE - t.from[1], luck = (k: number) => t.chance(a, b, 7000 + k), round = (v: number) => Math.round(v * 100) / 100, mod = (v: number, n: number) => ((v % n) + n) % n
  const out: Square = { key: `${a},${b}`, all: [] }, shift = (k: number, n: number) => Math.floor(t.chance(0, 0, 7900 + k) * n), home = openedLand().at, first = home[0] >= x0 && home[0] < x0 + SQUARE && home[1] >= z0 && home[1] < z0 + SQUARE
  const make = (name: OldName, x: number, z: number, way: Pt, n: number): Old => {
    const s = SHAPE[name], to = (u: number, v: number): Pt => [round(x + u * way[1] + v * way[0]), round(z - u * way[0] + v * way[1])]
    return { id: `${Math.floor(x / PIECE)},${Math.floor(z / PIECE)}:${name}`, name, at: [x, z], stand: to(0, s.stand), out: way, solids: s.solid.map(([u, v, r]) => { const [p, q] = to(u, v); return { x: p, z: q, r } }), n, of: out.key }
  }
  const apart = (p: Pt, most: number) => out.all.every(o => far(o.at, p) > most)
  /** A free spot for it. near: between so many metres from there. */
  function* place(name: OldName, k: number, tries: number, ok: (p: Pt) => boolean = () => true, near?: { at: Pt; from: number; to: number; way?: Pt }): Generator<void, Old | undefined, void> {
    const r = SHAPE[name].wide, in_ = r + 5
    for (let i = 0; i < tries; i++) {
      const u = luck(k + 3 * i), v = luck(k + 3 * i + 1), q = luck(k + 3 * i + 2)
      let p: Pt = [x0 + in_ + u * (SQUARE - 2 * in_), z0 + in_ + v * (SQUARE - 2 * in_)]
      if (near) { const w = near.way ?? WAYS[Math.floor(u * 8)]!, d = near.from + v * (near.to - near.from), off = (q - 0.5) * 0.7 * d; p = [near.at[0] + w[0] * d - w[1] * off, near.at[1] + w[1] * d + w[0] * off] }
      p = [round(p[0]), round(p[1])]
      if (p[0] < x0 + in_ || p[1] < z0 + in_ || p[0] > x0 + SQUARE - in_ || p[1] > z0 + SQUARE - in_ || !apart(p, near ? 4.5 : 26)) continue
      if (name === 'marked stone') yield* landRound(t, p, 22) // ok() asks for the trees
      if (!ok(p) || t.shape(...p) < 0.1) continue
      let way = WAYS[Math.floor(q * 8)]!
      if (name === 'standing stones') way = [0, 1] // the low sun looks through its two gates
      if (name === 'old boat') { // near water, and its open side looks away from it
        const w = WAYS.find(w => [4, 6, 8, 10].some(d => t.shape(p[0] + w[0] * d, p[1] + w[1] * d) < -0.55))
        if (!w && i < tries - 12) continue
        if (w) way = [-w[0], -w[1]]
      }
      yield* landRound(t, p, r + 7)
      if (!free(t, ...p, r, clear)) { if (i % 3 === 2) yield; continue }
      yield
      const o = make(name, ...p, way, luck(k + 90))
      out.all.push(o)
      return o
    }
  }
  const drop = (from: number) => { out.all.length = from }
  /** Spots one after the other, away from a place. */
  const trail = (end: Pt, k: number, many: number): Pt[] => {
    for (let q = 0; q < 8; q++) {
      const list: Pt[] = [end], turn = luck(k + q) < 0.5 ? 1 : -1
      let w = Math.floor(luck(k + 10 + q) * 8)
      for (let i = 0; i < many; i++) {
        const last = list.at(-1)!, d = 9 + 3 * luck(k + 20 + 8 * q + i), next = [w, w + turn, w - turn].map(o => { const v = WAYS[mod(o, 8)]!; return [round(last[0] + v[0] * d), round(last[1] + v[1] * d)] as Pt }).find(p => (list.length < 2 || far(p, list.at(-2)!) > 12) && t.shape(...p) > 0.08 && dry(t, last, p) && far(p, home) > 40 && p[0] > x0 + 4 && p[1] > z0 + 4 && p[0] < x0 + SQUARE - 4 && p[1] < z0 + SQUARE - 4 && !t.cavesNear(...p, 7).length && !t.treesNear(...p, 4).some(o => far([o.x, o.z], p) < o.trunk + 0.9) && !t.rocksNear(...p, 6).some(o => far([o.x, o.z], p) < o.r + 0.9) && out.all.every(o => o.at === end || far(o.at, p) > SHAPE[o.name].wide + 1.5) && !clear.some(c => far([c.x, c.z], p) < c.r))
        if (!next) break
        if (luck(k + 60 + i) < 0.4) w += turn
        list.push(next)
      }
      if (list.length > many) return list.slice(1).reverse()
    }
    return []
  }

  // Two that stand alone. One that walks from square to square meets another kind each time.
  const n = a + 3 * b + shift(0, 7), kinds = [ALONE[mod(n, 7)]!, ALONE[mod(n + 2 + mod(b, 3), 7)]!] as const, toStart = (p: Pt) => !first || dry(t, home, p)
  const one = yield* place(kinds[0], 100, 60, toStart), two = yield* place(kinds[1], 400, 60, p => !one || dry(t, one.at, p))
  // And in most squares a mystery. Where one kind finds no room, the next one comes. The square where he lives begins with the chest.
  const KIND = ['chest', 'marks', 'tracks', 'plate', 'feathers'] as const, m = first ? 0 : mod(a + 2 * b + shift(1, 5), 5)
  if ((!first && luck(1) > 0.62) || !one) return out
  const base = { sign: SIGNS[mod(a + 2 * b + shift(2, SIGNS.length), SIGNS.length)]!, prize: PRIZES[mod(2 * a + 3 * b + shift(3, PRIZES.length), PRIZES.length)]!, trail: [] as Pt[] }, from = out.all.length
  for (const kind of [KIND[m]!, KIND[(m + 2) % 5]!, KIND[(m + 1) % 5]!]) {
    if (kind === 'chest') {
      const hide = one, rock = yield* place('painted rock', 700, 60, p => far(p, hide.at) < 130 && dry(t, hide.at, p)), chest = rock && (yield* place('wooden chest', 1000, 60, p => far(p, rock.at) < 130 && dry(t, rock.at, p)))
      if (chest) out.story = { ...base, kind, end: chest.id, hides: [hide.id], shows: hide.id, tells: rock!.id, side: sideFrom(rock!.at, hide.at) }
    } else if (kind === 'plate' && two) {
      const pile = yield* place('stone pile', 700, 50, p => dry(t, two.at, p))
      for (let k = 0; pile && k < 4 && !out.story; k++) {
        const side = (['sunrise', 'sunset', 'midday', 'night'] as const)[mod(Math.floor(luck(2) * 4) + k, 4)]!, mound = yield* place('low mound', 1000 + 60 * k, 10, p => dry(t, two.at, p), { at: two.at, from: 6, to: 12, way: SIDES[side] })
        if (mound) out.story = { ...base, kind, end: mound.id, hides: [one.id, two.id, pile.id], shows: two.id, side }
      }
    } else if (kind === 'marks') {
      for (let k = 0; k < 6 && !out.story; k++) {
        const end = yield* place('marked stone', 700 + 90 * k, 20, p => t.treesNear(...p, 22).length > 3)
        if (!end) continue
        const trees: Tree[] = []
        let last = end.at
        for (let i = 0; i < 3; i++) {
          const next = t.treesNear(...last, 23).filter(o => far([o.x, o.z], last) > 9 && o.trunk < 1 && far([o.x, o.z], end.at) > far(last, end.at) + 3 && dry(t, last, [o.x, o.z]) && far([o.x, o.z], home) > START && !clear.some(c => far([o.x, o.z], [c.x, c.z]) < c.r + o.trunk) && o.x > x0 + 4 && o.z > z0 + 4 && o.x < x0 + SQUARE - 4 && o.z < z0 + SQUARE - 4 && t.shape(o.x, o.z) > 0.1).sort((p, q) => far([p.x, p.z], last) - far([q.x, q.z], last))[0]
          if (!next) break
          trees.push(next); last = [next.x, next.z]
        }
        if (trees.length < 3) { drop(from); continue }
        const way = far(last, trees[1] ? [trees[1].x, trees[1].z] : end.at) || 1, w: Pt = [(trees[1]!.x - last[0]) / way, (trees[1]!.z - last[1]) / way], tree = make('marked tree', ...last, w, luck(3))
        tree.stand = [round(last[0] + w[0] * (trees[2]!.trunk + 0.7)), round(last[1] + w[1] * (trees[2]!.trunk + 0.7))]
        out.all.push(tree)
        out.story = { ...base, kind, end: end.id, hides: [], side: 'sunrise', trail: trees.map((o): Pt => [o.x, o.z]).reverse() }
      }
    } else if (kind === 'tracks' || kind === 'feathers') {
      for (let k = 0; k < 6 && !out.story; k++) {
        const end = yield* place(kind === 'tracks' ? 'small den' : 'grass hollow', 700 + 90 * k, 20), way = end && trail(end.at, 1300 + 100 * k, kind === 'tracks' ? 6 : 5)
        if (way?.length) out.story = { ...base, kind, end: end!.id, hides: [], side: 'sunrise', trail: way }; else drop(from)
      }
    }
    if (out.story) return out
    drop(from)
  }
  return out
}

type Plans = { done: Map<string, Square>; open: Map<string, Generator<void, Square, void>> }
const plans = new WeakMap<Terrain, Plans>()
const ofLand = (t: Terrain): Plans => { let p = plans.get(t); if (!p) plans.set(t, p = { done: new Map(), open: new Map() }); return p }
/** One step of a square. The square, when it is ready. */
function step(a: number, b: number): Square | undefined {
  const t = terrain(), p = ofLand(t), key = `${a},${b}`, had = p.done.get(key)
  if (had) return had
  let g = p.open.get(key)
  if (!g) p.open.set(key, g = plan(t, a, b, openedLand().clear ?? []))
  const r = g.next()
  if (!r.done) return
  p.open.delete(key); p.done.set(key, r.value)
  return r.value
}
export function squareAt(a: number, b: number): Square { for (;;) { const s = step(a, b); if (s) return s } }
function* around(x: number, z: number, r: number): Generator<[number, number], void, void> { const { from } = terrain(); for (let b = Math.floor((z - r + from[1]) / SQUARE); b <= Math.floor((z + r + from[1]) / SQUARE); b++) for (let a = Math.floor((x - r + from[0]) / SQUARE); a <= Math.floor((x + r + from[0]) / SQUARE); a++) yield [a, b] }
/** The squares within r metres. */
export const squaresNear = (x: number, z: number, r: number): Square[] => Array.from(around(x, z, r), s => squareAt(...s))
/** Makes them ready before anybody needs them, in small steps. */
export function* storiesAhead(x: number, z: number, r: number): Generator<void, void, void> { for (const s of around(x, z, r)) while (!step(...s)) yield }
/** The squares within r metres that are ready. A window gets them from its workers, together with the pieces of the land. */
export const squaresReady = (x: number, z: number, r: number): Square[] => { const { done } = ofLand(terrain()); return Array.from(around(x, z, r), s => done.get(`${s[0]},${s[1]}`)).filter(s => !!s) }
export function holdSquare(s: Square) { const { done, open } = ofLand(terrain()); if (!done.has(s.key)) { done.set(s.key, s); open.delete(s.key) } }
/** Places within r metres, the nearest one first. */
export const oldNear = (x: number, z: number, r: number): Old[] => squaresNear(x, z, r).flatMap(s => s.all.filter(o => far(o.at, [x, z]) <= r)).sort((a, b) => far(a.at, [x, z]) - far(b.at, [x, z]))
/** The places in one piece of the land. */
export const oldIn = (i: number, j: number): Old[] => squaresNear((i + 0.5) * PIECE, (j + 0.5) * PIECE, 0).flatMap(s => s.all.filter(o => Math.floor(o.at[0] / PIECE) === i && Math.floor(o.at[1] / PIECE) === j))
/** What nobody can walk through, in and beside one piece. */
export const solidsNear = (i: number, j: number): Solid[] => squaresNear((i + 0.5) * PIECE, (j + 0.5) * PIECE, PIECE / 2 + 4).flatMap(s => s.all.flatMap(o => o.solids)).filter(o => o.x > i * PIECE - 4 && o.z > j * PIECE - 4 && o.x < (i + 1) * PIECE + 4 && o.z < (j + 1) * PIECE + 4)
/** Has somebody drawn on the wall of this cave, long ago? Not in one that he knew before. */
export function drawnIn(c: Cave): number | undefined {
  const t = terrain(), n = t.chance(Math.round(c.x + t.from[0]), Math.round(c.z + t.from[1]), 7990)
  return n < 0.5 && far([c.x, c.z], openedLand().at) > 60 && !(openedLand().clear ?? []).some(o => far([c.x, c.z], [o.x, o.z]) < o.r + 3) ? n * 2 : undefined
}
/** A place by its id, and the mystery that it belongs to. */
export function oldOf(id: string): Old | undefined { const [i, j] = id.split(':')[0]!.split(',').map(Number); return oldIn(i!, j!).find(o => o.id === id) }
export const storyIn = (square: string): Story | undefined => { const [a, b] = square.split(',').map(Number); return squareAt(a!, b!).story }
