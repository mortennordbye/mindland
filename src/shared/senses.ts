/**
 * What he hears, smells, tastes and feels on his skin. How strong each one is, is a function of the state and the time.
 * A new one is one line in SENSES: a key, how he gets it, its name in "You like ...", how strong it is from 0 to 1, and some ways to say it.
 */
import { BIRDS, birdAt, hogAt } from './animals.ts'
import { DAY, HOUR, hourOf, MINUTE } from './clock.ts'
import { belongs, inCave, laidAt, waterNear, type Pt } from './land.ts'
import { landmarksNear } from './landmarks.ts'
import { exposure, homeAt } from './made.ts'
import { amountAt, sourcesNear, type Material } from './nature.ts'
import { degreesAt, isLight, mist, rainAt, seasonOf, snowfall, sunAt, wind, yearAt, type Year } from './seasons.ts'
import { isDeed } from './speech.ts'
import { LOW, type State } from './state.ts'
import { chance } from './weather.ts'

/** What is there around him, worked out once for all senses. */
export type Air = {
  s: State; now: number; inside: boolean; house: boolean // inside: under a roof that he made. house: with a floor under him too
  fire: number; ash: number; soil: number // how far the next one is that burns, that went out today, and that he dug. Infinity without one
  ate: string // what he ate last
  light: boolean; hour: number; season: string; year: Year
  rain: number; snow: number; wind: number; warm: number; mist: number // now. warm: degrees
  laid?: string | undefined // what he laid into the ground under his feet
  damp: number // how much it rained in the last hours, while it does not rain now
  far(at: Pt): number
  /** Did this happen in the last minutes of his day? */
  just(t: number, minutes?: number): boolean
}
export type Sense = { key: string; by: 'sound' | 'smell' | 'skin' | 'mouth'; name: string; is: (a: Air) => number; say: string[] }

export function airOf(s: State, now: number): Air {
  const rain = rainAt(now, s), b = s.born, far = (at: Pt) => Math.hypot(at[0] - s.x, at[1] - s.z)
  let damp = 0
  const e = exposure(s.built, s.x, s.z), next = (a: Pt[]) => Math.min(Infinity, ...a.map(far)), at = (f: { x: number; z: number }): Pt => [f.x, f.z]
  if (rain < 0.05) for (let i = 1; i <= 6; i++) damp = Math.max(damp, rainAt(now - i * HOUR / 2, s) * (1 - i / 8))
  return {
    s, now, rain, damp, far, laid: laidAt(s.x, s.z), inside: (!!e.home && e.rain < 0.5) || inCave(s.x, s.z), house: e.home?.kind === 'house' && e.floor && e.rain < 0.5, light: isLight(now, s), hour: hourOf(now), season: seasonOf(now, s), year: yearAt(now, s),
    fire: next(s.fires.filter(f => f.until > now).map(at)), ash: next(s.fires.filter(f => f.until <= now && now - f.until < DAY).map(at)), soil: next(s.built.filter(o => o.what === 'garden bed' && o.left <= 0).map(at)),
    ate: s.events.findLast(o => isDeed('Ate ', o.text))?.text.slice(4) ?? '',
    snow: snowfall(now, s), wind: wind(now, s), warm: degreesAt(now, s), mist: mist(now, s),
    just: (t, minutes = 12) => t > b && t > s.slept && now - t >= 0 && now - t < minutes * MINUTE,
  }
}

const near = (d: number, reach: number) => Math.min(1, Math.max(0, 1.3 * (1 - d / reach)))
const out = (a: Air) => !a.inside
const bed = (a: Air) => a.s.built.find(b => (b.what === 'bed' || b.what === 'bed of leaves') && a.far([b.x, b.z]) < 1.5)?.what
/** How far something lies or grows that he could smell. */
const source = (a: Air, what: Material) => Math.min(Infinity, ...sourcesNear([a.s.x, a.s.z], 4).flatMap(o => (o.what === what && amountAt(o.id, a.s.taken, a.now, a.s) > 0 ? [a.far(o.at)] : [])))
/** Is it in his paws? */
const has = (a: Air, ...what: string[]) => what.some(k => a.s.carry[k])
const home = (a: Air) => homeAt(a.s.built, a.s.x, a.s.z)
/** Did he do this in the last minutes? */
const did = (a: Air, r: RegExp, minutes = 12) => { const e = a.s.events.findLast(e => isDeed(r, e.text)); return !!e && a.just(e.at, minutes) }
/** How far the next ford is: there the river is narrow and loud. */
const ford = (a: Air) => Math.min(Infinity, ...landmarksNear(a.s.x, a.s.z, 8).filter(l => l.name === 'ford').map(l => a.far(l.at)))
const bare = (a: Air) => a.year.snow < 0.3
const blooms = (a: Air) => a.s.rows.some(r => r && r.grown >= 1)
const sunny = (a: Air) => (a.rain || a.snow || a.mist > 0.2 ? 0 : sunAt(a.now, a.s).elevation)

const hollow = (a: Air) => inCave(a.s.x, a.s.z)
/** How much he is in one of the areas further out. */
const among = (a: Air, what: Parameters<typeof belongs>[0]) => (out(a) ? Math.min(1, 1.3 * belongs(what, a.s.x, a.s.z)) : 0)

export const SENSES: Sense[] = [
  { key: 'fire crackles', by: 'sound', name: 'the sound of the fire', is: a => near(a.fire, 6), say: ['The fire crackles.', 'A piece of wood cracks in the fire.', 'The fire hisses and snaps.', 'The flames make a low, soft noise.', 'A log falls over in the fire with a sigh.'] },
  { key: 'birds in the morning', by: 'sound', name: 'the birds in the morning', is: a => (a.light && a.hour < a.year.dawn + 3 && a.rain < 0.1 && bare(a) ? (a.inside ? 0.5 : 0.75) : 0), say: ['Many birds sing at once.', 'One bird begins to sing, and another one answers.', 'The trees are full of small voices.', 'A bird sings the same four notes again and again.', 'The birds are loud this morning.'] },
  { key: 'blackbird at dusk', by: 'sound', name: 'the song of the blackbird in the evening', is: a => (/spring|summer/.test(a.season) && a.hour > a.year.dusk - 2 && a.hour < a.year.dusk + 0.4 && a.rain < 0.1 ? 0.6 : 0), say: ['A blackbird sings slowly from high up.', 'A blackbird sings, stops, and sings again.', 'Somewhere above, a blackbird whistles its evening song.'] },
  { key: 'wings', by: 'sound', name: 'the sound of wings', is: a => (BIRDS.some((_, i) => { const b = birdAt(a.s, i, a.now); return !!b?.perch && a.far([b.x, b.z]) < 2.5 }) ? 0.45 : 0), say: ['Small claws scratch very near you.', 'There is a quick flutter close to your ear.', 'A bird chirps, very close.'] },
  { key: 'rain on the roof', by: 'sound', name: 'the sound of rain on the roof', is: a => (a.inside && !hollow(a) ? 1.2 * a.rain : 0), say: ['The rain drums on the roof.', 'Drops tap on the roof, first here, then there.', 'The rain on the roof is one long, even sound.', 'Water runs along the roof and drips by the door.', 'Up on the roof the rain gets louder and softer.'] },
  { key: 'rain on the leaves', by: 'sound', name: 'the sound of rain on the leaves', is: a => (out(a) ? a.rain : 0), say: ['The rain rustles in the leaves.', 'Drops patter all round you.', 'The rain whispers in the grass.', 'Big drops fall from the leaves, one by one.'] },
  { key: 'wind in the trees', by: 'sound', name: 'the wind in the trees', is: a => (a.wind > 0.45 ? a.wind * (a.inside ? 0.7 : 1) : 0), say: ['The wind goes through the trees like a long breath.', 'The big branches creak.', 'All the leaves talk at once, and then they stop.', 'The wind hums in the bare branches.'] },
  { key: 'running water', by: 'sound', name: 'the sound of running water', is: a => (out(a) ? near(ford(a), 5) : 0), say: ['The water gurgles along the bank.', 'The stream babbles, always the same and never the same.', 'Water slips past with a small, bright sound.'] },
  { key: 'pool at its edge', by: 'sound', name: 'the small sounds of the water', is: a => (out(a) && waterNear(a.s.x, a.s.z, 2) ? 0.42 : 0), say: ['The water licks at the bank.', 'Something plops in the water.', 'A tiny wave runs along the bank and is gone.', 'The water is so still that you hear a leaf land on it.'] },
  { key: 'leaves over you', by: 'sound', name: 'the rustling of your roof', is: a => (home(a)?.kind === 'shelter' && a.wind > 0.35 ? a.wind + 0.2 : 0), say: ['The leaves over you rustle.', 'A stick of your roof knocks softly on another one.', 'The wind lifts the edge of the cover and lets it go.'] },
  { key: 'crickets', by: 'sound', name: 'the crickets', is: a => (a.season === 'summer' && a.rain < 0.05 && a.warm > 11 && (a.hour > a.year.dusk - 2 || a.hour < 3) ? 0.6 : 0), say: ['The crickets sing in the grass.', 'A cricket stops when you move, and then goes on.', 'The whole meadow buzzes with crickets.'] },
  { key: 'owl', by: 'sound', name: 'the call of the owl', is: a => (!a.light && a.rain < 0.1 && chance(Math.floor(a.now / HOUR), 41) < 0.3 ? 0.65 : 0), say: ['Far away an owl calls.', 'An owl calls twice, and then it is quiet.', 'Something hoots in the dark behind the trees.'] },
  { key: 'silence of snow', by: 'sound', name: 'the quiet of the snow', is: a => (a.year.snow > 0.6 && a.wind < 0.3 && out(a) ? 0.6 : 0), say: ['The snow swallows every sound.', 'It is so quiet that you hear your own breath.', 'The snow creaks under your paws.'] },
  { key: 'hedgehog snuffles', by: 'sound', name: 'the snuffling of the hedgehog', is: a => { const h = hogAt(a.s.wild.hog, a.now); return /walk|sniff|eat/.test(h.does) ? near(a.far([h.x, h.z]), 4) : 0 }, say: ['Something small snuffles in the grass.', 'You hear tiny steps in the dry leaves.', 'There is a soft grunting and smacking close by.'] },
  { key: 'bees', by: 'sound', name: 'the humming of the bees', is: a => (a.year.flowers > 0.5 && a.light && a.rain < 0.05 && a.warm > 13 && out(a) ? Math.max(0.8 * among(a, 'wild meadow'), blooms(a) ? near(a.soil, 3) : 0) : 0), say: ['Bees hum from flower to flower.', 'A fat bumblebee buzzes past your nose.', 'The flowers hum with bees.'] },
  { key: 'woodpecker', by: 'sound', name: 'the knocking in the old trees', is: a => (a.light && a.rain < 0.1 && chance(Math.floor(a.now / HOUR), 47) < 0.5 ? 0.65 * among(a, 'old forest') : 0), say: ['Something knocks on wood, fast, and stops.', 'High up a bird hammers on a trunk.', 'The old trees creak a little.'] },
  { key: 'wind in the needles', by: 'sound', name: 'the wind in the needles', is: a => (a.wind > 0.2 ? (0.4 + 0.5 * a.wind) * among(a, 'pine slope') : 0), say: ['The needles hiss softly in the wind.', 'The wind in the dark trees sounds like water far away.', 'A cone falls and jumps over the roots.'] },
  { key: 'long grass', by: 'sound', name: 'the rustle of long grass', is: a => (bare(a) ? (0.38 + 0.4 * a.wind) * among(a, 'wild meadow') : 0), say: ['The long grass rustles all round you.', 'Dry seeds rattle in the grass.', 'The grass whispers and closes again behind you.'] },
  { key: 'drops in the rock', by: 'sound', name: 'the drops in the hollow rock', is: a => (hollow(a) ? 0.5 + 0.4 * a.rain : 0), say: ['A drop falls somewhere behind you, and the rock answers.', 'Your breath sounds large in here.', 'It is quiet between the stones, and every step comes back.'] },

  { key: 'smoke', by: 'smell', name: 'the smell of smoke', is: a => near(a.fire, 5), say: ['It smells of smoke.', 'The smoke turns to you and stings a little in your nose.', 'Your fur smells of wood smoke.', 'The smoke smells sweet, of old branches.'] },
  { key: 'cold ash', by: 'smell', name: 'the smell of cold ash', is: a => (a.fire > 5 ? near(a.ash, 3) * 0.6 : 0), say: ['It smells of cold ash.', 'The fireplace smells of yesterday.', 'There is a thin smell of burnt wood.'] },
  { key: 'wet soil', by: 'smell', name: 'the smell of rain', is: a => (out(a) && bare(a) ? Math.max(a.damp, a.s.rows.some(r => r && r.wet > 0.97) ? near(a.soil, 3) * 0.7 : 0, a.rain > 0 && a.rain < 0.5 ? 0.6 : 0) : 0), say: ['It smells of wet soil.', 'The ground smells dark and fresh.', 'The rain has woken all the smells of the ground.', 'There is a smell of wet stone and grass.'] },
  { key: 'flowers', by: 'smell', name: 'the smell of the meadow', is: a => (out(a) && a.year.flowers > 0.4 ? among(a, 'wild meadow') * a.year.flowers : 0), say: ['The meadow smells of honey.', 'A sweet smell comes from the flowers, and goes again.', 'It smells of clover and warm grass.'] },
  { key: 'own flowers', by: 'smell', name: 'the smell of your own flowers', is: a => (blooms(a) ? near(a.soil, 3) : 0), say: ['The flowers that you planted smell sweet.', 'Your own flowers have a smell now, light and green.', 'You smell your flowers before you look at them.'] },
  { key: 'dry wood', by: 'smell', name: 'the smell of the house', is: a => (a.house ? 0.5 : 0), say: ['The house smells of dry wood.', 'Inside it smells of bark and of smoke.', 'The house has its own smell, a bit of wood and a bit of you.'] },
  { key: 'fallen fruit', by: 'smell', name: 'the smell of the fallen fruit', is: a => (out(a) && bare(a) ? 0.8 * near(source(a, 'fruit'), 3) : 0), say: ['It smells of ripe fruit.', 'The fruit in the grass smells sweet and a little sour.', 'A heavy, sweet smell comes from the grass.'] },
  { key: 'fresh leaves', by: 'smell', name: 'the smell of the leaves in your shelter', is: a => (home(a)?.kind === 'shelter' ? 0.6 : 0), say: ['It smells of the forest in here.', 'The shelter smells green, and a little of you.', 'Under the leaves the air is still and smells of the forest.'] },
  { key: 'resin', by: 'smell', name: 'the smell of resin', is: a => (has(a, 'resin') || source(a, 'resin') < 1.5 ? 0.75 : 0), say: ['Your paws smell of resin.', 'There is a sharp, sweet smell, like the inside of a tree.', 'The smell of the resin stays in your nose.'] },
  { key: 'cut wood', by: 'smell', name: 'the smell of fresh wood', is: a => (did(a, /^(Cut (branches|down|at a tree)|Took bark|Made .*(board|digging))/) ? 0.9 : 0), say: ['The cut wood smells sweet and wet.', 'Small chips of wood lie on your feet and smell fresh.', 'The inside of the tree smells like nothing else.'] },
  { key: 'herbs', by: 'smell', name: 'the smell of herbs', is: a => (has(a, 'herbs') ? 0.7 : 0.7 * near(source(a, 'herbs'), 2)), say: ['Something here smells fresh and sharp.', 'The herbs smell strong when you touch them.', 'A green, bitter smell stays on your paws.'] },
  { key: 'roasting food', by: 'smell', name: 'the smell of food over the fire', is: a => (did(a, /^Cooked/) ? 1 : 0), say: ['It smells of hot food, and your mouth gets wet.', 'The smell of the food goes all the way round the fire.', 'Fat hisses in the fire, and it smells very good.'] },
  { key: 'bad food', by: 'smell', name: 'the smell of bad food', is: a => (a.s.heaps.some(h => a.far([h.x, h.z]) < 2 && Object.entries(h.has).some(([k, b]) => b.old > 0.75 && /fish|berries|mushroom|fruit/.test(k))) ? 0.8 : 0), say: ['Something here smells sour.', 'There is a smell of old food.', 'A few flies buzz over what lies here.'] },
  { key: 'old leaves', by: 'smell', name: 'the smell of old leaves', is: a => (out(a) && a.year.fall > 0.5 && bare(a) ? 0.55 : 0), say: ['It smells of old leaves and mushrooms.', 'The air smells brown, of leaves and earth.', 'The wet leaves smell a little like tea.'] },
  { key: 'snow in the air', by: 'smell', name: 'the smell of snow', is: a => (out(a) ? Math.max(a.snow, a.year.snow > 0.6 ? 0.4 : 0) : 0), say: ['The air smells of snow, clean and sharp.', 'The cold has a smell, like iron.', 'There is almost no smell at all, only cold.'] },
  { key: 'night air', by: 'smell', name: 'the smell of the night', is: a => (out(a) && !a.light && a.rain === 0 && bare(a) ? 0.42 : 0), say: ['The night smells of moss.', 'The dark air smells cool and green.', 'Now that it is dark, the grass smells stronger.'] },
  { key: 'forest floor', by: 'smell', name: 'the smell of moss and old wood', is: a => (bare(a) ? (0.5 + 0.3 * a.damp) * among(a, 'old forest') : 0), say: ['It smells of moss and old wood.', 'The ground smells dark and sweet, of rotten leaves.', 'A mushroom is near, the air smells of it.'] },
  { key: 'pines', by: 'smell', name: 'the smell of the pines', is: a => (a.warm < 0 ? 0.35 : 0.6) * among(a, 'pine slope'), say: ['The air is sharp with resin.', 'It smells of needles, clean and bitter.', 'Something sticky and sweet is in the air, from the bark.'] },
  { key: 'berries in the sun', by: 'smell', name: 'the smell of berries', is: a => (a.season === 'summer' ? 0.65 * among(a, 'berry slope') : 0), say: ['It smells of warm berries.', 'The bushes smell sweet, and a little sour.', 'The air here tastes red.'] },
  { key: 'wet clay', by: 'smell', name: 'the smell of wet clay', is: a => (bare(a) ? 0.5 * among(a, 'clay bank') : 0), say: ['It smells of cold, wet clay.', 'The bank smells heavy, like earth after rain.', 'Reeds and mud, that is what the air smells of.'] },

  { key: 'cold grass', by: 'skin', name: 'cold grass under your paws', is: a => (out(a) && !a.laid && bare(a) && a.rain === 0 && a.warm < 10 && a.hour < 10 ? 0.6 : 0), say: ['The grass is cold under your paws.', 'Dew wets your feet.', 'The grass is stiff and cold this early.', 'Cold drops run off the grass onto your toes.'] },
  { key: 'mud', by: 'skin', name: 'mud between your toes', is: a => (out(a) && !a.laid && bare(a) && Math.max(a.damp, a.rain) > 0.3 && (a.soil < 2.5 || !!waterNear(a.s.x, a.s.z, 1.5)) ? 0.7 : 0), say: ['Mud comes up between your toes.', 'The ground is soft and sticky, and your feet sink in.', 'The mud holds your foot for a moment before it lets go.'] },
  { key: 'clay on the paws', by: 'skin', name: 'clay on your paws', is: a => (has(a, 'clay', 'soft pot') ? 0.8 : 0), say: ['The clay is cold and smooth on your paws.', 'The clay dries on your paws, and the skin gets tight.', 'Your paws leave their marks in the clay.'] },
  { key: 'rough wood', by: 'skin', name: 'rough wood in your paws', is: a => (has(a, 'log', 'pole') || (did(a, /^(Worked on|Built)/, 8) && has(a, 'stick', 'board')) ? 0.55 : 0), say: ['The bark is rough on your paws.', 'Small sharp bits of wood prick your paw, and they fall off when you rub it.', 'Your arms are heavy, and your paws are warm from the work.'] },
  { key: 'hard ground', by: 'skin', name: 'the hard ground', is: a => (a.just(a.s.woke, 25) && !bed(a) ? 0.9 : 0), say: ['Your side hurts where you lay on the ground.', 'The cold of the ground has gone into your bones.', 'The grass has pressed its lines into your cheek.'] },
  { key: 'dry under a roof', by: 'skin', name: 'being dry while it rains', is: a => (a.inside && a.rain > 0.2 && a.s.body.wet < 0.2 ? 0.85 : 0), say: ['It rains, and your fur stays dry.', 'The drops fall one step away from you, and none of them reaches you.', 'Outside everything is wet, and here it is not.'] },
  { key: 'drip on the neck', by: 'skin', name: 'drops through the roof', is: a => (!!home(a) && !a.inside && a.rain > 0.15 ? 0.85 : 0), say: ['A drop comes through and runs down your neck.', 'It drips on you from between the wood.', 'Here it rains a little less than outside, and it finds you anyway.'] },
  { key: 'soft snow', by: 'skin', name: 'soft snow', is: a => (out(a) && a.year.snow > 0.5 ? 0.6 : 0), say: ['The snow is soft and gives way under you.', 'Snow sticks to the fur of your legs.', 'Your paws burn a little from the cold snow.'] },
  { key: 'sun on the fur', by: 'skin', name: 'the sun on your back', is: a => (out(a) && a.warm > 11 && sunny(a) > 22 ? Math.min(0.75, 0.35 + a.warm / 60) : 0), say: ['The sun is warm on your back.', 'Your dark fur gets hot in the sun.', 'The sun lies on your face, red through your eyelids.'] },
  { key: 'heat of the fire', by: 'skin', name: 'the heat of the fire', is: a => near(a.fire, 2.6), say: ['Your face is hot from the fire, and your back is cool.', 'The heat of the fire goes deep into your fur.', 'A spark lands by your foot and goes out.', 'Your nose gets dry and warm from the fire.'] },
  { key: 'wind in the fur', by: 'skin', name: 'the wind in your fur', is: a => (out(a) && a.wind > 0.5 ? a.wind : 0), say: ['The wind blows your fur the wrong way.', 'The wind pulls at your ears.', 'A gust pushes you from the side.'] },
  { key: 'rain on the nose', by: 'skin', name: 'rain on your nose', is: a => (out(a) ? 0.9 * a.rain : 0), say: ['A cold drop hits your nose.', 'The rain runs down behind your ears.', 'Drops hang in your whiskers.', 'The rain finds its way through your fur to the skin.'] },
  { key: 'wet fur', by: 'skin', name: 'wet fur', is: a => (a.s.body.wet > 0.4 && a.rain < 0.1 ? a.s.body.wet * 0.8 : 0), say: ['Your wet fur is heavy.', 'Water drips from your tail.', 'Your fur stands up in wet points.'] },
  { key: 'mist on the face', by: 'skin', name: 'the mist on your face', is: a => (out(a) ? a.mist : 0), say: ['The mist lies cool on your face.', 'Tiny drops of mist sit in your fur.', 'You breathe the mist in, and it is cold and wet.'] },
  { key: 'clean fur', by: 'skin', name: 'the feeling after a wash', is: a => (a.just(a.s.washed) ? 0.95 : 0), say: ['Your clean fur tickles as it dries.', 'Your skin prickles from the cold water.', 'Your fur feels light and soft after the wash.'] },
  { key: 'warm bed', by: 'skin', name: 'the warm bed', is: a => (a.just(a.s.woke, 25) && bed(a) ? 0.9 : 0), say: ['The bed is still warm where you lay.', 'A dry leaf hangs in the fur of your cheek.', 'Your legs are heavy and soft from sleep.'] },
  { key: 'wooden floor', by: 'skin', name: 'the wooden floor', is: a => (a.house && home(a)?.parts.some(p => p.what === 'floor' && !/clay|stone/.test(Object.values(p.mix)[0]?.of ?? '')) ? 0.38 : 0), say: ['The wood is smooth under your paws.', 'The floor is dry and a little rough.', 'The floor gives way a little when you step on it.'] },
  { key: 'rough stone', by: 'skin', name: 'rough stone under your paws', is: a => (bare(a) ? 0.5 * among(a, 'stone hill') : 0), say: ['The stone is rough under your paws.', 'Small stones roll away under your feet.', 'The rock still holds the warmth or the cold of hours ago.'] },

  { key: 'ripe fruit', by: 'mouth', name: 'the taste of ripe fruit', is: a => (/fruit/.test(a.ate) && a.just(a.s.ate) ? 1 : 0), say: ['The fruit is sweet, and the juice runs down your chin.', 'The taste of the fruit stays on your tongue, sweet and then a little sour.', 'This fruit is soft and very ripe.', 'A small seed sticks between your teeth.', 'The skin of the fruit is bitter, and the inside is like honey.'] },
  { key: 'sour berries', by: 'mouth', name: 'the taste of berries', is: a => (/berr/.test(a.ate) && a.just(a.s.ate) ? 1 : 0), say: ['The berries burst between your teeth, sweet and very sour.', 'Your tongue is dark from the berries.', 'One berry was bitter, and the next one was like honey.'] },
  { key: 'raw roots', by: 'mouth', name: 'the taste of raw roots', is: a => (/^roots?$|^(?!cooked).*roots/.test(a.ate) && a.just(a.s.ate) ? 0.95 : 0), say: ['The root tastes of earth, and it cracks between your teeth.', 'There is sand on your tongue.', 'The root is hard, and it gets a little sweet when you chew for long.'] },
  { key: 'nuts', by: 'mouth', name: 'the taste of nuts', is: a => (/nuts/.test(a.ate) && a.just(a.s.ate) ? 0.95 : 0), say: ['The nuts are fat and taste of wood and butter.', 'A piece of shell pricks your tongue.', 'You chew for long, and it gets sweeter.'] },
  { key: 'raw fish', by: 'mouth', name: 'the taste of raw fish', is: a => (/^fish$/.test(a.ate) && a.just(a.s.ate) ? 1 : 0), say: ['The fish is cold and tastes of mud and water.', 'Scales stick to your lips.', 'A thin bone pricks you in the mouth.'] },
  { key: 'warm food', by: 'mouth', name: 'warm food', is: a => (/cooked|soup|stew|tea|compote/.test(a.ate) && a.just(a.s.ate) ? 1 : 0), say: ['The food is hot, and the warmth goes down into your belly.', 'It tastes of smoke, and it is soft.', 'You burn your tongue a little, and you do not mind.', 'Steam goes up into your nose, and it smells rich.'] },
  { key: 'mushrooms', by: 'mouth', name: 'the taste of mushrooms', is: a => (/^mushrooms?$/.test(a.ate) && a.just(a.s.ate) ? 0.95 : 0), say: ['The mushroom squeaks between your teeth.', 'It tastes like the ground under old trees.'] },
  { key: 'cold water', by: 'mouth', name: 'the taste of cold water', is: a => (a.just(a.s.drank) ? 0.95 : 0), say: ['The water is cold in your throat.', 'The water tastes a little of stone.', 'The water tastes of leaves.', 'Your chin drips, and your teeth hurt a little from the cold.'] },
  { key: 'snow on the tongue', by: 'mouth', name: 'snow on your tongue', is: a => (out(a) && a.snow > 0.3 ? 0.55 : 0), say: ['A snowflake lands on your lip and is gone.', 'The snow tastes of nothing, and it is cold.'] },
]

/** Everything he could sense now, with how strong it is. */
export const sensed = (s: State, now: number): { sense: Sense; strong: number }[] => {
  const a = airOf(s, now)
  return SENSES.map(sense => ({ sense, strong: Math.min(1, sense.is(a)) })).filter(x => x.strong > 0.33)
}

/** What he needs besides food and warmth. */
export type Heart = 'calm' | 'company' | 'fun' | 'purpose'
/** How it feels when there is little of it, when there is almost nothing, and when it is over. Only what he feels: what helps against it he finds out himself. */
const HEART: Record<Heart, { low: string[]; deep: string[]; over: string }> = {
  calm: { low: ['You are stressed. Your jaw is tight, and small sounds make you jump.', 'You are stressed. Your shoulders are up at your ears, and your breath is short.', 'You are stressed. There is a knot in your belly, and it does not let go.'], deep: ['You are very stressed. Everything is too loud and too close.', 'You are very stressed. Your whole body is hard like wood, and your heart beats fast.'], over: 'The knot in your belly has let go. Your breath is slow again.' },
  company: { low: ['You are lonely. The quiet around you feels large.', 'You are lonely. Your ears listen for a voice.', 'You are lonely. What you see, you see alone.'], deep: ['You are very lonely. It aches in your chest.', 'You are very lonely. It feels heavy that there is nobody to show anything to.'], over: 'It does not ache in you any more to be alone.' },
  fun: { low: ['You are bored. Your eyes find nothing to stay on.', 'You are bored. The time is slow, and your paws want something between them.', 'You are bored. Your tail twitches, and your thoughts are flat.'], deep: ['You are very bored. It itches under your fur.', 'You are very bored. Your whole body is restless, and to sit still does not help.'], over: 'You are not bored any more. Your eyes and ears are awake.' },
  purpose: { low: ['You have made nothing for some time. Your paws feel empty.', 'You have made nothing for some time. You miss the feeling of a thing that is done.'], deep: ['For a long time nothing has come out of your paws, and you feel small.', 'For a long time you have made nothing. It gnaws at you.'], over: 'Your paws have done something, and you feel larger than before.' },
}
/** What he feels inside now, in other words each hour, so that it stays with him like hunger does. was: what he was low on before. */
export function inside(n: Record<Heart, number>, fear: number, was: Heart[], hour: number): { lines: string[]; low: Heart[] } {
  const lines: string[] = [], low: Heart[] = []
  for (const k of Object.keys(HEART) as Heart[]) {
    const v = n[k], { low: some, deep, over } = HEART[k], is = v < 12 ? deep : some
    if (v < LOW || (was.includes(k) && v < LOW + 10)) { low.push(k); if (v < LOW && !(k === 'calm' && fear >= 38)) lines.push(is[hour % is.length]!) } else if (was.includes(k)) lines.push(over)
  }
  return { lines, low }
}
