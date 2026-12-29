import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { EventEmitter } from 'node:events'
import { join } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { dayOf } from '../shared/clock.ts'
import type { Night } from './night.ts'
import { addLine, append, load, put as write, save } from './keep.ts'

/** One step of his life, for the admin page. Nothing here goes back to him. */
export type Step = {
  id: number; at: number; kind: 'thought' | 'dream' | 'event' | 'trouble' | 'night'
  feeling: string; mood: number; place: string
  heard?: string[]; recalled?: string[]
  thinking?: string // a summary from the API
  self?: string[] // what he says to himself
  did?: { name: string; input: unknown; result?: string; ok?: boolean; begun?: boolean }[] // begun: his body began something with it
  text?: string // an event, a dream or a problem
  stays?: string[]; who?: string; wishes?: string[] // what changed in the night
  law?: string // the law of nature that answered a try, by its id
  night?: Night // what a sleep did with each moment of his day
  usd?: number; model?: string; stop?: string | null; tokens?: { new: number; cached: number; out: number }
  first?: boolean // a new conversation starts here
  long?: 'morning' | 'stuck' | 'bored' // the model of the night thought with him by day, or tried to, and why
}
/** The raw text of a request and its answer, without pictures. It is large, so it is only on disk, in one file a day. A file older than 2 days is packed. */
export type Raw = { id: number; sent: unknown; answer: unknown }

/** What one of his days was, for the page with all days. */
export type Sum = { usd: number; thoughts: number; mood: number; steps: number; dream: string } // mood: the sum of all steps
/** What is packed away: for each day outside the first and the last step, and the sums for his days. */
type Packed = { from: number; to: number; days: Record<string, Sum> }

const OUT = 86_400_000 // a day outside
const RECENT = 14 * OUT // a year of steps is 300 MB, so only these stay in memory and in journal.jsonl
const RAW_RECENT = 2 * OUT
const dateOf = (at: number) => new Date(at).toISOString().slice(0, 10)
const store = (dir: string) => join(dir, 'journal')
const linesOf = (steps: Step[]) => steps.map(s => JSON.stringify(s) + '\n').join('')
/** The last line of a crash can be cut. The same step again is newer. It goes line by line, because one string cannot hold a very long log. */
function parse(data: Buffer, into = new Map<number, Step>()): Map<number, Step> {
  for (let from = 0; from < data.length;) {
    let to = data.indexOf(10, from)
    if (to < 0) to = data.length
    if (to > from) try { const s = JSON.parse(data.toString('utf8', from, to)) as Step; into.set(s.id, s) } catch { /* cut */ }
    from = to + 1
  }
  return into
}
const read = (file: string) => { try { return readFileSync(file) } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; return Buffer.alloc(0) } }
const datesOf = (dir: string) => (existsSync(store(dir)) ? readdirSync(store(dir)).filter(f => /^[\d-]{10}\.jsonl\.gz$/.test(f)).map(f => f.slice(0, 10)).sort() : [])
const unpack = (dir: string, date: string): Step[] => { const f = join(store(dir), `${date}.jsonl.gz`); return existsSync(f) ? [...parse(gunzipSync(readFileSync(f))).values()].sort((a, b) => a.id - b.id) : [] }
function sums(steps: Iterable<Step>, into: Record<string, Sum> = {}): Record<string, Sum> {
  for (const s of steps) {
    const d = (into[dayOf(s.at)] ??= { usd: 0, thoughts: 0, mood: 0, steps: 0, dream: '' })
    d.usd += s.usd ?? 0; d.mood += s.mood; d.steps++
    if (s.kind === 'thought') d.thoughts++
    if (s.kind === 'dream') d.dream = s.text ?? ''
  }
  return into
}

/** An older moment came back: the log loses all that came after it. What it loses goes to the folder "aside". */
export function cutLog(dir: string, at: number, aside: string): void {
  const file = join(dir, 'journal.jsonl'), index = join(store(dir), 'index.json'), late = datesOf(dir).filter(d => d >= dateOf(at))
  if (!late.length && !existsSync(file)) return
  const all = new Map(late.flatMap(d => unpack(dir, d)).map(s => [s.id, s]))
  parse(read(file), all)
  write(file, linesOf([...all.values()].filter(s => s.at <= at).sort((a, b) => a.id - b.id)))
  if (!late.length) return
  rmSync(index, { force: true }) // the next start makes it again
  mkdirSync(join(aside, 'journal'), { recursive: true })
  for (const d of late) { const f = `${d}.jsonl.gz`; writeFileSync(join(aside, 'journal', f), readFileSync(join(store(dir), f))); rmSync(join(store(dir), f)) }
}

/** Keeps every step on disk. The last two weeks are at hand, older days are packed, one file for each. */
export class Journal extends EventEmitter {
  #dir: string
  #file: string
  #raw: string
  #steps: Map<number, Step>
  #next = 1
  #packed: Record<string, Packed>
  #date = '' // the last day on which old steps were packed
  #open: { date: string; steps: Step[] } = { date: '', steps: [] } // the packed day that was read last

  /** The first step that this program writes itself. What stands open in an older one comes no more. */
  readonly began: number

  constructor(dir: string) {
    super()
    this.#dir = dir
    this.#file = join(dir, 'journal.jsonl')
    this.#raw = join(dir, 'raw')
    mkdirSync(this.#raw, { recursive: true })
    mkdirSync(store(dir), { recursive: true })
    const all = parse(read(this.#file))
    this.#steps = new Map([...all].sort((a, b) => a[0] - b[0]))
    try { this.#packed = load<Record<string, Packed>>(join(store(dir), 'index.json'), {}) } catch { this.#packed = {} }
    // The list can be made again from the days themselves.
    const dates = datesOf(dir)
    for (const date of Object.keys(this.#packed)) if (!dates.includes(date)) delete this.#packed[date]
    for (const date of dates) { if (!this.#packed[date]) try { this.#packed[date] = this.#about(unpack(dir, date)) } catch { /* a broken day is only lost for the page */ } }
    for (const id of this.#steps.keys()) this.#next = Math.max(this.#next, id + 1)
    for (const p of Object.values(this.#packed)) this.#next = Math.max(this.#next, p.to + 1)
    this.began = this.#next
    const last = [...this.#steps.values()].at(-1)
    if (last) this.#pack(last.at)
  }
  #about(steps: Step[]): Packed { return { from: steps[0]!.id, to: steps.at(-1)!.id, days: sums(steps) } }

  /** Once a day: old steps leave the memory. A crash in between loses nothing, because the log is made shorter at the end. */
  #pack(now: number) {
    this.#date = dateOf(now)
    const before = dateOf(now - RECENT), days = Map.groupBy([...this.#steps.values()].filter(s => dateOf(s.at) < before), s => dateOf(s.at))
    for (const [date, steps] of days) {
      const all = [...new Map([...unpack(this.#dir, date), ...steps].map(s => [s.id, s])).values()].sort((a, b) => a.id - b.id)
      write(join(store(this.#dir), `${date}.jsonl.gz`), gzipSync(linesOf(all)))
      this.#packed[date] = this.#about(all)
      for (const s of steps) this.#steps.delete(s.id)
    }
    if (days.size) { this.#open.date = ''; save(join(store(this.#dir), 'index.json'), this.#packed); write(this.#file, linesOf([...this.#steps.values()])) }
    const old = dateOf(now - RAW_RECENT)
    for (const f of readdirSync(this.#raw)) if (/^[\d-]{10}\.jsonl$/.test(f) && f.slice(0, 10) < old) {
      const file = join(this.#raw, f)
      write(file + '.gz', Buffer.concat([read(file + '.gz'), gzipSync(readFileSync(file))])) // two packed parts one after the other are one packed file
      rmSync(file)
    }
  }

  /** The steps of the last two weeks. */
  get steps(): Step[] { return [...this.#steps.values()] }
  /** All steps before this one, the newest first, also from the packed days. */
  *back(before = Infinity): Generator<Step> {
    for (const s of this.steps.reverse()) if (s.id < before) yield s
    for (const [date, p] of Object.entries(this.#packed).sort((a, b) => b[1].from - a[1].from)) {
      if (p.from >= before) continue
      if (this.#open.date !== date) try { this.#open = { date, steps: unpack(this.#dir, date) } } catch { continue }
      for (const s of this.#open.steps.toReversed()) if (s.id < before) yield s
    }
  }
  get(id: number): Step | undefined { const s = this.#steps.get(id) ?? this.page(id + 1, 1)[0]; return s?.id === id ? s : undefined }
  /** So many steps before this one, in the order of time. */
  page(before: number, most: number): Step[] { const out: Step[] = []; for (const s of this.back(before)) if (out.push(s) >= most) break; return out.reverse() }
  /** The number that comes after the last step of a moment. Only the packed day of that moment is opened. */
  after(at: number): number {
    const later = Object.entries(this.#packed).flatMap(([date, p]) => (date > dateOf(at) ? [p.from] : [])), end = Math.min(...later, Infinity)
    for (const s of this.back(end)) if (s.at <= at) return s.id + 1
    return 0
  }
  /** All his days, with the number of the day from dayOf(). at: only what was there at that moment, so the last day is a part. */
  days(at?: number): Map<number, Sum> {
    if (at !== undefined) {
      const last = dayOf(at), part: Step[] = []
      for (const s of this.back(this.after(at))) if (dayOf(s.at) === last) part.push(s); else break
      const out = new Map([...this.days()].filter(([d]) => d < last))
      return part.length ? out.set(last, sums(part.reverse())[last]!) : out
    }
    const all: Record<string, Sum> = {}
    for (const p of Object.values(this.#packed)) for (const [day, s] of Object.entries(p.days)) {
      const d = (all[day] ??= { usd: 0, thoughts: 0, mood: 0, steps: 0, dream: '' })
      d.usd += s.usd; d.thoughts += s.thoughts; d.mood += s.mood; d.steps += s.steps; d.dream ||= s.dream
    }
    return new Map(Object.entries(sums(this.#steps.values(), all)).map(([k, v]) => [Number(k), v]))
  }

  #rawFile(at: number) { return join(this.#raw, `${dateOf(at)}.jsonl`) }
  keepRaw(s: Step, sent: unknown, answer: unknown) { try { append(this.#rawFile(s.at), JSON.stringify({ id: s.id, sent, answer }) + '\n') } catch (e) { console.error('A request was not kept for the admin page:', e instanceof Error ? e.message : e) } }
  raw(steps: Step[]): Raw[] {
    const want = new Set(steps.map(s => s.id)), found = new Map<number, Raw>()
    for (const file of new Set(steps.map(s => this.#rawFile(s.at)))) {
      let all = ''
      try { if (existsSync(file + '.gz')) all = gunzipSync(readFileSync(file + '.gz')).toString('utf8') } catch { /* a broken file is only lost for the page */ }
      all += read(file).toString('utf8')
      for (const line of all.split('\n')) if (line) { try { const r = JSON.parse(line) as Raw; if (want.has(r.id)) found.set(r.id, r) } catch { /* the last line of a crash */ } }
    }
    return steps.flatMap(s => found.get(s.id) ?? [])
  }

  /** A step that is not finished goes only to the open pages, not to the disk. */
  write(s: Omit<Step, 'id'> & { id?: number }, finished = true): Step {
    const step = { ...s, id: s.id ?? this.#next++ }
    this.#steps.set(step.id, step)
    if (finished) addLine(this.#file, JSON.stringify(step))
    if (finished && dateOf(step.at) > this.#date) try { this.#pack(step.at) } catch (e) { console.error('Old days could not be packed:', e instanceof Error ? e.message : e) }
    this.emit('step', step)
    return step
  }
}
