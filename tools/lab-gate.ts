/**
 * Lives in the lab with the code of main and with the code of a branch, and fails when the numbers fall:
 *   node tools/lab-gate.ts base=<folder> head=<folder> [days=5] [count=6] [seed=420]
 * The two folders are whole checkouts with node_modules. Run the tool that lies in the base. It RUNS the code of both, so it belongs into a container without a network and without keys.
 * All parts that the workshop can change are on (grow). A lab in which main itself finds nothing new measures nothing, and that is no pass.
 */
import { spawnSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { join } from 'node:path'
import type { Measure } from './measure.ts'
import { report, wordsOf } from './no-go.ts'

export const GROW = 'drive,matter,laws'
/** What must not fall. least: so much is always chance. More is chance only when the lives of main differ so much from each other, and never more than a quarter of the number. */
const HOLDS: [name: string, of: (m: Measure) => number, least: number][] = [
  ['new kinds', m => m.kinds, 1], ['depth', m => m.depth, 0.5], ['laws that he used', m => m.laws, 1], ['tries in 100 acts', m => (100 * m.tries) / (m.acts || 1), 3], ['fun', m => m.fun.mean, 3], ['mood', m => m.mood.mean, 3],
]
const mean = (a: number[]) => a.reduce((n, v) => n + v, 0) / a.length
/** How far a mean may fall by chance: two errors of the mean of main. The lives of the branch have no say in it, so wild lives do not make the band wider. */
export function band(base: number[], least: number): number { const m = mean(base), error = Math.sqrt(base.reduce((n, v) => n + (v - m) ** 2, 0) / Math.max(1, base.length - 1) / base.length); return Math.max(Math.min(least, Math.abs(m) / 2), Math.min(2 * error, Math.abs(m) / 4)) }
/** What fell, and one line for each number. The same lives in the same order. */
export function compare(base: readonly Measure[], head: readonly Measure[]): { faults: string[]; lines: string[] } {
  if (base.length < 2 || base.length !== head.length) throw new Error('Main and the branch need the same count of lives, two or more.')
  if (![...base, ...head].every(m => [...HOLDS.map(([, of]) => of(m)), m.request?.mean, m.days].every(Number.isFinite))) throw new Error('A life has no numbers.')
  if (!base.some(m => m.kinds > 0) || !base.some(m => m.laws > 0)) throw new Error('On main no life finds a new kind by a law, so this lab measures nothing yet.')
  const faults: string[] = [], lines: string[] = [], say = (name: string, was: number, is: number, may: number, bad: boolean) => { const l = `${name}: ${was.toFixed(2)} on main, ${is.toFixed(2)} here (chance: ${may.toFixed(2)})`; lines.push(l); if (bad) faults.push(l) }
  for (const [name, of, least] of HOLDS) { const a = base.map(of), was = mean(a), is = mean(head.map(of)), may = band(a, least); say(name, was, is, may, is < was - may) }
  const dead = (a: readonly Measure[]) => a.filter(m => m.died).length, more = Math.floor(base.length / 6); say('deaths', dead(base), dead(head), more, dead(head) > dead(base) + more)
  const size = (a: readonly Measure[]) => mean(a.map(m => m.request.mean)); say('size of a request', size(base), size(head), size(base) * 0.1, size(head) > size(base) * 1.1)
  return { faults, lines }
}
/** The lives of one folder. Only what a program needs to start is given to it. */
function lives(dir: string, words: string[], count: number): Measure[] {
  const r = spawnSync(process.execPath, [join(dir, 'tools/grow-lives.ts'), 'policy=tinkerer', `grow=${GROW}`, ...words], { cwd: dir, env: { PATH: process.env.PATH, HOME: process.env.TMPDIR ?? '/tmp', TMPDIR: process.env.TMPDIR ?? '/tmp' }, encoding: 'utf8', maxBuffer: 2 ** 26 })
  if (r.status !== 0) throw new Error(`The lab failed in ${dir}: ${(r.stderr || String(r.error ?? r.signal)).trim().slice(-300)}`)
  const out = r.stdout.split('\n').filter(l => l.startsWith('{')).map(l => JSON.parse(l) as Measure)
  if (out.length !== count) throw new Error(`The lab gave ${out.length} lives in ${dir}, not ${count}.`)
  return out
}

if (import.meta.main) report('This branch', () => {
  const { base = '', head = '', days = '5', count = '6', seed = '420' } = wordsOf(process.argv.slice(2), 'base', 'head', 'days', 'count', 'seed')
  if (!base || !head || realpathSync(base) === realpathSync(head)) throw new Error('Name two different folders, base= and head=.')
  if (![days, count, seed].every(n => /^[1-9]\d{0,5}$/.test(n))) throw new Error('days, count and seed are whole numbers above 0.')
  const words = [`days=${days}`, `count=${count}`, `seed=${seed}`], { faults, lines } = compare(lives(realpathSync(base), words, Number(count)), lives(realpathSync(head), words, Number(count)))
  return { faults, good: `The lab holds.\n${lines.join('\n')}` }
})
