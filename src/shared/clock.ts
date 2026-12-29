/** His own time. One day for him is 8 hours outside, so his clock goes 3 times as fast. */
export const DAY = 8 * 3_600_000
/** One hour of his day, in milliseconds outside. */
export const HOUR = DAY / 24
export const MINUTE = HOUR / 60
/** So many times as fast goes a night that the owner makes short. */
export const FAST = 60
const MIDNIGHT = 6 * 3_600_000 // one of his midnights, after 1970-01-01 00:00 UTC. So he is awake in the evening in Oslo.
export const DAWN = 6, DUSK = 20 // the sun rises and sets
export const LIGHT = 5.6, DARK = 20.4 // from here on it looks light, or dark
export const EVE = 16 // only with "evening": from this hour a sleep can be a nap before his night, and what the owner wants for the night counts until the light

export const dayOf = (now: number) => Math.floor((now - MIDNIGHT) / DAY)
/** The hour of his day, 0 to 24. */
export const hourOf = (now: number) => (((now - MIDNIGHT) % DAY) + DAY) % DAY / HOUR
/** Day 1 is the day he was born. */
export const dayNumber = (born: number, now: number) => dayOf(now) - dayOf(born) + 1
/** Time outside until an hour of his day comes next. */
export const until = (hour: number, now: number) => (((hour - hourOf(now)) % 24 + 24) % 24) * HOUR
export function clockTime(now: number): string {
  const m = Math.floor(hourOf(now) * 60 + 1e-6)
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
/** The same time in words, for him. He has no clock. */
export function timeWords(now: number): string {
  const h = hourOf(now)
  return h < 4 ? 'deep in the night' : h < 8 ? 'early in the morning' : h < 10 ? 'in the morning' : h < 12 ? 'late in the morning' : h < 14 ? 'in the middle of the day' : h < 17.5 ? 'in the afternoon' : h < 20 ? 'in the evening' : h < 22 ? 'late in the evening' : 'in the night'
}
export function partOfDay(now: number): string {
  const h = hourOf(now)
  return h < LIGHT || h >= 22 ? 'night' : h < 10 ? 'morning' : h < 12 ? 'late morning' : h < 14 ? 'midday' : h < 17.5 ? 'afternoon' : 'evening'
}

/** Height of the sun in degrees above the horizon, and its compass direction. The season gives other hours: see sunAt in seasons.ts. */
export function sun(now: number, dawn = DAWN, dusk = DUSK, high = 48): { elevation: number; azimuth: number } {
  const h = hourOf(now), long = dusk - dawn
  const elevation = h >= dawn && h < dusk ? high * Math.sin((Math.PI * (h - dawn)) / long) : -34.3 * Math.sin((Math.PI * ((h - dusk + 24) % 24)) / (24 - long))
  return { elevation, azimuth: (90 + (180 * (h - dawn)) / long + 360) % 360 }
}
