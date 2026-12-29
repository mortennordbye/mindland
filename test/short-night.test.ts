/** The night that the owner makes short: the same night as a normal one, only faster, and back to normal at once when something is wrong. */
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { fire, heap, house } from './home.ts'
import { Purse } from '../src/server/cost.ts'
import { guardian } from '../src/server/guardian.ts'
import { Journal } from '../src/server/journal.ts'
import { forLife, save } from '../src/server/keep.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind, type Client } from '../src/server/mind.ts'
import { Past } from '../src/server/past.ts'
import { heal, list, read, restore } from '../src/server/revisions.ts'
import { ShortNight } from '../src/server/short-night.ts'
import { aheadOf, type Clock } from '../src/server/time.ts'
import { World } from '../src/server/world.ts'
import { DAY, dayOf, HOUR, MINUTE } from '../src/shared/clock.ts'
import { growsIn, setGrow } from '../src/shared/grow.ts'
import { rainAt } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import type { State } from '../src/shared/state.ts'
import { asks } from '../src/web/angel.ts'
import { HisTime } from '../src/web/his-time.ts'
import { chanceOf } from '../tools/grow-lives.ts'
import { Virtual } from '../tools/virtual.ts'

const T0 = Date.UTC(2027, 0, 1) + 9 * HOUR, EVENING = T0 + 5 * DAY + 6 * HOUR // 21:00 for him
const folder = () => mkdtempSync(join(tmpdir(), 'ai-short-')), soon = (ms = 0) => new Promise<void>(r => setTimeout(r, ms)), turn = () => new Promise<void>(r => setImmediate(r))
const DREAM = { content: [{ type: 'text', text: JSON.stringify({ dream: 'The river was made of grass.', stays: ['Grass and water do not hold each other.'], i_am: 'I build.', wishes: [] }) }], stop_reason: 'end_turn', usage: { input_tokens: 9, output_tokens: 9 } } as unknown as Anthropic.Message
const until = async (done: () => boolean, what = '') => { for (let i = 0; i < 4000 && !done(); i++) await soon(2); assert(done(), what) }

/** An evening before his night, beside his bed: a fire that burns down, food that gets old, and a day to dream of. */
function evening(t: TestContext, at = EVENING, home = true) {
  const dir = folder(), random = Math.random; Math.random = chanceOf(7); t.after(() => { Math.random = random })
  const clock = new Virtual(at), w = new World(dir, clock.now, clock)
  Object.assign(w.state, { born: T0, woke: at - 15 * HOUR, relieved: at - HOUR, seen: allSeen(), lastThought: at - HOUR, events: [{ at: at - 5 * HOUR, text: 'Built the fence' }, { at: at - 3 * HOUR, text: 'Planted seeds' }] })
  house(w); if (!home) w.state.built = []; else { const [x, z] = w.making.stand(w.state.built.find(b => b.what === 'bed')!); Object.assign(w.state, { x, z }) }
  fire(w, 4); heap(w, { berries: 5, stick: 3 }); w.save(); w.stop()
  return dir
}
/** The computer stands at one moment, so each time in the life is exact. Its other clock goes on, and that one makes the night go. stands: since then that one does not go on either, until his dream is over. */
type Computer = { now: number; stands?: number | undefined; stood?: number }
const outside = (fast = 20_000, o: Computer = { now: EVENING }) => ({ now: () => o.now, mono: () => (o.stands ?? performance.now()) - (o.stood ?? 0), fast })
function life(t: TestContext, dir: string, clock: Clock, client: Client, watch = true) {
  const w = new World(dir, clock.now, clock), short = clock instanceof ShortNight ? clock : undefined; if (watch) short?.watch(w); t.after(() => w.stop())
  const memory = new Memory(dir), journal = new Journal(dir), purse = new Purse(dir, 1, () => EVENING), kept = () => ({ name: 'Bo', state: w.state }), past = new Past(dir, kept, v => v, w), stop = new AbortController(); t.after(() => stop.abort())
  w.on('change', past.note)
  const mind = new Mind({ world: w, purse, memory, journal, client: short ? short.held(client) : client, see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 120_000 })
  const angel = guardian({ dir, world: w, memory, journal, ...(short && { night: short }), safe: { second: () => {} }, begins: () => {}, stop: e => { throw e } })
  return { dir, w, memory, journal, purse, past, mind, angel, live: () => void mind.live(stop.signal) }
}
const dreams = (o?: Computer): Client => ({ messages: { async create() { if (o) o.stands ??= performance.now(); await soon(o ? 20 : 0); if (o) { o.stood = (o.stood ?? 0) + performance.now() - o.stands!; delete o.stands } return DREAM } } })
const sleeps = (w: World) => w.state.activity.kind === 'sleep'

/** The same, but his body is worked out once more when the owner presses the button, and that can be another number far behind the point. Times: at this speed the work after his dream takes some moments of his. */
function same(a: unknown, b: unknown, where = '') {
  if (typeof a === 'number' && typeof b === 'number') return assert(Math.abs(a - b) < (Math.abs(b) > 1e12 ? 5000 : 1e-3), `${where}: ${a} and ${b}`)
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return assert.equal(a, b, where)
  assert.deepEqual(Object.keys(a), Object.keys(b), where); for (const [k, v] of Object.entries(a)) same(v, (b as Record<string, unknown>)[k], `${where}.${k}`)
}

test('the timers go off in their order, each at its own time, and a new speed neither loses nor moves one', async () => {
  const dir = folder(), at = { now: EVENING }, clock = new ShortNight(dir, outside(20_000, at)), order: string[] = [], put = (ms: number, name: string) => clock.after(ms, () => { order.push(`${name} ${clock.now() - EVENING}`) })
  put(3 * HOUR, 'c'); put(HOUR, 'a'); put(HOUR, 'b'); const off = put(2 * HOUR, 'never'); clock.after(1.5 * HOUR, () => { put(HOUR, 'in between'); void clock.wait(5 * MINUTE).then(() => order.push(`waited ${clock.now() - EVENING}`)) }); off()
  assert.equal(clock.speed, undefined); clock.begin(); assert.equal(clock.speed, 20_000)
  let last = 0; const looks = setInterval(() => { const n = clock.now(); assert(n >= last); last = n }, 0)
  await until(() => order.length === 4); const before = clock.now(); clock.end(); assert(clock.now() >= before && clock.now() < before + HOUR / 2); assert.equal(clock.now(), clock.now(), 'it stands as the computer does')
  assert.equal(aheadOf(dir), clock.now() - EVENING); at.now -= 1000; assert.equal(clock.ahead, aheadOf(dir)); at.now += 1000
  await soon(30); assert.equal(order.length, 4, 'the last one waits in real time'); clock.begin(); await until(() => order.length === 5); clearInterval(looks); clock.end()
  const c = Number(order.pop()!.slice(2)); assert(c > 3 * HOUR - 500 && c <= 3 * HOUR, `${c}: only the real time between went by`)
  assert.deepEqual(order, [`a ${HOUR}`, `b ${HOUR}`, `waited ${1.5 * HOUR + 5 * MINUTE}`, `in between ${2.5 * HOUR}`])
})

test('a computer that is busy makes the night longer, and never a gap in it', async () => {
  const clock = new ShortNight(folder(), outside(20_000)), beats: number[] = [], beat = () => { clock.after(200_000, () => { beats.push(clock.now()); if (beats.length === 5) { const end = performance.now() + 60; while (performance.now() < end); } if (beats.length < 20) beat() }) }
  beat(); clock.begin(); await until(() => beats.length === 20); clock.end()
  assert.deepEqual(beats, beats.map((_, i) => EVENING + (i + 1) * 200_000))
})

test('a wait ends early by its signal, also at another speed', async () => {
  const clock = new ShortNight(folder(), outside()), stop = new AbortController(), w = clock.wait(DAY, stop.signal); clock.begin(); stop.abort(); await w
  await clock.wait(DAY, AbortSignal.abort()); assert(clock.now() < EVENING + DAY); clock.end()
})

test('the same night, normal and fast: his body, his fire, his dream, his log and the record of the past are the same', async t => {
  const base = evening(t), run = async (fast: boolean) => {
    const dir = folder(); cpSync(base, dir, { recursive: true })
    Math.random = chanceOf(3)
    const o: Computer = { now: EVENING, stands: performance.now() }, clock = fast ? new ShortNight(dir, outside(20_000, o)) : new Virtual(EVENING), l = life(t, dir, clock, dreams(fast ? o : undefined)), { w } = l, beats: number[] = []
    w.on('change', () => { if (sleeps(w) && beats.at(-1) !== w.now()) beats.push(w.now()) })
    let woke = 0; w.on('event', () => { if (!sleeps(w)) woke ||= w.now() })
    w.sleep(); l.live()
    if (clock instanceof ShortNight) { l.angel.fast(); await until(() => !sleeps(w), 'he wakes'); assert.equal(clock.speed, undefined, 'normal as soon as he is awake'); assert.equal(aheadOf(dir), clock.ahead) } else await clock.run(EVENING + DAY, () => !sleeps(w))
    const state = structuredClone(w.state), now = w.now(), lines = l.past.lines(dayOf(EVENING)).concat(l.past.lines(dayOf(EVENING) + 1)).filter(m => m.t <= now).map(m => [m.t, m.v.state.events.at(-1)?.text, m.v.state.body] as const)
    return { woke: now, state, beats, lines, steps: l.journal.steps.filter(s => s.at <= now && !/guardian angel/.test(s.text ?? '')).map(({ id, ...s }) => s), memory: l.memory.moments, dreams: l.memory.dreams, spent: l.purse.today, angel: l.journal.steps.filter(s => /guardian angel/.test(s.text ?? '')).map(s => s.text) }
  }
  const a = await run(false), b = await run(true)
  t.diagnostic(`he slept ${((a.woke - EVENING) / HOUR).toFixed(1)} of his hours, ${a.beats.length} beats, ${a.lines.length} lines of the past, ${a.steps.length} steps, events: ${a.state.events.slice(2).map(e => e.text).join(', ')}`)
  assert(a.woke - EVENING > 6 * HOUR && a.beats.length > 30 && a.dreams.length === 1 && a.spent > 0)
  // The pages hear of each new speed, and the record writes that moment down too. All else is there in both.
  const { angel: _, beats, lines, ...one } = b, { angel: __, beats: all, lines: kept, ...two } = a; same(one, two); assert.equal(b.woke, a.woke, 'to the millisecond')
  for (const at of all) assert(beats.some(b => Math.abs(b - at) < 10), `a beat at ${at}`)
  for (const l of kept) assert(lines.some(o => { try { same(o, l); return true } catch { return false } }), `the past at ${l[0]}`)
  assert(beats.length - all.length <= 3 && lines.length - kept.length <= 3)
  assert.deepEqual([a.angel, b.angel], [[], ['The guardian angel made the night go fast. He does not know it']])
})

test('while he dreams the clock is normal, then it goes fast again, and after a fault it stays normal for some minutes', async t => {
  const dir = evening(t), clock = new ShortNight(dir, outside(2000)), seen: (number | undefined)[] = []
  let answer = (_: Anthropic.Message | Error) => {}
  const l = life(t, dir, clock, { messages: { create: () => { seen.push(clock.speed); return new Promise((ok, no) => { answer = r => (r instanceof Error ? no(r) : ok(r)) }) } } })
  const quiet = console.error; console.error = () => {}; t.after(() => { console.error = quiet })
  l.w.sleep(); await until(() => seen.length === 1, 'he begins to dream before the owner asks'); l.angel.fast(); assert.equal(clock.speed, 1); assert.equal(l.w.now(), EVENING); l.angel.normal(); answer(new Error('no line')); await turn()
  l.angel.fast(); assert.equal(clock.speed, 2000); await until(() => seen.length === 2, 'he tries again'); assert.equal(seen[1], 1); const at = l.w.now(); assert(at > EVENING); await soon(40); assert.equal(l.w.now(), at); assert.equal(clock.speed, 1)
  answer(DREAM); await until(() => clock.speed === 2000); await until(() => l.w.now() > at + HOUR)
  const bad = clock.held({ messages: { create: async () => { throw new Error('no line') } } }).messages.create({} as never); await assert.rejects(bad); assert.equal(clock.speed, 1); const then = l.w.now(); await soon(20); assert.equal(l.w.now(), then); assert(sleeps(l.w))
  l.angel.normal(); assert.equal(clock.speed, undefined); assert.match(l.journal.steps.at(-1)!.text!, /gave the night its normal speed again\. He does not know it$/)
})

for (const [what, does] of Object.entries<(l: ReturnType<typeof life>) => void>({
  'cold': ({ w }) => { w.state.body.warm = 3 },
  'danger for his life': ({ w }) => { w.state.body.health = 5; w.changed() },
  'a voice, when he fell asleep in a rest': ({ w }) => { w.hear('Hello!') },
  'the owner, who wakes him': ({ angel }) => angel.wake(),
  'a body that waits': ({ w }) => w.cannotAct('money'),
  'his death': ({ w }) => { w.state.body.health = 0; w.state.body.fade = 0.9999; w.state.body.food = w.state.body.water = 0 },
})) test(`normal speed at once: ${what}`, async t => {
  const dir = evening(t), clock = new ShortNight(dir, outside(4000)), l = life(t, dir, clock, dreams(), !what.startsWith('a voice')), { w } = l; w.mortal = true
  if (what.startsWith('a voice')) { setGrow(['sense']); t.after(() => setGrow([])); w.rest(300); clock.begin(); await until(() => sleeps(w), 'he falls asleep'); clock.end(); clock.watch(w) } else w.sleep()
  const from = clock.now()
  l.angel.fast(); await until(() => clock.now() > from + HOUR / 2); assert.equal(clock.speed, 4000)
  does(l)
  await until(() => clock.speed === undefined, 'it ends'); const at = clock.now(); await soon(15); assert.equal(clock.now(), at)
  assert.equal(aheadOf(dir), at - EVENING)
})

test('rain on him in the open wakes him in a short night too, at its own time, and the clock is normal at once', async t => {
  const at = [...Array(200).keys()].map(d => T0 + d * DAY + 6 * HOUR).find(e => rainAt(e, { born: T0 }) === 0 && rainAt(e + 3 * HOUR, { born: T0 }) > 0.3)!, woke: number[] = []
  const base = evening(t, at, false)
  for (const fast of [false, true]) {
    const dir = folder(); cpSync(base, dir, { recursive: true }); Math.random = chanceOf(3)
    const o: Computer = { now: at, stands: performance.now() }, clock = fast ? new ShortNight(dir, outside(20_000, o)) : new Virtual(at), l = life(t, dir, clock, dreams(fast ? o : undefined)), { w } = l
    w.sleep(); const end = (w.state.activity as { until: number }).until
    if (clock instanceof ShortNight) { l.angel.fast(); await until(() => !sleeps(w), 'he wakes'); assert.equal(clock.speed, undefined) } else await clock.run(at + DAY, () => !sleeps(w))
    assert(w.now() < end - HOUR, 'long before the end of his sleep'); woke.push(w.now()); t.diagnostic(w.state.events.at(-1)!.text)
  }
  assert.equal(woke[1], woke[0])
})

test('it says why when it cannot be: awake, dead, in danger, or his body waits', t => {
  const dir = evening(t), clock = new ShortNight(dir, outside()), { w, angel, journal } = life(t, dir, clock, dreams()), was = journal.steps.length
  assert.throws(() => angel.fast(), /^Error: He does not sleep\.$/); w.sleep()
  w.cannotAct('money'); assert.throws(() => angel.fast(), /His body waits now, so the night cannot go fast\./); w.canAct()
  const h = w.state.body.health; w.state.body.health = 5; assert.throws(() => angel.fast(), /in danger/); w.state.body.health = h
  w.state.died = { at: w.now(), why: 'cold' } as State['died']; assert.throws(() => angel.fast(), /He is dead\./); w.state.died = null
  angel.normal(); assert.equal(clock.speed, undefined); assert.equal(journal.steps.length, was, 'nothing in the log')
})

test('a copy of him comes before each short night, and brings the evening back. Without a copy the night stays normal', async t => {
  const dir = evening(t), at = { now: EVENING }, clock = new ShortNight(dir, outside(4000, at)), l = life(t, dir, clock, dreams()), kept = () => list(dir).filter(e => e.why === 'short-night'), broken = join(dir, 'broken.json'), was = l.journal.steps.length
  l.w.sleep(); writeFileSync(broken, '{'); assert.throws(() => l.angel.fast(), /broken/); assert.equal(clock.speed, undefined); assert.equal(kept().length, 0); assert.equal(l.journal.steps.length, was, 'nothing in the log'); rmSync(broken)
  l.angel.fast(); assert(clock.speed, 'it is on, also while he dreams'); l.angel.fast(); assert.equal(kept().length, 1, 'one for each night, not for each press')
  const then = JSON.parse(read(dir, kept()[0]!.name).files['world.json']!) as State; assert.equal(then.activity.kind, 'sleep'); assert.equal(then.body.at, EVENING)
  await until(() => clock.now() > EVENING + HOUR); l.angel.normal(); l.w.stop(); assert(aheadOf(dir) > HOUR)
  restore(dir, kept()[0]!.name, at.now); assert.equal(aheadOf(dir), 0); assert.equal((JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8')) as State).body.at, EVENING); assert.equal(heal(dir, at.now), undefined)
})

test('a crash at any moment: the file of the clock is never behind his world, and the next start is at normal speed', async t => {
  const dir = evening(t), at = { now: EVENING }, clock = new ShortNight(dir, outside(3000, at)), copies: string[] = []
  forLife({ mine: () => { clock.first(); if (copies.length < 40) { const c = folder(); cpSync(dir, c, { recursive: true }); copies.push(c) } } }); t.after(() => { forLife(undefined); })
  const l = life(t, dir, clock, dreams()); l.w.pauses = true; l.w.sleep(); l.angel.fast(); await until(() => clock.now() > EVENING + 3 * HOUR); forLife({ mine: clock.first }); l.angel.normal(); l.w.save()
  assert(copies.length > 20); let most = 0
  for (const c of copies) { const s = JSON.parse(readFileSync(join(c, 'world.json'), 'utf8')) as State, front = EVENING + aheadOf(c) - s.body.at; most = Math.max(most, front); assert(front >= 0, `${front}`); assert(front < 260_000, `${front}`) }
  assert.equal(aheadOf(dir), clock.now() - EVENING); l.w.stop()
  // The program stops, and starts 20 seconds later.
  at.now += 20_000; assert.equal(heal(dir, at.now), undefined); const next = new ShortNight(dir, outside(3000, at)), w = new World(dir, next.now, next); t.after(() => w.stop()); w.pauses = true; w.begin()
  assert.equal(next.speed, undefined); assert(sleeps(w)); assert.equal(next.now() - clock.now(), 0); assert.equal(w.state.waits, null)
})

test('a disk that takes nothing ends it', async t => {
  const dir = evening(t), clock = new ShortNight(dir, outside(2000)), l = life(t, dir, clock, dreams()), log = console.error; console.error = () => {}
  let full = false; forLife({ mine: () => { if (full) throw new Error('ENOSPC'); clock.first() } }); t.after(() => { forLife(undefined); console.error = log })
  l.w.sleep(); l.angel.fast(); await until(() => clock.now() > EVENING + HOUR); full = true; await until(() => clock.speed === undefined, 'it ends'); assert.equal(l.w.state.waits?.why, 'errors'); assert.throws(() => l.angel.fast(), /waits/)
  full = false; save(join(dir, 'x.json'), 1); l.w.changed(); assert.equal(l.w.state.waits, null); assert(aheadOf(dir) >= clock.ahead)
})

test('the page: the button, the words of the short night, and the bar', () => {
  const s = { born: T0, woke: T0, built: [], body: { health: 90, at: EVENING }, activity: { kind: 'sleep', start: EVENING, until: EVENING + 9 * HOUR } } as unknown as State
  const calm = asks(s, EVENING, 'Kåre')!; assert.deepEqual([calm.act, calm.button, calm.also], ['wake', 'Wake him', { act: 'fast', button: 'Speed up the night' }])
  const a = asks(s, EVENING + 3 * HOUR, 'Kåre', 60)!; assert.deepEqual([a.act, a.title, a.button, a.done, a.also], ['normal', 'Kåre sleeps', 'Normal speed', 1 / 3, undefined])
  assert.match(a.bad, /^The night goes fast\. It is \d\d:\d\d, and he sleeps until about \d\d:\d\d\.$/); assert.equal(a.more, 'About 2 minutes left. While he dreams, the clock goes at its normal speed.')
  assert.match(asks(s, EVENING + 6 * HOUR, '', 1)!.more, /^About 1 minute left/); assert.match(asks(s, EVENING + 8 * HOUR, '', 60)!.more, /^Less than a minute left/)
})

/** With "evening" he can nap before his night. The computer stands at 18:18 of his day, and he is tired after a long one. */
const DUSK = EVENING - 2.7 * HOUR, EVE = growsIn('drive,matter,needs,pace,hangs,learns,lore,sense,wise,turns,home,rows,evening')
function dusk(t: TestContext, now = DUSK, grow = EVE) {
  setGrow(grow); t.after(() => setGrow([])); const o: Computer = { now }, dir = evening(t, now), clock = new ShortNight(dir, outside(20_000, o)), l = life(t, dir, clock, dreams(o)); l.w.mortal = false
  const button = () => { const a = asks(l.w.state, clock.now(), 'K', clock.speed, l.angel.evening!()); return a && [a.act, a.also?.act].filter(Boolean).join() }, to = (h: number) => { o.now += Math.max(0, EVENING + (h - 21) * HOUR - clock.now()); if (sleeps(l.w)) l.w.state.activity = { kind: 'idle' }; l.w.changed() }
  const well = () => { l.w.state.waits = null; Object.assign(l.w.state.body, { at: clock.now(), food: 90, water: 90, warm: 80, health: 95, calm: 80, wet: 0, fear: 0, sick: 0, hurt: 0 }) }
  well(); return { ...l, clock, button, to, well }
}
const WHEN = ['before the nap', 'in the nap', 'between the nap and the night', 'in the night']
for (const [n, when] of WHEN.entries()) test(`one press is enough for the whole night: ${when}`, async t => {
  const l = dusk(t), { w, clock } = l, press = (i: number) => { if (i === n) { assert.match(l.button()!, /fast/); l.angel.fast() } }, wakes = () => until(() => !sleeps(w), 'he wakes')
  press(0); assert.equal(clock.speed, undefined, 'he is awake'); assert.equal(l.button(), n < 1 ? 'normal' : 'fast')
  w.sleep(); press(1); assert(sleeps(w))
  if (n < 2) { assert.equal(clock.speed, 20_000); assert.equal(l.button(), 'normal'); await wakes(); assert(clock.now() < EVENING, 'it was a nap') } else { l.to(19.9); assert(!sleeps(w)) }
  assert.equal(clock.speed, undefined); const at = clock.now(); await soon(10); assert.equal(clock.now(), at, 'the clock is normal while he is awake'); assert.equal(l.button(), n < 2 ? 'normal' : 'fast')
  press(2); l.to(21.5); l.well(); w.sleep(); press(3); assert(sleeps(w)); await until(() => clock.speed === 20_000, 'fast, but not while he dreams'); await wakes(); assert(clock.now() > EVENING + 7 * HOUR, 'the whole night')
  assert.equal(l.button(), undefined); assert(!('morning' in JSON.parse(readFileSync(join(l.dir, 'clock.json'), 'utf8'))), 'it is over in the morning')
  assert.equal(l.journal.steps.filter(s => /made the night go fast/.test(s.text ?? '')).length, 1)
})
const lies = (w: World, now: number) => { w.state.activity = { kind: 'sleep', start: now, until: now + HOUR, bed: true }; w.changed() }
test('a night that breaks off is normal while he is awake, and fast again when he sleeps on', async t => {
  const l = dusk(t), { w, clock } = l; l.to(21.5); l.angel.fast(); l.well(); w.sleep(); await until(() => clock.now() > EVENING + 3 * HOUR); w.state.body.warm = 3; await until(() => !sleeps(w)); l.well(); w.changed()
  assert.equal(clock.speed, undefined); assert.equal(l.angel.evening!(), 'asked'); lies(w, clock.now()); assert.equal(clock.speed, 20_000)
})
test('a restart between the nap and the night keeps it. With the word off, or on the next evening, it is gone', t => {
  const l = dusk(t), { clock, dir } = l; l.angel.fast(); l.w.stop()
  const again = (now: number, grow = EVE) => { const c = folder(); cpSync(dir, c, { recursive: true }); setGrow(grow); const next = new ShortNight(c, outside(20_000, { now })), { w } = life(t, c, next, dreams()); w.canAct(); return { next, w } }
  const a = again(DUSK + HOUR); assert.equal(a.next.evening, 'asked'); lies(a.w, a.next.now()); assert.equal(a.next.speed, 20_000); a.next.end()
  assert.equal(again(DUSK + HOUR, growsIn('drive')).next.wanted, false); assert.equal(again(DUSK + DAY).next.evening, 'can'); assert.equal(aheadOf(dir), clock.ahead)
})
test('a new version of the program keeps it too: the clock stops at normal speed, and the next start goes on', async t => {
  const l = dusk(t), { w, clock, dir } = l; l.angel.fast(); lies(w, clock.now()); assert.equal(clock.speed, 20_000); await until(() => clock.now() > DUSK + HOUR / 10)
  clock.close(); assert.equal(clock.speed, undefined); w.changed(); assert.equal(clock.speed, undefined, 'nothing makes it fast again'); const now = clock.now(); w.stop()
  const c = folder(); cpSync(dir, c, { recursive: true }); setGrow(EVE); const next = new ShortNight(c, outside(20_000, { now: now - aheadOf(c) })), { w: again } = life(t, c, next, dreams()); again.canAct()
  assert.equal(next.evening, 'asked'); lies(again, next.now()); assert.equal(next.speed, 20_000); next.end(); assert(!('morning' in JSON.parse(readFileSync(join(c, 'clock.json'), 'utf8'))), 'the owner ends it')
})
test('to press again or to wake him ends it, and by day and without the word all is as it was', async t => {
  const l = dusk(t), { w, clock, angel } = l; angel.fast(); angel.fast(); angel.normal(); assert.equal(l.button(), 'fast'); w.sleep(); assert(sleeps(w)); assert.equal(clock.speed, undefined)
  angel.fast(); await until(() => clock.now() > DUSK + HOUR / 10); angel.wake(); assert(!sleeps(w)); assert.equal(clock.wanted, false); assert.equal(l.button(), 'fast')
  for (const o of [dusk(t, DUSK - 5 * HOUR), dusk(t, DUSK, growsIn('drive'))]) { assert.equal(o.button(), undefined); assert.throws(() => o.angel.fast(), /He does not sleep\./) }
})
test('the page says what the fast night will do, also while he is awake', () => {
  const s = { born: T0, woke: T0, built: [], body: { health: 90, at: DUSK }, activity: { kind: 'idle' } } as unknown as State, a = asks(s, DUSK, 'K', undefined, 'can')!, b = asks(s, DUSK, 'K', undefined, 'asked')!
  assert.deepEqual([a.act, a.button, b.act, b.button], ['fast', 'Speed up the night', 'normal', 'Normal speed']); assert.match(a.more, /each time he sleeps, until the morning/); assert.match(b.bad, /When he sleeps, the night goes fast/); assert.equal(asks(s, DUSK, 'K'), undefined)
})

test('the time in the page goes on between two news, never back, and never far without news', () => {
  let our = 5000; const h = new HisTime(() => our); h.take(EVENING); assert.equal(h.now, EVENING); our += 1000; assert.equal(h.now, EVENING + 1000)
  let last = h.now; const go = (ms: number) => { for (let i = 0; i < ms; i += 16) { our += 16; const n = h.now; assert(n >= last && n - last < 2000 + 16 * 60, `${n - last}`); last = n } }
  h.take(EVENING + 1000, 60); go(3300); h.take(EVENING + 195_000, 60); go(3300); h.take(EVENING + 396_000, 1); go(5000); assert(Math.abs(h.now - EVENING - 401_000) < 500)
  h.take(h.now, 60); const from = h.now; our += 60_000; assert.equal(h.now, from + 360_000); h.take(EVENING + DAY); assert.equal(h.now, EVENING + DAY, 'a large step is made at once')
})
