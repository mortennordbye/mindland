/**
 * The field of "farm": what the page gets of it (View.next.farm). The work of it is on the server: src/server/farm.ts.
 *
 * For the page:
 * - `next.farm` is not there when the switch is off. Then draw `state.rows` as always. Else draw each of `next.farm.beds` and nothing of `state.rows`.
 * - `bed` is the id of a "garden bed" in `state.built`. It has three rows, in the same order and at the same places as those of `state.rows`. A row that is null is bare earth.
 * - All values are in steps (of a tenth), so the object stays the same for a long time.
 */
/** The six that have a seed of their own. */
export const FIELD = ['carrots', 'cabbage', 'onions', 'potatoes', 'beans', 'grain'] as const
export type FieldCrop = (typeof FIELD)[number]
/** What can also stand there: from the mixed seeds that he finds in the land since his first day. */
export const MIXED = ['tomatoes', 'pumpkins', 'flowers'] as const
export type Grown = FieldCrop | (typeof MIXED)[number]
/** 0 a dark damp row with small holes. 1 two small leaves. 2 a young plant, and beans begin to climb. 3 full height, and beans flower. 4 ripe, and grain is gold with hanging ears. */
export const STAGES = 5
export type Stage = 0 | 1 | 2 | 3 | 4
/** One row of a bed. part: 0 to 1, how far it is in this stage, so that a plant gets larger between two stages. dry: the leaves hang, 0 to 1. eaten: how much of it something ate, 0 to 1. stem: ripe, and dry on its stem by now (grain and beans, pale). */
export type RowShown = { crop: Grown; stage: Stage; part: number; dry: number; eaten: number; stem?: true }
/** weeds: 0 to 1. dry: how pale and dry the earth is, 0 to 1. tired: how poor the earth is, 0 to 1. shut: a fence or a wall closes it all round. */
export type BedShown = { bed: string; rows: (RowShown | null)[]; dry: number; weeds: number; tired: number; shut?: true }
/** One of the six where it grows wild. much: 0 to 1, how much of it still stands. */
export type WildShown = { id: string; crop: FieldCrop; x: number; z: number; stage: Stage; much: number }
/** beds: only those that are done. wild: those within sight of him, a few. */
export type FarmShown = { beds: BedShown[]; wild: WildShown[] }
