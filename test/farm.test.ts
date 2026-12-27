/** The field of "farm": own seeds, five stages, what takes from it, fences and pens, and the way from the first wild seed to the bread. */
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, test, type TestContext } from 'node:test'
import { fire, heap, house, LAND, SEED, spot, thing } from './home.ts'
import { Virtual } from '../tools/virtual.ts'
import type { Farm } from '../src/server/farm.ts'
import { free, isFence, slots, type Ring } from '../src/server/farm-fence.ts'
import { FARM_KINDS, type FarmStuff } from '../src/server/farm-stuff.ts'
import type { Being, Pets } from '../src/server/pets.ts'
import { isFact } from '../src/server/said.ts'
import { Sense } from '../src/server/wander.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, hourOf } from '../src/shared/clock.ts'
import { stuff } from '../src/shared/craft.ts'
import { DAYS, FIELD, speed, stageOf, tires, yieldOf } from '../src/shared/farm.ts'
import { setGrow, type Grow } from '../src/shared/grow.ts'
import type { Built } from '../src/shared/made.ts'
import { live } from '../src/shared/state.ts'
import { sourcesNear } from '../src/shared/nature.ts'
import { openLand } from '../src/shared/terrain.ts'

const ON: Grow[] = ['drive', 'needs', 'pace', 'sense', 'farm'], T0 = Date.UTC(2026, 10, 2, 1), told = new Set<string>()
afterEach(() => { setGrow([]); openLand(LAND) })
type Act = { on?: string; where?: string; idea?: string }
/** One who stands before a garden bed on a summer day, with a clock that a test moves. day: of the year. */
function life(t: TestContext, { grow = ON, dir = mkdtempSync(join(tmpdir(), 'ai-farm-')), day = 14, at = spot(12, -14, 3.2) } = {}) {
  setGrow(grow); process.env.SEED = String(SEED)
  const clock = new Virtual(T0), open = () => new World(dir, clock.now, clock)
  let w = open()
  t.after(() => { w.stop(); rmSync(dir, { recursive: true, force: true }) })
  w.state.born = T0 - day * DAY; w.state.woke = T0 - HOUR
  Object.assign(w.state, { x: at[0], z: at[1], heading: 0, activity: { kind: 'idle' }, carry: {} })
  const bed = thing(w, 'garden bed', { x: at[0], z: at[1] + 1.1, turn: 0 })
  w.changed()
  const all = {
    dir, clock, bed, get w() { return w }, get s() { return w.state }, get f(): Farm { return w.grown.part<Farm>('farm')! }, get p(): Pets { return w.grown.part<Pets>('pets')! },
    again(grow: Grow[]) { w.save(); w.stop(); setGrow(grow); w = open(); return w },
    fit() { const s = w.state, now = clock.now(); Object.assign(s.body, { food: 85, water: 85, health: 100, wet: 0, warm: 90 }); s.relieved = s.washed = s.ate = s.drank = now; s.woke = now - HOUR },
    /** Time goes on, and his body needs nothing. */
    async pass(hours: number, each?: () => void) { for (let k = 0; k < hours; k += 0.25) { all.fit(); await clock.run(clock.now() + HOUR / 4); each?.() } },
    async to(hour: number) { await all.pass(((hour - hourOf(clock.now()) + 24) % 24)) },
    async done() { for (let k = 0; k < 400 && w.state.activity.kind !== 'idle'; k++) await clock.run(clock.now() + 20_000); all.fit() },
    async act(action: string, things: string[] = [], more: Act = {}) { const says = w.making.tries.attempt({ action, things, ...more }); await all.done(); return says },
    async take(what: string) { const says = w.making.tries.gather(what); await all.done(); return says },
    key: (is: FarmStuff) => all.f.stuff.key(is, true)!,
    n: (is: string) => all.f.stuff.n(is),
    /** All rows are so far. */
    grown(v: number) { w.state.rows = w.state.rows.map(r => r && { ...r, grown: v, wet: 1 }) },
    async away(days: number) { const { x, z } = w.state; w.state.x += 40; await all.pass(days * 24); Object.assign(w.state, { x, z, activity: { kind: 'idle' } }); w.changed() },
    facts() { const out = all.f.tell(w.state, clock.now()).map(o => o.text); for (const o of out) told.add(o); return out },
    last: () => w.state.events.at(-1)?.text,
  }
  return all
}
const row = (a: ReturnType<typeof life>, i: number) => a.f.file.beds[a.bed.id]!.rows[i]!

test('the rules: warmth, water, light, weeds, soil and good seeds decide how fast it grows, and what one row gives', () => {
  const good = { air: 16, light: true, wet: 1, weeds: 0, tired: 0, kin: 0 }, v = speed(good)
  for (const worse of [{ air: 8 }, { light: false }, { wet: 0 }, { weeds: 1 }, { tired: 1 }]) assert(speed({ ...good, ...worse }) < v, JSON.stringify(worse))
  assert.equal(speed({ ...good, air: 2 }), 0, 'in the cold it waits'); assert(speed({ ...good, kin: 1 }) > v)
  assert.deepEqual([0, 0.05, 0.1, 0.3, 0.7, 1].map(stageOf), [0, 0, 1, 2, 3, 4])
  const best = { size: 1, eaten: 0, thirst: 0, tired: 0, kin: 0 }
  for (const c of FIELD) { const y = yieldOf(c, best); assert(y >= 4 && yieldOf(c, { ...best, eaten: 0.6 }) < y && yieldOf(c, { ...best, eaten: 0.8, thirst: 1, tired: 1 }) >= 1, c); assert(DAYS[c] >= 8 && DAYS[c] <= 11) }
  assert(tires(0, 'carrots', 'carrots') > tires(0, 'carrots', 'grain')); assert.equal(tires(0.3, 'beans', ''), 0)
})
test('each of the six is sown with its own seed, and what he sows is what grows', async t => {
  const seeds: [FarmStuff | 'beans', string, string][] = [['carrot seeds', 'carrots', 'carrots'], ['cabbage seeds', 'cabbage', 'cabbage'], ['onion', 'onions', 'onion'], ['potato', 'potatoes', 'potato'], ['beans', 'beans', 'beans'], ['grain', 'grain', 'grain ears']]
  for (const [is, crop, fruit] of seeds) {
    const a = life(t); heap(a.w, { [is === 'beans' ? is : a.key(is)]: 3 })
    const says = await a.act('plant', [stuff(is === 'beans' ? is : a.key(is)).many], { on: 'garden bed' })
    assert.match(says, /earth is over (it|them) now/, crop); assert.equal(a.last(), `Planted ${crop} in the garden`)
    assert.equal(a.f.crop(a.s.rows[0]!.what), crop); assert.match(a.f.garden(), new RegExp(`a dark row with ${crop} in it`))
    a.grown(1); await a.pass(0.5); assert.match(a.f.garden(), new RegExp(`ripe (gold )?${crop}`))
    assert.match(await a.take(crop), /^You took \d/); assert(a.n(fruit) >= 3, crop); assert.equal(a.s.rows[0], null); assert(a.s.events.slice(-3).some(e => e.text.startsWith('Harvested ')))
  }
})
test('it grows by itself in five stages in about nine to twelve days, he sees each, and it needs water', async t => {
  const a = life(t), b = life(t), seen = new Set<string>()
  setGrow(ON); heap(a.w, { beans: 1 }); await a.act('sow', ['beans'])
  let days = 0
  for (; days < 14 && a.s.rows[0]!.grown < 1; days += 0.25) { await a.pass(6); a.s.rows[0]!.wet = 1; seen.add(/^\nIn your garden there (?:is|are) (.+?)( and (an? )?open|, )/.exec(a.f.garden())?.[1] ?? a.f.garden()) }
  assert(days > 6 && days < 11, `${days} days`); assert.deepEqual([...seen], ['a dark row with beans in it', 'small beans with two leaves', 'young beans that begin to climb', 'beans in flower', 'ripe beans'])
  heap(b.w, { beans: 1 }); await b.act('sow', ['beans']); b.s.sky = [{ from: T0, until: T0 + 30 * DAY, rain: 0 } as never]
  b.s.rows[0]!.wet = 0.05
  await b.pass(24); const dry = b.s.rows[0]!
  assert(dry.grown < 0.12 || dry.wet > 0, 'dry earth stops it, or it rained'); assert(row(b, 0))
})
test('the wild ones: a place has always the same one, he sees it before he takes it, and roots or seeds bring it along', async t => {
  const a = life(t, { day: 20 }), all = sourcesNear(LAND.at, 100), found = new Set<string>()
  for (const src of all.filter(o => o.what === 'seeds' || o.what === 'roots')) {
    Object.assign(a.s, { x: src.at[0] + 0.5, z: src.at[1], activity: { kind: 'idle' }, carry: {}, heaps: [] })
    const near = a.f.shows().wild.find(o => o.id === src.id)
    if (!near || found.has(near.crop)) continue
    found.add(near.crop); assert(a.facts().length, near.crop)
    const says = a.w.making.tries.gather(src.what); assert.match(says, /You (lay|shake)/, says); await a.done()
    assert(!a.f.shows().wild.some(o => o.id === src.id), 'it is taken'); assert(a.s.heaps.length)
  }
  assert(found.size >= 5, [...found].join()); assert(found.has('potatoes') && found.has('grain') && found.has('beans'))
  // By its name, and it comes back only after a long time.
  const wild = a.f.shows().wild[0]!; Object.assign(a.s, { x: wild.x + 0.5, z: wild.z, carry: {}, heaps: [], activity: { kind: 'idle' } })
  assert.match(await a.take(wild.crop), /^You took \d/); await a.pass(24 * 13); assert(!a.f.shows().wild.some(o => o.id === wild.id)); await a.pass(24 * 2); assert(a.f.shows().wild.some(o => o.id === wild.id))
})
test('in winter nothing wild stands there', t => { const a = life(t, { day: 40 }); assert.deepEqual(a.f.shows().wild, []) })
test('weeds come and slow it, and he pulls them in his own words', async t => {
  const a = life(t); heap(a.w, { beans: 9 }); await a.act('plant', ['beans']); a.grown(0.4)
  for (const [act, things, more] of [['use', ['weeds'], { idea: 'pull the weeds out' }], ['dig', ['weeds'], { on: 'garden bed' }], ['weed', [], {}]] as [string, string[], Act][]) { a.f.file.beds[a.bed.id]!.weeds = 0.8; assert.match(a.f.garden(), /Weeds stand thick/); assert.match(await a.act(act, things, more), /pull the weeds out/); assert(a.f.file.beds[a.bed.id]!.weeds < 0.05); assert.equal(a.last(), 'Pulled weeds out of the garden') }
  a.f.file.beds[a.bed.id]!.weeds = 0.8; assert.match(await a.take('weeds'), /pull the weeds/); assert.match(await a.take('weeds'), /Hardly a weed/)
})
test('the earth gets tired of the same plant, and beans, dung and ash and rest make it good', async t => {
  const a = life(t), m = () => a.f.file.beds[a.bed.id]!
  heap(a.w, { [a.key('potato')]: 20, beans: 4 })
  for (let i = 0; i < 3; i++) { await a.act('plant', ['potatoes']); a.grown(1); await a.take('potatoes') }
  assert(m().tired[0]! > 0.8); assert(a.facts().some(o => /earth in your garden is pale/.test(o)))
  heap(a.w, { [a.key('dung')]: 2, [a.key('ash')]: 1 }); const was = m().tired[0]!
  assert.match(await a.act('spread', ['dung'], { on: 'the garden bed' }), /dark and crumbly/); const then = m().tired[0]!; assert(then < was - 0.4); await a.act('spread', ['ash'], { on: 'the soil' }); assert(m().tired[0]! < then)
  m().tired = [0.6, 0.6, 0.6]; await a.act('plant', ['beans']); a.grown(1); assert.match(await a.take('beans'), /small white knots/); assert(m().tired[0]! < 0.35)
  const rest = m().tired[1]!; await a.pass(48); assert(m().tired[1]! < rest)
})
test('a hare and birds eat while he is away and leave a trace, never all of it. Beside him nothing comes', async t => {
  const a = life(t); heap(a.w, { [a.key('cabbage seeds')]: 3, [a.key('grain')]: 1 }); await a.act('plant', ['cabbage seeds']); await a.act('plant', ['grain']); a.grown(0.5)
  await a.pass(48); assert.deepEqual([row(a, 0).eaten, row(a, 1).eaten], [0, 0])
  for (let i = 0; i < 8; i++) { await a.away(1); a.s.rows[1]!.grown = 1; if (row(a, 0).eaten && row(a, 1).eaten) break }
  assert(row(a, 0).eaten > 0.05 && row(a, 0).eaten <= 0.8); assert(row(a, 1).eaten > 0)
  await a.to(12); a.f.file.beds[a.bed.id]!.trace!.at = a.clock.now(); assert(a.facts().some(o => /bitten off|picked at|gnawed/.test(o)))
})
/** A ring round the garden, or a pen. */
function ring(a: ReturnType<typeof life>, r: Ring, but = 0) { for (const p of slots(r).slice(but)) thing(a.w, 'fence', p); a.f.file.rings.push(r); a.w.changed() }
const round = (b: Built): Ring => ({ id: `r${b.id}`, x: b.x, z: b.z, turn: b.turn, w: 3.2, d: 1.6, bed: b.id })
test('a fence that is closed all round keeps the hare out. With a gap it does not, and birds fly over it', async t => {
  t.mock.method(Math, 'random', () => 0.42) // the same days each time
  const a = life(t), open = life(t); setGrow(ON); a.f.file.dice = open.f.file.dice = 0
  for (const o of [a, open]) { heap(o.w, { [o.key('cabbage seeds')]: 1, [o.key('grain')]: 1 }); await o.act('plant', ['cabbage seeds']); await o.act('plant', ['grain']); o.grown(0.5) }
  ring(a, round(a.bed)); ring(open, round(open.bed), 1)
  assert(a.f.shut(a.bed) && !open.f.shut(open.bed)); assert(a.f.shows().beds[0]!.shut && !open.f.shows().beds[0]!.shut); assert(a.facts().some(o => /no side of it is open/.test(o))); assert(open.facts().some(o => /along a part/.test(o)))
  for (const o of [a, open]) { await o.away(8); o.s.rows[1]!.grown = 1; await o.away(3) }
  assert.equal(row(a, 0).eaten, 0); assert(row(open, 0).eaten > 0); assert(row(a, 1)?.eaten !== 0)
  assert.match(a.w.making.tries.gather('cabbage'), /cabbage/); // he reaches over it
})
test('he builds the fence round his garden piece by piece, each one at its place, and it ends closed', async t => {
  const a = life(t)
  for (let i = 0; i < 7 && !a.f.shut(a.bed); i++) {
    a.s.carry = {}; a.s.heaps = []; heap(a.w, { stick: 12, vine: 12 })
    const says = await a.act('tie', ['3 sticks', '6 vines'], { idea: 'a fence round the garden bed' }); assert.match(says, /began the fence|stands? /, says)
    for (let k = 0; k < 5; k++) { const b = a.s.built.filter(isFence).at(-1)!; if (b.left <= 0) break; a.w.making.tries.goOn('fence', 4); await a.done() }
    const at = a.s.built.filter(isFence).at(-1)!, side = slots(round(a.bed)).filter(p => free(round(a.bed), a.s.built).includes(p) === false); assert(side.length >= i + 1, 'it stands in the ring'); assert(at.left <= 0)
    const next = free(round(a.bed), a.s.built).sort((p, q) => Math.hypot(p.x - a.s.x, p.z - a.s.z) - Math.hypot(q.x - a.s.x, q.z - a.s.z))[0]
    if (next && i === 2) { const [x, z] = [a.bed.x + (next.x - a.bed.x) * 2, a.bed.z + (next.z - a.bed.z) * 2.2]; if (!a.w.grown.part) break; Object.assign(a.s, { x, z }) }
  }
  assert(a.f.shut(a.bed)); assert.equal(a.s.built.filter(isFence).length, 6)
})
test('a figure keeps the birds away for some days, and then they are used to it', async t => {
  const a = life(t); heap(a.w, { [a.key('grain')]: 1 }); await a.act('plant', ['grain']); a.grown(1); a.f.file.beds[a.bed.id]!.rows[0]!.ripe = 0
  thing(a.w, 'figure', { x: a.bed.x + 2, z: a.bed.z, turn: 0 }, { name: 'straw man' }); ring(a, round(a.bed))
  await a.away(4.5); assert.equal(row(a, 0).eaten, 0); await a.away(5); assert(!row(a, 0) || row(a, 0).eaten > 0)
  await a.to(12); assert(a.facts().some(o => o === 'There are droppings of birds on the straw man beside your garden.'))
})
test('grain dries on the stem, and what stays too long falls out. Frost takes the rest', async t => {
  const a = life(t); heap(a.w, { [a.key('grain')]: 1, beans: 1 }); await a.act('plant', ['grain']); await a.act('plant', ['beans']); a.grown(1)
  for (let i = 0; i < 6 && !(row(a, 0).dry >= 40); i++) await a.pass(24)
  assert.match(a.f.garden(), /dry pale grain.*dry beans in brown pods/); assert(a.f.shows().beds[0]!.rows[0]!.stem)
  await a.take('grain'); assert(a.n('dry grain ears') >= 5); await a.pass(24 * 9); assert.equal(a.s.rows[1], null, 'the pods are empty')
  const w = life(t, { day: 39 }); heap(w.w, { [w.key('cabbage seeds')]: 1 }); await w.act('plant', ['cabbage seeds']); w.grown(0.9); await w.pass(24 * 5); assert(!w.s.rows[0] || row(w, 0).eaten > 0.4)
})
test('from the first wild seed to the bread, by his own paws', async t => {
  const a = life(t, { day: 16 }); let days = a.clock.now()
  const src = (() => { for (const o of sourcesNear(LAND.at, 100)) { if (o.what !== 'seeds') continue; Object.assign(a.s, { x: o.at[0] + 0.5, z: o.at[1] }); const w = a.f.shows().wild.find(w => w.id === o.id); if (w?.crop === 'grain') return o } throw new Error('no grain here') })()
  assert(a.facts().some(o => /thin stalks with heavy ears/.test(o)))
  assert.match(await a.take('grain'), /^You took 3 bunches of dry grain ears/); assert(src)
  assert.match(await a.act('hit', ['dry grain ears']), /grains jump out/); assert.equal(a.n('grain'), 3)
  Object.assign(a.s, { x: a.bed.x, z: a.bed.z - 1.1, heading: 0 })
  for (let i = 0; i < 3; i++) assert.match(await a.act('plant', ['1 handful of grain'], { on: 'the garden bed' }), /over it now/)
  let water = 0
  for (let k = 0; k < 60 && !a.s.rows.every(r => r!.grown >= 1); k++) { await a.pass(6); if (a.s.rows.some(r => r!.wet <= 0)) { assert.equal(a.w.water(), 'You watered the plants.'); await a.done(); water++ } if (/Weeds/.test(a.f.garden())) await a.act('weed') }
  for (let k = 0; k < 6 && !(row(a, 0).dry >= 40); k++) await a.pass(12)
  assert.match(await a.act('cut', ['grain'], { on: 'garden bed' }), /cut the dry stalks/); await a.take('grain'); await a.take('ripe grain')
  days = (a.clock.now() - days) / DAY; assert(days > 9 && days < 16, `${days} days`); assert(water < 9)
  const ears = a.n('dry grain ears'); assert(ears >= 15, `${ears}`)
  a.s.x += 0; heap(a.w, { 'flat stone': 1, stone: 1 })
  await a.act('hit', ['8 dry grain ears']); await a.act('use', ['dry ears of grain'], { idea: 'to get the grains out' }); assert(a.n('grain') >= 14)
  assert.match(await a.act('rub', ['6 handfuls of grain'], { on: 'flat stone', idea: 'flour' }), /fine white flour/); assert.equal(a.n('flour'), 6)
  assert.match(await a.act('press', ['flour', 'water']), /no water here/)
  thing(a.w, 'stone basin', { x: a.s.x - 1, z: a.s.z, turn: 0 }, { water: 1 })
  assert.match(await a.act('press', ['flour', 'water'], { idea: 'dough' }), /one soft, smooth lump/); assert.equal(a.n('dough'), 3)
  assert.match(await a.act('cook', ['dough']), /No fire burns here/); fire(a.w)
  assert.match(await a.act('cook', ['dough'], { on: 'the hot flat stone' }), /hisses on it/); assert.equal(a.n('flat bread'), 3); assert.equal(a.last(), 'Baked flat bread')
  a.s.body.food = 30; assert.match(a.w.eat('bread'), /^You ate 1 flat bread|^You ate \d flat bread/)
})
test('the seeds of the best plants give a little better ones', async t => {
  const a = life(t); heap(a.w, { [a.key('carrot seeds')]: 1 }); await a.act('plant', ['carrot seeds']); a.grown(1)
  assert.match(await a.act('cut', ['carrots'], { idea: 'save the seeds of the best plants' }), /largest and strongest/); assert(a.s.rows[0], 'the row still stands'); assert(a.f.file.kin.carrots! > 0.2); assert(row(a, 0).eaten > 0.2); assert.equal(a.n('carrot seeds'), 2)
  await a.take('carrots'); await a.act('plant', ['carrot seeds']); assert(row(a, 0).kin > 0.2)
})
test('to let work fall in the middle changes nothing in the bed', async t => {
  const a = life(t); heap(a.w, { beans: 1 }); await a.act('plant', ['beans']); a.grown(1); a.f.file.beds[a.bed.id]!.weeds = 0.9
  a.w.making.tries.gather('beans'); assert.equal(a.s.activity.kind, 'try'); a.s.activity = { kind: 'idle' }; a.w.changed('Woke up'); assert(a.s.rows[0]); assert.equal(a.f.file.doing, undefined); assert.equal(a.f.file.beds[a.bed.id]!.weeds, 0.9)
  // And over a stop of the program it ends as he began it.
  a.w.making.tries.gather('beans'); a.again(ON); await a.clock.run(a.clock.now() + HOUR); assert.equal(a.s.rows[0], null)
})

// ---- his life

test('a row from before keeps its old speed, and with the switch off again, or in the older program, the same rows go on', async t => {
  const a = life(t, { grow: ON.filter(g => g !== 'farm') }); heap(a.w, { seeds: 3 }); await a.act('plant', ['seeds']); const was = a.s.rows[0]!; await a.pass(8)
  assert.equal(existsSync(join(a.dir, 'farm.json')), false)
  a.again(ON); await a.pass(1); assert(row(a, 0).old); const g = a.s.rows[0]!; g.wet = 1; const from = g.grown; await a.pass(12); assert(a.s.rows[0]!.grown - from > 0.1, 'it grows as fast as before'); assert.equal(a.s.rows[0]!.planted, was.planted)
  heap(a.w, { [a.key('cabbage seeds')]: 1 }); await a.act('plant', ['cabbage seeds']); a.s.rows[1]!.wet = 1; const cabbage = a.s.rows[1]!.what!
  a.again(ON.filter(g => g !== 'farm')); a.s.rows[1]!.wet = 1; await a.pass(24 * 3, () => { for (const r of a.s.rows) if (r) r.wet = 1 }); assert.equal(a.s.rows[1]!.what, cabbage); assert.equal(a.s.rows[1]!.grown, 1); assert.match(a.w.describe(), /ripe .*cabbage/); assert(!/~/.test(a.w.describe()))
  assert.match(await a.take('cabbage'), /^You (took|have) \d/)
  a.again(ON); await a.pass(1); assert.equal(a.s.rows[1], null)
})
test('a broken, an empty or a strange file costs him nothing but what was only in it', async t => {
  const a = life(t); heap(a.w, { beans: 2 }); await a.act('plant', ['beans']); a.grown(0.5); a.w.save()
  for (const text of ['{ "v": 1, "beds": ', '', '[]', '{"beds":{"b1":null,"b2":{"rows":"x","tired":3}},"rings":[null,{"x":"a"}],"gates":7,"doing":{},"kin":null,"taken":[],"seen":4,"at":"now"}']) {
    a.w.stop(); a.w.save(); writeFileSync(join(a.dir, 'farm.json'), text); const w = a.again(ON) && a.w; void w; await a.pass(1); assert.equal(a.s.rows[0]!.what, 'beans'); assert(a.s.rows[0]!.grown >= 0.5); assert.match(a.f.garden(), /beans/)
  }
  rmSync(join(a.dir, 'farm.json')); a.again(ON); await a.pass(1); assert(a.s.rows[0])
})
test('a long time without him makes nothing ripe at once, and nothing dies or is eaten', async t => {
  const a = life(t); heap(a.w, { [a.key('cabbage seeds')]: 1, beans: 1 }); await a.act('plant', ['cabbage seeds']); await a.act('plant', ['beans']); a.grown(0.3); a.w.save(); a.w.stop()
  const far = new Virtual(a.clock.now() + 60 * DAY); setGrow(ON); const w = new World(a.dir, far.now, far); t.after(() => w.stop())
  await far.run(far.now() + HOUR); const f = w.grown.part<Farm>('farm')!
  assert(w.state.rows[0]!.grown < 0.55 && w.state.rows[1]!.grown < 0.6); assert.equal(f.file.beds[a.bed.id]!.rows[0]!.eaten, 0)
})
test('death and return, waiting, and a clock that jumps leave the field whole', async t => {
  const a = life(t); heap(a.w, { beans: 1 }); await a.act('plant', ['beans']); a.grown(0.3)
  a.s.died = { at: a.clock.now(), why: 'the cold' } as never; await a.clock.run(a.clock.now() + 9 * DAY); a.s.died = undefined as never; a.fit(); a.w.changed(); await a.pass(1); assert(a.s.rows[0]!.grown < 0.6 && a.s.rows[0]!.grown >= 0.3); assert.equal(row(a, 0).eaten, 0)
  const now = a.clock.now(), was = a.s.rows[0]!.grown; a.f.held(5 * DAY); assert(a.f.file.at! <= now); a.f.wentBack(now - DAY, DAY); assert(a.f.file.at! <= now); await a.pass(1); assert(a.s.rows[0]!.grown - was < 0.2, 'a day at the most')
  a.s.waits = { at: a.clock.now(), why: 'money' } as never; const g = a.s.rows[0]!.grown; a.f.pulse(a.s, a.clock.now() + 5 * DAY); assert.equal(a.s.rows[0]!.grown, g); a.s.waits = null
})
test('a window that does not know the switch still reads the rows, and the page gets a small object that stays the same', async t => {
  const a = life(t); heap(a.w, { [a.key('cabbage seeds')]: 1 }); await a.act('plant', ['cabbage seeds'])
  const one = a.w.next.next!.farm; a.w.changed(); assert.equal(a.w.next.next!.farm, one); assert(JSON.stringify(one).length < 1500); assert.deepEqual(one!.beds[0]!.rows.map(r => r?.crop ?? null), ['cabbage', null, null])
  setGrow([]); assert(live(a.s, a.clock.now() + HOUR).rows[0]); setGrow(ON)
})

// ---- with his animals

const cow = (a: ReturnType<typeof life>, x: number, z: number, more: Partial<Being> = {}): Being => { const b: Being = { id: `cow.${a.p.file.all.length + 50}`, kind: 'cow', look: 0, path: [[x, z], [x + 0.001, z]], start: a.clock.now() - 1000, pace: 0.6, then: 'look', until: a.clock.now() + HOUR, job: 'graze', home: [x, z], nature: 'bold', born: T0 - 40 * DAY, span: 250 * DAY, trust: 80, gained: 0, day: 0, days: 5, good: 3, bad: 0, name: null, met: true, his: a.clock.now(), at: a.clock.now(), food: 40, warm: 85, fear: 0, poor: 0, seen: a.clock.now(), ...more }; a.p.file.all = [...a.p.file.all, b]; return b }
const PETS: Grow[] = [...ON, 'pets']
test('his cow eats in the open garden, he sees whose prints they are, and the fence keeps it out', async t => {
  for (const shut of [false, true]) {
    const a = life(t, { grow: PETS }); heap(a.w, { [a.key('cabbage seeds')]: 1 }); await a.act('plant', ['cabbage seeds']); a.grown(0.6); if (shut) ring(a, round(a.bed))
    const b = cow(a, a.bed.x + 5, a.bed.z + 1); await a.pass(40, () => { b.food = Math.min(b.food, 50); b.poor = 0 })
    if (shut) assert.equal(row(a, 0).eaten, 0); else { assert(row(a, 0).eaten > 0.02, `${row(a, 0).eaten}`); a.f.file.beds[a.bed.id]!.trace!.at = a.clock.now(); await a.to(12); assert.equal(a.f.file.beds[a.bed.id]!.trace!.who, 'cow') }
  }
})
test('the page knows which piece of a fence is a gate, open or closed, also after a new start', async t => {
  const a = life(t), gates = () => a.f.shows().gates; ring(a, round(a.bed)); assert.equal(gates(), undefined)
  assert.match(await a.act('use', ['fence'], { idea: 'open the fence' }), /There is an opening/); const [id] = gates()!; assert.equal(gates()!.length, 1); assert(a.s.built.some(b => b.id === id && isFence(b)))
  assert.match(await a.act('use', ['fence'], { idea: 'close the gate' }), /No side is open/); assert.deepEqual(gates(), [id]); a.again(ON); assert.deepEqual(gates(), [id])
  a.s.built = a.s.built.filter(b => b.id !== id); assert.equal(gates(), undefined, 'the piece is gone')
})
test('a pen: it opens and closes, the cow goes in, stays there, and needs food and water', async t => {
  const a = life(t, { grow: PETS }), [x, z] = [a.s.x, a.s.z - 0.2], r: Ring = { id: 'rp', x, z: z - 2, turn: 0, w: 3.2, d: 3.2 }
  a.s.built = a.s.built.filter(b => b !== a.bed); a.s.rows = []; ring(a, r); Object.assign(a.s, { x, z: z + 0.3 })
  await a.to(11); const b = cow(a, x + 1.5, z + 1.5, { food: 60 })
  assert.match(await a.act('use', ['the cow'], { idea: 'let the cow into the pen' }), /fence is closed/)
  assert.match(await a.act('use', ['fence'], { idea: 'open the fence' }), /There is an opening/); assert.equal(a.last(), 'Opened the fence')
  assert.match(await a.act('use', ['the cow'], { idea: 'let the cow into the pen' }), /goes in through the opening/); assert.equal(a.last(), 'Let the cow into the pen')
  await a.pass(0.75); assert(a.f.penned({ x: 0, z: 0 }) === false); assert.match(await a.act('use', ['fence'], { idea: 'close the gate' }), /No side is open/); assert(a.f.penned({ x: b.path.at(-1)![0], z: b.path.at(-1)![1] }), 'it stands in there')
  for (let k = 0; k < 40; k++) { a.f.file.pens.rp!.thirst += 0.5; await a.pass(1) } assert(a.f.penned({ x: b.path.at(-1)![0], z: b.path.at(-1)![1] }), 'and it stays there')
  assert(a.f.bare({ x, z: z - 2 })); const facts = a.facts(); assert(facts.some(o => /There is no water behind the fence/.test(o) || /eaten down to the earth/.test(o)), facts.join())
  b.food = 40; a.s.heaps = [{ id: 'hp', x, z: z - 2, has: { grass: { n: 5, old: 0, wet: 0 } } }]; await a.pass(2); assert(b.food > 44, 'it eats what lies in the pen')
  assert.match(await a.act('lean', ['fence'], { idea: 'open the gate' }), /There is an opening/); assert.match(await a.act('use', ['the cow'], { idea: 'let the cow out of the pen' }), /goes out through the opening/)
})
test('his own sense, that acts without a thought, can eat the new kinds and lay them down', async t => {
  const a = life(t), sense = new Sense(a.w, () => 0.4), eats = (): string | undefined => { for (let i = 0; i < 40; i++) { sense.step(); if (a.s.activity.kind === 'eat') return a.s.activity.what; a.s.activity = { kind: 'idle' } } return undefined }
  a.s.carry = { [a.key('onion')]: { n: 3, old: 0, wet: 0 } } as never; a.s.body.food = 30; assert.equal(eats(), a.key('onion'))
  a.s.activity = { kind: 'idle' }; a.fit(); a.s.carry = { [a.key('onion')]: { n: 3, old: 0, wet: 0 } } as never; assert.match(a.w.making.tries.layDown(stuff(a.key('onion')).many, 'ground'), /^3 onions lie on the ground/)
  a.s.heaps = []; heap(a.w, { [a.key('cooked potato')]: 2, [a.key('grain')]: 2 }); a.s.body.food = 30; assert(!/grain/.test(a.w.eat()), 'raw grain is not his first choice')
})
test('he waters all the beds within his reach, and not only the nearest', async t => {
  const a = life(t), b = thing(a.w, 'garden bed', { x: a.bed.x, z: a.bed.z - 2.2, turn: 0 }); a.w.changed(); a.s.rows = Array.from({ length: 6 }, () => ({ planted: a.clock.now(), grown: 0.3, wet: 0, old: 0, what: 'beans' as const })); Object.assign(a.s, { z: a.bed.z - 1.1 }); a.w.changed(); assert(b.what)
  a.w.water(); await a.done(); assert(a.s.rows.every(r => r!.wet > 0.9))
})
/** Two beds beside each other, too far from one place to reach both. */
const two = (a: ReturnType<typeof life>) => { const b = thing(a.w, 'garden bed', { x: a.bed.x + 3.2, z: a.bed.z, turn: 0 }); a.s.rows = Array.from({ length: 6 }, () => null); a.w.changed(); return b }
test('one work is for the whole garden: water, seeds, weeds and harvest, although he stands beside one bed only', async t => {
  const a = life(t), b = two(a); heap(a.w, { beans: 3, [a.key('cabbage seeds')]: 3 })
  assert.match(await a.act('plant', ['beans', 'cabbage seeds'], { on: 'garden bed' }), /The beans and cabbage seeds lie/); assert.equal(a.last(), 'Planted beans and cabbage in the garden')
  assert.deepEqual(a.s.rows.map(r => a.f.crop(r?.what)).sort(), ['beans', 'beans', 'beans', 'cabbage', 'cabbage', 'cabbage'])
  a.grown(0.5); for (const r of a.s.rows) r!.wet = 0; a.w.water(); Object.assign(a.s, { x: a.bed.x - 0.6 }); await a.done(); assert(a.s.rows.every(r => r!.wet > 0.8), 'what he began to water is wet, also when he took a step')
  for (const o of [a.bed, b]) a.f.file.beds[o.id]!.weeds = 0.9; await a.act('pull', ['weeds']); assert([a.bed, b].every(o => a.f.file.beds[o.id]!.weeds < 0.1))
  a.grown(1); await a.take('beans'); assert.deepEqual(a.s.rows.flatMap(r => (r ? [a.f.crop(r.what)] : [])), ['cabbage', 'cabbage', 'cabbage'])
})
test('a wild one that no way goes to is not where his way leads', t => {
  const a = life(t, { day: 20 }), wild = a.f.shows().wild; assert(wild.length); const near = (a.f as unknown as { source(name: string): unknown }); a.f.file.seen = wild.map(o => o.id)
  const names = ['potatoes', 'onions', 'grain', 'beans', 'carrots', 'cabbage'], open = names.filter(n => near.source(n)); assert(open.length)
  for (let k = 0; k < 16; k++) thing(a.w, 'wall', { x: a.s.x + Math.sin(k * Math.PI / 8) * 2, z: a.s.z + Math.cos(k * Math.PI / 8) * 2, turn: k * Math.PI / 8 })
  a.w.changed(); assert.deepEqual(open.filter(n => near.source(n)), [])
})
test('behind a closed fence an animal of his cannot go away, also when it wants to and he is not there', async t => {
  const a = life(t, { grow: PETS }), r: Ring = { id: 'rp', x: a.s.x, z: a.s.z - 2, turn: 0, w: 3.2, d: 3.2 }; ring(a, r)
  const b = cow(a, r.x, r.z, { food: 4, poor: 70 }); a.s.x += 30; await a.pass(12); assert(b.his !== undefined && b.left === undefined); assert(a.f.penned({ x: b.path.at(-1)![0], z: b.path.at(-1)![1] }))
})
test('snow on the earth is seen, a house is no fence, and marks go when the plants are gone', async t => {
  const a = life(t); heap(a.w, { beans: 1 }); await a.act('plant', ['beans']); a.grown(0.5)
  a.f.file.beds[a.bed.id]!.trace = { who: 'mouse', crop: 'beans', at: a.clock.now() }; assert(a.facts().some(o => /beans in your garden are gnawed. The marks of small teeth are in them/.test(o))); a.s.rows = [null, null, null]; assert(!a.facts().some(o => /gnawed/.test(o)))
  a.s.born = a.clock.now() - 44 * DAY; assert.match(a.f.garden(), /Snow lies on the earth/); assert(!/damp|open\./.test(a.f.garden()), a.f.garden())
  const h = house(a.w); Object.assign(a.bed, { x: h.x, z: h.z }); Object.assign(a.s, { x: h.x, z: h.z + 0.6 }); a.w.changed(); assert(!a.facts().some(o => /fence/i.test(o)))
})
test('no sentence of the field is advice, a number or a word of a machine', () => { assert(told.size > 6); assert.deepEqual([...told].filter(o => !isFact(o)), []) })
test('the new kinds have words that he can read, and none has the words of another', () => { const all = Object.values(FARM_KINDS).map(k => k.one); assert.equal(new Set(all).size, all.length); assert(all.every(o => !/\d|~/.test(o))) })
void cpSync; void readFileSync
