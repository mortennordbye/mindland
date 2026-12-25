/**
 * Does he look after himself? Lives without a model, with and without "needs" and "pace", in one table: node tools/care-report.ts [days=15] [count=1] [seed=420] [policy=keeper,worker,real] [grow=drive/drive,needs/drive,needs,pace] [season=spring,poor] [lives=on] [json=on]
 * count: lives of each kind, each with its own weather and chances. The same number is the same land and weather with each switch, so the rows can be compared.
 * poor: he begins with nothing in the late autumn, and the snow comes after some days. lives: one row for each life too. json: the numbers of each life at the end.
 * A life of 15 days takes 20 to 35 seconds, more on a busy computer: about ten minutes for all 18, and count=3 half an hour. policy, grow and season make it shorter.
 * It costs nothing. It counts by itself what the world was and what each request said, so a life without the switch is counted in the same way.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DAY, dayOf, HOUR, MINUTE } from '../src/shared/clock.ts'
import { type Grow, growsIn } from '../src/shared/grow.ts'
import { STRONG, strengthOf } from '../src/shared/habits.ts'
import { NEED_KEYS, needStep, type NeedKey, type NeedStep } from '../src/shared/need.ts'
import { live as liveState, needs } from '../src/shared/state.ts'
import { live, type Life } from './grow-lives.ts'
import { stepsOf } from './measure.ts'
import { careIn, heardIn, POLICIES } from './minds.ts'

export const THOUGHT_USD = 0.0007 // what one thought of his real life costs
export const SEASONS = { spring: 0, poor: 31 } as const // the day of the year on which he begins
const LOOKS_EACH = 2 * MINUTE, OUTSIDE = 86_400_000

/** What one life was. Hours are hours of his day. */
export type Care = {
  days: number; died: boolean; acts: number; thoughts: number; usd: number // in one of his days. usd: in one day outside
  hungry: number; hurts: number; critical: number // hours in a day with food under 20, and awake with a need that hurts, and that is critical
  hours: Partial<Record<NeedKey, number>> // the same for each need: hurts or worse, all hours of this life
  low: number // his lowest food
  lines: number; again: number; most: number // new lines about his body and his things in a day, how many of them he had read already within a day, and the most in one thought
  over: number // thoughts with more new lines of "needs" than the design allows: three, and four when it is critical. Only with the switch
  kinds: Record<string, number>; often: [string, number][] // all of this life. "old": words from before "needs" that still come with the switch. often: the sentences that came again the most
  fish: number[]; waits: number[] // hours from "a fish is in the trap" until he took one, and how long the ones wait that he has not taken
  strong?: number // the day on which "tend in morning" was strong
  alone: number // the most runs of the body with a thing of his in one day
  still: number // the longest time in hours that he stood awake and did nothing
}
/** Sees a life go by, and counts. */
export function watcher(needsOn: boolean) {
  const hours: Care['hours'] = {}, kinds: Record<string, number> = {}, had = new Map<string, number>(), again = new Map<string, number>(), fish: number[] = [], runs = new Map<number, number>()
  const o = { hungry: 0, hurts: 0, critical: 0, low: 100, lines: 0, again: 0, most: 0, over: 0, still: 0, thoughts: 0 }
  let from = 0, end = 0, worst = 0, strong: number | undefined, since: number | undefined, idle: number | undefined, inTrap = 0, tends = false, last = 0
  const watch: NonNullable<Life['watch']> = (w, clock) => {
    const steps: Partial<Record<NeedKey, NeedStep>> = {}
    from = last = clock.now()
    const look = () => {
      const now = clock.now(), s = liveState(w.state, now), h = (now - last) / HOUR // his body as it is at this moment, without a change to it
      if (s.died) return
      last = end = now
      const n = needs(s, now), awake = s.activity.kind !== 'sleep'
      worst = 0
      for (const k of NEED_KEYS) { const step = steps[k] = needStep(k, n[k], steps[k]); worst = Math.max(worst, step); if (awake && step >= 3) hours[k] = (hours[k] ?? 0) + h }
      if (awake && worst === 3) o.hurts += h; if (awake && worst > 3) o.critical += h
      if (n.food < 20) o.hungry += h
      o.low = Math.min(o.low, n.food)
      const swims = s.heaps.filter(h => h.has.fish && s.built.some(b => b.id === h.in && b.what === 'fish trap')).reduce((n, h) => n + h.has.fish!.n, 0)
      if (swims < inTrap && since !== undefined) { fish.push((now - since) / HOUR); since = undefined }
      if (swims) since ??= now; else since = undefined
      inTrap = swims
      if (s.activity.kind === 'idle') { idle ??= now; o.still = Math.max(o.still, (now - idle) / HOUR) } else idle = undefined
      const tend = s.habits.doing?.act === 'tend'
      if (tend && !tends) runs.set(dayOf(now), (runs.get(dayOf(now)) ?? 0) + 1)
      tends = tend
      if (strong === undefined && s.habits.all.some(a => a.act === 'tend' && a.when === 'in morning' && strengthOf(a, now) >= STRONG)) strong = dayOf(now) - dayOf(from) + 1
      clock.after(LOOKS_EACH, look)
    }
    w.on('change', () => { if (w.state.activity.kind !== 'idle') idle = undefined }) // also an act that is over before the next look
    look()
    return p => {
      const heard = heardIn(p), now = clock.now()
      if (!heard) return
      o.thoughts++
      const first = p.messages.length === 1
      let n = 0, new_ = 0
      for (const l of careIn(heard.lines)) {
        const was = had.get(l.text), soon = was !== undefined && now - was < DAY
        had.set(l.text, now)
        if (first && soon) continue // the conversation began again, and he gets all that stands: this is no new word to him
        const kind = needsOn && !l.new_ ? 'old' : l.kind
        n++; new_ += Number(l.new_); kinds[kind] = (kinds[kind] ?? 0) + 1
        if (soon) { o.again++; again.set(l.text, (again.get(l.text) ?? 0) + 1) }
      }
      o.lines += n; if (!first) { o.most = Math.max(o.most, n); if (needsOn && new_ > (worst > 3 ? 4 : 3)) o.over++ }
    }
  }
  return { watch, result(died: boolean, acts: number): Care {
    const days = Math.max(LOOKS_EACH, end - from) / DAY, each = (v: number) => v / days, waits = since === undefined ? [] : [(end - since) / HOUR]
    return { days, died, acts: each(acts), thoughts: each(o.thoughts), usd: each(o.thoughts) * THOUGHT_USD * (OUTSIDE / DAY), hungry: each(o.hungry), hurts: each(o.hurts), critical: each(o.critical), hours, low: o.low, lines: each(o.lines), again: each(o.again), most: o.most, over: o.over, kinds, often: [...again].sort((a, b) => b[1] - a[1]).slice(0, 5), fish, waits, ...(strong !== undefined && { strong }), alone: Math.max(0, ...runs.values()), still: o.still }
  } }
}
/** One life and its numbers. The folder goes away again. */
export async function careOf(o: { policy: keyof typeof POLICIES; grow: string; days: number; seed: number; life: number; from?: number }): Promise<Care> {
  const dir = mkdtempSync(join(tmpdir(), 'care-')), grow: Set<Grow> = growsIn(o.grow), see = watcher(grow.has('needs'))
  try {
    const m = await live({ dir, policy: POLICIES[o.policy](), days: o.days, seed: o.seed, life: o.life, grow, usd: THOUGHT_USD, watch: see.watch, ...(o.from && { from: o.from }) })
    return see.result(m.died, m.acts)
  } finally { rmSync(dir, { recursive: true, force: true }) }
}

const mean = (a: number[]) => (a.length ? a.reduce((n, v) => n + v, 0) / a.length : NaN)
/** The middle one. A fish that nobody took waits at least so long, so it counts too when that is longer than the middle. */
export const middle = (a: number[]) => { const b = [...a].sort((x, y) => x - y); return b.length ? (b[(b.length - 1) >> 1]! + b[b.length >> 1]!) / 2 : NaN }
const is = (v: number, n = 1) => (Number.isFinite(v) ? v.toFixed(n) : '-')
const fishOf = (a: readonly Care[]) => middle(a.flatMap(c => [...c.fish, ...c.waits])), taken = (a: readonly Care[]) => `${a.reduce((n, c) => n + c.fish.length, 0)}/${a.reduce((n, c) => n + c.fish.length + c.waits.length, 0)}`
const COLUMNS: [string, (a: readonly Care[]) => string][] = [
  ['days', a => is(mean(a.map(c => c.days)))], ['died', a => `${a.filter(c => c.died).length}/${a.length}`], ['food<20', a => is(mean(a.map(c => c.hungry)))], ['lowest', a => is(Math.min(...a.map(c => c.low)), 0)], ['hurts', a => is(mean(a.map(c => c.hurts)))], ['critical', a => is(mean(a.map(c => c.critical)), 2)],
  ['fish', taken], ['wait', a => is(fishOf(a))], ['strong', a => { const d = a.flatMap(c => c.strong ?? []); return d.length ? `${is(mean(d))} (${d.length})` : '-' }], ['alone', a => String(Math.max(...a.map(c => c.alone)))],
  ['lines', a => is(mean(a.map(c => c.lines)))], ['again', a => is(mean(a.map(c => c.again)))], ['most', a => String(Math.max(...a.map(c => c.most)))], ['acts', a => is(mean(a.map(c => c.acts)), 0)], ['thoughts', a => is(mean(a.map(c => c.thoughts)), 0)], ['dollars', a => is(mean(a.map(c => c.usd)), 2)], ['still', a => is(Math.max(...a.map(c => c.still)))],
]
const NAME = 34
const row = (name: string, cells: string[]) => name.padEnd(NAME) + cells.map((c, i) => c.padStart(Math.max(6, COLUMNS[i]![0].length) + 1)).join('')
export const MEANS = `Hours are hours of his day. A day is a mean over all days that he lived.
food<20, hurts, critical: hours in a day. The last two only awake, and for all needs. lowest: his lowest food in all lives.
fish: how often he took fish out of a trap, of all times that some swam in. wait: the middle of the hours until he took it, or that it still waits. strong: the mean day on which his morning way to a thing was a strong habit (in so many lives). alone: the most runs of the body with a thing of his in one day.
lines: new lines about his body and his things in a day. Without "needs" these are the old words. again: how many of them he had read within a day before. most: the most in one thought.
dollars: in one day outside, at ${THOUGHT_USD} for a thought. still: the longest time that he stood awake and did nothing.`

/** A life in the table: what it was, and its numbers. */
export type Row = { policy: string; grow: string; season: string; life: number; care: Care }
/** The rules of the design, each with what was measured. Only those that these lives can answer. */
export function rules(rows: readonly Row[]): { ok: boolean; text: string }[] {
  const out: { ok: boolean; text: string }[] = [], say = (ok: boolean, text: string) => out.push({ ok, text }), of = (f: Partial<Row>) => rows.filter(r => Object.entries(f).every(([k, v]) => r[k as keyof Row] === v)), base = [...new Set(rows.map(r => r.grow))].find(g => !growsIn(g).has('needs'))
  for (const grow of [...new Set(rows.map(r => r.grow))].filter(g => growsIn(g).has('needs'))) {
    const all = of({ grow }), pairs = all.flatMap(r => { const b = rows.find(b => b.grow === base && b.policy === r.policy && b.season === r.season && b.life === r.life); return b ? [[r, b] as const] : [] }), keeper = of({ grow, policy: 'keeper' }), worker = of({ grow, policy: 'worker' }), n = (name: string) => `${grow}: ${name}`
    if (pairs.length) {
      const more = pairs.filter(([r, b]) => r.care.died && !b.care.died), slow = pairs.filter(([r, b]) => r.care.acts < 0.8 * b.care.acts)
      say(!more.length, n(`no life dies that lives without the switch: ${more.length} of ${pairs.length}`))
      say(!slow.length, n(`acts not under 0.8 of the same life without the switch: ${slow.length} of ${pairs.length} are`))
    }
    if (keeper.length && worker.length) { const k = mean(keeper.map(r => r.care.hungry)), w = mean(worker.map(r => r.care.hungry)); say(k < w / 4, n(`keeper has under a quarter of the hungry hours of worker: ${is(k)} and ${is(w)} in a day`)) }
    if (keeper.length) {
      const wait = fishOf(keeper.map(r => r.care)), late = keeper.filter(r => !(r.care.strong! <= 5))
      say(wait < 12, n(`keeper takes the fish within 12 hours: ${is(wait)}`)); say(!late.length, n(`the morning way of keeper is strong on day 5 or sooner: not in ${late.length} of ${keeper.length}`))
    }
    say(all.every(r => r.care.alone <= 5), n(`the body alone runs 5 times a day or less: ${Math.max(...all.map(r => r.care.alone))}`)); say(all.every(r => !r.care.over), n(`three new lines in a thought or less, and four when it is critical: ${all.reduce((n, r) => n + r.care.over, 0)} thoughts have more`))
  }
  return out
}
/** The one table: a group for each season and policy, a row for each switch. */
export function table(rows: readonly Row[]): string {
  const out = [row('', COLUMNS.map(c => c[0]))]
  for (const [i, all] of [...Map.groupBy(rows, r => `${r.season} ${r.policy}`).values()].entries()) { if (i) out.push(''); for (const [grow, a] of Map.groupBy(all, r => r.grow)) out.push(row(`${a[0]!.season} ${a[0]!.policy} ${grow.replace(/^drive,/, '')}`, COLUMNS.map(c => c[1](a.map(r => r.care))))) }
  return out.join('\n')
}

if (import.meta.main) {
  const stop = (why: string): never => { console.error(why); process.exit(1) }, USE = 'Use: node tools/care-report.ts [days=15] [count=1] [seed=420] [policy=keeper,worker,real] [grow=drive/drive,needs/drive,needs,pace] [season=spring,poor] [lives=on] [json=on]'
  if (process.env.ANTHROPIC_API_KEY && process.env.MIND === 'on') stop('The lab has no model, and here a key is set and MIND=on. Take one of them away.')
  const ask = Object.fromEntries(process.argv.slice(2).map(a => { const i = a.indexOf('='); return i < 0 ? [a, ''] : [a.slice(0, i), a.slice(i + 1)] })) as Record<string, string | undefined>
  if (Object.entries(ask).some(([k, v]) => !['days', 'count', 'seed', 'policy', 'grow', 'season', 'lives', 'json'].includes(k) || !v)) stop(USE)
  const number = (k: string, or: number) => { const n = Number(ask[k] ?? or); return n > 0 && Number.isFinite(n) && (k === 'days' || Number.isInteger(n)) ? n : stop(USE) }
  const days = number('days', 15), count = number('count', 1), seed = number('seed', 420), policies = (ask.policy ?? 'keeper,worker,real').split(',') as (keyof typeof POLICIES)[], grows = (ask.grow ?? 'drive/drive,needs/drive,needs,pace').split('/'), seasons = (ask.season ?? 'spring,poor').split(',') as (keyof typeof SEASONS)[]
  if (!policies.every(p => Object.hasOwn(POLICIES, p) && p !== 'replay') || !seasons.every(s => Object.hasOwn(SEASONS, s))) stop(USE)
  try {
    for (const g of grows) growsIn(g)
    const rows: Row[] = [], began = Date.now(), all = seasons.flatMap(season => policies.flatMap(policy => Array.from({ length: count }, (_, i) => i + 1).flatMap(life => grows.map(grow => ({ season, policy, life, grow })))))
    console.log(`${days} days, ${count} lives of each kind, seed ${seed}`)
    if (ask.lives) console.log(row('', COLUMNS.map(c => c[0])))
    for (const o of all) {
      const care = await careOf({ ...o, days, seed, from: SEASONS[o.season] })
      rows.push({ ...o, care })
      if (ask.lives) console.log(row(`${o.season} ${o.policy} ${o.life} ${o.grow.replace(/^drive,/, '')}`, COLUMNS.map(c => c[1]([care]))))
      else process.stderr.write(`\r${rows.length} of ${all.length} lives, ${Math.round((Date.now() - began) / 1000)} s `)
    }
    if (!ask.lives) process.stderr.write('\n')
    console.log(`\n${table(rows)}\n\n${MEANS}\n`)
    for (const r of rules(rows)) console.log(`${r.ok ? 'yes' : 'NO '}  ${r.text}`)
    for (const g of grows) {
      const of = rows.filter(r => r.grow === g), days = of.reduce((n, r) => n + r.care.days, 0), kinds = new Map<string, number>(), often = new Map<string, number>()
      for (const { care } of of) { for (const [k, n] of Object.entries(care.kinds)) kinds.set(k, (kinds.get(k) ?? 0) + n); for (const [t, n] of care.often) often.set(t, (often.get(t) ?? 0) + n) }
      console.log(`\n${g}, lines in a day: ${[...kinds].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${is(n / days)}`).join(', ') || 'none'}${[...often].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t, n]) => `\n  ${n} times again within a day: ${t}`).join('')}`)
    }
    if (ask.json) for (const r of rows) console.log(JSON.stringify(r))
  } catch (e) { stop(e instanceof Error ? e.stack ?? e.message : String(e)) }
  process.exit(0)
}
