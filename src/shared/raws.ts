/** The raw kinds as he meets them. deposits.ts says where they lie, the table of his world has the kinds, and here the two come together: what lies near him has the key of the kind, as a stick has, and never what it really is. Only with "matter". */
import { STUFF } from './craft.ts'
import { washesNear, washOf } from './washed.ts'
import { depositOf, depositsNear, lies, offIt, RAWS, RULES, type Deposit, type Dug, type RawName } from './deposits.ts'
import { grows } from './grow.ts'
import type { Pt } from './land.ts'
import type { Kind } from './matter.ts'
import { stonesOf } from './outcrops.ts'
import { PIECE } from './terrain.ts'

/** One place with a raw kind. what: its key in STUFF. at: its middle. stand: where he takes of it. n: how many pieces lie there. */
export type RawPlace = { id: string; what: string; at: Pt; stand: Pt; n: number; d: Deposit }
export const NONE: Dug = {}
/** From so many metres the largest of them can be seen. */
export const FURTHEST_RAW = Math.max(...RAWS.map(k => RULES[k].far))
export const isRawPlace = (id: string) => /:d\d+$/.test(id)
/** Which raw kind lies at a place, by its id alone. */
export const rawAt = (id: string): RawName | undefined => RAWS[Number(id.split(':d')[1])]
export const isRaw = (key: string): boolean => key.startsWith('~') && (RAWS as readonly string[]).includes((STUFF[key] as Kind | undefined)?.is ?? '')
/** The place that an id means. */
export const rawOf = (id: string): Deposit | undefined => washOf(id) ?? depositOf(id)
const keys = new Map<RawName, string>()
/** The key of a raw kind in the world that is open. Nothing: he has not met it. */
export function keyOf(raw: RawName): string | undefined {
  const is = (k: string) => (STUFF[k] as Kind | undefined)?.is === raw, had = keys.get(raw)
  if (had && is(had)) return had
  const key = Object.keys(STUFF).find(k => k.startsWith('~') && is(k))
  if (key) keys.set(raw, key)
  return key
}
/** Beside the large stones, and never in one. */
function standAt(d: Deposit): Pt {
  const stones = stonesOf(d), free = ([x, z]: Pt) => !stones.some(o => (x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + 0.3) ** 2)
  if (free(d.stand)) return d.stand
  const [a, b] = d.down, half = d.wide / 2 + 0.6
  return ([[a, b], [-a, -b]] as Pt[]).map(([u, v]): Pt => [d.at[0] + u * half, d.at[1] + v * half]).find(free) ?? d.stand
}
const placeOf = (d: Deposit, dug: Dug, now: number): RawPlace[] => { const what = keyOf(d.what); return what ? [{ id: d.id, what, at: d.at, stand: standAt(d), n: lies(d, dug, now), d }] : [] }
/** What lies there now, with its edge within r metres. He has met the kind, or it is not here. */
export function rawsNear(s: { dug?: Dug }, [x, z]: Pt, r: number, now: number): RawPlace[] {
  return grows('matter') ? [...depositsNear([x, z], r + 5), ...washesNear([x, z], r + 1)].filter(d => offIt(d, x, z) <= r).flatMap(d => placeOf(d, s.dug ?? NONE, now)) : []
}
/** All that he has seen within r metres, also what is empty now. n: as he remembers it. */
export function knownRaws(s: { x: number; z: number; seen: { things: Record<string, number> } }, r: number): RawPlace[] {
  if (!grows('matter')) return []
  const near = (id: string) => { const [i, j] = id.split(':')[0]!.split(',').map(v => (Number(v) + 0.5) * PIECE); return Math.hypot(i! - s.x, j! - s.z) <= r + PIECE * 0.71 } // else its piece is not looked at
  return Object.entries(s.seen.things).flatMap(([id, n]) => { const d = isRawPlace(id) && near(id) ? rawOf(id) : undefined; return d && Math.hypot(d.at[0] - s.x, d.at[1] - s.z) <= r ? placeOf(d, NONE, 0).map(o => ({ ...o, n })) : [] })
}
