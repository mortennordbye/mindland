/** The weather is a function of time, so the world and all windows agree. It is mild: this is a garden. The hours are hours of his day. */
import { dayOf, HOUR, hourOf } from './clock.ts'

const BLOCK = 4 * HOUR
/** A number from 0 to 1 that belongs to n. */
export function chance(n: number, salt: number): number {
  let h = Math.imul(n ^ (salt * 0x9e3779b1), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32
}

/** Rain from 0 to 1. In about one of six parts of the day there is one shower. */
export function rain(now: number): number {
  const n = Math.floor(now / BLOCK), at = now - n * BLOCK
  if (chance(n, 1) > 0.17) return 0
  const long = (0.7 + 1.8 * chance(n, 2)) * HOUR, start = (BLOCK - long) * chance(n, 3), rise = HOUR / 4
  const k = Math.min(1, Math.max(0, Math.min(at - start, start + long - at) / rise))
  return k * (0.45 + 0.55 * chance(n, 4))
}

/** Degrees Celsius: coldest at 4 in the night, warmest at 16. The season gives the rest: see degreesAt in seasons.ts. */
export function degrees(now: number, warm = 0, swing = 6): number {
  return 12 + warm - swing * Math.cos(((hourOf(now) - 4) / 12) * Math.PI) - 3 * rain(now) + 3 * (chance(dayOf(now), 5) - 0.5)
}
