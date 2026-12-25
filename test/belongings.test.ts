import assert from 'node:assert/strict'
import { test } from 'node:test'
import { belongings, farIn } from '../src/shared/belongings.ts'
import './home.ts' // always the same land
import type { State } from '../src/shared/state.ts'

test('what he has on him, what lies where, and what he built', () => {
  const g = (n: number, old = 0, wet = 0) => ({ n, old, wet }), post = (side: string, left: number) => ({ id: `p${side}`, what: 'post', name: 'post', x: 10, z: 0, turn: 0, craft: 1, at: 0, mix: {}, work: 2, left, wear: 0, site: 's1', side })
  const s = {
    x: 0, z: 0, heading: 0, activity: { kind: 'idle' }, holding: 'spoon', carry: { stick: g(3, 0, 0.9), roots: g(1, 0.9) },
    items: [{ id: 'spoon', name: 'tin spoon', x: 0, z: 0 }, { id: 'cap', name: 'red cap', x: 40, z: 0 }],
    heaps: [{ id: 'h1', x: 3, z: 4, has: { reed: g(4), stone: g(0) } }], built: [post('front left', 0), post('front right', 1), { ...post('', 0), id: 'b', what: 'bed of leaves', name: 'mat of reeds', site: undefined, side: undefined, x: 5, z: 0 }],
  } as unknown as State
  const has = belongings(s, 0, [{ name: 'the stream', at: [41, 1] }])
  assert.deepEqual(has.on.map(o => [o.name, o.note]), [['Tin spoon', 'in his paw'], ['3 sticks', 'wet'], ['1 root', 'going bad']])
  assert.deepEqual(has.lies.map(o => [o.name, o.note, o.at]), [['4 reeds', '', [3, 4]], ['Red cap', 'at the stream', [40, 0]]])
  assert.deepEqual(has.built.map(o => [o.name, o.note]), [['Mat of reeds', 'done, beside his home'], ['House', '1 of 2 parts that he began is done']])
  // What he built is told by the land and his home, never by another thing that he built, or two things explain each other.
  const thing = (id: string, name: string, x: number) => ({ ...post('', 0), id, what: 'table', name, site: undefined, side: undefined, x }), far = { ...s, built: [post('front left', 0), thing('t', 'fish trap', 40), thing('m', 'mat', 43), thing('l', 'lamp', 300), thing('i', 'bench', 10.5)] } as unknown as State
  const places = [{ name: 'house', at: [10, 0] }, { name: 'fish trap', at: [40, 0] }, { name: 'mat', at: [43, 0] }, { name: 'heap', at: [41, 0] }, { name: 'the stream', at: [48, 1] }] as const, says = belongings(far, 0, places)
  assert.deepEqual(says.built.map(o => [o.name, o.note]), [['House', '1 of 1 parts that he began is done'], ['Bench', 'done, in his house'], ['Fish trap', 'done, at the stream, some way from his home'], ['Mat', 'done, at the stream, some way from his home'], ['Lamp', 'done, far from his home']])
  assert.deepEqual(belongings({ ...far, built: far.built.slice(1, 3) }, 0, places).built.map(o => o.note), ['done, at the stream', 'done, at the stream'], 'he has no home')
  assert.equal(says.lies.find(o => o.name === 'Red cap')!.note, 'at the fish trap', 'what only lies there is told as before')
  assert.deepEqual([farIn(1), farIn(40), farIn(1500)], ['beside him', '40 m from him', '1.5 km from him'])
})
