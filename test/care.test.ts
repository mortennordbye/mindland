import assert from 'node:assert/strict'
import fs, { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { Purse } from '../src/server/cost.ts'
import { Journal, type Step } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { lowSince, openMetrics, sameSince } from '../src/server/metrics.ts'
import { Mind } from '../src/server/mind.ts'
import { copy, deathOf, heal, keep, list, prepare, restore, sameWay, setDeath, thisOne, type Safe } from '../src/server/revisions.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { setGrow } from '../src/shared/grow.ts'
import type { Waits } from '../src/shared/state.ts'
import { chanceOf } from '../tools/grow-lives.ts'
import { Virtual } from '../tools/virtual.ts'
import './home.ts'

const OUT = 86_400_000, T0 = Date.UTC(2027, 0, 1), folder = () => mkdtempSync(join(tmpdir(), 'ai-care-'))
const place = () => { const to = folder(); prepare(to); return to } // a disk that somebody said is the right one
function life(born = 1) {
  const dir = folder(), put = (f: string, t: unknown) => writeFileSync(join(dir, f), typeof t === 'string' ? t : JSON.stringify(t)), get = (f: string) => readFileSync(join(dir, f), 'utf8')
  put('world.json', { born, diary: ['one'] }); put('memory.json', { moments: [1] })
  return { dir, put, get }
}
const lose = (dir: string) => { rmSync(dir, { recursive: true }); return dir }

// ---- the second copy

test('the whole data folder is lost, and he comes back from the second copy with his days', async () => {
  const { dir, put, get } = life(), backup = place()
  mkdirSync(join(dir, 'past')); put('past/1.json', 'first day'); put('past/2.json', 'half')
  keep(dir, 'hours', T0); assert.equal(await copy(dir, backup, T0), 3)
  put('past/2.json', 'half and more'); put('memory.json', { moments: [1, 2] }); keep(dir, 'hours', T0 + 1000)
  assert.equal(await copy(dir, backup, T0 + 1000), 2); assert.equal(await copy(dir, backup, T0 + 1000), 0)
  assert.match(heal(lose(dir), T0 + 5000, backup)!, /second copy is back/)
  assert.deepEqual([get('world.json'), get('memory.json'), get('past/1.json'), get('past/2.json')], ['{"born":1,"diary":["one"]}', '{"moments":[1,2]}', 'first day', 'half and more'])
  assert.equal(heal(dir, T0 + 6000, backup), undefined)
  // By hand, on a new computer.
  const other = join(folder(), 'new'); restore(other, list(backup)[0]!.name, T0, backup)
  assert.equal(readFileSync(join(other, 'memory.json'), 'utf8'), '{"moments":[1]}')
})

test('the log of the last two weeks is in the second copy too, and goes back to the moment of the copy', async () => {
  const { dir, put, get } = life(), backup = place(), line = (id: number, at: number) => `{"id":${id},"at":${at}}\n`
  put('journal.jsonl', line(1, T0 - 5)); keep(dir, 'hours', T0); assert.equal(await copy(dir, backup, T0), 2); assert.equal(await copy(dir, backup, T0), 0)
  put('journal.jsonl', line(1, T0 - 5) + line(2, T0 + 5)); assert.equal(await copy(dir, backup, T0 + 10), 1)
  heal(lose(dir), T0 + 20, backup); assert.equal(get('journal.jsonl'), line(1, T0 - 5)) // he does not know the second step
})

test('the copies of another life that has not woken yet are not called a second way of his life', async () => {
  const mine = life(1), backup = place(), other = life(2); other.put('world.json', { born: 2, woke: 0 })
  keep(other.dir, 'start', T0); await copy(other.dir, backup, T0); keep(mine.dir, 'start', T0 + 1)
  await assert.rejects(copy(mine.dir, backup, T0 + 1), /Another life/); assert.equal(list(backup).length, 1)
})

test('while a copy is made, no question to the second place can hold up his world', async t => {
  const { dir, put } = life(), backup = place(), real = fs.existsSync, asked: string[] = []
  mkdirSync(join(dir, 'past')); put('past/1.jsonl', 'day'); keep(dir, 'hours', T0); await copy(dir, backup, T0)
  rmSync(join(dir, 'past/1.jsonl')); put('past/1.jsonl.gz', 'packed')
  t.after(() => { fs.existsSync = real; syncBuiltinESMExports() })
  fs.existsSync = f => { if (String(f).startsWith(backup)) asked.push(String(f)); return real(f) }; syncBuiltinESMExports()
  await copy(dir, backup, T0 + 1)
  assert.deepEqual([asked, readdirSync(join(backup, 'past'))], [[], ['1.jsonl.gz']])
})

test('no new life when a second copy cannot be read, is broken, or has an old life. A new life only with an empty one', async () => {
  const none = join(folder(), 'not-there')
  assert.throws(() => heal(folder(), T0, none), /nobody knows if he lived before/)
  assert.throws(() => heal(join(folder(), 'new'), T0, none), /nobody knows/)
  assert.equal(heal(folder(), T0, place()), undefined)
  assert.throws(() => heal(folder(), T0, folder()), /prepare-backup/) // an empty folder can be a disk that is not there
  const bad = place(); mkdirSync(join(bad, 'revisions')); writeFileSync(join(bad, 'revisions', '2027-01-02T00-00-00.000Z_hours.json.gz'), 'rubbish')
  assert.throws(() => heal(folder(), T0, bad), /no copy in .* is good/)
  // Two lives never share a folder.
  const one = life(1), two = life(2), backup = place()
  keep(one.dir, 'hours', T0); await copy(one.dir, backup, T0); keep(two.dir, 'hours', T0 + 1)
  await assert.rejects(copy(two.dir, backup, T0 + 1), /Another life/)
  assert.equal(list(backup).length, 1)
})

test('a missing target is an error and is never made, a cut copy is thrown away, and old ones are thinned the same way', async () => {
  const { dir } = life(), none = join(folder(), 'disk'), backup = place()
  keep(dir, 'by-hand', T0)
  await assert.rejects(copy(dir, none, T0), /ENOENT/); assert(!existsSync(none))
  mkdirSync(join(backup, 'revisions')); writeFileSync(join(backup, 'revisions', 'x.json.gz.tmp'), 'half')
  const chance = chanceOf(7)
  for (let t = T0 + 1000; t < T0 + 90 * OUT; t += OUT / 2) { keep(dir, 'hours', t); if (chance() < 0.3) await copy(dir, backup, t) } // the share is often away
  await copy(dir, backup, T0 + 90 * OUT)
  assert(!readdirSync(join(backup, 'revisions')).some(f => f.endsWith('.tmp')))
  assert.equal(list(backup)[0]!.why, 'by-hand'); assert(list(backup).length < 90 && list(backup).at(-1)!.name === list(dir).at(-1)!.name)
})

test('two ways of his life: nothing starts and nothing is copied until somebody chooses', async () => {
  const { dir, put, get } = life(), backup = place(), snapshot = folder(), page = (at: number, text: string) => { put('world.json', { born: 1, diary: [text] }); keep(dir, 'hours', T0 + at) }
  for (let i = 1; i <= 8; i++) { page(i, `old ${i}`); if (i === 3) cpSync(dir, snapshot, { recursive: true }); await copy(dir, backup, T0 + i); await sameWay(dir, backup) }
  const files = () => readdirSync(dir, { recursive: true }).length
  const back = () => { lose(dir); cpSync(snapshot, dir, { recursive: true }) }
  // The disk goes back to a snapshot. He must not live on there, and also not when that way has more copies than the other one.
  back(); const was = files(); await assert.rejects(sameWay(dir, backup), /two ways of his life.*this-one.*Nothing was started/); assert.equal(files(), was)
  for (let i = 10; i < 20; i++) page(i, `new ${i}`)
  await assert.rejects(copy(dir, backup, T0 + 20), /two ways/); await assert.rejects(sameWay(dir, backup), /two ways/)
  assert(!list(backup).some(e => e.at >= T0 + 10))
  // This one is his. When the folder is lost now, this way comes back.
  await thisOne(dir, backup, T0 + 21); await sameWay(dir, backup); page(22, 'new 22'); await copy(dir, backup, T0 + 22)
  heal(lose(dir), T0 + 23, backup); assert.match(get('world.json'), /new 22/); await sameWay(dir, backup)
  // His first disk was away: he lived on from the second copy, and then the old disk is there again.
  page(24, 'on the other disk'); await copy(dir, backup, T0 + 24)
  back(); await assert.rejects(sameWay(dir, backup), /two ways/)
  restore(dir, list(backup).at(-1)!.name, T0 + 25, backup); await sameWay(dir, backup); assert.match(get('world.json'), /other disk/)
  page(26, 'after it'); await copy(dir, backup, T0 + 26); heal(lose(dir), T0 + 27, backup); assert.match(get('world.json'), /after it/)
  // A disk that is not there does not stop him, and the copies of somebody else are the matter of copy().
  await sameWay(dir, join(backup, 'none')); await sameWay(dir, folder())
  const other = life(2); keep(other.dir, 'hours', T0); await sameWay(other.dir, backup)
  // Two folders wrote at the same moment: the same number two times.
  const both = place(); mkdirSync(join(both, 'revisions')); for (const text of ['a', 'b']) { const l = life(); l.put('world.json', { born: 1, diary: [text] }); const n = keep(l.dir, 'hours', T0 + text.charCodeAt(0)); cpSync(join(l.dir, 'revisions', n), join(both, 'revisions', n)) }
  assert.throws(() => heal(folder(), T0 + 200, both), /two ways of his life/)
})

test('after his death no copy brings him back by itself, and by hand it is possible', async () => {
  const { dir, put } = life(), backup = place()
  keep(dir, 'hours', T0); await copy(dir, backup, T0)
  setDeath(dir, { at: T0 + 1, why: 'cold' })
  put('world.json', '{'); assert.throws(() => heal(dir, T0 + 2, backup), /broken/) // only older ones, in which he lives
  assert.equal(deathOf(dir)!.why, 'cold')
  put('world.json', { born: 1, diary: ['one', 'end'] }); keep(dir, 'death', T0 + 3); await copy(dir, backup, T0 + 3)
  assert.equal(heal(dir, T0 + 4, backup), undefined)
  put('world.json', '{'); heal(dir, T0 + 5, backup); assert.equal(deathOf(dir)!.why, 'cold')
  heal(lose(dir), T0 + 6, backup); assert.equal(deathOf(dir)!.why, 'cold')
  rmSync(join(dir, 'died.json')); heal(dir, T0 + 7, backup); assert.equal(deathOf(dir)!.why, 'cold')
  restore(dir, list(backup)[0]!.name, T0 + 8, backup)
  assert.equal(deathOf(dir), null); assert.equal(heal(dir, T0 + 9, backup), undefined)
})

// ---- when his mind cannot act

function mindOf(t: TestContext, create: () => Promise<Anthropic.Message>, limit = 1) {
  const dir = folder(), clock = new Virtual(T0), world = new World(dir, clock.now, clock), purse = new Purse(dir, limit, clock.now), memory = new Memory(dir), journal = new Journal(dir), log = console.error
  console.error = () => {}
  t.after(() => { world.stop(); console.error = log })
  const mind = new Mind({ world, purse, memory, journal, client: { messages: { create } }, see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 120_000 })
  return { dir, clock, world, purse, mind, journal }
}
const usage = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null }
const fine = async () => ({ content: [{ type: 'text', text: 'Hm.' }], stop_reason: 'end_turn', usage }) as unknown as Anthropic.Message

/** What the metrics say now. */
async function said(t: TestContext, { world, journal, purse, mind, dir }: Pick<ReturnType<typeof mindOf>, 'world' | 'journal' | 'purse' | 'mind' | 'dir'>): Promise<string> {
  const server = openMetrics({ world, journal, purse, safe: { kept: T0, backup: false, copied: 0, copyWorks: false, keep: () => {}, second: () => {} }, dir, mind: () => mind, windows: () => 0 }).listen(0, '127.0.0.1')
  await new Promise(r => server.once('listening', r)); t.after(() => { server.close(); server.closeAllConnections() })
  return fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/metrics`).then(r => r.text())
}

test('the world knows when his mind cannot act, why, and since when, until a thought works again', async t => {
  let how: () => Promise<Anthropic.Message> = fine
  const { clock, world, mind, purse, dir, journal } = mindOf(t, () => how())
  void mind.live()
  await clock.run(T0 + 5 * 60_000); assert.equal(world.state.waits, null)
  how = async () => { throw Object.assign(new Error('529 overloaded'), { status: 529 }) }
  await clock.run(T0 + 20 * 60_000)
  const { why, since } = world.state.waits!
  assert.equal(why, 'contact'); assert(since > T0 + 4 * 60_000 && since < T0 + 8 * 60_000)
  how = async () => { throw new Error('strange') }; await clock.run(T0 + 60 * 60_000)
  assert.deepEqual(world.state.waits, { why: 'errors', since })
  how = fine; await clock.run(T0 + 100 * 60_000); assert.equal(world.state.waits, null)
  // A request that hangs.
  how = () => new Promise(() => {}); await clock.run(T0 + 110 * 60_000); assert.equal((world.state.waits as Waits | null)?.why, 'contact')
  const poor = mindOf(t, fine); poor.purse.pay(5); void poor.mind.live(); await poor.clock.run(T0 + 60_000)
  assert.equal(poor.world.state.waits!.why, 'money')
  // The limit is not reached to the cent: what is left is too little for the longest answer, so he waits for money all the same.
  setGrow(['sense']); t.after(() => setGrow([]))
  const nearly = mindOf(t, fine, 2); nearly.purse.pay(1.999); void nearly.mind.live(); await nearly.clock.run(T0 + 6 * HOUR)
  assert.equal(nearly.world.state.waits!.why, 'money'); assert(!nearly.purse.empty); assert.match(await said(t, nearly), /raccoon_limit_reached 1\n/)
  setGrow([]); await poor.clock.run(T0 + 61_000); assert.match(await said(t, poor), /raccoon_limit_reached 1\n/); assert.match(await said(t, { world, journal, purse, mind, dir }), /raccoon_limit_reached 0\n/)
  // The program was off.
  world.stop(); world.state.waits = null; world.save(); assert(!purse.empty)
  const again = new World(dir, () => clock.now() + HOUR / 2, clock); again.stop()
  assert.equal(again.state.waits!.why, 'off')
})

// ---- the numbers and the alerts

const alerts = () => [...readFileSync(join(import.meta.dirname, '../deploy/alerts.yaml'), 'utf8').matchAll(/- alert: (\w+)\n\s+expr: (?:\|\n((?: {12,}.*\n)+)|(.*)\n)/g)].map(m => [m[1]!, (m[2] ?? m[3]!).replace(/\s+/g, ' ').trim()] as const)
/** The small part of PromQL that the rules use. All numbers come from one target, so "and" joins them. An unknown name is an error. */
function fires(expr: string, text: string, now: number): boolean {
  const values = new Map(text.split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split(' ') as [string, string]))
  assert.match(expr, /^[\w\s()=<>*.\-]+$/)
  const js = expr.replace(/\band\b/g, '&&').replace(/==/g, '===').replace(/time\(\)/g, String(now / 1000)).replace(/absent\((.*)\)/, (_, x) => `!(${x})`).replace(/raccoon_\w+/g, n => { if (text && !values.has(n)) throw new Error(`No metric ${n}`); return values.get(n) ?? 'NaN' })
  return !!new Function(`return ${js}`)()
}

test('the metrics are in the right form and say nothing private, and each alert fires when it should and only then', async t => {
  const { world, journal, purse, mind, dir, clock } = mindOf(t, fine), safe: Safe = { kept: T0, backup: true, copied: T0, copyWorks: true, keep: () => {}, second: () => {} }
  world.takeName('Secretname'); world.hear('a secret word', 'Ingrid'); world.feel('hushed', 'a secret')
  const server = openMetrics({ world, journal, purse, safe, dir, mind: () => mind, windows: () => 2 }).listen(0, '127.0.0.1')
  await new Promise(r => server.once('listening', r)); t.after(() => { server.close(); server.closeAllConnections() })
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, get = () => fetch(`${url}/metrics`).then(r => r.text())
  void mind.live(); await clock.run(T0 + 10 * 60_000)
  const text = await get(), { now } = clock, rules = alerts(), which = (text: string, at = now()) => rules.filter(([, e]) => fires(e, text, at)).map(([n]) => n)
  assert.equal(rules.length, 14)
  for (const l of text.trim().split('\n')) assert.match(l, /^(# HELP raccoon_\w+ .+|# TYPE raccoon_\w+ (gauge|counter)|raccoon_\w+(\{reason="\w+"\})? -?\d+(\.\d+)?(e[+-]?\d+)?)$/)
  assert.doesNotMatch(text, /secret|Ingrid|hushed/i)
  assert.match(text, /raccoon_windows 2\n/); assert.match(text, /raccoon_thoughts_total [4-6]\n/); assert.match(text, /raccoon_mind_on 1\n/)
  assert.equal((await fetch(`${url}/`)).status, 404); assert.equal((await fetch(`${url}/metrics`, { method: 'POST' })).status, 404)
  assert.deepEqual(which(text), [])
  assert.deepEqual(which(''), ['RaccoonWorldIsDown'])
  const say = (o: Record<string, number>) => Object.entries(o).reduce((t, [k, v]) => t.replace(new RegExp(`^raccoon_${k} .*$`, 'm'), `raccoon_${k} ${v}`), text)
  const long = (now() - 20 * 60_000) / 1000
  assert.deepEqual(which(say({ last_thought_time_seconds: long })), ['RaccoonDoesNotThink'])
  for (const o of [{ free_to_think: 0 }, { limit_reached: 1 }, { alive: 0 }, { mind_on: 0 }]) assert(!which(say({ last_thought_time_seconds: long, ...o } as unknown as Record<string, number>)).includes('RaccoonDoesNotThink'))
  assert.deepEqual(which(say({ mind_on: 0 })), ['RaccoonHasNoMind']); assert.deepEqual(which(say({ mind_on: 0, last_thought_time_seconds: 0 })), []) // a world that never had a mind is fine
  assert.deepEqual(which(say({ limit_reached: 1 })), ['RaccoonMoneyLimitReached'])
  assert.deepEqual(which(say({ failed_pictures_in_a_row: 3 })), ['RaccoonDoesNotSee']); assert.deepEqual(which(say({ failed_pictures_in_a_row: 2 })), [])
  assert.deepEqual(which(say({ low_mood_hours: 25 })), ['RaccoonIsUnhappy'])
  assert.deepEqual(which(say({ in_danger: 1 })), ['RaccoonIsInDanger']); assert.deepEqual(which(say({ in_danger: 1, alive: 0 })), [])
  assert.deepEqual(which(say({ in_danger: 1, dying: 1 })), ['RaccoonIsInDanger', 'RaccoonIsDying']); assert.deepEqual(which(say({ in_danger: 1, dying: 1, cannot_act: 1 })), [], 'his body waits')
  assert.deepEqual(which(say({ in_danger: 1, near_end_by_age: 1 })), ['RaccoonIsNearTheEndOfHisLife'])
  assert.deepEqual(which(say({ last_healed_time_seconds: now() / 1000 - 60, healed_from_older: 1 })), ['RaccoonCameBackFromACopy']); assert.deepEqual(which(say({ last_healed_time_seconds: now() / 1000 - 2 * 86400 })), [])
  assert.deepEqual(which(say({ alive: 0, died_time_seconds: now() / 1000 - 60, in_danger: 1, low_mood_hours: 30 })), ['RaccoonDied']); assert.deepEqual(which(say({ alive: 0, died_time_seconds: now() / 1000 - 3 * 86400 })), [])
  assert.deepEqual(which(say({ saved: 0 })), ['RaccoonIsNotSaved'])
  assert.deepEqual(which(say({ last_revision_time_seconds: T0 / 1000 - 6 * 3600 })), ['RaccoonNoGoodRevision'])
  assert.deepEqual(which(say({ last_backup_time_seconds: 0 })), ['RaccoonNoSecondCopy']); assert.deepEqual(which(say({ last_backup_time_seconds: 0, backup_on: 0 })), [])
  // A long sleep and a long rest are no alarm, and their end is seen.
  world.rest(12 * 60); const a = world.state.activity as { until: number }
  assert.match(await get(), /raccoon_free_to_think 0\n/)
  world.stop(); a.until = now() - 61_000; assert.match(await get(), /raccoon_free_to_think 1\n/)
  world.state.body.health = 10; world.state.waits = { why: 'money', since: now() - 60_000 }
  const weak = await get(); assert.match(weak, /raccoon_in_danger 1\n/); assert.match(weak, /reason="money"} 1\n/); assert.match(weak, /raccoon_cannot_act_seconds 60\n/)
  // The note of his death is broken: the time comes from his world, so the message still comes.
  world.state.died = { at: now() - 60_000, why: 'thirst', grave: [0, 0] }; writeFileSync(join(dir, 'died.json'), '{')
  const dead = await get(); assert.deepEqual(which(dead), ['RaccoonDied'])
})

test('how long the mood was low, and how long he did the same thing', () => {
  const step = (h: number, mood: number, name = '', target = ''): Step => ({ id: h, at: T0 + h * HOUR, kind: 'thought', feeling: '', place: '', mood, did: name ? [{ name, input: { target } }] : [] }), now = T0 + 10 * HOUR
  assert.equal(lowSince([step(1, 20), step(2, 60), step(3, 20), step(4, 10)], 15, now), T0 + 3 * HOUR)
  assert.equal(lowSince([step(1, 20)], 50, now), now)
  assert.equal(sameSince([step(1, 50, 'eat'), step(2, 50, 'rest'), step(3, 50, 'say'), step(4, 50), step(5, 50, 'rest')], now), T0 + 2 * HOUR)
  assert.equal(sameSince([step(1, 50, 'walk_to', 'pool'), step(2, 50, 'walk_to', 'bed')], now), T0 + 2 * HOUR)
})

// ---- a long life

test('a long log: old days leave the memory, the pages still find them, and an old moment can come back', () => {
  const dir = folder(), mine = (id: number): Omit<Step, 'id'> & { id: number } => ({ id, at: T0 + id * HOUR, kind: 'thought', feeling: '', place: '', mood: 50, usd: 0.01, first: id % 10 === 0 })
  mkdirSync(join(dir, 'raw')); writeFileSync(join(dir, 'journal.jsonl'), Array.from({ length: 2000 }, (_, i) => JSON.stringify(mine(i + 1)) + '\n').join('') + '{"id":')
  writeFileSync(join(dir, 'raw', '2027-01-01.jsonl'), '{"id":5,"sent":"a","answer":"b"}\n')
  for (const j of [new Journal(dir), new Journal(dir)]) { // the first start packs, the second finds it packed
    assert(j.steps.length < 14 * 72 + 80 && j.steps.length > 13 * 72)
    assert.deepEqual([...j.back()].map(s => s.id), Array.from({ length: 2000 }, (_, i) => 2000 - i))
    assert.deepEqual(j.page(100, 3).map(s => s.id), [97, 98, 99]); assert.equal(j.get(5)!.id, 5); assert.equal(j.get(9999), undefined)
    assert.equal(j.raw([j.get(5)!])[0]!.answer, 'b')
    const days = [...j.days().values()]; assert.equal(days.reduce((n, d) => n + d.thoughts, 0), 2000); assert(Math.abs(days.reduce((n, d) => n + d.usd, 0) - 20) < 1e-6)
  }
  assert(existsSync(join(dir, 'raw', '2027-01-01.jsonl.gz')) && !existsSync(join(dir, 'raw', '2027-01-01.jsonl')))
  // A new day packs one more, and a lost list is made again.
  const j = new Journal(dir), before = j.steps.length, { id: _, ...next } = mine(2000 + 144); assert.equal(j.write(next).id, 2001); assert(j.steps.length < before)
  rmSync(join(dir, 'journal', 'index.json')); assert.equal([...new Journal(dir).back()].length, 2001)
  // Back to an early moment: the log ends there, and the rest is in set-aside.
  writeFileSync(join(dir, 'world.json'), '{}'); const name = keep(dir, 'hours', T0 + 500 * HOUR), aside = restore(dir, name, T0 + 3000 * HOUR), old = new Journal(dir)
  assert.equal([...old.back()].length, 500); assert(readdirSync(join(aside, 'journal')).length > 5)
  assert.equal(old.write(next).id, 501)
})

test('the parts of his life read time only from their clock', () => {
  const dir = join(import.meta.dirname, '../src/server')
  // window.ts, metrics.ts, revisions.ts and running.ts look after people and machines, and their time is the real one. short-night.ts makes his time from it.
  for (const f of readdirSync(dir).filter(f => !['time.ts', 'short-night.ts', 'window.ts', 'metrics.ts', 'revisions.ts', 'index.ts', 'eyes.ts', 'running.ts'].includes(f))) {
    const text = readFileSync(join(dir, f), 'utf8').replaceAll('now: () => number = Date.now', '')
    assert.doesNotMatch(text, /Date\.now|setTimeout|timers\/promises/, `${f}: use world.now() and world.clock, or the trial life does not see it`)
  }
  assert.equal(DAY / HOUR, 24)
})
