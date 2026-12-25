/**
 * Lives without a model through the real Mind, one measure for each: node tools/grow-lives.ts [policy=tinkerer] [days=15] [count=3] [seed=420] [grow=drive,matter,laws] [out=folder] [from=folder] [long=on|off]
 * long: a stand-in for the long thought of one who is bored, and one for the small mind that follows its plan. off: the same small mind, and nobody makes a plan. They show only that the way works.
 * policy: walker, circler, homebody, tinkerer, finder, digger, keeper, worker, real or replay (see minds.ts). from: the saved life for a replay. out: keeps the lives there, else they are deleted at the end.
 * It costs nothing. The same words give the same numbers on each computer and at each load: time jumps, all chance comes from the number of the life, and no search looks at the time that the computer needs.
 */
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { dayIn, Purse, sizeOf } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind, type Client } from '../src/server/mind.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { forgetStuff, STUFF } from '../src/shared/craft.ts'
import { type Grow, growsIn, setGrow } from '../src/shared/grow.ts'
import { live as liveState, needs } from '../src/shared/state.ts'
import { measure, shared, type Measure } from './measure.ts'
import { planning, POLICIES, scripted, type Policy } from './minds.ts'
import { checkFolder } from './trial.ts'
import { Virtual } from './virtual.ts'

const MODEL = 'claude-haiku-5-5', FAR = 'claude-sonnet-5-6', GAP = 120_000 // the model only gives Mind a price, and nobody asks it. A thought in two minutes, as in a trial
const PICTURE = Buffer.from('no picture')

/** Numbers by chance that are the same each time. */
export function chanceOf(seed: number): () => number {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
/** Nothing is paid in the lab. */
class Free extends Purse { override pay() {} }
/** Each thought costs the same here, so that the pace has a purse that gets empty. Only a number: nothing is paid. */
class Pretend extends Purse {
  #sum = { day: '', usd: 0 }
  #now: () => number
  constructor(dir: string, limit: number, now: () => number) { super(dir, limit, now); this.#now = now }
  override get today() { return this.#sum.day === dayIn(this.#now()) ? this.#sum.usd : 0 }
  override pay() {}
  thought(usd: number) { this.#sum = { usd: this.today + usd, day: dayIn(this.#now()) } }
}
class FreeLog extends Journal { override write(s: Parameters<Journal['write']>[0], finished = true) { return super.write(s.usd === undefined ? s : { ...s, usd: 0 }, finished) } }

/** seed: the number of the land. life: which life on it: it gives the weather, the chances of the world and those of the mind. */
export type Life = { dir: string; policy: Policy; days: number; seed: number; life: number; grow?: Iterable<Grow>; long?: boolean; from?: number; usd?: number; watch?: (w: World, clock: Virtual) => (p: Asked) => void } // long: with the stand-ins of planning(), and true when the long thought is on
// from: the day of the year on which he begins, 0 is the first day of spring. usd: a thought costs so much of the day's money, as a number. watch: sees his world from the first moment, and gives what sees each request. It only reads
type Asked = Parameters<Client['messages']['create']>[0]
let busy = false
/** One life in an empty folder, from his first morning until the last day or his death. It throws when a thought fails, because a fault must never look like a quiet life. */
export async function live({ dir, policy, days, seed, life, grow = [], long, from = 0, usd, watch }: Life): Promise<Measure> {
  checkFolder(dir)
  if (existsSync(dir) && readdirSync(dir).length) throw new Error(`${dir} is not empty. A life in the lab begins in a new folder.`)
  if (busy) throw new Error('One life at a time: the chances of the world are the same for all of this program.') // Math.random and the land are global
  busy = true
  const real = { random: Math.random, cpu: process.threadCpuUsage, seed: process.env.SEED }
  try {
    Math.random = chanceOf(seed * 1000 + life)
    process.threadCpuUsage = () => ({ user: 0, system: 0 }) // World cuts a long search after some milliseconds of work, and then his way depends on the computer. So here no work takes time
    process.env.SEED = String(seed)
    setGrow(grow)
    mkdirSync(dir, { recursive: true })
    const year = Date.UTC(2027, 0, 1) + life * 11 * DAY, start = year + until(7, year), end = start + days * DAY, clock = new Virtual(start) // his first morning
    const world = new World(dir, clock.now, clock), purse = usd === undefined ? new Free(dir, 1, clock.now) : new Pretend(dir, 1, clock.now), memory = new Memory(dir), journal = new FreeLog(dir)
    world.save = () => {} // it is written at the end
    if (from) world.state.born -= from * DAY // so the season is another one, and he is so many days older
    if (watch) journal.keepRaw = () => {} // nobody reads them, and they take time
    const asked = watch?.(world, clock)
    let fault: unknown
    const dice = chanceOf(seed * 1000 + life + 500), mind = long === undefined ? scripted(() => world, policy, dice) : planning(() => world, policy, dice, FAR) // its own chances: a replay takes none, and the world must stay the same
    // Mind begins a conversation again when the counted tokens say that it is long. With 0 tokens it would grow all day, and its size would say nothing.
    const client: Client = { messages: { async create(p) { try { asked?.(p); if (purse instanceof Pretend && !p.output_config?.format) purse.thought(usd!); const m = await mind.messages.create(p); return { ...m, usage: { ...m.usage, input_tokens: sizeOf(p) } } } catch (e) { fault ??= e; throw e } } } }
    journal.on('step', s => { if (s.kind === 'trouble') fault ??= new Error(s.text) })
    const bars = () => {
      const at = clock.now(), s = liveState(world.state, at)
      if (!world.state.died) appendFileSync(join(dir, 'trial-bars.jsonl'), JSON.stringify({ at, mood: s.mood.level, does: s.activity.kind, ...needs(s, at) }) + '\n')
      clock.after(HOUR / 2, bars)
    }
    bars()
    void new Mind({ world, client, purse, see: async () => PICTURE, model: MODEL, ...(long !== undefined && { dreams: FAR, long: false, bored: long }), gap: GAP, memory, journal }).live().catch(e => { fault ??= e })
    await clock.run(end, () => !!fault || !!world.state.died)
    world.stop()
    World.prototype.save.call(world)
    if (fault) throw fault
    return measure(dir)
  } finally {
    Math.random = real.random; process.threadCpuUsage = real.cpu; busy = false
    for (const k of Object.keys(STUFF)) if (k.startsWith('~')) forgetStuff(k) // the kinds of this world have no words in the next one
    if (real.seed === undefined) delete process.env.SEED; else process.env.SEED = real.seed
    setGrow([])
  }
}

const COLUMNS: [string, (m: Measure) => string | number][] = [
  ['days', m => m.days.toFixed(1)], ['died', m => (m.died ? 'yes' : 'no')], ['acts', m => m.acts], ['tries', m => m.tries], ['new', m => m.fresh], ['tries %', m => ((100 * m.tries) / (m.acts || 1)).toFixed(1)], ['walks', m => m.walks],
  ['kinds', m => m.kinds], ['depth', m => m.depth], ['laws', m => m.laws], ['walls', m => m.walls], ['goals', m => `${m.goals.done}/${m.goals.set}`],
  ['steps', m => `${m.steps.done}/${m.steps.gone}/${m.steps.set}`], ['long', m => m.long], ['things', m => m.things], ['fun', m => m.fun.mean.toFixed(1)], ['awake', m => m.fun.awake.toFixed(1)], ['low', m => m.fun.low.toFixed(1)], ['mood', m => m.mood.mean.toFixed(1)], ['low', m => m.mood.low.toFixed(1)], ['ground', m => m.ground], ['request', m => Math.round(m.request.mean)], ['most', m => m.request.most],
]
const row = (name: string, cells: (string | number)[]) => name.padEnd(13) + cells.map((c, i) => String(c).padStart(Math.max(7, COLUMNS[i]![0].length + 1))).join('')

if (import.meta.main) {
  const stop = (why: string): never => { console.error(why); process.exit(1) }
  const USE = 'Use: node tools/grow-lives.ts [policy=walker|circler|homebody|tinkerer|finder|digger|keeper|worker|real|replay] [days=15] [count=3] [seed=420] [grow=drive,matter,laws] [out=folder] [from=folder] [long=on|off]'
  if (process.env.ANTHROPIC_API_KEY && process.env.MIND === 'on') stop('The lab has no model, and here a key is set and MIND=on. Take one of them away.')
  const ask = Object.fromEntries(process.argv.slice(2).map(a => { const i = a.indexOf('='); return i < 0 ? [a, undefined] : [a.slice(0, i), a.slice(i + 1)] })) as Record<string, string | undefined>
  if (Object.entries(ask).some(([k, v]) => !['policy', 'days', 'count', 'seed', 'grow', 'out', 'from', 'long'].includes(k) || !v) || ![undefined, 'on', 'off'].includes(ask.long)) stop(USE)
  const number = (k: string, or: number, whole = true) => { const n = Number(ask[k] ?? or); return n > 0 && Number.isFinite(n) && (!whole || Number.isInteger(n)) ? n : stop(`${k} must be a ${whole ? 'whole ' : ''}number above 0.`) }
  const name = (ask.policy ?? 'tinkerer') as keyof typeof POLICIES, days = number('days', 15, false), count = number('count', 3), seed = number('seed', 420)
  if (!Object.hasOwn(POLICIES, name)) stop(USE)
  try {
    const grow = growsIn(ask.grow), out = ask.out ? resolve(ask.out) : mkdtempSync(join(tmpdir(), 'grow-lives-'))
    if (!ask.out) process.once('exit', () => rmSync(out, { recursive: true, force: true }))
    for (const s of ['SIGINT', 'SIGTERM'] as const) process.once(s, () => process.exit(1))
    if (ask.from) checkFolder(join(resolve(ask.from), 'x')) // it only reads there, but the real life is no material for the lab
    const all: Measure[] = [], dirs = Array.from({ length: count }, (_, i) => join(out, `${name}-${i + 1}`))
    for (const d of dirs) checkFolder(d)
    console.log(`${days} days, seed ${seed}, grow: ${[...grow].join(',') || 'nothing'}`)
    console.log(row('', COLUMNS.map(c => c[0])))
    for (const [i, dir] of dirs.entries()) {
      const m = await live({ dir, policy: POLICIES[name]({ from: ask.from }), days, seed, life: i + 1, grow, ...(ask.long && { long: ask.long === 'on' }) })
      all.push(m)
      console.log(row(`${name} ${i + 1}`, COLUMNS.map(c => c[1](m))))
    }
    for (const [i, a] of all.entries()) for (const [k, b] of all.entries()) if (k > i) console.log(`shared ${i + 1} and ${k + 1}: ${shared(a, b).toFixed(2)}`)
    for (const m of all) console.log(JSON.stringify(m))
  } catch (e) { stop(e instanceof Error ? e.message : String(e)) }
  process.exit(0)
}
