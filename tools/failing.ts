/** node tools/failing.ts [json=yes]     what goes wrong in his life and is not solved, the worst first. It only reads and asks nobody, also while he lives.
 *  DATA_DIR=<folder> chooses another life. His own words come out, so it is only for the owner. Days that are packed away already are not in it. */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { load } from '../src/server/keep.ts'
import type { DriveFile } from '../src/shared/drive.ts'
import { clockTime, dayNumber } from '../src/shared/clock.ts'
import { failing, type Line, type Stands } from '../src/shared/failing.ts'

const dir = process.env.DATA_DIR ?? join(import.meta.dirname, '../data'), file = join(dir, 'journal.jsonl'), args = process.argv.slice(2)
if (args.some(a => a !== 'json=yes') || !existsSync(file)) { console.error(existsSync(file) ? 'I know only json=yes. DATA_DIR=<folder> chooses a life.' : `There is no journal at ${file}.`); process.exit(1) }
const steps = readFileSync(file, 'utf8').split('\n').flatMap(l => { try { return l ? [JSON.parse(l) as Line] : [] } catch { return [] /* a line that a crash cut */ } })
type World = NonNullable<Stands['state']> & { born: number; body: { at: number } }
const state = load<World | undefined>(join(dir, 'world.json'), undefined), now = Math.max(state?.body.at ?? 0, steps.reduce((n, s) => Math.max(n, s.at), 0))
const needs = Object.entries(load<{ now?: Record<string, { step: number; since: number }> }>(join(dir, 'needs.json'), {}).now ?? {}).map(([key, n]) => ({ key, ...n }))
const all = failing(steps, { state, needs, wishes: load<{ wishes?: Stands['wishes'] }>(join(dir, 'wishes.json'), {}).wishes, step: load<Partial<DriveFile>>(join(dir, 'drive.json'), {}).step }, now)
const when = (at: number) => `day ${dayNumber(state?.born ?? steps[0]!.at, at)}, ${clockTime(at)}`, short = (t: string) => t.replace(/\s+/g, ' ').slice(0, 220)
if (args.length) console.log(JSON.stringify(all))
else for (const f of all) console.log([`${String(f.cost).padStart(5)}  ${f.text} ${f.now ? `Since ${when(f.since)}, and it is so now.` : `${f.times === 1 ? 'Once' : `${f.times} times`}, since ${when(f.since)}, last on ${when(f.last)}.`}`, ...(f.words ? [`       He: ${short(f.words)}`] : []), ...(f.says ? [`       The land: ${short(f.says)}`] : [])].join('\n'))
