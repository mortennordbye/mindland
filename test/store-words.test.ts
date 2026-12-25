/** What his words mean at the places that keep his things, and that nothing gets lost, too heavy or fresh again there. */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { heap, settle, shelter, spot, thing } from './home.ts'
import { ACTS } from '../src/server/hand.ts'
import { World } from '../src/server/world.ts'
import type { Have } from '../src/shared/craft.ts'
import { vesselOf, type Batch, type Built, type Goods } from '../src/shared/made.ts'
import type { State } from '../src/shared/state.ts'
import { inside, placeAt } from '../src/shared/store.ts'

const START = Date.UTC(2026, 5, 10, 8)
function world(t: TestContext): World {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START })
  const w = new World(mkdtempSync(join(tmpdir(), 'ai-words-')))
  t.after(() => w.stop())
  const [x, z] = spot(3, 3); Object.assign(w.state, { x, z, heading: 0, heaps: [], carry: {} })
  return w
}
/** The state of this moment: the world puts a new one in its place while time goes by. */
const now = (w: World) => new Proxy({} as State, { get: (_, k) => w.state[k as keyof State], set: (_, k, v) => { (w.state as Record<PropertyKey, unknown>)[k] = v; return true } })
const one = (n: number, more: Partial<Batch> = {}): Batch => ({ n, old: 0, wet: 0, ...more })
const names = (g: Goods) => Object.fromEntries(Object.entries(g).map(([k, b]) => [k, b.n]))
const tried = (w: World, action: string, things: string[], on = '', idea = '') => w.making.tries.attempt({ action, things, ...(on && { on }), ...(idea && { idea }) })
const own = (id: string, at: { x: number; z: number }, parts: Have, wear = 0): Built => ({ id, what: 'own', name: 'tray', how: 'tie', x: at.x, z: at.z, turn: 0, craft: 0.7, at: 0, mix: { body: { of: Object.keys(parts)[0]!, n: 1, has: 1, need: 1, fit: 0.6, parts } }, work: 1, left: 0, wear })

type Said = [action: string, on: string, idea: string]
const WORK: Said[] = [
  ['tie', 'leaning sticks', 'tie the sticks together from side to side so the wind does not take them'], ['spread', 'shelter', 'close the gaps in the roof'], ['tie', '', 'bind the sticks in the roof so they hold'], ['tie', 'shelter', 'tie the leaning sticks to the ridge pole'],
  ['lean', 'shelter', 'more cover on the roof'], ['spread', 'on the roof', 'cover the holes in the roof'], ['tie', 'shelter', 'make the walls stronger, tie the vines between the sticks'], ['tie', 'the shelter', 'hold the grass on the roof'], ['tie', 'shelter', 'bind the roof in the wind'],
  ['spread', 'shelter', 'so that the rain does not come in from the side'], ['tie', 'shelter', 'so it stays dry inside the shelter'], ['spread', 'roof', 'keep the rain out and the inside of the shelter dry'], ['hang', 'shelter', 'a curtain of vines for the door of the shelter'], ['hang', 'the opening of the shelter', 'close the opening so the wind stays outside'],
  ['tie', 'sticks', 'mend the shelter where the sticks are loose'], ['tie', 'roof', 'repair the roof'], ['spread', 'roof', 'line the roof with vines'], ['tie', 'leaning sticks', 'wrap the vines around the sticks in the shelter'], ['spread', 'shelter', 'weave the vines between the sticks of the wall'], ['tie', 'ridge', 'the ridge pole gets a second vine from end to end of the roof'],
  ['tie', 'shelter', 'the sticks stand in a line from side to side, and they hold better so'], ['lean', 'leaning sticks', 'a thicker wall under the roof'], ['hang', 'roof', 'hang the vines down from the roof against the rain'], ['tie', 'cover on the sticks', 'so the storm does not tear the cover off the roof'], ['spread', 'in the shelter', 'a soft bed to sleep on'], ['tie', '', 'a net to hang under the roof'],
  ['tie', 'leaning sticks', 'join the sticks with vines along the ridge line'], ['tie', 'shelter', 'a frame that does not shake when I hang things on it'], ['spread', 'shelter', 'lay the vines over the roof so rain runs off'], ['tie', 'shelter', 'so the rain does not drip on my dry food in the shelter'],
]
const LINE: Said[] = [
  ['hang', '', 'a line under the roof to hang things on'], ['tie', 'shelter', 'a line to dry fish on'], ['tie', '', 'a line from side to side under the roof'], ['hang', 'under the roof', 'a line'], ['tie', 'shelter', 'a drying line'], ['spread', '', 'a hanging line for my herbs'], ['tie', 'roof', 'a clothes line'],
  ['tie', '', 'to hang my food up, away from the mouse'], ['tie', 'under the roof', 'to dry the herbs there'], ['hang', 'shelter', 'a string across the shelter for the fish'], ['tie', 'leaning sticks', 'a rope from one side to the other'], ['tie', '', 'a place to hang the basket and the axe'], ['hang', 'inside the shelter', 'somewhere to hang fish so it can dry'],
  ['tie', 'shelter', 'a storage line under the roof'], ['tie', 'in the shelter', 'for hanging bundles of grass'], ['tie', 'between the walls', 'fish and herbs can hang here'], ['lean', 'under the roof', 'a line for drying berries'], ['tie', 'shelter', 'a strong line across the inside where no rain comes'], ['spread', 'from side to side in the shelter', 'food hangs there and dries'],
  ['tie', 'shelter', 'a vine across the roof poles to hang mushrooms from'], ['hang', 'ridge', 'one long line along the ridge'], ['tie', '', 'I want to dry fish under the roof'],
  ['tie', 'leaning sticks', 'string the vines between the sticks to hang fish on'], ['tie', 'shelter', 'line for food'], ['tie', 'inside the shelter', 'stretch the vines from one side to the other, to hang herbs on'],
]
test('work on his shelter is no line, and a line has words of its own', t => {
  const w = world(t), s = now(w), h = shelter(w), was = s.built, wrong: string[] = []
  assert(WORK.length + LINE.length >= 40)
  for (const [all, line] of [[WORK, false], [LINE, true]] as const) for (const [action, on, idea] of all) {
    Object.assign(s, { x: h.x, z: h.z, built: was, carry: {}, heaps: [] }); heap(w, { vine: 3 })
    const says = tried(w, action, ['3 vines'], on, idea); settle(t, w)
    if (w.state.built.some(b => b.what === 'line') !== line) wrong.push(`${action} | ${on} | ${idea} => ${says}`)
  }
  assert.deepEqual(wrong, [])
})

test('beside a finished rack he builds a second one, and his fire is a fire', t => {
  const w = world(t), s = now(w); thing(w, 'drying rack', { x: s.x + 1, z: s.z, turn: 0 })
  heap(w, { stick: 14, vine: 4, fish: 2, log: 1 })
  assert.doesNotMatch(tried(w, 'stack', ['2 sticks', '1 log'], '', 'wood for a fire beside the rack'), /hang/); settle(t, w)
  assert.match(tried(w, 'hang', ['2 fish'], '', 'on the rack to dry'), /^2 fish hang on the drying rack now/); settle(t, w)
  assert.match(tried(w, 'hang', ['1 log'], 'the rack'), /does not hang there/, 'the rack that he names is the rack'); settle(t, w)
  assert.match(tried(w, 'tie', ['6 sticks', '2 vines'], '', 'a second drying rack'), /You began the drying rack/); settle(t, w)
  assert.equal(s.built.filter(b => b.what === 'drying rack').length, 2)
})

test('when an own thing falls to pieces or burns, what lay on it lies on the open ground', t => {
  const w = world(t), s = now(w), at = { x: s.x + 0.7, z: s.z }, tray = own('t1', at, { board: 3, stick: 6, vine: 2 }, 2), on = { id: 'h1', ...at, in: 't1', has: { fish: one(3) } }, ground = placeAt([], at)
  s.built = [tray]; s.heaps = [on]
  assert.deepEqual(placeAt([], on), ground, 'a thing that is not there keeps nothing dry')
  t.mock.timers.tick(30 * 60_000); assert(!s.built.length)
  assert(!s.heaps.some(h => h.in)); assert.equal(s.heaps.find(h => h.has.fish)!.has.fish!.n, 3)
  s.built = [{ ...tray, wear: 0 }]; s.heaps = [on]; s.activity = { kind: 'idle' } as State['activity']; s.fires = [{ id: 'f', x: s.x + 0.5, z: s.z + 0.5, until: w.now() + 9e6 } as State['fires'][number]]
  tried(w, 'burn', ['tray']); settle(t, w); assert(!s.built.length); assert(!s.heaps.some(h => h.in)); assert(s.heaps.some(h => h.has.fish))
})

test('without the basket his paws hold less, and what is too much lies on the ground', t => {
  for (const [what, on] of [['basket', 'ground'], ['berries', 'basket']] as const) {
    const w = world(t), s = now(w), T = w.making.tries; s.carry = { basket: one(1), log: one(3), ...(what === 'berries' && { berries: one(1) }) }
    const says = T.layDown(what, on); assert.match(says, / Your paws do not hold the rest: 1 log lies there too\.$/)
    assert(T.load <= T.room + 1e-6, `${T.load} of ${T.room}`)
    assert.equal((s.carry.log?.n ?? 0) + s.heaps.reduce((n, h) => n + (h.has.log?.n ?? 0), 0), 3, 'nothing is lost')
    t.mock.timers.reset()
  }
})

test('with a rope in his paws the word rope means the rope, and without one it means the line', t => {
  const w = world(t), s = now(w), h = shelter(w); Object.assign(s, { x: h.x, z: h.z }); const line = thing(w, 'line', { x: h.x, z: h.z, turn: h.turn })
  s.carry = { rope: one(1) }
  assert.doesNotMatch(w.lookAt('rope'), /hangs on it/); w.making.tries.takeApart('rope'); settle(t, w); assert(s.built.some(b => b.id === line.id))
  s.carry = {}; s.heaps = []; assert.match(w.lookAt('rope'), /Nothing hangs on it/)
})

test('food that is half dry stays half dry in his paws, on the ground and on the rack again', t => {
  const w = world(t), s = now(w), T = w.making.tries, rack = thing(w, 'drying rack', { x: s.x + 1, z: s.z, turn: 0 }), air = () => [s.carry, ...s.heaps.map(h => h.has)].flatMap(g => (g.fish ? [g.fish.air ?? 0] : [])), half = (n: number[]) => assert(n.length === 1 && Math.abs(n[0]! - 0.6) < 0.02, `${n}`)
  s.heaps = [{ id: 'h1', x: rack.x, z: rack.z, in: rack.id, has: { fish: one(2, { air: 0.6 }) } }]
  T.gather('fish'); settle(t, w); assert.equal(s.carry.fish?.n, 2); half(air())
  T.layDown('fish', 'ground'); assert(!s.carry.fish); half(air()); T.gather('fish'); settle(t, w); half(air())
  tried(w, 'hang', ['2 fish'], 'the rack'); settle(t, w); half(air()); assert.match(w.lookAt('drying rack'), /still damp/)
  s.heaps = []; s.carry = {}; T.give('fish', 40, 0, 0, 0.6); assert(s.heaps.length); for (const a of air()) half([a])
})

test('what hangs there already takes no room, and a pot that has no room stays in his paws', t => {
  const w = world(t), s = now(w), rack = thing(w, 'drying rack', { x: s.x + 1, z: s.z, turn: 0 })
  s.heaps = [{ id: 'h1', x: rack.x, z: rack.z, in: rack.id, has: { fish: one(8) } }]
  const all = tried(w, 'hang', ['8 fish'], 'the rack'); assert.match(all, /already/); assert.doesNotMatch(all, /no room/); settle(t, w)
  s.carry = { fish: one(2) }; assert.match(tried(w, 'hang', ['10 fish'], 'the rack'), /^2 fish hang on the drying rack now\.(?!.*no room)/); settle(t, w)
  s.heaps = []; s.carry = { pot: one(1), log: one(1) }
  assert.match(w.making.tries.layDown('log', 'pot'), /There is no room for it in the pot/); assert.deepEqual(names(s.carry), { pot: 1, log: 1 }); assert.equal(s.heaps.length, 0)
  // More of what is in the basket already comes from his paws, and not out of the basket.
  s.heaps = [{ id: 'h2', x: s.x + 0.5, z: s.z, into: 'basket', has: { basket: one(1), nuts: one(5) } }]; s.carry = { nuts: one(2) }
  assert.match(tried(w, 'stack', ['7 handfuls of nuts'], 'basket', 'keep them'), /^2 handfuls of nuts are in the basket/); assert.equal(inside(s.heaps.find(h => vesselOf(h))!).nuts!.n, 7)
  s.heaps = [{ id: 'h3', x: s.x + 0.5, z: s.z, into: 'pot', has: { pot: one(1), nuts: one(5) } }]; s.carry = { log: one(1) }
  assert.match(tried(w, 'stack', ['5 handfuls of nuts', '1 log'], 'pot', 'keep them'), /^There is no room for it in the pot/)
})

test('the hand does not carry the pit, the line or the storehouse away', t => {
  const w = world(t), at = { x: 0, z: 0, turn: 0 }
  for (const what of ['cold pit', 'line', 'storehouse'] as const) for (const act of ['take', 'move', 'hide']) assert.match(ACTS[act]!.why!({ s: w.state, now: 0, ask: { act }, hand: null as never, p: { list: 'built', o: { ...own('b', at, {}), what, name: what } } as never }) ?? '', /part of the place/)
})

test('where his line was until lately, a new line says that it was there', t => {
  const w = world(t), s = now(w), h = shelter(w); Object.assign(s, { x: h.x, z: h.z }); heap(w, { vine: 3 })
  const hang = () => { const says = tried(w, 'hang', ['3 vines'], '', 'a line under the roof'); settle(t, w); for (let i = 0; i < 6 && s.built.some(b => b.left > 0); i++) { w.making.tries.goOn(); settle(t, w) } return says }
  hang(); assert.match(w.making.tries.takeApart('line'), /./); settle(t, w); t.mock.timers.tick(600_000); assert(!s.built.some(b => b.what === 'line'))
  s.heaps = []; s.carry = {}; heap(w, { vine: 3 }); assert.match(hang(), / Your old line was just here\.$/)
})
