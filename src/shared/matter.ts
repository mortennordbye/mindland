/** Kinds of stuff that the fixed table does not have: what they are like, their words, and the table of one world. */
import type { Stuff } from './craft.ts'

/** Properties that the fixed table does not have. Each from 0 to 1 where nothing else is said. Closed list: a new one is a change of the code. */
export type More = {
  clear?: number      // light goes through it
  shine?: number      // it throws light back
  dye?: number        // it leaves its colour on other things
  hue?: Hue           // which colour
  brittle?: number    // it breaks and does not bend
  grain?: number      // loose and fine, like sand
  wet?: number        // it runs, like water or oil
  melts?: Heat        // from this heat it runs. Not there: it never does in a fire
  fires?: Heat        // from this heat it changes for ever, like clay
  holdsHeat?: number  // a wall of it keeps a fire hot
  conducts?: number   // what flows through a wire goes through it
  pulls?: number      // it pulls iron
  springy?: number    // it comes back when it was bent
  rings?: number      // it sounds when it is hit
  dissolves?: number  // it goes away in water
  bites?: number      // it eats into other things, like lye
  salt?: number       // it keeps food
  glows?: number      // it gives light by itself
}
export const HUES = ['white', 'grey', 'black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'clear'] as const
export type Hue = (typeof HUES)[number]
/** How hot. 0 cold, 1 warm like the sun on a stone, 2 an open fire, 3 a fire with walls round it, 4 a fire with walls and blown air, 5 hotter than any fire of wood. */
export type Heat = 0 | 1 | 2 | 3 | 4 | 5
export type Prop = Exclude<keyof Stuff, 'one' | 'many'> | keyof More
/** The numbers among them, and the most that each can be. Used by every check. */
export const LIMITS: Record<string, [least: number, most: number]> = {}

export const SHAPES = ['lump', 'grain', 'rod', 'sheet', 'block', 'vessel', 'thread', 'drop', 'ring', 'plate'] as const
export type ShapeBase = (typeof SHAPES)[number]

/**
 * One kind of stuff that the fixed table does not have. id: "~" and a number in base 36, so no word of his is ever an id.
 * is: what it really is, in plain lower-case English ("glass", "quicklime"). He and the window never get it.
 * depth: 0 for raw nature, else one more than the deepest kind that it was made of. of: the kinds that it was made of, the first time.
 * named: his own name for it. Until then "one" and "many" are words from its properties.
 */
export type Kind = Stuff & More & { id: string; is: string; shape: ShapeBase; depth: number; of: string[]; law?: string; at: number; named?: string }
export type MatterFile = { v: 1; next: number; kinds: Kind[] }

/** The key in STUFF for the fixed kinds is their name. is of a fixed kind: its key, with the few exceptions in IS ("flint", "clay"). */
export const isOf: (key: string) => string = () => { throw new Error('not built yet') }
export const depthOf: (key: string) => number = () => { throw new Error('not built yet') } // 0 for a key of the fixed table that is in MATERIALS, 1 for its made stuff
/** Words for a kind that has no name yet, from its properties only: "hard clear lump", "fine white grains". No digits. Always the same for the same properties. They are no sentence: mayReachHim() is asked about them inside one, "You see a hard clear lump." */
export function wordsOf(k: Stuff & More & { shape: ShapeBase }): { one: string; many: string } { throw new Error('not built yet') }
/** What he sees when he looks at it closely. One or two sentences. */
export function lookOf(k: Kind): string { throw new Error('not built yet') }
/** Brings a kind inside the limits, or says why it cannot be. Never throws. */
export function checked(k: Partial<Kind>): Kind | string { throw new Error('not built yet') }
export const MOST_KINDS = 5000
/** The whole table of one world. Pure: no disk. */
export class Matter {
  constructor(f?: MatterFile) { throw new Error('not built yet') }
  get file(): MatterFile { throw new Error('not built yet') }
  get size(): number { throw new Error('not built yet') }
  byId(id: string): Kind | undefined { throw new Error('not built yet') }
  byIs(is: string): Kind | undefined { throw new Error('not built yet') } // the fixed table counts too: byIs('clay') gives a Kind made from STUFF.clay with id 'clay'
  /** A new kind, or the one that is there with the same "is". at: now. */
  add(k: Omit<Kind, 'id' | 'at' | 'one' | 'many'> & Partial<Pick<Kind, 'one' | 'many'>>, now: number): Kind { throw new Error('not built yet') }
  name(id: string, name: string): void { throw new Error('not built yet') }
  /** Puts every kind into STUFF with nameStuff. */
  open(): void { throw new Error('not built yet') }
  close(): void { throw new Error('not built yet') }
}
