/**
 * The trees that he cut down or began to cut. The land itself never changes: this is a short list beside it, one small record for each tree, in the state as "woods".
 * land.ts asks here what stands at the place of a tree now, so that the way, the sight, the shade and the swing all see the same. A stump is left, a young tree grows there slowly, and at the end the tree is whole and its record goes.
 */
import type { Tree } from './terrain.ts'

/** x, z: the tree. cut: how far through he is, 0 to 1. at: when he last cut at it, or when the young tree last grew. way: the side to which it falls. side: the side where he cut. down: when it fell. up: how far the young tree is, from 0 to GROWN. */
export type Felled = { x: number; z: number; cut: number; at: number; way: number; side?: number; down?: number; up?: number }
/** The young tree has so many steps, and each one takes so many of his days without frost. */
export const GROWN = 12, STEP_DAYS = 6
/** From this step on it is a tree for his eyes, for his way and for the shade. Before that it is thin green stuff beside the stump. */
const TREE = 6
/** How much of a stump is left in the way of his feet, of the trunk that stood there. */
const STUMP = 0.7

/** How large the young tree is, of the whole one. */
export const share = (f: Felled): number => { const k = (f.up ?? 0) / GROWN; return f.up ? 0.07 + 0.93 * k ** 1.5 : 0 }
export const isDown = (f: Felled): boolean => f.down !== undefined
/** What stands there now: the tree as it was, a smaller one, or nothing. */
export const standsNow = (t: Tree, f: Felled | undefined): Tree | undefined => (!f || !isDown(f) ? t : (f.up ?? 0) < TREE ? undefined : { ...t, size: t.size * share(f), trunk: t.trunk * Math.max(STUMP, share(f)) })
/** The circle where nobody can walk. */
export const solidOf = (t: Tree, f: Felled | undefined): number => t.trunk * (!f || !isDown(f) ? 1 : Math.max(STUMP, share(f)))

/** The trees that lie or grow again, for a quick look by their place. */
export class Woods {
  readonly list: readonly Felled[]
  #by = new Map<number, Felled[]>()
  constructor(list: readonly Felled[]) { this.list = list.filter(isDown); for (const f of this.list) this.#by.set(f.x, [...(this.#by.get(f.x) ?? []), f]) }
  at(t: { x: number; z: number }): Felled | undefined { return this.#by.get(t.x)?.find(f => f.z === t.z) }
  /** Where these two are not the same. */
  other(than: Woods): { x: number; z: number }[] { const say = (f?: Felled) => (f ? `${f.up ?? 0}` : ''); return [...this.list, ...than.list].filter(f => say(this.at(f)) !== say(than.at(f))) }
}
/** Its size is its height in metres: the needle trees, and those that came later. */
const plain = (t: Pick<Tree, 'model'>) => t.model === 'pine' || t.model === 'birch' || t.model === 'rowan' || t.model === 'dead'
/** How tall a tree of this kind and size is, in metres. */
export const tall = (t: Pick<Tree, 'model' | 'size'>): number => (plain(t) ? t.size : t.model === 'far' ? 23 * t.size : t.model === 'great' ? 5.2 * t.size : 5.2 * t.size)

/** A young tree of grove.ts: a thin trunk, and not high. Each trunk of the first land is thicker, also when it grows again. */
export const isYoung = (t: Pick<Tree, 'model' | 'size' | 'trunk'>): boolean => t.trunk < 0.25 && t.model !== 'dead' && t.size < 4
const THICK = 0.75 // of size: the high trees that are larger than this are too thick for a stone axe
export const tooBig = (t: Pick<Tree, 'model' | 'size'>): boolean => t.model === 'great' || (t.model === 'far' && t.size > THICK)
/** Hours of work with a good axe, for one who never did it. */
export const hoursOf = (t: Pick<Tree, 'model' | 'size'>): number => (t.model === 'olive' ? 2 + 1.6 * t.size : t.model === 'far' ? 2 + 5 * t.size : (t.model === 'pine' ? 1.2 : 0.3) + 0.32 * t.size)

/** How far its branches reach to each side at this height, in metres. When it lies, this is what it covers. */
export function broad(t: Pick<Tree, 'model' | 'size' | 'trunk'>, high: number): number {
  const k = high / tall(t)
  if (t.model === 'pine') return k < 0.18 ? 0.3 : 0.3 + 0.29 * t.size * Math.max(0, 1 - k) ** 0.8
  if (t.model === 'dead') return 0.8
  if (plain(t)) return k < 0.15 ? 0.3 : 0.24 * t.size
  return k < 0.1 ? t.trunk : (t.model === 'far' ? 11.5 : 2.6) * t.size
}

/** How it falls: seconds until it lies, and how long the whole tree lies there before only the wood in a heap is left of it. */
export const FALLS = 3.2, LIES = 45
/** How far it leans at a moment, 0 to 1. First it goes slowly, then fast, and at the end it jumps a little. */
export function fallen(f: Felled, now: number): number {
  const t = (now - (f.down ?? Infinity)) / 1000
  if (!(t > 0)) return 0
  if (t < FALLS) return (t / FALLS) ** 2.6
  return 1 - 0.03 * Math.abs(Math.sin((t - FALLS) * 5)) * Math.exp(-(t - FALLS) * 2.4)
}
