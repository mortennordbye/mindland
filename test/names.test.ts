/** A single thing by the end of its name: "golden key" and "key" are the tiny golden key. Never another kind of thing, and a word for a material stays that. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { World } from '../src/server/world.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { FINDS } from '../src/shared/finds.ts'
import { called, isCalled } from '../src/shared/names.ts'
import { stuffIn } from '../src/shared/craft.ts'
import { LAND } from './home.ts'

const T0 = Date.UTC(2027, 3, 1) + 10 * HOUR
/** things: [id, name, how far in front of him] */
function world(t: TestContext, things: [string, string, number][]) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: T0 })
  const dir = mkdtempSync(join(tmpdir(), 'ai-names-')), w = new World(dir), s = w.state; t.after(() => { w.stop(); rmSync(dir, { recursive: true, force: true }) })
  Object.assign(s, { born: T0 - 3 * DAY, woke: T0, x: LAND.at[0], z: LAND.at[1], activity: { kind: 'idle' } })
  s.items = things.map(([id, name, d]) => ({ id, name, x: s.x + d, z: s.z, came: T0 })); return w
}
const KEY = 'tiny golden key'

test('he takes the tiny golden key as "golden key" and as "key", and hears its whole name', t => {
  for (const word of ['golden key', 'key', KEY]) {
    const w = world(t, [['goldkey', KEY, 0.4]]); assert.match(w.pickUp(word), /^You hold the tiny golden key\./, word); assert.equal(w.state.holding, 'goldkey')
    assert.equal(w.pickUp(word), 'You already hold the tiny golden key.'); t.mock.timers.reset()
  }
})

test('he walks to it and looks at it by the shorter name', t => {
  const w = world(t, [['goldkey', KEY, 2]])
  assert.match(w.lookAt('key'), /^A key as small as a claw/); assert.match(w.lookAt('golden key'), /^A key as small as a claw/)
  assert.equal(w.pickUp('key'), 'The tiny golden key is too far away to reach.')
  assert.doesNotMatch(w.walkTo('key'), /^You know no/); assert.equal(w.state.activity.kind, 'walk')
})

test('two keys: the nearest, and the whole name always wins', t => {
  const w = world(t, [['key', 'iron key', 1.2], ['goldkey', KEY, 0.3]])
  assert.match(w.pickUp('key'), /tiny golden key/); w.putDown(); assert.match(w.pickUp('iron key'), /^You hold the iron key/)
  assert.equal(called([{ name: 'key', d: 9 }, { name: KEY, d: 1 }], 'key', o => o.d)!.d, 9)
})

test('never another kind of thing, and not a thing far away that he never touched', t => {
  const w = world(t, [['goldkey', KEY, 0.4], ['holestone', 'stone with a hole', 0.4]])
  for (const word of ['golden', 'tiny', 'ey', 'silver key', 'hole', 'monkey']) assert.equal(w.pickUp(word), `There is no "${word}".`, word)
  w.state.items = [{ id: 'goldkey', name: KEY, x: w.state.x + 60, z: w.state.z, came: T0 }]; assert.equal(w.pickUp('key'), 'There is no "key".')
  w.state.items[0]!.mine = true; assert.equal(w.pickUp('key'), 'The tiny golden key is too far away to reach.')
})

test('a word for a material keeps its meaning beside a thing that ends with it', t => {
  const w = world(t, [['stone', 'smooth stone', 0.4]]), s = w.state
  s.heaps = [{ id: 'h1', x: s.x, z: s.z + 0.3, at: T0, has: { stone: { n: 2, old: 0, wet: 0 } } } as never]
  assert.equal(w.pickUp('stone'), 'You have 2 stones now.'); assert.equal(s.holding, null)
  assert(!isCalled('smooth stone', 'stone')); assert(isCalled('smooth stone', 'smooth stone'))
})

test('a try means what lies there by the shorter name', t => {
  const w = world(t, [['bottle', 'blue bottle', 0.4], ['goldkey', KEY, 0.4]]), tries = (action: string, thing: string) => w.making.tries.attempt({ action, things: [thing], idea: '' })
  assert.equal(tries('tie', 'bottle'), 'The blue bottle stays as it is, and nothing comes of it.')
  assert.equal(tries('tie', 'golden key'), 'The tiny golden key stays as it is, and nothing comes of it.')
})

test('each find is itself by its last word, when that is no material', () => {
  for (const f of FINDS) { assert(isCalled(f.name, f.name)); const last = f.name.split(' with ')[0]!.split(' ').at(-1)!; assert.equal(isCalled(f.name, last), last === f.name || !stuffIn(last), f.name) }
  assert(isCalled('iron key with a red thread', 'iron key')); assert(isCalled('iron key with a red thread', 'key with a red thread')); assert(!isCalled('iron key with a red thread', 'red thread')); assert(isCalled('spool of red thread', 'spool'))
})
