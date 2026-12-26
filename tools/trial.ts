/** npm run trial <new folder> [days=10] [dollars=1] [gap=120] [visitors=file.json] [plans=off]   lets a test raccoon live there, faster than time
 *  npm run trial <the same folder> [days=...] [dollars=...]                           goes on where it stopped
 *  npm run trial report <folder>                                                     writes the report again
 *  npm run trial look <folder>                                                       opens a window on a copy of it, to look back at his days
 *  plans=off: the model of the night never thinks by day, so that two trials can be compared.
 *  GROW=drive,matter,laws in the environment: the flags of a new trial. A trial that goes on keeps its own.
 *  gap: seconds between two thoughts. dollars: the most that this folder may cost in all. Ctrl+C stops after the thought that is running. */
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { parseEnv } from 'node:util'
import Anthropic from '@anthropic-ai/sdk'
import { admin } from '../src/server/admin.ts'
import { ANSWER, dayIn, hasPrice, priceOf, Purse, sizeOf, worst } from '../src/server/cost.ts'
import { Eyes } from '../src/server/eyes.ts'
import { Journal, type Step } from '../src/server/journal.ts'
import { load, save } from '../src/server/keep.ts'
import { Memory } from '../src/server/memory.ts'
import { drawable } from '../src/server/grown.ts'
import { Judge, mostFor } from '../src/server/judge.ts'
import { Mind, type Client } from '../src/server/mind.ts'
import { grows, growsIn, setGrow } from '../src/shared/grow.ts'
import { Past } from '../src/server/past.ts'
import { deathOf, keepBefore } from '../src/server/revisions.ts'
import { upgrade } from '../src/server/upgrade.ts'
import { openWindow, outside, own } from '../src/server/window.ts'
import { World } from '../src/server/world.ts'
import { clockTime, DAY, dayNumber, HOUR, hourOf, MINUTE, until } from '../src/shared/clock.ts'
import { live, needs, type View } from '../src/shared/state.ts'
import { report, saysOf } from './report.ts'
import { Virtual } from './virtual.ts'

export type Visit = { day: number; hour: number; name: string; says?: string[]; letter?: string; without?: string[]; test?: { about: string; expect?: string[]; never?: string[] } }
/** What the trial itself must know to go on later. */
export type Trial = {
  start: number; now: number; days: number; dollars: number; gap: number; model: string; dreams?: string; grow?: string; long?: false; bored?: true // grow: the flags of this life, as in GROW. long: false when the model of the night never thinks by day. bored: it thinks when he is truly bored, also with long: false
  spent: number; seconds: number; failed: number // seconds: of real time. failed: requests and pictures
  visits: Visit[]; said: { visit: number; line: number; at: number }[]; unsent?: true; ended: string
  died?: string // why his life ended, when it did
}
const root = join(import.meta.dirname, '..')
// native: on a Mac "DATA" and "data" are one folder, and only this one says so.
const real = (path: string): string => { try { return realpathSync.native(path) } catch { const up = dirname(path); return up === path ? path : join(real(up), path.slice(up.length)) } }

/** The checkout that this one hangs on: a git worktree has a file ".git" that names it, and the real life can lie there. Else it is this one. It throws when it cannot be found, because then nobody knows where the real life is. */
export function mainOf(checkout: string): string {
  const git = join(checkout, '.git')
  if (!existsSync(git) || statSync(git).isDirectory()) return checkout
  const at = resolve(checkout, /^gitdir: (.+)$/m.exec(readFileSync(git, 'utf8'))![1]!.trim())
  return dirname(resolve(at, readFileSync(join(at, 'commondir'), 'utf8').trim()))
}
/** Every folder where the real life can be, or its second copy: what the environment says, and "data" and what .env says in this checkout and in the main one. */
export function realFolders(checkout = root, env: NodeJS.ProcessEnv = process.env): string[] {
  return [...new Set([checkout, mainOf(checkout)])].flatMap(c => {
    const file = join(c, '.env'), said = existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {}
    return [join(c, 'data'), ...[said.DATA_DIR, said.BACKUP_DIR].flatMap(d => (d ? [resolve(c, d)] : []))]
  }).concat([env.DATA_DIR, env.BACKUP_DIR].flatMap(d => (d ? [resolve(d)] : [])))
}
/** Throws when a trial must not live in this folder. */
export function checkFolder(folder: string, theReal = realFolders()): void {
  const dir = real(resolve(folder))
  for (const r of theReal.filter(Boolean).map(r => real(resolve(r)))) if (dir === r || dir.startsWith(r + sep) || r.startsWith(dir + sep)) throw new Error(`${folder} belongs to the real raccoon. Name a new folder.`)
  if (existsSync(dir) && readdirSync(dir).length && !existsSync(join(dir, 'trial.json'))) throw new Error(`${folder} is not empty, and no trial lives there. Name a new folder.`)
}
export function checkVisits(v: unknown): Visit[] {
  if (!Array.isArray(v)) throw new Error('The file of visitors is not a list.')
  for (const [i, o] of (v as Partial<Visit>[]).entries()) if (!(o.day! >= 1) || !(o.hour! >= 0 && o.hour! < 24) || typeof o.name !== 'string' || !(typeof o.letter === 'string' || (Array.isArray(o.says) && o.says.length && o.says.every(s => typeof s === 'string')))) throw new Error(`Visitor ${i + 1} needs a day, an hour, a name (it can be empty), and "says" or "letter".`)
  return (v as Visit[]).toSorted((a, b) => a.day - b.day || a.hour - b.hour)
}

export type Life = { dir: string; trial: Trial; client: Client | ((world: World) => Client); see?: (view: View) => Promise<Buffer>; dist?: string; port?: number; stop?: () => boolean; print?: (line: string) => void }
/** Lives until the last day, the last dollar or stop(). The same parts as in src/server/index.ts, with another clock. */
export async function liveTrial({ dir, trial, client, see, dist, port = 0, stop = () => false, print = () => {} }: Life): Promise<void> {
  const from = trial.now, file = join(dir, 'trial.json'), clock = new Virtual(trial.now), began = Date.now(), before = trial.seconds
  setGrow(growsIn(trial.grow))
  upgrade(dir, keepBefore)
  const world = new World(dir, clock.now, clock), purse = new Purse(dir, 1, clock.now), memory = new Memory(dir), journal = new Journal(dir)
  const view = (): View => drawable({ now: clock.now(), name: world.state.name || 'The raccoon', state: world.state, cost: { today: purse.today, limit: purse.limit }, ...world.ground, ...world.next })
  const past = new Past(dir, () => { const { now, cost, ...kept } = view(); return kept }, v => outside({ ...v, now: 0, cost: null }), world) // to look back at this life too
  world.on('change', past.note)
  const keep = () => { trial.now = clock.now(); trial.seconds = before + (Date.now() - began) / 1000; save(file, trial) }
  const note = (what: string, ms: number) => appendFileSync(join(dir, 'trial-times.jsonl'), JSON.stringify({ at: clock.now(), what, ms: Math.round(ms) }) + '\n')
  // The most that one request can cost: a long conversation that is not in the cache yet, and the longest answer.
  const most = (model: string) => priceOf(model, { input_tokens: 30_000, output_tokens: 6000, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, cache_creation: null } as Anthropic.Usage) * 1.5
  // A dream is one request of its own, so its real size is known. An answer of 2000 tokens is twice the longest dream so far. With "sense" it thinks longer, and nobody knows how long: there the longest answer counts.
  const costs = (p: Parameters<Client['messages']['create']>[0]) => p.output_config?.format ? grows('sense') ? mostFor(p as Anthropic.MessageCreateParamsNonStreaming) : priceOf(p.model, { input_tokens: sizeOf(p) * 1.3, output_tokens: ANSWER, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, cache_creation: null } as Anthropic.Usage) : p.model !== trial.model ? worst(p) : most(p.model)
  const mindOf = typeof client === 'function' ? client(world) : client
  let used = false // the next request does not fit in the money: the trial ends, and he does not live on without his dreams
  const wrong: Record<string, number> = {} // failures in a row, for each kind
  let mind: Mind | undefined, trouble = '', thoughts = 0
  const measured = async <T>(what: string, work: () => Promise<T>): Promise<T> => {
    const t = performance.now()
    try { const r = await clock.hold(work); wrong[what] = 0; note(what, performance.now() - t); return r } catch (e) { wrong[what] = (wrong[what] ?? 0) + 1; trial.failed++; trouble = e instanceof Error ? e.message : String(e); throw e }
  }
  const careful: Client = { messages: { create: p => measured(p.output_config?.format ? 'dream' : 'thought', async () => {
    if ((used = trial.spent + costs(p) > trial.dollars)) throw new Error('The money of this trial is used')
    const m = await mindOf.messages.create(p)
    trial.spent += priceOf(p.model, m.usage)
    keep()
    return m
  }) } }

  let eyes: Eyes | undefined, server: Server | undefined
  if (!see) {
    server = openWindow(world, view, () => eyes?.last, dist!, undefined, admin({ world, view, journal, memory, mind: () => mind, dir, dist: dist!, past }), past.public).admin.listen(port, '127.0.0.1')
    await new Promise((done, no) => { server!.once('listening', done as () => void); server!.once('error', no) })
    const url = own('127.0.0.1', (server.address() as AddressInfo).port)
    print(`Look in at ${url}, or behind the scenes at ${url}/?admin`)
    eyes = new Eyes(url)
    see = v => eyes!.see(v)
  }
  mkdirSync(join(dir, 'pictures'), { recursive: true })
  let pictured = Math.max(0, ...readdirSync(join(dir, 'pictures')).map(f => parseInt(f)))
  const look = async () => {
    const v = view(), jpg = await measured('picture', () => see!(v))
    if (v.now - pictured > 6 * HOUR) writeFileSync(join(dir, 'pictures', `${pictured = v.now}.jpg`), jpg) // some for the report
    return jpg
  }
  if (grows('judge')) world.judged((book, matter) => new Judge({ client: careful, purse, model: process.env.JUDGE_MODEL ?? trial.dreams ?? trial.model, book, matter, now: clock.now, day: () => dayIn(clock.now()) }))
  mind = new Mind({ world, client: careful, purse, see: look, name: process.env.RACCOON_NAME, model: trial.model, dreams: trial.dreams, long: trial.long !== false && (usd => trial.spent + usd <= trial.dollars), bored: !!trial.bored && (usd => trial.spent + usd <= trial.dollars), gap: trial.gap * 1000, memory, journal })
  world.on('change', () => { trial.now = clock.now() })

  const bars = () => {
    const now = clock.now(), s = live(world.state, now)
    appendFileSync(join(dir, 'trial-bars.jsonl'), JSON.stringify({ at: now, mood: s.mood.level, does: s.activity.kind, ...needs(s, now) }, (_, v) => (typeof v === 'number' && v < 1000 ? Math.round(v) : v)) + '\n')
    clock.after(HOUR / 2, bars)
  }
  const visitors = async () => {
    const first = trial.start - hourOf(trial.start) * HOUR
    for (const [i, v] of trial.visits.entries()) {
      const at = first + (v.day - 1) * DAY + v.hour * HOUR
      for (let n = 0; n < saysOf(v, trial).length; n++) {
        const words = saysOf(v, trial)[n]!
        if (trial.said.some(d => d.visit === i && d.line === n)) continue
        await clock.wait(at - clock.now())
        // A visitor who sees that he sleeps waits, but not for ever.
        for (const t = clock.now(); !v.letter && world.state.activity.kind === 'sleep' && clock.now() - t < 10 * HOUR;) await clock.wait(5 * MINUTE)
        if (!v.letter) world.watch(true)
        trial.said.push({ visit: i, line: n, at: clock.now() })
        if (v.letter) { if (world.state.built.some(b => b.what === 'mailbox')) world.wild.post(words, v.name); else trial.unsent = true } else world.hear(words, v.name)
        print(`  Day ${dayNumber(trial.start, clock.now())}, ${clockTime(clock.now())}: ${v.name || 'A voice'} ${v.letter ? 'writes' : 'says'}: ${words}`)
        await clock.wait(Math.max(2.5 * trial.gap, 300) * 1000) // time for an answer or two
        if (n === saysOf(v, trial).length - 1) world.watch(false)
      }
    }
  }
  const end = trial.start + trial.days * DAY
  journal.on('step', (s: Step) => {
    if (s.kind !== 'thought' || s.did?.some(d => d.result)) return // the first news of each thought
    if (++thoughts % 20) return
    const done = (clock.now() - from) / (end - from), sec = (Date.now() - began) / 1000
    print(`Day ${dayNumber(trial.start, clock.now())}, ${clockTime(clock.now())}. ${thoughts} thoughts in ${Math.round(sec / 60)} minutes, $${trial.spent.toFixed(4)}, mood ${s.mood}. About ${Math.round((sec / done) * (1 - done) / 60)} minutes left.`)
  })
  bars()
  void visitors()
  void mind.live()
  await clock.run(end, () => {
    const death = deathOf(dir)
    trial.died = death?.why
    trial.ended = death ? `He died: ${death.why}.` : clock.now() >= end ? 'All days are lived.' : used || trial.spent + most(trial.model) > trial.dollars ? `The limit of $${trial.dollars} is reached.` : Object.values(wrong).some(n => n >= 4) ? `Four things in a row did not work: ${trouble}` : stop() ? 'You stopped it.' : ''
    return !!trial.ended
  })
  trial.ended ||= 'All days are lived.'
  world.stop(); world.save(); keep()
  server?.close(); server?.closeAllConnections()
  await eyes?.close()
}

/** A window on a trial that is over. It works on a copy, and time stands still, so nothing in the trial changes. */
export function lookAt(from: string, dist: string, port = 0) {
  const dir = mkdtempSync(join(tmpdir(), 'ai-look-')), { now: end } = load<Trial>(join(from, 'trial.json'), {} as Trial), clock = new Virtual(end), { grow } = load<Partial<Trial>>(join(from, 'trial.json'), {})
  setGrow(growsIn(grow))
  const away = () => rmSync(dir, { recursive: true, force: true }) // it is a whole life, so it does not stay in the folder for other things
  process.once('exit', away)
  cpSync(from, dir, { recursive: true })
  upgrade(dir, keepBefore)
  const world = new World(dir, clock.now, clock), memory = new Memory(dir), journal = new Journal(dir), view = (): View => drawable({ now: end, name: world.state.name || 'The raccoon', state: world.state, cost: null, ...world.ground, ...world.next })
  const past = new Past(dir, () => { const { now, cost, ...kept } = view(); return kept }, v => outside({ ...v, now: 0, cost: null }), world)
  return openWindow(world, view, () => undefined, dist, undefined, admin({ world, view, journal, memory, mind: () => undefined, dir, dist, past }), past.public).admin.listen(port, '127.0.0.1').once('close', () => { world.stop(); away(); process.off('exit', away) })
}

if (import.meta.main) {
  const stop = (why: string): never => { console.error(why); process.exit(1) }
  const args = process.argv.slice(2), ask = Object.fromEntries(args.filter(a => a.includes('=')).map(a => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)])), words = args.filter(a => !a.includes('='))
  const again = words[0] === 'report', look = words[0] === 'look', folder = words[again || look ? 1 : 0], env = process.env
  if (!folder || words.length > (again || look ? 2 : 1) || Object.keys(ask).some(k => !['days', 'dollars', 'gap', 'visitors', 'plans'].includes(k)) || !['on', 'off', undefined].includes(ask.plans)) stop('Use: npm run trial <new folder> [days=10] [dollars=1] [gap=120] [visitors=file.json] [plans=off], or: npm run trial report <folder>, or: npm run trial look <folder>')
  const dir = resolve(folder!), file = join(dir, 'trial.json'), dist = join(root, 'dist')
  const number = (k: string, or: number) => { const n = Number(ask[k] ?? or); return n > 0 && Number.isFinite(n) ? n : stop(`${k} must be a number above 0.`) }
  try { checkFolder(dir) } catch (e) { stop((e as Error).message) }
  const write = () => { const html = join(dir, 'report.html'); writeFileSync(html, report(dir)); console.log(`The report is in ${html}`) }
  if (again) { if (!existsSync(file)) stop('No trial lives in this folder.'); write(); process.exit(0) }
  if (look) {
    if (!existsSync(file) || !existsSync(join(dist, 'main.js'))) stop('No trial lives in this folder, or "npm run build" was not run.')
    for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => process.exit(0))
    const s = lookAt(dir, dist, Number(env.TRIAL_PORT ?? 0))
    s.once('listening', () => console.log(`Look back at his days at http://127.0.0.1:${(s.address() as AddressInfo).port}. Ctrl+C stops it.`))
  } else await run()
  async function run() {
    if (!env.ANTHROPIC_API_KEY) stop('There is no key (ANTHROPIC_API_KEY).')
    if (!existsSync(join(dist, 'main.js'))) stop('Run "npm run build" first. He sees through the page.')
    const start = Date.now() + until(7.5, Date.now()), old = load<Trial | null>(file, null)
    if (old && (ask.visitors || (ask.gap && Number(ask.gap) !== old.gap))) stop('A trial goes on with the same visitors and the same gap.')
    if (old && ask.plans && (ask.plans === 'off') !== (old.long === false)) stop('A trial goes on with or without the long thoughts, as it began.')
    const model = old?.model ?? env.MODEL ?? 'claude-haiku-5-5'
    const dreams = old ? old.dreams : (env.DREAM_MODEL ?? 'claude-sonnet-5-6')
    try { growsIn(old ? old.grow : env.GROW) } catch (e) { stop((e as Error).message) }
    for (const m of [model, dreams ?? model]) if (!hasPrice(m)) stop(`No price for the model "${m}".`)
    const trial: Trial = { ...(old ?? { start, now: start, model, dreams, ...(env.GROW && { grow: env.GROW }), ...(ask.plans === 'off' && { long: false as const }), gap: number('gap', 120), spent: 0, seconds: 0, failed: 0, said: [], visits: checkVisits(JSON.parse(readFileSync(ask.visitors ?? join(import.meta.dirname, 'visitors.json'), 'utf8'))) }), days: number('days', old?.days ?? 10), dollars: number('dollars', old?.dollars ?? 1), ended: '' }
    if (old?.died) { console.log(`His life has ended: ${old.died}. It does not go on.`); write(); process.exit(0) }
    mkdirSync(dir, { recursive: true }); save(file, trial)
    let enough = false
    process.on('SIGINT', () => { if (enough) process.exit(1); enough = true; console.log('It stops after this thought.') })
    process.on('SIGTERM', () => { enough = true })
    console.log(`${old ? 'He goes on' : 'He begins'}: ${trial.days} days, at most $${trial.dollars}, a thought every ${trial.gap} seconds of his world.`)
    await liveTrial({ dir, trial, client: new Anthropic(), dist, port: Number(env.TRIAL_PORT ?? 0), stop: () => enough, print: l => console.log(l) })
    console.log(`${trial.ended} It cost $${trial.spent.toFixed(4)}.`)
    write()
    process.exit(0)
  }
}
