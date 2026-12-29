/** How his body fits into the place where he is: how much height is free over a point, and what follows from it. It is only how he looks. The world does not know of it. Only that he cannot stand up under a shelter he hears, see src/server/feels.ts. */
import { ground, type Pt } from '../shared/land.ts'
import { done, HIGH, homeAt, homesOf, HU, HV, level, local, outOf, partOf, standing, STANDS, TOP, walkable, type Built, type Home } from '../shared/made.ts'
import type { Side } from '../shared/craft.ts'
import { does, isOwn } from '../shared/own.ts'
import { rainAt, yearAt } from '../shared/seasons.ts'
import { MINUTE } from '../shared/clock.ts'
import { poseAt, type State } from '../shared/state.ts'
import { chance } from '../shared/weather.ts'
import { FRAME, frameParts, placeOf } from '../shared/work.ts'
import { topOf } from './own.ts'

export { STANDS }
/** Metres that he needs to sit with a straight back. */
export const SITS = 1.18
const THICK = 0.09 // half of a leaning stick, and how much one lies lower than the next one
const OVER = 0.6, near = (o: { x: number; z: number }, x: number, z: number, r: number) => Math.abs(o.x - x) < r && Math.abs(o.z - z) < r

/** The underside of what he built over a point, as a height in the world. Infinity: the sky is over it. */
function under(built: Built[], x: number, z: number): number {
  let y = Infinity
  for (const h of homesOf(built)) if (near(h, x, z, 3.2)) y = Math.min(y, h.kind === 'shelter' ? leaning(h, x, z) : roof(h, x, z))
  for (const b of built) if (isOwn(b) && !b.held && near(b, x, z, OVER) && does(b).over && Math.hypot(b.x - x, b.z - z) < OVER) y = Math.min(y, standing(built, b.x, b.z) + topOf(b) - 0.03)
  return y
}
/** A row of sticks goes from the ground at the back up over a beam. */
function leaning(h: Home, x: number, z: number): number {
  const f = partOf(h, 'frame'), [u, v] = local(h, x, z), parts = f ? frameParts(f, done(f)) : 0
  if (parts < FRAME.posts || Math.abs(u) > 1.1 || v < FRAME.low - 0.1 || v > FRAME.front + 0.05) return Infinity
  const y = ground(h.x, h.z), back = ground(...outOf(h, u, FRAME.low)), k = (v - FRAME.low) / (FRAME.front - FRAME.low), sticks = parts > FRAME.posts ? back + (y + FRAME.top - back) * k - THICK : Infinity
  return Math.min(sticks, Math.abs(v - 0.3) < 0.08 ? y + 1.09 : Infinity) // the beam
}
function roof(h: Home, x: number, z: number): number {
  const [u, v] = local(h, x, z), a = Math.abs(u), b = Math.abs(v), is = (what: 'roof' | 'beams', side?: Side) => { const p = partOf(h, what, side); return !!p && done(p) > 0.05 }, out = 0.4
  if (a > HU + out || b > HV + out) return Infinity
  const beam = !is('beams') ? Infinity : a < 0.1 ? TOP - 0.08 : (b > HV - 0.1 && b < HV + 0.1) || (a > HU - 0.1 && a < HU + 0.1) ? HIGH - 0.06 : Infinity
  return level(h) + Math.min(beam, is('roof', u < 0 ? 'left' : 'right') ? TOP - (a * (TOP - HIGH)) / HU : Infinity)
}
/** How much height is free over this point, in metres from what he stands on there. All that asks whether he fits asks this. */
export const roomOver = (built: Built[], x: number, z: number) => under(built, x, z) - standing(built, x, z)

/** On four paws his head is far in front of him. So many metres he stays behind, so that it does not go into the low end of a roof. */
export function headBack(built: Built[], p: { x: number; z: number }, heading: number): number {
  for (let d = 0; d < 0.7; d += 0.05) if ([0.55, 0.35].every(k => roomOver(built, p.x + (k - d) * Math.sin(heading), p.z + (k - d) * Math.cos(heading)) > 0.9)) return d
  return 0.7
}

// ---- the place and the direction of a body that sits or lies

export type Berth = { x: number; z: number; turn: number }
/** How he lies or sits. curled: asleep, across his direction. flat: on his belly, along it. */
type Lies = 'sit' | 'flat' | 'curled'
const TAKES: Record<Lies, Pt[]> = { sit: [[0, 0.5], [0, 0.25], [0, -0.2]], flat: [[0, 0.5], [0, 0.25], [0, -0.25], [0, -0.4]], curled: [[-0.42, 0], [-0.2, 0], [0.2, 0], [0.42, 0]] }
const TURNS = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, Math.PI / 2, -Math.PI / 2, 2, -2, 2.6, -2.6, Math.PI], turned = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
/** The direction from this list that asks for the smallest turn. */
const nearest = (heading: number, all: number[]) => all.reduce((a, b) => (Math.abs(turned(heading, b)) < Math.abs(turned(heading, a)) ? b : a))

function find(built: Built[], me: { x: number; z: number; heading: number }, how: Lies): Berth {
  const h = homeAt(built, me.x, me.z)
  if (h?.kind === 'shelter' && roomOver(built, me.x, me.z) < STANDS) { // along it, or with the back to the low side, and he looks out
    const [u] = local(h, me.x, me.z), most = how === 'sit' ? 0.55 : 0.3, [x, z] = outOf(h, Math.max(-most, Math.min(most, u)), how === 'sit' ? -0.1 : how === 'flat' ? -0.04 : 0.02)
    return { x, z, turn: how === 'flat' ? nearest(me.heading, [1.2, -1.2].map(a => h.turn + a)) : h.turn }
  }
  const mat = built.find(b => b.what === 'bed of leaves' && !b.held && b.left <= 0 && near(b, me.x, me.z, 0.5))
  if (mat && how === 'flat') return { x: mat.x, z: mat.z, turn: nearest(me.heading, [mat.turn + Math.PI / 2, mat.turn - Math.PI / 2]) }
  const own = built.find(b => isOwn(b) && !b.held && near(b, me.x, me.z, OVER) && does(b).over)
  if (own && roomOver(built, me.x, me.z) < STANDS) return { x: own.x, z: own.z, turn: nearest(me.heading, [0, 1, 2, 3].map(i => own.turn + (i * Math.PI) / 2)) } // between its legs
  // In the open and in a house: no part of him in a wall, a trunk or a stone. He turns as little as he must, and moves only when no turn helps.
  const g = walkable(built), hits = (x: number, z: number, turn: number) => TAKES[how].filter(([u, v]) => g.blocked(...outOf({ x, z, turn }, u, v))).length
  let best: Berth = { x: me.x, z: me.z, turn: me.heading }, least = Infinity
  for (const [dx, dz] of [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]] as const) for (const t of TURNS) {
    const x = me.x + dx, z = me.z + dz, n = g.blocked(x, z) ? 9 : hits(x, z, me.heading + t)
    if (n < least) { least = n; best = { x, z, turn: me.heading + t } }
    if (!n) return best
  }
  return best
}
const found = new WeakMap<Built[], Map<string, Berth>>()
/** Where and how he is seen when he sits or lies at this place. */
export function berth(built: Built[], me: { x: number; z: number; heading: number }, how: Lies): Berth {
  let all = found.get(built)
  if (!all) found.set(built, all = new Map())
  const key = `${how}${me.x},${me.z},${me.heading}`
  let b = all.get(key)
  if (!b) { if (all.size > 20) all.clear(); all.set(key, b = find(built, me, how)) }
  return b
}

// ---- what he does with his body

/** four: on four paws, or bent low when his paws are full. flat: on his belly, with his head up. */
export type Stance = { how: 'stand' | 'sit' | 'flat' | 'four' | 'curled'; low: boolean; at?: Berth } // low: he cannot stand up there
const seed = (t: number) => Math.floor(t / 1000) % 1e9, AHEAD = [-500, 0, 400, 800, 1200, 1600]
/** After some minutes of rest he lies down, and now and then he sits up again for a time. Not on wet ground or in snow. */
export function reclines(s: State, now: number): boolean {
  const a = s.activity
  if (a.kind === 'rest' && a.awake) return true // he lay down to sleep
  if (a.kind !== 'rest' || a.on || now < a.start + (3 + 4 * chance(seed(a.start), 91)) * MINUTE) return false
  if (roomOver(s.built, s.x, s.z) === Infinity && (rainAt(now, s) > 0.05 || s.body.wet > 0.5 || yearAt(now, s).snow > 0.2)) return false
  const n = Math.floor((now - a.start) / (20 * MINUTE))
  return n < 1 || chance(seed(a.start) + n, 92) < 0.7
}
export function stanceOf(s: State, now: number, p: { x: number; z: number; moving: boolean } = poseAt(s, now)): Stance {
  const a = s.activity, close = homesOf(s.built).some(h => h.kind === 'shelter' && near(h, p.x, p.z, 3)) || s.built.some(b => isOwn(b) && near(b, p.x, p.z, 2))
  if (a.kind === 'walk' || p.moving) return close && AHEAD.some(q => { const o = poseAt(s, now + q); return roomOver(s.built, o.x, o.z) < STANDS }) ? { how: 'four', low: true } : { how: 'stand', low: false }
  const room = close ? roomOver(s.built, p.x, p.z) : Infinity, low = room < STANDS
  if (a.kind === 'sleep') return { how: 'curled', low, at: s.died || (a.on && !low) ? undefined : berth(s.built, s, 'curled') }
  if (a.kind === 'rest' && !a.on) return room < SITS || reclines(s, now) ? { how: 'flat', low, at: berth(s.built, s, 'flat') } : { how: 'sit', low, at: berth(s.built, s, 'sit') }
  if (!low || a.kind === 'rest') return { how: 'stand', low }
  return { how: 'sit', low, at: placeOf(s) ? undefined : berth(s.built, s, 'sit') }
}
/** On his belly he lays his chin on his paws now and then, and his eyes close slowly. 0 to 1. */
export function dozes(now: number): number {
  const LONG = 34_000, n = Math.floor(now / LONG), q = (now - n * LONG) / 1000, k = (a: number, b: number) => { const t = Math.min(1, Math.max(0, (q - a) / (b - a))); return t * t * (3 - 2 * t) }
  return chance(n % 1e8, 93) < 0.45 ? k(2, 5) * (1 - k(29, 31)) : 0
}
