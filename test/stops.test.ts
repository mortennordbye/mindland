/** What stopped him from making things and making them better: a house that counted as food, one post that took all his roof words, a clay cup that was clay, and a step that was over and stayed. Found in his life on 28 December 2026. */
import { shelter, thing } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { begun } from '../src/server/begun.ts'
import { markEnds, openStep, Wishes } from '../src/server/wishes.ts'
import { World } from '../src/server/world.ts'
import { DAY } from '../src/shared/clock.ts'
import type { Have } from '../src/shared/craft.ts'
import { setGrow } from '../src/shared/grow.ts'
import { outOf, siteFor } from '../src/shared/made.ts'
import { waterNear } from '../src/shared/land.ts'

const HOUSE = 'To build a real house by my shelter, with posts, a roof and walls, so the rain and wind stay off me, my bed and my food.'
const goods = (has: Have) => Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: 0 }]))
function life(t: TestContext) {
  setGrow(['drive', 'matter', 'needs', 'pace', 'hangs', 'sense', 'turns', 'home']); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.UTC(2027, 5, 1, 9) })
  const dir = mkdtempSync(join(tmpdir(), 'ai-stops-')), w = new World(dir); t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  w.mortal = false; Object.assign(w.state, { items: [], activity: { kind: 'idle' } })
  const says = (has: Have, action: string, things: string[], idea: string, on?: string) => { w.state.carry = goods(has); w.state.activity = { kind: 'idle' }; return w.making.tries.attempt({ action, things, idea, ...(on && { on }) }) }
  return { dir, w, s: w.state, says }
}
/** His shelter, and one post of a house beside it. */
function withPost(w: World, far = 1) {
  const h = shelter(w), s = w.state; for (const p of h.parts) p.side = ''; [s.x, s.z] = [h.x, h.z]
  const at = siteFor('house', s.built, { x: s.x, z: s.z, heading: 0 }, [])
  const spot = typeof at === 'string' ? { x: s.x + 2, z: s.z, turn: 0 } : at, post = thing(w, 'post', spot, { site: 's99', side: 'front left' }, far)
  return { h, post }
}

test('a house that also keeps the rain off his food is no wish for food, so it gets its turn', t => {
  const { dir, w } = life(t), W = new Wishes(dir), now = w.now(), food = W.add('To have food enough for many days', '', now - 2 * DAY, 0)!, house = W.add(HOUSE, '', now - DAY, 0)!
  W.plan(food, [{ text: 'Fetch roots' }], true, now); W.plan(house, [{ text: 'Raise a post' }], false, now)
  W.takeTurns(now, false); W.takeTurns(now + DAY, false); assert.equal(W.front?.id, house.id)
  W.takeTurns(now + 1.2 * DAY, true); assert.equal(W.front?.id, food.id, 'hunger brings the food, and not the house')
  assert.equal(W.mayLead(food), false)
})
test('the half-done post of a house is whole: the step is over for him, and the next one is open', t => {
  const { dir, w, s } = life(t), W = new Wishes(dir), wish = W.add(HOUSE, '', w.now(), 0)!, { post } = withPost(w, 0.5)
  W.plan(wish, [{ text: 'Finish the half-done post, so one corner stands firm.' }, { text: 'Raise posts at the other three corners.' }])
  markEnds(wish, s, w.now()); assert.match(openStep(wish)!.text, /^Finish/)
  post.left = 0; markEnds(wish, s, w.now()); assert.match(openStep(wish)!.text, /^Raise/)
})
test('beside a shelter with one post of a house, words for a roof and a wall still mean the shelter', t => {
  const { w, says } = life(t), { h } = withPost(w)
  assert.doesNotMatch(says({ grass: 12 }, 'spread', ['8 bunches of long grass'], 'a thicker roof, so less rain comes through', 'shelter'), /Not every corner has a post|falls down on your head/)
  h.parts.find(p => p.what === 'cover')!.wear = 0.4
  assert.match(says({ grass: 12 }, 'spread', ['8 bunches of long grass'], 'a thicker roof, so less rain comes through', 'shelter'), /The cover on the sticks is (whole again|better than before)\./)
  assert.match(says({ grass: 12 }, 'spread', ['8 bunches of long grass'], 'a roof on the posts of my house', 'house'), /Not every corner has a post/)
})
test('no pole is here for the house, and he remembers where he laid some down', t => {
  const { w, s } = life(t); withPost(w); const line = () => begun(s, w.now()).join(' ')
  assert.doesNotMatch(line(), /once laid/)
  s.heaps = [{ id: 'h50', x: s.x + 30, z: s.z, has: goods({ pole: 2 }) } as never]; assert.match(line(), /You have no poles or logs here\. You once laid poles down [^.\d]+\./)
  s.carry = goods({ pole: 1 }); assert.doesNotMatch(line(), /once laid/)
})
test('a clay cup is no clay: he fills it at the water, and elsewhere it stays as it is', t => {
  const { w, s, says } = life(t); s.items = [{ id: 'cup', name: 'clay cup', x: s.x, z: s.z } as never]; s.holding = 'cup'
  assert.equal(says({}, 'press', ['clay cup'], 'a flat cup'), 'The clay cup stays as it is, and nothing comes of it.')
  assert.equal(says({}, 'fill', ['the clay cup'], 'water for my home'), 'There is no water within reach.')
  let at: [number, number] | undefined
  for (let r = 2; r < 90 && !at; r += 1) for (let a = 0; a < 6.28 && !at; a += 0.2) { const p: [number, number] = [s.x + Math.cos(a) * r, s.z + Math.sin(a) * r]; if (waterNear(...p, 1.2)) at = p }
  ;[s.x, s.z] = at!; assert.match(says({}, 'fill', ['clay cup'], 'water in the cup', 'stream'), /^The clay cup is full of water.*You pour it out again\./)
})
test('sticks for a larger rack do not hang the grass up', t => {
  const { w, s, says } = life(t), [x, z] = outOf({ x: s.x, z: s.z, turn: 0 }, 0, 1); thing(w, 'drying rack', { x, z, turn: 0 })
  assert.equal(says({ stick: 8, grass: 4 }, 'tie', ['8 sticks', '4 bunches of long grass'], 'make the drying rack bigger', 'drying rack'), 'The drying rack is whole, and no more sticks go into it. It stays as large as it is. You still hold the sticks and long grass.')
})
