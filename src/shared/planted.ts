/**
 * Trees that he plants: which seed gives which tree, how it grows over years of his, and where one can stand. Pure rules. What he planted is in src/server/planted.ts, and only with "plant".
 * A planted tree is a tree like any other for his way, his axe and the shade, from the day on which it is large enough: see putPlanted() in land.ts. Until then it is thin green stuff that he walks past.
 */
import type { Kind } from './matter.ts'
import { nameStuff } from './craft.ts'
import { broad, tall } from './felled.ts'
import type { Tree } from './terrain.ts'

type New = Omit<Kind, 'id' | 'at'>
const seed = (is: string, many: string, more: Partial<New> = {}): New => ({ is, one: is, many, kg: 0.02, hard: 0.4, shape: 'lump', hue: 'brown', depth: 0, of: [], ...more })
const shoot = (of: string): New => ({ is: `${of} shoot`, one: `${of} shoot`, many: `${of} shoots`, kg: 0.15, long: 0.3, leafy: 0.5, bend: 0.4, wet: 0.2, shape: 'rod', hue: 'green', depth: 0, of: [] })
/**
 * One kind of tree. Another one is one more line here, and where its seeds lie in UNDER.
 * seed: the thing that he plants. A fixed kind of stuff is a word, a new one is a kind. words: what he can say for the tree. sizes: as in terrain.ts, the smallest and the largest. days: warm days until it is grown. bears: what hangs on it then.
 */
export type Sort = { name: string; words: RegExp; seed: New | 'nuts'; seeds: string; shoot: New; model: Tree['model']; sizes: [number, number]; trunk: number; days: number; bears?: 'fruit' | 'nuts'; also?: string[] }
export const SORTS = {
  oak: { name: 'oak', words: /\b(oaks?|acorns?)\b/, seed: seed('acorn', 'acorns'), seeds: 'acorn', shoot: shoot('oak'), model: 'far', sizes: [0.5, 0.7], trunk: 0.75, days: 108, also: ['oak seed', 'oak seeds'] },
  pine: { name: 'pine', words: /\b(pines?|spruces?|cones?)\b/, seed: seed('pine seed', 'pine seeds', { kg: 0.01, flat: 0.5, shape: 'grain' }), seeds: 'pine seed', shoot: shoot('pine'), model: 'pine', sizes: [6.5, 10], trunk: 0.45, days: 96, also: ['cone seed', 'cone seeds', 'spruce seed', 'spruce seeds'] },
  apple: { name: 'apple tree', words: /\b(apples?|fruit)\b/, seed: seed('apple pip', 'apple pips', { kg: 0.01 }), seeds: 'apple pip', shoot: shoot('apple'), model: 'olive', sizes: [1.1, 1.5], trunk: 0.6, days: 76, bears: 'fruit', also: ['pip', 'pips', 'apple seed', 'apple seeds', 'fruit seed', 'fruit seeds', 'fruit pip', 'fruit pips'] },
  nut: { name: 'nut tree', words: /\b(nuts?|hazels?)\b/, seed: 'nuts', seeds: 'nut', shoot: shoot('nut'), model: 'far', sizes: [0.36, 0.46], trunk: 0.75, days: 84, bears: 'nuts' },
  // The seeds of these two lie only under trees that come with "birch".
  birch: { name: 'birch', words: /\bbirch(es)?\b/, seed: seed('birch seed', 'birch seeds', { kg: 0.01, flat: 0.5, shape: 'grain' }), seeds: 'birch seed', shoot: shoot('birch'), model: 'birch', sizes: [6.5, 9.5], trunk: 0.28, days: 72 },
  rowan: { name: 'rowan', words: /\browans?\b/, seed: seed('rowan seed', 'rowan seeds', { kg: 0.01, shape: 'grain' }), seeds: 'rowan seed', shoot: shoot('rowan'), model: 'rowan', sizes: [4.1, 5.4], trunk: 0.26, days: 64, also: ['rowan berry', 'rowan berries'] },
} as const satisfies Record<string, Sort>
export type SortName = keyof typeof SORTS
export const sortOf = (k: SortName): Sort => SORTS[k]
export const NAMES = Object.keys(SORTS) as SortName[]
/** Other words for a seed: see nameStuff(). */
export const nameSeed = (k: Kind, also: readonly string[] = []): void => nameStuff(k.id, k, [...also, ...(k.before ?? [])])

/** Where seeds lie on the ground: under a tree of this model and of at least this size, from and to a day of the year (over the new year too), and under how many of them. */
export const UNDER: Partial<Record<SortName, { model: Tree['model']; size: number; from: number; to: number; luck: number; lie: string; root: string; feel: [many: string, one: string] }>> = {
  oak: { model: 'far', size: 0.45, from: 25, to: 38, luck: 0.75, lie: 'Acorns lie between the leaves under the oak beside you.', root: 'One acorn on the ground is open, and a thin white root goes from it down into the earth.', feel: ['They are smooth and brown, and hard on the outside.', 'It is smooth and brown, and hard on the outside.'] },
  pine: { model: 'pine', size: 5, from: 44.5, to: 13, luck: 0.3, lie: 'Thin seeds with small wings lie on the needles under the tree beside you.', root: 'One of the winged seeds lies on bare earth, and a tiny green tree stands on it.', feel: ['They are thin and light, and each one has a small wing.', 'It is thin and light, and has a small wing.'] },
  birch: { model: 'birch', size: 4, from: 24, to: 38, luck: 0.7, lie: 'Tiny flat seeds lie on the ground under the birch beside you.', root: 'One of the flat seeds lies on wet earth, and a tiny green shoot comes out of it.', feel: ['They are flat and thin, and the air of your nose moves them.', 'It is flat and thin, and the air of your nose moves it.'] },
  rowan: { model: 'rowan', size: 3, from: 25, to: 40, luck: 0.8, lie: 'Red berries lie open under the rowan beside you, and small seeds are in them.', root: 'One of the red berries lies on wet earth, and a tiny green shoot comes out of it.', feel: ['They are small and pointed, and red bits of the berry are on them.', 'It is small and pointed, and red bits of the berry are on it.'] },
}

/** Warm days in the earth before it comes up, and until it is no shoot any more. */
export const UP = 4, SHOOT = 20, SMALL = 48
export type Stage = 'seed' | 'shoot' | 'small' | 'young' | 'grown'
/** up: how many warm days it has had. */
export const stageOf = (k: SortName, up: number): Stage => { const f = sortOf(k).days / 108; return up < UP ? 'seed' : up < SHOOT * f ? 'shoot' : up < SMALL * f ? 'small' : up < sortOf(k).days ? 'young' : 'grown' }
/** How large it is, of the grown tree. */
export const shareOf = (k: SortName, up: number): number => (up < UP ? 0 : 0.02 + 0.98 * Math.min(1, (up - UP) / (sortOf(k).days - UP)) ** 1.7)
/** From this share on it stands in his way. Before that he walks through it, and it closes nothing. */
export const STANDS = 0.2
/** The most warm days with which it is still thin green stuff. */
export const thinDays = (k: SortName): number => UP + (sortOf(k).days - UP) * ((STANDS - 0.021) / 0.98) ** (1 / 1.7)
/** The trunk that stands in his way, in metres. */
export const thickOf = (k: SortName, up: number): number => sortOf(k).trunk * Math.max(0.35, shareOf(k, up))
/** How high it is, in metres. */
export const highOf = (k: SortName, size: number, up: number): number => tall({ model: sortOf(k).model, size: size * shareOf(k, up) })
export type Planted = { id: string; kind: SortName; x: number; z: number; turn: number; size: number; up: number }
/** The tree as the land has it. undefined: it is too small to be one. */
export function treeOf(p: Planted): Tree | undefined {
  const k = shareOf(p.kind, p.up)
  return k < STANDS ? undefined : { model: sortOf(p.kind).model, x: p.x, z: p.z, size: p.size * k, turn: p.turn, trunk: thickOf(p.kind, p.up) }
}
/** The free ring round the trunk of the grown tree: so wide is his way past it on each side. */
export const RING = 1.35
/** How far its branches reach when it is grown. */
export const crownOf = (k: SortName, size: number): number => broad({ model: sortOf(k).model, size, trunk: sortOf(k).trunk }, 2)

/** What a window gets. at: metres high. fence: sticks stand round it. dry, eaten: how it looks. */
export type PlantShown = { id: string; kind: SortName; x: number; z: number; turn: number; size: number; up: number; fence?: true; dry?: true; eaten?: true; dead?: true; bears?: number }
export type PlantsShown = { key: string; all: PlantShown[] }

/** His words for one that is young. */
export const YOUNG = /\b(shoots?|saplings?|seedlings?|sprouts?|(young|small|little|baby|new) ((oak|pine|apple|nut|fruit|birch|rowan) )?trees?|(young|small|little) (oak|pine|apple|birch|rowan))\b/
