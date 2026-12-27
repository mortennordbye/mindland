/**
 * What his body needs and what harms it. All hours are hours of his day. The world and the windows use the same steps.
 *
 * Health goes from 0 to 100. It changes only for the reasons in reasons(): each has a name, a speed (points in one hour) and words that he can feel.
 * To add a danger, add a reason here. ends() says how long it takes from here.
 * At HEALTH_ENDS he is dying: then "fade" grows from 0 to 1, in some hours, and it goes back when the reason is gone. At 1 he dies: see src/server/death.ts.
 */
import type { Pt } from './land.ts'

/** What changes slowly with the weather, the place and what he does. Bars from 0 to 100. wet, chill, hurt and fade from 0 to 1. fear from 0 to 100. sick: until when, or 0. */
export type Body = { at: number; food: number; water: number; wet: number; warm: number; calm: number; health: number; company: number; purpose: number; sick: number; chill: number; hurt: number; fade: number; fear: number }
export const freshBody = (at: number): Body => ({ at, food: 78, water: 72, wet: 0, warm: 70, calm: 80, health: 90, company: 65, purpose: 60, sick: 0, chill: 0, hurt: 0, fade: 0, fear: 0 })

export const HEALTH_ENDS = 1
export const FOOD_LASTS = 48, WATER_LASTS = 30 // hours from full to nothing, when he is awake
const ASLEEP = 0.6 // in his sleep he needs less
export const SICK_FOR = 40

/** What is round him at one moment. air: what the skin feels, in degrees. fire: 0 to 1, how near. bed: how much a bed keeps the cold of the ground away, in degrees. */
export type Round = { air: number; rain: number; wind: number; fire: number; roof: number; walls: number; bed: number; asleep: boolean; still: boolean; dirty: boolean; tired: boolean; dark?: boolean; lamp?: boolean; most?: number; dread?: number; over?: number; shed?: number; lee?: number; busy?: boolean; felt?: boolean } // lamp: a candle burns beside him. busy: he walks or works, and that warms him. felt: only with "needs": he is afraid before his belly or his mouth is empty, and no line says that his legs are slow. A window does not know it. over: degrees that a blanket or a cloak gives. shed, lee: how much rain and wind it keeps off, see clothes.ts. most: the health that his age allows. dread: 0 to 1, a fear without a reason that he knows, see scar.ts
type How = Pick<Round, 'asleep' | 'still' | 'dirty' | 'tired' | 'most' | 'felt'>
export type Why = 'thirst' | 'hunger' | 'cold' | 'illness' | 'wound' | 'no sleep' | 'dirt' | 'age' | 'rest' | 'warmth and food'
/** perHour: points of health in one hour. words: what he feels of it, or empty. */
export type Reason = { why: Why; perHour: number; words: string }

/** Every reason why his health changes now, the worst first. */
export function reasons(b: Body, r: How): Reason[] {
  const out: Reason[] = [], add = (why: Why, perHour: number, words = '') => out.push({ why, perHour, words })
  if (b.water <= 0) add('thirst', -2.8, r.felt ? 'Your mouth is dry like dust, and your head hurts. It is the thirst.' : 'Your mouth is dry like dust, your head hurts and your legs are weak. It is the thirst.')
  if (b.food <= 0) add('hunger', -1.4, r.felt ? 'Your belly is empty and hurts. You are weak from hunger.' : 'Your belly is empty and hurts. You are slow and weak from hunger.')
  if (b.warm < 15) add('cold', -(8 - 0.25 * b.warm), b.warm < 5 ? 'You cannot feel your paws any more. The cold goes deep into you.' : 'You shake all over with cold.')
  if (b.sick) add('illness', -1.3, 'You are ill. You are hot and cold, and everything is heavy.')
  if (b.hurt > 0.1) add('wound', -0.9 * b.hurt, b.hurt > 0.5 ? 'The wound on your paw is red and hurts at each move.' : 'A small wound on your paw hurts a little.')
  if (r.tired) add('no sleep', -0.8, 'Your eyes close by themselves.')
  if (r.dirty) add('dirt', -0.2, 'Your fur is stiff with dirt, and your skin itches.')
  const end = spent(r)
  if (end) add('age', -1.6, 'Your body has become very old. Rest and food give it nothing any more.')
  if (!end && !out.some(o => o.why === 'thirst' || o.why === 'hunger' || o.why === 'cold')) {
    add('warmth and food', 0.6 + (b.food > 40 && b.water > 40 ? 0.6 : 0))
    if (r.asleep || r.still) add('rest', (r.asleep ? 2 : 0.8) * (b.warm > 40 ? 1 : 0.3))
  }
  return out.sort((x, y) => x.perHour - y.perHour)
}
const all = (b: Body, r: How) => reasons(b, r).reduce((n, o) => n + o.perHour, 0)
/** Is his health low only because his age allows no more? Then nothing threatens him, and he does not get better either. */
const atLimit = (b: Body, r: How) => !(b.fade > 0) && (r.most ?? 100) < 45 && b.health >= r.most! - 1
/** Where his health goes. "age": he has all he needs, but his age lets it only get less. */
export const course = (b: Body, r: How): 'better' | 'worse' | 'age' => (all(b, r) <= 0 ? 'worse' : atLimit(b, r) ? 'age' : 'better')
/** His body has come to its end by itself, and nothing brings him back. */
export const spent = (r: How) => (r.most ?? 100) <= HEALTH_ENDS
/** What can kill him. Dirt and too little sleep only make him weak. */
export const KILLS: Partial<Record<Why, string>> = { thirst: 'thirst', hunger: 'hunger', cold: 'cold', illness: 'illness', wound: 'a wound', age: 'old age' }
export const killer = (b: Body, r: How): string | undefined => KILLS[reasons(b, r).find(o => o.perHour < 0 && KILLS[o.why])?.why ?? 'rest']
/** Points of health until fade is full, and the shortest time of dying in hours. A weak body gets better slower than it got worse. */
const FADES = 30, FASTEST = 4, SLOWER = 0.4
const fading = (b: Body, r: How) => { const sum = all(b, r); return sum > 0 ? (SLOWER * sum) / -FADES : killer(b, r) ? Math.min(1 / FASTEST, -sum / FADES) : 0 }
/** How many of his hours until he dies, if nothing changes. Infinity when it does not fall. For the one who adds danger. */
export function ends(b: Body, r: How): number {
  const sum = all(b, r), fade = fading(b, r)
  return sum < 0 && fade > 0 ? Math.max(0, b.health - HEALTH_ENDS) / -sum + (1 - (b.fade ?? 0)) / fade : Infinity
}

/** What his skin feels, in degrees: the air, the wind, a roof and walls, the bed, what lies over him and the fire. */
export const felt = (r: Round) => r.air - 4 * r.wind * (1 - (r.lee ?? 0)) + (r.over ?? 0) + 2 * r.roof + 5 * r.walls + (r.asleep ? r.bed - 1.5 : r.still ? SITS * r.bed : 0) + (r.busy ? BUSY : 0) + 26 * r.fire
/** Degrees that walking and working give him. Who sits still makes less warmth. */
export const BUSY = 4
export const COMFORT = 8
/** Who sits or lies awake on his bed has a smaller part of him on it than who sleeps in it. */
export const SITS = 0.5

/** How wet his fur is after h hours with this round him. */
export function wetAfter(wet: number, r: Pick<Round, 'rain' | 'shed' | 'fire' | 'roof'>, h: number): number { const rain = r.rain * (1 - (r.shed ?? 0)); return Math.min(1, Math.max(0, wet + h * (rain > 0.05 ? 3.5 * rain : r.fire > 0.2 ? -2.5 : r.roof > 0.5 ? -0.7 : -0.45))) }
/** One small step of his body: h hours. */
export function step(b: Body, r: Round, h: number, t: number): void {
  const add = (k: 'food' | 'water' | 'warm' | 'health', much: number) => { b[k] = Math.min(100, Math.max(k === 'health' ? HEALTH_ENDS : 0, b[k] + much)) }
  const use = r.asleep ? ASLEEP : 1
  add('food', (-100 / FOOD_LASTS) * use * h * (b.warm < 30 ? 1.25 : 1)) // the cold eats too
  add('water', (-100 / WATER_LASTS) * use * h)
  b.wet = wetAfter(b.wet, r, h)
  add('warm', h * Math.min(35, Math.max(-22, (felt(r) - COMFORT) * (felt(r) > COMFORT ? 3 : 1.7) - (r.fire > 0.3 ? 5 : 14) * b.wet)))
  // Long cold, or fur that stays wet in the cold, makes him ill.
  b.chill = Math.min(1, Math.max(0, b.chill + h * (b.warm < 15 ? 0.14 : b.warm < 35 && b.wet > 0.5 ? 0.06 : -0.08)))
  if (b.sick && t >= b.sick) b.sick = 0
  else if (!b.sick && b.chill >= 1) { b.sick = t + SICK_FOR * HOURS; b.chill = 0 }
  if (b.sick && (r.asleep || r.still) && b.warm > 45) b.sick -= h * HOURS * 0.7 // warm rest makes it shorter
  b.hurt = Math.max(0, b.hurt - h / (r.dirty ? 160 : 80))
  const sum = all(b, r)
  if (b.health <= HEALTH_ENDS || b.fade > 0) b.fade = Math.min(1, Math.max(0, (b.fade ?? 0) + fading(b, r) * h))
  if (sum < 0 || !(b.fade > 0)) add('health', sum * h * (sum > 0 && b.health < 45 ? SLOWER : 1))
  if (r.most !== undefined) b.health = Math.max(HEALTH_ENDS, Math.min(b.health, r.most))
  const to = frightens(b, r, sum), was = b.fear ?? 0
  b.fear = was + (to - was) * (1 - Math.exp(-h / (to > was ? 1 : r.fire > 0.3 || r.walls > 0.5 ? 2 : 4)))
}
/**
 * Time in which he has no mind: the body moves by chance, and what comes of it is not his doing. So nothing in it brings him nearer to death.
 * He gets hungry, thirsty and cold as on any day, but never so much that it harms him.
 */
export function spared(b: Body, was: Body): Body {
  const least = (k: 'food' | 'water' | 'warm') => Math.max(b[k], Math.min(was[k], 30))
  return { ...b, food: least('food'), water: least('water'), warm: least('warm'), health: Math.max(b.health, was.health), fade: Math.min(b.fade, was.fade), sick: was.sick && b.sick, chill: Math.min(b.chill, Math.max(was.chill, 0.5)) }
}
/** Under these he is afraid to die of it: the critical step of src/shared/need.ts. A test holds them together. */
export const EDGES_OF_FEAR = { food: 10, water: 12 } as const
/** How much fear belongs to this moment, 0 to 100. Only real danger gives it, and the dark makes it more. When nothing harms him any more, it goes away by itself, also while he is still weak or very old. */
function frightens(b: Body, r: Round, sum: number): number {
  const bad = Math.max(
    b.health <= HEALTH_ENDS || b.fade > 0 ? (sum < 0 ? 95 : 30) : b.health < 20 ? (sum < 0 ? 75 : atLimit(b, r) ? 10 : 20) : b.health < 45 && sum < 0 ? 40 : 0,
    b.water <= 0 || (r.felt && b.water < EDGES_OF_FEAR.water) ? 45 : 0, b.food <= 0 ? 42 : r.felt && b.food < EDGES_OF_FEAR.food ? 40 : 0, b.warm < 5 ? 60 : b.warm < 15 ? 42 : 0, b.hurt > 0.3 ? 32 : 0, r.rain > 0.7 && r.wind > 0.8 ? 42 : 0, 34 * (r.dread ?? 0),
  )
  const dark = r.dark && !r.lamp && r.fire < 0.2 && r.walls < 0.6 ? 14 : 0
  return Math.min(100, (bad + dark) * (r.asleep ? 0.6 : 1) * (r.fire > 0.3 && b.health >= 20 ? 0.7 : 1))
}
const HOURS = 8 * 3_600_000 / 24

/** How near a fire is, 0 to 1. A fire inside warms the whole house. */
export const nearFire = (fires: { x: number; z: number; until: number }[], [x, z]: Pt, t: number, inside = false) => Math.max(0, ...fires.filter(f => f.until > t).map(f => { const d = Math.hypot(f.x - x, f.z - z); return d < 1.6 ? 1 : d < (inside ? 4 : 3) ? (inside ? 0.75 : (3 - d) / 1.4) : 0 }))
