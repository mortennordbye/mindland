/**
 * Data only. The general laws of nature and the raw kinds that the land has. The workshop changes this file by pull request.
 * Rules, held by test/canon.test.ts: a law speaks about properties and never about a goal or one made thing, two laws never answer the same question in two ways,
 * nothing gets heavier, feeds more or burns longer, and all that can come of these laws is a list with an end.
 * Names stay few: a thing in pieces is "broken" or "ground" and nothing more, and what is mixed in is only called grit, powder or fibre when nature does not care which.
 * Water is not weighed. It comes from a stream and goes into the air, so a thing that takes it in or loses it can keep its weight here.
 * A law that is here closes the question for ever, because nobody is asked when the canon answers. So a law is only as wide as it is true: "nothing comes of it" for all that its
 * pattern can match, and never a poor answer where nature gives something better. What is not sure is left out, and the judge is asked.
 * hard is only there from 0.6: craft.ts takes each hard thing for a stone that hits.
 */
import type { Action } from './craft.ts'
import type { Law, Need, Output } from './laws.ts'
import { HUES, wordsOf, type Heat, type Hue, type Kind, type Prop } from './matter.ts'

type Raw = Omit<Kind, 'id' | 'at'>
/** is is what it truly is, for the judge. He gets only words from its properties. */
const raw = (is: string, k: Omit<Raw, 'one' | 'many' | 'is' | 'depth' | 'of'>): Raw => ({ ...k, ...wordsOf({ ...k }), is, depth: 0, of: [] })
/** Raw nature that the fixed table does not have. Where it lies in the land is not said here. */
export const CANON_KINDS: readonly Raw[] = [
  raw('sand', { kg: 0.5, shape: 'grain', hue: 'yellow', grain: 1, heavy: 0.5, holdsHeat: 0.5 }), // quartz: alone it melts in no fire of wood, and it is as hard as flint
  raw('gravel', { kg: 0.8, shape: 'grain', hue: 'grey', grain: 0.5, heavy: 0.7, brittle: 0.3, holdsHeat: 0.5 }),
  raw('salt', { kg: 0.1, shape: 'grain', hue: 'white', grain: 0.9, salt: 1, dissolves: 1, melts: 3, clear: 0.3 }), // 801 degrees
  raw('chalk', { kg: 0.4, shape: 'lump', hue: 'white', brittle: 0.7, dye: 0.4, bites: 0.1, fires: 3 }), // it bites a little: it takes the sourness out of things
  raw('red ochre', { kg: 0.25, shape: 'grain', hue: 'red', grain: 0.8, dye: 0.9, heavy: 0.5 }), // haematite and clay
  raw('yellow ochre', { kg: 0.3, shape: 'grain', hue: 'yellow', grain: 0.8, dye: 0.8, heavy: 0.4, fires: 2 }), // goethite and clay: at 300 degrees its water goes, and it is haematite
  raw('malachite', { kg: 0.5, shape: 'lump', hue: 'green', brittle: 0.6, dye: 0.5, heavy: 0.8, shine: 0.3, fires: 2 }),
  raw('magnetite', { kg: 2, shape: 'lump', hue: 'black', hard: 0.8, heavy: 1, brittle: 0.4, shine: 0.3 }),
  raw('shell', { kg: 0.05, shape: 'plate', hue: 'white', brittle: 0.7, shine: 0.4, bites: 0.1, fires: 3 }), // the same stuff as chalk
  raw('ash', { kg: 0.02, shape: 'grain', hue: 'grey', grain: 1, bites: 0.3, dissolves: 0.15, holdsHeat: 0.4 }),
  raw('bitumen', { kg: 0.2, shape: 'lump', hue: 'black', sticky: 1, tight: 1, burns: 1, tinder: 0.5, fuel: 0.8, melts: 2, dye: 0.3, shine: 0.4 }),
]
/** Other words for the same real thing: "char" is "charcoal". */
export const SAME: Readonly<Record<string, string>> = {
  char: 'charcoal', coal: 'charcoal', 'wood charcoal': 'charcoal', 'charred wood': 'charcoal', ashes: 'ash', 'wood ash': 'ash', 'plant ash': 'ash', 'sea salt': 'salt', 'rock salt': 'salt', 'table salt': 'salt',
  'quartz sand': 'sand', 'burnt lime': 'quicklime', 'calcium oxide': 'quicklime', 'hydrated lime': 'slaked lime', 'calcium hydroxide': 'slaked lime', 'lime putty': 'slaked lime', brine: 'water with salt', 'salt water': 'water with salt', saltwater: 'water with salt',
  'red earth': 'red ochre', 'yellow earth': 'yellow ochre', ochre: 'yellow ochre', 'natural pitch': 'bitumen', asphalt: 'bitumen', seashell: 'shell', 'sea shell': 'shell', shells: 'shell', 'pine resin': 'resin', 'tree resin': 'resin',
  rosin: 'boiled resin', colophony: 'boiled resin', terracotta: 'fired clay', earthenware: 'fired clay', 'potassium carbonate': 'potash', 'water with potash': 'lye', 'potash lye': 'lye',
}

/** What no act makes: it has to be in one of the things that went in, or in what those were made of. */
export const HOLDS: Readonly<Record<string, RegExp>> = (() => {
  const iron = /\b(iron|magnetite|h(a)?ematite|ochre|rust|steel|lodestone|goethite)\b/, copper = /\b(copper|malachite|azurite|bronze|brass|verdigris)\b/, any = (...all: string[]) => new RegExp(`\\b(${all.join('|')})\\b`)
  return {
    iron, steel: iron, rust: iron, copper, bronze: copper, brass: copper, tin: any('tin', 'bronze', 'cassiterite', 'pewter'), lead: any('lead', 'galena', 'pewter'), gold: any('gold', 'electrum'), silver: any('silver', 'lead', 'galena', 'electrum'),
    zinc: any('zinc', 'brass', 'calamine'), mercury: any('mercury', 'cinnabar'), sulphur: any('sulphur', 'sulfur', 'pyrite', 'galena', 'gypsum'), sulfur: any('sulphur', 'sulfur', 'pyrite', 'galena', 'gypsum'), glass: any('glass', 'sand', 'quartz', 'flint', 'stone', 'gravel', 'frit'), diamond: any('diamond'),
  }
})()

// ---- short words for the table below

/** wet: [0.1, 0.5] is from and to. [0.5] is at least so much. 0 is nothing of it. */
type Like = Partial<Record<Prop, [least: number, most?: number] | 0>>
const needs = (l: Like): Need[] => (Object.entries(l) as [Prop, [number, number?] | 0][]).map(([prop, v]) => (v === 0 ? { prop, most: 0 } : { prop, least: v[0], ...(v[1] !== undefined && { most: v[1] }) }))
const hue = (from: Hue, to: Hue = from): [number, number] => [HUES.indexOf(from), HUES.indexOf(to)]
const some = (as: string, l: Like, n = 1): Law['inputs'][number] => ({ as, n, needs: needs(l) })
/** Different kinds at the same time, that do nothing to each other: wood and other wood. */
const any = (as: string, l: Like): Law['inputs'][number] => ({ ...some(as, l), mixed: true })
/** It is there and is not used up. */
const by = (as: string, l: Like, n = 1): Law['inputs'][number] => ({ ...some(as, l, n), stays: true })
/** One general law. For each act that does the same thing to it there is one entry. */
const law = (name: string, acts: Action[], inputs: Law['inputs'], around: Law['around'], hours: number, gives: Output[], sees: string): Law[] =>
  acts.map(act => ({ id: `c:${name}${acts.length > 1 ? ` ${act}` : ''}`, v: 1, act, inputs, around, hours, gives, sees, source: 'canon', on: true, at: 0, used: 0 }))
const AIR: Law['around'] = { air: ['open', 'blown'] }, FIRE: Law['around'] = { heat: [2, 5], water: false }, OPEN_FIRE: Law['around'] = { ...FIRE, ...AIR }, SHUT: Law['around'] = { ...FIRE, air: ['closed'] }
// VESSEL: water stays in it, and no fire eats it. STREAM: water that runs, and no vessel
const COOL: Law['around'] = { heat: [0, 1], water: false }, VESSEL = needs({ tight: [0.75], flat: [0, 0.8], burns: 0 }), IN_WATER: Law['around'] = { water: true, vessel: VESSEL }, STREAM: Law['around'] = { water: true, vessel: [] }
/** What a thing has no longer when it is in small pieces. */
const PIECES = { tight: 0, flat: 0, long: 0, stiff: 0, bend: 0, springy: 0, rings: 0, hard: 0, sharp: 0, tool: 0, shine: 0, holdsHeat: 0 } as const
const NO_FUEL = { burns: 0, fuel: 0, tinder: 0 } as const
/** What melts at one step of heat is only sure at that step: hotter, it can go into the air or eat its vessel. What melts at 2 burns, and has its own laws. */
const steps = <T>(f: (h: Heat, fire: Law['around']) => T[]): T[] => ([3, 4, 5] as const).flatMap(h => f(h, { heat: [h, h], water: false }))

const EARTH: Like = { fires: [2, 2], sticky: [0.3, 0.99], wet: [0.1, 0.5], burns: 0, food: 0 }          // clay, and what was mixed into it
const PLAIN_EARTH: Like = { ...EARTH, grain: [0, 0.1] }                                   // nothing is in it yet
const DRY_EARTH: Like = { fires: [2, 2], dissolves: [0.25, 0.35], wet: [0, 0.05], sticky: 0, dye: [0, 0.3], bites: 0, burns: 0, food: 0 } // water makes it soft again, and that is only true of clay
const LIMY: Like = { fires: [3, 3], bites: [0.05, 0.2], brittle: [0.3], burns: 0 }        // chalk, shell
const FUEL: Like = { burns: [0.3], wet: [0, 0.05], sticky: 0, melts: 0, dissolves: 0, salt: 0, conducts: 0, food: 0, tool: 0 } // it burns, and has nothing in it that runs, sticks or makes the fire wild
const WOOD: Like = { ...FUEL, long: [0.4], stiff: [0.2] }
const GREY_STONE: Like = { brittle: [0.5], grain: [0, 0.29], hard: [0.65, 0.75], hue: hue('grey'), heavy: [0.4, 0.95], melts: 0, fires: 0, conducts: 0, pulls: 0, burns: 0, food: 0 }
const HAMMER: Like = { hard: [0.8], heavy: [0.4], brittle: [0, 0.5] }
const LOOSE: Like = { grain: [0.3], heavy: [0, 0.75], fires: 0, melts: 0, dissolves: [0, 0.2], burns: 0, food: 0, wet: [0, 0.05], bites: [0, 0.15] }
const STAIN: Like = { wet: [0.5], dye: [0.4], salt: 0, sticky: 0, food: 0 }                                            // a colour that runs
const DUST: Like = { dye: [0.4], grain: [0.3], heavy: [0, 0.75], hard: [0, 0.59], wet: [0, 0.05], sticky: 0, dissolves: [0, 0.2], bites: [0, 0.2], melts: 0, food: 0 }
const SOFT_ROCK: Like = { ...DUST, grain: [0, 0.29], brittle: [0.5], shine: [0, 0.2], tool: 0 } // chalk and charcoal: it leaves a line where it goes
/** What a colour can lie on, when none is on it yet. No thing is two of them, so no question has two answers. */
const BARE: Like = { dye: [0, 0.05], food: 0, wet: [0, 0.05], sticky: 0, conducts: 0, melts: 0, dissolves: 0, grain: [0, 0.1] }
const HARD: Like = { ...BARE, hard: [0.65], heavy: [0.6], brittle: [0, 0.5], flat: [0, 0.69], clear: [0, 0.3], shine: [0, 0.35], tool: 0, burns: 0 }, ROD: Like = { ...BARE, long: [0.4], stiff: [0.2], flat: [0, 0.69], hard: 0, burns: [0.1], tool: 0, leafy: [0, 0.2], soft: [0, 0.49] }
const BOARD: Like = { ...BARE, flat: [0.7], hard: [0, 0.59], soft: [0, 0.49] }, BARKY: Like = { ...BOARD, dye: [0.15, 0.3], leafy: [0.5] }, SLAB: Like = { ...BARE, hard: [0.65], heavy: [0.6], brittle: [0, 0.5], flat: [0.7], clear: [0, 0.3], shine: [0, 0.35], tool: 0 }, SKIN: Like = { ...BARE, soft: [0.5], leafy: 0, burns: [0.1], flat: [0, 0.69] }
const painted = (shape: 'lump' | 'rod' | 'plate' | 'sheet'): Output[] => [{ is: '{dye.hue} {it}', n: 1, make: { from: 'it', same: true, shape, dyed: 'dye', props: { dye: 0.1 } } }]
/** For "nothing comes of it": it is dry, and it is no food, no lodestone and no metal, that can do more than one sees. */
const DEAD: Like = { wet: [0, 0.05], sticky: 0, food: 0, pulls: 0, conducts: 0, heavy: [0, 0.95], bites: [0, 0.5], glows: 0, melts: 0, tool: 0 }
const RUNS: Like = { ...DEAD, grain: [0.5] }, FIRM: Like = { ...DEAD, grain: [0, 0.29], bend: [0, 0.59], spun: 0, cloth: 0 }, GUM: Like = { sticky: [0.8], burns: [0.5], grain: [0, 0.1], wet: [0, 0.05], food: 0 }

/** Every input is a pattern. */
export const CANON_LAWS: readonly Law[] = [
  // ---- drying. Clay loses a fifth of its weight and a plant two thirds, and nearly all of that is water
  ...law('dry earth', ['dry', 'hang'], [some('it', EARTH)], { ...COOL, ...AIR }, 6, [{ is: 'dried {it}', n: 1, make: { from: 'it', same: true, shape: 'lump', props: { wet: 0, sticky: 0, brittle: 0.7, dissolves: 0.3 } } }],
    'It gets lighter in colour, and then it is dry through and through. It is stiff now. A corner of it breaks off under your claw.'),
  ...law('dry plant', ['dry', 'hang'], [some('it', { wet: [0.1, 0.5], burns: [0.1], hue: hue('green'), food: 0, sticky: 0, salt: 0, cloth: 0, spun: 0, tool: 0 })], { ...COOL, ...AIR }, 5, [{ is: 'dried {it}', n: 1, share: 0.35, make: { from: 'it', same: true, shape: 'thread', hue: 'brown', props: { wet: 0, bend: 0, brittle: 0.4, burns: 0.9, tinder: 0.7, dye: 0.1 } } }],
    'The green goes out of it, and it gets brown and light. It makes a dry sound when you move it, and it breaks where you bend it.'),
  // The weight says that the water is not counted in it. Of other water nobody knows how much is stuff, and water that bites can also be sour.
  ...(['cook', 'dry'] as const).flatMap(act => {
    const round: Law['around'] = act === 'cook' ? { ...OPEN_FIRE, vessel: VESSEL } : { ...COOL, ...AIR, vessel: VESSEL }, hours = act === 'cook' ? 1.5 : 12
    return [
      ...law(`salty water goes ${act}`, [act], [some('it', { wet: [0.6], salt: [0.5], kg: [0, 0.12], dye: 0, bites: 0, burns: 0, food: 0 })], round, hours, [{ is: 'salt', n: 1, share: 1, make: { shape: 'grain', hue: 'white', props: { kg: 0.1, grain: 0.9, salt: 1, dissolves: 1, melts: 3, clear: 0.3 } } }],
        'The water gets less and less, and then it is gone. A white crust is left on the bottom. It comes off in small grains, and it tastes strong.'),
      ...law(`biting water goes ${act}`, [act], [some('it', { wet: [0.6], bites: [0.5], kg: [0, 0.005], clear: [0.6], dye: 0, salt: 0, burns: 0 })], round, hours, [{ is: 'potash', n: 1, share: 1, make: { shape: 'grain', hue: 'white', props: { kg: 0.02, grain: 0.8, dissolves: 1, bites: 0.6, melts: 3 } } }], // 891 degrees
        'The water gets less and less, and then it is gone. A pale crust is left on the bottom. It burns a little on your tongue.'),
    ]
  }),

  // ---- fire, with air and without
  ...law('wood burns', ['burn'], [any('it', WOOD)], OPEN_FIRE, 1.5, [{ is: 'ash', n: 1, share: 0.01, make: { shape: 'grain', hue: 'grey', props: { kg: 0.02, grain: 1, bites: 0.3, dissolves: 0.15, holdsHeat: 0.4 } } }],
    'It burns down and falls in. When the fire is low, there is only fine grey dust where it lay.'),
  ...law('leaf burns', ['burn'], [any('it', { ...FUEL, long: [0, 0.3], leafy: [0.3] })], OPEN_FIRE, 0.2, [{ is: 'ash', n: 1, share: 0.05, make: { shape: 'grain', hue: 'grey', props: { kg: 0.02, grain: 1, bites: 0.3, dissolves: 0.15, holdsHeat: 0.4 } } }],
    'It burns high and fast. Then it is gone, and light grey dust lies there.'),
  ...law('green leaf burns', ['burn'], [some('it', { burns: [0.1], wet: [0.1, 0.5], hue: hue('green'), sticky: 0, salt: 0, melts: 0, food: 0, cloth: 0, spun: 0, tool: 0 })], OPEN_FIRE, 0.5, [{ is: 'ash', n: 1, share: 0.02, make: { shape: 'grain', hue: 'grey', props: { kg: 0.02, grain: 1, bites: 0.3, dissolves: 0.15, holdsHeat: 0.4 } } }],
    'It hisses, and thick white smoke comes out of it. Only when it is dry does it burn, and then it is gone.'),
  ...law('small stuff burns', ['burn'], [some('it', { ...FUEL, long: [0, 0.3], leafy: [0, 0.2] })], OPEN_FIRE, 0.3, [{ is: 'ash', n: 1, share: 0.01, make: { shape: 'grain', hue: 'grey', props: { kg: 0.02, grain: 1, bites: 0.3, dissolves: 0.15, holdsHeat: 0.4 } } }],
    'It glows and gets smaller, and then it is gone. A little grey dust is left.'),
  ...law('sticky stuff burns', ['burn'], [some('it', { burns: [0.5], sticky: [0.8], grain: [0, 0.1], dissolves: 0, food: 0 })], { ...OPEN_FIRE, vessel: [] }, 0.5, [],
    'It runs and burns with a high yellow flame. The smoke is black and gets into your nose. Nothing of it is left.'),
  // Of the weight a fifth is left, and of the heat two fifths. A piece of charcoal burns for so long in the table that the heat decides how many there are.
  ...law('wood without air', ['burn', 'cook'], [any('it', WOOD)], SHUT, 6, [{ is: 'charcoal', n: 1, share: 0.05, make: { shape: 'lump', hue: 'black', props: { kg: 0.05, burns: 0.8, fuel: 0.4, brittle: 0.7, dye: 0.7 } } }],
    'Much smoke comes out, and then none. It did not burn away. It is black now and light, it breaks easily, and your paws get black from it.'),
  // Not what is as tight as bark: a tar can come out of that.
  ...law('small stuff without air', ['burn', 'cook'], [some('it', { ...FUEL, long: [0, 0.3], dye: [0, 0.5], tight: [0, 0.8] })], SHUT, 1.5, [{ is: 'charred {it.bare}', n: 1, share: 0.25, make: { shape: 'grain', hue: 'black', props: { grain: 0.4, burns: 0.8, tinder: 0.8, fuel: 0.1, brittle: 0.9, dye: 0.6 } } }],
    'Smoke comes out, and then none. It still has its form, but it is black and very light. It falls to pieces when you take it up.'),
  ...law('sticky stuff boils', ['cook'], [some('it', { sticky: [0.8], burns: [0.5], melts: [1, 2], grain: [0, 0.1], food: 0 })], { ...OPEN_FIRE, heat: [2, 2], vessel: VESSEL }, 1, [{ is: 'boiled {it}', n: 1, share: 0.8, make: { from: 'it', shape: 'lump', props: { sticky: 0, brittle: 0.8, shine: 0.6 } } }], // what is thin in it goes into the air
    'It runs and makes small bubbles, and it smells strong. When it is cool again, it is not sticky. It is smooth, and it breaks when you press it.'),
  ...law('sticky stuff takes grains', ['cook', 'press'], [some('it', { sticky: [0.8], burns: [0.5], melts: [1, 2], grain: [0, 0.1], food: 0 }, 2), some('grain', { grain: [0.6], dissolves: 0, bites: [0, 0.1], heavy: [0, 0.75], food: 0, wet: [0, 0.05] })], { ...OPEN_FIRE, heat: [2, 2], vessel: VESSEL }, 0.5, [{ is: '{it} with powder', n: 2, share: 1, make: { from: 'it', shape: 'lump', props: { grain: 0.2, clear: 0, brittle: 0.2 } } }],
    'It runs when it is warm, and it takes the grains into itself. When it is cool, it is one lump that is not so soft as before, and it still holds on to all that it touches.'),

  // ---- heat on what melts, and on what changes for ever
  ...steps( (h, fire) => law(`grains melt ${h}`, ['cook', 'burn'], [some('it', { melts: [h, h], grain: [0.3], bites: 0, burns: 0, food: 0 })], { ...fire, vessel: VESSEL }, 1.5, [{ is: 'melted {it}', n: 1, make: { from: 'it', shape: 'lump', props: { grain: 0, brittle: 0.8 } } }],
    'The grains sink into each other and run. When it is cool, they are one hard lump.')),
  ...steps( (h, fire) => law(`lump melts ${h}`, ['cook', 'burn'], [some('it', { melts: [h, h], grain: [0, 0.2], flat: [0, 0.6], long: [0, 0.3], sharp: 0, tool: 0, bites: 0, burns: 0, food: 0, wet: [0, 0.05] })], { ...fire, vessel: VESSEL }, 1.5, [{ is: '{it}', n: 1, make: { from: 'it', shape: 'lump', props: {} } }],
    'It gets soft and runs. When it is cool, it is hard again, and it has the form of what it lay in.')),
  // Without air it gets black, and hotter than this it runs. Those are other questions.
  ...law('dry earth in fire', ['burn', 'cook'], [some('it', { ...DRY_EARTH, grain: [0, 0.29] })], { ...OPEN_FIRE, heat: [2, 3] }, 5, [{ is: 'fired {it}', n: 1, make: { from: 'it', same: true, shape: 'lump', hue: 'orange', props: { hard: 0.6, brittle: 0.7, fires: 0, dissolves: 0, holdsHeat: 0.7, rings: 0.4, dye: 0 } } }],
    'It glows dark red. When it is cool, it has another colour and it is hard. It sounds when you knock on it, and water does not make it soft.'),
  ...law('chalky stuff in great heat', ['burn', 'cook'], [some('it', LIMY)], { heat: [3, 5], water: false, ...AIR }, 8, [{ is: 'quicklime', n: 1, share: 0.56, make: { shape: 'lump', hue: 'white', props: { kg: 0.1, brittle: 0.7, bites: 0.9, dye: 0.3 } } }], // 44 of 100 parts go into the air
    'It has the same form as before, but it is much lighter, and very white. It feels dry and hot on a wet paw, and it bites.'),
  ...law('yellow dust in fire', ['burn', 'cook'], [some('it', { fires: [2, 2], grain: [0.3], dye: [0.5], hue: hue('yellow'), burns: 0, bites: 0, dissolves: 0, wet: [0, 0.05] })], { ...OPEN_FIRE, heat: [2, 3] }, 1, [{ is: 'red ochre', n: 1, share: 0.9, make: { shape: 'grain', hue: 'red', props: { kg: 0.25, grain: 0.8, dye: 0.9, heavy: 0.5 } } }],
    'The yellow goes out of it. First it is brown, and then it is red, and it stays red when it is cool.'),
  ...law('green stone in fire', ['burn', 'cook'], [some('it', { fires: [2, 2], hue: hue('green'), dye: [0.4], heavy: [0.5], burns: 0, wet: [0, 0.05] })], { ...OPEN_FIRE, heat: [2, 3] }, 2, [{ is: 'burnt {it.bare}', n: 1, share: 0.72, make: { from: 'it', shape: 'grain', hue: 'black', props: { fires: 0, brittle: 0.7, grain: 0.6, shine: 0, dye: 0.6 } } }], // it loses water and air, and the copper in it is black
    'It cracks and jumps in the heat. The green goes, and what is left is black and falls to grains.'),
  ...law('hot stone in water', ['throw', 'float'], [some('it', { hard: [0.7], brittle: [0.1, 0.5], dye: [0, 0.05], melts: 0, conducts: 0, burns: 0, tool: 0 })], { heat: [2, 5], water: true }, 0.5, [{ is: 'cracked {it.bare}', n: 1, make: { from: 'it', shape: 'lump', props: { hard: 0.7, brittle: 0.7 } } }],
    'The water jumps and hisses, and white steam comes up. There is a crack. Fine lines go through the stone now, and small pieces come off.'),

  // ---- breaking and grinding
  // A plain grey stone that the heat cracked is what lies in every stream when it is small. A stone of another colour can be something, and keeps what it is.
  ...law('blow breaks stone', ['hit'], [some('it', GREY_STONE), by('hammer', HAMMER)], { water: false }, 0.2, [{ is: 'gravel', n: 1, share: 1, make: { shape: 'grain', hue: 'grey', props: { kg: 0.8, grain: 0.5, heavy: 0.7, brittle: 0.3, holdsHeat: 0.5 } } }],
    'It breaks along the fine lines. Small stones with sharp corners lie there.'),
  ...law('stone grinds stone', ['rub', 'press'], [some('it', GREY_STONE), by('stone', HAMMER)], { water: false }, 2, [{ is: 'sand', n: 1, share: 1, make: { shape: 'grain', hue: 'yellow', props: { kg: 0.5, grain: 1, heavy: 0.5, holdsHeat: 0.5 } } }],
    'It is slow and loud work. Then there are only hard small grains.'),
  ...([['blow breaks', { hard: [0, 0.64] }], ['blow breaks hard stuff', { hard: [0.65, 0.75], hue: hue('black', 'violet'), heavy: [0.4], clear: 0 }]] as [string, Like][]).flatMap(([name, how]) =>
    law(name, ['hit'], [some('it', { brittle: [0.5], grain: [0, 0.29], burns: 0, food: 0, wet: [0, 0.05], ...how }), by('hammer', HAMMER)], { water: false }, 0.2, [{ is: 'broken {it.bare}', n: 1, make: { from: 'it', shape: 'grain', props: { ...PIECES, grain: 0.5 } } }],
      'It breaks under the blow. Small pieces with sharp corners lie there.')),
  ...([['stone grinds', { hard: [0, 0.64], grain: [0, 0.79], food: 0 }], ['stone grinds seeds', { hard: 0, grain: [0.2, 0.79], food: [0.1] }], ['stone grinds broken stuff', { hard: [0.65, 0.75], grain: [0, 0.29], hue: hue('black', 'violet'), food: 0 }]] as [string, Like][]).flatMap(([name, how]) =>
    law(name, ['rub', 'press'], [some('it', { brittle: [0.5], sticky: 0, wet: [0, 0.05], clear: [0, 0.5], ...how }), by('stone', HAMMER)], { water: false }, 0.8, [{ is: 'ground {it.bare}', n: 1, make: { from: 'it', shape: 'grain', props: { ...PIECES, grain: 0.95 } } }],
      'Under the stone it gets smaller and smaller. In the end it is fine dust that runs between your claws.')),
  ...law('grains make smooth', ['rub'], [some('it', { hard: [0.7], dye: [0, 0.05], grain: [0, 0.1], shine: [0, 0.35], sharp: 0, clear: 0, conducts: 0, burns: 0, tool: 0 }), some('grain', { grain: [0.9], heavy: [0.4], dye: [0, 0.3], dissolves: 0 })], {}, 3, [{ is: 'smooth {it.bare}', n: 1, make: { from: 'it', same: true, shape: 'lump', props: { shine: 0.5 } } }],
    'The grains scratch, and then the scratches get finer. Now it is smooth under your paw, and light lies on it.'),
  ...law('breath on dust', ['blow'], [some('it', { grain: [0.95], heavy: [0, 0.3], wet: [0, 0.05], dissolves: [0, 0.2], food: 0 })], { water: false, heat: [0, 1] }, 0.05, [],
    'It flies up from your paw as a small cloud. The air takes it away, and nothing comes back.'),

  // ---- water
  ...law('water takes it in', ['float', 'press', 'rub'], [some('it', { dissolves: [0.8], bites: [0, 0.7], burns: 0, wet: [0, 0.05], food: 0 })], { ...IN_WATER, heat: [0, 1] }, 0.3, [{ is: 'water with {it.bare}', n: 1, share: 1, make: { from: 'it', shape: 'drop', hue: 'clear', props: { wet: 1, grain: 0, brittle: 0, dissolves: 0, melts: 0, clear: 0.9 } } }],
    'It gets smaller in the water, and then you do not see it any more. The water is clear, and it has another taste.'),
  ...law('stream takes it away', ['float', 'press', 'rub'], [some('it', { dissolves: [0.8], bites: [0, 0.7], burns: 0, wet: [0, 0.05], food: 0 })], { ...STREAM, heat: [0, 1] }, 0.1, [],
    'It gets smaller in the water, and then it is gone. The water runs on.'),
  ...law('water takes a part', ['float', 'press', 'rub'], [some('it', { dissolves: [0.1, 0.25], bites: [0.2], grain: [0.5], wet: [0, 0.05] }, 2)], IN_WATER, 2, [
    { is: 'lye', n: 1, share: 0.1, make: { shape: 'drop', hue: 'yellow', props: { kg: 0.004, wet: 1, bites: 0.6, clear: 0.7 } } }, // potash and water, so what the fire leaves of it is potash
    { is: 'washed {it}', n: 2, share: 0.85, make: { from: 'it', shape: 'grain', props: { dissolves: 0, bites: 0.05 } } },
  ], 'The grey dust sinks slowly. The water over it is clear and a little yellow, and it feels slippery on your paws.'),
  ...law('dry earth in water', ['float', 'press', 'rub'], [some('it', DRY_EARTH)], { water: true, heat: [0, 1] }, 1, [{ is: 'wet {it}', n: 1, make: { from: 'it', shape: 'lump', props: { wet: 0.3, sticky: 0.8, brittle: 0, dissolves: 0 } } }],
    'Small bubbles come out of it, and it falls apart. You press it together, and it is soft and sticky.'),
  ...law('biting stone in water', ['float', 'press', 'rub', 'throw'], [some('it', { bites: [0.8], hue: hue('white'), brittle: [0.5], dissolves: 0, burns: 0, wet: [0, 0.05] })], { water: true }, 0.5, [{ is: 'slaked lime', n: 1, share: 1, make: { shape: 'lump', hue: 'white', props: { kg: 0.1, wet: 0.5, bites: 0.5, dye: 0.5, tight: 0.3 } } }],
    'It hisses and gets so hot that the water round it boils. It cracks and swells, and then it is a soft white mass.'),
  ...law('colour in water', ['float', 'press', 'rub'], [some('it', { grain: [0.7], dye: [0.5], dissolves: [0, 0.2], bites: [0, 0.2], wet: [0, 0.05], food: 0 })], { ...IN_WATER, heat: [0, 1] }, 0.2, [{ is: 'water with {it.bare}', n: 1, make: { from: 'it', shape: 'drop', props: { ...NO_FUEL, wet: 0.9, grain: 0, brittle: 0, heavy: 0, fires: 0 } } }],
    'The water takes the colour. When it stands still, the colour sinks to the bottom, and when you move it, it comes up again.'),
  ...law('hot water takes colour', ['cook'], [some('it', { dye: [0.2, 0.49], burns: [0.3], sticky: 0, melts: 0, food: 0, wet: [0, 0.5] })], { ...IN_WATER, heat: [2, 5] }, 1.5, [
    { is: '{it.bare} water', n: 1, share: 0.1, make: { shape: 'drop', dyed: 'it', props: { kg: 0.02, wet: 0.9, dye: 0.6 } } },
    { is: 'boiled {it}', n: 1, share: 0.85, make: { from: 'it', same: true, shape: 'sheet', hue: 'brown', props: { dye: 0, wet: 0.15 } } },
  ], 'The water boils, and slowly it gets a colour. What you put in is pale now, and soft.'),
  // tight: what is tight can be hollow, and then it floats.
  ...law('stones sink', ['float'], [by('it', { hard: [0.7], heavy: [0.4], brittle: [0, 0.5], tight: 0, melts: 0, pulls: 0, conducts: 0, dissolves: 0, bites: 0, burns: 0, tool: 0, wet: [0, 0.05] })], { water: true, heat: [0, 1] }, 0.05, [],
    'It goes down at once and lies on the bottom. You take it out again. It is wet, and as before.'),

  // ---- mixing
  ...law('earth takes grains', ['press', 'rub'], [some('earth', PLAIN_EARTH, 2), some('grain', { ...LOOSE, dye: [0, 0.3] })], { heat: [0, 1] }, 0.6, [{ is: '{earth} with grit', n: 2, share: 1, make: { from: 'earth', shape: 'lump', props: { sticky: 0.7, grain: 0.2 } } }],
    'You press it again and again, until the grains are everywhere in it. It is not so sticky now, and it keeps its form better.'),
  ...law('earth takes fibres', ['press', 'rub'], [some('earth', PLAIN_EARTH, 2), some('fibre', { leafy: [0.3], soft: [0.5], long: [0, 0.3], flat: [0, 0.5], wet: [0, 0.05], food: 0 })], { heat: [0, 1] }, 0.8, [{ is: '{earth} with fibre', n: 2, share: 1, make: { from: 'earth', shape: 'lump', props: { sticky: 0.7, grain: 0.15 } } }],
    'The stalks go into the soft mass and hold it from inside. When you pull at it, it does not come apart so easily.'),
  ...law('earth takes colour', ['press', 'rub'], [some('earth', PLAIN_EARTH, 2), some('dye', { grain: [0.6], dye: [0.5], burns: 0, dissolves: [0, 0.2], bites: [0, 0.2], wet: [0, 0.05], hue: hue('red', 'yellow') })], { heat: [0, 1] }, 0.6, [{ is: '{dye.hue} {earth}', n: 2, share: 1, make: { from: 'earth', shape: 'lump', dyed: 'dye', props: { sticky: 0.7, grain: 0.15 } } }],
    'First there are lines of colour in it. You press it on and on, and then all of it has one colour.'),
  ...law('lime takes grains', ['press', 'rub'], [some('lime', { wet: [0.3, 0.5], bites: [0.4, 0.6], sticky: 0, grain: [0, 0.1], burns: 0 }), some('grain', { ...LOOSE, dye: [0, 0.3], bites: [0, 0.2] })], { heat: [0, 1] }, 0.6, [{ is: '{lime} with grit', n: 1, share: 1, make: { from: 'lime', shape: 'lump', props: { grain: 0.2, dye: 0.3, wet: 0.3 } } }],
    'The white mass goes round each grain. It is stiff, and it lies where you put it.'),

  // ---- colour that runs, on something soft and on something flat
  ...law('colour on soft stuff', ['press', 'rub', 'float', 'spread'], [some('it', { soft: [0.5], leafy: 0, dye: [0, 0.05], food: 0, burns: [0.1], sticky: 0, melts: 0, tight: [0, 0.7], wet: [0, 0.05] }), some('dye', { ...STAIN, bites: [0, 0.2] })], { heat: [0, 1] }, 1, [{ is: '{dye.hue} {it}', n: 1, make: { from: 'it', same: true, shape: 'sheet', dyed: 'dye', props: { dye: 0.1 } } }],
    'The colour goes into it, deeper and deeper. Most of it stays there when you press the water out.'),
  ...law('colour on flat stuff', ['press', 'rub', 'spread'], [some('it', { flat: [0.7], dye: [0, 0.05], soft: [0, 0.49], conducts: 0, food: 0, wet: [0, 0.05] }), some('dye', { ...STAIN, bites: [0, 0.6] })], { heat: [0, 1], water: false }, 0.4, [{ is: '{dye.hue} {it}', n: 1, make: { from: 'it', same: true, shape: 'plate', dyed: 'dye', props: { dye: 0.1 } } }],
    'The colour lies on it, wet and strong. It dries and gets a little lighter. When you rub it, some of it comes off on your paw.'),

  // On a hard stone only an earth or an ore stays. Juice and soot go off again with the next rain.
  ...([['hard stuff', HARD, 'lump', [0.3]], ['wood', ROD, 'rod', [0]], ['brown flat stuff', BARKY, 'sheet', [0]]] as [string, Like, 'lump' | 'rod' | 'sheet', [number]][]).flatMap(([on, how, shape, heavy]) => law(`colour on ${on}`, ['press', 'rub', 'spread'], [some('it', how), some('dye', { ...STAIN, heavy, bites: [0, 0.2] })], { heat: [0, 1], water: false }, 0.4, painted(shape),
    'The colour lies on it, wet and strong. It dries and gets a little lighter, and it is still there.')),
  // Dry. A stone grinds what is brittle (above), so on a stone only a powder leaves its colour.
  ...([['flat stuff', BOARD, 'plate'], ['brown flat stuff', BARKY, 'sheet'], ['wood', ROD, 'rod'], ['soft stuff', SKIN, 'sheet']] as [string, Like, 'plate' | 'rod' | 'sheet'][]).flatMap(([on, how, shape]) => [['dust', DUST], ['soft rock', SOFT_ROCK]].flatMap(([what, dye]) =>
    law(`${what as string} on ${on}`, ['rub'], [some('it', how), some('dye', dye as Like)], { heat: [0, 1], water: false }, 0.6, painted(shape), what === 'dust' ? 'It goes into each small line and crack, and its colour stays there. What is loose falls off.' : 'It leaves a line where it goes. You go on, and the lines come together, until all of it has the colour.'))),
  ...([['hard stuff', HARD, 'lump'], ['flat hard stuff', SLAB, 'plate']] as [string, Like, 'lump' | 'plate'][]).flatMap(([on, how, shape]) => law(`dust on ${on}`, ['rub'], [some('it', how), some('dye', { ...DUST, heavy: [0.3, 0.75], brittle: [0, 0.49] })], { heat: [0, 1], water: false }, 0.8, painted(shape),
    'It goes into each small hole, and its colour stays there. What is loose falls off.')),

  // ---- a powder that has a colour, with only a little water: it is not thin enough to run away
  ...law('powder takes water', ['press', 'rub'], [some('it', { ...DUST, grain: [0.6], heavy: [0, 0.8], burns: 0 })], { ...STREAM, heat: [0, 1] }, 0.3, [{ is: '{it.bare} paste', n: 1, make: { from: 'it', shape: 'lump', props: { grain: 0, brittle: 0, shine: 0, wet: 0.6 } } }],
    'It drinks the water from your paws and gets dark. Now it is a thick soft mass, and your paws have its colour too.'),
  ...law('soft colour dries', ['dry', 'hang'], [some('it', { wet: [0.55, 0.65], dye: [0.4], sticky: 0, salt: 0, bites: [0, 0.2], burns: 0, food: 0, soft: 0, clear: [0, 0.3] })], { ...COOL, ...AIR }, 4, [{ is: 'dried {it}', n: 1, make: { from: 'it', same: true, shape: 'lump', props: { wet: 0, grain: 0.3, brittle: 0.4, fires: 0 } } }],
    'It gets lighter in colour, and thin lines go through it. Now it is one dry piece, and it still leaves its colour on all that it touches.'),
  ...law('dry colour in water', ['press', 'rub'], [some('it', { ...DUST, grain: [0.3, 0.3], brittle: [0.4, 0.4], burns: 0 })], { water: true, heat: [0, 1] }, 0.5, [{ is: 'wet {it}', n: 1, make: { from: 'it', same: true, shape: 'lump', props: { wet: 0.6, grain: 0, brittle: 0 } } }],
    'It drinks the water and falls apart, and under your paws it gets soft again.'),
  ...law('stream takes colour', ['float', 'throw'], [some('it', { ...DUST, grain: [0.6], heavy: [0, 0.8] })], { ...STREAM, heat: [0, 1] }, 0.1, [],
    'For a short way the water has its colour. Then it is clear again, and nothing is left in your paw.'),
  ...law('stream moves grains', ['press', 'rub', 'float'], [by('it', { ...LOOSE, heavy: [0.4, 0.75], dye: [0, 0.3], bites: 0 })], { ...STREAM, heat: [0, 1] }, 0.1, [],
    'It gets dark, and it holds together for a moment. Then it falls apart, and it is as before, only wet.'),

  // ---- claws, and what gives way to them
  ...law('claw in soft rock', ['cut', 'dig'], [some('it', { brittle: [0.5], hard: 0, grain: [0, 0.29], heavy: [0, 0.5], shine: [0, 0.2], clear: [0, 0.3], rings: 0, tight: 0, bites: [0, 0.2], burns: 0, food: 0, wet: [0, 0.05], tool: 0, melts: 0 })], { water: false }, 1, [{ is: 'ground {it.bare}', n: 1, make: { from: 'it', shape: 'grain', props: { ...PIECES, grain: 0.95 } } }],
    'Your claw goes into it, and fine dust comes off. You go on, until there is more dust than rock, and then only dust.'),
  ...law('claw in leaves', ['cut'], [some('it', { leafy: [0.3], soft: [0.4], hard: 0, flat: [0, 0.6], stiff: 0, long: 0, grain: [0, 0.1], sticky: 0, food: 0, tool: 0, spun: 0, cloth: 0 })], { water: false }, 0.3, [{ is: 'broken {it.bare}', n: 1, make: { from: 'it', shape: 'grain', props: { ...PIECES, grain: 0.4, soft: 0.5 } } }],
    'You go through it again and again. Now there are only short pieces, and they do not hold together.'),
  // The hard parts between the fibres break, and the fibres stay.
  ...law('blow makes plants soft', ['hit'], [some('it', { bend: [0.6, 1], soft: [0, 0.49], burns: [0.3], hard: 0, sticky: 0, food: 0, tool: 0, spun: 0, cloth: 0 }), by('hammer', HAMMER)], { water: false }, 0.8, [{ is: 'beaten {it.bare}', n: 1, make: { from: 'it', shape: 'sheet', props: { soft: 0.7, stiff: 0, leafy: 0, tight: 0.3, flat: 0, wet: 0 } } }],
    'Its hard parts break and fall out. What is left are many thin strings that hold together, and it is soft now.'),
  ...law('stone makes wood smooth', ['rub'], [some('it', { ...WOOD, shine: [0, 0.2], dye: [0, 0.05], hard: 0 }), by('stone', HAMMER)], { water: false, heat: [0, 1] }, 1.5, [{ is: 'smooth {it.bare}', n: 1, make: { from: 'it', same: true, shape: 'rod', props: { shine: 0.3 } } }],
    'What was rough comes off as fine dust. Now it is light in colour, and smooth under your paw.'),
  ...law('dry leaf in the paw', ['rub'], [some('it', { leafy: [0.3], soft: [0.3], tinder: [0.6], bend: [0, 0.1], flat: [0, 0.6], long: 0, grain: [0, 0.1], wet: [0, 0.05], sticky: 0, food: 0, tool: 0 })], { water: false }, 0.2, [{ is: 'broken {it.bare}', n: 1, make: { from: 'it', shape: 'grain', props: { ...PIECES, grain: 0.4, soft: 0.5 } } }],
    'It makes a dry sound and falls apart. In your paws there are only small light pieces.'),

  // ---- what does nothing, and he sees that it does nothing
  ...law('loose stuff has no form', ['hang', 'lean', 'tie', 'stack', 'weave', 'cut', 'dig', 'dry'], [by('it', RUNS)], { water: false, heat: [0, 1] }, 0.05, [], 'It runs out between your claws and lies there. It does not keep any form that you give it.'),
  ...law('blow on dust', ['hit'], [by('it', { ...RUNS, grain: [0.8] })], { water: false, heat: [0, 1] }, 0.05, [], 'The blow goes into it, and some of it flies up. Then it lies there as before.'),
  ...law('dust under the paw', ['press'], [by('it', { ...RUNS, grain: [0.8] })], { water: false, heat: [0, 1] }, 0.1, [], 'You see your paw in it. When you take it up, it falls apart again.'),
  ...law('dust on the ground', ['spread'], [by('it', RUNS)], { water: false, heat: [0, 1] }, 0.1, [], 'It lies thin and flat, and the ground looks through it. Your paw makes lines in it.'),
  ...law('firm stuff stands', ['lean', 'stack'], [by('it', FIRM)], { water: false, heat: [0, 1] }, 0.05, [], 'It stays where you put it for a while. Nothing about it changes.'),
  ...law('dry stuff hangs', ['hang'], [by('it', FIRM)], { water: false, heat: [0, 1] }, 0.1, [], 'It moves a little when the air moves. There is no water in it that goes out, and nothing about it changes.'),
  ...law('dry stuff stays', ['dry'], [by('it', { ...FIRM, bites: [0, 0.3] })], { ...COOL, ...AIR }, 0.3, [], 'The air goes over it, and there is no water in it that goes out. Nothing about it changes.'),
  ...law('firm stuff goes round nothing', ['tie'], [by('it', FIRM)], { water: false, heat: [0, 1] }, 0.1, [], 'It does not go round itself. You let it go, and it is as before.'),
  ...law('small stuff goes round nothing', ['weave'], [by('it', { ...FIRM, long: 0 })], { water: false, heat: [0, 1] }, 0.1, [], 'You put it over and under itself, and it comes apart. It is as before.'),
  ...law('firm stuff lies as one', ['spread'], [by('it', { ...FIRM, soft: [0, 0.49] })], { water: false, heat: [0, 1] }, 0.05, [], 'It lies there as one piece. It does not run, and it does not get wider.'),
  ...law('soft stuff goes into no ground', ['dig'], [by('it', { soft: [0.5], hard: 0, long: [0, 0.39], stiff: 0, wet: [0, 0.3], sticky: 0, food: 0, tool: 0 })], { water: false }, 0.05, [], 'It bends on the ground. The ground stays as it is, and it does too.'),
  ...law('blow on soft stuff', ['hit'], [by('it', { ...DEAD, leafy: [0.3], soft: [0.5], long: 0, grain: [0, 0.29], flat: [0, 0.6], brittle: [0, 0.49], cloth: 0 })], { water: false, heat: [0, 1] }, 0.05, [], 'It gives way under the blow, and a little of it flies up. Then it lies there as before.'),
  ...law('paw on wood', ['press'], [by('it', { ...DEAD, long: [0.4], stiff: [0.2], burns: [0.3], brittle: [0, 0.49] })], { water: false, heat: [0, 1] }, 0.05, [], 'It gives way a little under your weight. When you take your paw away, it comes back.'),
  ...law('blow on wood', ['hit'], [by('it', { ...DEAD, long: [0.4], stiff: [0.2], burns: [0.3], brittle: [0, 0.49] })], { water: false, heat: [0, 1] }, 0.05, [], 'It jumps under the blow. A small mark is on it, and it is as strong as before.'),
  ...law('limp stuff falls', ['lean', 'stack'], [by('it', { ...DEAD, bend: [0.6], grain: [0, 0.29] })], { water: false, heat: [0, 1] }, 0.05, [], 'It does not stand. It bends and lies as it falls, and nothing about it changes.'),
  ...law('limp stuff bends back', ['press', 'spread'], [by('it', { ...DEAD, wet: [0, 0.3], long: [0, 0.39], bend: [0.6], grain: [0, 0.29], cloth: 0, spun: 0 })], { water: false, heat: [0, 1] }, 0.05, [], 'It lies flat under your paw. When you take your paw away, it bends back as it was.'),
  ...law('claw on wood', ['cut'], [by('it', { ...DEAD, long: [0.4], stiff: [0.2], burns: [0.3], brittle: [0, 0.49] })], { water: false, heat: [0, 1] }, 0.1, [], 'A line stays where you cut. The rest of it is as strong as before.'),
  ...law('paw on food', ['rub'], [by('it', { food: [1], hard: 0, grain: [0, 0.1], brittle: [0, 0.2], melts: 0, wet: [0, 0.05], leafy: 0 })], { water: false, heat: [0, 1] }, 0.05, [], 'It gets warm and smells stronger, and a little of its smell stays on your paw.'),
  ...law('food stays food', ['lean', 'stack', 'tie', 'weave'], [by('it', { food: [0.1], wet: [0, 0.05], long: 0, melts: 0 })], { water: false, heat: [0, 1] }, 0.05, [], 'It lies there, and it smells as before.'),
  ...law('hard stuff under the paw', ['rub'], [by('it', { ...DEAD, hard: [0.8], brittle: [0, 0.5], grain: [0, 0.1] })], { water: false, heat: [0, 1] }, 0.1, [], 'It gets a little warm under your paw. It is as hard as before, and nothing comes off.'),
  ...law('gum in the paw', ['press', 'lean', 'stack', 'hang', 'tie', 'cut', 'dig'], [by('it', GUM)], { water: false, heat: [0, 1] }, 0.1, [], 'It takes another form, and it holds on to your paw. What was two parts is one part again when they touch.'),

  // ---- food
  // A night in salt keeps it for some days. For months it needs weeks.
  ...law('salt on food', ['dry', 'hang'], [some('it', { food: [5], keeps: [1, 60], drink: 0, salt: 0, brittle: 0 }, 2), some('salt', { salt: [0.8], grain: [0.5] })], { ...COOL }, 10, [{ is: 'salted {it}', n: 2, make: { from: 'it', same: true, shape: 'lump', props: { keeps: 120, salt: 0.4 } } }],
    'Water comes out of it and runs away. It gets firm under your paw, and it does not smell so strong.'),
]
