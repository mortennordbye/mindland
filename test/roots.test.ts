/** Roots that he looks for on and on: digging says where the nearest are, his store is not where they grow, and a found thing goes into his basket from some steps away. Found in his life on 28 December 2026. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { World } from '../src/server/world.ts'
import { setGrow } from '../src/shared/grow.ts'
import { blocked } from '../src/shared/land.ts'
import { amountAt, sourcesNear } from '../src/shared/nature.ts'
import { allSeen } from '../src/shared/seen.ts'

function world(t: TestContext) {
  setGrow(['drive', 'sense', 'pace']); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.UTC(2027, 5, 1, 9) })
  const dir = mkdtempSync(join(tmpdir(), 'ai-roots-')), w = new World(dir); t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  w.mortal = false; Object.assign(w.state, { items: [], seen: allSeen(), activity: { kind: 'idle' } })
  const { x, z } = w.state, root = sourcesNear([x, z], 100).filter(o => o.what === 'roots' && amountAt(o, {}, w.now(), w.state) > 1 && !blocked(...o.at)).sort((a, b) => Math.hypot(a.at[0] - x, a.at[1] - z) - Math.hypot(b.at[0] - x, b.at[1] - z))[0]!
  // A spot some way from them with no roots in reach.
  const at = [[14, 0], [-14, 0], [0, 14], [0, -14], [12, 12], [-12, -12]].map(([a, b]) => [root.at[0] + a!, root.at[1] + b!] as [number, number]).find(p => !blocked(...p) && !sourcesNear(p, 5).some(o => o.what === 'roots'))!
  Object.assign(w.state, { x: at[0], z: at[1], carry: { stick: { n: 1, old: 0, wet: 0 } } }); w.state.body.food = 70
  return { w, s: w.state, root }
}
const basket = (w: World, dx: number) => { w.state.heaps = [{ id: 'h1', x: w.state.x + dx, z: w.state.z, into: 'basket', has: { basket: { n: 1, old: 0, wet: 0 }, roots: { n: 4, old: 0, wet: 0 } } } as never] }

test('digging in vain says where the nearest roots are, as gathering does, and what he tried has its right name', t => {
  const { w, s } = world(t), dig = () => { s.activity = { kind: 'idle' }; return w.making.tries.attempt({ action: 'dig', things: ['1 stick'], on: 'bank', idea: 'roots to fill the basket' }) }
  assert.match(dig(), /There are no roots in it here\. The nearest that you have seen are [^.]+\.( Water comes up from below, slowly and brown, and the hole fills\.)?$/) // the spot can lie near water
  assert.equal(s.activity.kind === 'try' && s.activity.then.event, 'Tried to dig for roots. It did not work')
  s.seen = { ...s.seen, things: {} }
})
test('who goes to the roots and is not hungry goes where they grow, and to his store when he is hungry or says so', t => {
  const { w, s, root } = world(t), to = (n: string) => w.making.tries.lies(n)!; basket(w, 4)
  assert.notEqual(to('roots')[0], s.x + 4); assert.equal(Math.hypot(to('roots')[0] - root.at[0], to('roots')[1] - root.at[1]) < 30, true)
  assert.equal(to('roots in my basket')[0], s.x + 4); s.body.food = 30; assert.equal(to('roots')[0], s.x + 4)
})
test('a found thing for a basket some steps away: it is too far to reach, so he goes there, and that is no lie about the basket', t => {
  const { w, s } = world(t); basket(w, 5); s.items = [{ id: 'cup', name: 'clay cup', x: s.x, z: s.z } as never]; s.holding = 'cup'
  assert.equal(w.putDown('basket'), 'The basket is too far away to reach.'); assert.equal(s.holding, 'cup'); assert.equal(w.putDown('cloud'), 'You cannot put things on "cloud".')
  s.x += 4.4; assert.match(w.putDown('basket'), /^The clay cup is in the basket now\.$/); assert.equal(s.holding, null)
})
