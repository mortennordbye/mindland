/**
 * What lies and grows in the land, and how much of it is there. Pure functions: every window and the world see the same.
 * Where it is comes from terrain.ts. What he takes comes back slowly, and only as much as the season gives.
 */
import { DAY } from './clock.ts'
import { bareFoot, waterNear, type Pt } from './land.ts'
import { openedLand, PIECE, terrain, WATER, type Source, type Terrain } from './terrain.ts'
import { yearDay, type Since } from './seasons.ts'
import { flintsOf, isFlint } from './flints.ts'

export const MATERIALS = ['stick', 'pole', 'log', 'leaves', 'fern', 'grass', 'reed', 'bark', 'vine', 'stone', 'flat stone', 'flint', 'clay', 'resin', 'fruit', 'berries', 'nuts', 'roots', 'mushrooms', 'herbs', 'seeds', 'fish'] as const
export type Material = (typeof MATERIALS)[number]
export type { Source }
/** What he took, only for the places that he touched: when, how much he left, and what it is. */
export type Taken = Record<string, { at: number; left: number; what?: Material }>

/** most: at one place in its best season. back: his days until an empty one is full again. far: from how many metres he can see it. */
type Kind = { most: number; back: number; far: number; many: string; season?: [day: number, share: number][] }
const ALWAYS: [number, number][] = [[0, 1]]
export const KINDS: Record<Material, Kind> = {
  stick: { most: 5, back: 8, far: 9, many: 'sticks' },
  pole: { most: 3, back: 20, far: 14, many: 'poles' },
  log: { most: 2, back: 30, far: 16, many: 'logs' },
  leaves: { most: 6, back: 4, far: 10, many: 'leaves', season: [[0, 0.7], [20, 0.5], [27, 1], [40, 0.7], [48, 0.7]] },
  fern: { most: 5, back: 5, far: 10, many: 'ferns', season: [[0, 0.6], [6, 1], [30, 1], [38, 0.4], [44, 0.4], [48, 0.6]] },
  grass: { most: 6, back: 4, far: 12, many: 'long grass', season: [[0, 0.5], [8, 1], [32, 1], [38, 0.4], [44, 0.35], [48, 0.5]] },
  reed: { most: 6, back: 7, far: 16, many: 'reeds' },
  bark: { most: 2, back: 14, far: 8, many: 'bark' },
  vine: { most: 3, back: 9, far: 8, many: 'vines' },
  stone: { most: 5, back: 40, far: 9, many: 'stones' },
  'flat stone': { most: 3, back: 40, far: 9, many: 'flat stones' },
  flint: { most: 2, back: 44, far: 9, many: 'dark smooth stones' },
  clay: { most: 6, back: 24, far: 14, many: 'clay' },
  resin: { most: 2, back: 12, far: 6, many: 'resin' },
  fruit: { most: 3, back: 4, far: 11, many: 'fruit', season: [[0, 0.7], [10, 0.5], [16, 1], [32, 1], [37, 0.3], [39, 0], [45, 0], [48, 0.7]] },
  berries: { most: 6, back: 5, far: 14, many: 'berries', season: [[11, 0], [15, 1], [23, 1], [28, 0]] },
  nuts: { most: 6, back: 8, far: 6, many: 'nuts', season: [[23, 0], [26, 1], [33, 1], [37, 0]] },
  roots: { most: 3, back: 9, far: 8, many: 'roots', season: [[0, 0.7], [10, 1], [34, 1], [38, 0], [45, 0], [48, 0.7]] },
  mushrooms: { most: 4, back: 4, far: 7, many: 'mushrooms', season: [[0, 0.3], [20, 0.5], [25, 1], [34, 1], [37, 0], [46, 0], [48, 0.3]] },
  herbs: { most: 4, back: 5, far: 8, many: 'herbs', season: [[0, 0.5], [6, 1], [30, 1], [36, 0], [46, 0], [48, 0.5]] },
  seeds: { most: 5, back: 6, far: 9, many: 'seeds', season: [[15, 0], [20, 1], [32, 1], [38, 0]] },
  fish: { most: 2, back: 2, far: 5, many: 'fish', season: [[0, 1], [36, 1], [38, 0.5], [45, 0.5], [48, 1]] },
}
export const FOODS: Material[] = ['fruit', 'berries', 'nuts', 'roots', 'mushrooms', 'herbs', 'seeds', 'fish']

/** How much of a kind the season gives, from 0 to 1. */
export function inSeason(what: Material, now: number, life: Since): number {
  const list = KINDS[what].season ?? ALWAYS, d = yearDay(now, life), i = list.findIndex(([day]) => day > d)
  if (i === 0) return list[0]![1]
  if (i < 0) return list.at(-1)![1]
  const [a, x] = list[i - 1]!, [b, y] = list[i]!
  return x + ((y - x) * (d - a)) / (b - a)
}

/** Has this kind not begun to grow in this year? Only for one that is there for a part of the year and is not there when the year begins. */
export function beforeSeason(what: Material, now: number, life: Since): boolean {
  const list = KINDS[what].season ?? ALWAYS
  return !list[0]![1] && yearDay(now, life) < list.find(([, share]) => share >= 1)![0]
}

// ---- how much is there

/** Sources by their id, so that a look at one does not make its piece again and again. */
const byId = new WeakMap<Terrain, Map<string, Source | undefined>>(), MOST_IDS = 6000
export function sourceOf(id: string): Source | undefined {
  const land = terrain()
  let all = byId.get(land)
  if (!all) byId.set(land, all = new Map())
  if (!all.has(id)) { if (all.size >= MOST_IDS) all.clear(); all.set(id, /^-?\d+,-?\d+:\d+$/.test(id) ? land.source(id) : /^-?\d+,-?\d+:r\d$/.test(id) ? rootsOf(land, ...(id.split(':')[0]!.split(',').map(Number) as [number, number])).find(s => s.id === id) : isFlint(id) ? flintsOf(land, ...(id.split(':')[0]!.split(',').map(Number) as [number, number])).find(s => s.id === id) : undefined) }
  return all.get(id)
}
/** What lies or grows round a point, full or empty. */
export function sourcesNear([x, z]: Pt, r: number): Source[] {
  const land = terrain(), out = firstSourcesNear([x, z], r)
  for (let j = Math.floor((z - r) / PIECE); j <= Math.floor((z + r) / PIECE); j++) for (let i = Math.floor((x - r) / PIECE); i <= Math.floor((x + r) / PIECE); i++) for (const s of flintsOf(land, i, j)) if (far(s.at, x, z) <= r) out.push(s)
  return out
}
/** The same without the dark stones at the water. What was chosen before they came asks here, so that it stays where it is: the places with a story, and the raw kinds. */
export function firstSourcesNear([x, z]: Pt, r: number): Source[] {
  const land = terrain(), out = land.sourcesNear(x, z, r)
  for (let j = Math.floor((z - r) / PIECE); j <= Math.floor((z + r) / PIECE); j++) for (let i = Math.floor((x - r) / PIECE); i <= Math.floor((x + r) / PIECE); i++) for (const s of rootsOf(land, i, j)) if (far(s.at, x, z) <= r) out.push(s)
  return out
}

// ---- more food than the first land had. It came later, so it has ids of its own and nothing of the first land moves: a life that is saved keeps all that it knows.

const far = (at: readonly [number, number], x: number, z: number) => Math.sqrt((at[0] - x) * (at[0] - x) + (at[1] - z) * (at[1] - z))
const more = new WeakMap<Terrain, Map<string, Source[]>>()
/** More roots, on open ground: up to four places in a piece, one in each quarter of it. */
function rootsOf(land: Terrain, i: number, j: number): Source[] {
  let all = more.get(land)
  if (!all) more.set(land, all = new Map())
  const key = `${i},${j}`, had = all.get(key)
  if (had) return had
  const out: Source[] = [], side = PIECE / 2, luck = (q: number, k: number) => land.chance(2 * i + (q % 2) + land.from[0] / side, 2 * j + (q >> 1) + land.from[1] / side, k)
  const free = (x: number, z: number) => {
    const h = land.ground(x, z)
    return h > 0.05 && land.kindAt(x, z) !== 'stone hill' && Math.max(Math.abs(land.ground(x + 0.5, z) - h), Math.abs(land.ground(x, z + 0.5) - h)) < 0.3
      && !land.treesNear(x, z, 4).some(t => far([t.x, t.z], x, z) < t.trunk + 0.4) && !land.rocksNear(x, z, 5).some(o => far([o.x, o.z], x, z) < o.r + 0.4) && !land.cavesNear(x, z, 5).length && !land.sourcesNear(x, z, 2.6).length
  }
  for (let q = 0; q < 4; q++) if (luck(q, 500) < 0.6) for (let k = 0; k < 6; k++) {
    const x = Math.round((i * PIECE + ((q % 2) + 0.04 + 0.92 * luck(q, 510 + k)) * side) * 100) / 100, z = Math.round((j * PIECE + ((q >> 1) + 0.04 + 0.92 * luck(q, 520 + k)) * side) * 100) / 100
    if (free(x, z)) { out.push({ id: `${key}:r${q}`, what: 'roots', at: [x, z], area: land.kindAt(x, z) }); break }
  }
  if (all.size >= 600) all.clear()
  all.set(key, out)
  return out
}

/** Grubs live in the wet ground at the water, in about half of the squares of 4 m, and under logs and old bark. Nobody sees them before he digs. In the frozen ground there are none.
 *  left: how many are at the best place here. wet: the ground is wet here. wood: old wood lies here. With or without grubs. */
export function grubsNear([x, z]: Pt, taken: Taken, now: number, life: Since): { id: string; at: Pt; left: number } | { wet: boolean; wood: boolean } {
  const land = terrain(), side = 4, n = PIECE / side, spots: { id: string; at: Pt; most: number }[] = [], some = (v: number) => 1 + Math.floor(v * 3), wet = land.ground(x, z) < 0.6 && !!waterNear(x, z, 2)
  const a = Math.floor(x / side), b = Math.floor(z / side), i = Math.floor(a / n), j = Math.floor(b / n), luck = (k: number) => land.chance(a + land.from[0] / side, b + land.from[1] / side, k)
  if (wet && luck(530) < 0.6) spots.push({ id: `${i},${j}:g${(b - j * n) * n + a - i * n}`, at: [x, z], most: some(luck(533)) })
  const wood = land.sourcesNear(x, z, 2).filter(s => s.what === 'log' || s.what === 'bark')
  for (const s of wood) { const luck = (k: number) => land.chance(Math.round(s.at[0] * 100) + land.from[0] * 100, Math.round(s.at[1] * 100) + land.from[1] * 100, k); if (luck(534) < 0.7) spots.push({ id: s.id.replace(':', ':w'), at: s.at, most: some(luck(535)) }) }
  const warm = inSeason('roots', now, life) > 0
  const all = spots.map(({ most, ...o }) => { const t = taken[o.id]; return { ...o, left: warm ? Math.floor(Math.min(most, t ? t.left + (most * Math.max(0, now - t.at)) / DAY : most) + 1e-6) : 0 } }).sort((a, b) => Number(b.left > 0) - Number(a.left > 0) || far(a.at, x, z) - far(b.at, x, z))
  return all[0] ?? { wet, wood: wood.length > 0 }
}
/** Some things are rare, and there is more of them in one place far from where his life began. */
const RARE = new Set<Material>(['flint', 'nuts', 'clay', 'resin'])
const mostOf = (s: Source) => {
  const k = KINDS[s.what].most
  if (!RARE.has(s.what)) return k
  const [x, z] = openedLand().at, a = s.at[0] - x, b = s.at[1] - z
  return k * (1 + Math.min(1.5, Math.max(0, Math.sqrt(a * a + b * b) - 120) / 300))
}
/** It hangs on a tree, and with the tree it is gone. */
export const HANGS = new Set<Material>(['fruit', 'nuts', 'vine', 'resin'])
/** How much lies or grows at a place now, in whole pieces. 0 when it is empty or out of season. It grows back slowly. */
export const amountAt = (id: string | Source, taken: Taken, now: number, life: Since): number => Math.floor(grownAt(id, taken, now, life) + 1e-6)
/** The same with the piece that is still growing. */
function grownAt(id: string | Source, taken: Taken, now: number, life: Since): number {
  const s = typeof id === 'string' ? sourceOf(id) : id
  if (!s || (HANGS.has(s.what) && bareFoot(...s.at))) return 0
  const k = KINDS[s.what], most = mostOf(s), t = taken[s.id]
  return Math.min(most * inSeason(s.what, now, life), t ? t.left + (most * Math.max(0, now - t.at)) / (k.back * DAY) : most)
}
/** The last fruit that fell from the tree at each place: when and where. */
export const fell = (taken: Taken, now: number): { at: number; x: number; z: number }[] => Object.entries(taken).flatMap(([id, t]) => {
  if (t.what && t.what !== 'fruit') return []
  const s = sourceOf(id), each = (KINDS.fruit.back * DAY) / KINDS.fruit.most
  if (s?.what !== 'fruit' || bareFoot(...s.at)) return []
  const n = Math.min(KINDS.fruit.most, Math.floor(t.left + (now - t.at) / each))
  return n > t.left ? [{ at: t.at + (n - t.left) * each, x: s.at[0], z: s.at[1] }] : []
})
/** He takes up to so many pieces. What has begun to grow stays and goes on. Places that are full again are forgotten. */
export function take(id: string, many: number, taken: Taken, now: number, life: Since): { got: number; taken: Taken } {
  const s = sourceOf(id), there = amountAt(id, taken, now, life), got = Math.max(0, Math.min(there, Math.floor(many)))
  if (!got || !s) return { got: 0, taken }
  // After so many days even the richest place is full again.
  const full = ([, t]: [string, Taken[string]]) => now - t.at >= KINDS[t.what ?? 'stick'].back * DAY
  return { got, taken: { ...Object.fromEntries(Object.entries(taken).filter(e => !full(e))), [id]: { at: now, left: Math.max(0, grownAt(id, taken, now, life) - got), what: s.what } } }
}
const ONES: Partial<Record<Material, string>> = { fern: 'fern', reed: 'reed', vine: 'vine', roots: 'root', nuts: 'nut', mushrooms: 'mushroom' }
/** "3 sticks", "some clay". */
export const counted = (n: number, what: Material) => (['clay', 'resin', 'bark', 'flint', 'grass'].includes(what) ? `${n} ${n === 1 ? 'piece' : 'pieces'} of ${what}` : ['leaves', 'herbs', 'berries', 'seeds'].includes(what) ? `${n} ${n === 1 ? 'handful' : 'handfuls'} of ${what}` : n === 1 ? `1 ${ONES[what] ?? what}` : `${n} ${KINDS[what].many}`)
/** Which material a word means: "sticks", "stick", "wood". */
export function materialOf(word: string): Material | undefined {
  const w = word.trim().toLowerCase().replace(/^the /, '')
  return MATERIALS.find(m => m === w || KINDS[m].many === w || `${m}s` === w || ONES[m] === w || (m === 'berries' && w === 'berry') || (m === 'herbs' && w === 'herb') || (m === 'seeds' && w === 'seed'))
}
