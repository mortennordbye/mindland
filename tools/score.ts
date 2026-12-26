/** node tools/score.ts <folder> [<folder> ...]                 eight yes or no points for each finished copy of his life
 *  node tools/score.ts old <folder> ... new <folder> ...       the same, and whether each new one has more points than each old one
 *  It only reads and asks nobody. A copy that liveTrial() of tools/trial.ts made has all that it needs: trial.json, world.json, journal.jsonl, trial-bars.jsonl and the folder past. */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import type { Line as Step } from '../src/shared/failing.ts'
import { replay, type Line } from '../src/shared/past.ts'
import { scoreOf, smarter, type Life, type Lived } from '../src/shared/score.ts'

const parsed = <T>(text: string) => text.split('\n').flatMap(l => { try { return l ? [JSON.parse(l) as T] : [] } catch { return [] /* a line that a crash cut */ } })
/** All that the points need, from the folder of a finished copy. It throws when a file is missing. */
export function lifeIn(dir: string): Life & { died: string } {
  const text = (f: string) => { const file = join(dir, f); if (!existsSync(file)) throw new Error(`${file} is missing.`); return readFileSync(file, 'utf8') }
  const trial = JSON.parse(text('trial.json')) as { start: number; now: number; died?: string }, state = JSON.parse(text('world.json')) as Lived, past = join(dir, 'past')
  if (!existsSync(past)) throw new Error(`${past} is missing.`)
  const moments = readdirSync(past).filter(f => /^\d+\.jsonl(\.gz)?$/.test(f)).sort((a, b) => parseInt(a) - parseInt(b)).flatMap(f => { const b = readFileSync(join(past, f)); return replay(parsed<Line<{ state: Lived }>>((f.endsWith('.gz') ? gunzipSync(b) : b).toString('utf8'))) }).map(m => ({ t: m.t, v: m.v.state }))
  return { from: trial.start, to: trial.now, moments: [...moments.filter(m => m.t < trial.now), { t: trial.now, v: state }], bars: parsed(text('trial-bars.jsonl')), steps: parsed<Step>(text('journal.jsonl')), died: trial.died ?? '' }
}

if (import.meta.main) {
  const args = process.argv.slice(2), cut = args.indexOf('new'), two = args[0] === 'old' && cut > 0, arms = two ? { old: args.slice(1, cut), new: args.slice(cut + 1) } : { old: args, new: [] }
  if (!args.length || (two && (!arms.old.length || !arms.new.length))) { console.error('Use: node tools/score.ts <folder> ..., or: node tools/score.ts old <folder> ... new <folder> ...'); process.exit(1) }
  let died = false
  const run = (dirs: string[], arm: string) => dirs.map(dir => {
    const life = lifeIn(dir), all = scoreOf(life), n = all.filter(p => p.ok).length
    if (life.died && arm === 'new') died = true
    console.log(`${arm && `${arm}: `}${dir}   ${n} of ${all.length}${life.died && `, and he died: ${life.died}`}`)
    for (const p of all) console.log(`  ${p.ok ? 'yes' : 'no '}  ${p.name}: ${p.shows}`)
    return n
  })
  const before = run(arms.old, two ? 'old' : ''), after = run(arms.new, 'new')
  if (two) console.log(`old ${before.join(', ')}   new ${after.join(', ')}   ${smarter(before, after, died) ? 'Each new life has more points than each old one.' : 'It does not show that he is smarter.'}`)
}
