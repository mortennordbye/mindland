/**
 * How old he is, how far he is from death, and how he died. The world and the windows use the same rules.
 * One of his years is 48 of his days. He lives about 80 of them, and nobody knows the day. Time in which his body waited because of us makes him no older.
 */
import { DAY, dayNumber } from './clock.ts'
import type { Body } from './body.ts'
import { chance } from './weather.ts'

const YEAR = 48 * DAY
export const GROWN = 18, GREY = 58, OLD = 68 // his years
/** away: the time in which his body waited. fade: see body.ts. */
type One = { born: number; away?: number }
export type Died = { at: number; why: string; grave: [number, number] } // grave: where it is later

const ramp = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
export const yearsOf = (s: One, now: number) => Math.max(0, now - s.born - (s.away ?? 0)) / YEAR
/** 0 until his face gets grey, 1 when he is very old. For his face, his steps, his sleep and his strength. */
export const oldness = (s: One, now: number) => ramp(54, 78, yearsOf(s, now))
/** About how many years this body has in it. Each life has another number. Nobody is told. */
export const spanOf = (s: One) => 76 + 8 * chance(Math.floor(s.born / 1000) % 1e9, 91)
/** The most health that he can have. Late in life it gets less for years, and in the last weeks it goes to nothing. So a death by age can be seen long before. */
export function mostHealth(s: One, now: number): number {
  const y = yearsOf(s, now), end = spanOf(s)
  return Math.max(0, y < 60 ? 100 : y < end - 0.7 ? 100 - 55 * ramp(60, end - 0.7, y) : 45 * Math.min(1, (end - y) / 0.7))
}

export const WEAK = 45, DANGER = 20 // of his health
export type Step = 'well' | 'weak' | 'danger' | 'dying' | 'dead'
export const stepOf = (s: { body: Pick<Body, 'health' | 'fade'>; died?: Died | null }): Step => (s.died ? 'dead' : (s.body.fade ?? 0) > 0 ? 'dying' : s.body.health < DANGER ? 'danger' : s.body.health < WEAK ? 'weak' : 'well')
/** 0 when he is well, 1 at the end. For how he stands and walks. */
export const frailty = (b: Pick<Body, 'health' | 'fade'>) => 0.75 * (1 - ramp(14, 50, b.health)) + 0.25 * Math.min(1, 3 * (b.fade ?? 0))

/** So long he lies there before there is a grave. */
export const LIES = DAY
export const graveOf = (s: { died?: Died | null }, now: number) => (s.died && now - s.died.at > LIES ? s.died.grave : undefined)
/** For the grave and the window: the days that he lived. */
export const daysOf = (s: { born: number; died?: Died | null }) => { const n = s.died ? Math.max(1, dayNumber(s.born, s.died.at)) : 0; return `${n} ${n === 1 ? 'day' : 'days'}` }
