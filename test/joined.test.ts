/** What he can do with his paws after all the parts came together. Each line here was wrong once: a wrong part answered, or stuff was lost. */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type { Try } from '../src/server/trying.ts'
import { World } from '../src/server/world.ts'
import { make } from '../src/server/making-tools.ts'
import { belongings } from '../src/shared/belongings.ts'
import { HOUR } from '../src/shared/clock.ts'
import { isHis } from '../src/shared/visible.ts'
import { lastOf } from '../src/web/words.ts'
import { newest } from '../src/web/ready.ts'
import type { Have } from '../src/shared/craft.ts'
import { freshPlay, type Dam, type Tower } from '../src/shared/play.ts'
import { fire, heap, LAND, settle, thing } from './home.ts'

function world(t: TestContext, has: Have = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.UTC(2026, 11, 23, 9, 20) })
  const w = new World(mkdtempSync(join(tmpdir(), 'ai-joined-'))); t.after(() => w.stop())
  Object.assign(w.state, { x: LAND.at[0], z: LAND.at[1], heading: 0, items: [] }); Object.assign(w.state.body, { food: 80, water: 80, warm: 80, health: 95 })
  if (Object.keys(has).length) heap(w, has)
  return w
}
const tries = (w: World, action: string, things: string[], more: Partial<Try> = {}) => { w.state.activity = { kind: 'idle' }; return w.making.tries.attempt({ action, things, ...more }) }
const amount = (w: World, k: string) => [w.state.carry, ...w.state.heaps.map(h => h.has)].reduce((n, g) => n + (g[k]?.n ?? 0), 0)
const tower = (w: World, more: Partial<Tower> = {}): Tower => ({ id: 't1', x: w.state.x + 0.8, z: w.state.z, of: Array(5).fill('flat stone'), at: 1, from: 0, each: 1, ...more })

test('wood that he throws on the fire burns, and his breath makes the flames bright', t => {
  for (const more of [{ on: 'fire', idea: 'feed the fire' }, { on: 'the fire' }, { on: 'fire', idea: 'more wood so that it burns longer' }]) {
    const w = world(t, { stick: 3 }), f = fire(w, 1), was = f.until; w.state.fires = [{ ...f, x: w.state.x + 0.9 }]
    assert.match(tries(w, 'throw', ['3 sticks'], more), /went into the fire|burned up/); settle(t, w); assert(w.state.fires[0]!.until > was); assert.equal(amount(w, 'stick'), 0)
    assert.match(tries(w, 'blow', [], { on: 'fire' }), /flames are bright/)
    t.mock.timers.reset()
  }
})

test('a thing that he names twice is still one thing', t => {
  const w = world(t, { 'flat stone': 2 })
  tries(w, 'stack', ['2 flat stones', '2 flat stones'], { idea: 'a high tower' })
  assert.equal(w.state.play!.towers[0]!.of.length + amount(w, 'flat stone'), 2)
})

test('his tower and his dam can be seen, pushed over and taken apart, and all of it is there again', t => {
  const w = world(t)
  w.state.play = { ...freshPlay(), towers: [tower(w)] }
  assert.match(w.making.tries.look('tower')!.text, /^Five stones stand on each other/)
  assert.doesNotMatch(w.walkTo('tower'), /know no/)
  Object.assign(w.state, { activity: { kind: 'idle' }, x: LAND.at[0], z: LAND.at[1] })
  assert.match(tries(w, 'push', ['tower'], { idea: 'see it fall' }), /stones fall/)
  settle(t, w); for (let i = 0; i < 4; i++) { t.mock.timers.tick(4000); w.making.tries.play.tick() }
  assert.equal(amount(w, 'flat stone'), 5); assert.equal(w.state.play!.towers.length, 0)
  const dam: Dam = { id: 'd1', x: w.state.x + 1, z: w.state.z, way: [1, 0], wide: 2, need: 4, has: { log: 4, clay: 2 }, at: 1 }
  w.state.play = { ...w.state.play!, dams: [dam] }; w.state.activity = { kind: 'idle' }
  assert.match(w.making.tries.takeApart('dam'), /piece by piece/); assert.equal(amount(w, 'log'), 4); assert.equal(amount(w, 'clay'), 2)
})

test('one tower too many: the oldest falls, and no stone is lost', t => {
  const w = world(t, { 'flat stone': 3 })
  w.state.play = { ...freshPlay(), towers: Array.from({ length: 6 }, (_, i) => tower(w, { id: `x${i}`, x: w.state.x + 30 + 3 * i })) }
  tries(w, 'stack', ['3 flat stones'], { idea: 'a high tower' })
  for (let i = 0; i < 4; i++) { t.mock.timers.tick(4000); w.making.tries.play.tick() }
  assert.equal(amount(w, 'flat stone') + w.state.play!.towers.reduce((n, o) => n + o.of.length, 0), 33)
})

test('words for warm clothes, a pot of clay and a knife mean just that', t => {
  for (const [act, has, idea] of [['weave', { grass: 8 }, 'a cloth to keep me warm'], ['weave', { reed: 8 }, 'a cloth that keeps me warm at night'], ['weave', { grass: 8 }, 'a shawl to keep the wind off me'], ['tie', { fern: 6, vine: 3 }, 'a scarf against the cold']] as const) {
    const w = world(t, has), says = tries(w, act, Object.entries(has).map(([k, n]) => `${n} ${k}`), { idea })
    assert.doesNotMatch(says, /rope|basket|one bundle for a moment/, `${idea}: ${says}`); t.mock.timers.reset()
  }
  const w = world(t, { clay: 4 }); assert.match(tries(w, 'roll', ['4 clay'], { idea: 'a pot' }), /pot/)
})

test('a small own thing in his paw does not stop him from writing', t => {
  const w = world(t); w.state.built = [{ id: 'b9', what: 'own', name: 'kite', x: w.state.x, z: w.state.z, turn: 0, craft: 0.5, at: w.now() - HOUR, left: 0, wear: 0, held: true, how: 'tie', work: 1, mix: { body: { of: 'stick', n: 3, has: 3, need: 3, fit: 0.5, parts: { stick: 2, vine: 1 } } } }]; w.state.holding = 'b9'
  assert.equal(w.making.heavy(), '')
  assert.doesNotMatch(JSON.stringify(w.making.write?.('a word', 'text') ?? ''), /paws are full/)
})

test('his old words for a bed and a shelter still work, and a blanket for the open shelter is its roof', t => {
  for (const [act, has, idea, is] of [
    ['spread', { leaves: 8 }, 'a blanket of leaves over me', /bed of leaves/], ['spread', { fern: 8 }, 'a blanket of ferns to lie on', /bed of|mat of/], ['stack', { leaves: 8 }, 'a warm cover for the night', /bed of leaves/],
    ['lean', { pole: 1, stick: 10 }, 'a cover over me for the night', /leaning sticks|shelter/], ['weave', { grass: 10 }, 'a blanket to lie over me at night', /woven blanket/],
  ] as const) {
    const w = world(t, has), says = tries(w, act, Object.entries(has).map(([k, n]) => `${n} ${k}`), { idea }); assert.match(says, is, `${idea}: ${says}`); t.mock.timers.reset()
  }
})

test('wear takes the state of the cloak that he takes, and his own hat goes on too', async t => {
  const w = world(t); heap(w, { 'cloth cloak': 1 }); w.state.heaps = w.state.heaps.map(h => ({ ...h, has: { 'cloth cloak': { n: 1, old: 0.4, wet: 0.9 } } })); w.state.carry = { 'cloth cloak': { n: 1, old: 0, wet: 0 } }
  await make(w, 'wear', { thing: 'cloak' })
  assert.deepEqual([w.state.wears!.wet, w.state.wears!.old], [0.9, 0.4]); assert.equal(w.state.carry['cloth cloak']!.wet, 0)
  w.state.activity = { kind: 'idle' }; w.state.wears = undefined; w.state.carry = {}; w.state.heaps = []
  w.state.built = [{ id: 'b9', what: 'own', name: 'hat', x: w.state.x, z: w.state.z, turn: 0, craft: 0.5, at: w.now() - HOUR, left: 0, wear: 0, held: true, how: 'weave', work: 1, mix: { body: { of: 'reed', n: 4, has: 4, need: 4, fit: 0.5, parts: { reed: 4 } } } }]; w.state.holding = 'b9'
  assert.doesNotMatch(String(await make(w, 'wear', { thing: 'hat' })), /There is no "hat"/)
})

test('two blankets dry together, and to mend both takes twice as much', t => {
  const w = world(t, { grass: 20 }); w.state.carry = { 'woven blanket': { n: 2, old: 0.4, wet: 0 } }
  assert.match(w.making.tries.clothes.mend('blanket')!, /whole again/); assert.equal(20 - amount(w, 'grass'), 4)
  w.state.activity = { kind: 'idle' }; heap(w, { 'woven blanket': 1 }); w.state.heaps = w.state.heaps.map(h => (h.has['woven blanket'] ? { ...h, has: { ...h.has, 'woven blanket': { n: 1, old: 0, wet: 0.2 } } } : h)); w.state.carry = { 'woven blanket': { n: 1, old: 0, wet: 0.9 } }
  assert.doesNotMatch(w.making.tries.clothes.dry(['woven blanket'], 'the blanket'), /dry already/); assert(w.state.carry['woven blanket']!.wet > 0.4, 'the wet one is not dry because the other one is')
})

test('a visitor reads "he" only before what he did', t => {
  const w = world(t), says = (text: string) => { w.state.events = [{ at: w.now() - 1000, text }]; w.state.said = null; return lastOf(w.state, w.now()) }
  assert.equal(says('The bench fell to pieces'), 'Just now: The bench fell to pieces.'); assert.equal(says('Built the bench'), 'Just now, he built the bench.')
  for (const text of ['The dam broke', 'Black ash lies where the table stood', 'Your table burns', 'A star falls', 'Red berries lie there', 'Under the leaves a bottle lies']) assert(!isHis(text), text)
  for (const text of ['Threw the stone', 'Let the boat go', 'Went to sleep', 'Gathered 3 sticks', 'Was well again', 'Woke up']) assert(isHis(text), text)
})

test('after his death his last season is over too, and a thing that burns is not done', t => {
  const w = world(t), now = w.now(); w.state.born = now - 5 * 24 * HOUR
  assert.equal(newest(now, w.state, true).day, `day-${Number(newest(now, w.state).day!.slice(4)) + 1}`); assert.equal(newest(now, w.state, true).season, 'season-0')
  w.state.built = [{ id: 'b1', what: 'table', name: 'table', x: w.state.x + 2, z: w.state.z, turn: 0, craft: 0.5, at: now, left: 0, work: 1, wear: 0, mix: {} }]
  const table = () => belongings(w.state, now, [{ name: 'table', at: [w.state.x + 2, w.state.z] }]).built[0]!.note
  assert.equal(table(), 'done'); w.state.burns = [{ of: 'b1' } as never]; assert.equal(table(), 'it burns')
})

test('beside his tower he can still work, a dam can be broken with any words, and a dying one can still make a fire', t => {
  const w = world(t, { flint: 1, stone: 1, grass: 3, stick: 3 }); w.state.play = { ...freshPlay(), towers: [tower(w)] }
  tries(w, 'hit', ['flint', 'stone', 'grass'], { where: 'beside the tower', idea: 'sparks to make a fire' }); assert(!w.state.play!.towers[0]!.fell, 'the tower stands')
  const dam = (): Dam => ({ id: 'd1', x: w.state.x + 1, z: w.state.z, way: [1, 0], wide: 2, need: 4, has: { log: 4 }, at: 1 })
  for (const [act, things, more] of [['push', ['dam'], { idea: 'break the dam open' }], ['hit', [], { on: 'the dam' }], ['break', ['the dam'], {}]] as const) { w.state.play = { ...freshPlay(), dams: [dam()] }; assert.match(tries(w, act, [...things], more), /piece by piece/, act) }
  w.state.play = { ...freshPlay(), dams: [dam()] }; Object.assign(w.state.body, { health: 1, fade: 0.3 }); assert.match(tries(w, 'push', ['dam']), /not enough strength/)
})

test('a blanket or a cloak for himself is no roof, and one laid on the shelter is', t => {
  for (const [idea, on, is] of [['a blanket to sleep under in my shelter', '', false], ['a cloak against the rain', '', false], ['a blanket of reeds over the shelter', '', true], ['a cover for the night', 'the leaning sticks', true]] as const) {
    const w = world(t, { reed: 14 }), says = (thing(w, 'frame', { x: w.state.x + 0.9, z: w.state.z, turn: 0 }, { site: 'h1' }), tries(w, 'weave', ['14 reeds'], { idea, ...(on && { on }) }))
    assert.equal(/cover on the sticks/.test(says), is, `${idea}: ${says}`); t.mock.timers.reset()
  }
})
