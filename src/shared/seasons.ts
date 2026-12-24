/**
 * The slow year. One year is 48 of his days, 12 in each season: 16 days outside, so each season lasts 4.
 * It is long enough to get used to a season, and short enough that he lives to see it come back. He was born on the first day of spring.
 */
import { DAWN, DAY, DUSK, HOUR, hourOf, sun } from './clock.ts'
import { chance, degrees, rain as own } from './weather.ts'
import { skyAt, type Sky } from './hand.ts'

export const YEAR = 48, MOON = 8 // the days of a year, and from one full moon to the next
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const
/** The one whose year it is. away: the time in which he waited because of us. His year waited too, so he never wakes in a winter that he could not get ready for. Day and night follow the clock. */
export type Since = { born: number; away?: number; sky?: Sky[] } // sky: weather that was sent for a time, see hand.ts
const days = (now: number, { born, away = 0 }: Since) => (now - away - (born - hourOf(born) * HOUR)) / DAY
/** The day of the year, from 0 to 48. */
export const yearDay = (now: number, life: Since) => ((days(now, life) % YEAR) + YEAR) % YEAR
export const seasonOf = (now: number, life: Since) => SEASONS[Math.floor(yearDay(now, life) / (YEAR / 4))]!

/** warm: degrees more or less. swing: between day and night. leaves, fall (yellow), flowers, snow: 0 to 1. dawn and dusk: hours. */
const KEYS = ['warm', 'swing', 'leaves', 'fall', 'flowers', 'snow', 'dawn', 'dusk'] as const
export type Year = Record<(typeof KEYS)[number], number>
const TABLE: [day: number, ...number[]][] = [
  [0, -1, 6, 0.85, 0, 0.75, 0, 6.6, 19.2],
  [6, 1, 6, 1, 0, 1, 0, 6.3, 19.8],
  [14, 5, 6, 1, 0, 1, 0, 6, 20.5],
  [22, 4, 6, 1, 0.05, 0.8, 0, 6.3, 20],
  [28, -1, 5, 0.95, 0.75, 0.4, 0, 6.7, 19.2],
  [33, -5, 4, 0.6, 1, 0.1, 0, 7.1, 18.5],
  [37, -9, 3, 0.2, 1, 0, 0, 7.4, 18.1],
  [38.5, -12, 3, 0.07, 1, 0, 1, 7.5, 18],
  [44, -12, 3, 0.05, 1, 0, 1, 7.3, 18.2],
  [46, -5, 5, 0.3, 0, 0.2, 0, 7, 18.7],
  [48, -1, 6, 0.85, 0, 0.75, 0, 6.6, 19.2],
]
/** What the season does at this time. Everything goes slowly from one row to the next. */
export function yearAt(now: number, life: Since): Year {
  const d = yearDay(now, life), i = TABLE.findIndex(r => r[0] > d), a = TABLE[i - 1]!, b = TABLE[i]!, k = (d - a[0]) / (b[0] - a[0])
  return Object.fromEntries(KEYS.map((key, j) => [key, a[j + 1]! + (b[j + 1]! - a[j + 1]!) * k])) as Year
}

/** The sun of the season: short low days in winter, long high ones in summer. */
export function sunAt(now: number, life: Since) {
  const y = yearAt(now, life)
  return sun(now, y.dawn, y.dusk, 48 - 6 * (DUSK - DAWN + 0.5 - (y.dusk - y.dawn)))
}
/** It looks light between these hours. */
export const lightHours = (now: number, life: Since) => { const y = yearAt(now, life); return { from: y.dawn - 0.4, to: y.dusk + 0.4 } }
export const isLight = (now: number, life: Since) => { const h = hourOf(now), l = lightHours(now, life); return h >= l.from && h < l.to }

/** The rain of this land, and what was sent: a shower, or a clear sky. */
const rain = (now: number, life?: Since) => (life?.sky?.length ? Math.max(own(now) * (1 - skyAt('sun', now, life.sky)), 0.75 * skyAt('rain', now, life.sky)) : own(now))
const cold = (now: number, life: Since) => { const d = yearDay(now, life); return d >= 37 && d < 45 }
export const degreesAt = (now: number, life: Since) => { const y = yearAt(now, life); return degrees(now, y.warm, y.swing) + 3 * (own(now) - rain(now, life)) }
/** In winter it snows and does not rain. The first snow always comes, in the first night of the winter. */
export function snowfall(now: number, life: Since): number {
  if (!cold(now, life)) return 0
  const d = yearDay(now, life)
  return Math.max(0.8 * rain(now, life), 0.7 * Math.min(1, Math.max(0, Math.min(d - 37, 38.4 - d) * 6)))
}
export const rainAt = (now: number, life: Since) => (cold(now, life) ? 0 : rain(now, life))
/** How wet it makes him and the soil. Snow on fur is almost dry. */
export const wetness = (now: number, life: Since) => (cold(now, life) ? 0.25 * rain(now, life) : rain(now, life))

/** White frost on the grass, 0 to 1: after a cold night, until the sun has stood in the sky for a while. The ground is some degrees colder than the air. Under snow and in the rain there is none. */
export function frost(now: number, life: Since): number {
  const y = yearAt(now, life), h = hourOf(now)
  if (h > 12 || y.snow > 0.3 || rain(now, life) > 0) return 0
  return Math.min(1, Math.max(0, (4.5 - degreesAt(now, life)) / 2)) * Math.min(1, Math.max(0, (y.dawn + 3.5 - h) / 1.5))
}

/** 0 is the new moon, 0.5 the full moon. */
export const moonPhase = (now: number, life: Since) => (((days(now, life) + 2.5) / MOON) % 1 + 1) % 1
export const moonLight = (now: number, life: Since) => (1 - Math.cos(2 * Math.PI * moonPhase(now, life))) / 2
/** The moon goes over the garden from the evening to the morning. */
export function moonAt(now: number, life: Since) {
  const y = yearAt(now, life), k = (((hourOf(now) - y.dusk + 24) % 24) / (24 - y.dusk + y.dawn))
  return { elevation: 14 + 24 * Math.sin(Math.PI * Math.min(1, k)), azimuth: 130 + 100 * Math.min(1, k) }
}

const bell = (x: number, a: number, b: number, c: number) => Math.max(0, x < b ? (x - a) / (b - a) : (c - x) / (c - b))
/** Mist lies in the garden on some mornings, most often in autumn. */
export function mist(now: number, life: Since): number {
  const y = yearAt(now, life), n = Math.floor(days(now, life))
  const sent = 0.9 * skyAt('fog', now, life.sky), clear = 1 - skyAt('sun', now, life.sky)
  return Math.max(sent, chance(n, 11) < 0.25 + 0.3 * y.fall ? clear * (0.6 + 0.4 * chance(n, 12)) * Math.min(1, 1.6 * bell(hourOf(now), y.dawn - 1.5, y.dawn + 0.2, y.dawn + 3)) : 0)
}
/** A rainbow after some showers, when the sun is not too high. */
export function rainbow(now: number, life: Since): number {
  const e = sunAt(now, life).elevation, wet = rain(now, life)
  if (e < 3 || e > 41 || wet > 0.35 || cold(now, life)) return 0
  const sent = skyAt('bow', now, life.sky)
  if (sent > 0) return sent * Math.min(1, (41 - e) / 5)
  for (let i = 1; i <= 14; i++) {
    const t = now - (i * HOUR) / 10
    if (rain(t, life) > 0.35) return chance(Math.floor(t / DAY), 13) < 0.5 ? Math.min(1, (0.35 - wet) * 4) * Math.min(1, (15 - i) / 8) * Math.min(1, (41 - e) / 5) : 0
  }
  return 0
}
/** The wind, from 0 to 1. It changes slowly, and a shower brings more. */
export function wind(now: number, life?: Since): number {
  const n = now / (2 * HOUR), i = Math.floor(n), k = n - i, e = k * k * (3 - 2 * k)
  return Math.min(1, chance(i, 14) ** 2 * (1 - e) + chance(i + 1, 14) ** 2 * e + 0.5 * rain(now, life) + 0.8 * skyAt('wind', now, life?.sky))
}
