import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import type { Built, Goods } from '../src/shared/made.ts'
import { hung, onThePegs, pegs, rack, stack, stacked } from '../src/web/keeps.ts'
import { coverIn, openIn, overIt } from '../src/shared/stack.ts'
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
test('full pegs are less work to draw than a full drying rack, near and far, and they need no other material', () => {
  const r: Built = { ...thing({}, { what: 'drying rack', name: 'drying rack' }), mix: { legs: { of: 'stick', n: 6, has: 3, need: 3, fit: 1, parts: { stick: 6 } }, lace: { of: 'grass', n: 2, has: 2, need: 2, fit: 1, parts: { grass: 2 } } } }, food: Goods = { 'dried herbs': batch(14), 'dried fish': batch(6), fish: batch(6) }
  for (const fine of [0, 1, 2] as const) {
    const most = size(fine, r, food, o => rack(o, r), o => hung(o, food, r, false))
    for (const has of [{ 'stone axe': batch(1), spear: batch(1), rope: batch(1), basket: batch(1), 'digging stick': batch(1) }, { basket: batch(5) }, { 'woven cloak': batch(3), 'woven blanket': batch(1) }, { 'dried herbs': batch(5) }] as Goods[]) {
      const b = thing({ stick: 5 }, { name: 'pegs', pegs: { home: 's1', side: 'back' } }), is = size(fine, b, has, o => pegs(o, b), o => onThePegs(o, has, b))
      if (process.env.SHOW) console.log(fine, Object.keys(has).join(), is.n, 'of', most.n)
      assert(is.n <= most.n, `${is.n} of ${most.n} triangles at fineness ${fine}`); for (const k of is.kinds) assert(['wood', 'plain', 'stone'].includes(k), k)
    }
  }
})
/** The cover seen from above, along its slope, in squares of 4 cm: how many of them nothing lies over, without the outermost frayed edge. */
function open(fine: Fine, b: Built): number {
  const o = new Parts(1, fine); o.begin(b, new THREE.Matrix4()); stack(o, b)
  const bark = coverIn(b.mix.body!.parts!)!.of === 'bark', lies = new Set<string>(), U = 0.56, V = 0.34, S = 0.04
  for (const [kind, g] of o.all()) if (kind === (bark ? 'wood' : 'plain')) {
    const at = g.attributes.position!
    for (let i = 0; i < at.count; i += 3) { // each triangle, where it is high enough to be the cover
      const [p, q, r] = [0, 1, 2].map(j => [at.getX(i + j), at.getY(i + j), at.getZ(i + j)]) as [number[], number[], number[]]
      if (Math.min(p[1]!, q[1]!, r[1]!) < 0.42) continue
      for (let m = 0; m <= 24; m++) for (let n = 0; n <= 24 - m; n++) { const [s, t] = [m / 24, n / 24], [x, z] = [0, 2].map(j => p[j]! + (q[j]! - p[j]!) * s + (r[j]! - p[j]!) * t) as [number, number]; lies.add(`${Math.floor(x / S)} ${Math.floor(z / S)}`) }
    }
  }
  let n = 0
  for (let x = Math.ceil(-U / S); x < U / S - 1; x++) for (let z = Math.ceil(-V / S); z <= 8; z++) if (!lies.has(`${x} ${z}`)) n++
  return n
}
test('a cover that is called whole has no hole, and one with gaps in its words has them in the picture, near and far', () => {
  for (const id of ['b900', 'b31']) for (const parts of [{ stick: 4, grass: 7, rope: 1 }, { stick: 4, grass: 6 }, { stick: 4, reed: 5 }, { pole: 4, bark: 5, vine: 1 }] as Record<string, number>[]) for (const fine of [0, 1, 2] as const) {
    const b = (wear: number, more = parts) => thing(more, { id, store: 'wood', wear }), words = `${id} ${Object.keys(parts)[1]} ${Object.values(parts)[1]} at ${fine}`, are = [0, 0.05, 0.24, 0.3, 0.7].map(w => open(fine, b(w)))
    if (process.env.SHOW) console.log(words, are.join())
    for (const w of [0, 0.05, 0.24]) { assert.equal(openIn(b(w)).is, ''); assert.doesNotMatch(overIt(b(w)), /gaps|holes|gone/) }
    assert(are[0]! <= 2 && are[1]! <= 2 && are[2]! <= 2, `${words}: ${are}`); assert.match(overIt(b(0.3)), /There are holes in it/); assert(are[3]! > are[0]! + 6, `${words}: ${are}`); assert(are[4]! > are[3]!, `${words}: ${are}`)
  }
  const thin = thing({ stick: 4, grass: 3 }, { store: 'wood' }); assert.match(overIt(thin), /There are gaps in it/); for (const fine of [0, 1, 2] as const) assert(open(fine, thin) > 8)
})
