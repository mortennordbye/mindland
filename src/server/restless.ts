import { HOUR, MINUTE } from '../shared/clock.ts'
import { isDeed } from '../shared/speech.ts'

/** With "restless": legs that slept enough and have sat for long do not want to sit any longer. He feels it, and what he does then is his own. The world decides if his body is well enough for it. */
const FIRST = 0.5, LATER = 1 / 6, LOOKS_BACK = 4, MUCH = 1.5 // hours: a good rest, the shortest one when he has rested already, over so many hours, and what is a lot in that time
const ENOUGH = 1, GOOD = 0.4, AGAIN = 3, WORKED = 1 // hours: after so much rest in that time the next one does not hold, what counts as a good rest, how long until he sits with a reason once more, and so long after a rest his arms are heavy from work
/** So long he lies there when no sleep comes, and so long he sits when his legs do not want to. */
export const LIES = 10, UP = 3 // minutes
const WORK = /^(Built|Worked on|Mended|Cut|Felled|Dug|Took .* apart)\b/

type Rest = { start: number; to: number }
/** His rests that are over, as his saved events tell them. So they are the same after a new start of the program. A rest that began without a word was one in which no sleep came. */
export function restsIn(events: readonly { at: number; text: string }[], now: number): Rest[] {
  const out: Rest[] = []
  let sat: number | undefined, last = -Infinity
  for (const { at, text } of events) {
    if (at > now) break
    if (isDeed(/^Sat down/, text)) sat = at
    else if (text === 'Stood up again') { out.push({ start: sat ?? Math.max(last, at - LIES * MINUTE), to: at }); sat = undefined }
    else if (isDeed(/^(Went to sleep|Fell asleep|Woke up)/, text)) sat = undefined
    last = at
  }
  return out
}
/** The hours that he rested lately. */
const lately = (rests: readonly Rest[], now: number) => rests.reduce((n, r) => n + Math.max(0, r.to - Math.max(r.start, now - LOOKS_BACK * HOUR)), 0) / HOUR

/**
 * How he can sit down now. "up": he has rested much in these hours, and his legs do not let him sit any longer than UP. "good": he has worked since his last good rest, or something is here for which he sits (company), and then he has one good rest. "short": he sits as long as feels() lets him.
 * company: an animal is with him, or his food hangs over the fire. Each such rest comes once in some hours, else he would sit there all day.
 */
export function sitsDown(events: readonly { at: number; text: string }[], now: number, company: boolean): 'good' | 'short' | 'up' {
  const rests = restsIn(events, now), good = rests.findLast(r => r.to - r.start >= GOOD * HOUR)?.to ?? -Infinity
  if (now - (rests.at(-1)?.to ?? -Infinity) >= WORKED * HOUR && events.some(e => e.at > good && isDeed(WORK, e.text))) return 'good'
  if (company && now - good >= AGAIN * HOUR) return 'good'
  return lately(rests, now) >= ENOUGH ? 'up' : 'short'
}
/** What he feels when it is enough. good: this one is a good rest, whatever was before it. first: he had not rested before it. undefined: he can sit on. */
export function feels(events: readonly { at: number; text: string }[], start: number, now: number, good: boolean): { text: string; first: boolean } | undefined {
  const before = lately(restsIn(events, start), now), sat = (now - start) / HOUR
  if (sat < (good ? FIRST : Math.max(LATER, FIRST - before)) - 1e-9) return undefined
  return { first: before < LATER, text: before + sat >= MUCH ? 'Your legs are restless. You have been still for a long time in these hours, and you are not tired.' : 'Your legs became restless, and you are not tired.' }
}
/** Why he stood up again at once. */
export const upSays = (start: number) => ['Your legs do not want to be still. You have rested much in these hours, and you are not tired.', 'You sat down, and your legs did not want to sit. They have been still for a long time today, and they are not tired.'][Math.floor(start / MINUTE) % 2]!
