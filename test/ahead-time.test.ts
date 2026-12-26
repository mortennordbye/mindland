/** His time can be ahead of the real one, for good: the start, the copies, a restore, the way back from death, the money and the numbers for the alerts. */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import './home.ts'
import { comeBack } from '../src/server/angel.ts'
import { Purse } from '../src/server/cost.ts'
import { die } from '../src/server/death.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { openMetrics } from '../src/server/metrics.ts'
import { Mind } from '../src/server/mind.ts'
import { Past } from '../src/server/past.ts'
import { copy, deathOf, endDeath, heal, keep, list, prepare, read, restore, rightClock, watchOver } from '../src/server/revisions.ts'
import { ShortNight } from '../src/server/short-night.ts'
import { aheadIn, aheadOf, CLOCK } from '../src/server/time.ts'
import { World } from '../src/server/world.ts'
import { HOUR } from '../src/shared/clock.ts'
import type { State } from '../src/shared/state.ts'

const REAL = 3_600_000, AHEAD = 3 * REAL
const folder = () => mkdtempSync(join(tmpdir(), 'ai-ahead-'))
const set = (dir: string, ahead: unknown) => writeFileSync(join(dir, CLOCK), JSON.stringify({ ahead }))
const worldIn = (dir: string) => JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8')) as State
/** A life whose time is so far ahead, saved a moment ago. */
function life(t: TestContext, ahead = AHEAD, dir = folder()) {
  if (ahead) set(dir, ahead)
  const time = new ShortNight(dir), w = new World(dir, time.now, time); t.after(() => w.stop()); w.pauses = true; w.save()
  return { dir, w, time }
}

test('without the file nothing is ahead, and what is no number counts as nothing', () => {
  const dir = folder(); assert.equal(aheadOf(dir), 0); assert.equal(new ShortNight(dir).ahead, 0); assert(Math.abs(new ShortNight(dir).now() - Date.now()) < 50)
  for (const text of [undefined, '', '{', 'null', '{"ahead":"3"}', '{"ahead":-5}', '{"ahead":null}']) assert.equal(aheadIn(text), 0, text)
  assert.equal(aheadIn('{"ahead":7}'), 7)
})

test('a life that is ahead starts again and again, no time is lost, and a program without the file would refuse it', t => {
  const { dir, w } = life(t), { woke, body } = w.state; w.stop()
  assert(body.at - Date.now() > AHEAD - 1000); assert.equal(heal(dir), undefined)
  const next = life(t, 0, dir).w; assert.equal(next.ahead, AHEAD); assert.equal(next.state.waits, null); assert(Math.abs(next.state.woke - woke) < 5000); assert(next.state.away < 5000); next.stop()
  rmSync(join(dir, CLOCK)); assert.throws(() => heal(dir), /clock of this computer/)
  set(dir, AHEAD - 5 * 60_000); assert.throws(() => heal(dir), /clock of this computer/); assert.equal(rightClock(dir), 'His times went back by 5 minutes. A copy from before is ' + list(dir)[0]!.name + '.')
  assert.equal(heal(dir), undefined); assert.equal(aheadOf(dir), AHEAD - 5 * 60_000); assert(Math.abs(worldIn(dir).body.at - Date.now() - aheadOf(dir)) < 5000)
})

test('each copy knows how far he was ahead, also the second one, and brings it back with him', async t => {
  const { dir, w } = life(t), backup = folder(), log = new Journal(dir), note = (text: string, at: number) => log.write({ at, kind: 'event', feeling: '', mood: 50, place: '', text }); prepare(backup)
  note('before', w.now() - 1000); const name = keep(dir, 'by-hand'); assert(Math.abs(list(dir)[0]!.at - Date.now()) < 5000, 'a copy has the real time'); assert.equal(aheadIn(read(dir, name).files[CLOCK]), AHEAD)
  await copy(dir, backup); note('after', w.now() + REAL); w.stop(); set(dir, AHEAD + 2 * REAL)
  restore(dir, name); assert.equal(aheadOf(dir), AHEAD); assert.equal(heal(dir), undefined); assert.deepEqual(new Journal(dir).steps.map(s => s.text), ['before'], 'the log is cut in his time')
  const breaks = readFileSync(join(dir, 'past', 'breaks.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as { at: number; to: number }); assert(Math.abs(breaks[0]!.to - Date.now() - AHEAD) < 5000); assert(Math.abs(breaks[0]!.at - Date.now() - AHEAD - 2 * REAL) < 5000)
  const lost = join(folder(), 'life'); assert.match(heal(lost, Date.now(), backup)!, /second copy is back/); assert.equal(aheadOf(lost), AHEAD); life(t, 0, lost)
  writeFileSync(join(dir, CLOCK), '{'); assert.match(heal(dir)!, /clock\.json was broken/); assert.equal(aheadOf(dir), AHEAD)
})

test('an old copy from before a short night brings the old time back', t => {
  const { dir, w } = life(t, 0), name = keep(dir, 'by-hand'); w.stop(); assert(!(CLOCK in read(dir, name).files))
  const s = worldIn(dir); s.body.at += AHEAD; writeFileSync(join(dir, 'world.json'), JSON.stringify(s)); set(dir, AHEAD); assert.equal(heal(dir), undefined)
  restore(dir, name); assert.equal(aheadOf(dir), 0); assert.equal(heal(dir), undefined); assert.equal(life(t, 0, dir).w.state.waits, null)
})

test('he dies and comes back in his own time, and the numbers for the alerts have the real one', async t => {
  const { dir, w, time } = life(t), log = new Journal(dir), safe = watchOver(dir, () => w.save()); assert(Math.abs(safe.kept - Date.now()) < 5000)
  w.state.lastThought = w.now() - 60_000; w.state = die(dir, w.state, w.now()); w.save()
  const server = openMetrics({ world: w, journal: log, purse: undefined, safe, dir, mind: () => undefined, windows: () => 0 }).listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r)); t.after(() => { server.close(); server.closeAllConnections() })
  const text = await fetch(`http://127.0.0.1:${(server.address() as { port: number }).port}/metrics`).then(r => r.text()), n = (name: string) => Number(new RegExp(`^raccoon_${name} (.+)$`, 'm').exec(text)![1]) * 1000
  assert(Math.abs(n('died_time_seconds') - Date.now()) < 5000); assert(Math.abs(n('last_thought_time_seconds') + 60_000 - Date.now()) < 5000); assert(Math.abs(n('last_revision_time_seconds') - Date.now()) < 5000)
  w.stop(); assert.equal(heal(dir), undefined, 'a dead one'); endDeath(dir, files => comeBack(files, time.now(), { at: [w.state.x, w.state.z] }))
  assert.equal(deathOf(dir), null); assert.equal(heal(dir), undefined); const again = life(t, 0, dir).w; assert.equal(again.state.died, null); assert.equal(again.ahead, AHEAD); assert(again.now() - again.state.woke > HOUR)
})

test('the money has the real day, and he waits for the real midnight', async t => {
  const now = Date.UTC(2027, 0, 5, 19, 0), dir = folder(); t.mock.timers.enable({ apis: ['Date'], now }) // 20:00 in Oslo. For him it is 23:00
  const { w, time } = life(t, AHEAD, dir), purse = new Purse(dir, 1); purse.pay(1); assert(purse.empty); assert.equal(time.now() - now, AHEAD)
  const stop = new AbortController(), mind = new Mind({ world: w, purse, memory: new Memory(dir), journal: new Journal(dir), client: { messages: { create: async () => { throw new Error('no money, no request') } } }, see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 0 })
  void mind.live(stop.signal); for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r)); stop.abort()
  const a = w.state.activity; assert(a.kind === 'rest' && a.deep); assert.equal(Math.round((a.until - a.start) / 60_000), 240, 'four hours, not one')
  t.mock.timers.setTime(now + 2 * REAL); assert(purse.empty, 'his own midnight brings no money'); t.mock.timers.setTime(now + 4.1 * REAL); assert(!purse.empty)
})

test('the record of the past goes on in his time', t => {
  const { dir, w } = life(t), past = new Past(dir, () => ({ name: 'Bo', state: w.state }), v => v, w); w.on('change', past.note); w.changed('Made a rope')
  assert(past.lines(Math.floor((w.now() - 6 * REAL) / (8 * REAL))).some(m => m.v.state.events.some(e => e.text === 'Made a rope')))
})
