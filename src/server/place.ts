/** His place as it is, only with "order": what lies and stands where at his house. The dream reads it, and picture.ts asks here if what he wanted is so. The sides are those of his house, so without a house with a roof nothing is said. */
import { list as inWords, plainOf } from '../shared/craft.ts'
import { design, doorAt, done, homesOf, HU, HV, local, partOf, roofed, within, type Built, type Home } from '../shared/made.ts'
import type { State } from '../shared/state.ts'
import { hisHeaps } from '../shared/store.ts'
import { yours } from './feels.ts'
import { sayable } from './sayable.ts'

export const NOW_HERE = 'How your place is now:', GONE = 'gone'
/** Where he can want a thing. */
export const WHERE = ['inside by the left wall', 'inside by the right wall', 'inside by the back wall', 'outside by the left wall', 'outside by the right wall', 'behind the house', 'beside the door', 'by the fire', GONE] as const
export type Where = (typeof WHERE)[number]
type At = { x: number; z: number }
const off = (a: At, b: At) => Math.hypot(a.x - b.x, a.z - b.z)

/** His house, when its roof is whole enough to live under. Of two it is the one that is nearer to him. */
export const houseOf = (s: State): Home | undefined => homesOf(s.built).filter(h => h.kind === 'house' && roofed(h)).sort((a, b) => off(a, s) - off(b, s))[0]
const stands = (h: Home, side: 'left' | 'right' | 'back' | 'front') => { const w = partOf(h, 'wall', side); return !!w && done(w) > 0.3 }
/** The places of this house. A wall that is not built yet is no place. */
export const whereAt = (h: Home): Where[] => WHERE.filter(w => { const side = /by the (left|right|back) wall$/.exec(w)?.[1]; return !side || stands(h, side as 'left') })

const NEAR_WALL = 0.7, OUT = 1.5, AT_DOOR = 1.8, AT_FIRE = 1.8, SIDE = 3, FRONT = 5 // metres
const ORDER = ['inside by the left wall', 'inside by the right wall', 'inside by the back wall', 'inside by the front wall', 'in the middle of the house', 'in the doorway', 'beside the door', 'in your shelter', 'by the fire', 'in front of the house', 'outside by the left wall', 'outside by the right wall', 'some steps from the left wall', 'some steps from the right wall', 'behind the house'] as const
export type Spot = (typeof ORDER)[number]
/** Where a thing is at this house, the nearest place first. In a corner it is by both walls, and outside it can be by the fire and by a wall. half: from its middle to its edge. Empty: too far away for a word, or in another house. */
export function spotsOf(s: State, h: Home, at: At, half = 0, low = true): Spot[] {
  const [u, v] = local(h, at.x, at.z), inside = within(h, at.x, at.z), fire: Spot[] = s.fires.some(f => off(f, at) < AT_FIRE && within(h, f.x, f.z) === inside) ? ['by the fire'] : []
  if (u > -1.1 && u < 0.05 && Math.abs(v - HV) < 0.45) return ['in the doorway']
  if (inside) {
    const walls = ([[u + HU, 'left'], [HU - u, 'right'], [v + HV, 'back'], [HV - v, 'front']] as const).filter(([far]) => far - half < NEAR_WALL).sort((a, b) => a[0] - b[0]).map(([, side]): Spot => `inside by the ${side} wall`)
    return [...(walls.length ? walls : ['in the middle of the house'] as const), ...fire]
  }
  const other = homesOf(s.built).find(o => o.id !== h.id && within(o, at.x, at.z))
  if (other && low) return other.kind === 'shelter' ? ['in your shelter'] : []
  if (Math.abs(u) > HU + FRONT || v > HV + FRONT || v < -HV - SIDE) return fire
  const side = u < 0 ? 'left' : 'right', far = Math.hypot(Math.max(0, Math.abs(u) - HU), Math.max(0, Math.abs(v) - HV)) - half, beside: Spot[] = Math.abs(u) > HU && far < OUT ? [`outside by the ${side} wall`] : []
  if (v >= HV) return [...fire, ...(!doorAt(s.built, at.x, at.z) && v - half < HV + 1 && Math.hypot(u + 0.5, v - HV) - half < AT_DOOR ? ['beside the door'] as const : fire.length ? [] : ['in front of the house'] as const), ...beside]
  if (v <= -HV) return [...fire, ...(Math.abs(u) < HU + SIDE ? ['behind the house'] as const : []), ...beside]
  return [...fire, ...(beside.length ? beside : !fire.length && far < SIDE ? [`some steps from the ${side} wall`] as const : [])]
}
export const halfWide = (b: Built) => { const d = design(b.what); return Math.min(d.w, d.d) / 2 }
/** The place in his words. Where no wall stands, it is only that side. */
export const sayWhere = (h: Home, w: string) => w.replace(/(by|steps from) the (left|right|back|front) wall$/, (is, how: string, side: 'left') => (stands(h, side) ? is : how === 'by' ? `on the ${side} side, where no wall is` : `steps away on the ${side} side`))
/** What lies and stands where at his house, and where nothing is. Facts of this moment, and no word about what is good. What a hand laid there he has not seen. */
export function placeNow(s: State, h = houseOf(s)): string[] {
  const by = new Map<Spot, Set<string>>()
  if (!h) return []
  const put = (at: At, what: string, half = 0, low = true) => { for (const spot of spotsOf(s, h, at, half, low)) by.set(spot, (by.get(spot) ?? new Set()).add(what)) }
  for (const o of homesOf(s.built)) if (o.kind === 'shelter') put(o, 'your shelter', 0, false)
  for (const b of s.built) if (!b.site && !b.held && b.what !== 'mailbox') put(b, yours(b), halfWide(b))
  for (const o of hisHeaps(s)) if (!o.in) for (const k of Object.keys(o.has)) put(o, plainOf(k))
  for (const i of s.items) if (i.id !== s.holding) put(i, `the ${i.name.replace(/^(the|my|an?) /, '')}`)
  const free = whereAt(h).filter(w => /wall$|^behind/.test(w) && !by.has(w as Spot)), is = (o: Spot) => { const t = sayWhere(h, o); return `${t[0]!.toUpperCase()}${t.slice(1)}` }
  return [...ORDER.flatMap(o => (by.has(o) ? [`${is(o)}: ${inWords([...by.get(o)!])}.`] : [])), ...(free.length ? [`Nothing lies or stands in ${free.length > 1 ? 'these places' : 'this place'}: ${inWords(free)}.`] : [])].map(sayable)
}
