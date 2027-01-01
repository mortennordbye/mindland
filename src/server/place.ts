/** His place at night, only with "order": how it is now, and the form for how he wants it. The dream gets both, and nothing reads his answer yet. The sides are those of his house, so without a house with a roof there is neither. */
import { list as inWords, plainOf } from '../shared/craft.ts'
import { done, homesOf, HU, HV, local, partOf, roofed, within, type Home } from '../shared/made.ts'
import type { State } from '../shared/state.ts'
import { yours } from './feels.ts'
import { sayable } from './sayable.ts'

const text = (description: string) => ({ type: 'string', description })
export const MY_PLACE = 'my_place', MOST_PLACES = 3, NOW_HERE = 'How your place is now:'
export const WHERE = ['inside by the left wall', 'inside by the right wall', 'inside by the back wall', 'outside by the left wall', 'outside by the right wall', 'behind the house', 'beside the door', 'by the fire', 'gone'] as const
/** What stands in the form of the night. It can be empty, and he can leave all as it is. */
export const PLACE = {
  type: 'array', description: `How you want your place to be: what belongs where. One thing or one kind of stuff in each, at most ${MOST_PLACES}. It can be empty.`,
  items: { type: 'object', required: ['what', 'where'], additionalProperties: false, properties: { what: text('The thing or the stuff, by its name.'), where: { type: 'string', enum: [...WHERE], description: 'Where it belongs. "gone" is for what you do not want to have there at all.' } } },
}
/** His house, when its roof is whole enough to live under. */
export const houseOf = (s: State): Home | undefined => homesOf(s.built).find(h => h.kind === 'house' && roofed(h))

const NEAR_WALL = 0.7, AT_FIRE = 1.3, SIDE = 3, FRONT = 5 // metres
const ORDER = ['inside by the left wall', 'inside by the right wall', 'inside by the back wall', 'inside by the front wall', 'in the middle of the house', 'in the doorway', 'beside the door', 'in your shelter', 'by the fire', 'in front of the house', 'outside by the left wall', 'outside by the right wall', 'behind the house'] as const
type Spot = (typeof ORDER)[number]
function spotOf(s: State, h: Home, at: { x: number; z: number }, low = true): Spot | undefined {
  const [u, v] = local(h, at.x, at.z), door = u > -1.1 && u < 0.05
  if (door && Math.abs(v - HV) < 0.45) return 'in the doorway'
  if (within(h, at.x, at.z)) {
    const [far, side] = ([[u + HU, 'left'], [HU - u, 'right'], [v + HV, 'back'], [HV - v, 'front']] as const).reduce((a, b) => (b[0] < a[0] ? b : a))
    return far < NEAR_WALL ? `inside by the ${side} wall` : 'in the middle of the house'
  }
  if (low && homesOf(s.built).some(o => o.kind === 'shelter' && within(o, at.x, at.z))) return 'in your shelter'
  if (Math.abs(u) > HU + FRONT || v > HV + FRONT || v < -HV - SIDE) return
  if (s.fires.some(f => Math.hypot(f.x - at.x, f.z - at.z) < AT_FIRE)) return 'by the fire'
  if (v >= HV) return v < HV + 1 && Math.abs(u) < HU ? 'beside the door' : 'in front of the house'
  if (v <= -HV) return Math.abs(u) < HU + SIDE ? 'behind the house' : undefined
  return Math.abs(u) > HU + SIDE ? undefined : u < 0 ? 'outside by the left wall' : 'outside by the right wall'
}
/** What lies and stands where at his house, and where nothing is. Facts of this moment, and no word about what is good. */
export function placeNow(s: State): string[] {
  const h = houseOf(s), by = new Map<Spot, Set<string>>()
  if (!h) return []
  const put = (at: { x: number; z: number }, what: string, low = true) => { const spot = spotOf(s, h, at, low); if (spot) by.set(spot, (by.get(spot) ?? new Set()).add(what)) }
  for (const o of homesOf(s.built)) if (o.kind === 'shelter') put(o, 'your shelter', false)
  for (const b of s.built) if (!b.site && !b.held && b.what !== 'mailbox') put(b, yours(b))
  for (const o of s.heaps) if (!o.in) for (const k of Object.keys(o.has)) put(o, plainOf(k))
  for (const i of s.items) put(i, `the ${i.name.replace(/^(the|my|an?) /, '')}`)
  // A wall that is not built yet is no wall: then it is only that side.
  const call = (o: string) => o.replace(/by the (left|right|back|front) wall$/, (is, side: 'left' | 'right' | 'back' | 'front') => { const w = partOf(h, 'wall', side); return w && done(w) > 0.3 ? is : `on the ${side} side, where no wall is yet` })
  const free = WHERE.filter(w => /wall$|^behind/.test(w) && !by.has(w as Spot)).map(call)
  return [...ORDER.flatMap(o => (by.has(o) ? [`${o[0]!.toUpperCase()}${call(o).slice(1)}: ${inWords([...by.get(o)!])}.`] : [])), ...(free.length ? [`Nothing lies or stands in these places: ${inWords(free)}.`] : [])].map(sayable)
}
