/** Wild bees, behind the flag: the tree and its hum, the combs with and without smoke, a winter without honey, the swarm and its new home, wax, the candle and its light. */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type { Bees } from '../src/server/bees.ts'
import { isFact } from '../src/server/said.ts'
import { World } from '../src/server/world.ts'
import { after, BURN_MS, beeTreesNear, CANDLE, candleNear, COMB, DEEP, flying, HONEY, LOG, MOST, wild, WAX, WINTER } from '../src/shared/bees.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { tooBig } from '../src/shared/felled.ts'
import { growsIn, setGrow } from '../src/shared/grow.ts'
import { blocked, connected, type Pt } from '../src/shared/land.ts'
import { isLight, rainAt, yearDay } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import { roundAt } from '../src/shared/state.ts'
import { fire, heap, LAND, settle, thing } from './home.ts'

const ON = 'drive,needs,pace,sense,matter,laws,bees', OFF = 'drive,needs,pace,sense,matter,laws'
const START = Date.UTC(2027, 5, 1) + 9 * HOUR
const newDir = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-bees-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
const TREES = beeTreesNear(...LAND.at, 400), stand = (o: { x: number; z: number; trunk: number }): Pt | undefined => { for (let i = 0; i < 16; i++) { const a = i * 0.393, p: Pt = [o.x + Math.sin(a) * (o.trunk + 0.8), o.z + Math.cos(a) * (o.trunk + 0.8)]; if (!blocked(...p)) return p } }
const TREE = TREES.find(o => stand(o))!
/** day: the day of his year on which it begins. */
function world(t: TestContext, { grow = ON, dir = newDir(t), day = 20, at = stand(TREE)! as Pt } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START })
  setGrow(growsIn(grow))
  const w = new World(dir)
  t.after(() => { w.stop(); setGrow([]) })
  Object.assign(w.state, { seen: allSeen(), born: START - day * DAY, x: at[0], z: at[1] }); well(w)
  return w
}
const well = (w: World) => { Object.assign(w.state.body, { food: 90, water: 95, warm: 95, sleep: 95, health: 100, fear: 0, hurt: 0, sick: 0, at: w.now() }); Object.assign(w.state, { ate: w.now(), drank: w.now(), slept: w.now(), relieved: w.now() }) }
const act = (t: TestContext, w: World, action: string, things: string[] = [], more: { on?: string; idea?: string } = {}) => { w.state.news = []; const says = w.making.tries.attempt({ action, things, ...more }); settle(t, w); return says }
const pass = (t: TestContext, w: World, hours: number) => { for (let i = 0; i < hours * 2; i++) { t.mock.timers.tick(HOUR / 2); if (i % 6 === 0) well(w) } }
const until = (t: TestContext, w: World, ok: () => boolean, most = 60) => { for (let i = 0; i < most * 2 && !ok(); i++) pass(t, w, 0.5); assert.ok(ok(), 'it comes at some time') }
const bees = (w: World) => w.grown.part('bees')! as unknown as Bees
const facts = (w: World) => bees(w).tell(w.state, w.now()).map(f => f.text)
const id = (w: World, k: { is: string }) => w.grown.matters!.matter.byIs(k.is)?.id ?? ''
const has = (w: World, k: { is: string }) => w.making.tries.have()[id(w, k)] ?? 0
const give = (w: World, k: Parameters<World['grown']['matters'] & object extends never ? never : NonNullable<World['grown']['matters']>['kindOf']>[0], n: number) => { const key = w.grown.matters!.kindOf(k, w.now())!; heap(w, { [key]: n }); return key }

test('the trees: old oaks that no axe brings down, a few of them, and always the same', () => {
  assert.ok(TREES.length > 4, `${TREES.length}`)
  assert.ok(TREES.every(o => o.model === 'far' && tooBig(o)))
  assert.deepEqual(beeTreesNear(...LAND.at, 400).map(o => o.x), TREES.map(o => o.x))
})

test('the year of the combs: they fill in the warm days, and one that is left enough lives through the winter', () => {
  assert.equal(wild(0), MOST - WINTER); assert.equal(wild(30), MOST); assert.ok(Math.abs(wild(47.99) - (MOST - WINTER)) < 0.1)
  assert.equal(after(WINTER, 36, 12).dead, undefined)
  assert.ok(after(WINTER - 1.5, 36, 12).dead! < 12)
  assert.ok(after(0, 10, 37).dead === undefined, 'taken in the spring they fill them again')
  assert.ok(after(0, 30, 17).dead! > 0, 'taken in the autumn they do not')
})

test('he hears them, sees them, and finds the way to them', t => {
  const w = world(t); until(t, w, () => flying(w.now(), w.state) > 0.5)
  assert.ok(facts(w).some(f => /Bees go in and out of a dark hole in the old oak beside you/.test(f)), facts(w).join(' | '))
  assert.ok(facts(w).some(f => /thick yellow combs/.test(f)))
  assert.match(w.making.tries.look('the bees')!.text, /dark hole in the old oak.*full of honey/)
  bees(w).told(bees(w).tell(w.state, w.now()).map(f => f.key))
  w.state.x += 60
  assert.equal(w.place('the bees')?.name, 'tree with the bees')
  assert.equal(w.place('bee tree')?.at[0], TREE.x)
})

test('without smoke they sting: it hurts, it never kills, and he gets one comb', t => {
  const w = world(t); until(t, w, () => flying(w.now(), w.state) > 0.5); well(w)
  assert.match(act(t, w, 'take', ['honeycomb'], { on: 'the hole in the tree' }), /1 honeycomb.*they sting your nose.*You let go/s)
  assert.equal(has(w, COMB), 1); assert.ok(w.state.body.hurt > 0.1 && w.state.body.fear > 10)
  for (let i = 0; i < 6; i++) act(t, w, 'hit', ['the bees'])
  assert.ok(w.state.body.hurt <= 0.4)
  w.state.body.health = 20; const was = w.state.body.hurt
  act(t, w, 'take', ['honey'], { on: 'the bees' }); assert.ok(w.state.body.hurt <= was, 'one who is weak steps back')
  assert.ok(w.state.body.health > 5)
})

test('smoke makes them quiet, and then he takes as much as he wants', t => {
  const w = world(t); until(t, w, () => flying(w.now(), w.state) > 0.5); well(w)
  heap(w, { grass: 6 })
  assert.match(act(t, w, 'smoke', ['grass'], { on: 'the bees' }), /No fire burns/)
  w.state.fires = [{ id: 'f1', x: w.state.x + 4, z: w.state.z, until: w.now() + 9 * HOUR }]
  assert.match(act(t, w, 'burn', ['grass'], { on: 'the hole', idea: 'make smoke so that the bees are calm' }), /grey smoke goes up to the bees/)
  assert.ok(facts(w).some(f => /Where the smoke goes, the bees sit still/.test(f)))
  assert.match(act(t, w, 'take', ['3 honeycombs']), /3 honeycombs.*sit still in the smoke.*Much honey hangs there still/s)
  assert.equal(has(w, COMB), 3); assert.equal(w.state.body.hurt, 0)
  assert.match(w.making.tries.gather('honeycomb from the tree', 2) + w.making.tries.gather('honeycomb'), /honeycomb/)
})

test('he takes all in the autumn: they starve in the winter, and he sees it. In another year new ones live there', t => {
  const w = world(t, { day: 34 }); w.state.fires = [{ id: 'f1', x: TREE.x + 1, z: TREE.z + 1, until: w.now() + 9 * HOUR }]
  assert.match(act(t, w, 'take', ['all the honey'], { on: 'the bees' }), /deeper than your arm goes/); w.state.fires = []
  pass(t, w, 24 * 13); assert.ok(facts(w).some(f => /Many dead bees lie at its foot/.test(f)), facts(w).join(' | '))
  assert.match(w.making.tries.look('the bees')!.text, /Nothing moves/)
  assert.ok(bees(w).shows().homes[0]!.dead)
  pass(t, w, 24 * 49); assert.ok(!facts(w).some(f => /dead/.test(f)))
})
test('he leaves enough: they live', t => {
  const w = world(t, { day: 34 }); w.state.fires = [{ id: 'f1', x: TREE.x + 1, z: TREE.z + 1, until: w.now() + 9 * HOUR }]
  act(t, w, 'take', ['3 honeycombs'], { on: 'the bees' }); w.state.fires = []
  pass(t, w, 24 * 15); assert.ok(!bees(w).shows().homes.some(h => h.dead)); assert.ok(!facts(w).some(f => /dead bees/i.test(f)), facts(w).join(' | '))
  const n = w.state.body.hurt; assert.ok(n < 0.4)
})

test('a swarm hangs near his home in the early summer, and a basket becomes its home', t => {
  const w = world(t, { day: 12.5, at: LAND.at as Pt }); w.state.heaps = []
  until(t, w, () => !!bees(w).shows().swarm, 24 * 5)
  const { swarm } = bees(w).shows(), place = w.place('the swarm')!
  assert.ok(Math.hypot(swarm!.x - LAND.at[0], swarm!.z - LAND.at[1]) < 41); assert.ok(connected(LAND.at, place.stand))
  Object.assign(w.state, { x: place.stand[0], z: place.stand[1] }); until(t, w, () => isLight(w.now(), w.state), 24)
  assert.ok(facts(w).some(f => /made of bees, hundreds of them/.test(f)), facts(w).join(' | '))
  assert.ok(facts(w).some(f => /each dark hole/.test(f)))
  heap(w, { basket: 1 }); assert.ok(facts(w).some(f => /walks into the basket beside you/.test(f)))
  assert.match(act(t, w, 'hold', ['basket'], { on: 'the swarm', idea: 'give the bees a home' }), /they walk in, one after the other/)
  assert.ok(!bees(w).shows().swarm); assert.equal(bees(w).shows().homes.filter(h => h.of === 'basket').length, 1)
  assert.equal(w.place('my hive')?.name, 'hive'); assert.ok(bees(w).helps(w.state))
  assert.match(w.making.tries.gather('the hive'), /full of bees/)
})
test('an empty hollow log stands ready, and he can take it up again', t => {
  const w = world(t, { at: LAND.at as Pt }); heap(w, { log: 1, 'stone axe': 1 })
  assert.match(act(t, w, 'cut', ['log'], { idea: 'hollow it out for the bees' }), /The log is hollow now/); assert.equal(has(w, LOG), 1)
  assert.match(act(t, w, 'put', ['hollow log'], { idea: 'a hive for bees' }), /Nothing lives in it/); assert.equal(has(w, LOG), 0)
  assert.ok(facts(w).some(f => /empty and dark/.test(f)))
  assert.match(w.making.tries.gather('the hive'), /No bee is in it/); assert.equal(has(w, LOG), 1)
})

test('honey, wax and a candle that gives light and no warmth', t => {
  const w = world(t, { at: LAND.at as Pt }); w.state.heaps = []; give(w, COMB, 3); heap(w, { thread: 1 })
  assert.match(act(t, w, 'squeeze', ['honeycomb']), /3 lumps of honey and 3 lumps of wax/)
  assert.match(act(t, w, 'dip', ['thread', 'wax'], { idea: 'a candle' }), /The wax is hard/)
  fire(w)
  assert.match(act(t, w, 'make', ['wax', 'thread'], { idea: 'a candle' }), /You have 1 candle/); assert.equal(has(w, CANDLE), 1); assert.equal(has(w, WAX), 2)
  until(t, w, () => !isLight(w.now(), w.state), 24); w.state.fires = []
  assert.match(act(t, w, 'light', ['candle']), /no flame beside you/)
  const f = fire(w, 1), dark = roundAt(w.state, w.now(), w.state); assert.ok(!dark.lamp)
  assert.match(act(t, w, 'light', ['candle']), /You see your paws/); f.until = w.now(); w.state.fires = []
  const r = roundAt(w.state, w.now(), w.state); assert.ok(r.lamp && r.dark && r.fire === 0)
  assert.ok(candleNear(w.state.x, w.state.z, w.now())); assert.ok(!('candles' in w.state))
  assert.match(act(t, w, 'blow out', ['candle']), /shorter than before/); assert.equal(has(w, CANDLE), 1); assert.ok(!candleNear(w.state.x, w.state.z, w.now()))
  assert.equal(w.making.tries.eatable('honey')?.what, id(w, HONEY))
})

test('all his facts are plain facts', t => {
  const w = world(t), all = new Set<string>()
  heap(w, { basket: 1, thread: 1 }); for (const k of [COMB, WAX, CANDLE, HONEY, LOG]) give(w, k, 1)
  for (let i = 0; i < 48 * 6; i++) { pass(t, w, 4); if (i === 60) fire(w); for (const f of facts(w)) all.add(f) }
  assert.ok(all.size > 8); for (const f of all) assert.ok(isFact(f), f)
})

test('his files: off, on, a broken one, a missing one', t => {
  const dir = newDir(t), w = world(t, { dir }); w.state.fires = [{ id: 'f1', x: TREE.x + 1, z: TREE.z + 1, until: w.now() + 9 * HOUR }]
  act(t, w, 'take', ['4 honeycombs'], { on: 'the bees' }); w.save(); w.stop()
  const text = readFileSync(join(dir, 'bees.json'), 'utf8'); assert.ok(text.length < 900)
  assert.ok(!/bees|hive|candle/.test(JSON.stringify({ ...JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8')), events: [], news: [] })))
  setGrow(growsIn(OFF)); const off = new World(dir); assert.ok(!off.grown.part('bees')); assert.ok(Object.values(off.making.tries.have()).some(n => n === 4)); off.save(); off.stop()
  setGrow(growsIn(ON)); const on = new World(dir); assert.equal(bees(on).shows !== undefined, true); t.mock.timers.tick(HOUR); assert.ok(bees(on).shows().homes[0]!.comb < 1); on.stop()
  for (const bad of ['', '{', '[]', 'null', '{"v":1,"trees":{"1,2":null,"a":{"comb":1,"at":1}},"hives":[null,{"x":1}],"candles":"x","knows":[3],"swarm":{}}']) { writeFileSync(join(dir, 'bees.json'), bad); const x = new World(dir); t.mock.timers.tick(HOUR); assert.deepEqual(bees(x).shows().homes, []); facts(x); x.stop() }
  rmSync(join(dir, 'bees.json')); const x = new World(dir); facts(x); x.stop()
  assert.ok(existsSync(join(dir, 'world.json')))
})

test('a row near the bees gives one more, in the garden bed and in the field of the farm', async t => {
  for (const farm of ['', ',farm']) {
    const got: number[] = []
    for (const grow of [OFF, ON]) await t.test(`${grow}${farm}`, t => {
      const w = world(t, { grow: `${grow}${farm}` }), s = w.state
      thing(w, 'garden bed', { x: s.x + 0.9, z: s.z, turn: 0 }); s.rows = [{ what: 'carrots', planted: w.now() - 20 * DAY, grown: 1, wet: 1, old: 0, size: 0.5 }]
      const says = w.making.tries.gather('carrots'); got.push(Number(/\d+/.exec(says)?.[0])); assert.match(says, /\d+ carrots/)
    })
    assert.equal(got[1], got[0]! + 1, `${farm} ${got}`)
  }
})

test('honey is a treat: one tree that he empties each second day gives him less than a tenth of what he eats in a year', t => {
  const w = world(t, { day: 14 }), end = w.now() + 48 * DAY; let combs = 0
  while (w.now() < end) {
    t.mock.timers.setTime(Date.now() + 2 * DAY); while (!isLight(w.now(), w.state)) t.mock.timers.setTime(Date.now() + HOUR); bees(w).pulse(w.state, w.now()); well(w); w.state.heaps = []; w.state.carry = {}
    w.state.fires = [{ id: `f${w.now()}`, x: w.state.x + 0.6, z: w.state.z, until: w.now() + 9 * HOUR }]; act(t, w, 'take', ['all the honey'], { on: 'the bees' }); combs += has(w, COMB)
  }
  // A year has 48 days, and one day takes about 40 of his food. A comb gives its own food or, pressed, that of its honey.
  assert.ok(combs >= MOST - DEEP, `${combs}`); assert.ok(combs * Math.max(COMB.food!, HONEY.food!) < 48 * 40 * 0.1, `${combs} combs`)
})
test('one who is weak or full of stings gets no comb without smoke: he does not put his arm in', t => {
  const w = world(t); until(t, w, () => flying(w.now(), w.state) > 0.5); well(w)
  for (const body of [{ health: 20, hurt: 0 }, { health: 100, hurt: 0.38 }]) { Object.assign(w.state.body, body); assert.match(act(t, w, 'take', ['all the honey'], { on: 'the bees' }), /You have no honeycomb/); assert.equal(has(w, COMB), 0); assert.ok(w.state.body.hurt <= body.hurt) }
})
test('the rain puts a candle out, and what is left of it burns again', t => {
  // An hour that is dry, and rain in the next ones.
  const w = world(t, { at: LAND.at as Pt }), wet = (h: number) => rainAt(w.now() + h * HOUR, w.state); let n = 0
  while (n++ < 4000 && !([0, 0.25, 0.5].every(h => wet(h) === 0) && [1, 2, 3, 4, 5, 6].some(h => wet(h) > 0.3))) t.mock.timers.setTime(Date.now() + HOUR / 2)
  well(w); w.state.heaps = []; give(w, CANDLE, 1); fire(w); assert.match(act(t, w, 'light', ['candle']), /It stands still and small/); w.state.fires = []
  assert.equal(bees(w).shows().candles!.length, 1); while (wet(0) <= 0.3) t.mock.timers.setTime(Date.now() + HOUR / 4)
  assert.ok(!facts(w).some(f => /small flame/.test(f))); w.state.news = []; bees(w).pulse(w.state, w.now())
  assert.ok(!bees(w).shows().candles?.length); assert.match(w.state.news.join(' '), /Drops of rain fall on the candle/); assert.equal(has(w, CANDLE), 1)
})
test('times and places in the file that cannot be do no harm', t => {
  const dir = newDir(t), w = world(t, { dir }), now = w.now(); w.save(); w.stop()
  writeFileSync(join(dir, 'bees.json'), JSON.stringify({ v: 1, trees: {}, hives: [{ x: TREE.x + 2, z: TREE.z, turn: 0, of: 'basket', comb: 5, at: 9e15, since: 9e15 }, { x: 1e300, z: 0, turn: 0, of: 'log', comb: 0, at: now }], candles: [{ x: 1, z: 0, until: 9e15 }], knows: [], swarm: { x: 0, z: 0, y: 1, at: 9e15, year: 3 } }))
  const on = new World(dir); bees(on).pulse(on.state, on.now()); on.save(); on.stop()
  const f = JSON.parse(readFileSync(join(dir, 'bees.json'), 'utf8')) as { hives: { at: number; since?: number }[]; candles: { until: number }[]; swarm?: { at: number } }
  assert.equal(f.hives.length, 1); assert.ok(f.hives[0]!.at <= Date.now() && (f.hives[0]!.since ?? 0) <= Date.now()); assert.ok(f.candles.every(c => c.until <= Date.now() + BURN_MS)); assert.ok(!f.swarm || f.swarm.at <= Date.now())
})
