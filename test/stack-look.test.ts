import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import type { Built, Goods } from '../src/shared/made.ts'
import { hung, rack, stack, stacked } from '../src/web/keeps.ts'
import { Parts, type Fine } from '../src/web/parts.ts'

const batch = (n: number) => ({ n, old: 0, wet: 0 })
const thing = (parts: Record<string, number>, more: Partial<Built>): Built => ({ id: 'b9', what: 'own', name: 'wood stack', x: 0, z: 0, turn: 0, craft: 0.8, at: 0, work: 1, left: 0, wear: 0, mix: { body: { of: 'stick', n: 9, has: 9, need: 9, fit: 0.7, parts } }, ...more })
/** The triangles, and the materials: each of them is one draw call of the group. */
function size(fine: Fine, b: Built, has: Goods, draw: (o: Parts) => void, goods: (o: Parts) => void): { n: number; kinds: Set<string> } {
  const o = new Parts(1, fine); o.begin(b, new THREE.Matrix4(), 1); draw(o); o.begin({ id: 'h1', craft: 1 }, new THREE.Matrix4(), 1); goods(o)
  const all = o.all()
  return { n: [...all.values()].reduce((n, g) => n + g.attributes.position!.count / 3, 0), kinds: new Set(all.keys()) }
}
test('a full wood stack is no more work to draw than a full drying rack, near and far, and it needs no other material', () => {
  const r: Built = { ...thing({}, { what: 'drying rack', name: 'drying rack' }), mix: { legs: { of: 'stick', n: 6, has: 3, need: 3, fit: 1, parts: { stick: 6 } }, lace: { of: 'grass', n: 2, has: 2, need: 2, fit: 1, parts: { grass: 2 } } } }, food: Goods = { 'dried herbs': batch(14), 'dried fish': batch(6), fish: batch(6) }
  for (const fine of [0, 1, 2] as const) {
    const most = size(fine, r, food, o => rack(o, r), o => hung(o, food, r, false))
    for (const parts of [{ pole: 2, stick: 4, grass: 7, rope: 1 }, { 'flat stone': 6, stick: 4, bark: 5, vine: 1 }, { log: 2, pole: 4, reed: 6 }] as Record<string, number>[]) for (const has of [{ stick: batch(83) }, { log: batch(2), stick: batch(50) }, { pole: batch(16) }] as Goods[]) {
      const b = thing(parts, { store: 'wood' }), is = size(fine, b, has, o => stack(o, b), o => stacked(o, has))
      if (process.env.SHOW) console.log(fine, Object.keys(parts).join(), Object.keys(has).join(), is.n, 'of', most.n)
      assert(is.n <= most.n, `${is.n} of ${most.n} triangles at fineness ${fine}`)
      for (const k of is.kinds) assert(['wood', 'plain', 'stone'].includes(k), k)
    }
  }
})
