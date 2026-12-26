/** The answers that he built a wrong theory on, with his own words: where a thing lies, what is only half done, what he holds, and where he looks for nuts. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { World } from '../src/server/world.ts'
import { DAY } from '../src/shared/clock.ts'
import type { Have } from '../src/shared/craft.ts'
import { treesNear, type Pt } from '../src/shared/land.ts'
import { amountAt, sourcesNear } from '../src/shared/nature.ts'
import { knownPlaces } from '../src/shared/seen.ts'
import { house, heap, LAND, settle, SOURCES, spot, thing } from './home.ts'
import { places } from '../src/web/known.ts'

const NOON = Date.UTC(2026, 11, 23, 9, 20) // it is light then, and dry
function world(t: TestContext): World {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOON })
  const dir = mkdtempSync(join(tmpdir(), 'ai-clear-')), w = new World(dir); t.after(() => { w.stop(); rmSync(dir, { recursive: true, force: true }) })
  fresh(w, ...spot(12, 1, 2.2)); return w
}
const fresh = (w: World, x = w.state.x, z = w.state.z) => Object.assign(w.state, { x, z, heading: 0, built: [], heaps: [], fires: [], items: [], carry: {}, taken: {}, holding: null, activity: { kind: 'idle' }, body: { ...w.state.body, food: 80, water: 80, warm: 90, health: 100 } })
const holds = (w: World, has: Have) => { w.state.carry = Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) }
const lay = (w: World, what: string, on = '') => { w.state.activity = { kind: 'idle' }; return w.making.tries.layDown(what, on) }
const tries = (w: World, action: string, things: string[], idea = '', on = '') => { w.state.activity = { kind: 'idle' }; return w.making.tries.attempt({ action, things, ...(idea && { idea }), ...(on && { on }) }) }
const lines = (w: World) => w.describe().split('\n').filter(l => /^On the (?!ground and)/.test(l))
const alone = (what: string) => SOURCES.find(o => o.what === what && !sourcesNear(o.at, 5).some(q => q.id !== o.id))!

test('1: herbs that he lays on the flat stones lie on them, and he hears it later too', t => {
  const w = world(t), o = alone('flat stone'), n = amountAt(o.id, {}, w.now(), w.state), many = n > 1
  for (const on of ['flat stones', 'the flat stone', 'on the flat stones']) {
    fresh(w, o.at[0] + 0.5, o.at[1]); holds(w, { herbs: 2 })
    assert.equal(lay(w, '2 bunches of herbs', on), `2 bunches of herbs lie on the flat stone${many ? 's' : ''} now.`)
    assert.match(lines(w).join(), new RegExp(`^On the flat stone${many ? 's' : ''} \\([^)]*\\): 2 bunches of herbs, where you laid them\\.$`))
  }
  // What he lays on the ground there does not join them, and more of it does.
  holds(w, { stick: 3, herbs: 1 }); assert.equal(lay(w, 'sticks'), '3 sticks lie on the ground beside you now.'); assert.match(lay(w, 'herbs', 'flat stones'), /^1 bunch of herbs lies with the other herbs on the flat stone/); assert.equal(w.state.heaps.length, 2)
  // He takes the stones away: then they lie on the ground.
  w.state.heaps = w.state.heaps.filter(h => h.has.herbs); w.state.taken = { [o.id]: { at: w.now(), left: 0, what: 'flat stone' } }; assert.match(lines(w).join(), /^On the ground \(/)
})

test('1: a pile of stones, what rolls off, stones in his paws, stones beside which he lays it, and stones that are not here', t => {
  const w = world(t); heap(w, { 'flat stone': 2 }); holds(w, { herbs: 1, nuts: 1 })
  assert.equal(lay(w, 'herbs', 'flat stones'), '1 bunch of herbs lies on the flat stones now.')
  fresh(w); heap(w, { stone: 1 }); holds(w, { herbs: 1, nuts: 1 })
  assert.equal(lay(w, 'herbs', 'the stone'), '1 bunch of herbs lies on the stone now.'); assert.match(lay(w, 'nuts', 'the stone'), /^1 handful of nuts lies on the ground beside you now, next to the .+\.$/)
  fresh(w); heap(w, { 'flat stone': 2 }); holds(w, { herbs: 1 }); assert.match(lay(w, 'herbs', 'beside the flat stones'), /on the ground beside you now/)
  fresh(w); holds(w, { herbs: 1, 'flat stone': 1 }); assert.equal(lay(w, 'herbs', 'flat stone'), 'The flat stone is in your paws, and it does not lie on the ground.'); assert.equal(w.state.carry.herbs!.n, 1)
  fresh(w); holds(w, { herbs: 1 }); assert.equal(lay(w, 'herbs', 'flat stones'), 'There is no "flat stones" within reach.')
  heap(w, { stone: 1 }); assert.match(lay(w, 'herbs', 'the big rock'), /There is no "the big rock"/)
})

test('2: one kind that he lays down is no heap, and he hears that he laid it there', t => {
  const w = world(t); holds(w, { herbs: 1, stick: 2 })
  assert.equal(lay(w, '1 bunch of herbs'), '1 bunch of herbs lies on the ground beside you now.'); assert.match(lines(w).join(), /^On the ground \([^)]*\): 1 bunch of herbs, where you laid it\.$/)
  assert.equal(lay(w, 'sticks'), '2 sticks lie on the ground beside you now, next to the herbs.'); assert.match(lines(w).join(), /^On the ground \([^)]*\): 1 bunch of herbs and 2 sticks, side by side, where you laid them\.$/)
  // What fell there by itself he did not lay.
  fresh(w); heap(w, { stick: 2 }); assert.match(lines(w).join(), /^On the ground \([^)]*\): 2 sticks\.$/)
  holds(w, { stick: 1 }); assert.equal(lay(w, 'stick'), '1 stick lies with the other sticks on the ground beside you now.'); assert.match(lines(w).join(), /: 3 sticks\.$/, 'not all of them are from him')
  // The hand moves it: it is not where he laid it.
  fresh(w); holds(w, { stick: 2 }); lay(w, 'sticks'); w.state.heaps = w.state.heaps.map(h => ({ ...h, x: h.x + 0.4 })); assert.match(lines(w).join(), /: 2 sticks\.$/)
})

test('2: in a house with a floor and on a bed it is not the ground', t => {
  const w = world(t), at = { x: w.state.x + 0.8, z: w.state.z, turn: 0 }, b = thing(w, 'bed', at); holds(w, { 'woven blanket': 1 })
  lay(w, 'blanket', 'bed'); assert.match(lines(w).join(), /^On the bed \([^)]*\): 1 woven blanket.*, where you laid it\.$/); assert(b)
  fresh(w); const h = house(w); fresh2(w, h.x, h.z); holds(w, { stick: 1 }); assert.equal(lay(w, 'stick'), '1 stick lies on the floor beside you now.'); assert.match(lines(w).join(), /^On the floor \(/)
})
const fresh2 = (w: World, x: number, z: number) => Object.assign(w.state, { x, z, heaps: [], carry: {} })

test('4: a rack that is half done says what is not there, and a whole one takes the herbs', t => {
  const w = world(t), at = { x: w.state.x + 0.9, z: w.state.z, turn: 0 }, b = thing(w, 'drying rack', at, {}, 0.5), left = (k: number) => { w.state.built = w.state.built.map(o => (o.id === b.id ? { ...o, left: o.work * (1 - k) } : o)); w.state.heaps = [] }
  holds(w, { 'dried herbs': 2 })
  const half = 'The drying rack is only half done. There is no stick across it, and the dried bunches of herbs fall through.'
  assert.equal(tries(w, 'hang', ['dried bunches of herbs'], '', 'drying rack'), `${half} You still hold the dried bunches of herbs.`)
  assert.equal(tries(w, 'hang', ['dried bunches of herbs'], 'to dry on the rack'), `${half} You still hold the dried bunches of herbs.`)
  assert.equal(lay(w, 'dried herbs', 'drying rack'), `${half} 2 dried bunches of herbs lie on the ground beside you now.`)
  holds(w, { 'dried herbs': 1 }); left(0.9); assert.equal(tries(w, 'hang', ['dried herbs'], '', 'drying rack'), 'The drying rack is almost done. Not all the sticks across it are there, and the dried bunch of herbs falls through. You still hold the dried bunch of herbs.')
  left(1); assert.match(tries(w, 'hang', ['dried herbs'], '', 'drying rack'), /^1 dried bunch of herbs hangs on the drying rack now\./)
  fresh(w); holds(w, { 'dried herbs': 2 }); assert.equal(tries(w, 'hang', ['dried herbs']), 'The dried bunches of herbs lie in the air. Nothing about them changes. You still hold the dried bunches of herbs.')
  for (const what of ['shelf', 'box', 'storehouse'] as const) { fresh(w); thing(w, what, at, {}, 0.5); holds(w, { nuts: 2 }); assert.match(lay(w, 'nuts', what), new RegExp(`^The ${what} is only half done\\. .* the nuts (fall|slide|roll) \\w+\\. 2 handfuls`), what) }
})

test('5: what he holds is not only "not within reach", and after a try that failed he hears that he still holds it, but not of a tool', t => {
  const w = world(t); holds(w, { 'dried herbs': 2 })
  assert.match(w.making.tries.gather('dried bunches of herbs'), /^There are no dried bunches of herbs within reach\. You hold 2 dried bunches of herbs\./)
  fresh(w); assert.doesNotMatch(w.making.tries.gather('dried bunches of herbs'), /You hold/)
  holds(w, { nuts: 1 }); assert.equal(tries(w, 'cook', ['nuts']), 'There is no fire here that burns. You still hold the handful of nuts.')
  fresh(w); holds(w, { stick: 1 }); assert.doesNotMatch(tries(w, 'dig', ['stick']), /still hold/)
  // What lies beside him he does not hold.
  fresh(w); heap(w, { nuts: 2 }); assert.doesNotMatch(tries(w, 'cook', ['nuts']), /still hold/)
  holds(w, { herbs: 2 }); assert.match(tries(w, 'cook', ['nuts', 'herbs']), / You still hold the herbs\.$/)
  settle(t, w)
})

const nuts = SOURCES.filter(o => o.what === 'nuts').map(o => ({ o, tree: treesNear(...o.at, 6).sort((a, b) => Math.hypot(a.x - o.at[0], a.z - o.at[1]) - a.trunk - Math.hypot(b.x - o.at[0], b.z - o.at[1]) + b.trunk)[0]! })).filter(n => n.tree?.model === 'great')
test('6: the ground under the great tree, and the base of it, are the ground there with the answer of the season', t => {
  const w = world(t), { o, tree } = nuts[0]!, set = (day: number) => { w.state.born = w.now() - day * DAY }
  Object.assign(w.state, { x: tree.x + tree.trunk + 1, z: tree.z }); w.turn(0); w.turn(360)
  assert(knownPlaces(w.state).some(p => p.name === 'great tree'))
  for (const [day, says] of [[3, /nuts on .* are not grown yet|[Nn]o nuts/], [40, /No nuts are left|Its nuts are gone/]] as const) for (const what of ['ground under the great tree', 'base of the great tree', 'the ground under the tree', 'foot of the great tree', 'tree', 'great tree']) {
    set(day); const said = w.lookAt(what); assert.doesNotMatch(said, /more than before/, what); assert.match(said, says, `${day} ${what}: ${said}`)
  }
  set(29); w.state.taken = {}; for (const what of ['ground under the great tree', 'tree', 'great tree']) assert.match(w.lookAt(what), /What you see there: .*nuts/, what)
  set(40); assert.match(w.lookAt('ground under the great tree'), /^Snow lies on the ground under the great tree\./)
  Object.assign(w.state, { x: tree.x + 60, z: tree.z }); assert.match(w.lookAt('ground under the great tree'), /too far away/); assert(o)
})

test('6: the pine, and another tree, where he has not stood today', t => {
  const w = world(t), pine = treesNear(...LAND.at, 200).find(q => q.model === 'pine' && treesNear(q.x, q.z, 9).length > 2)!, stand = (x: number, z: number) => { Object.assign(w.state, { x, z, activity: { kind: 'idle' } }) }
  w.state.born = w.now() - 3 * DAY; stand(pine.x + pine.trunk + 0.6, pine.z)
  assert.match(w.lookAt('ground under the pine'), /^You look at the ground under the pine\. /)
  const all: string[] = [], at = (): Pt => [w.state.x, w.state.z]
  for (let i = 0; i < 3; i++) {
    const says = w.lookAt('another tree'); if (/^You see no other tree/.test(says)) break
    assert.match(says, /^Another (?:tree|pine) stands (close|a few steps away|not far|far away), .*\. (The tree|The branches|The leaves)/); assert.equal(w.walkTo('another tree'), 'You walked to another tree.')
    const { activity: a } = w.state, end = a.kind === 'walk' ? a.path.at(-1)! : at(); stand(...end)
    const by = treesNear(...end, 6).sort((p, q) => Math.hypot(p.x - end[0], p.z - end[1]) - Math.hypot(q.x - end[0], q.z - end[1]))[0]!; all.push(`${by.x},${by.z}`)
  }
  assert(all.length > 1); assert.equal(new Set(all).size, all.length, all.join(' '))
})

test('the whistle sounds when he uses it, as when he blows it', t => {
  const w = world(t); w.state.items = [{ id: 'whistle', name: 'wooden whistle', text: '', x: w.state.x, z: w.state.z } as World['state']['items'][number]]
  for (const [action, idea] of [['blow', ''], ['use', ''], ['use', 'Blow the whistle softly so a hedgehog comes']]) assert.equal(tries(w, action!, ['1 wooden whistle'], idea), 'A high, soft note comes out of the whistle.', `${action} ${idea}`)
  for (const idea of ['hang the whistle on the wall', 'carve more holes in the whistle', 'give the whistle to the hedgehog']) assert.doesNotMatch(tries(w, 'use', ['1 wooden whistle'], idea), /note comes/, idea)
})

test('he hears when he eats the last of what he had put by', t => {
  const w = world(t), b = thing(w, 'drying rack', { x: w.state.x + 0.9, z: w.state.z, turn: 0 }); w.state.body.food = 20
  w.state.heaps = [{ id: 'h9', x: b.x, z: b.z, in: b.id, has: { herbs: { n: 7, old: 0, wet: 0 } } }]
  const eats = () => { w.state.activity = { kind: 'idle' }; return w.making.tries.eat('herbs') }
  assert.doesNotMatch(eats(), /are left where/); assert.match(eats(), /^You ate 2 bunches of herbs\. No herbs are left where you had put them\./)
  // Some lie in another place, and a basket that stands on the ground counts too.
  w.state.heaps = [{ id: 'h9', x: b.x, z: b.z, in: b.id, has: { herbs: { n: 1, old: 0, wet: 0 } } }, { id: 'h10', x: w.state.x + 0.5, z: w.state.z, has: { herbs: { n: 9, old: 0, wet: 0 } } }]; w.state.body.food = 20; assert.doesNotMatch(eats(), /are left where/)
})

test('he eats as many as he says, and without a number a meal', t => {
  const w = world(t), eats = (what: string) => { w.state.activity = { kind: 'idle' }; w.state.body.food = 10; return w.making.tries.eat(what) }
  holds(w, { fish: 9 }); for (const [what, n] of [['1 fish', 1], ['one fish', 1], ['a fish', 1], ['2 fish', 2], ['one of the fish', 1], ['fish', 3]] as const) assert.match(eats(what), new RegExp(`^You ate ${n} fish\\.`), what)
})

test('where only things of his lie, the place has their names, for him and on the map', t => {
  const w = world(t), { x, z } = w.state; w.state.heaps = [{ id: 'h1', x: x + 12, z, has: { stick: { n: 3, old: 0, wet: 0 }, reed: { n: 5, old: 0, wet: 0 }, stone: { n: 1, old: 0, wet: 0 } } }]
  assert.match(w.describe(), /Around you: .*reeds and sticks \(/); assert.doesNotMatch(w.describe(), /\bheap\b/); assert(places(w.state).some(p => p.name === 'reeds and sticks'))
  assert.match(w.walkTo('reeds and sticks'), /^You walked to the (reeds|sticks)\.$/)
})
