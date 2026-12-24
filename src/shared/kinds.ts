/** What a window gets of the kinds that this world made: the words and the look of each one that the message names. Never what it really is, and not what only a try shows, like that it melts or that it is no food. */
import { nameStuff, standIn, STUFF, type Stuff } from './craft.ts'
import type { Kind } from './matter.ts'
import { shapeOf, type Shape } from './shape.ts'

/** look: how it is drawn. The rest is for how he holds it, how he works with it, and how it gets old in the window between two messages. */
export type KindLook = Stuff & { look: Shape }
export type Kinds = Record<string, KindLook>
/** The only properties that leave the server. Each of them one sees or feels. */
const SEEN = ['one', 'many', 'kg', 'long', 'stiff', 'bend', 'sticky', 'sharp', 'hard', 'tight', 'leafy', 'flat', 'soft', 'heavy', 'tool', 'spun', 'cloth', 'burns', 'food', 'keeps'] as const
export const MOST_LOOKS = 120 // of one message. What is further away than these is drawn as a plain piece
/** A kind that nobody told this window about: an older record, or more kinds than fit. */
const THING: Stuff = { one: 'thing', many: 'things', kg: 0.3, hard: 0.5 }, PLAIN = shapeOf(THING)

export function kindLook(k: Kind): KindLook {
  const from = k as unknown as Record<string, unknown>
  return { ...Object.fromEntries(SEEN.flatMap(p => (from[p] === undefined ? [] : [[p, from[p]]]))) as unknown as Stuff, look: shapeOf(k) }
}
/** Only a window calls this. It learns them. After this stuff(id) has their words, and lookOf(id) their form. The same ones again cost nothing. */
export function learn(kinds: Kinds | undefined): void {
  standIn(THING)
  for (const [id, k] of Object.entries(kinds ?? {})) if (id.startsWith('~') && STUFF[id] !== k && JSON.stringify(STUFF[id]) !== JSON.stringify(k)) nameStuff(id, k)
}
export const lookOf = (id: string): Shape => { const k = STUFF[id] as (Stuff & { look?: Shape }) | undefined; return k?.look ?? (k ? shapeOf(k) : PLAIN) }
