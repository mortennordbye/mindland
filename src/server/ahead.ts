/**
 * What stands before him when he is truly bored and his thoughts go further than this hour: see whyBored() in long.ts.
 * Only facts, all from his own life: what is old to him, what he saw and never came to, what he has and knows, what did not work and why, what he wanted and what he liked.
 * No advice, no example of a wish, no numbers. It reads, and changes nothing.
 */
import { ACTIONS, list, parse, plainOf, stuff, STUFF } from '../shared/craft.ts'
import { DAY, dayNumber } from '../shared/clock.ts'
import { likes, usedTo, type DriveFile } from '../shared/drive.ts'
import { BANNED } from '../shared/grow.ts'
import { sourceOf } from '../shared/nature.ts'
import { knownPlaces } from '../shared/seen.ts'
import { called } from './begun.ts'
import { sayable } from './sayable.ts'
import type { Step } from './journal.ts'
import type { Memory } from './memory.ts'
import { brief, type Wish } from './wishes.ts'
import type { World } from './world.ts'

const OLD = 2 // so used to a place, in the count of drive.ts: less than half of its joy is left
const MOST = 6, FEW = 3 // things in one line, and lines of one kind
const DOES: Record<string, string> = { walk: 'to walk', look: 'to look at things', gather: 'to gather things', rest: 'to sit still', draw: 'to draw', sing: 'to sing', write: 'to write' } // the kinds of doing(). What his body needs is no choice of his
export const verb = (kind: string): string | undefined => DOES[kind] ?? ((ACTIONS as readonly string[]).includes(kind) ? `to ${kind}` : undefined)
const the = (name: string) => (/^\p{Lu}/u.test(name) ? name : `the ${name}`)
const unique = (all: string[]) => [...new Set(all)]
/** A sentence of the world for this text: without the ones that count something, and short. */
export const without = (text: string): string => brief((sayable(text).match(/[^.!?]+[.!?]*/g) ?? []).filter(t => !/\d/.test(t) && !BANNED.test(t)).slice(0, 2).join('').trim())
/** The name of a step or a wish inside a line: no point at its end. */
const inside = (text: string) => brief(text).replace(/[\s.]+$/, '')

/** What his paws like, out of what he felt after it: "to tie", the dearest first. */
export const likedActs = (f: DriveFile): string[] => Object.keys(f.acts).filter(k => verb(k) && f.acts[k]!.n >= 3 && likes(f, k) > 0.1).sort((a, b) => likes(f, b) - likes(f, a)).slice(0, FEW)
export const AFTER_THIS = 'After this you felt better than before: '
/** The facts, one text for each. steps: his log, for what he took and tried. */
export function ahead({ world, memory, steps }: { world: World; memory: Memory; steps: readonly Step[] }): string[] {
  const s = world.state, now = world.now(), drives = world.grown.drives
  if (!drives) return []
  const f = drives.file, out: string[] = [], did = steps.flatMap(j => (j.did ?? []).filter(d => d.ok && d.result).map(d => ({ name: d.name, input: (d.input ?? {}) as Record<string, unknown> })))
  const say = (all: string[], text: (words: string) => string) => { const some = unique(all.map(sayable)).filter(t => !/\d/.test(t)).slice(0, MOST); if (some.length) out.push(text(list(some))) }

  // ---- what is old to him
  const places = knownPlaces(s).filter(p => p.id), old = (id: string) => usedTo(Object.hasOwn(f.used, id) ? f.used[id] : undefined, now)
  say(places.filter(p => old(p.id!) >= OLD).sort((a, b) => old(b.id!) - old(a.id!)).map(p => the(p.name)), t => `You know this well, and it is old to you: ${t}.`)
  say(Object.entries(f.acts).filter(([k, a]) => verb(k) && now - a.at < 3 * DAY).sort((a, b) => b[1].n - a[1].n).slice(0, FEW).map(([k]) => verb(k)!), t => `Your days went by with this most of all: ${t}.`)

  // ---- what he saw himself, and never came to. He can only say what he remembers
  const been = new Set([...steps.map(j => j.place), ...memory.moments.map(m => m.place)]), near = (p: { at: [number, number] }) => Math.hypot(p.at[0] - s.x, p.at[1] - s.z)
  say(places.filter(p => !Object.hasOwn(f.used, p.id!) && !been.has(p.name)).sort((a, b) => near(a) - near(b)).map(p => the(p.name)), t => `You have seen this, and you do not remember that you ever stood there: ${t}.`)
  const have = world.making.tries.have(), mine = unique([...Object.keys(have), ...s.heaps.flatMap(h => Object.keys(h.has))]), tried = did.filter(d => d.name === 'try' || d.name === 'gather' || d.name === 'eat' || d.name === 'pick_up' || d.name === 'put_down')
  const words = tried.flatMap(d => [d.input.what, d.input.on, d.input.things, d.input.thing].flat().filter(v => typeof v === 'string')).flatMap(v => parse(v)?.what ?? []), used = new Set([...words, ...s.ways.flatMap(w => w.of), ...s.built.flatMap(b => Object.values(b.mix).map(m => m.of)), ...Object.keys(f.used).flatMap(k => (k.startsWith('try ') ? k.slice(k.indexOf(' ', 4) + 1).split(',') : k.startsWith('gather ') ? [k.slice(7)] : []))])
  const touched = new Set([...used, ...mine, ...Object.keys(s.known).flatMap(k => (/^(ate|well|ill) /.test(k) ? [k.replace(/^\w+ /, '')] : []))]), seen = unique(Object.keys(s.seen.things).flatMap(id => sourceOf(id)?.what ?? []))
  say(seen.filter(k => !touched.has(k)).map(plainOf), t => `You have seen this lie or grow, and you do not remember that you ever had it in your paws: ${t}.`)
  const hands = new Set(did.flatMap(d => (d.name === 'try' ? [d.input.action] : d.name === 'gather' ? ['gather'] : [])))
  say(mine.filter(k => STUFF[k] && !stuff(k).tool && !stuff(k).food && !tried.some(d => d.name === 'try' && [d.input.things].flat().some(v => typeof v === 'string' && parse(v)?.what === k)) && !Object.keys(f.used).some(u => u.startsWith('try ') && u.slice(u.indexOf(' ', 4) + 1).split(',').includes(k))).map(plainOf), t => `You have this, and you do not remember that you ever tried anything with it: ${t}.`)
  const from = (dayNumber(s.born, now) * MOST) % ACTIONS.length // not the same ones each time
  say([...ACTIONS.slice(from), ...ACTIONS.slice(0, from)].filter(a => !Object.hasOwn(f.acts, a) && !hands.has(a) && !s.ways.some(w => w.by === a)).map(a => `to ${a}`), t => `You do not remember that your paws ever tried this: ${t}.`)

  // ---- what he has, and what he knows
  say([...s.built.filter(b => b.left <= 0 && b.what !== 'mailbox').map(called), ...mine.filter(k => STUFF[k] && stuff(k).tool).map(k => plainOf(k))], t => `This is yours: ${t}.`)
  say(mine.filter(k => STUFF[k] && !stuff(k).tool).map(plainOf), t => `This lies with you or in your heaps: ${t}.`)
  say(world.making.tries.known().split('; ').reverse().map(t => t.replace(/ \(.*$/, '')).filter(Boolean), t => `You found out how to make this: ${t}.`)

  // ---- his way with his things, and what came of it. Only with "needs"
  out.push(...(world.grown.ties?.facts(s, now) ?? []))

  // ---- what did not work, and why
  for (const o of (f.no ?? []).slice(-FEW)) out.push(`${o.what}, and it did not work. ${o.why}`)

  // ---- what he wanted
  const { all, open } = memory.wishes, given = (w: Wish) => (w.plan ?? []).filter(p => p.gone)
  if (open.length) out.push(`What you want: ${open.map(w => `${inside(w.text)}${w.plan?.length ? ` (with a plan${memory.wishes.working === w ? ', and it is what you work on' : ' that waits'})` : ''}`).join('; ')}.`); else out.push('You carry no wish with you now.')
  for (const w of open) for (const p of given(w).slice(-1)) out.push(`Of this you gave up one step: ${inside(p.text)}.${p.why ? ` Your words then: ${inside(p.why)}.` : ''}`)
  for (const w of all.filter(w => w.is !== 'open').sort((a, b) => (a.ended ?? 0) - (b.ended ?? 0)).slice(-FEW)) out.push(`You wanted this before: ${inside(w.text)}. ${w.is === 'done' ? 'It came true.' : 'You let it go, or it could not be.'}${w.why ? ` Your words then: ${inside(w.why)}.` : ''}`)

  // ---- what he liked
  const liked = memory.tastes.words()
  if (liked) out.push(...liked.split('\n'))
  say(likedActs(f).map(k => verb(k)!), t => `${AFTER_THIS}${t}.`)
  return out
}
/** The same as one text for him. */
export const aheadWords = (facts: readonly string[]): string => (facts.length ? `Your days go through your head:\n${facts.join('\n')}` : '')
