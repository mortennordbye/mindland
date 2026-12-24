/** node tools/bet-a2.ts from=<trial folder>[,<another>] out=<new folder> [pairs=1] [days=5]   the dry run: lives all of it with stand-ins, says what it would cost, and sends nothing
 *  npm run build && node --env-file-if-exists=.env tools/bet-a2.ts from=... out=<another new folder> pairs=2 days=5 most=<dollars>   asks, for never more than so many dollars. The same words again go on where it stopped
 *  node tools/bet-a2.ts tell out=<folder>   the table again
 *  Bet A, second try: does one long thought, when he is truly bored, make him do new things in the days after it?
 *  A pair is one start and two lives from it: the same land, weather and hour, no visitors. One gets the long thought when he is bored, the other one never does. All else is the same, and both have his drive.
 *  The start is a copy of a saved test life, which then goes on without a model (the same few places, rest and care for his body, free) until he is bored. The saved life itself is never changed, and the real one is refused.
 *  The two lives go on day by day in turn, so when the money ends both have the same days. The first line of the table decides, and it was chosen before anybody asked. */
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve, sep } from 'node:path'
import Anthropic from '@anthropic-ai/sdk'
import { priceOf, sizeOf } from '../src/server/cost.ts'
import { whyBored } from '../src/server/long.ts'
import { CONTACT, type Client } from '../src/server/mind.ts'
import { Wishes } from '../src/server/wishes.ts'
import type { World } from '../src/server/world.ts'
import { DAY } from '../src/shared/clock.ts'
import { funAt, type State } from '../src/shared/state.ts'
import { chanceOf } from './grow-lives.ts'
import { actsOf, measure, stepsOf, tryOf } from './measure.ts'
import { planning, POLICIES, scripted } from './minds.ts'
import { checkFolder, liveTrial, type Trial } from './trial.ts'

export const ARMS = ['without', 'with'] as const
export type Arm = (typeof ARMS)[number]
export const GROW = 'drive,matter,laws,ground'
const SMALL = 'claude-haiku-5-5', FAR = 'claude-sonnet-5-6'
/** sizeOf() counts too few: in 359 real requests of four test lives there were 1.14 to 1.56 times as many tokens, 1.32 in the middle. */
const REAL = 1.35, HIGH = 2
/** Tokens of the usual answer, from the same lives: a thought, a dream, and a long thought with a plan in it. The last one is a guess: without a plan it was 250, at most 617. */
const OUT = { thought: 220, dream: 1400, long: 600 }
type Ask = Parameters<Client['messages']['create']>[0]
const kindOf = (p: Ask): keyof typeof OUT => (p.output_config?.format ? 'dream' : p.model === FAR ? 'long' : 'thought')

/** The most that this request can cost: more tokens than were ever seen for its size, all of it new and written to the cache, and the longest answer that it allows. */
export const top = (p: Ask): number => priceOf(p.model, { input_tokens: 0, cache_creation_input_tokens: Math.ceil(sizeOf(p) * HIGH), cache_creation: { ephemeral_1h_input_tokens: p.cache_control?.ttl === '1h' ? Math.ceil(sizeOf(p) * HIGH) : 0 }, output_tokens: p.max_tokens } as Anthropic.Usage)

/** The money of the whole test. No request goes out when its dearest answer could pass the limit. Each answer is in the file before anything else is done with it. */
export class Till {
  spent = 0; asked = 0; lost = 0
  out = false // the limit stopped a request
  most: number
  #file: string
  constructor(most: number, file: string) {
    this.most = most; this.#file = file
    if (existsSync(file)) for (const l of readFileSync(file, 'utf8').split('\n')) if (l) try { const a = JSON.parse(l) as { usd: number; lost?: string }; this.spent += a.usd; this.asked++; if (a.lost) this.lost++ } catch { throw new Error(`A line in ${file} cannot be read, so nobody knows what was spent. Look at it first.`) }
  }
  #note(line: object) { this.asked++; appendFileSync(this.#file, JSON.stringify(line) + '\n') }
  client(real: Client, about: { pair: number; arm: Arm }): Client {
    return { messages: { create: async p => {
      const may = top(p), kind = kindOf(p)
      if (this.out || this.spent + may > this.most) { this.out = true; throw new Error(`The next request could go over $${this.most}`) }
      this.spent += may // as long as nobody knows what it cost, it cost the most
      let usd = may, m: Anthropic.Message
      try { m = await real.messages.create(p) } catch (e) {
        if (e instanceof Anthropic.APIError && typeof e.status === 'number') usd = 0 // an answer that is a fault costs nothing. When none came, nobody knows
        this.spent += usd - may; this.lost++; this.#note({ ...about, kind, usd, lost: e instanceof Error ? e.message : String(e) }); throw e
      }
      this.spent += (usd = priceOf(p.model, m.usage)) - may
      this.#note({ ...about, kind, usd, usage: m.usage, stop: m.stop_reason, answer: m.content })
      return m
    } } }
  }
}

/** A stand-in answer with the tokens that a real request of this size has: what was sent before comes from the cache, and the model of the night has none. */
export function weighed(client: Client): Client {
  return { messages: { async create(p) {
    const m = await client.messages.create(p), all = Math.round(sizeOf(p) * REAL), kind = kindOf(p), was = kind === 'thought' ? Math.round(sizeOf({ ...p, messages: p.messages.slice(0, -2) }) * REAL) : 0 // a conversation that begins finds his tools and the first text there
    return { ...m, usage: { ...m.usage, ...(kind === 'thought' ? { input_tokens: 0, cache_creation_input_tokens: all - was, cache_read_input_tokens: was } : { input_tokens: all }), output_tokens: OUT[kind] } }
  } } }
}

const trialOf = (dir: string) => JSON.parse(readFileSync(join(dir, 'trial.json'), 'utf8')) as Trial
const put = (dir: string, t: Trial) => writeFileSync(join(dir, 'trial.json'), JSON.stringify(t))
const lived = (t: Trial) => (t.now - t.start) / DAY
/** One stretch of a life, with chances that are the same for both arms of a pair. */
async function on(dir: string, more: Partial<Trial>, days: number, seed: number, client: (w: World) => Client, o: { see?: () => Promise<Buffer>; stop?: () => boolean; print?: (l: string) => void }) {
  const random = Math.random, trial: Trial = { ...trialOf(dir), ...more, days, dollars: 1e6, ended: '' } // the money is counted for all lives together, see Till
  Math.random = chanceOf(seed)
  try { await liveTrial({ dir, trial, client, dist: join(import.meta.dirname, '..', 'dist'), ...o }) } finally { Math.random = random }
  return trialOf(dir)
}
const MARGIN = 0.03 // a little more bored than he must be, so that some seconds change nothing
const AGAIN = 4 // so many copies of a start at the most
const WARM = [3, 20] as const // days without a model: his drive says nothing before two whole days are written down, and at the end he should be bored
/** A copy of the saved life that goes on without a model, always the same few places, until he is bored. It costs nothing. */
export async function prepare(from: string, to: string, seed: number): Promise<{ days: number; bored: boolean }> {
  checkFolder(from)
  if (!existsSync(join(from, 'trial.json'))) throw new Error(`No trial lives in ${from}.`)
  const s = JSON.parse(readFileSync(join(from, 'world.json'), 'utf8')) as State
  if (s.died) throw new Error(`He is dead in ${from}.`)
  const draft = `${to}-draft`
  rmSync(draft, { recursive: true, force: true }); cpSync(from, draft, { recursive: true })
  for (const f of ['drive.json', 'talk.json', 'report.html']) rmSync(join(draft, f), { force: true })
  const old = trialOf(draft); put(draft, { ...old, grow: GROW, long: false, model: SMALL, dreams: FAR, visits: [], said: [], spent: 0, failed: 0, seconds: 0 })
  const quiet = POLICIES.stayer(), dice = chanceOf(seed)
  let n = 0, bored = false, world: World | undefined
  // Not only bored, but at a moment when the long thought really comes. So the two lives are apart from their first thought on, and no money goes into days that are the same in both.
  const now = () => { if (!world || world.state.activity.kind !== 'idle') return false; const at = world.now(); return !!whyBored({ state: world.state, now: at, steps: () => [], heard: false, bored: world.grown.drives!.bored(funAt(world.state, at), at) - MARGIN, plan: new Wishes(draft).working, lived: at - (world.state.away ?? 0) }) }
  for (; n < WARM[1] && !bored; n++) {
    const t = await on(draft, { bored: undefined }, lived(old) + n + 1, seed + n, w => scripted(() => (world = w), quiet, dice), { see: async () => Buffer.from('x'), stop: () => n >= WARM[0] && now() })
    if (t.died) throw new Error(`He died without a model before the test began: ${t.died}. Take another saved life.`)
    bored = n >= WARM[0] && now()
  }
  rmSync(join(draft, 'talk.json'), { force: true }) // the real mind begins a new conversation, from what he remembers
  cpSync(draft, to, { recursive: true }); rmSync(draft, { recursive: true, force: true })
  return { days: n, bored }
}

/** What stood there at the end of a day, and what this day had. day 0: the start. */
export type Row = { pair: number; arm: Arm; day: number; fresh: number; tries: number; kinds: number; ground: number; things: string[]; plans: number; done: number; gone: number; long: number; mood: number; fun: number; died: boolean; usd: number }
export function rowOf(dir: string, pair: number, arm: Arm, day: number, from: number, usd: number): Row {
  const steps = stepsOf(dir).filter(s => s.kind === 'thought'), now = steps.filter(s => s.at > from), old = new Set(steps.filter(s => s.at <= from).flatMap(actsOf).filter(d => d.name === 'try').map(d => tryOf(d.input))), acts = now.flatMap(actsOf), tries = acts.filter(d => d.name === 'try').map(d => tryOf(d.input))
  const m = measure(dir), state = JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8')) as State, bars = readFileSync(join(dir, 'trial-bars.jsonl'), 'utf8').split('\n').flatMap(l => { try { return l ? [JSON.parse(l) as { at: number; mood: number; fun: number }] : [] } catch { return [] } }).filter(b => b.at > from), mean = (k: 'mood' | 'fun') => bars.reduce((n, b) => n + b[k], 0) / (bars.length || 1)
  const said = now.flatMap(s => s.did ?? []).filter(d => d.ok && /^(wish|change_wish)$/.test(d.name)), over = (r: RegExp) => said.reduce((n, d) => n + (r.exec(d.result ?? '')?.[1]?.split('; ').length ?? 0), 0)
  return {
    pair, arm, day, fresh: new Set(tries.filter(t => !old.has(t))).size, tries: tries.length, kinds: m.kinds, ground: m.ground, things: state.built.filter(b => b.left <= 0 && b.what !== 'mailbox').map(b => b.id), usd,
    plans: said.filter(d => ((d.input as { steps?: unknown[] } | null)?.steps?.length ?? 0) > 0).length, done: over(/You call this done: (.+?)\. (?:The first|You called|No step)/), gone: over(/You gave this up: (.+?)\. (?:The first|No step)/), long: now.filter(s => s.long).length, mood: mean('mood'), fun: mean('fun'), died: !!state.died,
  }
}

const T95 = [NaN, 12.71, 4.3, 3.18, 2.78, 2.57, 2.45, 2.36, 2.31, 2.26, 2.23, 2.2] // for the range of a mean, by the number of pairs less one
type Sum = Record<'fresh' | 'tries' | 'kinds' | 'ground' | 'things' | 'plans' | 'done' | 'gone' | 'long' | 'mood' | 'fun' | 'deaths' | 'usd' | 'days', number>
/** One life of the test, for one day: counts of its days divided by them. */
export function sumOf(rows: Row[], start: Row): Sum {
  const n = rows.length || 1, last = rows.at(-1) ?? start, add = (k: 'fresh' | 'tries' | 'plans' | 'done' | 'gone' | 'long' | 'mood' | 'fun' | 'usd') => rows.reduce((a, r) => a + r[k], 0) / n, was = new Set(start.things)
  return { fresh: add('fresh'), tries: add('tries'), kinds: (last.kinds - start.kinds) / n, ground: (last.ground - start.ground) / n, things: new Set(rows.flatMap(r => r.things).filter(t => !was.has(t))).size / n, plans: add('plans'), done: add('done'), gone: add('gone'), long: add('long'), mood: add('mood'), fun: add('fun'), deaths: Number(last.died), usd: add('usd'), days: rows.length }
}
const LINES: [keyof Sum, string][] = [['fresh', 'tries of something new'], ['tries', 'tries'], ['kinds', 'new kinds'], ['ground', 'square metres changed'], ['things', 'things finished'], ['plans', 'wishes with steps'], ['done', 'steps done'], ['gone', 'steps given up'], ['long', 'long thoughts'], ['mood', 'mood'], ['fun', 'fun'], ['deaths', 'deaths (in all)'], ['usd', 'dollars'], ['days', 'days (in all)']]
/** The table: for each count the two arms, and how much more there is with the long thought, pair by pair. Only days that both lives of a pair have. */
export function tell(rows: readonly Row[], till?: Pick<Till, 'spent' | 'asked' | 'lost'>): string {
  const pairs = [...Map.groupBy(rows, r => r.pair)].sort((a, b) => a[0] - b[0]).flatMap(([, all]) => {
    const of = (a: Arm) => all.filter(r => r.arm === a && r.day > 0).sort((x, y) => x.day - y.day), start = (a: Arm) => all.find(r => r.arm === a && r.day === 0), [a, b] = ARMS.map(of) as [Row[], Row[]], whole = (l: Row[], n: number) => l.slice(0, n), days = Math.min(a.length, b.length)
    return start('without') && start('with') && days ? [{ without: sumOf(whole(a, days), start('without')!), with: sumOf(whole(b, days), start('with')!) }] : [] // a life that ended has no more days, and the other one is counted up to the same day
  }), k = pairs.length
  if (!k) return 'No pair has a whole day in both lives yet.'
  const mean = (a: number[]) => a.reduce((n, v) => n + v, 0) / a.length, f = (v: number) => v.toFixed(2), more = (key: keyof Sum) => pairs.map(p => p.with[key] - p.without[key])
  const range = (d: number[]) => { const m = mean(d), e = k > 1 && k <= T95.length ? T95[k - 1]! * Math.sqrt(mean(d.map(v => (v - m) ** 2)) * k / (k - 1) / k) : NaN; return Number.isNaN(e) ? '' : ` (${f(m - e)} to ${f(m + e)})` }
  const main = more('fresh'), up = main.filter(v => v > 0).length, down = main.filter(v => v < 0).length
  return [
    ...(till ? [`${till.asked} requests, ${till.lost} lost, $${till.spent.toFixed(4)}.`, ''] : []), `${'for one of his days'.padEnd(26)}${'without'.padStart(9)}${'with'.padStart(9)}   more with it, for each pair, and the mean`,
    ...LINES.map(([key, name]) => `${name.padEnd(26)}${f(mean(pairs.map(p => p.without[key]))).padStart(9)}${f(mean(pairs.map(p => p.with[key]))).padStart(9)}   ${more(key).map(f).join(', ')}; ${f(mean(more(key)))}${range(more(key))}`), '',
    `The first line decides. With the long thought he tried more that was new in ${up} of ${k} pairs, and less in ${down}. ${sure(main)}`,
  ].join('\n')
}
/** When the long thought changes nothing, each difference could as well have the other sign. The share of all such signs that give a mean at least as far from zero as this one. */
export function luck(d: readonly number[]): number {
  const far = Math.abs(d.reduce((a, b) => a + b, 0)) - 1e-9, all = 2 ** d.length; let n = 0
  for (let i = 0; i < all; i++) if (Math.abs(d.reduce((a, b, k) => a + ((i >> k) & 1 ? b : -b), 0)) >= far) n++
  return n / all
}
export function sure(d: readonly number[]): string {
  if (d.length < 2) return 'One pair is a story and no answer.'
  const p = luck(d), of = p * 100 < 1 ? 'fewer than 1' : `${Math.round(p * 100)}`
  return `Luck alone gives a difference like this in ${of} of 100 such tests, so this is ${p <= 0.05 ? 'an answer for these starts' : p <= 0.15 ? 'a hint and no answer' : 'no answer'}.`
}

export type Plan = { from: string[]; out: string; pairs: number; days: number; seed: number }
/** The whole test, or what is left of it. ask: the mind behind the till. For the dry run it is a stand-in. */
export async function run(plan: Plan, till: Till, ask: (w: World, pair: number, arm: Arm) => Client, o: { see?: () => Promise<Buffer>; stop?: () => boolean; print?: (l: string) => void } = {}): Promise<Row[]> {
  const { print = () => {}, stop = () => false } = o, file = join(plan.out, 'days.jsonl'), rows: Row[] = existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l) as Row) : []
  const write = (r: Row) => { rows.push(r); appendFileSync(file, JSON.stringify(r) + '\n') }, ends = () => stop() || till.out
  const place = (pair: number) => { const at = join(plan.out, `pair${pair}`); return { at, start: join(at, 'start'), seed: plan.seed * 1000 + pair * 100 } }
  // All starts first, so a poor one costs nothing. A copy that dies or is not bored in time is made again with other chances.
  for (let pair = 1; pair <= plan.pairs && !ends(); pair++) {
    const { at, start, seed } = place(pair), from = plan.from[(pair - 1) % plan.from.length]!
    mkdirSync(at, { recursive: true })
    for (let k = 0; !existsSync(start); k++) {
      if (k === AGAIN) throw new Error(`No start for pair ${pair}: in ${AGAIN} copies of ${from} he died or was not bored. Take another saved life.`)
      const r = await prepare(from, start, seed + k * 100_000).catch((e: Error) => { print(`Pair ${pair}: ${e.message}`); return undefined })
      if (r && !r.bored) rmSync(start, { recursive: true, force: true })
      if (r) print(`Pair ${pair}, from ${basename(from)}: he lived ${r.days} days without a model and is ${r.bored ? 'bored' : 'not bored. Once more'}.`)
    }
  }
  for (let pair = 1; pair <= plan.pairs && !ends(); pair++) {
    const { at, start, seed } = place(pair)
    const zero = trialOf(start)
    for (const arm of ARMS) if (!rows.some(r => r.pair === pair && r.arm === arm)) { rmSync(join(at, arm), { recursive: true, force: true }); cpSync(start, join(at, arm), { recursive: true }); write(rowOf(join(at, arm), pair, arm, 0, zero.now, 0)) }
    for (let day = 1; day <= plan.days && !ends(); day++) for (const arm of (day + pair) % 2 ? ARMS : ARMS.toReversed()) {
      const dir = join(at, arm), was = rows.filter(r => r.pair === pair && r.arm === arm).at(-1)!
      // When one of them dies, the other one lives to the end of the same day, and then the pair is over. No money goes into days that nothing can be compared with.
      if (was.day >= day || ends() || rows.some(r => r.pair === pair && r.died && r.day < day)) continue
      const spent = till.spent, t = await on(dir, { bored: arm === 'with' ? true : undefined }, lived(zero) + day, seed + 50 + day, w => till.client(ask(w, pair, arm), { pair, arm }), { ...(o.see && { see: o.see }), stop: ends })
      if (!t.died && t.now < zero.now + day * DAY - 1000) { if (!ends()) throw new Error(`The life "${arm}" of pair ${pair} stopped: ${t.ended}`); break } // a part of a day is not counted. The same words again finish it
      write(rowOf(dir, pair, arm, day, zero.now + (day - 1) * DAY, till.spent - spent))
      print(`Pair ${pair}, day ${day}, ${arm}: ${rows.at(-1)!.fresh} new tries, ${rows.at(-1)!.plans} plans, ${rows.at(-1)!.long} long thoughts, mood ${Math.round(rows.at(-1)!.mood)}, $${till.spent.toFixed(3)} in all${t.died ? `. He died: ${t.died}` : ''}`)
    }
  }
  return rows
}

if (import.meta.main) {
  const fail = (why: string): never => { console.error(why); process.exit(1) }
  const args = process.argv.slice(2), telling = args[0] === 'tell', given = Object.fromEntries(args.slice(telling ? 1 : 0).map(a => { const i = a.indexOf('='); return i < 0 ? [a, ''] : [a.slice(0, i), a.slice(i + 1)] }))
  const USE = 'Use: node tools/bet-a2.ts from=<trial folder>[,<another>] out=<new folder> [pairs=1] [days=5] [seed=1] [most=dollars], or: node tools/bet-a2.ts tell out=<folder>. Without most= it sends nothing.'
  if (!given.out || (!telling && !given.from) || Object.keys(given).some(k => !['from', 'out', 'pairs', 'days', 'seed', 'most'].includes(k) || !given[k])) fail(USE)
  const out = resolve(given.out!), number = (k: string, or: number, whole = true) => { const n = Number(given[k] ?? or); return n > 0 && Number.isFinite(n) && (!whole || Number.isInteger(n)) ? n : fail(`${k} must be a ${whole ? 'whole ' : ''}number above 0.`) }
  if (telling) { const f = join(out, 'days.jsonl'); if (!existsSync(f)) fail('There is no test in this folder.'); console.log(tell(readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l) as Row))); process.exit(0) }
  const dry = given.most === undefined, plan: Plan = { from: given.from!.split(',').map(f => resolve(f)), out, pairs: number('pairs', 1), days: number('days', 5), seed: number('seed', 1) }, note = join(out, 'bet.json'), what = JSON.stringify({ ...plan, dry })
  const root = realpathSync(join(import.meta.dirname, '..'))
  if (!existsSync(dirname(out)) || (realpathSync(dirname(out)) + sep).startsWith(root + sep) || plan.from.some(f => out === f || out.startsWith(f + sep))) fail('out must be in a folder that is there, not in this repository and not in a saved life.')
  if (existsSync(out) && !existsSync(note)) fail(`${out} is there already, and it is no test.`)
  const was = existsSync(note) ? (JSON.parse(readFileSync(note, 'utf8')) as Plan & { dry: boolean }) : undefined
  if (was && (was.dry !== dry || was.seed !== plan.seed || was.from.join() !== plan.from.join())) fail('A test goes on with the same saved lives and the same seed, and a dry one never becomes a real one. More days, pairs or dollars are allowed.')
  try { for (const f of plan.from) { checkFolder(f); if (!existsSync(join(f, 'trial.json'))) throw new Error(`No trial lives in ${f}.`) } } catch (e) { fail((e as Error).message) }
  if (!dry && !process.env.ANTHROPIC_API_KEY) fail('There is no key (ANTHROPIC_API_KEY).')
  if (!dry && !existsSync(join(root, 'dist', 'main.js'))) fail('Run "npm run build" first. He sees through the page.')
  mkdirSync(out, { recursive: true }); writeFileSync(note, what)
  let enough = false
  process.on('SIGINT', () => { if (enough) process.exit(1); enough = true; console.log('It stops after this thought.') })
  const till = new Till(dry ? Infinity : number('most', 1, false), join(out, 'answers.jsonl')), log = console.error
  console.log(`${plan.pairs} ${plan.pairs > 1 ? 'pairs' : 'pair'} of ${plan.days} days from ${plan.from.map(f => basename(f)).join(', ')}. ${dry ? 'DRY: stand-ins answer, and nothing is sent.' : `At most $${till.most}. Each answer goes to ${join(out, 'answers.jsonl')}`}`)
  const real = dry ? undefined : new Anthropic(CONTACT), minds = new Map<string, Client>(), worlds = new Map<string, World>()
  const standIn = (w: World, pair: number, arm: Arm): Client => { const k = `${pair} ${arm}`; worlds.set(k, w); if (!minds.has(k)) minds.set(k, weighed(planning(() => worlds.get(k)!, POLICIES.walker(), chanceOf(plan.seed * 1000 + pair), FAR))); return minds.get(k)! }
  try {
    const rows = await run(plan, till, real ? () => real : standIn, { ...(dry && { see: async () => Buffer.from('x') }), stop: () => enough, print: l => console.log(l) })
    console.log(`\n${tell(rows, till)}`)
    if (dry) {
      const of = (arm: Arm) => { const l = rows.filter(r => r.arm === arm && r.day > 0); return l.reduce((n, r) => n + r.usd, 0) / (l.length || 1) }, long = (12_000 * 2 + OUT.long * 10) / 1e6, most = of('without') + long, pair = (n: number) => n * plan.days * (of('without') + most)
      console.log(`\nWHAT IT WOULD COST, from the size of these requests. The table above says nothing about him: the stand-ins only show that the way works.\nOne of his days: $${of('without').toFixed(3)} without, $${of('with').toFixed(3)} with it, and $${most.toFixed(3)} when he is bored each day.\n${[...new Set([1, 3, plan.pairs])].map(n => `${n} ${n > 1 ? 'pairs' : 'pair'} of ${plan.days} days: about $${(n * plan.days * (of('without') + of('with'))).toFixed(2)} to $${pair(n).toFixed(2)}. When all pairs agree, luck alone does that in ${n > 1 ? (200 * 0.5 ** n).toFixed(1) : 100} of 100 tests.`).join('\n')}\nNothing was sent.`)
    } else if (till.out) console.log(`The limit of $${till.most} stopped it. Only whole days are in the table.`)
  } catch (e) { log(e instanceof Error ? e.message : e); console.log(`$${till.spent.toFixed(4)} was spent. The same words again go on from here.`); process.exit(1) }
  process.exit(0)
}
