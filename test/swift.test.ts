/** Good tools and practice make his work go faster: what a tool is like decides, not its name, and he hears only what he lived. */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, test, type TestContext } from 'node:test'
import { at, spot } from './home.ts'
import { quiet } from './quick.ts'
import { isFact } from '../src/server/said.ts'
import { MOST_FRESH, Swift } from '../src/server/swift.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, hourOf, until } from '../src/shared/clock.ts'
import type { Action, Have } from '../src/shared/craft.ts'
import { setGrow, type Grow } from '../src/shared/grow.ts'
import type { Built } from '../src/shared/made.ts'
import type { State } from '../src/shared/state.ts'
import { BARE, MOST_SWIFT, swift, workOf } from '../src/shared/swift.ts'
import { chanceOf } from '../tools/grow-lives.ts'
import { Virtual } from '../tools/virtual.ts'

const T0 = Date.UTC(2026, 10, 2) + until(8, Date.UTC(2026, 10, 2)), HERE = at(0, 0, 3)
const newDir = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-swift-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
afterEach(() => setGrow([]))
const life = (t: TestContext, grow: Grow[] = ['swift']) => { setGrow(grow); const clock = new Virtual(T0), dir = newDir(t), w = new World(dir, clock.now, clock); t.after(() => w.stop()); Object.assign(w.state, HERE, { heading: 0, carry: {}, heaps: [], built: [], activity: { kind: 'idle' } }); return { w, s: w.state, dir, clock } }
const goods = (h: Have) => Object.fromEntries(Object.entries(h).map(([k, n]) => [k, { n, old: 0, wet: 0 }]))
const skilled = (level: number): State['skills'] => ({ building: { level, at: T0, day: 0, times: 0, told: 0 } })
/** A thing that he put together himself. */
const own = (s: State, parts: Have, how: Action = 'tie'): Built => ({ id: 'own1', what: 'own', name: 'hacker', how, x: s.x, z: s.z, turn: 0, craft: 0.5, at: T0, mix: { body: { of: Object.keys(parts)[0]!, n: 3, has: 3, need: 3, fit: 0.7, parts } }, work: 1, left: 0, wear: 0 })
const THICK = { what: 'beams', act: 'cut', stuff: ['pole', 'vine'] } as const, THIN = { what: 'wall', act: 'cut', stuff: ['stick', 'clay'] } as const, EARTH = { what: 'post', act: 'dig', stuff: ['pole'] } as const, TIES = { what: 'door', act: 'hang', stuff: ['bark'] } as const

test('bare paws without practice are as fast as they were, and nothing makes him faster than the most', t => {
  const { s } = life(t), rate = (o: Parameters<typeof swift>[1]) => swift(s, o, T0).rate
  for (const o of [THICK, THIN, EARTH, TIES]) assert.equal(rate(o), 1)
  s.heaps = [{ id: 'h', x: s.x, z: s.z, has: goods({ stone: 9, flint: 9, pole: 9, basket: 1 }) }]; for (const o of [THICK, THIN, EARTH, TIES]) assert.equal(rate(o), 1, 'stones and wood are no tools')
  let last = 1; const gains = [0.1, 0.3, 0.5, 0.7, 0.9].map(l => { s.skills = skilled(l); const now = rate(TIES), gain = now - last; last = now; return gain }); assert(gains.every((g, i) => g > 0 && (!i || g < gains[i - 1]!)), 'more practice helps, and less each time')
  s.skills = skilled(1); s.carry = goods({ 'stone axe': 1, 'digging stick': 1, 'old knife': 1 }); for (const o of [THICK, THIN, EARTH, TIES]) assert(rate(o) <= MOST_SWIFT)
  assert.equal(rate(THICK), MOST_SWIFT)
})

test('what the tool is like decides: the edge for wood, the point for the ground, and it must be near him', t => {
  const { s } = life(t), has = (h: Have, o: Parameters<typeof swift>[1]) => { s.carry = goods(h); return swift(s, o, T0) }
  assert(has({ 'stone axe': 1 }, THICK).rate > has({ 'sharp stone': 1 }, THICK).rate); assert(has({ 'sharp stone': 1 }, THICK).rate > 1 / BARE, 'never slower than it was')
  assert(has({ 'stone axe': 1 }, THICK).rate > has({ 'stone axe': 1 }, THIN).rate); assert.equal(has({ 'stone axe': 1 }, TIES).rate, 1); assert.equal(has({ 'stone axe': 1 }, { ...THICK, stuff: ['flat stone'] }).rate, 1)
  assert(has({ 'digging stick': 1 }, EARTH).rate > has({ 'stone axe': 1 }, EARTH).rate); assert.equal(has({ 'digging stick': 1 }, THICK).rate, 1)
  assert.equal(has({ 'stone axe': 1, 'sharp stone': 1 }, THICK).by, 'stone axe')
  s.carry = {}; const lie = (dx: number) => { s.heaps = [{ id: 'h', x: s.x + dx, z: s.z, has: goods({ 'stone axe': 1 }) }]; return swift(s, THICK, T0).rate }
  assert(lie(2) > 3); assert.equal(lie(8), 1)
})

test('a tool that he invented helps like a known one of the same kind', t => {
  const { s } = life(t); s.carry = goods({ 'stone axe': 1 }); const axe = swift(s, THICK, T0), axeDigs = swift(s, EARTH, T0).rate; s.carry = {}
  s.built = [own(s, { stick: 1, 'sharp stone': 1, vine: 1 })]; const mine = swift(s, THICK, T0); assert.equal(mine.rate, axe.rate); assert.deepEqual([mine.by, mine.own, mine.tool], ['hacker', 'own1', undefined]); assert.equal(swift(s, EARTH, T0).rate, axeDigs)
  s.built = [own(s, { pole: 1, 'sharp stone': 1, vine: 1 })]; assert(swift(s, EARTH, T0).rate > axeDigs, 'a long one reaches deeper')
  s.built = [own(s, { stick: 3, vine: 1 })]; assert.equal(swift(s, THICK, T0).rate, 1); assert.equal(swift(s, EARTH, T0).rate, 1)
})

test('what stands in the earth or is too heavy to lift is no tool, and the work beside it does not wear it', t => {
  const { w, s } = life(t), rate = () => swift(s, THICK, T0).rate, parts = { stick: 1, 'sharp stone': 1, vine: 1 }
  s.built = [own(s, parts)]; assert(rate() > 1)
  for (const b of [own(s, parts, 'plant'), own(s, parts, 'dig'), own(s, { ...parts, log: 2 })]) { s.built = [b]; assert.equal(rate(), 1, b.how) }
  s.built = [own(s, parts, 'plant')]; s.carry = goods({ pole: 3 }); w.making.tries.attempt({ action: 'tie', things: ['3 poles'], idea: 'beams of the house' }); assert.equal(s.built.find(b => b.id === 'own1')?.wear, 0)
})

test('the main stuff of a part says what wood it is, so a few poles between sticks give no other speed', t => {
  const { s } = life(t); s.carry = goods({ 'stone axe': 1 })
  const roof = (parts: Have) => workOf('roof', { rafters: { of: 'stick', n: 8, has: 4, need: 4, fit: 1, parts } })
  assert.equal(swift(s, roof({ stick: 6, pole: 2 }), T0).rate, swift(s, roof({ stick: 8 }), T0).rate)
})

test('he hears of a tool only when it does what the words say, and of faster work with no cause that he did not see', t => {
  const { s, dir } = life(t), p = new Swift({ dir, body: undefined as never })
  const says = (tools: Have, what: 'post' | 'beams', id: string, rate = 1) => {
    s.carry = goods(tools); s.built = [{ ...own(s, {}), id, what, name: what, mix: { long: { of: 'pole', n: 4, has: 4, need: 4, fit: 1 } } }]
    s.activity = { kind: 'work', id, act: 'dig', rate, start: T0 - HOUR, until: T0 + HOUR }; p.pulse(s, T0); const all = p.tell(s, T0); p.told(all.map(f => f.key), T0); return all.map(f => f.text)
  }
  assert.deepEqual(says({ 'stone axe': 1 }, 'post', 'a'), [], 'an axe helps a little in the ground, and it does not go deep')
  assert.deepEqual(says({ 'digging stick': 1 }, 'post', 'a'), ['The digging stick goes deep into the ground, and the earth comes loose in large pieces.'])
  assert.deepEqual(says({ 'sharp stone': 1 }, 'beams', 'b'), ['The sharp stone goes through the wood in a few strokes.'])
  assert.deepEqual(says({}, 'post', 'c', 2), ['The work on the post went faster than the work on an earlier one.'])
})

test('a broken file of its own does not stop his world', t => {
  const { s, dir } = life(t), file = join(dir, 'swift.json')
  for (const text of ['{"v":1,"fir', 'null', '{"v":1,"first":null,"fresh":7}']) { writeFileSync(file, text); const p = new Swift({ dir, body: undefined as never }); assert.deepEqual(p.tell(s, T0), []); p.held(DAY); p.wentBack(T0, DAY); p.told(['x'], T0) }
})

/** Builds a whole house with all material beside him, by day and with a full belly, and counts the hours of his work. */
async function builds(t: TestContext, tools: Have, skills: State['skills'] = {}) {
  const { w, clock } = life(t); w.state.skills = skills; const tr = w.making.tries, heard: string[] = []; let hours = 0, first = 0
  const [x, z] = spot(0, 0, 4)
  const step = async (says: () => string) => {
    const go = clock.now() + (hourOf(clock.now()) > 17 || hourOf(clock.now()) < 7 ? until(7.5, clock.now()) : 0); await clock.run(go)
    const s = w.state
    Object.assign(s, { x, z, heading: 0, activity: { kind: 'idle' }, relieved: clock.now(), washed: clock.now() }); Object.assign(s.body, { food: 90, water: 90, warm: 90, health: 100, sleep: 90, calm: 90, hurt: 0 })
    s.carry = goods(tools); s.heaps = [{ id: 'h', x: x + 0.3, z, has: goods({ pole: 20, stick: 40, vine: 12, reed: 30, clay: 12, bark: 12 }) }]
    const answer = says(), a = w.state.activity; assert.equal(a.kind, 'work', answer)
    if (a.kind === 'work') { const long = (a.until - a.start) / HOUR; hours += long; first ||= a.rate; }
    await clock.run((a as { until: number }).until + 1000)
    heard.push(...w.grown.parts.flatMap(p => p.tell(w.state, clock.now()).map(f => f.text)))
  }
  const part = async (what: string, side: string, action: string, things: string[]) => {
    const of = () => w.state.built.find(b => b.what === what && (b.side ?? '') === side)
    await step(() => tr.attempt({ action, things, idea: `${side} ${what} of the house`.trim(), ...(side && { where: side }) }))
    for (let i = 0; of()!.left > 0; i++) { assert(i < 20); await step(() => tr.goOn(of()!.side ? `${side} ${what}` : what)) }
  }
  for (const c of ['front left', 'front right', 'back right', 'back left']) await part('post', c, 'dig', ['1 pole'])
  await part('beams', '', 'tie', ['4 poles', '4 vines'])
  for (const c of ['left', 'right']) await part('roof', c, 'spread', ['4 poles', '12 reeds'])
  for (const c of ['back', 'left', 'right', 'front']) await part('wall', c, 'weave', ['14 sticks', '5 clay'])
  await part('floor', '', 'spread', ['12 poles']); await part('door', '', 'hang', ['3 bark', '2 vines'])
  return { hours, first, heard: [...new Set(heard)], s: w.state }
}

test('one life with tools builds a whole house in at most 25 hours of work, one with bare paws in 60 or more', async t => {
  t.mock.method(Math, 'random', chanceOf(5))
  const with_ = await builds(t, { 'stone axe': 1, 'digging stick': 1 }, skilled(0.2)), bare = await builds(t, {}) // so much practice he has after his shelter and his bed
  t.diagnostic(`with tools ${with_.hours.toFixed(1)}, bare ${bare.hours.toFixed(1)}`)
  assert(with_.hours <= 25, `${with_.hours}`); assert(bare.hours >= 60, `${bare.hours}`)
  assert(Math.abs(bare.first - BARE) < 0.1, 'the first work of bare paws is as slow as it was')
  assert(with_.s.used['stone axe']! > 0 && with_.s.used['digging stick']! > 0, 'they wear by the work')
  for (const text of [...with_.heard, ...bare.heard]) assert(isFact(text), text)
  assert(with_.heard.includes('The stone axe goes through the wood in a few strokes.'), with_.heard.join(' ')); assert(with_.heard.some(h => /^The digging stick goes deep/.test(h)))
  assert(!bare.heard.some(h => /axe|stick goes/.test(h)))
})

test('a begun work keeps its rate until he goes on, and an own tool wears and comes to pieces', async t => {
  const { w, clock } = life(t), [x, z] = spot(0, 0, 4); let s = w.state; Object.assign(s, { x, z, carry: goods({ pole: 3 }) })
  Object.assign(s, { relieved: T0, washed: T0 }); Object.assign(s.body, { food: 90, water: 90, warm: 90, sleep: 90, calm: 90 })
  w.making.tries.attempt({ action: 'dig', things: ['1 pole'], idea: 'front left post of the house' }); const a = s.activity; assert(a.kind === 'work'); const { rate } = a
  s.carry = goods({ 'digging stick': 1 }); await clock.run(clock.now() + 20_000); s = w.state; assert.equal(s.activity.kind === 'work' && s.activity.rate, rate); await clock.run(a.until + 1000); s = w.state
  w.making.tries.goOn('post'); assert(s.activity.kind === 'work' && s.activity.rate > 2 * rate); await clock.run(s.activity.until + 1000); s = w.state
  s.built = [...s.built, { ...own(s, { stick: 1, 'sharp stone': 1, vine: 1 }), wear: 0.1 }]; w.making.tries.own.wears('own1', 0.05); assert(s.built.find(b => b.id === 'own1')!.wear > 0.1)
  w.making.tries.own.wears('own1', 5); assert(!s.built.some(b => b.id === 'own1')); assert(s.news.some(n => /hacker comes to pieces/.test(n)))
})

test('off is nothing, its file has caps and keeps what it does not know, and a pulse costs nothing', t => {
  const off = life(t, ['drive']); off.w.changed('Sang'); assert.equal(off.w.grown.parts.length, 0); assert(!existsSync(join(off.dir, 'swift.json')))
  const { w, s, dir } = life(t); w.changed('Sang'); w.save(); assert(!existsSync(join(dir, 'swift.json')), 'no file before the first work')
  const file = join(dir, 'swift.json'); writeFileSync(file, JSON.stringify({ v: 1, more: 7 }))
  const p = new Swift({ dir, body: undefined as never }), b = (what: string, i: number): Built => ({ ...own(s, {}), id: `b${i}`, what: what as Built['what'], name: what, mix: { long: { of: 'pole', n: 4, has: 4, need: 4, fit: 1 } } })
  s.carry = goods({ 'stone axe': 1, 'digging stick': 1 })
  const works = ['beams', 'floor', 'roof', 'bridge', 'post', 'latrine', 'table', 'bench']
  for (let i = 0; i < 40; i++) { s.built = [b(works[i % 8]!, i)]; s.activity = { kind: 'work', id: `b${i}`, act: 'cut', rate: 1 + i, start: T0 - HOUR, until: T0 + HOUR }; p.pulse(s, T0) }
  const all = p.tell(s, T0); assert(all.length > 2 && all.length <= MOST_FRESH); for (const f of all) assert(isFact(f.text), f.text)
  assert(all.some(f => /^The work on the \w+ went faster than the work on an earlier one\.$/.test(f.text)), all.map(f => f.text).join(' '))
  assert.equal(p.tell(s, T0 + DAY).length, 0, 'after a day he does not think of it'); p.held(DAY); assert.equal(p.tell(s, T0 + DAY).length, all.length); p.wentBack(T0, DAY); assert.equal(p.tell(s, T0).length, all.length)
  p.told(all.map(f => f.key), T0); assert.deepEqual(p.tell(s, T0), []); w.save(); assert.equal(JSON.parse(readFileSync(file, 'utf8')).more, 7)
  const ms = quiet(() => { for (let i = 0; i < 1000; i++) { s.activity = { ...s.activity } as State['activity']; p.pulse(s, T0) } }); assert(ms < 200, `1000 pulses took ${ms} ms`)
})
