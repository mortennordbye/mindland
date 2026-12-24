/**
 * Data only. The general laws of nature and the raw kinds that the land has. The workshop changes this file by pull request.
 * Rules, held by test/canon.test.ts: a law speaks about properties and never about a goal or one made thing, two laws never answer the same question in two ways,
 * nothing gets heavier, and all that can come of these laws is a list with an end.
 * Water is not weighed. It comes from a stream and goes into the air, so a thing that takes it in or loses it can keep its weight here.
 * hard is only there from 0.6: craft.ts takes each hard thing for a stone that hits.
 */
import type { Action } from './craft.ts'
import type { Law, Need, Output } from './laws.ts'
import { HUES, type Heat, type Hue, type Kind, type More, type Prop } from './matter.ts'

/** What the stuff of the fixed table is like, beside what craft.ts says. Only the laws read it, so no form of today changes. wet: also a little, like clay or a green plant. */
export const LIKE: Readonly<Record<string, More & { soft?: number; tight?: number }>> = {
  stick: { hue: 'brown', springy: 0.4 }, pole: { hue: 'brown', springy: 0.3 }, log: { hue: 'brown' }, board: { hue: 'brown', springy: 0.3 }, shavings: { hue: 'yellow' },
  leaves: { hue: 'brown', brittle: 0.4 }, fern: { hue: 'green', wet: 0.15, dye: 0.2 }, grass: { hue: 'yellow' }, reed: { hue: 'yellow', springy: 0.3 }, bark: { hue: 'brown', dye: 0.3 }, vine: { hue: 'green', wet: 0.15 },
  stone: { hue: 'grey', holdsHeat: 0.5, brittle: 0.3 }, 'flat stone': { hue: 'grey', holdsHeat: 0.5, brittle: 0.4 }, flint: { hue: 'black', brittle: 0.8, shine: 0.3 }, 'sharp stone': { hue: 'black', brittle: 0.8, shine: 0.3 },
  clay: { hue: 'grey', wet: 0.3, fires: 2, holdsHeat: 0.6 }, resin: { hue: 'yellow', clear: 0.4, melts: 2 }, charcoal: { hue: 'black', brittle: 0.7, dye: 0.7 },
  nuts: { brittle: 0.5 }, seeds: { brittle: 0.5, grain: 0.4 }, beans: { brittle: 0.5, grain: 0.3 }, 'berry colour': { hue: 'red', dye: 0.9, wet: 0.6 },
  'soft pot': { wet: 0.3 }, 'dry pot': { brittle: 0.7 }, pot: { hue: 'orange', tight: 0.9, brittle: 0.7, rings: 0.5, holdsHeat: 0.6 },
  cloth: { soft: 0.7 }, thread: { soft: 0.6 },
}
const raw = (is: string, k: Omit<Kind, 'id' | 'at' | 'one' | 'many' | 'is' | 'depth' | 'of'> & { one: string; many: string }): Omit<Kind, 'id' | 'at'> => ({ is, depth: 0, of: [], ...k })
/** Raw nature that the fixed table does not have. Where it lies in the land is not said here. */
export const CANON_KINDS: readonly Omit<Kind, 'id' | 'at'>[] = [
  raw('sand', { one: 'handful of yellow grains', many: 'handfuls of yellow grains', kg: 0.5, shape: 'grain', hue: 'yellow', grain: 1, heavy: 0.5, holdsHeat: 0.5 }), // quartz: no fire here melts it, and it is as hard as flint
  raw('gravel', { one: 'handful of small stones', many: 'handfuls of small stones', kg: 0.8, shape: 'grain', hue: 'grey', grain: 0.5, heavy: 0.7, brittle: 0.3, holdsHeat: 0.5 }),
  raw('salt', { one: 'handful of white salty grains', many: 'handfuls of white salty grains', kg: 0.1, shape: 'grain', hue: 'white', grain: 0.9, salt: 1, dissolves: 1, melts: 3, clear: 0.3 }), // 801 degrees
  raw('chalk', { one: 'soft white stone', many: 'soft white stones', kg: 0.4, shape: 'lump', hue: 'white', brittle: 0.7, dye: 0.4, bites: 0.1, fires: 3 }), // lime of the sea. It bites a little: it takes the sourness out of things
  raw('red earth', { one: 'handful of red earth', many: 'handfuls of red earth', kg: 0.25, shape: 'grain', hue: 'red', grain: 0.8, dye: 0.9, heavy: 0.5 }), // rust and clay
  raw('yellow earth', { one: 'handful of dark yellow earth', many: 'handfuls of dark yellow earth', kg: 0.3, shape: 'grain', hue: 'yellow', grain: 0.8, dye: 0.8, heavy: 0.4, fires: 2 }), // rust with water in it: at 300 degrees the water goes, and it is red earth
  raw('green stone', { one: 'green stone', many: 'green stones', kg: 0.5, shape: 'lump', hue: 'green', brittle: 0.6, dye: 0.5, heavy: 0.8, shine: 0.3, fires: 2 }), // malachite
  raw('heavy dark stone', { one: 'heavy dark stone', many: 'heavy dark stones', kg: 2, shape: 'lump', hue: 'black', hard: 0.8, heavy: 1, brittle: 0.4, shine: 0.3 }), // magnetite
  raw('shell', { one: 'empty shell', many: 'empty shells', kg: 0.05, shape: 'plate', hue: 'white', brittle: 0.7, shine: 0.4, bites: 0.1, fires: 3 }), // the same stuff as chalk
  raw('ash', { one: 'handful of grey ash', many: 'handfuls of grey ash', kg: 0.02, shape: 'grain', hue: 'grey', grain: 1, bites: 0.3, dissolves: 0.15, holdsHeat: 0.4 }),
  raw('pitch', { one: 'black sticky lump', many: 'black sticky lumps', kg: 0.2, shape: 'lump', hue: 'black', sticky: 1, tight: 1, burns: 1, tinder: 0.5, fuel: 0.8, melts: 2, dye: 0.3, shine: 0.4 }),
]
/** Other words for the same real thing: "char" is "charcoal". */
export const SAME: Readonly<Record<string, string>> = {
  char: 'charcoal', coal: 'charcoal', 'wood charcoal': 'charcoal', 'charred wood': 'charcoal', ashes: 'ash', 'wood ash': 'ash', 'plant ash': 'ash', 'sea salt': 'salt', 'rock salt': 'salt', 'table salt': 'salt',
  'quartz sand': 'sand', 'burnt lime': 'quicklime', 'calcium oxide': 'quicklime', 'hydrated lime': 'slaked lime', 'calcium hydroxide': 'slaked lime', 'lime putty': 'slaked lime', brine: 'water with salt', 'salt water': 'water with salt', saltwater: 'water with salt',
  'red ochre': 'red earth', 'yellow ochre': 'yellow earth', ochre: 'yellow earth', malachite: 'green stone', magnetite: 'heavy dark stone', seashell: 'shell', 'sea shell': 'shell', shells: 'shell', bitumen: 'pitch', 'pine resin': 'resin', 'tree resin': 'resin',
  rosin: 'boiled resin', colophony: 'boiled resin', terracotta: 'fired clay', earthenware: 'fired clay', limestone: 'chalk', 'potassium carbonate': 'potash',
}

// ---- short words for the table below

/** wet: [0.1, 0.5] is from and to. [0.5] is at least so much. 0 is nothing of it. */
type Like = Partial<Record<Prop, [least: number, most?: number] | 0>>
const needs = (l: Like): Need[] => (Object.entries(l) as [Prop, [number, number?] | 0][]).map(([prop, v]) => (v === 0 ? { prop, most: 0 } : { prop, least: v[0], ...(v[1] !== undefined && { most: v[1] }) }))
const hue = (from: Hue, to: Hue = from): [number, number] => [HUES.indexOf(from), HUES.indexOf(to)]
const some = (as: string, l: Like, n = 1): Law['inputs'][number] => ({ as, n, needs: needs(l) })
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
/** Heat is a step, so what melts or changes at one step has one entry for each step. What melts at 2 burns, and has its own laws. */
const steps = <T>(f: (h: Heat, fire: Law['around']) => T[]): T[] => ([3, 4, 5] as const).flatMap(h => f(h, { heat: [h, 5], water: false }))

const EARTH: Like = { sticky: [0.3, 0.99], wet: [0.1, 0.5], burns: 0, food: 0 }          // clay, and what was mixed into it
const PLAIN_EARTH: Like = { ...EARTH, grain: [0, 0.1] }                                   // nothing is in it yet
const DRY_EARTH: Like = { fires: [2, 2], wet: [0, 0.05], sticky: 0, dye: [0, 0.3], bites: 0, burns: 0 }
const LIMY: Like = { fires: [3, 3], bites: [0.05, 0.2], brittle: [0.3], burns: 0 }        // chalk, shell
const HAMMER: Like = { hard: [0.8], heavy: [0.4], brittle: [0, 0.4] }
const LOOSE: Like = { grain: [0.3], dissolves: [0, 0.2], burns: 0, food: 0, wet: [0, 0.05], bites: [0, 0.4] }
const STAIN: Like = { wet: [0.5], dye: [0.5] }                                            // a colour that runs

/** Every input is a pattern. */
export const CANON_LAWS: readonly Law[] = [
  // ---- drying. Clay loses a fifth of its weight and a plant two thirds, and nearly all of that is water
  ...law('dry earth', ['dry', 'hang'], [some('it', EARTH)], { ...COOL, ...AIR }, 6, [{ is: 'dried {it}', n: 1, make: { from: 'it', same: true, shape: 'lump', props: { wet: 0, sticky: 0, brittle: 0.7, dissolves: 0.3 } } }],
    'It gets lighter in colour, and then it is dry through and through. It is stiff now. A corner of it breaks off under your claw.'),
  ...law('dry plant', ['dry', 'hang'], [some('it', { wet: [0.1, 0.5], burns: [0.1], food: 0, sticky: 0 })], { ...COOL, ...AIR }, 5, [{ is: 'dried {it}', n: 1, share: 0.35, make: { from: 'it', same: true, shape: 'thread', hue: 'brown', props: { wet: 0, bend: 0, brittle: 0.4, burns: 0.9, tinder: 0.7, dye: 0.1 } } }],
    'The green goes out of it, and it gets brown and light. It makes a dry sound when you move it, and it breaks where you bend it.'),
  ...law('lime dries', ['dry', 'hang'], [some('it', { wet: [0.1, 0.5], bites: [0.3, 0.7], sticky: 0, burns: 0 })], { ...COOL, ...AIR }, 48, [{ is: 'set {it}', n: 1, make: { from: 'it', shape: 'lump', props: { wet: 0, bites: 0.1, dye: 0, hard: 0.6, brittle: 0.5, grain: 0, holdsHeat: 0.5 } } }], // it takes air in, and is chalk again
    'Slowly it gets hard, first on the outside and then inside. It is like a stone now, and water does not make it soft again.'),
  ...(['cook', 'dry'] as const).flatMap(act => {
    const round: Law['around'] = act === 'cook' ? { ...OPEN_FIRE, vessel: VESSEL } : { ...COOL, ...AIR, vessel: VESSEL }, hours = act === 'cook' ? 1.5 : 12
    return [
      ...law(`salty water goes ${act}`, [act], [some('it', { wet: [0.6], salt: [0.5], burns: 0, food: 0 })], round, hours, [{ is: 'salt', n: 1, share: 1, make: { shape: 'grain', hue: 'white', props: { kg: 0.1, grain: 0.9, salt: 1, dissolves: 1, melts: 3, clear: 0.3 } } }],
        'The water gets less and less, and then it is gone. A white crust is left on the bottom. It comes off in small grains, and it tastes strong.'),
      ...law(`biting water goes ${act}`, [act], [some('it', { wet: [0.6], bites: [0.5], salt: 0, burns: 0 })], round, hours, [{ is: 'potash', n: 1, share: 1, make: { shape: 'grain', hue: 'white', props: { kg: 0.02, grain: 0.8, dissolves: 1, bites: 0.6, melts: 3 } } }], // 891 degrees
        'The water gets less and less, and then it is gone. A pale crust is left on the bottom. It burns a little on your tongue.'),
    ]
  }),

  // ---- fire, with air and without
  ...law('wood burns', ['burn'], [some('it', { burns: [0.3], long: [0.4], sticky: [0, 0.5], food: 0, tool: 0 })], OPEN_FIRE, 1.5, [{ is: 'ash', n: 1, share: 0.01, make: { shape: 'grain', hue: 'grey', props: { kg: 0.02, grain: 1, bites: 0.3, dissolves: 0.15, holdsHeat: 0.4 } } }],
    'It burns down and falls in. When the fire is low, there is only fine grey dust where it lay.'),
  ...law('leaf burns', ['burn'], [some('it', { burns: [0.3], long: [0, 0.3], leafy: [0.3], sticky: [0, 0.5], wet: [0, 0.05], food: 0, tool: 0 })], OPEN_FIRE, 0.2, [{ is: 'ash', n: 1, share: 0.05, make: { shape: 'grain', hue: 'grey', props: { kg: 0.02, grain: 1, bites: 0.3, dissolves: 0.15, holdsHeat: 0.4 } } }],
    'It burns high and fast. Then it is gone, and light grey dust lies there.'),
  ...law('green leaf burns', ['burn'], [some('it', { burns: [0.1], wet: [0.1, 0.5], sticky: 0, food: 0 })], OPEN_FIRE, 0.5, [{ is: 'ash', n: 1, share: 0.02, make: { shape: 'grain', hue: 'grey', props: { kg: 0.02, grain: 1, bites: 0.3, dissolves: 0.15, holdsHeat: 0.4 } } }],
    'It hisses, and thick white smoke comes out of it. Only when it is dry does it burn, and then it is gone.'),
  ...law('small stuff burns', ['burn'], [some('it', { burns: [0.3], long: [0, 0.3], leafy: [0, 0.2], sticky: [0, 0.5], wet: [0, 0.05], food: 0, tool: 0 })], OPEN_FIRE, 0.3, [{ is: 'ash', n: 1, share: 0.01, make: { shape: 'grain', hue: 'grey', props: { kg: 0.02, grain: 1, bites: 0.3, dissolves: 0.15, holdsHeat: 0.4 } } }],
    'It glows and gets smaller, and then it is gone. A little grey dust is left.'),
  ...law('sticky stuff burns', ['burn'], [some('it', { burns: [0.5], sticky: [0.8], food: 0 })], OPEN_FIRE, 0.5, [],
    'It runs and burns with a high yellow flame. The smoke is black and gets into your nose. Nothing of it is left.'),
  ...law('wood without air', ['burn', 'cook'], [some('it', { burns: [0.3], long: [0.4], sticky: [0, 0.5], food: 0, tool: 0 })], SHUT, 6, [{ is: 'charcoal', n: 1, share: 0.22, make: { shape: 'lump', hue: 'black', props: { kg: 0.05, burns: 0.8, fuel: 0.4, brittle: 0.7, dye: 0.7 } } }],
    'Much smoke comes out, and then none. It did not burn away. It is black now and light, it breaks easily, and your paws get black from it.'),
  ...law('small stuff without air', ['burn', 'cook'], [some('it', { burns: [0.3], long: [0, 0.3], sticky: [0, 0.5], dye: [0, 0.5], wet: [0, 0.05], food: 0, tool: 0 })], SHUT, 1.5, [{ is: 'charred {it}', n: 1, share: 0.25, make: { shape: 'grain', hue: 'black', props: { grain: 0.4, burns: 0.8, tinder: 0.8, fuel: 0.1, brittle: 0.9, dye: 0.6 } } }],
    'Smoke comes out, and then none. It still has its form, but it is black and very light. It falls to pieces when you take it up.'),
  ...law('sticky stuff boils', ['cook'], [some('it', { sticky: [0.8], burns: [0.5], melts: [2, 2], grain: [0, 0.1] })], { ...FIRE, vessel: VESSEL }, 1, [{ is: 'boiled {it}', n: 1, share: 0.8, make: { from: 'it', shape: 'lump', props: { sticky: 0, brittle: 0.8, shine: 0.6 } } }], // what is thin in it goes into the air
    'It runs and makes small bubbles, and it smells strong. When it is cool again, it is not sticky. It is smooth, and it breaks when you press it.'),
  ...law('sticky stuff takes grains', ['cook', 'press'], [some('it', { sticky: [0.8], burns: [0.5], melts: [2, 2], grain: [0, 0.1] }, 2), some('grain', { grain: [0.6], dissolves: [0, 0.2], food: 0, wet: [0, 0.05] })], { ...FIRE, vessel: VESSEL }, 0.5, [{ is: '{it} with {grain.head}', n: 2, share: 1, make: { from: 'it', shape: 'lump', props: { grain: 0.2, clear: 0, brittle: 0.2 } } }],
    'It runs when it is warm, and it takes the grains into itself. When it is cool, it is one lump that is not so soft as before, and it still holds on to all that it touches.'),

  // ---- heat on what melts, and on what changes for ever
  ...steps( (h, fire) => law(`grains melt ${h}`, ['cook', 'burn'], [some('it', { melts: [h, h], grain: [0.3], burns: 0, food: 0 })], { ...fire, vessel: VESSEL }, 1.5, [{ is: 'melted {it}', n: 1, make: { from: 'it', shape: 'lump', props: { grain: 0, brittle: 0.8 } } }],
    'The grains sink into each other and run. When it is cool, they are one hard lump.')),
  ...steps( (h, fire) => law(`lump melts ${h}`, ['cook', 'burn'], [some('it', { melts: [h, h], grain: [0, 0.2], burns: 0, food: 0, wet: [0, 0.05] })], { ...fire, vessel: VESSEL }, 1.5, [{ is: '{it}', n: 1, make: { from: 'it', shape: 'lump', props: {} } }],
    'It gets soft and runs. When it is cool, it is hard again, and it has the form of what it lay in.')),
  ...law('wet earth in fire', ['burn', 'cook'], [some('it', { ...EARTH, fires: [2, 2] })], FIRE, 0.3, [],
    'It hisses. Then it breaks with a loud crack, and hot pieces fly out of the fire. There was still water in it.'),
  ...law('dry earth in fire', ['burn', 'cook'], [some('it', { ...DRY_EARTH, grain: [0, 0.29] })], FIRE, 5, [{ is: 'fired {it}', n: 1, share: 0.9, make: { from: 'it', same: true, shape: 'lump', hue: 'orange', props: { hard: 0.6, brittle: 0.7, fires: 0, dissolves: 0, holdsHeat: 0.7, rings: 0.4, dye: 0 } } }],
    'It glows dark red. When it is cool, it has another colour and it is hard. It sounds when you knock on it, and water does not make it soft.'),
  ...law('chalky stuff in great heat', ['burn', 'cook'], [some('it', LIMY)], { heat: [3, 5], water: false, ...AIR }, 8, [{ is: 'quicklime', n: 1, share: 0.56, make: { shape: 'lump', hue: 'white', props: { kg: 0.1, brittle: 0.7, bites: 0.9, dye: 0.3 } } }], // 44 of 100 parts go into the air
    'It has the same form as before, but it is much lighter, and very white. It feels dry and hot on a wet paw, and it bites.'),
  ...law('yellow earth in fire', ['burn', 'cook'], [some('it', { fires: [2, 2], grain: [0.3], dye: [0.5], hue: hue('yellow'), burns: 0, wet: [0, 0.05] })], FIRE, 1, [{ is: 'red earth', n: 1, share: 0.9, make: { shape: 'grain', hue: 'red', props: { kg: 0.25, grain: 0.8, dye: 0.9, heavy: 0.5 } } }],
    'The yellow goes out of it. First it is brown, and then it is red, and it stays red when it is cool.'),
  ...law('green stone in fire', ['burn', 'cook'], [some('it', { fires: [2, 2], hue: hue('green'), dye: [0.4], heavy: [0.5], burns: 0, wet: [0, 0.05] })], FIRE, 2, [{ is: 'burnt {it}', n: 1, share: 0.72, make: { from: 'it', shape: 'grain', hue: 'black', props: { fires: 0, brittle: 0.7, grain: 0.6, shine: 0, dye: 0.6 } } }], // it loses water and air, and the copper in it is black
    'It cracks and jumps in the heat. The green goes, and what is left is black and falls to grains.'),
  ...law('grains in fire', ['burn', 'cook'], [by('it', { grain: [0.3], melts: 0, fires: 0, burns: 0, food: 0, wet: [0, 0.05], dissolves: [0, 0.2], bites: [0, 0.4] })], { heat: [2, 4], water: false }, 0.5, [],
    'The grains get very hot, and they stay hot for a long time. Then they are cool, and they are as before.'),
  ...law('hot stone in water', ['throw', 'float'], [some('it', { hard: [0.7], brittle: [0.1, 0.4], burns: 0, tool: 0 })], { heat: [2, 5], water: true }, 0.5, [{ is: 'cracked {it}', n: 1, make: { from: 'it', shape: 'lump', props: { hard: 0.7, brittle: 0.7 } } }],
    'The water jumps and hisses, and white steam comes up. There is a crack. Fine lines go through the stone now, and small pieces come off.'),

  // ---- breaking and grinding
  // A stone that the heat cracked is no other stuff when it is small: it is what lies in every stream.
  ...law('blow breaks stone', ['hit'], [some('it', { brittle: [0.5], grain: [0, 0.29], hard: [0.65, 0.75], burns: 0 }), by('hammer', HAMMER)], { water: false }, 0.2, [{ is: 'gravel', n: 1, share: 1, make: { shape: 'grain', hue: 'grey', props: { kg: 0.8, grain: 0.5, heavy: 0.7, brittle: 0.3, holdsHeat: 0.5 } } }],
    'It breaks along the fine lines. Small stones with sharp corners lie there.'),
  ...law('stone grinds stone', ['rub', 'press'], [some('it', { brittle: [0.5], grain: [0, 0.29], hard: [0.65, 0.75], burns: 0 }), by('stone', HAMMER)], { water: false }, 2, [{ is: 'sand', n: 1, share: 1, make: { shape: 'grain', hue: 'yellow', props: { kg: 0.5, grain: 1, heavy: 0.5, holdsHeat: 0.5 } } }],
    'It is slow and loud work. Then there are only hard small grains.'),
  ...law('blow breaks', ['hit'], [some('it', { brittle: [0.5], grain: [0, 0.29], hard: [0, 0.64], burns: 0, food: 0 }), by('hammer', HAMMER)], { water: false }, 0.2, [{ is: 'broken {it}', n: 1, make: { from: 'it', shape: 'grain', props: { ...PIECES, grain: 0.5 } } }],
    'It breaks under the blow. Small pieces with sharp corners lie there.'),
  ...law('stone grinds', ['rub', 'press'], [some('it', { brittle: [0.5], grain: [0, 0.79], hard: [0, 0.64], sticky: 0, wet: [0, 0.05] }), by('stone', HAMMER)], { water: false }, 0.8, [{ is: 'ground {it}', n: 1, make: { from: 'it', shape: 'grain', props: { ...PIECES, grain: 0.95 } } }],
    'Under the stone it gets smaller and smaller. In the end it is fine dust that runs between your claws.'),
  ...law('grains make smooth', ['rub'], [some('it', { hard: [0.7], grain: [0, 0.1], shine: [0, 0.35], tool: 0 }), some('grain', { grain: [0.9], heavy: [0.4], dye: [0, 0.3], dissolves: 0 })], {}, 3, [{ is: 'smooth {it}', n: 1, make: { from: 'it', same: true, shape: 'lump', props: { shine: 0.5 } } }],
    'The grains scratch, and then the scratches get finer. Now it is smooth under your paw, and light lies on it.'),
  ...law('breath on dust', ['blow'], [some('it', { grain: [0.9], heavy: [0, 0.3], wet: [0, 0.05], food: 0 })], { water: false, heat: [0, 1] }, 0.05, [],
    'It flies up from your paw as a small cloud. The air takes it away, and nothing comes back.'),

  // ---- water
  ...law('water takes it in', ['float', 'press', 'rub'], [some('it', { dissolves: [0.8], wet: [0, 0.05], food: 0 })], IN_WATER, 0.3, [{ is: 'water with {it}', n: 1, make: { from: 'it', shape: 'drop', hue: 'clear', props: { wet: 1, grain: 0, brittle: 0, dissolves: 0, melts: 0, clear: 0.9 } } }],
    'It gets smaller in the water, and then you do not see it any more. The water is clear, and it has another taste.'),
  ...law('stream takes it away', ['float', 'press', 'rub'], [some('it', { dissolves: [0.8], wet: [0, 0.05], food: 0 })], STREAM, 0.1, [],
    'It gets smaller in the water, and then it is gone. The water runs on.'),
  ...law('water takes a part', ['float', 'press', 'rub'], [some('it', { dissolves: [0.1, 0.25], bites: [0.2], grain: [0.5], wet: [0, 0.05] }, 2)], IN_WATER, 2, [
    { is: 'lye', n: 1, share: 0.1, make: { shape: 'drop', hue: 'yellow', props: { kg: 0.004, wet: 1, bites: 0.6, clear: 0.7 } } }, // potash and water, so what the fire leaves of it is potash
    { is: 'washed {it}', n: 2, share: 0.85, make: { from: 'it', shape: 'grain', props: { dissolves: 0, bites: 0.05 } } },
  ], 'The grey dust sinks slowly. The water over it is clear and a little yellow, and it feels slippery on your paws.'),
  ...law('dry earth in water', ['float', 'press', 'rub'], [some('it', { fires: [2, 2], sticky: 0, wet: [0, 0.05], dissolves: [0.25, 0.35], bites: 0 })], { water: true, heat: [0, 1] }, 1, [{ is: 'wet {it}', n: 1, make: { from: 'it', shape: 'lump', props: { wet: 0.3, sticky: 0.8, brittle: 0, dissolves: 0 } } }],
    'Small bubbles come out of it, and it falls apart. You press it together, and it is soft and sticky.'),
  ...law('biting stone in water', ['float', 'press', 'rub', 'throw'], [some('it', { bites: [0.8], wet: [0, 0.05] })], { water: true }, 0.5, [{ is: 'slaked lime', n: 1, share: 1, make: { shape: 'lump', hue: 'white', props: { kg: 0.1, wet: 0.5, bites: 0.5, dye: 0.5, tight: 0.3 } } }],
    'It hisses and gets so hot that the water round it boils. It cracks and swells, and then it is a soft white mass.'),
  ...law('colour in water', ['float', 'press', 'rub'], [some('it', { grain: [0.7], dye: [0.5], dissolves: [0, 0.2], bites: [0, 0.2], wet: [0, 0.05], food: 0 })], IN_WATER, 0.2, [{ is: 'water with {it}', n: 1, make: { from: 'it', shape: 'drop', props: { ...NO_FUEL, wet: 0.9, grain: 0, brittle: 0, heavy: 0, fires: 0 } } }],
    'The water takes the colour. When it stands still, the colour sinks to the bottom, and when you move it, it comes up again.'),
  ...law('hot water takes colour', ['cook'], [some('it', { dye: [0.2, 0.49], burns: [0.3], sticky: [0, 0.1], food: 0, wet: [0, 0.5] })], { ...IN_WATER, heat: [2, 5] }, 1.5, [
    { is: '{it.hue} water', n: 1, share: 0.1, make: { shape: 'drop', dyed: 'it', props: { kg: 0.02, wet: 0.9, dye: 0.6 } } },
    { is: 'boiled {it}', n: 1, share: 0.85, make: { from: 'it', same: true, shape: 'sheet', props: { dye: 0, wet: 0.15 } } },
  ], 'The water boils, and slowly it gets a colour. What you put in is pale now, and soft.'),
  ...law('stones sink', ['float'], [by('it', { hard: [0.7], wet: [0, 0.05] })], { water: true, heat: [0, 1] }, 0.05, [],
    'It goes down at once and lies on the bottom. You take it out again. It is wet, and as before.'),
  ...law('grains in water', ['float', 'press'], [by('it', { grain: [0.3], dissolves: 0, bites: [0, 0.2], dye: [0, 0.3], fires: 0, burns: 0, food: 0, wet: [0, 0.05], sticky: 0 })], { water: true, heat: [0, 1] }, 0.1, [],
    'It sinks. While it is wet, it keeps the form that your paws give it. When it is dry, it falls apart again.'),

  // ---- mixing
  ...law('earth takes grains', ['press', 'rub'], [some('earth', PLAIN_EARTH, 2), some('grain', { ...LOOSE, dye: [0, 0.49] })], { heat: [0, 1] }, 0.6, [{ is: '{earth} with {grain.head}', n: 2, share: 1, make: { from: 'earth', shape: 'lump', props: { sticky: 0.7, grain: 0.2 } } }],
    'You press it again and again, until the grains are everywhere in it. It is not so sticky now, and it keeps its form better.'),
  ...law('earth takes fibres', ['press', 'rub'], [some('earth', PLAIN_EARTH, 2), some('fibre', { leafy: [0.3], soft: [0.5], long: [0, 0.3], flat: [0, 0.5], wet: [0, 0.05], food: 0 })], { heat: [0, 1] }, 0.8, [{ is: '{earth} with {fibre.head}', n: 2, share: 1, make: { from: 'earth', shape: 'lump', props: { sticky: 0.7, grain: 0.15 } } }],
    'The stalks go into the soft mass and hold it from inside. When you pull at it, it does not come apart so easily.'),
  ...law('earth takes colour', ['press', 'rub'], [some('earth', PLAIN_EARTH, 2), some('dye', { grain: [0.6], dye: [0.5], burns: 0, dissolves: [0, 0.2], bites: [0, 0.2], wet: [0, 0.05], hue: hue('red', 'yellow') })], { heat: [0, 1] }, 0.6, [{ is: '{dye.hue} {earth}', n: 2, share: 1, make: { from: 'earth', shape: 'lump', dyed: 'dye', props: { sticky: 0.7, grain: 0.15 } } }],
    'First there are lines of colour in it. You press it on and on, and then all of it has one colour.'),
  ...law('lime takes grains', ['press', 'rub'], [some('lime', { wet: [0.3, 0.5], bites: [0.4, 0.6], sticky: 0, grain: [0, 0.1], burns: 0 }), some('grain', { ...LOOSE, dye: [0, 0.3], bites: [0, 0.2] })], { heat: [0, 1] }, 0.6, [{ is: '{lime} with {grain.head}', n: 1, share: 1, make: { from: 'lime', shape: 'lump', props: { grain: 0.2, dye: 0.3, wet: 0.3 } } }],
    'The white mass goes round each grain. It is stiff, and it lies where you put it.'),

  // ---- colour that runs, on something soft and on something flat
  ...law('colour on soft stuff', ['press', 'rub', 'float', 'spread'], [some('it', { soft: [0.5], dye: [0, 0.05], food: 0, burns: [0.1], wet: [0, 0.05] }), some('dye', { ...STAIN, bites: [0, 0.2], salt: 0 })], { heat: [0, 1] }, 1, [{ is: '{dye.hue} {it}', n: 1, make: { from: 'it', same: true, shape: 'sheet', dyed: 'dye', props: { dye: 0.1 } } }],
    'The colour goes into it, deeper and deeper. Most of it stays there when you press the water out.'),
  ...law('colour on flat stuff', ['press', 'rub', 'spread'], [some('it', { flat: [0.7], dye: [0, 0.05], soft: [0, 0.49], food: 0, wet: [0, 0.05] }), some('dye', { ...STAIN, salt: 0 })], { heat: [0, 1], water: false }, 0.4, [{ is: '{dye.hue} {it}', n: 1, make: { from: 'it', same: true, shape: 'plate', dyed: 'dye', props: { dye: 0.1 } } }],
    'The colour lies on it, wet and strong. It dries and gets a little lighter. When you rub it, some of it comes off on your paw.'),

  // ---- food
  ...law('salt on food', ['rub', 'press', 'spread', 'dry', 'hang'], [some('it', { food: [5], keeps: [1, 60], drink: 0, salt: 0 }, 2), some('salt', { salt: [0.8], grain: [0.5] })], { ...COOL }, 0.5, [{ is: 'salted {it}', n: 2, make: { from: 'it', same: true, shape: 'lump', props: { keeps: 900, salt: 0.4 } } }],
    'Water comes out of it and runs away. It gets firm under your paw, and it does not smell so strong.'),
]
