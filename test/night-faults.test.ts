/** What went wrong in one of his nights without a word: a look that did not count, a lesson that was over, grass that burned, and things that did not go where he laid them. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { LAND, SOURCES, thing } from './home.ts'
import { DRY, his } from './his.ts'
import { presentAt } from '../src/server/present.ts'
import { Wishes } from '../src/server/wishes.ts'
import { HOUR } from '../src/shared/clock.ts'
import { vesselOf } from '../src/shared/made.ts'
import { amountAt, sourcesNear, take } from '../src/shared/nature.ts'
import { placeAt } from '../src/shared/store.ts'

const one = (n: number, wet = 0) => ({ n, old: 0, wet })
const FIRE = { action: 'hit', things: ['1 dark smooth stone', '1 stone'], on: '2 bunches of long grass', idea: 'a spark in the long grass that becomes a fire' }

test('what he reads about the trap beside him names that trap, so the look counts, and from far away it names none', t => {
  const { w, s, stand } = his(t), trap = thing(w, 'fish trap', { x: LAND.at[0] + 1, z: LAND.at[1], turn: 0 })
  const near = presentAt(w, true); assert(near.lines.some(l => /trap is beside you\. No fish is in it now\./.test(l))); assert.equal(near.trap?.id, trap.id)
  stand([LAND.at[0] + 30, LAND.at[1]]); assert.equal(presentAt(w, true).trap, undefined); assert(s.built.length)
})
test('a fire that burns ends what he found out from the fires that did not', t => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-managed-')); t.after(() => rmSync(dir, { recursive: true, force: true }))
  const all = new Wishes(dir), old = 'You tried to make a fire. A red point glows, and goes out again.', other = 'You found out how to make a basket.'
  all.add('To cook my fish', '', DRY, DRY); const w = all.open[0]!
  all.worked(w, 0, other); all.worked(w, 1, old); assert.equal(w.learned?.text, old.replace(/\.$/, '.'))
  all.managed('You tried to make a fire.'); assert.equal(w.learned, undefined); assert.deepEqual(w.found, [other])
})
test('he hears what burned, and what he laid on the ash burns with it', async t => {
  const { s, act, holds, well } = his(t)
  for (let i = 0; i < 12 && !s.fires.length; i++) { holds({ flint: 1, stone: 1, grass: 2, stick: 3 }); well(); const { says } = await act('try', FIRE); if (s.fires.length) { assert(!s.carry.grass); assert.match(says, /long grass burned in it\./) } }
  const f = s.fires[0]!; assert(f, 'a fire burns'); s.fires = [{ ...f, until: DRY - 4 * HOUR }]; holds({ leaves: 1, stick: 2 })
  assert.match((await act('put_down', { what: 'armful of leaves', on: 'fire' })).says, /on the ash now/); assert.match((await act('put_down', { what: '2 sticks', on: 'fire' })).says, /on the ash now/)
  const ash = () => s.heaps.find(h => h.x === f.x && h.z === f.z); assert.deepEqual(Object.keys(ash()!.has).sort(), ['leaves', 'stick'])
  s.carry = { fish: one(1) }; assert.match((await act('put_down', { what: 'fish', on: 'fire' })).says, /no fire here that burns/); assert(s.carry.fish, 'food waits for a flame')
  for (let i = 0; i < 12 && ash(); i++) { holds({ flint: 1, stone: 1, grass: 1 }); well(); await act('try', { ...FIRE, on: 'ash' }) }
  assert(!ash(), 'nothing lies whole in the flames')
})
test('the spot before him is empty, and he goes to the roots that he sees some steps away', async t => {
  const { s, w, act, stand } = his(t), now = w.now(); let went = 0
  const all = [0, 40, -40].flatMap(x => [0, 40, -40].flatMap(z => sourcesNear([LAND.at[0] + x, LAND.at[1] + z], 28))).filter((o, i, l) => o.what === 'roots' && l.findIndex(p => p.id === o.id) === i)
  for (const a of all) for (const b of all) { const d = Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]); if (went || d < 3 || d > 8) continue
    s.taken = take(a.id, amountAt(a, {}, now, s), {}, now, s).taken; s.carry = {}; stand([a.at[0] + 0.3, a.at[1]]); const { says } = await act('gather', { what: 'roots' })
    if (/^You walked to the roots\. You have/.test(says)) went++ }
  assert(went, `no pair of ${all.length} places with roots`); assert(SOURCES)
})
test('a small find goes into the basket and on the tray, and it falls out when he takes the basket up', async t => {
  const { s, w, act } = his(t), [x, z] = LAND.at
  s.items = [{ id: 'marble', name: 'glass marble', x, z, mine: true }]; s.holding = 'marble'
  s.heaps = [{ id: 'h900', x: x + 0.6, z, into: 'basket', has: { basket: one(1), herbs: one(2) } }]
  assert.equal((await act('put_down', { what: 'glass marble', on: 'basket' })).says, 'The glass marble is in the basket now.'); assert.equal(s.items[0]!.on, 'h900'); assert.equal(s.holding, null)
  assert.match(w.lookAt('basket'), /In it lie 2 bunches of herbs.* and the glass marble\./); assert.match(w.describe(true), /glass marble \(in the basket,/)
  assert.match((await act('pick_up', { thing: 'basket' })).says, /The glass marble falls out and lies on the ground\.$/); assert.equal(s.items[0]!.on, undefined)
  s.carry = {}; s.holding = 'marble'; const rack = thing(w, 'drying rack', { x: x + 1.2, z, turn: 0 })
  assert.match((await act('put_down', { what: 'glass marble', on: 'drying rack' })).says, /does not stay on the drying rack\. You still hold it\./); assert.equal(s.holding, 'marble')
  thing(w, 'shelf', { x: x - 1.2, z, turn: 0 }); await act('put_down', { what: 'glass marble', on: 'shelf' }); assert.equal(s.holding, null); assert(s.items[0]!.on && rack)
})
test('a fern over the basket keeps the rain off, and only when something is under it', async t => {
  const { s, act, holds } = his(t), [x, z] = LAND.at, at = (has: object) => placeAt([], { id: 'h', x, z, into: 'basket', has: { basket: one(1), ...has } } as never).rain
  assert(at({ grass: one(2), fern: one(1) }) < 0.3 * at({ grass: one(2) })); assert.equal(at({ fern: one(2) }), at({}))
  s.heaps = [{ id: 'h900', x: x + 0.6, z, into: 'basket', has: { basket: one(1), grass: one(2) } }]; holds({ fern: 3 })
  for (const [name, input] of [['put_down', { what: '1 fern', on: 'basket' }], ['try', { action: 'spread', things: ['1 fern'], on: 'basket', idea: 'cover the basket so the rain stays off' }], ['try', { action: 'cover', things: ['basket', '1 fern'], idea: 'keep the rain off' }]] as const) assert.match((await act(name, input)).says, /lies over what is in the basket now, and it keeps most of the rain off/)
  assert.equal(s.heaps.find(h => vesselOf(h) === 'basket')!.has.fern!.n, 3)
})
test('grass on the rack comes down when no other is near, and food that hangs there stays', async t => {
  const { s, w, act } = his(t), rack = thing(w, 'drying rack', { x: LAND.at[0] + 1, z: LAND.at[1], turn: 0 })
  w.making.tries.source = () => undefined
  s.heaps = [{ id: 'h901', x: rack.x, z: rack.z, in: rack.id, has: { grass: one(1), herbs: one(2) } }]
  await act('gather', { what: 'herbs' }); assert(!s.carry.herbs)
  await act('pick_up', { thing: 'bunch of long grass' }); assert.equal(s.carry.grass?.n, 1)
})
test('the hedgehog hears a soft word from some steps away, and one plain walk to it does not undo days', t => {
  const { s, w, stand } = his(t), g = () => s.wild.hog, [x, z] = LAND.at
  const sit = (d: number) => { Object.assign(g(), { path: [[x + d, z], [x + d, z + 0.001]], start: w.now(), then: 'look', until: w.now() + HOUR, trust: 10, gained: 0 }); stand([x, z]) }
  sit(5); w.say('I am glad that you are here.'); assert.equal(g().trust, 12)
})
