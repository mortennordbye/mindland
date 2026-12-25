/** What grows only for a part of the year: under the tree and at the bush he sees that it is too early, or that it is over. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { World } from '../src/server/world.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { connected, putFelled, treesNear, waterNear, type Pt } from '../src/shared/land.ts'
import { amountAt, beforeSeason, MATERIALS, sourcesNear, type Material } from '../src/shared/nature.ts'
import { yearDay } from '../src/shared/seasons.ts'
import { heap, LAND, settle } from './home.ts'

const T0 = Date.UTC(2027, 3, 1) + 10 * HOUR
function world(t: TestContext, day = 3) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: T0 })
  const dir = mkdtempSync(join(tmpdir(), 'ai-seasons-')), w = new World(dir); t.after(() => { w.stop(); rmSync(dir, { recursive: true, force: true }) })
  Object.assign(w.state, { born: T0 - day * DAY, woke: T0, items: [] }); return w
}
const all = sourcesNear(LAND.at, 200), alone = (what: Material) => all.find(o => o.what === what && !all.some(q => q !== o && Math.hypot(q.at[0] - o.at[0], q.at[1] - o.at[1]) < 8 && ['nuts', 'berries', 'seeds'].includes(q.what)) && connected(LAND.at, o.at) && !waterNear(...o.at, 3))!
const stand = (w: World, [x, z]: Pt) => { Object.assign(w.state, { x, z, activity: { kind: 'idle' } }); w.turn(0) }
const EARLY = 'The nuts on this tree are not grown yet.', LATE = 'No nuts are left on this tree.'

test('in spring he sees under a nut tree that the nuts are not grown yet, whatever he tries', t => {
  const w = world(t), o = alone('nuts'); stand(w, o.at)
  assert.equal(w.making.tries.gather('nuts'), `There are no nuts here now. ${EARLY}`)
  assert.equal(w.walkTo('nuts'), `You do not know a place with nuts. ${EARLY}`)
  assert.equal(w.eat('nuts'), `There are no nuts here that you can eat. ${EARLY}`)
  for (const what of ['nuts', 'tree', 'ground']) assert(w.lookAt(what).endsWith(EARLY), `${what}: ${w.lookAt(what)}`)
  stand(w, [o.at[0] + 5, o.at[1]]); assert.match(w.making.tries.gather('nuts'), /^There are no nuts within reach\. The nuts on the tree near you are not grown yet\./)
})

test('in autumn they are there and nothing is said, also when he took all, and after it they are over', t => {
  const o = alone('nuts'), w = world(t, 29); stand(w, o.at)
  assert.doesNotMatch(w.lookAt('tree') + w.lookAt('ground'), /nuts (on|are left)/); assert.match(w.making.tries.gather('nuts'), /^You have/)
  w.state.activity = { kind: 'idle' }; w.state.carry = {}; w.state.taken = { [o.id]: { at: w.now(), left: 0, what: 'nuts' } }
  assert.equal(w.making.tries.gather('nuts'), 'There are no nuts here now.')
  w.state.born = T0 - 40 * DAY; w.state.taken = {}; assert.equal(w.making.tries.gather('nuts'), `There are no nuts here now. ${LATE}`); assert(w.lookAt('tree').endsWith(LATE))
})

test('it says nothing at a tree that bears none, and nuts are never at a pine', t => {
  const w = world(t), pine = treesNear(...LAND.at, 200).find(q => q.model === 'pine' && !all.some(o => o.what === 'nuts' && Math.hypot(o.at[0] - q.x, o.at[1] - q.z) < 25))!
  stand(w, [pine.x + pine.trunk + 0.6, pine.z]); assert.doesNotMatch(w.lookAt('tree') + w.making.tries.gather('nuts'), /grown yet|nuts are left/)
  for (const o of all.filter(o => o.what === 'nuts')) { const [q] = treesNear(...o.at, 6).sort((a, b) => Math.hypot(a.x - o.at[0], a.z - o.at[1]) - a.trunk - Math.hypot(b.x - o.at[0], b.z - o.at[1]) + b.trunk); assert(q && q.model !== 'pine' && q.model !== 'olive', o.id) }
})

test('berries and seeds in spring, and berries that he took himself', t => {
  const w = world(t), b = alone('berries'), s = alone('seeds')
  stand(w, b.at); assert.equal(w.making.tries.gather('berries'), 'There are no berries within reach. Only leaves are on the bushes now. The berries are not grown yet.')
  stand(w, s.at); assert.equal(w.making.tries.gather('seeds'), 'There are no seeds here now. The seeds here are not grown yet.')
  w.state.born = T0 - 18 * DAY; stand(w, b.at); w.state.taken = Object.fromEntries(sourcesNear(b.at, 9).filter(o => o.what === 'berries').map(o => [o.id, { at: w.now(), left: 0, what: 'berries' as const }]))
  assert.equal(w.making.tries.gather('berries'), 'There are no berries within reach. Only leaves are on the bushes now.')
})

test('"not grown yet" is true for the whole time in which it is said', () => {
  const early = MATERIALS.filter(m => beforeSeason(m, T0, { born: T0 })); assert.deepEqual(early, ['berries', 'nuts', 'seeds'])
  for (const m of early) for (let d = 0; d < 47; d += 0.5) { const life = { born: T0 }, now = T0 + d * DAY, o = all.find(o => o.what === m)!; if (beforeSeason(m, now, life)) assert(!Array.from({ length: 2 * d }, (_, k) => amountAt(o, {}, T0 + (k / 2) * DAY, life)).some((n, k, l) => n > l.at(-1)!), `${m} ${yearDay(now, life)}`) }
})

test('he asks for two things, and the answer is about both. When one of them is here he takes it', t => {
  const w = world(t), o = alone('nuts'); stand(w, o.at)
  assert.equal(w.making.tries.gather('nuts or berries'), `There are no nuts here now. ${EARLY} There are no berries within reach.`)
  heap(w, { stick: 3 }); assert.match(w.making.tries.gather('gold, nuts or sticks'), /^You have 3 sticks/); settle(t, w); assert.equal(w.state.carry.stick!.n, 3)
})

test('at the stump of a nut tree nothing is said of nuts on a tree', t => {
  const w = world(t), o = alone('nuts'); stand(w, o.at); t.after(() => putFelled())
  assert(w.lookAt('nuts').endsWith(EARLY))
  const tree = treesNear(...o.at, 3).sort((a, b) => Math.hypot(a.x - o.at[0], a.z - o.at[1]) - Math.hypot(b.x - o.at[0], b.z - o.at[1]))[0]!
  w.state.woods = [{ x: tree.x, z: tree.z, cut: 1, at: w.now(), way: 0, down: w.now(), up: 0 }]; putFelled(w.state.woods)
  for (const says of [w.making.tries.gather('nuts'), w.eat('nuts'), w.lookAt('ground')]) assert.doesNotMatch(says, /not grown yet|on this tree/, says)
})
