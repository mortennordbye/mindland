/** What the hand of the owner finds under the mouse: a thing of his, a part of his home or the ground. What a visitor presses is found in found.ts, which looks for more and uses the same measures. */
import { design, distanceTo, homesOf, HU, HV, level, local, standing, within, type Built } from '../shared/made.ts'
import type { State } from '../shared/state.ts'

export type V3 = [number, number, number]
/** From the eye through a point of the picture. way is 1 long. */
export type Look = { from: V3; way: V3 }
export type Hit = { x: number; z: number; of?: string }

/** Which part of a home is at this point: the roof is above, a wall is at its side, and the floor is between them. */
function partAt(s: State, id: string, x: number, y: number, z: number): Built {
  const h = homesOf(s.built).find(h => h.id === id)!, [u, v] = local(h, x, z), of = (what: Built['what'], side?: string) => h.parts.find(p => p.what === what && (!side || p.side === side))
  if (h.kind === 'shelter') return of('cover') ?? h.parts[0]!
  const side = Math.abs(u) / HU > Math.abs(v) / HV ? (u < 0 ? 'left' : 'right') : v < 0 ? 'back' : 'front'
  return (y - level(h) > 1.65 ? of('roof', u < 0 ? 'left' : 'right') ?? of('beams') : side === 'front' && u > -1.1 && u < 0.1 ? of('door') : undefined) ?? (Math.max(Math.abs(u) / HU, Math.abs(v) / HV) > 0.8 ? of('wall', side) : undefined) ?? of('floor') ?? h.parts.toSorted((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]!
}
/** How far along the look it is beside this point, and how near it goes past: below 1 it meets something of this size. Further away it needs to be less exact. */
export function miss({ from, way }: Look, x: number, y: number, z: number, r: number): { t: number; d: number } {
  const t = (x - from[0]) * way[0] + (y - from[1]) * way[1] + (z - from[2]) * way[2]
  return { t, d: Math.hypot(from[0] + way[0] * t - x, from[1] + way[1] * t - y, from[2] + way[2] * t - z) / (r + 0.012 * t) }
}
/** What lies under the mouse: the first thing on the way of the look, else the ground. */
export function pick(s: State, { from, way }: Look, only = false): Hit | undefined {
  // Small things are easier to hit when the way of the look only has to come near them.
  let small: { of: string; x: number; z: number; t: number } | undefined, least = 1
  const near = (of: string, x: number, y: number, z: number, r: number) => { const { t, d } = miss({ from, way }, x, y, z, r); if (t > 0 && d < least) { least = d; small = { of, x, z, t } } }
  if (!only) {
    for (const i of s.items) if (i.id !== s.holding) { const on = s.built.find(b => b.id === i.on); near(`items:${i.id}`, i.x, standing(s.built, i.x, i.z) + 0.08 + ((on && design(on.what).surface) ?? 0), i.z, 0.16) }
    for (const h of s.heaps) if (!h.in) near(`heaps:${h.id}`, h.x, standing(s.built, h.x, h.z) + 0.12, h.z, 0.3)
  }
  const homes = homesOf(s.built), loose = s.built.filter(b => !b.held && !b.site)
  for (let t = 0.3, step = 0.06; t < 140; t += step, step = Math.min(0.3, 0.05 + t * 0.006)) {
    const x = from[0] + way[0] * t, y = from[1] + way[1] * t, z = from[2] + way[2] * t
    if (small && t > small.t - 0.05) return small
    if (y > 80) return
    const g = standing(s.built, x, z)
    if (!only) {
      const b = loose.find(b => Math.abs(b.x - x) < 2.5 && Math.abs(b.z - z) < 2.5 && distanceTo(b, x, z) < 0.04 && y < g + highOf(b))
      if (b) return { x, z, of: `built:${b.id}` }
      const h = homes.find(h => Math.abs(h.x - x) < 4 && Math.abs(h.z - z) < 4 && within(h, x, z, 0.12) && y < (h.kind === 'house' ? level(h) + 2.9 - 1.2 * (Math.abs(local(h, x, z)[0]) / HU) : standing(s.built, h.x, h.z) + 1.25 - 0.8 * Math.max(0, -local(h, x, z)[1])))
      if (h) return { x, z, of: `built:${partAt(s, h.id, x, y, z).id}` }
    }
    if (y <= g) return { x, z }
  }
  return
}
/** So high is a thing that stands on the ground, for a look that wants to meet it. */
export const highOf = (b: Built) => { const D = design(b.what); return b.what === 'bed of leaves' ? 0.22 : Math.max(0.3, (D.surface ?? 0) + 0.12, D.seat && b.what !== 'swing' ? D.seat + 0.35 : 0, b.what === 'garden bed' ? 0.35 : b.what === 'mailbox' ? 1.2 : 0) }
