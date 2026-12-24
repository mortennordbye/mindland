/** One measure of a life, the same for all tests. It reads a folder and changes nothing in it. It counts by itself from the saved files, and trusts no number that the engine wrote about itself. */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import type { Step } from '../src/server/journal.ts'
import { Wishes } from '../src/server/wishes.ts'
import { DAY } from '../src/shared/clock.ts'
import { parse } from '../src/shared/craft.ts'
import type { AreaFile } from '../src/shared/ground.ts'
import { real } from '../src/shared/laws.ts'
import type { Kind, MatterFile } from '../src/shared/matter.ts'
import { MATERIALS } from '../src/shared/nature.ts'
import { funAt, type State } from '../src/shared/state.ts'

export type Measure = {
  days: number; died: boolean
  acts: number; tries: number; walks: number            // counts of his acts
  kinds: number; depth: number                          // new kinds, and the longest chain
  laws: number; walls: number                           // laws used, and open questions
  goals: { set: number; done: number }                  // wishes with a plan, and those that came true
  steps: { set: number; done: number; gone: number }    // the steps of these plans as they stand at the end
  fresh: number; long: number                           // tries with an act and things that he had not put together before, and long thoughts by day
  things: number                                        // whole things that stand, built by him
  fun: { mean: number; awake: number; low: number }; mood: { mean: number; low: number }
  ground: number                                        // square metres changed
  request: { mean: number; most: number }               // size of one request to his mind, as sizeOf() of cost.ts counts it
  isOf: string[]                                        // the real identities of his new kinds
  made: { is: string; props: Props }[]                  // the same kinds with their properties, for the comparison of lives
}
/** What a kind is like, without its words, its number and its past. A property that is not there is 0. */
export type Props = Record<string, number | string>

/** All steps of a saved life, also the packed ones. The same step again is newer. A Journal would pack old days, and that is a change. */
export function stepsOf(dir: string): Step[] {
  const all = new Map<number, Step>(), old = join(dir, 'journal'), log = join(dir, 'journal.jsonl')
  const texts = [...(existsSync(old) ? readdirSync(old).filter(f => /^[\d-]{10}\.jsonl\.gz$/.test(f)).sort().map(f => gunzipSync(readFileSync(join(old, f)))) : []), ...(existsSync(log) ? [readFileSync(log)] : [])]
  for (const t of texts) for (const l of t.toString('utf8').split('\n')) if (l) try { const s = JSON.parse(l) as Step; all.set(s.id, s) } catch { /* a line that a crash cut */ }
  return [...all.values()].sort((a, b) => a.id - b.id)
}
const lines = <T>(file: string): T[] => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').flatMap(l => { try { return l ? [JSON.parse(l) as T] : [] } catch { return [] } }) : [])
const read = <T>(file: string): T | undefined => (existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : undefined)

/**
 * Marks of the world itself in the log, for the counts that must not hang on words. Older logs have none, and then the words and laws.json have to do.
 * begun: his body became busy with this act. law: the law that answered a try, in an event.
 */
type Did = NonNullable<Step['did']>[number] & { begun?: boolean }
type Marked = Step & { law?: string }
/** What needs no body is no act: only words, wishes and thoughts. */
const WORDS = new Set(['say', 'talk_to_yourself', 'remember', 'wish', 'change_wish', 'choose_name', 'feel', 'keep_thought', 'go_over_thoughts', 'write_diary', 'read_diary'])
/** The answer says that nothing began: what he named is not there, or his paws or his strength do not allow it. A try that begins and comes to nothing is a try. */
const NOT_BEGUN = /^(There is no |There are no |There is nothing |You know no |You have no |You cannot |You carry nothing|You hold nothing|You did not take a step|You found no way to |You are already at |You fell asleep before |Nothing happened|Your paws are full|The .{1,60} is too far away)/
const WALKS = new Set(['walk', 'walk_to', 'walk_softly_to'])
/** These always keep his body busy when they begin. The others can be done in a moment, so for them only the answer can say it. */
const BUSY = new Set([...WALKS, 'try', 'go_on', 'gather', 'eat', 'drink', 'sleep', 'rest', 'wash', 'relieve_yourself', 'sing', 'draw', 'write_text', 'water_plants'])
const isAct = (d: Did) => !!d.ok && d.result !== undefined && !WORDS.has(d.name) && (d.begun !== undefined && BUSY.has(d.name) ? d.begun : !NOT_BEGUN.test(d.result))

const mean = (a: number[]) => (a.length ? a.reduce((n, v) => n + v, 0) / a.length : 0), least = (a: number[]) => a.reduce((n, v) => Math.min(n, v), a[0] ?? 0)
const plain = (is: string) => real(is).replace(/\s+/g, ' ')
const fixed = (key: string) => ((MATERIALS as readonly string[]).includes(key) ? 0 : 1) // what the land gives, and what he makes of it with the forms of today
/** Only numbers, yes and no, the shape and the colour: so a new word in the table can never make two kinds out of one. */
function propsOf(k: Kind): Props {
  const out: Props = {}
  for (const [p, v] of Object.entries(k).sort((a, b) => (a[0] < b[0] ? -1 : 1))) if (p === 'shape' || p === 'hue') out[p] = String(v); else if ((typeof v === 'number' || v === true) && p !== 'at' && p !== 'depth' && Number(v)) out[p] = Number(v)
  return out
}
/** What he can tell apart: two kinds with the same properties are one, whatever they are called. */
const like = (o: Props) => JSON.stringify(Object.entries(o).map(([p, v]) => [p, typeof v === 'number' ? Math.round(v * 10) / 10 : v]).filter(([, v]) => v))
const NEAR = 0.15 // of a property. In another life the same thing gets a little other numbers
/** Is it the same stuff in two lives? The word can be the same, or what it is like. */
function same(a: Measure['made'][number], b: Measure['made'][number]): boolean {
  if (plain(a.is) === plain(b.is)) return true
  return [...new Set([...Object.keys(a.props), ...Object.keys(b.props)])].every(p => { const x = a.props[p] ?? 0, y = b.props[p] ?? 0; return typeof x === 'number' && typeof y === 'number' ? Math.abs(x - y) <= NEAR * Math.max(1, x, y) + 1e-9 : x === y })
}
/** The kinds that he made. Raw nature that came into the table is not new. depth: counted from what each was made of, and never more than the table says. */
function made(f: MatterFile | undefined): { kinds: Kind[]; depth: number } {
  const all = f?.kinds ?? [], by = new Map(all.flatMap(k => [[k.is, k], [k.id, k]] as [string, Kind][])), done = new Map<Kind, number>()
  const deep = (k: Kind): number => {
    const had = done.get(k)
    if (had !== undefined) return had
    done.set(k, 0) // a ring of kinds gives no depth
    const n = k.of.length ? Math.min(k.depth, 1 + Math.max(...k.of.map(o => { const p = by.get(o); return p ? deep(p) : fixed(o) }))) : 0
    done.set(k, n)
    return n
  }
  return { kinds: all.filter(k => deep(k) > 0), depth: all.reduce((n, k) => Math.max(n, deep(k)), 0) }
}

/** Points of the land that are not as the seed made them, in square metres. The points are half a metre apart. */
function ground(dir: string): number {
  return readdirSync(dir).filter(f => /^area\.-?\d+_-?\d+\.json$/.test(f)).reduce((n, f) => { const a = read<AreaFile>(join(dir, f))!; return n + new Set([...Object.keys(a.high ?? {}).filter(k => a.high[k]), ...Object.keys(a.laid ?? {}), ...Object.keys(a.hue ?? {})]).size }, 0) * 0.25
}

/** Which try it is: the act and the kinds of things, not how many and not his words for it. */
export const tryOf = (input: unknown): string => { const { action, things, on } = (input ?? {}) as { action?: unknown; things?: unknown; on?: unknown }, kind = (v: unknown) => (typeof v === 'string' ? parse(v)?.what ?? v.toLowerCase().replace(/^(\d+|an?|the|some) /, '') : ''); return [String(action).toLowerCase(), [things].flat().map(kind).filter(Boolean).sort().join(), kind(on)].join(' ') }
/** The acts of a thought that really began. */
export const actsOf = (o: Step): Did[] => ((o.did ?? []) as Did[]).filter(isAct)

/**
 * The measure of the life in this folder.
 * fun and mood come from trial-bars.jsonl, one look in each half hour of his day (the lab and the trials write it). Without it mood comes from the steps of the log, and fun is only that of the last moment.
 * fun.mean is over day and night, as he lives it, and in sleep his fun stands still. fun.awake leaves the sleep out.
 * request is the size that the log has for each thought. In the lab this is sizeOf(), and in a paid life the tokens that were counted.
 */
export function measure(dir: string): Measure {
  const s = read<State>(join(dir, 'world.json'))
  if (!s) throw new Error(`There is no life in ${dir}`)
  const steps: Marked[] = stepsOf(dir), thoughts = steps.filter(o => o.kind === 'thought'), end = s.died?.at ?? s.body.at
  const acts = thoughts.flatMap(actsOf)
  const bars = lines<{ at: number; fun: number; mood: number; does?: string }>(join(dir, 'trial-bars.jsonl')).filter(b => b.at <= end), fun = bars.length ? bars.map(b => b.fun) : [funAt(s, end)], awake = bars.filter(b => b.does !== 'sleep').map(b => b.fun), mood = bars.length ? bars.map(b => b.mood) : steps.length ? steps.map(o => o.mood) : [s.mood.level]
  const { kinds, depth } = made(read<MatterFile>(join(dir, 'matter.json'))), book = read<{ laws?: { id: string; used: number }[]; canon?: Record<string, { used: number }>; open?: unknown[] }>(join(dir, 'laws.json'))
  // A law counts when the log says that a try got its answer from it. In a log without this mark, the book itself has to say it.
  const marks = steps.flatMap(o => o.law ?? []), used = marks.length ? marks : [...(book?.laws ?? []), ...Object.entries(book?.canon ?? {}).map(([id, c]) => ({ id, used: c.used }))].filter(l => l.used > 0).map(l => l.id)
  const wishes = new Wishes(dir).all.filter(w => w.plan?.length), sizes = thoughts.map(o => (o.tokens ? o.tokens.new + o.tokens.cached : 0)).filter(n => n > 0)
  return {
    days: (end - s.born - (s.away ?? 0)) / DAY, died: !!s.died,
    acts: acts.length, tries: acts.filter(d => d.name === 'try').length, walks: acts.filter(d => WALKS.has(d.name)).length,
    kinds: new Set(kinds.map(k => like(propsOf(k)))).size, depth,
    laws: new Set([...used, ...kinds.flatMap(k => k.law ?? [])]).size, walls: book?.open?.length ?? 0,
    goals: { set: wishes.length, done: wishes.filter(w => w.is === 'done').length },
    steps: { set: wishes.reduce((n, w) => n + w.plan!.length, 0), done: wishes.reduce((n, w) => n + w.plan!.filter(p => p.done).length, 0), gone: wishes.reduce((n, w) => n + w.plan!.filter(p => p.gone).length, 0) },
    fresh: new Set(acts.filter(d => d.name === 'try').map(d => tryOf(d.input))).size, long: thoughts.filter(o => o.long).length, things: s.built.filter(b => b.left <= 0 && b.what !== 'mailbox').length,
    fun: { mean: mean(fun), awake: mean(awake.length ? awake : fun), low: least(fun) }, mood: { mean: mean(mood), low: least(mood) },
    ground: ground(dir), request: { mean: mean(sizes), most: sizes.reduce((n, v) => Math.max(n, v), 0) },
    isOf: [...new Set(kinds.map(k => plain(k.is)))].sort(), made: kinds.map(k => ({ is: plain(k.is), props: propsOf(k) })),
  }
}
/** How much two lives share of their new kinds: 0 nothing, 1 all. The same stuff under another word is shared, and so is the same word. Two lives without a new kind share nothing. */
export function shared(a: Measure, b: Measure): number {
  const x = a.made.filter(k => b.made.some(o => same(k, o))).length, y = b.made.filter(k => a.made.some(o => same(k, o))).length, both = Math.min(x, y)
  return both / (a.made.length + b.made.length - both || 1)
}
