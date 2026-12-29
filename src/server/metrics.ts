import { createServer, type Server } from 'node:http'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { dayNumber, HOUR } from '../shared/clock.ts'
import { stepOf } from '../shared/age.ts'
import { course, spent } from '../shared/body.ts'
import { live, LOW, needs, roundAt, walkEnd, type State } from '../shared/state.ts'
import type { Purse } from './cost.ts'
import type { Journal, Step } from './journal.ts'
import { faults } from './faults.ts'
import { unsaved } from './keep.ts'
import { BROKE } from './acts.ts'
import type { Mind } from './mind.ts'
import { deathOf, type Safe } from './revisions.ts'
import type { Walls } from './walls.ts'
import type { World } from './world.ts'

export type MetricParts = { world: World; journal: Journal; purse: Purse | undefined; safe: Safe; dir: string; mind: () => Mind | undefined; windows: () => number; walls?: () => Walls | undefined }
const SIZE_LASTS = 10 * 60_000 // the size of the folder is counted only so often

/** The one place that says if he is in danger: his body is near its end, or he is dying. A dead one is in no danger. */
export const inDanger = (s: State) => ['danger', 'dying'].includes(stepOf(s))
/** Is it his age that ends his life now, and nothing else? Then nobody can change it. */
export function byAge(s: State, now: number): boolean { const r = roundAt(s, now, s); return inDanger(s) && (spent(r) || course(s.body, r) === 'age') }
const WHY = ['off', 'money', 'contact', 'errors'] as const

function bytes(dir: string): number {
  let all = 0
  try { for (const f of readdirSync(dir, { withFileTypes: true, recursive: true })) if (f.isFile()) try { all += statSync(join(f.parentPath, f.name)).size } catch { /* gone in between */ } } catch { /* no folder */ }
  return all
}
// What he says or feels is not a thing that he does.
const QUIET = new Set(['say', 'talk_to_yourself', 'feel', 'remember', 'wish', 'change_wish', 'write_diary', 'read_diary', 'look_at'])
const does = (s: Step) => [...new Set((s.did ?? []).filter(d => !QUIET.has(d.name)).map(d => `${d.name} ${(d.input as { target?: string } | null)?.target ?? ''}`))].sort().join()
/** Since when all his thoughts led to the same thing, or to nothing. */
export function sameSince(steps: readonly Step[], now: number): number {
  let what = '', since = now
  for (let i = steps.length - 1; i >= 0; i--) {
    const s = steps[i]!
    if (s.kind !== 'thought') continue
    const it = does(s)
    if (it && what && it !== what) break
    what ||= it
    since = s.at
  }
  return since
}
/** Since when his mood is low without a break. The log knows it, so a restart does not begin again. */
export function lowSince(steps: readonly Step[], mood: number, now: number): number {
  if (mood >= LOW) return now
  let since = now
  for (let i = steps.length - 1; i >= 0 && steps[i]!.mood < LOW; i--) since = steps[i]!.at
  return since
}

/** Numbers about his life for Prometheus. None of his words, no names, and nothing about who visits. /healthz is here too: visitors never come to this port, so they cannot take the place of the health check. */
export function openMetrics(o: MetricParts): Server {
  const { world, journal, safe } = o, began = Date.now(), count = { thoughts: 0, failed: 0, dreams: 0, badDreams: 0 }
  let last = journal.steps.at(-1)?.id ?? 0, size = 0, sized = -Infinity
  journal.on('step', (s: Step) => {
    if (s.id <= last) return // the same step again, with more in it
    last = s.id
    if (s.kind === 'thought') { if (!s.stop || s.stop === 'tool_use' || s.stop === 'end_turn') count.thoughts++ } // a refused or cut answer is no thought. It is counted as a failed one
    else if (s.kind === 'dream') count.dreams++
    else if (s.kind === 'trouble' && !s.long && !s.text?.startsWith(BROKE)) count[s.text?.startsWith('A dream') ? 'badDreams' : 'failed']++
  })
  const text = () => {
    const { purse } = o, now = world.now(), s = live(world.state, now), n = needs(s, now), { happy: _, ...bars } = n, a = s.activity, death = deathOf(o.dir), steps = journal.steps, memory = process.memoryUsage(), outside = (at: number) => at && at - world.ahead // the alerts compare these with the real time
    if (Date.now() - sized > SIZE_LASTS) { size = bytes(o.dir); sized = Date.now() }
    // He is free to think when the body does nothing, or when what it does should have ended a minute ago.
    const ends = a.kind === 'idle' ? 0 : a.kind === 'walk' ? walkEnd(a) : a.until
    const out: [name: string, type: 'gauge' | 'counter', help: string, value: number | boolean][] = [
      ['up', 'gauge', 'The world runs.', 1],
      ['start_time_seconds', 'gauge', 'When this process started.', began / 1000],
      ['day', 'gauge', 'Which day of his life it is. One of his days is 8 hours.', dayNumber(s.born, now)],
      ['alive', 'gauge', 'He lives.', !death],
      ['died_time_seconds', 'gauge', 'When he died, or 0.', death ? outside(death.at || s.died?.at || now) / 1000 : 0],
      ['in_danger', 'gauge', 'He is in danger.', !death && inDanger(s)],
      ['dying', 'gauge', 'He dies in some of his hours, if nothing changes.', !death && stepOf(s) === 'dying'],
      ['near_end_by_age', 'gauge', 'He is in danger only because he is very old. Nobody can change it.', !death && byAge(s, now)],
      ['cannot_act', 'gauge', 'His mind cannot act now because of us, so his body waits. The reason is in cannot_act_reason.', !!s.waits],
      ['cannot_act_seconds', 'gauge', 'For how long his mind cannot act.', s.waits ? (now - s.waits.since) / 1000 : 0],
      ['mind_on', 'gauge', 'He has a mind (1), or the body moves by chance (0).', !!purse],
      ['awake', 'gauge', 'He does not sleep.', a.kind !== 'sleep'],
      ['free_to_think', 'gauge', 'Nothing that the body does keeps him from a thought: no sleep, no rest and no walk.', ends < now - 60_000],
      ['last_thought_time_seconds', 'gauge', 'When his last thought was, or 0.', outside(s.lastThought ?? 0) / 1000],
      ['thoughts_total', 'counter', 'Thoughts since the start of the process.', count.thoughts],
      ['failed_thoughts_total', 'counter', 'Thoughts that failed since the start of the process.', count.failed],
      ['failed_thoughts_in_a_row', 'gauge', 'Failed thoughts since the last good one.', o.mind()?.failed ?? 0],
      ['failed_pictures_in_a_row', 'gauge', 'Pictures of what he sees that failed since the last good one. From 3 on he goes on without a picture, so he thinks and no thought fails.', o.mind()?.unseen ?? 0],
      ['dreams_total', 'counter', 'Dreams since the start of the process.', count.dreams],
      ['failed_dreams_total', 'counter', 'Dreams that failed since the start of the process.', count.badDreams],
      ['faults_total', 'counter', 'Steps of a side part (the animals, his habits, the hand) and acts of his that our own code broke, since the start of the process. The log says where.', faults.count],
      ['cost_today_dollars', 'gauge', 'What today cost, until midnight in Oslo.', purse?.today ?? 0],
      ['cost_limit_dollars', 'gauge', 'The most that one day may cost.', purse?.limit ?? 0],
      ['limit_reached', 'gauge', 'The limit of today is reached, or what is left is too little for one more thought. He rests until midnight in Oslo.', !!purse?.empty || (!s.died && s.waits?.why === 'money')],
      ['mood', 'gauge', 'His mood, from 0 to 100.', s.mood.level],
      ['health', 'gauge', 'His health, from 0 to 100.', n.health],
      ['lowest_bar', 'gauge', 'The lowest of all that he needs, from 0 to 100.', Math.min(...Object.values(bars))],
      ['low_mood_hours', 'gauge', `For how many of his hours the mood is under ${LOW} without a break. 24 of them are 8 hours outside.`, (now - lowSince(steps, s.mood.level, now)) / HOUR],
      ['same_thing_seconds', 'gauge', 'For how long all his thoughts led to the same thing.', purse ? (now - sameSince(steps, now)) / 1000 : 0],
      ['windows', 'gauge', 'Open windows.', o.windows()],
      ['saved', 'gauge', 'The disk takes his files (1). With 0 his body waits until it does.', !unsaved()],
      ['last_revision_time_seconds', 'gauge', 'When the last good revision was kept, or 0.', safe.kept / 1000],
      ['last_healed_time_seconds', 'gauge', 'When a copy of him came back by itself last, or 0.', (safe.healed?.at ?? 0) / 1000],
      ['healed_from_older', 'gauge', 'The newest copy was broken then, so he came from the one before it and lost the time between them.', !!safe.healed?.older],
      ['backup_on', 'gauge', 'BACKUP_DIR is set.', safe.backup],
      ['backup_works', 'gauge', 'The last try to make the second copy worked.', safe.copyWorks],
      ['last_backup_time_seconds', 'gauge', 'When the second copy was last good, or 0 when it was not since the start.', safe.copied / 1000],
      ['data_bytes', 'gauge', 'Size of the data folder.', size],
      ['memory_bytes', 'gauge', 'Memory that this process uses, without the hidden browser.', memory.rss],
      ['heap_bytes', 'gauge', 'Memory that its own data uses.', memory.heapUsed],
    ]
    return out.map(([name, type, help, v]) => `# HELP raccoon_${name} ${help}\n# TYPE raccoon_${name} ${type}\nraccoon_${name} ${Number(v)}\n`).join('') + `# HELP raccoon_cannot_act_reason Why his mind cannot act.\n# TYPE raccoon_cannot_act_reason gauge\n${WHY.map(w => `raccoon_cannot_act_reason{reason="${w}"} ${Number(s.waits?.why === w)}\n`).join('')}`
  }
  return createServer({ headersTimeout: 15_000, requestTimeout: 15_000 }, (req, res) => {
    if (req.url === '/healthz') return void res.end('ok')
    if (req.method === 'GET' && req.url === '/walls') { // only with its flag: where he pushed and the world had no answer. No word of his is in it
      try { const w = o.walls?.(); return void (w ? res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(w)) : res.writeHead(404).end()) } catch (e) {
        console.error('The walls failed:', e instanceof Error ? e.message : e)
        return void res.writeHead(500).end()
      }
    }
    if (req.method !== 'GET' || req.url?.split('?')[0] !== '/metrics') return void res.writeHead(404).end()
    try { const body = text(); res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' }).end(body) } catch (e) {
      console.error('The metrics failed:', e instanceof Error ? e.message : e)
      res.writeHead(500).end()
    }
  })
}
