/**
 * What lies and grows in the land, and how much of it is there. Pure functions: every window and the world see the same.
 * Where it is comes from terrain.ts. What he takes comes back slowly, and only as much as the season gives.
 */
import { DAY } from './clock.ts'
import type { Pt } from './land.ts'
import { openedLand, terrain, type Source, type Terrain } from './terrain.ts'
import { yearDay, type Since } from './seasons.ts'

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
  flint: { most: 2, back: 44, far: 6, many: 'dark smooth stones' },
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

// ---- how much is there

/** Sources by their id, so that a look at one does not make its piece again and again. */
const byId = new WeakMap<Terrain, Map<string, Source | undefined>>(), MOST_IDS = 6000
export function sourceOf(id: string): Source | undefined {
  const land = terrain()
  let all = byId.get(land)
  if (!all) byId.set(land, all = new Map())
  if (!all.has(id)) { if (all.size >= MOST_IDS) all.clear(); all.set(id, /^-?\d+,-?\d+:\d+$/.test(id) ? land.source(id) : undefined) }
  return all.get(id)
}
/** What lies or grows round a point, full or empty. */
export const sourcesNear = ([x, z]: Pt, r: number): Source[] => terrain().sourcesNear(x, z, r)
/** Some things are rare, and there is more of them in one place far from where his life began. */
const RARE = new Set<Material>(['flint', 'nuts', 'clay', 'resin'])
const mostOf = (s: Source) => {
  const k = KINDS[s.what].most
  if (!RARE.has(s.what)) return k
  const [x, z] = openedLand().at, a = s.at[0] - x, b = s.at[1] - z
  return k * (1 + Math.min(1.5, Math.max(0, Math.sqrt(a * a + b * b) - 120) / 300))
}
/** How much lies or grows at a place now, in whole pieces. 0 when it is empty or out of season. It grows back slowly. */
export function amountAt(id: string | Source, taken: Taken, now: number, life: Since): number {
  const s = typeof id === 'string' ? sourceOf(id) : id
  if (!s) return 0
  const k = KINDS[s.what], most = mostOf(s), t = taken[s.id]
  return Math.floor(Math.min(most * inSeason(s.what, now, life), t ? t.left + (most * Math.max(0, now - t.at)) / (k.back * DAY) : most) + 1e-6)
}
/** The last fruit that fell from the tree at each place: when and where. */
export const fell = (taken: Taken, now: number): { at: number; x: number; z: number }[] => Object.entries(taken).flatMap(([id, t]) => {
  if (t.what && t.what !== 'fruit') return []
  const s = sourceOf(id), each = (KINDS.fruit.back * DAY) / KINDS.fruit.most
  if (s?.what !== 'fruit') return []
  const n = Math.min(KINDS.fruit.most, Math.floor(t.left + (now - t.at) / each))
  return n > t.left ? [{ at: t.at + (n - t.left) * each, x: s.at[0], z: s.at[1] }] : []
})
/** He takes up to so many pieces. Places that are full again are forgotten. */
export function take(id: string, many: number, taken: Taken, now: number, life: Since): { got: number; taken: Taken } {
  const s = sourceOf(id), there = amountAt(id, taken, now, life), got = Math.max(0, Math.min(there, Math.floor(many)))
  if (!got || !s) return { got: 0, taken }
  // After so many days even the richest place is full again.
  const full = ([, t]: [string, Taken[string]]) => now - t.at >= KINDS[t.what ?? 'stick'].back * DAY
  return { got, taken: { ...Object.fromEntries(Object.entries(taken).filter(e => !full(e))), [id]: { at: now, left: there - got, what: s.what } } }
}
const ONES: Partial<Record<Material, string>> = { fern: 'fern', reed: 'reed', vine: 'vine', roots: 'root', nuts: 'nut', mushrooms: 'mushroom' }
/** "3 sticks", "some clay". */
export const counted = (n: number, what: Material) => (['clay', 'resin', 'bark', 'flint', 'grass'].includes(what) ? `${n} ${n === 1 ? 'piece' : 'pieces'} of ${what}` : ['leaves', 'herbs', 'berries', 'seeds'].includes(what) ? `${n} ${n === 1 ? 'handful' : 'handfuls'} of ${what}` : n === 1 ? `1 ${ONES[what] ?? what}` : `${n} ${KINDS[what].many}`)
/** Which material a word means: "sticks", "stick", "wood". */
export function materialOf(word: string): Material | undefined {
  const w = word.trim().toLowerCase().replace(/^the /, '')
  return MATERIALS.find(m => m === w || KINDS[m].many === w || `${m}s` === w || ONES[m] === w || (m === 'berries' && w === 'berry') || (m === 'herbs' && w === 'herb') || (m === 'seeds' && w === 'seed'))
}
