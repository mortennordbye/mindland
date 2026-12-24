/**
 * What the places with a story look like to him, what lies in them, and when smoke and footprints are there. Facts of the moment, for his eyes and for a window.
 * Where the places are is in stories.ts. Nobody is ever there, and no text says who was.
 */
import { DAY, dayOf, hourOf } from './clock.ts'
import { chance } from './weather.ts'
import { mist, rainAt, yearAt, type Since } from './seasons.ts'
import type { Old, Side, Story } from './stories.ts'
import type { COLOURS, Stroke } from './state.ts'

/** What he did with these places. It is a part of what he knows (Seen), and all of it may be missing. */
export type Olden = {
  met: Record<string, number> // the place, and when he first stood there
  did: Record<string, number> // how far he opened it, emptied it or moved something, by the place and what it was
  marks?: Record<string, Mark[]> // what he put on a rock or on the wall of a cave
  flowers?: { x: number; z: number; colour: Flower; at: number }[]
  told?: Record<string, number> // when he last noticed smoke, footprints or feathers
}
export type Mark = { at: number; paw: Paint } | { at: number; strokes: Stroke[]; hand?: number }
export const PAINT = { charcoal: '#26211d', clay: '#a8543a', 'berry colour': '#6b2a4a' } as const
export type Paint = keyof typeof PAINT
export const FLOWERS = ['blue', 'red', 'yellow', 'white', 'purple', 'orange'] as const satisfies readonly (keyof typeof COLOURS)[]
export type Flower = (typeof FLOWERS)[number]
export const GROWS = 6 * DAY, MOST_FLOWERS = 12, MOST_MARKS = 8, MOST_PICTURES = 3 // so long until the flowers stand, and so much of all this stays

export const SIGNS = ['bird', 'fish', 'sun', 'moon', 'leaf', 'snail'] as const
export type Sign = (typeof SIGNS)[number]
export const PRIZES = ['knife', 'pot', 'bag', 'picture', 'cloth', 'flute'] as const
export type Prize = (typeof PRIZES)[number]

/** Small things from these places. They are things for the paw, with ids "old:what:square:more". */
export const oldId = (what: string, square: string, more = '') => `old:${what}:${square}${more && `:${more}`}`
export const isOld = (id: string) => id.startsWith('old:')
export function partsOfId(id: string) { const [, what = '', square = '', more = ''] = id.split(':'); return { what, square, more } }
const PICTURES = ['a small house with one tree, and hills behind it', 'a white horse on a green hill', 'a table with bread and a blue cup on it', 'the sea with one sail on it', 'three birds in the snow', 'an old woman who laughs']
const num = (square: string) => { const [a = 0, b = 0] = square.split(',').map(Number); return a * 31 + b * 17 }
const of = <T>(list: readonly T[], n: number): T => list[((n % list.length) + list.length) % list.length]!
/** Which flower, or which picture, it is in this square. */
export const flowerOf = (square: string): Flower => of(FLOWERS, num(square))
export const pictureOf = (square: string) => ((num(square) % PICTURES.length) + PICTURES.length) % PICTURES.length
export const nameOf = (id: string): string => {
  const { what, more } = partsOfId(id)
  return what === 'key' ? `iron key with a ${more}` : what === 'plate' ? `piece of a plate with ${['a picture', 'a sky', 'a cross'][Number(more)]}` : { bag: 'small bag of seeds', picture: 'small picture', cloth: 'warm cloth', flute: 'wooden flute', button: 'shiny button', glass: 'piece of green glass', bead: 'red bead' }[what] ?? what
}
/** What he sees of a small thing from close by. A piece of a plate needs its story: see plateText. */
export function textOfOld(id: string): string {
  const { what, square, more } = partsOfId(id)
  switch (what) {
    case 'key': return `A heavy key of dark iron. A ${more} is scratched into its round end.`
    case 'plate': return 'A piece of a broken plate. Its edges are sharp, and blue lines are on it.'
    case 'bag': return 'A small bag of grey cloth, bound with a thread. It is full of dry seeds. You do not know them.'
    case 'picture': return `A small picture in a frame of wood. It shows ${PICTURES[pictureOf(square)]}.`
    case 'cloth': return 'A thick cloth of red and brown wool. It is dry and soft, and it smells of smoke.'
    case 'flute': return 'A flute of dark wood with a row of small holes. The end is worn smooth.'
    case 'button': return 'A round shiny button. You see a small bent face in it.'
    case 'glass': return 'A piece of green glass with round edges.'
    case 'bead': return 'A small red bead with a hole through it.'
  }
  return ''
}

const SMALL: Record<string, string> = {
  'old boat': 'a small boat', 'standing stones': 'tall stones in a circle', 'old stump': 'a stump with something stuck in it', 'old fireplace': 'stones round a small fire', 'hollow tree': 'a thick tree with a black hole in it', 'broken cart': 'a cart with one wheel', 'old well': 'a round wall with a stone on top',
}
const SUN: Record<Side, string> = { sunrise: 'a yellow sun that comes up out of a line, with small birds over it', sunset: 'a red sun that goes down into a line, with an owl beside it', midday: 'a white sun that stands high, with short rays all round', night: 'no sun, only stars and a thin moon' }
export const drawnAs = (id: string) => SMALL[id.split(':')[1]!] ?? 'a place'
export const sunOf = (side: Side) => SUN[side]
export const plateText = (story: Story, piece: number): string => `A piece of a broken plate. Its edges are sharp. ${piece === 0 ? `${upper(drawnAs(story.shows!))} ${/stones/.test(drawnAs(story.shows!)) ? 'are' : 'is'} painted on it in blue.` : piece === 1 ? `This is painted on it: ${SUN[story.side]}.` : 'A small heap of earth is painted on it, with a cross on top.'}`
export const upper = (t: string) => t[0]!.toUpperCase() + t.slice(1)

const MOTIFS = ['a deer with large horns', 'a row of fish', 'many small paws', 'a round sun', 'long lines like water', 'three birds', 'a snake that lies in a circle', 'a tree with fruit on it', 'a boat', 'a fire with somebody small on each side'] as const
/** The old drawings on the wall of a cave: three of them, by its number. */
export const motifsOf = (n: number): number[] => { const a = Math.floor(n * 9973); return [a % 10, (a + 3 + (a % 3)) % 10, (a + 7) % 10] }
export const motifWords = (n: number) => { const [a, b, c] = motifsOf(n).map(i => MOTIFS[i]!); return `${a}, ${b} and ${c}` }

/** What stands there, from further away and from close by. Not what is hidden in it, and not what he changed. */
export const FAR: Record<string, string> = {
  'old boat': 'A boat lies there on its side, grey and half in the sand.', 'standing stones': 'Tall stones stand there in a circle, higher than you.', 'old stump': 'A thick old stump stands there. Something dark sticks in its top.',
  'old fireplace': 'Black stones lie there in a circle, with two flat ones beside them.', 'hollow tree': 'A very thick old tree stands there. It has almost no branches, and a black hole is in its side.', 'broken cart': 'A cart of grey wood stands there, crooked, with one wheel.',
  'old well': 'A low round wall of stones is there, with a large flat stone on top.', 'painted rock': 'A smooth rock stands there. Red and black lines are on it.', 'wooden chest': 'A box of dark wood with iron on its corners stands there, half in the grass.',
  'marked stone': 'A flat stone lies there. Something is cut into its top.', 'stone pile': 'Stones lie there in a pile, one on the other. No stone falls like that.', 'low mound': 'The ground is a little higher there, and the grass on it is short.',
  'small den': 'There is a dark hole between roots, as wide as your head.', 'grass hollow': 'The grass is pressed down there in a circle.', 'marked tree': 'Three old cuts are in the bark of the tree.',
}

const bell = (x: number, a: number, b: number, c: number) => Math.max(0, x < b ? (x - a) / (b - a) : (c - x) / (c - b))
const day = (now: number) => dayOf(now), about = (o: Pick<Old, 'n'>) => Math.floor(o.n * 1e6)
/** On some mornings thin smoke goes up from an old fireplace far away. Nobody is there when he comes: it gets less while he comes near. 0 to 1. */
export function smokeAt(o: Pick<Old, 'n'>, now: number, life: Since, metres = Infinity): number {
  if (chance(day(now) * 7 + (about(o) % 9973), 131) > 0.17 || rainAt(now, life) > 0.1) return 0
  const dawn = yearAt(now, life).dawn
  return Math.min(1, 1.8 * bell(hourOf(now), dawn - 0.8, dawn + 0.8, dawn + 3.2)) * Math.min(1, Math.max(0, (metres - 30) / 25))
}
/** Is the ash of this morning still warm? */
export const warmAsh = (o: Pick<Old, 'n'>, now: number, life: Since) => { const h = hourOf(now), dawn = yearAt(now, life).dawn; return h > dawn - 0.5 && h < dawn + 7 && smokeAt(o, now - (h - dawn - 0.8) * (DAY / 24), life) > 0 }
/** Footprints are there to see in snow, after rain, in mist and in the dew of the early morning. Later the ground is dry and shows nothing. */
export function printsAt(now: number, life: Since): number {
  const y = yearAt(now, life), h = hourOf(now)
  if (y.snow > 0.3) return 1
  let wet = 0
  for (let i = 1; i <= 8; i++) wet = Math.max(wet, rainAt(now - (i * DAY) / 24, life) * (1.2 - i / 8))
  return Math.min(1, Math.max(1.6 * bell(h, y.dawn - 1.5, y.dawn + 0.5, y.dawn + 3.5), wet > 0.1 ? 0.9 : 0, mist(now, life) > 0.3 ? 0.8 : 0)) * (rainAt(now, life) > 0.5 ? 0.3 : 1)
}
/** How far the flowers that he planted have come, 0 to 1. */
export const flowersUp = (f: { at: number }, now: number) => Math.min(1, Math.max(0, (now - f.at) / GROWS))
