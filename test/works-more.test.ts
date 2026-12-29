/** "Go on with the house" begins its next part, and who has rested much by day does not sit down again. */
import { at as free, house, thing } from './home.ts'
import { DRY, his } from './his.ts'
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { begun, nextOf } from '../src/server/begun.ts'
import { restsIn, sitsDown, UP } from '../src/server/restless.ts'
import type { World } from '../src/server/world.ts'
import { DAY, HOUR, MINUTE } from '../src/shared/clock.ts'
import type { Have } from '../src/shared/craft.ts'
import { BANNED } from '../src/shared/grow.ts'
import { homesOf, outOf, type Built } from '../src/shared/made.ts'

const ADVICE = /\b(should|must|have to|ought|need to|better|maybe|perhaps)\b/i
const fact = (l: string) => { assert.doesNotMatch(l, /undefined|NaN|~|\s\s/, l); assert.doesNotMatch(l, BANNED); assert.doesNotMatch(l, ADVICE); assert.doesNotMatch(l, /There is no "/, l) }

/** One whole post stands there, wood lies beside the house, and he stands in front of it. */
function onePost(t: TestContext, lies: Have = {}, side: Built['side'] = 'front left') {
  const a = his(t, DRY, 'home,restless'), site = free(8, 4, 3), p = thing(a.w, 'post', { ...site, turn: 0 }, { site: 's900', side })
  a.w.wild.stop()
  if (Object.keys(lies).length) { const [x, z] = outOf(p, -3.4, 0.4); a.s.heaps = [{ id: 'h900', x, z, has: Object.fromEntries(Object.entries(lies).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) }] }
  const go = async (thing?: string, hours = 2) => { a.well(); const o = await a.act('go_on', { ...(thing && { thing }), hours }); fact(o.says); return o }
  const parts = (what: string) => a.s.built.filter(b => b.site === 's900' && b.what === what), whole = (what: string) => parts(what).filter(b => b.left <= 0).length
  a.stand(outOf(p, -0.5, 2.3)); a.w.changed()
  return { ...a, p, go, parts, whole, home: () => homesOf(a.s.built).find(h => h.id === 's900')! }
}

test('the real case: one post and three poles beside it become four posts, and then he hears what the beams take', async t => {
  const a = onePost(t, { pole: 3 }), says: string[] = []
  let hours = 0
  for (let i = 0; i < 12 && a.whole('post') < 4; i++) { const o = await a.go('house', 1); says.push(o.says); hours += o.minutes / 60; assert(o.minutes > 5, 'each time he works') }
  assert.equal(a.whole('post'), 4); assert.deepEqual([...new Set(a.parts('post').map(b => b.side))].sort(), ['back left', 'back right', 'front left', 'front right']); assert.equal(a.s.heaps.length, 0, 'each post took one pole')
  assert(hours > 4 && hours < 12, `three posts are the work of hours: ${hours}`)
  assert.match(says[0]!, /^You began the post.* It stands at the front right corner of the house that you began\. 1 pole went into it\.$/); assert.match(says[1]!, /^You went on with the post/)
  const now = await a.go('the house'); assert(now.minutes < 1); assert.match(now.says, /has a post at each corner\..* It takes poles or logs, and vines, rope or long grass\. You have no poles or logs, and no vines, rope or long grass here\./)
})
test('it takes as long as when he sets the post himself', async t => {
  const a = onePost(t, { pole: 1 }), one = a.whole('post'); await a.go('house'); const by = a.s.built.at(-1)!, b = onePost(t); b.holds({ pole: 1 }); await b.act('try', { action: 'dig', things: ['1 pole'], idea: 'a post of the house' }); const as = b.s.built.at(-1)!
  assert.equal(one, 1); assert.deepEqual([by.what, by.side, by.work, Math.abs(by.left - as.left) < 0.05], [as.what, as.side, as.work, true])
})
test('without wood he hears what a post is and what he does not have, and no time goes by', async t => {
  const a = onePost(t), o = await a.go('house'); assert.equal(a.parts('post').length, 1); assert(o.minutes < 1)
  assert.match(o.says, /has a post\. Beams come on it when a post stands at each corner\. A post is a pole or a log that stands upright in the earth\. You have no poles or logs here\./)
  a.holds({ vine: 3 }); assert.match((await a.go('my house')).says, /You have no poles or logs here/); assert.equal(a.s.carry.vine!.n, 3)
})
test('poles that lie there can stand upright: he sees it before he tries', t => {
  const a = onePost(t, { pole: 3 }); assert.match(begun(a.s, a.w.now()).join(), /The poles that you have here are long and thick enough to stand like that, each as one post\./)
  const b = onePost(t, { log: 1 }); assert.match(begun(b.s, b.w.now()).join(), /The log that you have here is long and thick enough to stand like that\./)
})
test('from some way off he walks there first, in the same act, also when he names nothing', async t => {
  for (const word of ['my house', 'the posts', undefined]) { const a = onePost(t, { pole: 1 }); a.stand(outOf(a.p, 0, 14)); const o = await a.go(word); assert.match(o.says, /^You walked to the post\. You began the post/); assert.equal(a.parts('post').length, 2) }
  const a = onePost(t); a.stand(outOf(a.p, 0, 14)); assert.match((await a.go('house')).says, /^You walked to the post\. .*You have no poles or logs here/)
})
test('all his words for it, from each corner that can be the first', async t => {
  for (const [i, word] of ['house', 'the house', 'my hut', 'the building', 'the post', 'posts', 'the back right post', undefined].entries()) { const a = onePost(t, { pole: 1 }, (['front left', 'front right', 'back left'] as const)[i % 3]); assert.match((await a.go(word)).says, /^You began the post/, word); assert.equal(a.parts('post').length, 2); if (word?.includes('back right')) assert.equal(a.s.built.at(-1)!.side, 'back right') }
})
test('beams come only on four posts, and what he names is not taken for something else', async t => {
  const a = onePost(t, { pole: 4, vine: 4 }); assert.match((await a.go('the beams')).says, /Beams come on it when a post stands at each corner/); assert.equal(a.s.built.filter(b => b.site === 's900').length, 1)
  for (const side of ['front right', 'back right', 'back left'] as const) thing(a.w, 'post', { x: a.p.x, z: a.p.z, turn: 0 }, { site: 's900', side })
  assert.match((await a.go('house')).says, /^You began the beams .* 4 poles and 4 vines went into it\.$/); assert.equal(nextOf(a.home()), 'beams')
  while (a.whole('beams') < 1) assert.match((await a.go('house')).says, /^You went on with the beams/)
  assert.equal(nextOf(a.home()), 'roof'); assert.match((await a.go('house')).says, /The roof lies on the beams\./)
})
test('his shelter and other works keep their names', async t => {
  const a = onePost(t, { pole: 2 }), [x, z] = outOf(a.p, 5, 0)
  thing(a.w, 'frame', { x, z, turn: 0 }, { site: 's901', side: '' }, 0.5); a.stand([x, z])
  for (const word of ['shelter', 'my home']) { assert.match((await a.go(word, 0.25)).says, /row of leaning sticks/, word); assert.equal(a.parts('post').length, 1) }
  const b = onePost(t, { pole: 2 }); assert.match((await b.act('go_on', { thing: 'the bird house' })).says, /^There is no "the bird house" beside you/); assert.equal(b.parts('post').length, 1)
})
test('a whole house needs nothing', t => { const a = onePost(t); a.s.built = []; house(a.w); const h = homesOf(a.s.built)[0]!; assert.equal(nextOf(h), undefined); assert.equal(nextOf({ ...h, parts: h.parts.filter(p => p.what !== 'floor') }), 'floor') })

// ---- rest
const REST = /(legs do not want to be still|legs did not want to sit)/
/** For so many minutes he means to sit there. */
const means = (w: World) => { const a = w.state.activity; return a.kind === 'rest' ? Math.round((a.until - a.start) / MINUTE) : 0 }
/** By day, well, and with so many hours of rest behind him. */
function rested(t: TestContext, hours = 1.2) {
  const a = onePost(t), now = a.w.now(); a.s.fires = []; a.s.built = []
  a.s.events = [{ at: now - (hours + 0.6) * HOUR, text: 'Sat down to rest' }, { at: now - 0.6 * HOUR, text: 'Stood up again' }, { at: now - 0.5 * HOUR, text: 'Walked to the pool' }]
  Object.defineProperty(a.w.wild, 'company', { value: false, configurable: true })
  const sit = async (minutes = 30) => { a.well(); a.s.woke = Math.min(a.s.woke, a.w.now() - 3 * HOUR); a.w.describe(true); a.w.told(); const o = await a.act('rest', { minutes }); return { minutes: o.minutes, says: a.w.describe(true) } }
  return { ...a, sit }
}
test('after much rest by day the next one does not hold, again and again, and he feels why', async t => {
  const a = rested(t), seen = new Set<string>()
  for (let i = 0; i < 6; i++) { const o = await a.sit(); assert(o.minutes <= UP + 0.5, `${o.minutes}`); assert.match(o.says, REST); const l = o.says.split('\n').find(l => REST.test(l))!; assert.doesNotMatch(l.match(/(Your legs do not|You sat down, and)[^.]*\.[^.]*\./)![0], /\d|should|must/); seen.add(l); await a.clock.run(a.clock.now() + 40_000) }
  const b = rested(t, 0.5); assert((await b.sit()).minutes >= 9, 'little rest before it: he can sit')
})
test('the program starts again, and his body still knows how much it rested', () => {
  const now = DRY, ev = [{ at: now - 3 * HOUR, text: 'Sat down on the bed' }, { at: now - 1.9 * HOUR, text: 'Stood up again' }, { at: now - HOUR, text: 'Said: "Sat down"' }, { at: now - HOUR / 2, text: 'Stood up again' }]
  assert.deepEqual(restsIn(ev, now).map(r => Math.round((r.to - r.start) / MINUTE)), [66, 10]); assert.equal(sitsDown(ev, now, false), 'up'); assert.equal(sitsDown(ev, now + 5 * HOUR, false), 'short'); assert.equal(sitsDown([], now, false), 'short')
})
test('who needs his rest has it', async t => {
  const cases: [string, (a: ReturnType<typeof rested>) => void][] = [
    ['ill', a => { a.s.body.sick = a.w.now() + DAY }], ['hurt', a => { a.s.body.hurt = 0.5 }], ['hungry', a => { a.s.body.food = 15 }], ['cold', a => { a.s.body.warm = 28 }], ['tired', a => { a.s.woke = a.w.now() - 15 * HOUR }], ['afraid', a => { a.s.body.fear = 70 }],
    ['wet beside a fire', a => { a.s.body.wet = 0.5; a.s.fires = [{ id: 'f', x: a.s.x + 1, z: a.s.z, until: a.w.now() + 5 * HOUR }] }],
  ]
  for (const [name, set] of cases) { const a = rested(t); a.s.woke = a.w.now() - 3 * HOUR; set(a); a.w.rest(30); assert.equal(means(a.w), 30, name) }
  const n = rested(t); await n.clock.run(n.clock.now() + 14 * HOUR); n.s.activity = { kind: 'idle' }; n.s.woke = n.w.now() - 3 * HOUR; n.w.rest(30); assert.equal(means(n.w), 30, 'in the dark')
})
test('after hard work, and with an animal beside him, he sits for a good while, once', async t => {
  const a = rested(t), now = a.w.now(); a.s.events.push({ at: now, text: 'Built the post' }); a.s.events = a.s.events.map(e => (e.at < now ? { ...e, at: e.at - 1.5 * HOUR } : e))
  assert((await a.sit(60)).minutes >= 29); assert((await a.sit(60)).minutes <= UP + 0.5)
  const b = rested(t); b.s.events = b.s.events.map(e => ({ ...e, at: e.at - 2.6 * HOUR })); Object.defineProperty(b.w.wild, 'company', { value: true })
  const first = (await b.sit(60)).minutes; assert(first >= 29 && first < 45, `${first}`); let more = 0; for (let i = 0; i < 6; i++) more += (await b.sit(60)).minutes; assert(more < 60, `${more}`)
})
