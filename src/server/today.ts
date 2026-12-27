/**
 * What his paws did with the day, for the request of the night: what they made or went on with, or that they made nothing, and what the last thing was.
 * With it goes the step of his plan that he does much for and that stays open. Only facts, no advice and no numbers. It reads, and changes nothing.
 */
import { dayNumber, HOUR } from '../shared/clock.ts'
import { list, plainOf, stuff, STUFF } from '../shared/craft.ts'
import type { DriveFile } from '../shared/drive.ts'
import type { State } from '../shared/state.ts'
import { isTrap } from './belly.ts'
import { howFills } from './forage.ts'
import type { Drives } from './drives.ts'
import { sayable } from './sayable.ts'
import { isDeed } from '../shared/speech.ts'
import { brief, openStep, type Wish } from './wishes.ts'

/** An event of the world in which something came from his paws. To gather, to eat and to put wood on a fire is each day's life. */
const PAWS = /^(Built|Worked on|Mended|Made(?! the sky)|Cooked|Dried|Burned a pot|Planted|Wrote a text|Drew|Dug a hole|Closed a hole|Cut (down|at) a tree|Laid (?!down|earth))\b/
/** Speech is none of it: a visitor can be called Drew. */
export const fromPaws = (event: string) => isDeed(PAWS, event)
const MOST = 4 // things in one line, the last ones
export const AGO = ['today', 'yesterday', 'two days ago', 'three days ago', 'four days ago', 'five days ago', 'six days ago']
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
  const none = events.some(e => isDeed(/^Tried (something|to )/, e.text)) ? 'Today your paws tried something, and they made nothing.' : way ? 'Today your paws made nothing.' : 'Nothing came from your paws today.'
  if (!last) return none
  const ago = AGO[day - dayOf(born, last.at)] ?? 'many days ago', made = /^(?:Made|Built) (.+)$/.exec(last.text) && did(last.text).replace(/^\w+ /, '')
  if (!last.sure) return `${none} The last thing that you remember of them: they ${did(last.text)}.`
  return way && made ? `${none} The last thing that they made was ${made}, ${ago}.` : `${none} ${big(ago)} they ${did(last.text)}, and nothing since then.`
}
/** Only with "turns", for the night. What he met or did today for the first time, by the names under which drive.ts keeps it. Food is none of it: that has its own lines. */
export function newToday(s: State, f: DriveFile, from: number): string {
  const all = Object.entries(f.used).filter(([, h]) => h.n === 1 && h.at >= from).sort((a, b) => a[1].at - b[1].at).map(([k]) => k), out = [...new Set(all.flatMap(k => named(s, k) ?? []))].slice(-MOST_NEW)
  return out.length ? `New to you today: ${list(out.map(sayable))}.` : !all.length && f.from !== undefined && f.from < from ? 'Nothing that you met today was new to you.' : ''
}
const MOST_NEW = 6, SEEN = /^(hedgehog|squirrel|fox|bat|butterfly|magpie|owl|duck|hare|deer|mist|rainbow)$/
const names = (of: string) => of.split(',').filter(k => STUFF[k] && !stuff(k).food).map(plainOf)
/** "try tie grass,stick" is "to tie long grass and sticks". undefined: it has no words that he would use, or it is about food. */
export function named(s: State, key: string): string | undefined {
  const [, act, of] = /^try (\S+) (.+)$/.exec(key) ?? []
  if (act) { const all = names(of!); return all.length && all.length === of!.split(',').length ? `to ${act} ${list(all)}` : undefined }
  const built = /^build (.+)$/.exec(key)?.[1], got = /^gather (.+)$/.exec(key)?.[1], place = /^-?\d+,-?\d+:(?!drank)(.+)$/.exec(key)?.[1], item = s.items.find(i => i.id === key)
  if (built) return /trap|rack/.test(built) ? undefined : `to build ${/^[aeiou]/.test(built) ? 'an' : 'a'} ${built}`
  if (got) return names(got)[0]
  return place ? (/^\p{Lu}/u.test(place) ? place : `the ${place}`) : item ? (/^\p{Lu}/u.test(item.name) ? item.name : `the ${item.name}`) : SEEN.test(key) ? `the ${key}` : undefined
}
/** What he ate today and how that fills him, and what hangs or lies ready beside it. Only from what he ate himself and was well after. */
export function filledToday(s: State, from: number): string {
  const eaten = new Set(s.events.filter(e => e.at >= from && isDeed('Ate ', e.text)).map(e => e.text.slice(4))), ate = Object.keys(STUFF).filter(k => stuff(k).food && eaten.has(plainOf(k))), well = Object.keys(s.known).filter(k => k.startsWith('well ') && STUFF[k.slice(5)]).map(k => k.slice(5)), best = well.sort((a, b) => stuff(b).food! - stuff(a).food!)[0]
  const out = [ate.length && `Today you ate ${list(ate.map(fire))}.`, howFills(s, [...ate, ...(best ? [best] : [])])]
  if (best) for (const b of s.built) {
    const has = s.heaps.filter(h => h.in === b.id).flatMap(h => Object.entries(h.has)).filter(([k, o]) => stuff(k).food && o.n > 0), sum = has.reduce((n, [k, o]) => n + stuff(k).food! * o.n, 0)
    if (isTrap(b) || !sum || sum >= stuff(best).food! || has.some(([k]) => k === best)) continue
    out.push(`All that ${/rack/.test(b.what) ? 'hangs' : 'lies'} at the ${b.name} fills you less than one ${best.startsWith('cooked ') ? `${stuff(best.slice(7)).one} from the fire` : stuff(best).one}.`)
  }
  return out.filter(Boolean).join(' ')
}
const fire = (k: string) => (k.startsWith('cooked ') ? `${plainOf(k.slice(7))} from the fire` : plainOf(k))
/** The open step for which he did something again and again for some days. */
export function stays(drives: Drives, w: Wish | undefined, lived: number): string {
  const step = openStep(w)?.text
  return step && drives.stuck(step, lived) ? `For some days you have done something for this step of your plan again and again, and it is still open: ${brief(step).replace(/[\s.]+$/, '')}.` : ''
}
