/** How his things look: a string is a part of its pole, one thing always looks the same, and the ground is bare only where he walks. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { fill, form } from '../src/shared/craft.ts'
import type { Built, Home } from '../src/shared/made.ts'
import { FRAME, frameParts, leaning } from '../src/shared/work.ts'
import './home.ts'

THREE.ImageBitmapLoader.prototype.loadAsync = () => new Promise(() => {})
const { bevelled, Parts, WOOD } = await import('../src/web/parts.ts'), { shelterPart, tieOf } = await import('../src/web/home.ts'), { groundAt, patches, worn } = await import('../src/web/trod.ts'), { piece } = await import('../src/web/goods.ts')
const thing = (what: Parameters<typeof form>[0], has: Record<string, number>, more: object = {}) => ({ id: 'b1', what, name: what, x: 0, z: 0, turn: 0, craft: 0.7, at: 0, wear: 0, work: 2, left: 0, mix: fill(form(what), has).mix, ...more }) as unknown as Built
const corners = (g: THREE.BufferGeometry | null) => g?.attributes.position!.count ?? 0

test('a string comes and goes with the wood that it holds, and is no part of its own', () => {
  const at = (far: number) => { const o = new Parts(1); o.begin({ id: 'a', craft: 1 }, new THREE.Matrix4(), far); for (let i = 0; i < 4; i++) { o.board(1, 0.1, 0.1, [0, i, 0]); o.lash([0, i, 0], [1, 0, 0], [0, 1, 0], 0.05, 0.05, 0xb59a6c) } return o.all() }
  const whole = at(1), half = at(0.5)
  assert.equal(corners(half.get('wood')!), corners(whole.get('wood')!) / 2); assert.equal(corners(half.get('plain')!), corners(whole.get('plain')!) / 2); assert.equal(at(0).size, 0)
})
test('the frame of a shelter shows as many sticks as he put there, and has no string that he did not use', () => {
  const b = thing('frame', { stick: 10, pole: 1 }, { site: 's1' }), h = { id: 's1', kind: 'shelter', x: 0, z: 0, turn: 0, parts: [b] } as unknown as Home, all = FRAME.posts + leaning(b)
  const cut = (n: number) => { const o = new Parts(1); o.begin(b, new THREE.Matrix4(), (n - 0.5) / all); shelterPart(o, b, h); return o.all() }
  assert.equal(frameParts(b, 1), all); assert.equal(tieOf(b), null); assert.ok(!cut(all).has('plain'))
  for (let n = 2; n <= all; n++) assert.ok(corners(cut(n).get('wood')!) > corners(cut(n - 1).get('wood')!), `stick ${n}`)
})
test('one thing looks the same after each reload', () => {
  const at = () => { const o = new Parts(1); o.begin({ id: 'h7', craft: 0.5 }, new THREE.Matrix4()); for (const [i, what] of ['pot', 'basket', 'fish', 'log', 'reed', 'stone axe'].entries()) piece(o, what, i); return [...o.all()].flatMap(([k, g]) => [k, ...g.attributes.position!.array, ...g.attributes.color!.array]) }
  assert.deepEqual(at(), at())
})
test('a branch has bark on its side and rings at its ends, and what is worn keeps that', () => {
  const o = new Parts(1); o.begin({ id: 'a', craft: 1, wear: 0.9 }, new THREE.Matrix4(), 1); o.branch(0.05, 1, [0, 0, 0])
  const c = o.all().get('wood')!.attributes.color!, faces = new Set(Array.from({ length: c.count }, (_, i) => Math.floor(c.getW(i) + 0.02)))
  assert.equal(c.itemSize, 4); assert.deepEqual([...faces].sort(), [WOOD.bark, WOOD.cut])
})
test('the edges of a board are worn off, it is closed, and it looks to the outside', () => {
  const g = bevelled(1, 0.1, 0.3, 0.01).toNonIndexed(), a = g.attributes.position!, p = (i: number) => new THREE.Vector3().fromBufferAttribute(a, i)
  let size = 0
  for (let i = 0; i < a.count; i += 3) size += p(i).dot(p(i + 1).cross(p(i + 2))) / 6
  assert.equal(a.count / 3, 44); assert.ok(size > 0.029 && size < 0.03, `${size}`)
})
test('the ground is bare in front of what he uses and round a fire, not round a sign, and it is dark under a thing', () => {
  const table = thing('table', { board: 3, pole: 2, vine: 2 }), sign = thing('sign', { board: 2, stick: 2, vine: 1 }, { x: 20 }), all = patches([], [table, sign], [{ id: 'f', x: 40, z: 0, until: 0 }], [])
  const share = (x: number, z: number) => { let n = 0; for (let i = 0; i < 25; i++) n += Number(worn(all, x + (i % 5) * 0.1 - 0.2, z + Math.floor(i / 5) * 0.1 - 0.2)); return n / 25 }
  assert.ok(share(0, 0.7) > 0.7); assert.equal(share(20, 0.7), 0); assert.ok(share(40, 0.8) > 0.7); assert.equal(share(10, 0), 0)
  assert.ok(groundAt(all, 0, 0).near > 0.2); assert.equal(groundAt(all, 10, 0).near, 0)
  const begun = patches([], [{ ...table, left: 2 }], [], []); assert.ok(groundAt(begun, 0, 0.7).trod < groundAt(all, 0, 0.7).trod)
})
