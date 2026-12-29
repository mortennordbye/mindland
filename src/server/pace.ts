/** When he thinks again. The rest follows what happened: very short after acts that went well, short after a look and after what failed, long when nothing is new or when he goes round with the same stuff. It also says when a chain of acts stops, and it keeps the cost of the day under the limit. Pure. Only with "pace". */
import type { NeedStep } from '../shared/need.ts'
import { isStrange, STAR } from '../shared/hand.ts'
import { isSpeech } from '../shared/speech.ts'
import type Anthropic from '@anthropic-ai/sdk'
import { priceOf, type Purse } from './cost.ts'
import { LONG_ANSWER } from './long.ts'

/** What the last thought came to. at: when the last act of it was over, or the thought itself. took: milliseconds outside. news: something that he did not make. step: the step of his worst need. newLines: new lines in the last look. still: looks in a row without a new line, 0 when the last one had some. round: how often the stuff that he moved lay just so lately, see rounds.ts. */
export type Last = { at: number; acts: { name: string; ok: boolean; worked: boolean; took: number }[]; news: boolean; step: NeedStep; newLines: number; still: number; round?: number }
/** gap: the pause of today, THOUGHT_GAP_SECONDS. near: the longest one while somebody watches and the money allows it. dream: dollars that one more dream can cost. Without it DREAM. */
export type Rests = { gap: number; near: number; watched: boolean; dream?: number }

export const SOON = 4_000, QUICK = 15_000, AFTER = 40_000 // after acts that went well and took time, after what took no time, failed or hurts, and after a thought without an act
export const STILLER = [1, 2, 4] as const // times gap, when nothing was new once, twice, and more often
export const ROUND = 2 // so many times the same stuff lay just so, and it is a round of no use
export const NO_TIME = 5_000 // an act that took less than this took no time
/**
 * The governor. A line goes up through the day of the purse, from FIRST of the limit to REST, or to CAREFUL while somebody watches. What is over CAREFUL is for voices.
 * Under the line the rest follows what happened. Over it he waits until the line is where the money is, but not longer than the money that is left asks for, and never longer than HELD: a day of such rests costs that part of the limit.
 * FIRST leaves room for two dreams just after midnight, which cost up to 0.08 of a dollar each. With 0.05 he stood still for minutes after each act until noon.
 */
export const FIRST = 0.2, REST = 0.75, CAREFUL = 0.8, HELD = 0.2
export const THOUGHT = 0.0012, DREAM = 0.025 // dollars: a dear thought, not the usual one (438 real ones cost 0.00057 on average with the cache of an hour, see mind.ts). It counts only over the line, and it is dear so that dear thoughts do not use the money of the voices. And what the line leaves free for a dream just before midnight (a tenth of the limit at most)
const DREAM_READS = 15_000 // tokens. The longest dream so far had about 12,500
/** What one dream can cost with "sense", where it thinks longer: a long day before it, and the longest answer, by the prices of this model. Of it the line leaves a fifth of the limit free at most. */
export const dreamCost = (model: string): number => priceOf(model, { input_tokens: DREAM_READS, output_tokens: LONG_ANSWER } as Anthropic.Usage)
/** For each act that is left in a chain that stopped: something came that he did not make, or only an act did not work. Then what is in his head and what he says goes on. */
export const STOPPED = 'You did not do it. Something came between.', LEFT = 'You did not do it.'

const DAY_OUT = 24 * 3_600_000

/** The rest that what happened asks for. */
function natural(last: Last | undefined, gap: number): number {
  if (!last) return gap
  const { acts, news, step, newLines, still, round = 0 } = last, act = acts.length > 0, hurts = step >= 3, quick = Math.min(QUICK, gap), after = Math.min(AFTER, gap)
  if (news) return quick
  if (hurts) return still < 2 && round < ROUND ? quick : after
  if (still >= 2 || (!act && !newLines)) return gap * STILLER[Math.min(Math.max(still, 1), STILLER.length) - 1]! // also when he only looks again and again
  if (!act) return after
  if (round >= ROUND) return round === ROUND ? after : gap * (round > ROUND + 1 ? 2 : 1)
  return acts.every(a => a.ok && a.worked) && acts.some(a => a.took >= NO_TIME) ? Math.min(SOON, gap) : quick // a row that failed is no quick one, also when he spoke or felt something after it. This is the brake against fast rounds
}

/** How long the money lets him wait: 0 under the line. Never longer than until midnight, because then there is new money. */
function held({ today, limit }: Pick<Purse, 'today' | 'limit'>, gone: number, share: number, dream?: number): number {
  const left = (1 - gone) * DAY_OUT
  if (!(limit > 0) || !(today >= 0)) return left // nobody knows what he has
  const from = FIRST * limit, to = share * limit - (dream === undefined ? Math.min(DREAM, limit / 10) : Math.min(dream, limit / 5)), over = today - (from + (to - from) * gone)
  if (over <= 0) return 0
  const behind = (over / (to - from)) * DAY_OUT, spread = today < to ? (THOUGHT * left) / (to - today) : Infinity
  return Math.min(behind, spread, (THOUGHT * DAY_OUT) / (HELD * limit), left)
}

/** The rest after `last.at`, in milliseconds outside. dayGone: dayGone(last.at), so that the rest stays the same while he waits; dayGone(now) without a last. last: undefined after a new start. While somebody watches it is never more than near, as long as the money is under the line for that. A voice does not come here: it ends each wait. */
export function gapAfter(last: Last | undefined, purse: Pick<Purse, 'today' | 'limit'>, dayGone: number, rests: Rests): number {
  const { gap, near, watched, dream } = rests, rest = natural(last, gap), gone = Math.min(1, Math.max(0, dayGone || 0))
  return Math.max(watched ? Math.min(rest, near) : rest, held(purse, gone, watched ? CAREFUL : REST, dream))
}

const oslo = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Oslo', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' })
/** The part of the day of the purse that is over, 0 to 1. Its day is the one of dayIn() in cost.ts. By the clock on the wall, so it is an hour wrong for some hours on the two days when the clocks change. */
export function dayGone(now: number): number {
  const [h, m, s] = oslo.format(now).split(':').map(Number) as [number, number, number]
  return ((h * 60 + m) * 60_000 + s * 1000 + (((now % 1000) + 1000) % 1000)) / DAY_OUT
}

/** What he sees on his way without looking for it: an animal, a trace, smoke. Not the land far away, old cuts and flowers, which do not go away. And what breaks, burns or hurts him. */
const COMES = /^(Saw (?!.* far away$|old cuts |new flowers )|Saw smoke |A pot broke |The (cover of the shelter|floor) burned|The (dam broke|tower of stones fell)$|.+ fell to pieces$|Became ill|Got a small wound$|Was (in danger|almost dead) from |Was woken |Woke up all at once$|A mailbox stands )/
/** The events that he did not make: a voice, an animal, the weather. events: what came since the act began. */
export function notHis(events: readonly string[]): string[] { return events.filter(e => isSpeech(e) || isStrange(e) || e === STAR || COMES.test(e)) }
/** Does the rest of the chain stop after this act? news: notHis(). was, is: the step of his worst need before and after it. A need that lets go stops nothing: he eats, and then he drinks. */
export function stopsChain(act: { ok: boolean; worked: boolean }, news: readonly string[], was: NeedStep, is: NeedStep): boolean { return !act.ok || !act.worked || news.length > 0 || is > was }
