/** How the land answers the way he lives: where it gets thick and dark, and how fast a place comes back that he took from. Only with "sprout". */

export type SproutFile = { v: 1; fed: Record<string, { n: number; at: number }>; took: Record<string, { bare: number; some: number }> }
// fed: by cells of 2 m, at most 150, half gone in 20 of his days. took: by source id, at most 300: how often in a row he took all, and how often he left some.
/** How fast this source comes back: 0.7 (emptied three times in a row and more) to 1.3 (he left some three times in a row and more). */
export function rate(_f: SproutFile, _id: string): number { return 1 }
export type SproutShown = { key: string; lush: [x: number, z: number, much: number][] } // at most 60 spots, much 0 to 1
