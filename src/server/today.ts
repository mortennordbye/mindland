/**
 * What his paws did with the day, for the request of the night: what they made or went on with, or that they made nothing, and what the last thing was.
 * With it goes the step of his plan that he does much for and that stays open. Only facts, no advice and no numbers. It reads, and changes nothing.
 */
import { dayNumber, HOUR } from '../shared/clock.ts'
import { list } from '../shared/craft.ts'
import type { Drives } from './drives.ts'
import { sayable } from './grown.ts'
import { isSpeech } from './speech.ts'
import { brief, type Wish } from './wishes.ts'

/** An event of the world in which something came from his paws. To gather, to eat and to put wood on a fire is each day's life. */
const PAWS = /^(Built|Worked on|Mended|Made(?! the sky)|Cooked|Dried|Burned a pot|Planted|Wrote a text|Drew|Dug a hole|Closed a hole|Cut (down|at) a tree|Laid (?!down|earth))\b/
/** Speech is none of it: a visitor can be called Drew. */
export const fromPaws = (event: string) => PAWS.test(event) && !isSpeech(event)
const MOST = 4 // things in one line, the last ones
const AGO = ['today', 'yesterday', 'two days ago', 'three days ago', 'four days ago', 'five days ago', 'six days ago']
const big = (t: string) => t[0]!.toUpperCase() + t.slice(1)
/** "Made 3 ropes" becomes "made ropes", and what the night joined ("Worked on the mat more than once.") loses its count. */
const did = (event: string) => sayable(`${event[0]!.toLowerCase()}${event.slice(1)}`).replace(/( more than once)?\.$/, '').replace(/\ba thing: (?=(.))/, (_, c: string) => (/[aeiou]/i.test(c) ? 'an ' : 'a ')).replace(/\b\d+ (?=\p{L})/gu, '')
/** His day goes on after midnight, until he sleeps. */
const dayOf = (born: number, at: number) => dayNumber(born, at - 5 * HOUR)

export type Paws = { at: number; text: string }
/** events: what happened since the last night. last: the last thing from his paws. sure: the world wrote it down. Else it comes from his memory, and that does not hold on which day it was. */
export function paws(events: readonly Paws[], last: (Paws & { sure?: boolean }) | undefined, born: number, now: number): string {
  const work = events.filter(e => fromPaws(e.text)).map(e => e.text), day = dayOf(born, now), way = day % 2
  if (!work.length && last?.sure && dayOf(born, last.at) === day) work.push(last.text) // from this morning, before he slept or came back
  const done = [...new Set(work.filter(t => !/^Worked on /.test(t) || !work.some(o => /^Built /.test(o) && o.slice(6) === t.slice(10))).reverse().map(did))].slice(0, MOST).reverse()
  if (done.length) return `${way ? 'Today your paws' : 'This came from your paws today: they'} ${list(done)}.`
  const none = events.some(e => /^Tried (something|to )/.test(e.text)) ? 'Today your paws tried something, and they made nothing.' : way ? 'Today your paws made nothing.' : 'Nothing came from your paws today.'
  if (!last) return none
  const ago = AGO[day - dayOf(born, last.at)] ?? 'many days ago', made = /^(?:Made|Built) (.+)$/.exec(last.text) && did(last.text).replace(/^\w+ /, '')
  if (!last.sure) return `${none} The last thing that you remember of them: they ${did(last.text)}.`
  return way && made ? `${none} The last thing that they made was ${made}, ${ago}.` : `${none} ${big(ago)} they ${did(last.text)}, and nothing since then.`
}
/** The open step for which he did something again and again for some days. */
export function stays(drives: Drives, w: Wish | undefined, lived: number): string {
  const step = w?.plan?.find(s => !s.done && !s.gone)?.text
  return step && drives.stuck(step, lived) ? `For some days you have done something for this step of your plan again and again, and it is still open: ${brief(step).replace(/[\s.]+$/, '')}.` : ''
}
