/** The banks of running water: the nearest one from where he is, and the way along it. Up and down are where the water comes from and where it goes, the same as for a leaf that floats on it. */
import { findPath, isWet, nearestFree, cellPt, reachedFrom, waterNear, type Grid, type Pt } from './land.ts'
import { across } from './play.ts'

/** 1: the way that the water goes. -1: where it comes from. */
export type Way = 1 | -1
/** at: the water in front of him there. stand: where he stands. way: where the water goes. */
export type Bank = { at: Pt; stand: Pt; way: Pt }
type Middle = NonNullable<ReturnType<typeof across>>
/** Metres between two looks along the water, and how far from a place that he knows the same water still counts as known to him: about what a walk along the bank shows. */
const STEP = 1.5, KNOWN = 24
/** Water in sight is the water that he knows only when he comes to the known spot along it, within so many metres. Two streams are two. */
const SAME = 90
/** From where he stands he sees running water so far away. */
const SIGHT = 14
/** So far he goes along the bank in one walk, the best length first. */
const ALONG = [20, 21.5, 18.5, 23, 17, 24.5, 15.5, 14, 12, 10, 8], TRIES = 4

const off = (a: readonly [number, number], x: number, z: number) => Math.hypot(a[0] - x, a[1] - z)
/** The middle of the water, step by step, until it is no stream any more: it runs into a pool or a lake, or it is not there. */
function course(from: Middle, d: Way, most: number): Middle[] {
  const out: Middle[] = []
  for (let p = from, n = Math.floor(most / STEP); n > 0; n--) {
    const next = across(p.x + p.way[0] * STEP * d, p.z + p.way[1] * STEP * d), far = next && Math.hypot(next.x - p.x, next.z - p.z)
    if (!next || far! < 0.4 || far! > 3 * STEP) break
    out.push(p = next)
  }
  return out
}
const reach = (me: Pt, g: Grid) => { const there = reachedFrom(me, g); return (q: Pt) => { const c = nearestFree(...q, g, undefined, 2); return !!c && there(c) && !g.blocked(...cellPt(c)) } }
/** The first dry spot on this side of the water where he can stand and drink. */
function edge(p: Middle, side: Way, g: Grid): Bank | undefined {
  for (let d = Math.max(0.2, p.wide / 2 - 0.2); d < p.wide / 2 + 1.6; d += 0.1) {
    const q: Pt = [p.x + p.way[1] * d * side, p.z - p.way[0] * d * side]
    if (isWet(...q) || g.blocked(...q)) continue
    const at = waterNear(...q, 1)
    return at ? { at, stand: q, way: p.way } : undefined
  }
}

let followed: { x: number; z: number; all: Middle[] } | undefined
/** Is it one water, from here to there? The way along it is the same for all places that he knows, so it is looked for once from each spot. */
function joined(from: Middle, to: Pt): boolean {
  if (off(to, from.x, from.z) > SAME) return false
  if (followed?.x !== from.x || followed.z !== from.z) followed = { x: from.x, z: from.z, all: [from, ...course(from, 1, SAME), ...course(from, -1, SAME)] }
  return followed.all.some(p => off(to, p.x, p.z) < p.wide / 2 + 2)
}
/** The bank that is nearest to him, of running water that he knows from one spot in it. Without such a spot it is the running water in sight. He stands at it already: then it is where he stands. undefined: there is none that he can reach. */
export function nearestBank(me: Pt, known: Pt | undefined, g: Grid): Bank | undefined {
  const near = waterNear(...me, SIGHT), any = near && across(...near), seen = any && (!known || joined(any, known)) ? any : undefined
  if (seen && near && off(near, ...me) <= 1) return { at: near, stand: me, way: seen.way }
  const spots = [seen, known && across(...known)].flatMap(p => (p ? [p, ...course(p, 1, KNOWN), ...course(p, -1, KNOWN)] : []))
  const all = spots.flatMap(p => [edge(p, 1, g), edge(p, -1, g)]).filter(b => !!b).sort((a, b) => off(a.stand, ...me) - off(b.stand, ...me)), can = reach(me, g)
  return all.find(b => can(b.stand))
}
/** A spot some way along the bank, on the same side of the water. undefined: the water ends there, or no way goes on. */
export function alongBank(from: Bank, d: Way, g: Grid): Bank | undefined {
  const start = across(...from.at)
  if (!start) return
  const side: Way = (from.stand[0] - start.x) * start.way[1] - (from.stand[1] - start.z) * start.way[0] >= 0 ? 1 : -1, all = course(start, d, Math.max(...ALONG)), can = reach(from.stand, g)
  let tries = 0
  for (const far of ALONG) {
    const p = all[Math.round(far / STEP) - 1], b = p && edge(p, side, g)
    if (!b || !can(b.stand)) continue
    if (++tries > TRIES) return
    // Not when the only way there goes far round.
    const path = findPath(from.stand, b.stand, g), end = path.at(-1)!, long = path.slice(1).reduce((n, q, i) => n + off(q, ...path[i]!), 0)
    if (off(end, ...b.stand) < 0.3 && long < 1.6 * far + 4) return b
  }
}
/** Points in the water on the way there, for what grows beside it. */
export const waterAlong = (from: Bank, d: Way): Pt[] => { const p = across(...from.at); return p ? course(p, d, KNOWN).map(o => [o.x, o.z]) : [] }

const WATERS = '(?:stream|river|brook|water|bank)', THE = '(?:the |this |its )?'
const UP = new RegExp(`\\bup ?stream\\b|\\bup (?:along )?${THE}${WATERS}\\b`), DOWN = new RegExp(`\\bdown ?stream\\b|\\bdown (?:along )?${THE}${WATERS}\\b`), ON = new RegExp(`\\balong ${THE}${WATERS}\\b|\\bfurther (?:on |along )+${THE}${WATERS}\\b|^(?:further|farther) (?:along|on)$`)
/** Words that name no thing. With any other word he means that thing, and not the way along the water. */
const PLAIN = /^(a|an|the|this|its|some|another|other|new|place|spot|point|part|little|bit|way|steps?|further|farther|more|on|along|up|down|upstream|downstream|stream|river|brook|water|bank|edge|side|of|at|by)$/
/** Does he mean to follow the water? 0: he does not say which way. */
export function alongIn(target: string): Way | 0 | undefined {
  const t = target.trim().toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!t.split(' ').every(w => PLAIN.test(w))) return
  return UP.test(t) ? -1 : DOWN.test(t) ? 1 : ON.test(t) ? 0 : undefined
}
