/** The places that keep his things: how dry, cool, high and closed each one is, what dries on the rack and the line, and who can come to it. */
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { go, heap, settle, shelter, spot, thing } from './home.ts'
import { upgrade } from '../src/server/upgrade.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, MINUTE } from '../src/shared/clock.ts'
import { growsIn, setGrow } from '../src/shared/grow.ts'
import { stuff, type FormName, type Have } from '../src/shared/craft.ts'
import { homesOf, vesselOf, type Batch, type Built, type Goods, type Heap } from '../src/shared/made.ts'
import { belongings } from '../src/shared/belongings.ts'
import { live, type State } from '../src/shared/state.ts'
import { ages, dampOf, dried, dryness, fallsThrough, hangs, inOn, inside, joined, placeAt, reaches, roomIn } from '../src/shared/store.ts'

const START = Date.UTC(2026, 5, 10, 8)
function world(t: TestContext): World {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START })
  const w = new World(mkdtempSync(join(tmpdir(), 'ai-store-')))
  t.after(() => w.stop())
  const [x, z] = spot(3, 3); Object.assign(w.state, { x, z, heading: 0 }); w.state.heaps = []
  return w
}
/** The state of this moment: the world puts a new one in its place while time goes by. */
const now = (w: World) => new Proxy({} as State, { get: (_, k) => w.state[k as keyof State], set: (_, k, v) => { (w.state as Record<PropertyKey, unknown>)[k] = v; return true } })
/** Goes on with a work until it is done. */
const ends = (t: TestContext, w: World) => { const { x, z } = w.state; settle(t, w); for (let i = 0; i < 20 && w.state.built.some(b => b.left > 0); i++) { Object.assign(w.state, { x, z, relieved: w.now() }); w.making.tries.goOn(); settle(t, w) } } // an animal or his belly can end a part of the work, and then he may stand somewhere else
const one = (n: number, more: Partial<Batch> = {}): Batch => ({ n, old: 0, wet: 0, ...more })
const built = (what: FormName, at: { x: number; z: number }, more: Partial<Built> = {}): Built => ({ id: 'k', what, name: what, x: at.x, z: at.z, turn: 0, craft: 0.7, at: 0, mix: {}, work: 1, left: 0, wear: 0, ...more })
const own = (how: Built['how'], parts: Have) => ({ how, mix: { body: { of: Object.keys(parts)[0]!, n: 1, has: 1, need: 1, fit: 0.6, parts } } }) as Partial<Built>
const [X, Z] = spot(3, 3), open = { x: X, z: Z }
const at = (b: Built) => placeAt([b], { ...open, in: b.id }), GROUND = placeAt([], open)
const tried = (w: World, action: string, things: string[], more: { on?: string; idea?: string } = {}) => w.making.tries.attempt({ action, things, ...more })
const holds = (w: World, b: Built): Goods => w.state.heaps.find(h => h.in === b.id)?.has ?? {}
const names = (g: Goods) => Object.fromEntries(Object.entries(g).map(([k, b]) => [k, b.n]))

test('one rule: what a place is and where it stands gives it its four qualities', () => {
  const [ground, shelf, box, rack] = [GROUND, at(built('shelf', open)), at(built('box', open)), at(built('drying rack', open))]
  assert(ground.high === 0 && ground.closed === 0 && ground.rain > 0.5)
  assert(shelf.high > ground.high && rack.high > shelf.high && box.closed === 1)
  assert(box.dry === 1 && shelf.dry < 0.5 && rack.dry < 0.5, 'rain falls on a shelf in the open, and not into a box')
  assert(ages(ground, 1) > ages(shelf, 1) && ages(box, 1) === 0.5, 'food on the ground gets old sooner')
  assert(ages({ ...ground, cool: 1 }, 1) < 0.5 && ages({ ...ground, cool: 1 }, 0.35) <= 0.35, 'where it is cool it keeps longer')
  assert(reaches('fox', ground) && reaches('mouse', ground) && reaches('mouse', shelf) && !reaches('mouse', box) && !reaches('fox', rack) && !reaches('mouse', rack))
  assert.deepEqual([inOn(built('shelf', open), 'shelf'), inOn(built('box', open), 'box'), inOn(built('drying rack', open), 'rack')], ['on the shelf', 'in the box', 'on the rack'])
})

test('what he invented keeps things as far as its parts say so', () => {
  const net = built('own', open, own('weave', { vine: 6 })), tray = built('own', open, own('tie', { board: 3, stick: 6, vine: 2 })), kite = built('own', open, own('tie', { stick: 2, vine: 1 }))
  assert(roomIn(net) > 0 && inOn(net, 'net') === 'in the net' && at(net).closed > 0)
  assert(roomIn(tray) > 0 && inOn(tray, 'tray') === 'on the tray' && at(tray).high > 0)
  assert.equal(roomIn(kite), 0); assert.equal(roomIn({ ...net, left: 0.5 }), 0, 'what is not done keeps nothing')
  // With "sense" a low row of sticks that is bound at both ends carries something too. Two sticks, a loose row and one with poles do not.
  const row = (how: 'tie' | 'weave' | 'hang', parts: Record<string, number>, fit?: number) => { const b = built('own', open, own(how, parts)); return fit === undefined ? b : { ...b, mix: { body: { ...b.mix.body!, fit } } } }
  assert.equal(roomIn(row('tie', { stick: 5, vine: 2 }, 1)), 0); setGrow(['drive', 'needs', 'pace', 'sense'])
  try {
    for (const b of [row('tie', { stick: 5, vine: 2 }, 1), row('tie', { stick: 4, vine: 1, grass: 1 }, 0.8), row('weave', { stick: 6, vine: 3 }, 0.5)]) { assert(roomIn(b) >= 1); assert.equal(inOn(b, 'tray'), 'on the tray'); assert(fallsThrough(b, 'nuts') && !fallsThrough(b, 'roots') && !fallsThrough(b, 'fish')); assert.equal(at(b).high, 0) }
    for (const b of [row('tie', { stick: 2, grass: 2 }, 1), row('weave', { stick: 1, vine: 2 }, 0.5), row('tie', { stick: 5, vine: 2 }, 0.2), row('tie', { stick: 5, vine: 1 }, 1), row('hang', { stick: 5, vine: 2 }, 1), row('tie', { stick: 4, pole: 1, vine: 3 }, 1)]) assert.equal(roomIn(b), 0)
  } finally { setGrow([]) }
})

test('food dries by itself in about a day of sun and wind, and not in rain or at night without a fire', () => {
  const rack = at(built('drying rack', open)), day = { wet: 0, sun: true, fire: 0, air: 15, wind: 0.4 }, k = dryness(rack, day)
  assert(k > 0.6); assert.equal(dryness(rack, { ...day, wet: 0.6 }), 0); assert.equal(dryness(rack, { ...day, sun: false }), 0)
  assert(dryness(rack, { ...day, sun: false, fire: 0.6 }) > 0.3, 'the smoke of a fire helps at night too'); assert(dryness({ ...rack, rain: 0, dry: 1 }, { ...day, wet: 0.6 }) > 0, 'under a roof the rain does not come to it')
  const done: string[] = [], g = dried({ fish: one(3), nuts: one(2) }, 5, k, done); assert(g.fish!.air! > 0.3 && g.fish!.air! < 0.8); assert.equal(g.nuts!.air, undefined)
  assert.deepEqual(names(dried(dried(g, 5, k, done), 5, k, done)), { 'dried fish': 3, nuts: 2 }); assert.deepEqual(done, ['fish'])
  assert.deepEqual(joined({ fish: one(1, { air: 0.8 }) }, 'fish', one(1)).fish, { n: 2, old: 0, wet: 0, air: 0.4 })
  assert.deepEqual(['fish', 'herbs', 'dried fish', 'grass', 'rope', 'cloth', 'stone axe', 'cloth blanket'].filter(k => !hangs(k)), []); assert.deepEqual(['stone', 'log', 'clay', 'nuts', 'seeds', 'board', 'pot', 'stick', 'sharp stone'].filter(hangs), [])
  assert.deepEqual([one(1), one(1, { air: 0.5 }), one(1, { air: 0.9 }), one(1, { wet: 0.8 })].map(b => dampOf('fish', b, true)), ['still fresh and wet inside', 'still damp', 'almost dry', 'wet'])
})

test('he builds a rack without any edge, hangs fish on it, and after a day it is hard and dry', t => {
  const w = world(t), s = now(w)
  heap(w, { stick: 6, vine: 2, fish: 3, stone: 1 })
  assert.match(tried(w, 'tie', ['6 sticks', '2 vines'], { idea: 'a rack to dry fish on' }), /You began the drying rack/); ends(t, w)
  const rack = s.built.find(b => b.what === 'drying rack')!; assert.equal(rack.left, 0)
  assert.match(w.lookAt('drying rack'), /Nothing hangs on it\./)
  assert.match(tried(w, 'hang', ['3 fish'], { on: 'the drying rack' }), /^3 fish hang on the drying rack now\. The wind goes round them\.$/); settle(t, w)
  assert.deepEqual(names(holds(w, rack)), { fish: 3 }); assert.match(w.describe(), /On the drying rack: 3 fish \(still fresh and wet inside\)\./)
  assert.match(tried(w, 'hang', ['1 stone'], { on: 'the rack' }), /The stone does not hang there\. It falls down at once, and you take it up again\./)
  assert.match(w.making.pickUp(rack), /There are things on the drying rack/)
  let damp = false
  const end = w.now() + 1.6 * DAY
  while (w.now() < end && !holds(w, rack)['dried fish']) { t.mock.timers.tick(10 * MINUTE); s.sky = []; s.body.food = s.body.water = 90; damp ||= /still damp/.test(w.lookAt('drying rack')); w.describe() }
  assert(damp, 'he saw it half dry'); assert.deepEqual(names(holds(w, rack)), { 'dried fish': 3 }); assert(w.now() < end)
  assert.match(w.lookAt('drying rack'), /The food there is hard and dry/)
  t.mock.timers.tick(5 * MINUTE); assert(s.ways.some(o => o.key === 'dried' && o.of.includes('fish')), 'he knows this way now')
  assert.match(w.making.tries.gather('dried fish'), /3 dried fish/)
})

/** Weather that was sent, so that no test waits for the real one. */
const sky = (kind: 'rain' | 'sun', from: number, hours: number) => [{ kind, from: from - HOUR, until: from + (hours + 1) * HOUR }] as State['sky'] & object
/** Some hours of a heap, with nothing else in the world. */
function hours(w: World, b: Built[], h: Omit<Heap, 'id'>, n: number, kind: 'rain' | 'sun', more: Partial<State> = {}): { has: Goods; news: string[] } {
  const at = w.now(), s: State = { ...w.state, x: X + 60, news: [], fires: [], built: b, heaps: [{ id: 'h', ...h }], sky: sky(kind, at, n), body: { ...w.state.body, at, food: 90, water: 90, warm: 90, health: 90 }, ...more }, end = live(s, at + n * HOUR)
  return { has: end.heaps[0]?.has ?? {}, news: end.news }
}

test('a rack in the rain dries nothing, and the food gets old there', t => {
  const w = world(t), rack = built('drying rack', open), on = { ...open, in: 'k', has: { fish: one(2) } }
  const sun = hours(w, [rack], on, 6, 'sun'), rain = hours(w, [rack], on, 6, 'rain')
  assert(sun.has.fish!.air! > 0.4, `${sun.has.fish!.air}`); assert.equal(rain.has.fish!.air, undefined); assert(rain.has.fish!.wet > 0.5 && rain.has.fish!.old > sun.has.fish!.old)
  assert.equal(hours(w, [rack], on, 60, 'rain').has.fish, undefined, 'in days of rain it goes bad'); assert.deepEqual(names(hours(w, [rack], on, 30, 'sun').has), { 'dried fish': 2 })
  assert.match(hours(w, [rack], on, 30, 'sun', { x: X, z: Z }).news.join(), /The fish on the drying rack is hard and dry now\./); assert.equal(hours(w, [rack], on, 30, 'sun').news.length, 0, 'nobody sees it from far away')
  const lies = (b: Built[], h = {}) => hours(w, b, { ...open, ...h, has: { fish: one(1) } }, 6, 'sun').has.fish!.old
  assert(lies([]) > lies([built('box', open)], { in: 'k' }), 'in a box it keeps longer than on the ground')
})

test('a line under the roof of his shelter: bundles, food and small tools hang there, dry, and it falls down with the roof', t => {
  const w = world(t), s = now(w), h = shelter(w); Object.assign(s, { x: h.x, z: h.z })
  heap(w, { vine: 3, herbs: 5, reed: 4, 'stone axe': 1, mushrooms: 6 })
  assert.match(tried(w, 'hang', ['2 vines'], { idea: 'a line under the roof to hang things on' }), /You began the line/); ends(t, w)
  const line = s.built.find(b => b.what === 'line')!; assert.equal(line.left, 0); assert.equal(line.site, undefined)
  assert.equal(homesOf(s.built).length, 1); assert.equal(homesOf(s.built)[0]!.parts.length, 2, 'it is no part of the home')
  assert.match(tried(w, 'hang', ['5 bunches of herbs', '4 reeds', '1 stone axe'], { on: 'the line' }), /5 bunches of herbs, 4 reeds and 1 stone axe hang on the line now\./); settle(t, w)
  assert.match(w.making.tries.layDown('', 'on the line'), /You carry nothing/); s.carry = { mushrooms: one(2) }
  assert.match(w.making.tries.layDown('mushrooms', 'on the line'), /2 mushrooms hang on the line now/); settle(t, w)
  assert(placeAt(s.built, { x: line.x, z: line.z, in: line.id }).dry > 0.6)
  assert.match(tried(w, 'hang', ['1 vine'], { idea: 'a line under the roof' }), /You have no|nothing holds|under this roof already|tears/); settle(t, w)
  s.sky = sky('rain', w.now(), 5); t.mock.timers.tick(HOUR); assert((holds(w, line).herbs ?? holds(w, line)['dried herbs'])!.wet < 0.7, 'most of the rain does not come to it')
  s.built = s.built.filter(b => b.what !== 'cover'); s.news = []; Object.assign(s, { x: h.x, z: h.z })
  t.mock.timers.tick(HOUR / 2); assert.match(s.news.join(), /The line has no roof over it any more, and it fell down\. What hung on it lies on the ground\./)
  assert(!s.built.some(b => b.what === 'line')); const lies = s.heaps.find(o => Math.hypot(o.x - line.x, o.z - line.z) < 0.01)!
  assert(!lies.in && lies.has['stone axe'] && lies.has.vine, JSON.stringify(lies.has))
})

test('a line has nothing to hang from in the open, and other words with a vine stay what they were', t => {
  const w = world(t), s = now(w)
  heap(w, { vine: 5, stick: 6 })
  assert.match(tried(w, 'hang', ['2 vines'], { idea: 'a line to dry fish on' }), /There is no roof over you, and the line has nothing to go to/); settle(t, w)
  tried(w, 'weave', ['3 vines'], { idea: 'a strong line' }); settle(t, w); assert(s.carry.rope, 'that is a rope')
  assert(!s.built.length)
})

test('who can come to it: the mouse and the fox come to what lies on the ground, and not to what hangs on the line or the rack', t => {
  const w = world(t), s = now(w), h = shelter(w), line = built('line', h, { id: 'l1' }), rack = built('drying rack', open, { id: 'r1' })
  s.built = [...s.built, line, rack]
  const from = (who: 'fox' | 'mouse', o: Pick<Heap, 'x' | 'z' | 'in'>) => reaches(who, placeAt(s.built, o))
  assert(from('mouse', { x: h.x, z: h.z })); assert(!from('mouse', { x: h.x, z: h.z, in: 'l1' })); assert(from('fox', open)); assert(!from('fox', { ...open, in: 'r1' }))
})

test('an old save with a shelf and a box loads, and what lies in them is there', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START })
  const dir = mkdtempSync(join(tmpdir(), 'ai-store-old-')), from = join(import.meta.dirname, 'saves'), last = readdirSync(from).filter(f => /^v\d+$/.test(f)).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))).at(-1)!
  cpSync(join(from, last), dir, { recursive: true }); upgrade(dir, () => '')
  const file = join(dir, 'world.json'), old = JSON.parse(readFileSync(file, 'utf8')); old.built = [...(old.built ?? []), built('shelf', open, { id: 'b900' }), built('box', { x: X + 2, z: Z }, { id: 'b901' })]; old.heaps = [...(old.heaps ?? []), { id: 'h900', ...open, in: 'b900', has: { nuts: one(4) } }, { id: 'h901', x: X + 2, z: Z, in: 'b901', has: { fish: one(1) } }]
  writeFileSync(file, JSON.stringify(old))
  const w = new World(dir); t.after(() => w.stop()); t.mock.timers.tick(HOUR)
  assert.deepEqual(names(w.state.heaps.find(h => h.id === 'h900')!.has), { nuts: 4 }); assert.equal(w.state.heaps.find(h => h.id === 'h901')!.has.fish!.air, undefined)
})

// ---- a basket or a pot that stands there

test('a pot that is still soft holds nothing, and he is told so. The words that he reads for a pot are words for it', t => {
  const w = world(t), s = now(w), T = w.making.tries, SOFT = /^The clay of the pot is still soft\. It bends when you lay something in it, so you take that out again\.$/
  for (const on of ['soft pot', 'the soft pots', 'in the soft pot of clay', 'pot', 'my clay pot']) {
    s.carry = { berries: one(10), 'soft pot': one(1) }
    assert.match(T.layDown('berries', on), SOFT, on); assert.deepEqual(names(s.carry), { berries: 10, 'soft pot': 1 }); assert.equal(s.heaps.length, 0)
  }
  assert.match(T.layDown('', 'soft pot'), SOFT)
  // One that holds something is what he means, also when a soft one is there.
  for (const [kind, on] of [['pot', 'pot'], ['dry pot', 'pot'], ['pot', 'hard pot of clay'], ['dry pot', 'dry pot of clay'], ['basket', 'basket']] as const) {
    s.carry = { berries: one(2), 'soft pot': one(1), [kind]: one(1) }; s.heaps = []
    assert.match(T.layDown('berries', on), /^2 .*berries are in the /, `${kind}: ${on}`); assert(s.carry['soft pot'], 'it is still in his paws')
  }
})

test('he puts things into a basket or a pot, it stands there with them, and he takes it up again with all that is in it', t => {
  const w = world(t), s = now(w), T = w.making.tries; s.carry = { basket: one(1), berries: one(10), herbs: one(3, { old: 0.4 }), 'sharp stone': one(1) }
  assert.match(T.layDown('berries', 'in the basket'), /^10 .*berries are in the basket now, and it stands beside you\.$/)
  const h = () => s.heaps.find(h => vesselOf(h) === 'basket')!
  assert.deepEqual(names(inside(h())), { berries: 10 }); assert(!s.carry.basket && s.carry.herbs, 'the rest stays in his paws')
  T.layDown('herbs', 'the basket'); assert.equal(inside(h()).herbs!.old, 0.4)
  assert(w.describe().includes('In a basket that stands there (') && !w.describe().includes('On the ground ('))
  assert.match(w.lookAt('basket'), /The basket stands beside you\. In it lie .*berries/)
  // What he lays on the ground is not in it.
  s.carry = { stone: one(1) }; T.layDown(); assert.equal(inside(h()).stone, undefined); assert.equal(s.heaps.length, 2)
  // He eats from it, and the basket stays.
  T.eatable('berries')!.take(2); assert.equal(inside(h()).berries!.n, 8)
  s.carry = {}; assert.match(w.pickUp('basket'), /^You took up the basket, with .*berries.* in it\.$/)
  assert.deepEqual(names(s.carry), { basket: 1, berries: 8, herbs: 3 }); assert.equal(s.carry.herbs!.old, 0.4); assert(!h())
  // All of it at once.
  settle(t, w); assert.match(T.layDown('basket'), /^The basket stands beside you now, with .* in it\.$/); assert.deepEqual(names(s.carry), {})
})

test('a basket that is too heavy stays where it is, and a full pot takes no more', t => {
  const w = world(t), s = now(w), T = w.making.tries, x = s.x + 0.5
  s.heaps = [{ id: 'h1', x, z: s.z, into: 'basket', has: { basket: one(1), stone: one(9) } }]; s.carry = { log: one(1) }
  const was = structuredClone(s.heaps); assert.match(w.pickUp('basket'), /^The basket is too heavy with all that is in it and with what you carry\. In it: 9 stones\.$/); assert.deepEqual(s.heaps, was); assert.deepEqual(names(s.carry), { log: 1 })
  s.carry = { stone: one(4) }; s.heaps = [{ id: 'h1', x, z: s.z, into: 'pot', has: { pot: one(1) } }]; T.layDown('stones', 'pot')
  const inn = inside(s.heaps[0]!).stone?.n ?? 0; assert(inn < 4 && Object.entries(inside(s.heaps[0]!)).reduce((n, [k, b]) => n + stuff(k).kg * b.n, 0) <= 4)
  assert.equal((s.carry.stone?.n ?? 0) + inn, 4, 'nothing is lost')
})

test('a pot keeps the rain and the mouse out, a basket keeps only some of it off, and without the basket all is a heap', () => {
  const h = (into: string): Heap => ({ id: 'h', x: X, z: Z, into, has: { [into]: one(1), seeds: one(9) } }), [basket, pot] = [placeAt([], h('basket')), placeAt([], h('pot'))]
  assert(pot.rain < basket.rain && basket.rain < GROUND.rain); assert(reaches('mouse', basket) && !reaches('mouse', pot) && !reaches('fox', pot)); assert(ages(pot, 1) < ages(basket, 1) && ages(basket, 1) < 1)
  const { basket: _, ...rest } = h('basket').has; assert.deepEqual(placeAt([], { ...h('basket'), has: rest }), GROUND); assert.equal(vesselOf({ ...h('basket'), has: rest }), undefined)
})

test('a spoon lies on the shelf, and he sees it there with the rest', t => {
  const w = world(t), s = now(w), shelf = thing(w, 'shelf', { x: s.x + 0.8, z: s.z, turn: 0 })
  assert.match(w.lookAt('shelf'), /Nothing lies on it/)
  s.items = [{ id: 'spoon', name: 'tin spoon', x: s.x, z: s.z }]; s.holding = 'spoon'
  assert.equal(w.putDown('shelf'), 'You put down the tin spoon.'); assert.equal(s.items[0]!.on, shelf.id); assert.match(w.lookAt('shelf'), /On it lies the tin spoon\./)
  s.carry = { nuts: one(5) }; w.making.tries.layDown('nuts', 'shelf'); assert.match(w.lookAt('shelf'), /On it lie 5 handfuls of nuts and the tin spoon\./)
  const { store, lies } = belongings(w.state, w.now()); assert.deepEqual(store.map(o => [o.name, o.note]).sort(), [['5 handfuls of nuts', 'on the shelf, fresh'], ['Tin spoon', 'on the shelf']]); assert.deepEqual(lies, [])
})

// ---- the cold pit and the storehouse

/** He works at it until it is over. */
const dig = (t: TestContext, w: World) => { settle(t, w); for (let i = 0; i < 12 && w.state.activity.kind === 'idle'; i++) { w.state.relieved = w.state.woke = w.now(); w.state.body = { ...w.state.body, food: 90, water: 90, warm: 90, health: 95 }; w.making.tries.goOn('hole', 4); settle(t, w) } }

test('a hole that he dug, with a lid over it, is a cold pit: food in it keeps much longer, and no animal comes to it', t => {
  t.after(() => setGrow([])); setGrow(growsIn('ground')); const g = world(t)
  const s = now(g), [x, z] = spot(12, 1, 2.2); Object.assign(s, { x, z, heading: 0, heaps: [] })
  const lid = { action: 'stack', things: ['4 boards'], on: 'hole', idea: 'a lid over the hole' }, rested = () => { s.body = { ...s.body, food: 90, water: 90, warm: 90, health: 95 } }
  heap(g, { board: 4 }); g.making.tries.attempt(lid); assert(!s.built.some(b => b.what === 'cold pit'), 'there is no hole yet'); s.built = []; s.heaps = []
  settle(t, g); g.making.tries.attempt({ action: 'dig', things: [], idea: 'a pit' }); dig(t, g); rested()
  const hole = g.making.tries.digging!.hole()!; assert(hole.deep > 0.28, `${hole.deep}`)
  s.heaps = []; s.carry = { board: one(4) }
  // Other work beside or in the open hole stays what it is, and a lid in other words is one.
  const pits = (action: string, things: string[], on: string | undefined, idea: string) => {
    Object.assign(s, { x, z, carry: {}, built: [], heaps: [], activity: { kind: 'idle' } }); heap(g, { board: 4, stick: 12, pole: 1, vine: 4 }); g.making.tries.attempt({ action, things, on, idea }); return s.built.some(b => b.what === 'cold pit')
  }
  for (const [action, things, on, idea] of [['tie', ['4 boards', '2 vines'], undefined, 'a box with a lid'], ['lean', ['12 sticks', '1 pole', '2 vines'], 'over the hole', 'a shelter with a roof over the hole'], ['stack', ['12 sticks'], 'in the hole', 'store the sticks there'], ['stack', ['4 boards'], 'near the hole', 'keep the boards dry'], ['stack', ['12 sticks'], 'hole', 'fill the hole up']] as const) assert(!pits(action, [...things], on, idea), idea)
  for (const [on, idea] of [['hole', 'a lid of boards'], [undefined, 'a roof for the pit'], ['over the hole', ''], [undefined, 'a cover for my hole'], ['hole', 'a cellar for food']] as const) assert(pits('stack', ['4 boards'], on, idea), idea)
  Object.assign(s, { x, z, carry: { board: one(4) }, heaps: [], built: [], activity: { kind: 'idle' } })
  g.making.tries.attempt(lid); ends(t, g)
  const pit = s.built.find(b => b.what === 'cold pit')!; assert(pit && pit.left === 0); assert.deepEqual([pit.x, pit.z], [hole.x, hole.z]); assert.equal(homesOf(s.built).length, 0)
  s.carry = { fish: one(3) }; s.heaps = []; assert.match(g.making.tries.layDown('fish', 'pit'), /^3 fish lie in the cold pit now\.$/)
  assert.match(g.lookAt('cold pit'), /In it lie 3 fish\. The air in it is cool, and it smells of earth\./)
  const p = placeAt(s.built, s.heaps[0]!); assert(p.cool === 1 && p.closed === 1 && p.rain === 0 && !reaches('fox', p) && !reaches('mouse', p))
  assert(ages(p, 1) < 0.25, 'much longer than on the ground, and than in a box'); assert.equal(ages(p, 0.35), 0.175, 'in the cold of the winter it is no worse than the air')
  assert.match(g.making.tries.attempt({ action: 'stack', things: ['1 fish'], on: 'pit', idea: 'a lid over the pit' }), /./)
  assert.match(g.making.tries.takeApart('cold pit'), /things in it|lies? in/i)
})

test('with the flag of the ground off there is no pit, and the words mean what they meant', t => {
  const w = world(t), s = now(w); heap(w, { board: 4 }); tried(w, 'stack', ['4 boards'], { idea: 'a lid over the hole' }); assert(!s.built.some(b => b.what === 'cold pit')); assert.equal(w.making.tries.digging, undefined)
})

test('a storehouse on posts keeps much, dry and out of reach, and it is no home', t => {
  const w = world(t), s = now(w), home = shelter(w), was = homesOf(s.built).map(h => h.id)
  const [x, z] = spot(3, 3); Object.assign(s, { x, z }); heap(w, { pole: 4, board: 4, stick: 10, reed: 10, vine: 4 })
  const says = tried(w, 'tie', ['4 poles', '4 boards', '10 sticks', '10 reeds', '4 vines'], { idea: 'a small storehouse on posts for my food' }); ends(t, w)
  const b = s.built.find(b => b.what === 'storehouse')!; assert(b, says); assert.equal(b.left, 0); assert(!b.site)
  assert.deepEqual(homesOf(s.built).map(h => h.id), was); assert.equal(homesOf(s.built)[0]!.id, home.id)
  assert.deepEqual([b.mix.posts!.of, b.mix.floor!.of, b.mix.sides!.of, b.mix.cover!.of], ['pole', 'board', 'stick', 'reed'])
  s.heaps = []; s.carry = { 'dried fish': one(5), nuts: one(6) }; go(t, w, 'storehouse'); const laid = w.making.tries.layDown('', 'storehouse'); assert(s.heaps.length, laid); assert.deepEqual(names(holds(w, b)), { 'dried fish': 5, nuts: 6 })
  s.carry = { stick: one(4) }; assert.match(tried(w, 'stack', ['4 sticks'], { on: 'storehouse', idea: 'keep them dry' })!, /in the storehouse/); assert.equal(holds(w, b).stick?.n, 4); delete holds(w, b).stick
  const p = placeAt(s.built, s.heaps[0]!); assert(p.high === 1 && p.closed === 1 && p.dry === 1 && !reaches('mouse', p) && !reaches('fox', p)); assert(roomIn(b) > 45, 'more than a box')
  assert.match(w.lookAt('storehouse'), /In it lie .*dried fish/); assert.deepEqual(belongings(w.state, w.now()).store.map(o => o.note), ['in the storehouse, hard and dry', 'in the storehouse, fresh'])
})

test('beside the rack is the ground there, and a second rack is a new one', t => {
  const w = world(t), s = now(w), [x, z] = [X, Z]
  const go1 = (action: string, things: string[], on: string | undefined, idea: string) => {
    Object.assign(s, { x, z, carry: {}, activity: { kind: 'idle' } }); s.built = [built('drying rack', { x: x + 1.2, z }, { id: 'r' })]; s.heaps = []; heap(w, { grass: 12, stick: 12, pole: 2, vine: 4, leaves: 12, stone: 6, reed: 4 })
    const says = tried(w, action, things, { on, idea }); return { says, hung: Object.keys(holds(w, s.built[0]!)).length > 0, made: s.built.slice(1).map(b => b.what) }
  }
  for (const [action, things, on, idea] of [['spread', ['12 grass'], 'beside the rack', 'a bed to sleep on'], ['lean', ['10 sticks', '1 pole', '2 vines'], 'near the drying rack', 'a shelter'], ['spread', ['12 leaves'], 'next to the drying rack', 'a bed'], ['stack', ['10 sticks'], 'beside the drying rack', 'a wood pile'], ['spread', ['12 grass'], undefined, 'a bed of grass beside the rack']] as const) {
    const o = go1(action, [...things], on, idea); assert(!o.hung && !/rack|hang/.test(o.says), `${action} ${on} ${idea}: ${o.says}`)
  }
  const two = go1('tie', ['6 sticks', '2 vines'], 'rack', 'a second rack'); assert.deepEqual(two.made, ['drying rack'], two.says)
  for (const on of ['rack', 'on the drying rack']) { const o = go1('hang', ['3 grass'], on, ''); assert(o.hung, o.says) }
})

test('he hangs up his basket: what his paws do not hold falls, and he reads it', t => {
  const w = world(t), s = now(w); s.built = [built('drying rack', { x: X + 1, z: Z }, { id: 'r' })]
  s.carry = { basket: one(1), log: one(3), nuts: one(9) }; const says = tried(w, 'hang', ['basket'], { on: 'the rack' })
  assert.match(says, /basket hangs on the drying rack now.*Your paws do not hold the rest/); assert(w.making.tries.load <= w.making.tries.room + 1e-6)
  const all = (k: string) => [s.carry, ...s.heaps.map(h => h.has)].reduce((n, g) => n + (g[k]?.n ?? 0), 0); assert.deepEqual([all('basket'), all('log'), all('nuts')], [1, 3, 9])
})

test('he hangs up a basket that stands there with things in it: they lie on the ground, and a new basket there is empty', t => {
  const w = world(t), s = now(w); s.built = [built('drying rack', { x: X + 1, z: Z }, { id: 'r' })]
  s.heaps = [{ id: 'h9', x: X, z: Z + 0.5, into: 'basket', has: { basket: one(1), nuts: one(6) } }]
  assert.match(tried(w, 'hang', ['basket'], { on: 'the rack' }), /What was in the basket lies on the ground now\./)
  assert.equal(s.heaps.find(h => h.id === 'h9')?.into, undefined); assert.equal(s.heaps.find(h => h.id === 'h9')?.has.nuts?.n, 6)
})

test('old food on the rack smells old, and wet food there is not dry', t => {
  const w = world(t), s = now(w), b = built('drying rack', { x: X + 1, z: Z }, { id: 'r' }); s.built = [b]
  const looks = (has: Goods) => { s.heaps = [{ id: 'h1', x: b.x, z: b.z, in: 'r', has }]; return w.lookAt('drying rack') }
  assert.match(looks({ fish: one(2, { old: 0.9 }) }), /2 fish \(they smell old\)/); assert.match(looks({ fish: one(2, { old: 0.9, wet: 0.8 }) }), /\(wet, and they smell old\)/)
  assert.match(looks({ fish: one(2) }), /still fresh/)
  assert.doesNotMatch(looks({ 'dried mushrooms': one(4, { wet: 0.8 }) }), /hard and dry/); assert.match(looks({ 'dried mushrooms': one(4) }), /hard and dry/)
})

test('knots, a ladder and a rope over the roof are work on his shelter, and no line for his things', t => {
  const w = world(t), s = now(w); shelter(w); const { x, z, built: was } = s
  const line = (action: string, idea: string) => { Object.assign(s, { x, z, built: was, heaps: [], carry: {}, activity: { kind: 'idle' } }); heap(w, { vine: 3 }); tried(w, action, ['3 vines'], { idea }); return s.built.some(b => b.what === 'line') }
  for (const idea of ['a line of knots along the ridge so the roof stays', 'run a rope across the roof so the leaves do not fly away', 'a rope ladder from the roof', 'wrap the poles from top to bottom along the line where they meet', 'so it can stand in the wind when it dries']) assert(!line('tie', idea), idea)
  assert(!line('hang', 'so that they hang over the open side'))
  for (const idea of ['a line under the roof to hang food', 'a line under the roof where my food stays dry', 'a drying line']) assert(line('tie', idea), idea)
})
