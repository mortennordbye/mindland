/**
 * How his acts ended that came to nothing, for the list of what he did. A conversation that starts again reads it, and so does the night: "Laid down 3 roots" alone does not say that they rolled off, and then he tries the same tray again.
 * It only reads: each act stands in the log with the answer that he got. What happened stays as it is, because many parts read it. Only with "sense".
 */
import { grows } from '../shared/grow.ts'
import { didFail } from '../shared/state.ts'
import { NO } from './acts.ts'
import { INSIDE } from './mind-tools.ts'
import type { Step } from './journal.ts'
import { cut } from './speech.ts'

type Line = { at: number; text: string }
type Did = NonNullable<Step['did']>[number]
const MOST = 5 // so many acts at the most that left nothing in what happened, the last ones
const AGAIN = ' It was so each time.'
/** What did not stay where he laid it, and where that was, when the answer says it. */
const FELL = /\b(?:does not stay on|slides down from) ((?:the |\p{Lu})[^.]+)\.|\b(?:falls?|slides?) (?:through|down|off|out)\b/u
const VAIN = /\b(nothing comes of it|stays on the spool|found no way to|You cannot carry it|not hang there|too far away|not know how to)\b|^You have nothing | (?:is|are) not done\. (?:All |.*You have [^.]*\bno [^.]*\.$)/
const WAS: Record<string, string> = { is: 'was', are: 'were', has: 'had', have: 'had', do: 'did', does: 'did', cannot: 'could not', stays: 'stayed', comes: 'came', here: 'there' }
/** These can also be the name of a thing, "the fish stand", so only after a word such as "you" or "it". */
const DOES: Record<string, string> = { can: 'could', stay: 'stayed', stand: 'stood', stands: 'stood', hold: 'held', carry: 'carried', know: 'knew', reach: 'reached', burns: 'burned' }
/** The same for a moment that is over: "There are no roots here now." */
const past = (text: string) => text.split(/("[^"]*")/).map((t, i) => (i % 2 ? t : t.replace(/ now(?=[.,])/g, '').replace(/(?<!\b(?:not|to|cannot) )\b[a-z]+\b/g, w => (Object.hasOwn(WAS, w) ? WAS[w]! : w)).replace(/(?<=\b(?:[Yy]ou|it|they|that) )[a-z]+\b/g, w => (Object.hasOwn(DOES, w) ? DOES[w]! : w)))).join('')
const sentences = (text: string) => text.match(/[^.!?]+[.!?]+/g)?.map(t => t.trim()) ?? [text]
const own = (v: unknown) => (typeof v === 'string' ? cut(v.replace(/["\s]+/g, ' ').replace(/\bmy\b/gi, 'your').trim(), 60) : ''), the = (v: unknown) => own(v).replace(/^(?:(?:on|onto|in|into|at|to) )?(?:(?:the|your) )?(?=.)/i, '').replace(/^(?!\d|(?:an?|one|two|three|four|five|some|all)\b|\p{Lu})(?=.)/u, 'the ')
const plain = (text: string) => text.toLowerCase().replace(/\b\d+ /g, '')

/** What he wanted with this act, and what it was about: a later one that worked is about the same. */
const WANTS: Record<string, (i: Record<string, unknown>) => [says: string, about: unknown]> = {
  put_down: i => [`lay ${i.on ? '' : 'down '}${i.what ? the(i.what) : 'what you had'}${i.on ? ` on ${the(i.on)}` : ''}`, the(i.on)],
  gather: i => [`gather ${own(i.what)}`, own(i.what)], pick_up: i => [`pick up ${the(i.thing)}`, the(i.thing)],
  go_on: i => [`go on with ${the(i.thing)}`, the(i.thing)], walk_to: i => [`go to ${the(i.target)}`, the(i.target)],
  try: i => [`${own(i.action)} ${[i.things].flat().map(the).filter(Boolean).join(' and ')}${i.on && ![i.things].flat().some(t => plain(the(t)).includes(plain(the(i.on)).replace(/^the /, ''))) ? ` on ${the(i.on)}` : ''}`.trim(), [i.action, i.things, i.on].flat().map(the).join()],
}

/** The answer without the steps that he went for it, see near() in acts.ts. */
const answer = (d: Did) => (d.result ?? '').replace(/^You walked to [^.]+\. (?=.)/, '')
/** How it ended, for an act that left nothing in what happened. undefined: it was not in vain. */
function inVain(d: Did): string | undefined {
  const says = answer(d), all = sentences(says)
  if (d.ok !== true || !(NO.test(says) || VAIN.test(says))) return
  const is = Math.max(0, all.findIndex(t => NO.test(t) || VAIN.test(t) || / (?:is|are) not done\.$/.test(t))), [first = '', next = ''] = all.slice(is + Number(/^You know where /.test(all[is]!))) // when only a part of it was in vain, that part
  return `Wanted to ${WANTS[d.name]!(d.input as Record<string, unknown>)[0]}. ${past(`${first}${/ (?:is|are) not done\.$/.test(first) ? ` ${/^All /.test(next) ? next : all.at(-1)}` : ''}`)}`
}

/** What happened, and for what came to nothing also how it ended. Equal ones come together in the last of them. steps: his log. all: false when the answers stand beside it already, as in the night: then only what did not stay where he laid it. told: the answers that he hears in any case. */
export function ended(events: readonly Line[], steps: readonly Step[], all = true, told: readonly string[] = []): Line[] {
  if (!grows('sense') || !events.length) return [...events]
  const out: (Line | undefined)[] = [...events], more: Line[] = [], open = new Map<string, { line: Line; about: string }>()
  const thoughts = steps.filter(j => j.kind === 'thought')
  for (const [k, j] of thoughts.entries()) {
    const until = thoughts[k + 1]?.at ?? Infinity
    if (until <= events[0]!.at) continue
    const his = events.flatMap((e, i) => (e.at >= j.at && e.at < until ? [i] : [])), did = (j.did ?? []).filter(d => d.name in WANTS && d.input && d.result), tried = his.filter(i => didFail(events[i]!.text)), last = (j.did ?? []).findLast(d => d.ok && d.result && !INSIDE.has(d.name)), laid = new Set<number>()
    for (const d of did) {
      const input = d.input as Record<string, unknown>, about = `${d.name} ${plain(String(WANTS[d.name]!(input)[1]))}`, says = answer(d), lines: [Line, number?][] = []
      const fell = d.name === 'put_down' ? FELL.exec(says) : null
      // Each answer has its own events: the same roots can lie on the ground first and then fall off his tray, in one thought.
      if (d.name === 'put_down') for (const t of sentences(says)) {
        const i = his.find(i => !laid.has(i) && /^Laid down ./.test(events[i]!.text) && t.toLowerCase().startsWith(`${events[i]!.text.slice(10).toLowerCase()} lie`)), goods = i !== undefined && events[i]!.text.slice(10)
        if (!goods) continue
        laid.add(i)
        if (!fell || !/ beside you\b/.test(t)) continue
        lines.push([{ at: events[i]!.at, text: `Laid ${goods} on ${fell[1] ?? the(input.on)}. ${/^1 /.test(goods) && !/, | and /.test(goods) ? 'It did not stay there.' : 'They did not stay on it.'}` }, i])
      }
      // One that did not work ends the row, so it is the last act of its thought.
      if (all && d.name === 'try' && d === last && tried.length === 1) { const i = tried[0]!, [why = '', then = ''] = sentences(says); if (why) lines.push([{ at: events[i]!.at, text: `${events[i]!.text}: ${why[0]!.toLowerCase()}${why.slice(1)}${/^Then /.test(then) ? ` ${then}` : ''}` }, i]) }
      const towards = all && /^You walked towards (.+?)\. You found no way to go nearer\./.exec(d.result!)?.[1]
      if (towards) for (const i of his) if (events[i]!.text === `Walked to ${towards}`) lines.push([{ at: events[i]!.at, text: `${events[i]!.text.replace(/^Walked to/, 'Walked towards')}. You found no way to go nearer.` }, i])
      const none = all && !lines.length && !told.includes(d.result!) && !his.some(i => /^Found no way /.test(events[i]!.text)) ? inVain(d) : undefined
      if (none && j.at >= events[0]!.at) lines.push([{ at: j.at, text: none }])
      if (!lines.length && d.ok && !fell && !inVain(d)) { for (const [key, o] of open) if (o.about === about) open.delete(key) } // it worked, so "each time" would not be true
      for (const [line, i] of lines) {
        const key = plain(line.text), was = open.get(key)
        if (i !== undefined) out[i] = line; else more.push(line)
        if (was) {
          const at = out.indexOf(was.line)
          if (at >= 0) out[at] = undefined; else more.splice(more.indexOf(was.line), 1)
          if (was.line.text.replace(AGAIN, '') !== line.text) line.text = line.text.replace(/\b\d+ /g, '')
          line.text += AGAIN
        }
        open.set(key, { line, about })
      }
    }
  }
  return [...out.filter(l => l !== undefined), ...more.slice(-MOST)].sort((a, b) => a.at - b.at)
}
