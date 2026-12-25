/** Bare earth in a slope that shows its colour far over the land. From there he sees a colour and not what it is, so it is a place for him ("red slope") and no stuff that he knows. Only with "matter". */
import { depositOf, findAll, offIt, type Deposit, type RawName } from './deposits.ts'
import { grows } from './grow.ts'
import type { Place, Pt } from './land.ts'
import { openedLand, terrain, type Terrain } from './terrain.ts'

/** From so many metres he can see the colour on a clear day. */
export const FAR_OFF = 110
const COLOURS: Partial<Record<RawName, string>> = { chalk: 'white', 'red ochre': 'red', 'yellow ochre': 'yellow' }
export const colourOf = (d: Deposit): string => COLOURS[d.what] ?? ''
/** Such a colour stands in what he has seen under a key of its own, "3,0:d5:far", beside the key of the place itself. That one comes only when he sees what lies there. */
export const farKey = (d: Deposit): string => `${d.id}:far`
/** The slope that a key means. undefined: it is another key, or without the flag. */
export const slopeOf = (key: string): Deposit | undefined => (key.endsWith(':far') && grows('matter') ? depositOf(key.slice(0, -4)) : undefined)
export const slopeName = (d: Deposit): string => `${colourOf(d)} slope`

const SAME = 8 // metres: so far he can go until the list is made again
let last: { land: Terrain; x: number; z: number; all: Deposit[] } | undefined
/** All such slopes within FAR_OFF and a little more. It makes only the pieces of the land that have one. */
export function slopesNear(x: number, z: number): readonly Deposit[] {
  const land = terrain()
  if (last?.land !== land || Math.hypot(x - last.x, z - last.z) > SAME) {
    const clear = openedLand().clear ?? []
    last = { land, x, z, all: (Object.keys(COLOURS) as RawName[]).flatMap(k => findAll(k, [x, z], FAR_OFF + SAME)).filter(d => !clear.some(c => offIt(d, c.x, c.z) < c.r)) }
  }
  return last.all
}
/** The bare earth is a cut that looks down the slope. From above and from behind, grass hides it. */
export const inFront = (d: Deposit, x: number, z: number): boolean => (x - d.at[0]) * d.down[0] + (z - d.at[1]) * d.down[1] > 0
/** Its middle, and a spot near each end. */
export const spotsOf = (d: Deposit): Pt[] => [0, -0.3, 0.3].map(u => [d.at[0] + u * d.long * d.way[0], d.at[1] + u * d.long * d.way[1]])

/** Those that he saw from far away, as places. Where he took all of it, no colour is left. */
export const knownSlopes = (things: Record<string, number>): Place[] => Object.keys(things).flatMap(k => { const d = slopeOf(k); return d && things[d.id] !== 0 ? [{ name: slopeName(d), at: d.at, stand: d.stand }] : [] })
/** His other words for one: "the red hillside far away", "yellow ground". Gives its name. */
export function slopeIn(words: string): string | undefined {
  const colour = /\b(red|yellow|white)(dish|ish)?\b/i.exec(words)?.[1]
  return colour && /\b(slopes?|hills?|hillsides?|ground|earth|soil|land|scar|patch|spot|bank|colou?r)\b/i.test(words) ? `${colour.toLowerCase()} slope` : undefined
}
