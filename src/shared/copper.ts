/**
 * The laws at the end of the chain that begins with a broken rock: copper out of green stone, in the hottest closed fire that wood can make, and a small blade out of its beads.
 * They are data like those in canon.ts and speak only about properties. lawbook.ts takes them only with "stone", because without a hearth no fire gets so hot.
 */
import type { Law, Need } from './laws.ts'
import { HUES, type Hue } from './matter.ts'

const at = (hue: Hue): Need => ({ prop: 'hue', least: HUES.indexOf(hue), most: HUES.indexOf(hue) }), least = (prop: Need['prop'], n: number): Need => ({ prop, least: n }), none = (...all: Need['prop'][]): Need[] => all.map(prop => ({ prop, most: 0 }))
/** Green stone, whole or in pieces, and the heavy black grains that a common fire makes of it. The green one changes at a low heat, and the black one is heavier than all other black dust. */
const GREEN: Need[] = [at('green'), least('heavy', 0.7), { prop: 'fires', least: 2, most: 2 }, ...none('burns', 'sticky', 'food', 'pulls')]
const BLACK: Need[] = [at('black'), least('heavy', 0.7), least('grain', 0.2), least('dye', 0.3), ...none('burns', 'sticky', 'food', 'pulls', 'conducts', 'hard')]
const COAL: Need[] = [at('black'), least('burns', 0.7), least('dye', 0.4), { prop: 'heavy', most: 0.5 }, { prop: 'wet', most: 0.05 }, ...none('sticky', 'melts', 'food')]
const BEADS: Need[] = [at('red'), least('conducts', 0.8), least('heavy', 0.9), { prop: 'sharp', most: 0 }, { prop: 'hard', most: 0 }, ...none('food', 'pulls')]
const base = { v: 1, source: 'canon', on: true, at: 0, used: 0 } as const
/** kg of one bead, so that a whole patch of green stone gives just enough for one blade. */
const BEAD = 0.12
const melts = (name: string, needs: Need[], share: number): Law[] => (['burn', 'cook'] as const).map((act): Law => ({
  ...base, id: `c:${name} gives copper ${act}`, act, hours: 5, inputs: [{ as: 'ore', n: 2, needs }, { as: 'coal', n: 3, needs: COAL }], around: { heat: [5, 5], water: false },
  gives: [{ is: 'copper beads', n: 1, share, make: { shape: 'drop', hue: 'red', props: { kg: BEAD, heavy: 1, conducts: 1, shine: 0.8, rings: 0.4 } } }],
  sees: 'The flames get green at their edge. When all is cold, small red beads lie in the black dust. They shine where you rub them, and they are heavy.',
}))
export const COPPER_LAWS: readonly Law[] = [
  ...melts('green stone', GREEN, 0.21), ...melts('black dust of green stone', BLACK, 0.28),
  ...(['hit', 'press'] as const).map((act): Law => ({
    ...base, id: `c:beads get flat ${act}`, act, hours: 3, inputs: [{ as: 'it', n: 4, needs: BEADS }, { as: 'hammer', n: 1, stays: true, needs: [least('hard', 0.8), least('heavy', 0.4)] }], around: { water: false },
    gives: [{ is: 'copper blade', n: 1, share: 0.95, make: { shape: 'plate', hue: 'red', props: { kg: 0.4, sharp: 0.9, hard: 0.6, heavy: 0.9, conducts: 1, shine: 0.8, springy: 0.3, rings: 0.6, tool: 1 } } }],
    sees: 'The beads do not break. They get flat and go into each other, blow after blow. At the end one side is thin, and it cuts your fur when you draw it over your arm.',
  })),
]
