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
/** beds: only those that are done. wild: those within sight of him, a few. gates: the ids of the pieces of fence in `state.built` that he uses as a gate, open or closed. A piece becomes one when he opens it for the first time. Not there when he has none. */
export type FarmShown = { beds: BedShown[]; wild: WildShown[]; gates?: string[] }

// ---- the rules of growing. Pure: the server and the tests use them

/** His days from the seed to the ripe plant in good weather, on good earth without weeds. */
export const DAYS: Record<Grown, number> = { beans: 8, carrots: 9, onions: 10, potatoes: 10, cabbage: 11, grain: 11, tomatoes: 10, pumpkins: 11, flowers: 5 }
/** Where each stage begins, 0 to 1 of all of its growing. */
const BEGINS = [0, 0.1, 0.28, 0.6, 1] as const
export const stageOf = (grown: number): Stage => (grown >= 1 ? 4 : grown >= BEGINS[3] ? 3 : grown >= BEGINS[2] ? 2 : grown >= BEGINS[1] ? 1 : 0)
export const partOf = (grown: number): number => { const s = stageOf(grown); return s === 4 ? 1 : (grown - BEGINS[s]) / (BEGINS[s + 1]! - BEGINS[s]!) }
/** What the place gives a plant now. wet: of the row. weeds, tired: of its bed. kin: how good its seeds are, 0 to 1. */
export type Around = { air: number; light: boolean; wet: number; weeds: number; tired: number; kin: number }
/** How fast it grows, 1 is good weather. In the cold and in dry earth it waits, and it does not die. */
export function speed(o: Around): number {
  const warm = Math.min(1.25, Math.max(0, (o.air - 3) / 9)), water = o.wet > 0 ? 1 : 0.1
  return warm * water * (o.light ? 1.25 : 0.65) * (1 - 0.4 * o.weeds) * (1 - 0.35 * o.tired) * (1 + 0.12 * o.kin)
}
/** Pieces of one row at the best, for paws that know the work. */
export const YIELDS: Record<FieldCrop, number> = { carrots: 7, cabbage: 3.6, onions: 9, potatoes: 8, beans: 7, grain: 8 }
/** size: the skill of his paws when he sowed. eaten, thirst: what it lost. */
export const yieldOf = (crop: FieldCrop, o: { size: number; eaten: number; thirst: number; tired: number; kin: number }): number =>
  Math.max(1, Math.round(YIELDS[crop] * (0.75 + 0.25 * o.size) * (1 - o.eaten) * (1 - 0.4 * o.thirst) * (1 - 0.35 * o.tired) * (1 + 0.25 * o.kin)))
/** What the earth has less of after a harvest. The same plant at the same place takes more, and beans give something back. */
export const tires = (tired: number, crop: Grown, last: string): number => Math.min(1, Math.max(0, tired + (crop === 'beans' ? -0.3 : crop === last ? 0.4 : 0.15)))
