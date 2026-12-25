/** The guardian angel in the world that runs: healed or back from death by hand, at each cut dead or alive, and he can live on. */
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { darkPiece, wakes, WARMTH } from '../src/server/angel.ts'
import { Purse } from '../src/server/cost.ts'
import { guardian } from '../src/server/guardian.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { openMetrics } from '../src/server/metrics.ts'
import { Mind } from '../src/server/mind.ts'
import { Past } from '../src/server/past.ts'
import { copy, deathOf, heal, keep, list, prepare, read, sameWay, watchOver, type Safe } from '../src/server/revisions.ts'
import { finish } from '../src/server/upgrade.ts'
import { Sense } from '../src/server/wander.ts'
import { outside } from '../src/server/window.ts'
import { World } from '../src/server/world.ts'
import { stepOf, yearsOf } from '../src/shared/age.ts'
import { DAY, dayNumber, dayOf, HOUR } from '../src/shared/clock.ts'
import { degreesAt } from '../src/shared/seasons.ts'
import { awakeHours, STARTLED, wideAwake, type State } from '../src/shared/state.ts'
import { asks } from '../src/web/angel.ts'
import { howHeIs } from '../src/web/life.ts'
import { Virtual } from '../tools/virtual.ts'
import { eachCut } from './cut.ts'
import { thing } from './home.ts'
import { lateSaves } from './late.ts'

const T0 = Date.UTC(2027, 0, 1) + 9 * HOUR, YEAR = 48 * DAY, START = T0 + 10 * DAY
/** What nobody may ever tell him. */
const NEVER = /\b(died|dead|dying|Died of|angel|heal\w*|sav(ed|ior)|helped|last day)\b/i
const usage = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null }
const says = (text: string, stop = 'end_turn') => ({ content: [{ type: 'text', text }], stop_reason: stop, usage }) as unknown as Anthropic.Message

/** What kills him, and all else that he needs. */
const KILL: Record<string, Partial<State['body']>> = {
  cold: { warm: 0, food: 60, water: 60 }, thirst: { water: 0, warm: 80, food: 60 }, hunger: { food: 0, warm: 80, water: 60 },
  illness: { warm: 80, food: 30, water: 30 }, 'a wound': { hurt: 1, warm: 80, food: 30, water: 30 },
}
function life(t: TestContext, at = START, dir = mkdtempSync(join(tmpdir(), 'ai-guardian-'))) {
  const clock = new Virtual(at), w = new World(dir, clock.now, clock), memory = new Memory(dir), journal = new Journal(dir), begun: number[] = [], safe = { second: () => {} }
  if (!w.state.events.length) Object.assign(w.state, { born: T0, events: [{ at: at - 2 * DAY, text: 'Built a shelter' }] })
  t.after(() => w.stop())
  const angel = guardian({ dir, world: w, memory, journal, safe, begins: () => begun.push(clock.now()), stop: e => { throw e } })
  return { dir, clock, w, memory, journal, angel, begun, safe }
}
type Life = ReturnType<typeof life>
/** He dies of it by himself, in the time that this takes. */
async function dies(l: Life, why = 'cold') {
  const { w, clock } = l
  l.memory.keep({ at: clock.now() - 3 * DAY, text: 'Ate berries by the lake', kind: 'happened', place: 'lake', feeling: 'good', mood: 70, strength: 0.6 })
  l.memory.keep({ at: clock.now() - 10 * HOUR, text: 'The fire went out in the rain, and there were no dry sticks', kind: 'kept', place: 'fire', feeling: 'sad', mood: 20, strength: 0.6, held: true })
  Object.assign(w.state.body, { health: 1, fade: 0.95, fear: 90 })
  for (let i = 0; i < 400 && !w.state.died; i++) {
    Object.assign(w.state.body, KILL[why], why === 'illness' && { sick: clock.now() + DAY }); w.state.woke = w.state.relieved = w.state.washed = clock.now()
    await clock.run(clock.now() + HOUR / 4)
  }
  assert.equal(w.state.died?.why, why)
}

/** He lives on by simple good sense, as a life without a mind does. But here his body can take harm. */
async function livesOn({ w, clock }: Life, days: number, seed = 7) {
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647, sense = new Sense(w, chance), end = clock.now() + days * DAY, writes = lateSaves(w)
  let low = 100
  while (clock.now() < end && !w.state.died) {
    sense.step()
    await clock.run(clock.now() + (w.state.activity.kind === 'idle' ? 21_000 : 1000))
    await clock.run(clock.now() + 2 * DAY, () => w.state.activity.kind === 'idle' || w.alone || !!w.state.died)
    w.mine()
    low = Math.min(low, w.state.body.health)
  }
  writes()
  return low
}

test('of each cause he dies, comes back in the world that runs, and lives on', async t => {
  for (const why of Object.keys(KILL)) {
    const l = life(t), { w, clock, dir, angel } = l
    let changes = 0; w.on('change', () => changes++)
    await dies(l, why); const died = w.state.died!.at
    assert.throws(() => angel.heal(), /dead/); await clock.run(clock.now() + 3 * DAY)
    const old = yearsOf(w.state, died), [x, z] = [w.state.x, w.state.z], heaps = w.state.heaps.length, was = changes
    angel.back()
    const s = w.state, now = clock.now()
    assert.equal(s.died, null); assert.equal(deathOf(dir), null); assert.equal(stepOf(s), 'weak'); assert(changes > was); assert.deepEqual(l.begun, [now]); assert(Math.abs(yearsOf(s, now) - old) < 1e-6, 'no older'); assert(Math.hypot(s.x - x, s.z - z) < 2); assert.equal(s.heaps.length, heaps)
    const seen = w.describe(); assert(seen.includes(wakes()), seen); assert.doesNotMatch(seen, NEVER); assert.doesNotMatch(w.describe(), /open your eyes/, 'once')
    const texts = l.memory.moments.map(m => m.text), all = `${why}: ${texts.join(' | ')}`
    assert(texts.includes(darkPiece(why)), all); assert(!texts.some(x => /fire went out/.test(x)), all); assert(texts.includes('Ate berries by the lake'), all)
    assert.throws(() => angel.back(), /not dead/); assert.throws(() => angel.heal(), /not in danger/)
    assert.deepEqual(list(dir).map(e => e.why), ['by-hand', 'came-back']); assert('died.json' in read(dir, list(dir)[0]!.name).files)
    const low = await livesOn(l, 2); assert.equal(w.state.died, null, `${why}: ${JSON.stringify(w.state.died)}`); assert.notEqual(stepOf(w.state), 'dying', `${why} ${low}`)
    w.stop()
  }
})

// After that it is his own winter again, as hard as for each life: with the simple good sense of these tests about one in four does not live through six more days.
test('he comes back in the coldest nights of the year with nothing at all, and has three of his days to act', async t => {
  let coldest = T0; for (let c = T0; c < T0 + YEAR; c += HOUR) if (degreesAt(c, { born: T0 }) < degreesAt(coldest, { born: T0 })) coldest = c
  for (const i of [0, 1]) {
    const l = life(t, coldest - 8 * HOUR + i * 0.5 * DAY); await dies(l); await l.clock.run(l.clock.now() + HOUR); l.angel.back()
    await livesOn(l, 2.9, 1234 + i * 7919); assert.equal(l.w.state.died, null); assert.notEqual(stepOf(l.w.state), 'dying'); l.w.stop()
  }
})

test('healed: a copy from before, out of danger, the warmth comes once, and his memory stays', async t => {
  const l = life(t), { w, clock, angel, dir } = l
  assert.throws(() => angel.heal(), /not in danger/); assert.equal(list(dir).length, 0)
  Object.assign(w.state.body, { health: 1, fade: 0.7, warm: 0, sick: clock.now() + DAY, hurt: 0.6 }); w.changed()
  l.memory.keep({ at: clock.now() - HOUR, text: 'The snow was so deep', kind: 'kept', place: '', feeling: '', mood: 20, strength: 0.6 })
  w.cannotAct('money'); assert.equal(stepOf(w.state), 'dying'); angel.heal() // also while his body waits because of us
  assert.equal(stepOf(w.state), 'weak'); assert.equal(w.state.waits?.why, 'money'); assert.deepEqual(list(dir).map(e => e.why), ['by-hand']); assert(l.memory.moments.some(m => /snow was/.test(m.text)))
  w.canAct(); const seen = w.describe(); assert(seen.includes(WARMTH)); assert.doesNotMatch(seen, NEVER); assert(!w.describe().includes(WARMTH)); assert.equal(l.begun.length, 0)
  await livesOn(l, 2); assert.equal(w.state.died, null)
  assert.match(l.journal.steps.map(s => s.text).join(), /healed by the guardian angel/)
})

test('the power goes at each point while he comes back: he is dead or alive, never half, and later no start thinks that he is dead', async t => {
  const l = life(t); await dies(l); l.w.save(); l.w.stop()
  const now = l.clock.now() + DAY, ends = new Set<string>()
  const cuts = eachCut(cutHere => {
    const dir = mkdtempSync(join(tmpdir(), 'ai-guardian-')); cpSync(l.dir, dir, { recursive: true })
    const { w, angel } = life(t, now, dir), cut = cutHere(() => angel.back()); w.stop()
    heal(dir, now)
    const next = new World(dir, () => now, new Virtual(now)), alive = !next.state.died, files = Object.fromEntries(readdirSync(dir).filter(f => f.endsWith('.json')).map(f => [f, readFileSync(join(dir, f), 'utf8')])); next.stop()
    ends.add(alive ? 'alive' : 'dead')
    assert.equal(!deathOf(dir), alive); assert.equal(files['memory.json']!.includes('fire went out'), !alive, 'his memory and his life are of one moment'); assert.equal(!existsSync(join(dir, 'upgrade-ready')), true)
    // Another start, and one with a lost file: the same.
    assert.equal(heal(dir, now), undefined)
    if (alive) { writeFileSync(join(dir, 'world.json'), '{'); heal(dir, now); assert.equal(deathOf(dir), null); assert.equal((JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8')) as State).died, null) }
    return cut
  })
  assert(cuts > 20, String(cuts)); assert.deepEqual([...ends].sort(), ['alive', 'dead'])
})

test('when the change is cut in the program that runs, it ends and writes nothing over the new files', async t => {
  const l = life(t); await dies(l)
  const { angel } = l, stopped: unknown[] = [], half = guardian({ dir: l.dir, world: l.w, memory: l.memory, journal: l.journal, safe: l.safe, begins: () => l.begun.push(0), stop: e => { stopped.push(e); throw e } })
  void angel
  let at = 0
  eachCut((cutHere, n) => { at = n; const cut = cutHere(() => half.back()); return cut && !existsSync(join(l.dir, 'upgrade-ready')) })
  assert(existsSync(join(l.dir, 'upgrade-ready')), `cut ${at}`); assert.equal(stopped.length, 1); assert.match(String(stopped[0]), /next start goes on/); assert.equal(l.begun.length, 0)
  l.w.stop(); finish(l.dir); assert.equal(deathOf(l.dir), null)
})

test('a broken newest copy never brings his death back', async t => {
  const l = life(t); await dies(l); l.angel.back(); l.w.stop()
  const last = list(l.dir).at(-1)!; writeFileSync(join(l.dir, 'revisions', last.name), 'x')
  assert.equal(heal(l.dir, l.clock.now()), undefined, 'his files are whole')
  writeFileSync(join(l.dir, 'memory.json'), '{'); assert.throws(() => heal(l.dir, l.clock.now()), /came back from death/); assert.equal(deathOf(l.dir), null)
})

test('after a restart as a dead one, twice, and with a second copy that knew only his death', async t => {
  const first = life(t), backup = mkdtempSync(join(tmpdir(), 'ai-guardian-')); prepare(backup); await dies(first); first.w.stop()
  const log = console.error; console.error = () => {}; t.after(() => { console.error = log })
  const l = life(t, first.clock.now() + 2 * DAY, first.dir), safe = watchOver(l.dir, () => l.w.save(), backup), done = async (n: number) => { for (let i = 0; i < 3000 && list(backup).length < n; i++) await new Promise(r => setTimeout(r, 10)); await new Promise(r => setTimeout(r, 50)) }
  await done(1); assert.equal(list(backup).at(-1)?.why, 'death', 'the copy that could not be made at his death')
  l.safe.second = () => safe.second(); l.angel.back(); await done(3)
  assert.deepEqual(list(backup).map(e => e.why), ['death', 'by-hand', 'came-back']); await sameWay(l.dir, backup); assert.equal(await copy(l.dir, backup), 0)
  await dies(l, 'thirst'); safe.keep('death'); await done(4); l.angel.back(); await done(6)
  assert.equal(l.w.state.back.length, 2); assert.deepEqual(l.w.state.back.map(b => b.of), ['cold', 'thirst']); assert.equal(list(backup).at(-1)?.why, 'came-back')
  // His first disk is gone. He comes back from the second copy, and he lives.
  const next = join(mkdtempSync(join(tmpdir(), 'ai-guardian-')), 'life'); heal(next, l.clock.now(), backup); assert.equal(deathOf(next), null)
  const again = life(t, l.clock.now(), next); assert.equal(again.w.state.died, null); assert.equal(again.w.state.back.length, 2); assert(again.w.describe().includes(wakes()))
})

test('in a bed he wakes in the bed, and beside it', async t => {
  const l = life(t), { w } = l, bed = thing(w, 'bed', { x: w.state.x + 1.5, z: w.state.z, turn: 0 })
  await dies(l); w.state.activity = { kind: 'sleep', start: l.clock.now(), until: Number.MAX_SAFE_INTEGER, bed: true, on: bed.id }; l.angel.back()
  assert.match(w.describe(), /You lie in the bed, and your body is stiff/); assert(Math.hypot(w.state.x - bed.x, w.state.z - bed.z) < 2)
})

test('an answer that was on its way when he died is nobody\'s, also when he is back before it comes, and his mind and his dream know nothing of the end', async t => {
  const l = life(t), { w, clock, memory, journal } = l, sent: string[] = []
  let answer: ((m: Anthropic.Message) => void) | undefined
  const mind = new Mind({ world: w, purse: new Purse(l.dir, 5, clock.now), memory, journal, see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 120_000, client: { messages: { create: p => { sent.push(JSON.stringify([p.system, p.messages])); return new Promise(done => { answer = done }) } } } })
  const tick = () => new Promise(r => setImmediate(r))
  w.hear('are you cold?', 'Ingrid'); journal.write({ at: clock.now(), kind: 'thought', feeling: 'afraid', mood: 10, place: '', stop: 'end_turn', self: ['I am dying in the snow.'] })
  const thought = mind.think(); await tick(); answer!(says('My last hour, I am dying.')); await thought
  const late = mind.think(); await tick(); await dies(l); l.angel.back(); answer!(says('I am dying here.')); await late
  assert(!journal.steps.some(s => s.self?.includes('I am dying here.')), 'nobody has this thought'); assert.equal(w.state.lastThought === null || w.state.lastThought < w.state.slept, true)
  const next = mind.think(); await tick(); answer!(says('Where am I?')); await next
  const wake = sent.at(-1)!; assert(wake.includes(wakes())); assert.doesNotMatch(wake.replace(/Everything that lives.*?has told you\./, ''), NEVER); assert.doesNotMatch(wake, /cold\?/)
  await clock.run(clock.now() + HOUR); w.state.woke = clock.now() - 20 * HOUR; w.state.activity = { kind: 'sleep', start: clock.now(), until: clock.now() + 8 * HOUR, bed: false }
  const dreams = sent.length, night = mind.dream(); await tick(); answer?.(says('{"dream":"","stays":[],"i_am":"","wishes":[]}')); await night
  if (sent.length > dreams) { const d = sent.at(-1)!; assert.match(d, /Where am I\?/); assert.doesNotMatch(d.replace(/Everything that lives.*?has told you\./, ''), NEVER) } else assert.fail('no dream was asked for')
})

test('the look back tells the truth, a window gets only that he came back, and the message of his death ends', async t => {
  const l = life(t), { w, clock } = l, kept = () => ({ name: 'Bo', state: w.state }), past = new Past(l.dir, kept, v => outside({ ...v, now: 0, cost: null }), w); w.on('change', past.note)
  w.changed(); await dies(l); const at = w.state.died!.at
  const parts = { world: w, journal: l.journal, purse: undefined, safe: { kept: 1, backup: false, copied: 0, copyWorks: false, keep: () => {}, second: () => {} } satisfies Safe, dir: l.dir, mind: () => undefined, windows: () => 0 }
  const server = openMetrics(parts).listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r)); t.after(() => { server.close(); server.closeAllConnections() })
  const numbers = () => fetch(`http://127.0.0.1:${(server.address() as { port: number }).port}/metrics`).then(r => r.text())
  assert.match(await numbers(), /raccoon_alive 0\n/)
  await clock.run(clock.now() + HOUR); l.angel.back()
  const now = await numbers(); assert.match(now, /raccoon_alive 1\n/); assert.match(now, /raccoon_died_time_seconds 0\n/); assert.match(now, /raccoon_in_danger 0\n/)
  const back = clock.now(), marks = past.progress(false).days.flatMap(d => d.marks)
  assert.deepEqual(marks.filter(m => m.kind === 'end' || m.kind === 'back').map(m => [m.kind, m.text, m.at]), [['end', 'Died of cold, for the first time', at], ['back', 'Came back', back]]); assert(past.lines(dayOf(at)).some(m => m.v.state.died?.why === 'cold'))
  const v = outside({ ...kept(), now: back, cost: null }), text = JSON.stringify([v.state.back, v.state.glow]); assert.equal(text, JSON.stringify([[{ at: back, of: '' }], 0])); assert.doesNotMatch(JSON.stringify([v, marks]), /angel/i)
  assert.match(howHeIs(v.state, back, 'Bo'), /^He died, and he came back on day \d+ at \d\d:\d\d\. He is weak/); assert.doesNotMatch(howHeIs(v.state, back + 4 * DAY, 'Bo'), /came back/)
  await dies(l, 'hunger'); assert.match(await numbers(), /raccoon_alive 0\n/); assert(!(await numbers()).includes('raccoon_died_time_seconds 0\n'), 'a new death is told again')
})

test('woken by hand: he does not know why, he stays tired, and he cannot sleep again for some hours', async t => {
  const { w, clock, angel, memory, journal } = life(t, START + DAY), s = w.state // in a night without rain, which would wake him
  assert.throws(() => angel.wake(), /does not sleep/)
  s.woke = clock.now() - 15 * HOUR; w.sleep(); const a = s.activity as { start: number; until: number }, whole = a.until - a.start
  assert.equal(asks(s, clock.now(), 'Kåre')?.act, 'wake')
  await clock.run(a.start + whole / 2)
  memory.night(a.start, clock.now(), 'A white boat', ''); angel.wake()
  const now = clock.now(), tired = awakeHours(w.state, now)
  assert.equal(w.state.activity.kind, 'idle'); assert(tired > 6 && tired < 9, `${tired} hours`)
  assert.equal(w.state.events.at(-1)!.text, STARTLED)
  assert.match(w.describe(), /All at once you are awake, in the middle of a dream\. You do not know what woke you\./); assert.doesNotMatch(w.describe(), NEVER)
  assert.match(journal.steps.at(-1)!.text ?? '', /Was woken by the guardian angel/)
  assert.match(w.sleep(), /no sleep comes/); assert.equal((w.state.activity as State['activity']).kind, 'rest'); assert.equal(asks(w.state, now), undefined)
  assert.equal(wideAwake(w.state, now + 3.9 * HOUR), true); assert.equal(wideAwake(w.state, now + 4.1 * HOUR), false)
  w.state.woke = now - 23 * HOUR; w.sleep(); assert.equal((w.state.activity as State['activity']).kind, 'sleep', 'a body that cannot go on sleeps')
})

test('an update of the program in the night does not keep him asleep: he can still be woken by hand', async t => {
  const { w, clock, angel } = life(t), s = w.state; w.pauses = true
  s.woke = clock.now() - 15 * HOUR; w.sleep(); const a = s.activity as { start: number; until: number }
  await clock.run(a.start + 1.5 * HOUR); w.cannotAct('off', clock.now() - HOUR / 4)
  assert.equal(asks(w.state, clock.now(), 'Kåre')?.act, 'wake')
  angel.wake()
  assert.equal(w.state.activity.kind, 'idle'); assert.equal(w.state.waits, null); assert.equal(w.state.events.at(-1)!.text, STARTLED); assert(awakeHours(w.state, clock.now()) > 6)
})

test('nobody wakes him while his body waits', t => {
  const { w, angel } = life(t), s = w.state
  s.activity = { kind: 'sleep', start: w.now(), until: w.now() + 5 * HOUR, bed: false }
  s.waits = { why: 'money', since: w.now() }
  assert.throws(() => angel.wake(), /waits/); assert.equal(asks(s, w.now()), undefined); assert.equal(s.activity.kind, 'sleep')
})

test('woken in the night before his first morning: his life begins there, on day 1', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-first-')), backup = mkdtempSync(join(tmpdir(), 'ai-first-copy-')), clock = new Virtual(T0 - 9 * HOUR + 20 * HOUR), w = new World(dir, clock.now, clock), memory = new Memory(dir), journal = new Journal(dir)
  t.after(() => w.stop())
  w.begin(); w.save(); prepare(backup); keep(dir, 'by-hand', clock.now()); await copy(dir, backup, clock.now())
  await clock.run(clock.now() + HOUR)
  assert.equal(w.state.woke, 0); assert(w.state.born > clock.now()); assert.match(asks(w.state, clock.now(), 'Kåre')!.bad, /his life begins now/)
  guardian({ dir, world: w, memory, journal, safe: { second: () => {} }, begins: () => {}, stop: e => { throw e } }).wake()
  const s = w.state; assert.equal(s.born, clock.now()); assert.equal(dayNumber(s.born, clock.now()), 1); assert.equal(s.woke, clock.now()); assert.equal(s.activity.kind, 'idle')
  assert.deepEqual(s.events.map(e => e.text), [STARTLED]); assert.match(w.describe(), /All at once you are awake\. You do not know what woke you\./); assert.match(w.sleep(), /no sleep comes/)
  await clock.run(clock.now() + 2 * HOUR); w.save(); keep(dir, 'by-hand', clock.now()); assert(await copy(dir, backup, clock.now()) > 0, 'the second copy goes on')
})
