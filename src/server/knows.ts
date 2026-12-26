import { grows } from '../shared/grow.ts'

/**
 * What a grown one knows of how things are made in this world, as anybody does who has lived outside. Facts, no advice, and no numbers.
 * Each sentence is true in the code: test/hands.test.ts does what it says. When a rule of src/shared/craft.ts or trying.ts changes, that test shows which sentence is not true any more.
 * It goes with every request, so it stays short.
 */
export const MAKING = [
  // edges and tools
  'A dark smooth stone, hit with another hard stone, can break to a sharp edge.',
  'Vines and rope bind well, and long grass, reeds and bark less firmly.',
  'A sharp stone bound to a short stick is an axe, and on a long pole it is a spear, good for fish.',
  'An edge takes branches and bark from a tree.',
  'A stick cut to a point opens the earth.',
  'Vines or reeds woven round and round become a basket that holds more than two paws.',
  'Reeds, vines or sticks woven to a cage in shallow water catch fish by themselves.',
  // against the cold
  'Bark, vine or long grass twist to thread, and thread weaves to cloth.',
  'Cloth, or woven grass or reeds, over a sleeper or a walker keeps him warmer while dry.',
  // a shelter
  'Sticks that lean need a long, strong pole or log at the top, or they slide apart.',
  'Loose leaves on them let the rain through, and thick reeds, long grass, ferns or bark keep most of it out.',
  // a house
  'A house stands on posts in dug holes, one at each corner.',
  'Beams bound across the posts carry the roof: sticks or poles, and bark, reeds, ferns or long grass over them.',
  'Walls and a door keep the wind out, and a floor the wet ground.',
  // fire and food
  'Fire begins with a spark from a dark smooth stone on another hard stone, or with wood rubbed on wood.',
  'It needs something dry and fine, then wood, and often many tries.',
  'In rain, or with damp things, it does not begin.',
  'A fire warms the one who is near it.',
  'Who walks and works stays warmer than who sits still.',
  'It makes roots and fish better food.',
  'Fruit, berries, mushrooms and fish dried in sun or smoke keep for long, and nuts always do.',
  'Food hung on a rack of sticks, or a line under a roof, dries by itself in sun and wind.',
]
export const KNOWS_MAKING = ` ${MAKING.join(' ')}`
/** With "sense" two of them say more, and they are not longer: what a fire does for him, and that raw fish is the risk. */
const MORE: [was: string, is: string][] = [
  ['A fire warms the one who is near it.', 'A fire warms, dries wet fur and gives light.'],
  ['It makes roots and fish better food.', 'Fire makes roots better, and raw fish safe.'],
]
/** What he knows now, out of a text that has KNOWS_MAKING in it. Without "sense" it is the same text. */
export const knowsNow = (text: string): string => (grows('sense') ? MORE.reduce((t, [was, is]) => t.replace(was, is), text) : text)
/** Only with "learns": tongueOf() in src/shared/learns.ts makes it true. */
export const KNOWS_TONGUE = ' A crumb on your tongue tells you if a thing is bitter or burns.'
