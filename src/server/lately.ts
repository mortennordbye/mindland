import { list, stuffIn } from '../shared/craft.ts'
import { DAY, HOUR, MINUTE } from '../shared/clock.ts'
import { isStrange } from '../shared/hand.ts'
import { done, homesOf, isStray, type DesignName, type Home } from '../shared/made.ts'
import { isSpeech } from '../shared/speech.ts'
import type { State } from '../shared/state.ts'
import { isHis, visible } from '../shared/visible.ts'
import { farOf, onlyPosts } from './begun.ts'

/** What he did lately and what stands of the house that he builds, for the box "On his mind". Only for a visitor: none of it reaches him. */
export type Done = { at: number; text: string }
const MOST = 4, REPLY = 10 * MINUTE, APART = 3 * HOUR // APART: two events further from each other than this are two rows
const SMALL = /^(Walked|Saw|Said:|Came to|Stopped on) ?/ // on the way, and what passes by

/** The words of an event when he did something, else nothing. What did not work belongs here too: it can take him half of a day. */
const deed = (text: string) => { const t = isStrange(text) ? null : visible(text) ?? (/^(Tried to|Tasted|Named) /.test(text) ? text : null); return t && isHis(t) && !SMALL.test(t) ? t : undefined }
/** Two events that are one thing, in one line, or nothing. to: where he walked between them. It says only what the two say. */
function join(a: string, b: string, to: string): string | undefined {
  const cooked = /^Cooked (.+?)(?: over the fire)?$/.exec(a)?.[1]
  if (cooked) return b === `Ate ${cooked}` || b === `Ate cooked ${cooked}` ? `Cooked and ate ${cooked}` : undefined
  if ((a === 'Tried to make a fire' && b === 'Made a fire') || (a.startsWith('Worked on ') && b === a.replace('Worked on', 'Built'))) return b
  const got = /^(?:Gathered|Picked up|Harvested) (.+)$/.exec(a)?.[1], [, puts, what, where] = /^(Laid down|Put|Hung) (.+?)( (?:in|on|into|beside) .+)?$/.exec(b) ?? []
  if (!got || !what || !stuffIn(got) || stuffIn(got) !== stuffIn(what)) return
  if (puts === 'Laid down') return to && !where ? `Carried ${what} to ${to}` : undefined
  return where && `${a} and ${puts!.toLowerCase()} ${/^(1|an?|the) /.test(got) ? 'it' : 'them'}${where}`
}
/** The last things that he did, the newest first. A row has the time of its last event. */
export function lately(events: readonly Done[], now: number): Done[] {
  const rows: Done[] = []
  let to = '', asked: { at: number; who: string[] } | undefined
  const add = (at: number, text: string) => { rows.push({ at, text }); if (rows.at(-2)?.text === text) rows.splice(-2, 1); to = '' } // the same again is one row
  for (const { at, text } of events) {
    if (at > now || now - at > DAY) continue
    if (isSpeech(text)) { const name = text.slice(0, text.indexOf(' said: "')), who = asked && at - asked.at < REPLY ? asked.who : []; asked = { at, who: [...new Set([...who, name === 'A voice' ? 'somebody' : name])] }; continue }
    if (text.startsWith('Said: ')) { if (asked && at - asked.at < REPLY) add(at, `Talked with ${list(asked.who)}`); asked = undefined; continue } // his words to an animal, or to nobody, stand over him and in the box above
    if (text.startsWith('Walked to ')) to = text.slice(10)
    const did = deed(text), last = rows.at(-1)
    if (!did) continue
    const one = last && at - last.at < APART ? join(last.text, did, to) : undefined
    if (one) rows.pop()
    add(at, one ?? did)
  }
  return rows.slice(-MOST).reverse()
}

/** parts: in the order in which one carries the next, with how many of them stand. begun: how much of the next ones is done, 0.5 for the half of one. stands, then: the two lines under the bar. */
export type Builds = { what: string; parts: { name: string; has: number; of: number; begun?: number }[]; stands: string; then: string }
type Part = [what: DesignName, name: string, of: number, all: string]
const PARTS: Record<Home['kind'], Part[]> = {
  house: [['post', 'posts', 4, 'All 4 posts stand'], ['beams', 'beams', 1, 'The beams lie on the posts'], ['roof', 'roof', 2, 'The roof is whole'], ['wall', 'walls', 4, 'All 4 walls stand'], ['door', 'door', 1, 'The door hangs']],
  shelter: [['frame', 'the frame', 1, 'The leaning sticks stand'], ['cover', 'the cover', 1, 'The cover is whole']],
}
const SEEN = 0.2 // from this share on the words say how far a begun part is
/** The building that he began last and that is not whole. Only a part without work left stands, and one that he has begun counts with its share. A few begun posts are no house yet: nobody knows what they become. */
export function building({ built }: Pick<State, 'built'>): Builds | null {
  const begun = homesOf(built).filter(h => !onlyPosts(h) && !isStray(h, built)).map(h => ({ h, at: Math.max(...h.parts.map(p => p.at)), parts: PARTS[h.kind].map(([what, name, of, all]) => {
    const mine = h.parts.filter(p => p.what === what), has = Math.min(of, mine.filter(p => p.left <= 0).length), open = mine.filter(p => p.left > 0 && done(p) > 0).sort((a, b) => done(b) - done(a)).slice(0, of - has)
    return { name, of, all, has, open }
  }) }))
  const { h, parts } = begun.filter(b => b.parts.some(p => p.has < p.of)).sort((a, b) => b.at - a.at)[0] ?? {}
  if (!h || !parts) return null
  const i = parts.findIndex(p => p.has < p.of), { name, has, of, open: [now] } = parts[i]!, far = now && done(now) >= SEEN ? farOf(now) : '', before = has || far ? undefined : parts[i - 1]
  const half = has && name === 'roof', stood = has ? (half ? 'One half of the roof is on' : `${has} of ${of} ${name} ${has === 1 ? 'stands' : 'stand'}`) : ''
  const stands = stood ? `${stood}${far && `, and ${half ? 'the other' : 'the next one'} is ${far}`}` : far ? (of > 1 ? `The first ${name === 'roof' ? 'half of the roof' : name.replace(/s$/, '')} is ${far}` : `${/^the /.test(name) ? `T${name.slice(1)}` : `The ${name}`} ${name === 'beams' ? 'are' : 'is'} ${far}`) : before?.all ?? (h.kind === 'house' ? 'No post stands yet' : 'The leaning sticks do not all stand yet')
  const comes = parts.slice(before ? i : i + 1).filter(p => p.has < p.of).map(p => p.name)
  return { what: `a ${h.kind}`, parts: parts.map(({ name, has, of, open }) => ({ name, has, of, ...(open.length && { begun: Math.round(open.reduce((n, p) => n + done(p), 0) * 100) / 100 }) })), stands, then: comes.length ? `Then ${comes.join(', ')}` : '' }
}
