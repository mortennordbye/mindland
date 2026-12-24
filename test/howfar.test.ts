/** The bar and the lines under the clock: how far his work is, until when he is at it, and how it stands then. */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type { Try } from '../src/server/trying.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, hourOf, MINUTE } from '../src/shared/clock.ts'
import type { Mix } from '../src/shared/craft.ts'
import type { Activity } from '../src/shared/state.ts'
import { rainAt } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import { doing, progress } from '../src/web/words.ts'
import { at, heap, settle, spot, thing } from './home.ts'

const DRY = (() => { let t = Date.UTC(2027, 3, 1) + 9 * HOUR; while ([0, 1, 2, 3, 4, 5, 6].some(h => rainAt(t + h * HOUR, { born: t }))) t += DAY; return t })()
function world(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: DRY })
  t.mock.method(Math, 'random', () => 0.99)
  const w = new World(mkdtempSync(join(tmpdir(), 'ai-howfar-')))
  t.after(() => w.stop())
  const [x, z] = spot(12, 1, 2.2)
  Object.assign(w.state, { seen: allSeen(), born: DRY, woke: DRY, x, z, heaps: [], carry: {}, activity: { kind: 'idle' } })
  w.state.wild.told.wake = Infinity // no animal calls him away
  w.state.body = { ...w.state.body, food: 90, water: 90, warm: 90, health: 95, wet: 0 }
  return w
}
const near = (a: number, b: number, by = 0.002) => assert(Math.abs(a - b) <= by, `${a} is not ${b}`)
const sticks = (n: number): Mix => ({ ridge: { of: 'rope', n: 1, has: 1, need: 1, fit: 1 }, lean: { of: 'stick', n, has: n, need: 10, fit: 1 } })
/** A frame of two hours that he works on for this long. */
function frame(w: World, left: number, hours: number, mix = sticks(10)) {
  const b = thing(w, 'frame', { ...at(8, 8), turn: 0 }, { left, mix, work: 2 }), start = w.now()
  w.state.activity = { kind: 'work', id: b.id, act: 'tie', rate: 1, start, until: start + hours * HOUR }
  return start
}

test('the bar is about the whole thing, and the striped part about this stretch', t => {
  const w = world(t), start = frame(w, 1.5, 1), p = progress(w.state, start + 0.5 * HOUR)!
  assert.equal(doing(w.state), 'Building the frame')
  assert.equal(p.whole, true); near(p.now, 0.5); near(p.then, 0.75)
  assert.equal(p.facts, 'Then it is three quarters done'); assert.match(p.until, /^Until \d\d:\d\d, 10 min$/)
  near(progress(w.state, start)!.now, 0.25)
})
test('it says done only when it gets done, and the world agrees', t => {
  const w = world(t)
  frame(w, 0.8, 0.8)
  assert.deepEqual([progress(w.state, w.now())!.then, progress(w.state, w.now())!.facts], [1, 'Then the frame is done'])
  settle(t, w); assert.equal(w.state.built.at(-1)!.left, 0)
  const start = frame(w, 0.8, 0.77), p = progress(w.state, start)!
  assert.equal(p.facts, 'Then it is almost done'); assert(p.then < 1)
  settle(t, w); near(1 - w.state.built.at(-1)!.left / 2, p.then); assert(w.state.built.at(-1)!.left > 0)
})
test('when the material is not enough, the striped part ends there and the words say what is there', t => {
  const w = world(t), facts = (left: number, hours: number, mix: Mix) => progress(w.state, frame(w, left, hours, mix))!
  const p = facts(2, 1, sticks(5)); near(p.then, 0.5); assert.equal(p.facts, 'Then it is half done: 5 of 10 sticks are in it')
  assert.match(facts(2, 0.2, sticks(1)).facts, /: 1 of 10 sticks is in it$/)
  assert.equal(facts(2, 0.5, sticks(5)).facts, 'Then it is a quarter done', 'this stretch ends before the sticks do')
  // Two kinds, or poles that count for more than one: a number of pieces would not be true.
  assert.equal(facts(2, 1, { ...sticks(5), lean: { of: 'stick', n: 4, has: 5, need: 10, fit: 1, parts: { stick: 3, pole: 1 } } }).facts, 'Then it is half done, because more has to go into it')
  assert.equal(facts(2, 0.8, { ...sticks(5), lean: { of: 'pole', n: 2, has: 4, need: 10, fit: 1 } }).facts, 'Then it is almost half done, because more has to go into it')
})
test('a part of a home has its side, and beams are more than one', t => {
  const w = world(t), says = (what: 'roof' | 'wall' | 'beams' | 'frame', side: 'left' | '') => {
    const b = thing(w, what, { ...at(8, 8), turn: 0 }, { left: 0.5, work: 2, site: 'h1', side, name: what }), start = w.now()
    w.state.activity = { kind: 'work', id: b.id, act: 'tie', rate: 1, start, until: start + 0.5 * HOUR }
    return progress(w.state, start)!.facts
  }
  assert.equal(says('roof', 'left'), 'Then the left half of the roof is done'); assert.equal(says('wall', 'left'), 'Then the left wall is done')
  assert.equal(says('beams', ''), 'Then the beams are done'); assert.equal(says('frame', ''), 'Then the frame is done')
})

test('real work that he begins with too little says the same as what is there when he stops', t => {
  const w = world(t)
  heap(w, { stick: 5, vine: 1 })
  w.making.tries.attempt({ action: 'tie', things: ['5 sticks', '1 vine'], idea: 'a frame for a shelter' } as Try)
  const seen: string[] = []
  for (let i = 0; i < 9; i++) {
    if (w.state.activity.kind !== 'work') { w.state.activity = { kind: 'idle' }; w.making.tries.goOn() }
    const a = w.state.activity as Activity
    if (a.kind !== 'work') break
    const p = progress(w.state, w.now())!; seen.push(p.facts)
    settle(t, w); const b = w.state.built.find(b => b.id === a.id)!; near(1 - b.left / b.work, p.then, 0.006)
  }
  assert(seen.length > 0); assert.match(seen.at(-1)!, /5 of 10 sticks are in it$/); assert(!seen.some(f => / is done$/.test(f)))
})
test('mending, gathering, taking apart and a try have a bar for this act only, and tell nothing of what comes out', t => {
  const w = world(t), start = frame(w, 0, 1), id = w.state.built[0]!.id, all = { start, until: start + HOUR }
  const acts: Activity[] = [{ kind: 'work', id, act: 'tie', rate: 0, mend: true, ...all }, { kind: 'gather', what: 'stick', many: 5, ...all }, { kind: 'apart', id, ...all }, { kind: 'try', act: 'weave', then: { event: 'Made a basket', good: { basket: 1 } }, ...all }]
  for (const a of acts) {
    w.state.activity = a
    const p = progress(w.state, start + HOUR / 4)!
    assert.deepEqual([p.whole, p.now, p.then, p.facts], [false, 0.25, 1, ''], a.kind); assert.match(p.until, /, 15 min$/); assert.doesNotMatch(JSON.stringify(p), /basket/)
  }
  w.state.activity = acts[0]!; assert.equal(doing(w.state), 'Mending the frame')
})
test('under one minute nothing stands there, and also not for what is no work', t => {
  const w = world(t), start = w.now(), it = (ms: number) => { w.state.activity = { kind: 'gather', what: 'stick', many: 1, start, until: start + ms }; return progress(w.state, start) }
  assert.equal(it(59_000), null); assert(it(60_000))
  for (const a of [{ kind: 'idle' }, { kind: 'sleep', start, until: start + HOUR }, { kind: 'rest', start, until: start + HOUR }] as Activity[]) { w.state.activity = a; assert.equal(progress(w.state, start), null) }
})
test('at the end the bar is full and waits a moment for what comes next, and then it goes', t => {
  const w = world(t), start = frame(w, 1, 1), end = start + HOUR
  assert.equal(progress(w.state, end + 2000)!.now, 1); assert.equal(progress(w.state, end + 6000), null)
  // A voice makes him look up: the end is now, and what is done is only what he did.
  w.state.activity = { ...w.state.activity, until: start + HOUR / 2 } as Activity
  near(progress(w.state, start + HOUR / 2 + 1000)!.now, 0.75)
})
test('his clock goes on over midnight', t => {
  const w = world(t); frame(w, 2, 1)
  const start = DRY + (23.5 - hourOf(DRY)) * HOUR
  w.state.activity = { ...w.state.activity, start, until: start + HOUR } as Activity
  assert.equal(progress(w.state, start)!.until, 'Until 00:30, 20 min')
  assert.equal(progress(w.state, start + HOUR - MINUTE)!.until, 'Until 00:30, 1 min')
})
test('a moment of the past counts from that moment, and the window shows none of it in the past or after his death', t => {
  const w = world(t), start = frame(w, 2, 1), then = structuredClone(w.state)
  settle(t, w); t.mock.timers.tick(5 * HOUR)
  near(progress(then, start + HOUR / 2)!.now, 0.25)
  w.state.activity = then.activity
  w.state.died = { at: start + 1000, of: 'hunger' } as unknown as typeof w.state.died; assert.equal(progress(w.state, start + 2000), null)
  assert.match(readFileSync(new URL('../src/web/index.html', import.meta.url), 'utf8'), /\.past #far-on, \.dead #far-on \{ display: none !important \}/)
})
