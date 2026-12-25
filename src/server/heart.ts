import { DAY, HOUR, hourOf } from '../shared/clock.ts'
import type { Heart } from '../shared/senses.ts'
import { LOW, type Needs, type State } from '../shared/state.ts'
import { chance } from '../shared/weather.ts'
import { isSpeech } from './speech.ts'

const MADE = /^(Made|Built|Worked on|Mended|Cooked|Wrote a text|Drew|Burned a pot|Planted)\b/
/** Has anything come out of his paws in the last day? */
export const madeOf = (s: State, now: number) => s.events.some(e => now - e.at < DAY && MADE.test(e.text) && !isSpeech(e.text))

const BLOCK = 2 * HOUR
/** Nobody aches at each moment of a year. To be alone comes over him for an hour or two and lets go again: mostly in the evening, and when a voice has gone. */
export function aches(s: State, now: number): boolean {
  const h = hourOf(now), last = s.heard.at(-1) ?? -Infinity, gone = now - last
  return chance(Math.floor(now / BLOCK), 611) < (h >= 18 || h < 2 ? 0.5 : 0.12) + (gone > 2 * HOUR && gone < 1.5 * DAY ? 0.3 : 0)
}
/** What his heart lacks, only as far as he feels it now and as it is true. The need itself stays as it is. */
export function heart(s: State, n: Needs, now: number): Record<Heart, number> {
  const quiet = (v: number) => Math.max(v, LOW + 10)
  return { calm: n.calm, fun: n.fun, company: aches(s, now) ? n.company : quiet(n.company), purpose: madeOf(s, now) ? quiet(n.purpose) : n.purpose }
}
