/** The hand of the owner: what it does, what he sees of it, that it can be taken back, that it never harms him, and that no visitor has it. */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { build } from 'esbuild'
import { admin } from '../src/server/admin.ts'
import { A_DAY, GIFTS, Hand, LASTS, MOST_WAIT, UNDO, type Ask } from '../src/server/hand.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { list } from '../src/server/revisions.ts'
import { openWindow, outside } from '../src/server/window.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, MINUTE } from '../src/shared/clock.ts'
import { fromBeside, HAND_MARKS, isStrange } from '../src/shared/hand.ts'
import { findPath, ground } from '../src/shared/land.ts'
import { outOf, walkable } from '../src/shared/made.ts'
import { degreesAt, mist, rainAt, rainbow, snowfall, wind, yearAt } from '../src/shared/seasons.ts'
import { live, roundAt, type State, type View } from '../src/shared/state.ts'
import { visible } from '../src/shared/visible.ts'
import { Virtual } from '../tools/virtual.ts'
import { at, fire, house, LAND, shelter, thing } from './home.ts'

const START = Date.UTC(2027, 0, 1) + 10 * HOUR
const dry = (() => { let t = START; while ([0, 1, 2, 3, 4, 5].some(h => rainAt(t + h * HOUR, { born: START }) > 0)) t += DAY; return t })()
/** What nobody may ever tell him. */
const NEVER = /\b(hand|admin|owner|angel|game|program|somebody|someone|took|stole)\b/i

function life(t: TestContext, from = dry) {
  const dir = mkdtempSync(join(tmpdir(), 'ai-hand-')), clock = new Virtual(from), w = new World(dir, clock.now, clock), journal = new Journal(dir), copies: number[] = []
  Object.assign(w.state, { born: from - 3 * DAY, events: [{ at: from - DAY, text: 'Built a shelter' }], heading: 0, items: [], woke: from - HOUR, relieved: from, washed: from })
  Object.assign(w.state.body, { food: 80, water: 80, warm: 80, health: 90 })
  w.state.wild.next = from + 100 * DAY // nothing else arrives
  const hand = new Hand({ world: w, journal, dir, second: () => copies.push(1) })
  t.after(() => { hand.stop(); w.stop() })
  return { dir, clock, w, s: () => w.state, hand, journal, copies, did: (a: Ask) => { const r = hand.act(a); assert('done' in r, JSON.stringify(r)); return r.done } }
}
type Life = ReturnType<typeof life>
/** He stands here and looks this way. */
const stand = (l: Life, x: number, z: number, heading = 0) => Object.assign(l.s(), { x, z, heading, activity: { kind: 'idle' }, woke: l.clock.now() - HOUR, relieved: l.clock.now() })
const facts = (l: Life) => l.s().events.map(e => e.text).filter(isStrange)
const table = (l: Life, dx = 25, dz = 0) => { const p = at(dx, dz, 1.6); return thing(l.w, 'table', { ...p, turn: 0 }) }
const see = async (l: Life, p: { x: number; z: number }) => { stand(l, p.x + 1.8, p.z, -Math.PI / 2); await l.clock.run(l.clock.now() + 25_000) }

test('a thing is taken into the pocket: he sees only that it is gone, when he comes there, and it is a strong memory', async t => {
  const l = life(t), b = table(l)
  assert.match(l.did({ act: 'take', of: `built:${b.id}` }), /^Took the table/)
  assert(!l.s().built.length); assert.equal(l.hand.show().pocket.length, 1)
  await l.clock.run(l.clock.now() + MINUTE)
  assert.deepEqual(facts(l), [], 'from far away he does not know it')
  assert.match(l.w.walkTo('table'), /table/i)
  await see(l, b)
  assert.deepEqual(facts(l), ['Your table is not where it stood. You made it with your own paws.'])
  const told = l.w.describe()
  assert.match(told, /Your table is not where it stood/); assert.doesNotMatch(told, NEVER)
  assert.doesNotMatch(l.w.describe(), /is not where it stood/, 'he is told once')
  assert(HAND_MARKS.find(([r]) => r.test(facts(l)[0]!))![1] >= 0.8)
  stand(l, ...LAND.at)
  l.did({ act: 'back', what: b.id, x: b.x, z: b.z })
  assert.equal(l.s().built[0]!.what, 'table'); assert.equal(l.hand.show().pocket.length, 0)
})

test('what goes and comes does so only when he does not look', async t => {
  const l = life(t), b = table(l)
  stand(l, b.x - 5, b.z, Math.PI / 2)
  assert('waits' in l.hand.act({ act: 'take', of: `built:${b.id}` }))
  await l.clock.run(l.clock.now() + 30_000)
  assert.equal(l.s().built.length, 1)
  l.s().heading = -Math.PI / 2
  await l.clock.run(l.clock.now() + 15_000)
  assert.equal(l.s().built.length, 0)
})

/** He stands at a table and looks past it at some places in front of him. Then he turns away, and all that waited has its time. */
const watches = (l: Life) => { stand(l, ...LAND.at, 0); return Array.from({ length: 14 }, (_, i) => ({ x: LAND.at[0]! + (i % 5) - 2, z: LAND.at[1]! + 4 + Math.floor(i / 5) * 1.5 })) }
const turns = async (l: Life) => { l.s().heading = Math.PI; await l.clock.run(l.clock.now() + 15_000) }
const waits = (l: Life, a: Ask) => { const r = l.hand.act(a); assert('waits' in r, JSON.stringify(r)) }

test('all that waits happens: the same thing at more places, letters, things from the pocket, and each can be taken back', async t => {
  const l = life(t), to = watches(l), put = (i: number, o: Partial<Ask> = {}): Ask => ({ act: 'put', what: 'stick', n: 3, ...to[i]!, ...o })
  waits(l, put(0)); waits(l, put(1)); waits(l, put(1)); assert.deepEqual(l.hand.show().waits, ['Put here: 3 sticks', 'Put here: 3 sticks'], 'an exact repeat is one')
  waits(l, put(1, { n: 2 }))
  assert('ask' in l.hand.act(put(2, { what: 'note', words: 'One.' })), 'what waits counts as strange already')
  waits(l, put(2, { what: 'note', words: 'One.', sure: true })); waits(l, put(2, { what: 'note', words: 'Two.', sure: true })); waits(l, put(2, { gift: true, sure: true }))
  assert.equal(l.hand.show().waits.length, 6); assert.equal(l.s().heaps.length, 0)
  await turns(l)
  assert.deepEqual(l.hand.show().waits, []); assert.deepEqual(l.s().heaps.map(h => h.has.stick!.n), [3, 3, 2]); assert.equal(new Set(l.s().heaps.map(h => h.id)).size, 3)
  assert.deepEqual(Object.values(l.s().wild.read!).map(r => r.text).sort(), ['One.', 'Two.']); assert.equal(l.s().items.filter(i => i.id.startsWith('gift')).length, 1)
  const deeds = l.hand.show().log; assert.equal(deeds.length, 6); assert(deeds.every(d => d.undo && d.strange))
  for (const d of deeds.toReversed()) assert.match(l.did({ act: 'undo', n: d.id }), /^Taken back/)
  assert.deepEqual([l.s().heaps.length, l.s().items.length], [0, 0])
})

test('two things from the pocket wait, and one of them cannot wait for two places', async t => {
  const l = life(t), a = table(l), b = table(l, 25, 6); stand(l, ...LAND.at, 0)
  l.did({ act: 'take', of: `built:${a.id}` }); l.did({ act: 'take', of: `built:${b.id}` })
  const to = watches(l), back = (what: string, i: number): Ask => ({ act: 'back', what, ...to[i]!, sure: true })
  waits(l, back(a.id, 0)); waits(l, back(b.id, 13))
  assert.throws(() => l.hand.act(back(a.id, 4)), /waits already/); assert.equal(l.hand.show().waits.length, 2)
  await turns(l)
  assert.deepEqual([l.s().built.length, l.hand.show().pocket.length], [2, 0])
  const [y, x] = l.hand.show().log; l.did({ act: 'undo', n: x!.id }); l.did({ act: 'undo', n: y!.id }); assert.deepEqual([l.s().built.length, l.hand.show().pocket.length], [0, 2])
})

test('what waits is still there after a start of the program: with its own end, a new look at the thing, and never two times', async t => {
  const l = life(t), [x, z] = LAND.at, b = table(l, 0, 12), put = (i: number): Ask => ({ act: 'put', what: 'stick', n: 3, x: x + i * 1.5, z: z + 8 })
  const again = () => { l.hand.stop(); l.w.stop(); const w = new World(l.dir, l.clock.now, l.clock), hand = new Hand({ world: w, journal: l.journal, dir: l.dir }); t.after(() => { hand.stop(); w.stop() }); return Object.assign(l, { w, hand, s: () => w.state }) }
  stand(l, x, z, 0); waits(l, put(0)); waits(l, { act: 'take', of: `built:${b.id}`, sure: true })
  const list = l.hand.show().waits; assert.equal(list.length, 2)
  again(); assert.deepEqual(l.hand.show().waits, list); assert(!outside({ now: 0, name: '', cost: null, state: l.s() } as View).state.hand)
  // He took the table apart before he looked away. And while his world waits, the hand waits too.
  l.s().built = []; l.s().waits = { why: 'off', since: l.clock.now() }; stand(l, x, z, Math.PI); await l.clock.run(l.clock.now() + 60_000)
  assert.deepEqual(l.hand.show().waits, list); l.s().waits = null; stand(l, x, z, Math.PI); await l.clock.run(l.clock.now() + 60_000)
  assert.deepEqual(l.hand.show().waits, []); assert.deepEqual(l.s().heaps.map(h => h.has.stick!.n), [3])
  assert([...l.journal.back()].some(j => /could not do this: .*table.*not there any more/.test(j.text ?? '')))
  again(); stand(l, x, z, Math.PI); await l.clock.run(l.clock.now() + 60_000); assert.equal(l.s().heaps.length, 1, 'only once')
  // Off for longer than it could wait.
  stand(l, x, z, 0); waits(l, put(2)); l.hand.stop(); l.w.stop(); await l.clock.run(l.clock.now() + 11 * MINUTE); again(); stand(l, x, z, Math.PI); await l.clock.run(l.clock.now() + 60_000)
  assert.equal(l.s().heaps.length, 1); assert.deepEqual(l.hand.show().waits, [])
})

test('a full list says no and loses none, and what waits too long is told', async t => {
  const l = life(t), to = watches(l), put = (i: number): Ask => ({ act: 'put', what: 'stick', n: 1, ...to[i]!, sure: true })
  for (let i = 0; i < MOST_WAIT; i++) waits(l, put(i))
  assert.throws(() => l.hand.act(put(MOST_WAIT)), /things wait already/); waits(l, put(0)); assert.equal(l.hand.show().waits.length, MOST_WAIT)
  await turns(l)
  assert.equal(l.s().heaps.length, MOST_WAIT); assert(l.hand.show().log.every(d => d.undo)); assert.equal(l.hand.show().today, MOST_WAIT)
  l.did({ act: 'undo', n: l.hand.show().log.at(-1)!.id }); stand(l, ...LAND.at, 0); waits(l, put(12))
  for (let i = 0; i < 70; i++) { stand(l, ...LAND.at, 0); await l.clock.run(l.clock.now() + 10_000) }
  assert.deepEqual(l.hand.show().waits, []); assert([...l.journal.back()].some(j => /could not do this: Put here: 1 stick\. He looked there for too long/.test(j.text ?? '')))
})

test('a yes that was given for one thing is not a yes for another one that he made since', async t => {
  const l = life(t), b = table(l, 6, 0); stand(l, b.x - 8, b.z, Math.PI / 2)
  waits(l, { act: 'burn', of: `built:${b.id}`, sure: true })
  thing(l.w, 'bench', { x: b.x, z: b.z + 0.7, turn: 0 })
  l.s().heading = -Math.PI / 2; await l.clock.run(l.clock.now() + 15_000)
  assert([...l.journal.back()].some(j => /it needs a new yes/.test(j.text ?? '')))
  assert.equal(l.s().burns?.length ?? 0, 0); assert.deepEqual(l.hand.show().waits, [])
})

test('a moved thing lies in the new place with all that is in it, and he sees that it lay elsewhere', async t => {
  const l = life(t), b = thing(l.w, 'box', { ...at(25, 0, 1.6), turn: 0 }), to = at(12, 22, 1.6)
  l.s().heaps = [{ id: 'h900', x: b.x, z: b.z, in: b.id, has: { nuts: { n: 3, old: 0, wet: 0 } } }]
  l.did({ act: 'move', of: `built:${b.id}`, ...to })
  const now = l.s().built[0]!, h = l.s().heaps[0]!
  assert(Math.hypot(now.x - to.x, now.z - to.z) < 2.5); assert.deepEqual([h.x, h.z], [now.x, now.z])
  await see(l, now)
  assert.match(facts(l)[0]!, /^Your box stands.* It stood somewhere else before\.$/)
})

test('a hidden thing lies under leaves near there: he does not see it until he is close', async t => {
  const l = life(t), p = at(25, 0), cap = { id: 'cap', name: 'red cap', ...p }
  l.s().items = [cap]
  l.did({ act: 'hide', of: 'items:cap' })
  const h = l.s().hid![0]!
  assert.equal(l.s().items.length, 0); assert(Math.hypot(h.x - p.x, h.z - p.z) < 15)
  await see(l, p)
  assert.equal(facts(l)[0], 'The red cap is not where it lay.')
  stand(l, h.x + 0.8, h.z); await l.clock.run(l.clock.now() + 25_000)
  assert.match(facts(l)[1]!, /^Under the leaves .*lies the red cap\.$/)
  assert.equal(l.s().items[0]!.id, 'cap'); assert.equal(l.s().hid!.length, 0)
})

test('before something that he built is destroyed it asks, and a copy is kept', t => {
  const l = life(t), b = table(l), ask = { act: 'break', of: `built:${b.id}` }, r = l.hand.act(ask)
  assert('ask' in r && /own paws/.test(r.ask)); assert.equal(l.s().built.length, 1); assert.equal(list(l.dir).length, 0)
  l.did({ ...ask, sure: true })
  assert.equal(l.s().built.length, 0); assert.equal(list(l.dir).filter(e => e.why === 'by-hand').length, 1); assert.equal(l.copies.length, 1)
  assert(Object.keys(l.s().heaps[0]!.has).length, 'its parts lie there')
})

test('a fire begins small, grows, goes over only to what touches it, and leaves ash', async t => {
  const l = life(t), b = table(l), away = thing(l.w, 'bench', { ...at(25, 12, 1.6), turn: 0 })
  l.s().heaps = [{ id: 'h900', x: b.x, z: b.z + 0.55, has: { stick: { n: 12, old: 0, wet: 0 } } }]
  l.did({ act: 'burn', of: `built:${b.id}`, sure: true })
  const left = () => (l.s().fires[0]!.until - l.clock.now()) / HOUR, first = left()
  assert(first < 0.2)
  await l.clock.run(l.clock.now() + 8 * MINUTE)
  assert(left() > 1, 'it grew')
  let most = 0
  for (let i = 0; i < 60 && (l.s().burns ?? []).length; i++) { most = Math.max(most, l.s().burns!.length); await l.clock.run(l.clock.now() + 2 * MINUTE) }
  assert.equal(most, 2, 'the sticks beside it caught it')
  assert.deepEqual(l.s().built.map(o => o.id), [away.id]); assert.equal(l.s().built[0]!.wear < 0.1, true); assert.equal(l.s().heaps.length, 0)
  await see(l, b)
  assert.equal(facts(l)[0], 'Black ash lies where your table stood. You made it with your own paws.')
})

test('he puts a fire out with water, with earth, or by taking the thing away; rain ends it too', async t => {
  for (const way of ['earth', 'away', 'rain'] as const) {
    const l = life(t), b = table(l)
    l.did({ act: 'burn', of: `built:${b.id}`, sure: true })
    await l.clock.run(l.clock.now() + 5 * MINUTE)
    await see(l, b)
    assert.match(facts(l)[0]!, /^Your table burns\. Smoke comes up from it\.$/)
    if (way === 'earth') { stand(l, b.x + 1.8, b.z); assert.match(l.w.making.tries.attempt({ action: 'spread', things: ['earth'], on: 'fire' }), /only smoke/) }
    if (way === 'away') l.s().built = []
    if (way === 'rain') l.did({ act: 'rain' })
    await l.clock.run(l.clock.now() + (way === 'rain' ? 12 : 1) * MINUTE)
    assert(!l.s().burns!.length, way); assert(l.s().fires.every(f => f.until <= l.clock.now()), way)
    if (way !== 'away') assert.equal(l.s().built.length, 1, 'the table still stands')
  }
  const l = life(t), pool = l.w.state
  pool.fires = [{ id: 'f1', x: pool.x + 1, z: pool.z, until: l.clock.now() + HOUR }]
  thing(l.w, 'stone basin', { x: pool.x - 2, z: pool.z, turn: 0 }, { water: 0.8 })
  assert.match(l.w.making.tries.attempt({ action: 'spread', things: ['water'], on: 'fire' }), /hisses/)
  assert.equal(pool.fires[0]!.until, l.clock.now())
})

test('no fire on him, in the home that he is in, or beside his bed, and it ends when he comes into it', async t => {
  const l = life(t), h = house(l.w), wall = h.parts.find(p => p.what === 'wall')!, burn = () => l.hand.act({ act: 'burn', of: `built:${wall.id}`, sure: true })
  stand(l, h.x, h.z)
  assert.throws(burn, /too near/)
  Object.assign(l.s(), { activity: { kind: 'sleep', start: l.clock.now(), until: l.clock.now() + 6 * HOUR, bed: true } })
  assert.throws(burn, /sleeps too near/)
  stand(l, ...Object.values(at(30, 20)) as [number, number])
  burn(); await l.clock.run(l.clock.now() + 3 * MINUTE)
  assert(l.s().burns!.length)
  const { hurt, health } = l.s().body
  stand(l, h.x, h.z); await l.clock.run(l.clock.now() + MINUTE)
  assert.equal(l.s().burns!.length, 0); assert.equal(l.s().body.hurt, hurt); assert(l.s().body.health >= health - 0.1)
})

test('the hand leaves what he needs to live', t => {
  const l = life(t), b = table(l), p = { x: l.s().x + 20, z: l.s().z }
  l.s().body.health = 30
  assert.throws(() => l.hand.act({ act: 'take', of: `built:${b.id}` }), /weak/)
  Object.assign(l.s().body, { health: 90, food: 40 })
  l.s().heaps = [{ id: 'h900', ...p, has: { nuts: { n: 4, old: 0, wet: 0 } } }]
  assert.throws(() => l.hand.act({ act: 'take', of: 'heaps:h900' }), /most of the food/)
  let winter = dry; while (yearAt(winter, { born: dry }).warm > -6) winter += DAY
  const w = life(t, winter); w.s().born = dry
  const h = shelter(w.w)
  stand(w, h.x + 30, h.z)
  assert.throws(() => w.hand.act({ act: 'burn', of: `built:${h.parts[1]!.id}`, sure: true }), /only roof/)
})

test('weather that was sent has an end, keeps to the season, and never comes to a weak body', t => {
  const l = life(t), s = l.s, now = l.clock.now(), mid = (k: keyof typeof LASTS) => now + LASTS[k] / 2
  assert.equal(rainAt(mid('rain'), s()), 0)
  l.did({ act: 'rain' })
  assert(rainAt(mid('rain'), s()) > 0.6); assert(degreesAt(mid('rain'), s()) < degreesAt(mid('rain'), { born: s().born })); assert.equal(rainAt(now + LASTS.rain + 1, s()), 0)
  const p = { x: s().x, z: s().z }
  assert(roundAt(s(), mid('rain'), p).rain > 0.3)
  assert.equal(roundAt({ ...s(), body: { ...s().body, health: 40 } }, mid('rain'), p).rain, 0)
  l.did({ act: 'fog' }); assert(mist(mid('fog'), s()) > 0.7)
  l.did({ act: 'wind' }); assert(wind(mid('wind'), s()) > wind(mid('wind')) + 0.4 || wind(mid('wind'), s()) === 1)
  assert.throws(() => l.did({ act: 'star' }), /not dark/)
  let winter = dry; while (!(snowfall(winter, { born: dry }) === 0 && yearAt(winter, { born: dry }).snow > 0.9)) winter += HOUR
  const w = life(t, winter); w.s().born = dry
  w.did({ act: 'rain' })
  assert.equal(rainAt(winter + LASTS.rain / 2, w.s()), 0); assert(snowfall(winter + LASTS.rain / 2, w.s()) > 0.4)
  assert.throws(() => w.did({ act: 'bow' }), /winter/)
  let low = dry; while (rainbow(low, { born: dry - 3 * DAY, sky: [{ kind: 'bow', from: low - HOUR, until: low + HOUR }] }) < 0.9) low += HOUR / 4
  const b = life(t, low); b.did({ act: 'bow' }); assert(rainbow(low + LASTS.bow / 2, b.s()) > 0.5)
})

test('a star falls, and he sees it when he is awake under the sky', async t => {
  const l = life(t, dry + 13 * HOUR)
  stand(l, ...Object.values(at(25, 0)) as [number, number])
  l.did({ act: 'star' }); await l.clock.run(l.clock.now() + MINUTE)
  assert.equal(l.s().events.filter(e => e.text === 'A star falls across the sky, and then it is gone.').length, 1)
})

test('a present: he sees something in a leaf, and when he takes it up, it is in his paw', async t => {
  const l = life(t), p = at(25, 0)
  l.did({ act: 'put', what: 'bell', gift: true, ...p })
  const g = l.s().items[0]!
  await see(l, g)
  assert.match(facts(l)[0]!, /^Something small and wrapped in a leaf lies.*\. It was not there before\.$/)
  assert.equal(facts(l).length, 1)
  assert(!JSON.stringify(outside({ now: 0, name: '', state: l.s(), cost: null })).includes('bell'), 'nobody else knows what is in it')
  stand(l, g.x + 0.4, g.z)
  assert.match(l.w.pickUp(g.name), /The leaf comes open\. In it lies a small bell, and you hold it now\./)
  assert.equal(l.s().holding, 'bell'); assert(isStrange(l.s().events.at(-1)!.text))
  // a letter, a branch and food too
  for (const [what, says] of [['note', /says: "Good morning"/], ['branch', /Red fruits/]] as const) {
    l.s().holding = null; const q = at(20, 14 + (what === 'note' ? 0 : 8)); stand(l, LAND.at[0], LAND.at[1], Math.PI)
    l.did({ act: 'put', what, words: 'Good "morning"', sure: true, ...q })
    const i = l.s().items.at(-1)!; stand(l, i.x + 0.4, i.z)
    assert.match(l.w.pickUp(i.name), what === 'note' ? /says: ".*Good.*morning/ : says)
  }
  assert(l.s().heaps.some(h => h.has.fruit?.n === 3))
})

test('undo puts all back for some minutes, but not when he has touched it since', async t => {
  const l = life(t), b = table(l), was = structuredClone(l.s().built), id = () => l.s().hand!.log.at(-1)!.id
  for (const a of ['take', 'break', 'burn', 'hide'] as const) {
    l.did({ act: a, of: `built:${b.id}`, sure: true }); if (a === 'burn') await l.clock.run(l.clock.now() + 4 * MINUTE)
    l.did({ act: 'undo', n: id() })
    assert.deepEqual(l.s().built.map(o => ({ ...o, wear: 0 })), was.map(o => ({ ...o, wear: 0 })), a)
    assert.equal(l.s().heaps.length + (l.s().hid ?? []).length + (l.s().burns ?? []).length + l.hand.show().pocket.length, 0, a)
  }
  await see(l, b); assert.deepEqual(facts(l), [], 'what was taken back before he saw it never happened')
  stand(l, ...LAND.at, Math.PI)
  l.did({ act: 'put', what: 'stick', n: 4, sure: true, ...at(25, 10) })
  const h = l.s().heaps[0]!; h.has = { stick: { n: 2, old: 0, wet: 0 } }
  assert.throws(() => l.hand.act({ act: 'undo', n: id() }), /touched it since/)
  l.did({ act: 'take', of: `built:${b.id}`, sure: true }); await l.clock.run(l.clock.now() + UNDO + 1000)
  assert.throws(() => l.hand.act({ act: 'undo', n: id() }), /too late/)
})

test('a garden bed that goes and comes back keeps its plants, and the other bed keeps its own', t => {
  const l = life(t), a = thing(l.w, 'garden bed', { ...at(25, 0, 1.6), turn: 0 }), row = (what: 'beans' | 'carrots') => ({ planted: 0, grown: 0.5, wet: 1, old: 0, what })
  thing(l.w, 'garden bed', { ...at(25, 12, 1.6), turn: 0 })
  l.s().rows = [row('beans'), null, null, row('carrots'), null, null]
  l.did({ act: 'take', of: `built:${a.id}` }); assert.deepEqual(l.s().rows.map(r => r?.what), ['carrots', undefined, undefined])
  l.did({ act: 'undo', n: 1 }); assert.deepEqual(l.s().rows.map(r => r?.what), ['carrots', undefined, undefined, 'beans', undefined, undefined])
})

test('after some strange things on one day it asks, and more than that makes him afraid', async t => {
  const l = life(t), spots = [0, 8, 16, 24].map(dz => at(28, dz - 8))
  for (const p of spots.slice(0, A_DAY)) l.did({ act: 'put', what: 'stick', ...p })
  const more = { act: 'put', what: 'stone', ...spots[3]! }, r = l.hand.act(more)
  assert('ask' in r && /afraid/.test(r.ask))
  l.did({ ...more, sure: true })
  const before = l.s().body.fear
  for (const h of [...l.s().heaps]) await see(l, h)
  assert.equal(facts(l).length, 4); assert(l.s().body.fear > before + 10)
})

test('the log says how he took it, and only the page behind the scenes has it', async t => {
  const l = life(t), b = table(l)
  l.did({ act: 'take', of: `built:${b.id}` }); await see(l, b)
  l.journal.write({ at: l.clock.now(), kind: 'thought', feeling: '', mood: 50, place: '', self: ['Where did my table go?'] })
  const d = l.hand.show().log[0]!
  assert.equal(d.took, 'Where did my table go?'); assert.match(d.fact!, /not where it stood/); assert(d.seen)
  const v = outside({ now: 0, name: '', state: l.s(), cost: null })
  assert.equal(v.state.hand, undefined)
  const seen = v.state.events.map(e => e.text).find(isStrange)
  assert.equal(seen, 'His table is not where it stood.')
  assert.equal(visible('Your "sun" is not where it stood.'), null)
  assert.equal(fromBeside('Under the leaves lies your cup.'), 'Under the leaves lies his cup.')
})

test('the state with the acts of the hand is saved and read again', async t => {
  const l = life(t), b = table(l)
  l.did({ act: 'hide', of: `built:${b.id}` }); l.w.save()
  await import('../src/server/keep.ts')
  const again = new World(l.dir, l.clock.now, l.clock); t.after(() => again.stop())
  assert.equal(again.state.hid?.length, 1); assert.equal(again.state.hand!.log.length, 1)
  live(structuredClone(again.state) as State, l.clock.now() + HOUR)
})

test('a visitor has no such route and no such button, and the owner has both', async t => {
  const l = life(t), b = table(l), memory = new Memory(l.dir), view = (): View => ({ now: l.clock.now(), name: '', state: l.s(), cost: null }), dist = mkdtempSync(join(tmpdir(), 'ai-hand-page-'))
  mkdirSync(join(dist, 'garden')); for (const f of ['index.html', 'main.js', 'raccoon.bin', 'garden.bin', 'admin.html', 'admin.js']) writeFileSync(join(dist, f), f)
  const part = (names?: string[]) => admin({ world: l.w, view, journal: l.journal, memory, mind: () => undefined, dir: l.dir, dist, hand: () => l.hand, ...(names && { names }) })
  const garden = openWindow(l.w, view, () => undefined, dist, undefined, part()), own = garden.admin.listen(0, '127.0.0.1'), open = garden.listen(0, '127.0.0.1')
  const both = openWindow(l.w, view, () => undefined, dist, ['127.0.0.1'], part(['127.0.0.1']), undefined, undefined, true).listen(0, '127.0.0.1')
  t.after(() => { for (const s of [own, open, both]) { s.close(); s.closeAllConnections() } })
  await Promise.all([own, open, both].map(s => s.listening || new Promise(r => s.once('listening', r))))
  const url = (s: typeof own) => `http://127.0.0.1:${(s.address() as { port: number }).port}`
  const post = (s: typeof own, act: object, origin = url(s)) => fetch(`${url(s)}/admin/hand`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify({ text: JSON.stringify(act) }) }), take = { act: 'take', of: `built:${b.id}` }
  assert.equal((await post(open, take)).status, 405)
  assert.equal((await fetch(`${url(open)}/admin/hand`)).status, 404); assert.equal((await fetch(`${url(open)}/admin.js`)).status, 404, 'the buttons are in this file')
  assert.equal(l.s().built.length, 1)
  assert((await post(own, take, 'http://evil.example')).status >= 400); assert.equal(l.s().built.length, 1)
  const menu = await (await fetch(`${url(own)}/admin/hand?of=built:${b.id}`)).json() as { name: string; acts: { act: string }[] }
  assert.equal(menu.name, 'Table'); assert.deepEqual(menu.acts.map(a => a.act), ['take', 'move', 'hide', 'break', 'burn'])
  assert.deepEqual(await (await post(own, take)).json(), { done: 'Took the table.' })
  assert.equal((await post(own, take)).status, 409); assert.equal((await post(own, [])).status, 400)
  assert.deepEqual(await (await post(both, { act: 'undo', n: 1 })).json(), { done: 'Taken back: Took the table.' })
})

test('a click finds the thing under the mouse, else the ground, and what the hand puts has its own shape', async t => {
  const { w } = life(t), s = w.state, { pick } = await import('../src/web/hand.ts'), { standing } = await import('../src/shared/made.ts'), { looksLike } = await import('../src/shared/finds.ts')
  const from = [LAND.at[0]! - 3, 0, LAND.at[1]!] as [number, number, number]; from[1] = standing(s.built, from[0], from[2]) + 4
  const look = (x: number, y: number, z: number) => { const d = [x - from[0], y - from[1], z - from[2]], far = Math.hypot(...d); return { from, way: d.map(v => v / far) as [number, number, number] } }
  const table = thing(w, 'table', { ...at(-3, -4, 0.9), turn: 0.4 }), up = standing(s.built, table.x, table.z)
  assert.equal(pick(s, look(table.x, up + 0.4, table.z))?.of, `built:${table.id}`)
  assert.equal(pick(s, look(table.x, up + 0.4, table.z), true)?.of, undefined, 'a place for a thing is always the ground')
  s.items.push({ id: 'marble', name: 'glass marble', x: LAND.at[0]!, z: LAND.at[1]! + 1.5 })
  const m = s.items.at(-1)!; assert.equal(pick(s, look(m.x, standing(s.built, m.x, m.z) + 0.08, m.z))?.of, 'items:marble')
  const ground = pick(s, look(m.x - 1.2, standing(s.built, m.x - 1.2, m.z), m.z))!
  assert.ok(!ground.of && Math.hypot(ground.x - m.x + 1.2, ground.z - m.z) < 0.4)
  assert.equal(pick(s, { from, way: [0, 1, 0] }), undefined, 'the sky is no place')
  assert.deepEqual(['gift12', 'branch3', 'bits7', 'note9'].map(id => looksLike(id).id), ['gift', 'branch', 'bits', 'message'])
})

test('each thing that the hand can put there has its own model for its picture', async () => {
  const { pictureOf, recipeOf } = await import('../src/web/photos.ts'), { piece } = await import('../src/web/goods.ts'), { Parts } = await import('../src/web/parts.ts'), { thing: shape } = await import('../src/web/things.ts')
  const form = (what: string) => { const o = new Parts(7); piece(o, what, 0); return JSON.stringify([...o.all()].map(([k, g]) => [k, [...g.attributes.position!.array]])) }
  const none = new Set(['nothing', 'cooked nothing', 'dried nothing'].map(form)) // a stuff without a form of its own is a grey stone
  const bad = Object.values(GIFTS).flat().filter(({ id }) => { const r = recipeOf(id); return !r || ('goods' in r ? none.has(form(r.goods)) : !shape(r.find)) }).map(g => g.id)
  assert.deepEqual(bad, [], 'give these a form in src/web/goods.ts or src/web/things.ts')
  assert.equal(recipeOf('nothing'), undefined)
  assert.deepEqual([pictureOf('h12', 'Heap of sticks'), pictureOf('h3', 'basket'), pictureOf('redfeather~38', 'red feather with a blue thread'), pictureOf('note4', 'green bottle with a paper in it'), pictureOf('b2', 'Table')], ['stick', 'basket', 'redfeather', 'message', undefined])
})

test('a feather is seen from above and from below', async () => {
  const { thing: shape } = await import('../src/web/things.ts'), { Mesh } = await import('three')
  for (const id of ['redfeather', 'goldfeather', 'pie']) {
    let up = 0, down = 0
    shape(id)!.traverse(m => {
      if (!(m instanceof Mesh)) return
      const p = m.geometry.attributes.position!, c = m.geometry.attributes.color!
      for (let i = 0; i < p.count; i += 3) {
        if (id !== 'pie' && c.getX(i) - c.getZ(i) < 0.3) continue // the stem is pale
        const [ax, az, bx, bz] = [p.getX(i + 1) - p.getX(i), p.getZ(i + 1) - p.getZ(i), p.getX(i + 2) - p.getX(i), p.getZ(i + 2) - p.getZ(i)], area = az * bx - ax * bz
        if (area > 0) up += area; else down -= area
      }
    })
    assert.ok(up > 0.005 && Math.abs(up - down) < 0.1 * up, `${id}: ${up} from above, ${down} from below`)
  }
})

test('the file for visitors has no hand and no list, and the one of the owner has no second three.js', async () => {
  const of = async (file: string) => Object.keys((await build({ entryPoints: [`src/web/${file}`], bundle: true, write: false, metafile: true, format: 'esm', logLevel: 'silent' })).metafile.inputs)
  const [visitor, owner] = await Promise.all([of('main.ts'), of('admin.ts')]), hand = /web\/(hand|handlist|photos|admin)\.ts$|server\//
  assert.deepEqual(visitor.filter(f => hand.test(f)), [])
  assert.ok(['hand', 'handlist', 'photos'].every(f => owner.includes(`src/web/${f}.ts`))); assert.deepEqual(owner.filter(f => /node_modules|server\//.test(f)), [])
  assert.match(readFileSync('src/web/index.html', 'utf8'), /<button id="hand"[^>]* hidden>/, 'only a window with the admin page shows it')
})

// ---- found in the review: each of these was wrong once

const cold = (() => { let t = START + 36 * DAY; while (yearAt(t, { born: START - 3 * DAY }).warm >= 0 || [0, 1, 2, 3, 4].some(h => rainAt(t + h * HOUR, { born: START - 3 * DAY }) > 0)) t += HOUR; return t })()
const inWinter = (t: TestContext) => { const l = life(t, cold); l.s().born = START - 3 * DAY; Object.assign(l.s().body, { food: 80, water: 80, warm: 80, health: 90 }); return l }

test('water that he cooks and earth round the fire do not end the fire', t => {
  const l = life(t); stand(l, ...LAND.at); fire(l.w, 6); l.s().carry = { pot: { n: 1, old: 0, wet: 0 } }
  const f = l.s().fires[0]!, burns = () => l.s().fires.find(o => o.id === f.id)!.until > l.clock.now()
  for (const o of [
    { action: 'cook', things: ['water'], on: 'fire', idea: 'warm water to drink' }, { action: 'boil', things: ['water', 'pot'], on: 'the fire' }, { action: 'melt', things: ['snow'], on: 'the fire', idea: 'water to drink' }, { action: 'heat', things: ['water'], on: 'beside the fire' },
    { action: 'put', things: ['pot', 'water'], on: 'over the fire', idea: 'to boil' }, { action: 'put', things: ['snow'], on: 'the fire', idea: 'melt it' }, { action: 'stack', things: ['earth'], on: 'around the fire', idea: 'a ring against the wind' }, { action: 'dry', things: ['mud'], on: 'fire' }, { action: 'pour', things: ['water'], on: 'the pot on the fire', idea: 'soup' },
  ]) { l.w.making.tries.attempt(o); assert(burns(), JSON.stringify(o)) }
  l.w.making.tries.attempt({ action: 'throw', things: ['earth'], on: 'the fire' }); assert(!burns(), 'earth thrown on it ends it')
})

test('in the winter the second roof is safe while the first one burns, and so is the food', async t => {
  const l = inWinter(t), a = shelter(l.w).parts, p = at(-25, 20, 2)
  l.s().built = [...l.s().built, ...a.map(b => ({ ...b, id: `x${b.id}`, site: 'sX', x: p.x, z: p.z }))]
  stand(l, ...((q => [q.x, q.z] as const)(at(40, 40))))
  const id = a.find(b => b.what === 'cover')!.id
  l.did({ act: 'burn', of: `built:${id}`, sure: true })
  assert.throws(() => l.hand.act({ act: 'burn', of: `built:x${id}`, sure: true }), /only roof/)
  const m = inWinter(t), [q, r] = [at(20, 0), at(-20, 0)]
  m.s().heaps = [q, r].map((o, i) => ({ id: `h90${i}`, x: o.x, z: o.z, has: { 'dried fish': { n: 8, old: 0, wet: 0 }, stick: { n: 20, old: 0, wet: 0 } } }))
  stand(m, ...((o => [o.x, o.z] as const)(at(0, 40))))
  m.did({ act: 'burn', of: 'heaps:h900', sure: true })
  assert.throws(() => m.hand.act({ act: 'burn', of: 'heaps:h901', sure: true }), /most of the food/)
})

test('a fire of the hand does not go over to the things of a weak one', async t => {
  const l = life(t), b = table(l); stand(l, ...((o => [o.x, o.z] as const)(at(-20, 0))))
  l.did({ act: 'burn', of: `built:${b.id}`, sure: true })
  l.s().heaps = [{ id: 'h900', x: b.x + 0.5, z: b.z, has: { nuts: { n: 9, old: 0, wet: 0 }, stick: { n: 9, old: 0, wet: 0 } } }]
  for (let i = 0; i < 20; i++) { l.s().body.health = 30; await l.clock.run(l.clock.now() + 5 * MINUTE) }
  assert.equal(l.s().heaps.find(h => h.id === 'h900')?.has.nuts?.n, 9)
})

test('undo leaves a fire that he feeds', async t => {
  const l = life(t), o = at(25, 0)
  l.s().heaps = [{ id: 'h900', x: o.x, z: o.z, has: { stick: { n: 9, old: 0, wet: 0 } } }]
  l.did({ act: 'burn', of: 'heaps:h900', sure: true })
  await l.clock.run(l.clock.now() + MINUTE)
  l.s().fires = l.s().fires.map(f => ({ ...f, until: f.until + 9 * HOUR }))
  await l.clock.run(l.clock.now() + 2 * MINUTE)
  assert(l.s().fires[0]!.until > l.clock.now() + 7 * HOUR, 'his wood burns on')
  assert.throws(() => l.hand.act({ act: 'undo', n: l.hand.show().log[0]!.id }), /put wood on the fire/)
})

test('news of a new thing is no news when he has it, when it is gone, or behind a wall', async t => {
  const l = life(t), o = at(20, 0)
  l.did({ act: 'put', what: 'stone', n: 2, ...o })
  l.s().heaps = []
  await see(l, o)
  assert.deepEqual(facts(l), [])
  const h = house(l.w), m = [h.x, h.z] as const
  stand(l, ...((q => [q.x, q.z] as const)(at(40, 0))))
  const out = at(h.x - LAND.at[0] + 5, h.z - LAND.at[1])
  l.did({ act: 'put', what: 'stone', n: 2, ...out })
  stand(l, ...m); await l.clock.run(l.clock.now() + 30_000)
  assert.deepEqual(facts(l), [], 'he is inside')
})

test('a thing that finds no place is not used up', t => {
  const l = life(t), sea = (() => { for (let r = 5; r < 200; r += 2) for (let a = 0; a < 6.3; a += 0.2) { const p = { x: LAND.at[0] + Math.sin(a) * r, z: LAND.at[1] + Math.cos(a) * r }; if ([0, 1, 2, 3].every(i => ground(p.x + 2.6 * Math.sin(i * 1.57), p.z + 2.6 * Math.cos(i * 1.57)) < -0.4) && ground(p.x, p.z) < -0.4) return p } return assert.fail('no deep water') })()
  const gone = l.s().wild.gone.length
  for (const gift of [false, true]) assert.throws(() => l.hand.act({ act: 'put', what: 'key', gift, ...sea }), /no free, dry ground/)
  assert.equal(l.s().wild.gone.length, gone); assert.deepEqual(l.s().hand?.gifts ?? {}, {})
})

test('a house that burns is one fire for him, and one place with ash', async t => {
  const l = life(t); house(l.w)
  const p = l.s().built.find(b => b.site && b.what === 'roof')!
  stand(l, p.x - 9, p.z)
  l.did({ act: 'burn', of: `built:${p.id}`, sure: true })
  for (let i = 0; i < 90; i++) { Object.assign(l.s().body, { food: 80, water: 80, warm: 80, health: 90 }); await l.clock.run(l.clock.now() + 5 * MINUTE) }
  const said = facts(l).filter(f => /house/.test(f))
  assert(said.length >= 1 && said.length <= 3, `${said.length}: ${said.join(' | ')} of ${facts(l).join(' | ')}; ${l.s().built.map(b => b.what)}`)
})

test('a moved table does not shut him in', t => {
  const l = life(t), h = house(l.w), b = thing(l.w, 'table', { ...at(30, 0, 1.6), turn: h.turn })
  stand(l, ...outOf(h, 0, 0))
  const door = outOf(h, -0.5, 2.1), way = () => { const s = l.s(), p = findPath([s.x, s.z], LAND.at, walkable(s.built)).at(-1)!; return Math.hypot(p[0] - LAND.at[0], p[1] - LAND.at[1]) < 1.2 }
  assert(way(), 'he can go out')
  try { l.hand.act({ act: 'move', of: `built:${b.id}`, x: door[0], z: door[1] }) } catch { /* no place there */ }
  assert(way(), 'and he still can')
})
