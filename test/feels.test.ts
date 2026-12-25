/** He notices when he walks in a circle, and he feels how it is to sleep and to be in his home. */
import { heap, house, LAND, NATURE, settle, shelter, spot, thing } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { fill, form } from '../src/shared/craft.ts'
import { mayReachHim, setGrow } from '../src/shared/grow.ts'
import { outOf, type Built, type Home } from '../src/shared/made.ts'
import { degreesAt, rainAt, wind } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import { stringsOf } from './texts.ts'

const BORN = Date.UTC(2027, 3, 1), life = { born: BORN, away: 0 }
const CIRCLE = /(many times today|again and again|once more\.)/i, YET = /(not grown yet|hangs? (on|there).* yet|in it yet|no berries yet|no seeds yet)/
/** A life on its fifth day, in spring. */
function world(t: TestContext, now = BORN + 4 * DAY + 9 * HOUR, grow = true) {
  setGrow(grow ? ['drive'] : []); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now })
  const dir = mkdtempSync(join(tmpdir(), 'ai-feels-')), w = new World(dir); t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  Object.assign(w.state, { born: BORN, woke: now, items: [] }); w.state.seen = allSeen(); w.describe()
  return { w, dir }
}
const well = (w: World) => { const s = w.state, now = w.now(); s.body = { ...s.body, at: now, food: 80, water: 80, warm: 70, health: 90, wet: 0, fear: 0, sick: 0 }; Object.assign(s, { relieved: now, washed: now }) }
const lines = (w: World) => w.describe().split('\n'), circles = (all: string[]) => all.filter(l => CIRCLE.test(l))
const TREE = NATURE.find(p => p.name === 'great tree') ?? (() => { throw new Error('no great tree') })()
/** One round of his day 5: to the tree, a look, some metres, and a try for nuts or berries. */
function round(t: TestContext, w: World, back = true): string[] {
  const does = (f: () => string) => { well(w); const r = f(); settle(t, w); return r }
  does(() => w.walkTo('great tree')); const told = lines(w)
  w.lookAt('tree'); does(() => w.making.tries.gather('nuts or berries')); told.push(...lines(w))
  if (back) { does(() => w.walk(150, 12)); told.push(...lines(w)); t.mock.timers.tick(10 * 60_000) }
  return told
}

test('a day like his day 5: he hears of the circle after three visits with nothing, at most two times in the day, and in other words', t => {
  const { w } = world(t), heard: [number, string][] = []
  for (let i = 1; i <= 17; i++) for (const l of circles(round(t, w))) heard.push([i, l])
  assert.equal(heard.length, 2, heard.join('\n')); assert(heard[0]![0] >= 4 && heard[0]![0] <= 5, `${heard[0]![0]}`); // a visit on which he saw a duck does not count
   assert.notEqual(heard[0]![1], heard[1]![1])
  assert.match(heard[0]![1], /great tree.*no nuts or berries.*(The nuts on this tree|No nuts hang|There are no nuts)/); for (const [, l] of heard) assert(mayReachHim(l), l)
})

test('each sentence can reach him: no number, no advice', () => {
  const all = stringsOf(readFileSync(join(import.meta.dirname, '..', 'src/server/feels.ts'), 'utf8')).filter(t => / .*\.$/.test(t)); assert(all.length > 35)
  for (const t of all) { const says = t.replace(/^…/, 'Thing').replaceAll('…', 'thing'); assert(mayReachHim(says), t); assert.doesNotMatch(says, /\b(could|should|must|maybe|perhaps|need|better|try)\b/i) }
})

test('with the switch off he hears nothing of it, and no file is written', t => {
  const { w, dir } = world(t, undefined, false); for (let i = 0; i < 6; i++) assert.deepEqual(circles(round(t, w)), [])
  assert.throws(() => readFileSync(join(dir, 'feels.json')))
})

test('what comes of a place ends the row: he took something, he made something, or somebody spoke to him', t => {
  const { w } = world(t)
  const calm = (what: () => void) => { for (let i = 0; i < 3; i++) assert.deepEqual(circles(round(t, w, i < 2)), []); what(); w.walk(180, 12); settle(t, w) }
  calm(() => { heap(w, { stick: 2 }); w.making.tries.gather('stick'); settle(t, w); w.state.carry = {} })
  calm(() => { w.hear('Hello', 'Bo'); w.describe(); w.state.unheard = [] }); calm(() => w.changed('Made a rope'))
  assert.deepEqual(circles(round(t, w)), [])
})

test('he took sticks there on this day, so nobody says that he found none, or that nothing was new there', t => {
  const { w } = world(t), go = () => { well(w); w.walkTo('great tree'); settle(t, w); const l = circles(lines(w)); w.walk(180, 12); settle(t, w); return l }, heard: string[] = []
  well(w); w.walkTo('great tree'); settle(t, w); w.making.tries.gather('nuts or sticks'); heap(w, { stick: 2 }); w.making.tries.gather('stick'); settle(t, w); w.state.carry = {}; w.walk(180, 12); settle(t, w)
  for (let i = 0; i < 12; i++) heard.push(...go())
  assert(heard.length); for (const l of heard) { assert.doesNotMatch(l, /found no|there were none|nothing there was new|since you first/, l); assert(mayReachHim(l), l) }
})

test('not for his home and what stands by it, not for water that he drinks, and to and fro over a few steps is one visit', t => {
  const { w } = world(t); for (let i = 0; i < 7; i++) { round(t, w, false); w.walk(180, 1.5); settle(t, w); assert.deepEqual(circles(lines(w)), [], `${i}`) }
  const wet = NATURE.find(p => ['pool', 'lake', 'river'].includes(p.name))!, go = (name: string) => { well(w); w.walkTo(name); settle(t, w); return circles(lines(w)) }
  go(wet.name); w.drink(); settle(t, w); for (let i = 0; i < 6; i++) { w.walk(180, 9); settle(t, w); assert.deepEqual(go(wet.name), []) }
  thing(w, 'bench', { x: TREE.at[0] + 3, z: TREE.at[1] + 3, turn: 0 }); Object.assign(w.state, { x: LAND.at[0], z: LAND.at[1] })
  t.mock.timers.tick(DAY); for (let i = 0; i < 6; i++) { w.walk(180, 9); settle(t, w); assert.deepEqual(go('great tree'), []) }
})

test('it stays after a new start of the program, and the next day counts from the beginning', t => {
  const { w, dir } = world(t); for (let i = 0; i < 3; i++) round(t, w)
  w.save(); w.stop(); const again = new World(dir); t.after(() => again.stop()); again.describe()
  assert.equal([...circles(round(t, again)), ...circles(round(t, again))].length, 1)
  t.mock.timers.tick(DAY); again.describe(); for (let i = 0; i < 3; i++) assert.deepEqual(circles(round(t, again)), [])
})

test('when he comes to a tree or bushes before their time he sees it, once in a day and in other words the next day', t => {
  const { w } = world(t), said: string[] = []
  for (let d = 0; d < 3; d++) { const day: string[] = []; for (let i = 0; i < 3; i++) { well(w); w.walkTo('great tree'); settle(t, w); day.push(...lines(w).filter(l => YET.test(l) && !CIRCLE.test(l))); w.walk(180, 14); settle(t, w) } assert.equal(day.length, 1, `${d}: ${day.join()}`); said.push(...day); t.mock.timers.tick(DAY - (w.now() - BORN) % DAY + 4 * HOUR); Object.assign(w.state, { activity: { kind: 'idle' }, woke: w.now(), died: null }); well(w); w.describe() }
  assert.equal(new Set(said).size, 3); for (const l of said) assert(mayReachHim(l), l)
})

// ---- his home

/** The first night in which it is so. */
const night = (is: (from: number) => boolean, from = 3) => { for (let d = from; d < 40; d++) { const at = BORN + d * DAY + until(22, BORN); if (is(at)) return at } throw new Error('no such night') }
const over = (at: number, f: (t: number) => number) => Array.from({ length: 8 }, (_, i) => f(at + i * HOUR)), coldest = (at: number) => Math.min(...over(at, t => degreesAt(t, life))), rains = (at: number) => Math.max(...over(at - 3 * HOUR, t => rainAt(t, life)), ...over(at + 4 * HOUR, t => rainAt(t, life))), blows = (at: number) => Math.max(...over(at, t => wind(t, life)), ...over(at + 3 * HOUR, t => wind(t, life)))
const COLD = night(at => coldest(at) < 9 && rains(at) < 0.05 && blows(at) < 0.55), WINDY = night(at => coldest(at) < 9 && blows(at) > 0.9), WARM = night(at => coldest(at) > 11.3 && rains(at) < 0.25 && blows(at) < 0.5, 12)
const into = (w: World, h: Home) => { const [x, z] = outOf(h, 0, -0.3); Object.assign(w.state, { x, z }) }
/** He sleeps until the morning, and hears what is said then. */
function sleeps(t: TestContext, w: World): string[] { well(w); w.state.woke = w.now() - 15 * HOUR; w.sleep(); assert.equal(w.state.activity.kind, 'sleep'); for (let i = 0; i < 60 && w.state.activity.kind === 'sleep'; i++) { t.mock.timers.tick(HOUR / 4); w.state.body.warm = 70 } return lines(w) }
const GROUND = /(ground under you was cold|bare ground, and your legs|cold of the ground came up|hard ground was under)/, OUTSIDE = /(lies|stands) outside/, WIND = /(wind came in|Cold air moved|felt the wind|wind comes in)/, GOOD = /(You lay soft|night was cold, and you are warm|fur is dry|stayed outside|dry in here)/
const mat = (w: World, h: Home, u: number, v: number): Built => { const [x, z] = outOf(h, u, v); return thing(w, 'bed of leaves', { x, z, turn: 0 }, { name: 'mat of long grass' }) }

test('he slept on the bare ground in a cold night: he feels it, and on another day he sees where his mat is', t => {
  const { w } = world(t, COLD), h = shelter(w); into(w, h); mat(w, h, 0, 24)
  const first = sleeps(t, w); assert.equal(first.filter(l => GROUND.test(l) || OUTSIDE.test(l)).length, 1, first.join('\n'))
  assert(w.grown.feels); const all = [...first]
  for (let d = 1; d < 3; d++) { t.mock.timers.tick(COLD + d * DAY - w.now()); into(w, h); const now = sleeps(t, w); assert(now.filter(l => GROUND.test(l) || OUTSIDE.test(l) || WIND.test(l)).length < 2); all.push(...now) }
  assert(all.some(l => GROUND.test(l)) && all.some(l => /^Your mat of long grass .*outside/.test(l) || /mat of long grass\. It lies outside/.test(l)), all.join('\n'))
})

test('never when it is not true: a warm night, a mat under him, no wind, and a mat that lies in there', t => {
  const { w } = world(t, WARM), h = shelter(w); into(w, h); mat(w, h, 0, -0.3)
  w.state.built.at(-1)!.held = true; for (const l of sleeps(t, w)) assert.doesNotMatch(l, GROUND)
  t.mock.timers.reset(); const b = world(t, COLD), g = shelter(b.w); mat(b.w, g, 0, -0.3); into(b.w, g)
  const says = sleeps(t, b.w); for (const l of says) { assert.doesNotMatch(l, GROUND); assert.doesNotMatch(l, OUTSIDE); assert.doesNotMatch(l, WIND) }
  assert.equal(says.filter(l => GOOD.test(l)).length, 1, 'nothing lacks, so he feels that it is good'); assert(b.w.state.events.some(e => /^Went to sleep on the mat/.test(e.text)))
})

test('on a mat that is not done he did not sleep on the bare ground', t => {
  const { w } = world(t, COLD), h = shelter(w); const m = mat(w, h, 0, -0.3); m.left = m.work / 10; w.state.built = [...w.state.built]; into(w, h)
  for (let d = 0; d < 3; d++) { t.mock.timers.tick(COLD + d * DAY - w.now()); into(w, h); for (const l of sleeps(t, w)) { assert.doesNotMatch(l, GROUND); assert.doesNotMatch(l, OUTSIDE) } }
  assert(w.state.events.some(e => /^Went to sleep on the mat/.test(e.text)))
})

test('the wind comes in at the open side of a shelter, and a house with walls holds it back', t => {
  const { w } = world(t, WINDY), h = shelter(w); mat(w, h, 0, -0.3); into(w, h); assert(sleeps(t, w).some(l => WIND.test(l) && /open side/.test(l)))
  t.mock.timers.reset(); const b = world(t, WINDY), g = house(b.w); into(b.w, g); assert(!sleeps(t, b.w).some(l => WIND.test(l)))
})

test('a good home feels good: it rains, and he comes in where it is dry', t => {
  const wet = Array.from({ length: 200 }, (_, i) => BORN + 3 * DAY + i * HOUR).find(at => rainAt(at, life) > 0.5 && rainAt(at + HOUR / 2, life) > 0.5 && wind(at, life) < 0.6)!
  const { w } = world(t, wet), h = shelter(w), f = w.grown.feels!; mat(w, h, 0, -0.3); well(w); into(w, h)
  w.state.built = w.state.built.map(b => (b.what === 'cover' ? { ...b, craft: 1, mix: fill(form('cover'), { reed: 12 }).mix } : b)) // reeds let nothing through
  f.walked(w.state, w.now(), 20, spot(20, 0)); assert.deepEqual(f.tell(w.state, w.now()), ['It is dry in here, and the rain runs down outside.']); assert(f.same.has('rain on the roof'))
  w.state.built = w.state.built.map(b => (b.what === 'cover' ? { ...b, wear: 0.6 } : b)); assert.match(f.tell(w.state, w.now())[0]!, /rain comes in through the roof|wind/)
})

test('he comes home: once in a day, and not when he was there all the time', t => {
  const { w } = world(t, COLD - 10 * HOUR), h = shelter(w); mat(w, h, 0, 24); w.changed('Fell asleep on the floor')
  const [x, z] = spot(20, 0); Object.assign(w.state, { x, z }); w.describe()
  const home = () => { well(w); w.walkTo('shelter'); settle(t, w); return lines(w).filter(l => OUTSIDE.test(l)) }
  assert.equal(home().length, 1); w.walk(0, 12); settle(t, w); assert.equal(home().length, 0)
})

test('what the world says already in the same thought is not said once more', t => {
  const { w } = world(t, COLD), h = shelter(w); t.mock.timers.tick(8 * HOUR); into(w, h); const f = w.grown.feels!, s = w.state
  f.woke(s, w.now() - 7 * HOUR, w.now(), false); assert.deepEqual(f.tell(s, w.now(), 'You lay on the bare floor, and the cold came up from it.').filter(l => GROUND.test(l)), [])
  const says = f.tell(s, w.now()); assert.match(says[0]!, GROUND); assert(f.same.has('hard ground')); assert.deepEqual(f.tell(s, w.now()), says, 'it stays until it has reached him'); f.told(); assert.deepEqual(f.tell(s, w.now()), []); assert.equal(f.same.size, 0)
})
