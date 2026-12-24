/** One measure of a life, the same for all tests. It reads a folder and changes nothing in it. It counts by itself from the saved files, and trusts no number that the engine wrote about itself. */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import type { Step } from '../src/server/journal.ts'
import { Wishes } from '../src/server/wishes.ts'
import { DAY } from '../src/shared/clock.ts'
import type { AreaFile } from '../src/shared/ground.ts'
import type { Kind, MatterFile } from '../src/shared/matter.ts'
import { MATERIALS } from '../src/shared/nature.ts'
import { funAt, type State } from '../src/shared/state.ts'

export type Measure = {
  days: number; died: boolean
  acts: number; tries: number; walks: number            // counts of his acts
  kinds: number; depth: number                          // new kinds, and the longest chain
  laws: number; walls: number                           // laws used, and open questions
  goals: { set: number; done: number }                  // wishes with a plan, and those that came true
  fun: { mean: number; low: number }; mood: { mean: number; low: number }
  ground: number                                        // square metres changed
  request: { mean: number; most: number }               // size of one request to his mind, as sizeOf() of cost.ts counts it
  isOf: string[]                                        // the real identities of his new kinds, for the comparison of lives
}

/** All steps of a saved life, also the packed ones. The same step again is newer. A Journal would pack old days, and that is a change. */
export function stepsOf(dir: string): Step[] {
  const all = new Map<number, Step>(), old = join(dir, 'journal'), log = join(dir, 'journal.jsonl')
  const texts = [...(existsSync(old) ? readdirSync(old).filter(f => /^[\d-]{10}\.jsonl\.gz$/.test(f)).sort().map(f => gunzipSync(readFileSync(join(old, f)))) : []), ...(existsSync(log) ? [readFileSync(log)] : [])]
  for (const t of texts) for (const l of t.toString('utf8').split('\n')) if (l) try { const s = JSON.parse(l) as Step; all.set(s.id, s) } catch { /* a line that a crash cut */ }
  return [...all.values()].sort((a, b) => a.id - b.id)
}
const lines = <T>(file: string): T[] => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').flatMap(l => { try { return l ? [JSON.parse(l) as T] : [] } catch { return [] } }) : [])
const read = <T>(file: string): T | undefined => (existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : undefined)

/** What needs no body is no act: only words, wishes and thoughts. */
const WORDS = new Set(['say', 'talk_to_yourself', 'remember', 'wish', 'change_wish', 'choose_name', 'feel', 'keep_thought', 'go_over_thoughts', 'write_diary', 'read_diary'])
/** The world did not begin it: what he named is not there, or his paws or his strength do not allow it. A try that begins and comes to nothing is a try. */
const NOT_BEGUN = /^(There is no |There are no |There is nothing |You know no |You have no |You cannot |You carry nothing|You hold nothing|You did not take a step|You found no way to |You are already at |You fell asleep before |Nothing happened|Your paws are full|The .{1,60} is too far away)/
const WALKS = new Set(['walk', 'walk_to', 'walk_softly_to'])

const mean = (a: number[]) => (a.length ? a.reduce((n, v) => n + v, 0) / a.length : 0), least = (a: number[]) => a.reduce((n, v) => Math.min(n, v), a[0] ?? 0)
const plain = (is: string) => is.trim().toLowerCase().replace(/\s+/g, ' ')
const fixed = (key: string) => ((MATERIALS as readonly string[]).includes(key) ? 0 : 1) // what the land gives, and what he makes of it with the forms of today
/** What he can tell apart: two kinds with the same properties are one, whatever they are called. */
const like = ({ id, is, at, of, law, named, one, many, depth, ...props }: Kind) => JSON.stringify(Object.entries(props).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 10) / 10 : v]).sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : 1)))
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

/**
 * The measure of the life in this folder.
 * fun and mood come from trial-bars.jsonl, one look in each half hour of his day (the lab and the trials write it). Without it mood comes from the steps of the log, and fun is only that of the last moment.
 * request is the size that the log has for each thought. In the lab this is sizeOf(), and in a paid life the tokens that were counted.
 */
export function measure(dir: string): Measure {
  const s = read<State>(join(dir, 'world.json'))
  if (!s) throw new Error(`There is no life in ${dir}`)
  const steps = stepsOf(dir), thoughts = steps.filter(o => o.kind === 'thought'), end = s.died?.at ?? s.body.at
  const acts = thoughts.flatMap(o => o.did ?? []).filter(d => d.ok && !WORDS.has(d.name) && !NOT_BEGUN.test(d.result ?? ''))
  const bars = lines<{ at: number; fun: number; mood: number }>(join(dir, 'trial-bars.jsonl')).filter(b => b.at <= end), fun = bars.length ? bars.map(b => b.fun) : [funAt(s, end)], mood = bars.length ? bars.map(b => b.mood) : steps.length ? steps.map(o => o.mood) : [s.mood.level]
  const { kinds, depth } = made(read<MatterFile>(join(dir, 'matter.json'))), book = read<{ laws?: { id: string; used: number }[]; open?: unknown[] }>(join(dir, 'laws.json'))
  const wishes = new Wishes(dir).all.filter(w => w.plan?.length), sizes = thoughts.map(o => (o.tokens ? o.tokens.new + o.tokens.cached : 0)).filter(n => n > 0)
  return {
    days: (end - s.born - (s.away ?? 0)) / DAY, died: !!s.died,
    acts: acts.length, tries: acts.filter(d => d.name === 'try').length, walks: acts.filter(d => WALKS.has(d.name)).length,
    kinds: new Set(kinds.map(like)).size, depth,
    laws: new Set([...(book?.laws ?? []).filter(l => l.used > 0).map(l => l.id), ...kinds.flatMap(k => k.law ?? [])]).size, walls: book?.open?.length ?? 0,
    goals: { set: wishes.length, done: wishes.filter(w => w.is === 'done').length },
    fun: { mean: mean(fun), low: least(fun) }, mood: { mean: mean(mood), low: least(mood) },
    ground: ground(dir), request: { mean: mean(sizes), most: sizes.reduce((n, v) => Math.max(n, v), 0) },
    isOf: [...new Set(kinds.map(k => plain(k.is)))].sort(),
  }
}
/** How much two lives share of their new kinds: 0 nothing, 1 all. Two lives without a new kind share nothing. */
export function shared(a: Measure, b: Measure): number {
  const x = new Set(a.isOf), y = new Set(b.isOf), all = new Set([...x, ...y]).size
  return all ? [...x].filter(k => y.has(k)).length / all : 0
}
