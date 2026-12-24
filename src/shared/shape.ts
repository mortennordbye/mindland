/** What a piece of any kind looks like, from its properties. */
import type { Stuff } from './craft.ts'
import type { More, ShapeBase } from './matter.ts'

/** How one piece of a kind looks. size: metres. colour: 0xRRGGBB. All from the properties, always the same. */
export type Shape = { base: ShapeBase; size: number; colour: number; shine: number; clear: number; rough: number }
export function shapeOf(k: Stuff & More & { shape?: ShapeBase }): Shape { throw new Error('not built yet') }
export const MOST_GROUPS = 96
/** Kinds that can be drawn together have the same group: base, colour in 32 steps, shine and clear in 2 steps. At most MOST_GROUPS = 96 in one window. */
export const groupOf: (s: Shape) => string = () => { throw new Error('not built yet') }
