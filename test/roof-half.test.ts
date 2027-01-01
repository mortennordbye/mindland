/** One half of his roof is worn and the other one is whole: what he reads names the half that lets the rain in. And what lies under the roof is not on it. */
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { house, shelter } from './home.ts'
import { DRY, his, WET } from './his.ts'
import { exposure, outOf } from '../src/shared/made.ts'

const HALF = /right half of the roof/, RAIN = /the rain comes in there/i
function worn(t: TestContext, left = 0, right = 0.63, now = DRY) {
  const a = his(t, now, 'home,turns,better'), h = house(a.w)
  a.s.built = a.s.built.map(b => (b.site === h.id && b.what === 'roof' ? { ...b, craft: 1, wear: b.side === 'left' ? left : right } : b))
  const at = (u: number) => a.stand(outOf(h, u, 0.3))
  at(-0.6)
  return { ...a, h, at, roof: (side: string) => a.s.built.find(b => b.site === h.id && b.what === 'roof' && b.side === side)! }
}

test('the case is real: much more rain comes in on the right', t => {
  const a = worn(t), rain = (u: number) => exposure(a.s.built, ...outOf(a.h, u, 0.3)).rain
  assert(rain(0.6) > 0.5 && rain(-0.6) < 0.35, `${rain(-0.6)} ${rain(0.6)}`)
})

test('at the whole half he hears which half is worn, in each way that he asks', async t => {
  const a = worn(t)
  for (const [name, input] of [['look_at', { target: 'left half of the roof' }], ['try', { action: 'tie', things: ['6 grass'], on: 'left half of the roof', idea: 'the left half of the roof tied fast' }]] as const) {
    a.at(-0.6); a.holds({ grass: 6 })
    const { says } = await a.act(name, input)
    assert.match(says, /left half of the roof/i, `${name}: ${says}`); assert.match(says, HALF, `${name}: ${says}`); assert.match(says, RAIN, `${name}: ${says}`)
  }
  assert.match(a.w.making.tries.describe(() => 'here').join(' '), /right half of the roof of [^;]*with large holes, and the rain comes in there/)
  assert.match((await a.act('look_at', { target: 'right half of the roof' })).says, RAIN)
  a.at(-0.6); a.holds({ grass: 30 }); assert.match((await a.act('go_on', { thing: 'left half of the roof', hours: 1 })).says, /right half of the roof is whole again/, 'his work goes where the hole is')
})

test('"the roof" is the half that is worn the most, and after that work nothing more is said of it', async t => {
  const a = worn(t, 0.2); a.holds({ grass: 30, board: 8 })
  const { says } = await a.act('go_on', { thing: 'roof', hours: 1 })
  assert.match(says, HALF, says); assert(a.roof('right').wear < 0.1 && a.roof('left').wear > 0.15, says)
  a.at(-0.6); assert.doesNotMatch((await a.act('look_at', { target: 'left half of the roof' })).says, RAIN)
})

test('both halves let the rain in: at each one he sees it, and whole ones let none in', async t => {
  for (const [left, right, yes] of [[0, 0, false], [0.6, 0.6, true], [0.5, 0.8, true]] as const) for (const half of ['left', 'right']) { const a = worn(t, left, right), { says } = await a.act('look_at', { target: `${half} half of the roof` }); assert.equal(/The rain comes in there\./.test(says), yes, says) }
})

test('a spot under the roof of the shelter is in the shelter, also when his house is near', async t => {
  const a = worn(t), id = shelter(a.w).id, [x, z] = outOf(a.h, 3.3, 0), low = { x, z }
  a.s.built = a.s.built.map(b => (b.site === id ? { ...b, x, z, turn: a.h.turn } : b)); a.stand(outOf(a.h, 1.4, 0.2)); a.holds({ grass: 3 }); a.s.heaps = []
  const { says } = await a.act('put_down', { what: '3 grass', on: 'dry spot under the roof of the shelter' }), h = a.s.heaps[0]!
  assert(Math.hypot(h.x - low.x, h.z - low.z) < 1.3, says)
})

test('in the rain he hears through which half it falls', async t => {
  const a = worn(t, 0, 0.63, WET); a.at(0.6); a.holds({ stick: 2, grass: 2 }); a.s.built = a.s.built.filter(b => b.what !== 'floor') // on bare earth he can try it
  assert.match((await a.act('try', { action: 'rub', things: ['2 sticks', '2 grass'], idea: 'a fire' })).says, /The rain comes through the right half of your roof and falls on it\./)
  a.at(0.6); a.w.grown.feels!.walked(a.s, a.w.now(), 20, outOf(a.h, 20, 0))
  let heard = ''
  for (let i = 0; i < 30 && !heard; i++) { a.at(0.6); heard = a.w.grown.feels!.tell(a.s, a.w.now()).find(l => /roof/.test(l)) ?? ''; if (!heard) a.w.grown.feels!.walked(a.s, a.w.now(), 20, outOf(a.h, 20, 0)) }
  assert.match(heard, HALF)
})

test('a dry spot under the roof is the floor there, and nothing slides down from the roof', async t => {
  for (const on of ['dry spot under the roof, near the door', 'the place under my roof', 'floor under the roof']) {
    const a = worn(t); a.holds({ grass: 3 })
    const { says } = await a.act('put_down', { what: '3 grass', on })
    assert.doesNotMatch(says, /slides? down|half of the roof/, `${on}: ${says}`); assert.match(says, /\blies?\b/, says); assert.equal(a.s.carry.grass, undefined, says)
  }
})
