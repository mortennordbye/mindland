/** With "order": a spot at his home that he names is that spot, the answer and the next look name the same place, and what he lays down without a word goes where he keeps it. */
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { house, shelter, thing } from './home.ts'
import { DRY, his } from './his.ts'
import { spotOf } from '../src/server/place.ts'
import { homeSpot, kindOf, STAYS, staysHere } from '../src/server/spots.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { some } from '../src/shared/craft.ts'
import { doorAt, keptFree, local, outOf, within, type Heap } from '../src/shared/made.ts'

export const LIVE = 'home,turns,rows,evening,knack,order'
function at(t: TestContext, now = DRY) {
  const a = his(t, now, LIVE), h = house(a.w), well = () => { Object.assign(a.s, { woke: a.w.now(), relieved: a.w.now() }); a.s.body = { ...a.s.body, at: a.w.now(), food: 90, water: 90, warm: 90, health: 100, sleep: 90, wet: 0, fear: 0, sick: 0, hurt: 0 } as never }
  a.s.heaps = []; a.s.fires = []
  return { ...a, h, well, to: (u: number, v: number) => { a.stand(outOf(h, u, v)); a.s.heading = h.turn; well() }, uv: (o: { x: number; z: number }) => local(h, o.x, o.z), pile: (u: number, v: number, has: Record<string, number>, more: Partial<Heap> = {}) => { const [x, z] = outOf(h, u, v), o = { id: `h${++a.s.made}`, x, z, ...more, has: Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) }; a.s.heaps = [...a.s.heaps, o]; return o.id } }
}
type Life = ReturnType<typeof at>
const look = (a: Life) => a.w.describe().split('\n')
/** The place in the answer, and the line of the next look with this stuff. */
const place = (says: string) => / on the (.+?) now[.,]/.exec(says)?.[1]
/** The same life again, with nothing on the ground. */
const clear = (a: Life) => { a.s.heaps = []; a.s.carry = {} }
function agrees(a: Life, says: string, what: string) { const is = place(says); assert(is, says); const all = look(a).filter(l => /^On the /.test(l) && l.includes(what)); assert(all.some(l => l.startsWith(`On the ${is} (`)), `${says}\n${all.join('\n')}`) }

/** His real words of the days from 17 on, and where he wanted it: under the roof, and at which wall. */
const WORDS: [on: string, wall?: string][] = [
  ['floor under my roof'], ['floor of the house'], ['ground under the roof'], ['ground under the right half of the roof', 'right'], ['floor'], ['floor of flat stone'], ['floor under the roof, by the right wall', 'right'], ['floor under the roof, beside the bunch of long grass'], ['dry spot under the roof, near the fire'], ['dry spot under the roof, by the fire'],
  ['ground under your roof'], ['ground under the roof by the fire'], ['floor under the roof, dry, by the fire'], ['floor under the roof'], ['floor under your roof'], ['under the beam of the house'], ['floor under the left half of the roof', 'left'], ['house'], ['under the roof'],
]
test('his own words for a spot under his roof are that spot, from outside and from inside', async t => {
  const a = at(t)
  for (const [on, wall] of WORDS) for (const [u, v] of [[3.5, 3.4], [-0.5, 0.3]] as const) {
    clear(a); a.to(u, v); a.holds({ stick: 4 })
    const { says } = await a.act('put_down', { what: 'sticks', on }), h = a.s.heaps.find(h => h.has.stick)
    assert(h && within(a.h, h.x, h.z), `${on} from ${u}: ${says}`); assert(!keptFree(a.s, h.x, h.z), `${on}: in the way`)
    if (wall) assert.equal(a.uv(h)[0] < 0 ? 'left' : 'right', wall, `${on}: ${says}`)
    assert.match(says, /under your roof now\./, on); assert.doesNotMatch(says, /in the open|beside you/, on); if (v > 2) assert.match(says, /^You walked to /, on)
    agrees(a, says, 'sticks')
  }
})
test('the axe that he wants on the floor under his roof lies there, and not in the open', async t => {
  const a = at(t); a.to(-1, 5); a.holds({ 'stone axe': 1 })
  const { says } = await a.act('put_down', { what: 'stone axe', on: 'floor under my roof' })
  assert.match(says, /^You walked to .+ of your house\. 1 stone axe lies on the floor by the \w+ wall, under your roof now\.$/); agrees(a, says, 'stone axe')
})
test('a wall that he names is that wall, inside and outside', async t => {
  const a = at(t); a.s.built = a.s.built.filter(b => b.what !== 'table')
  for (const [on, spot] of [['by the right wall', 'inside by the right wall'], ['floor by the left wall', 'inside by the left wall'], ['along the back wall', 'inside by the back wall'], ['outside by the right wall', 'outside by the right wall'], ['outside, by the left wall of my house', 'outside by the left wall'], ['behind the house', 'behind the house'], ['beside the door', 'beside the door']] as const) for (const [u, v] of [[-0.5, 4.6], [0.2, 0]] as const) {
    clear(a); a.to(u, v); a.holds({ stone: 3 })
    const { says } = await a.act('put_down', { what: 'stones', on }), h = a.s.heaps.find(h => h.has.stone)
    assert(h, `${on}: ${says}`); assert.equal(spotOf(a.s, a.h, h), spot, `${on}: ${says}`); agrees(a, says, 'stones')
  }
})
test('a heap that he names is that heap, also some steps away', async t => {
  const a = at(t)
  for (const [on, u] of [['heap of long grass', 1.4], ['dry heap of long grass by the fire', 1.4], ['dry heap of long grass under the roof by the fire', 1.4], ['heap', 1.4], ['the pile', 1.4], ['my dry grass pile', 1.4]] as const) {
    clear(a); const id = a.pile(u, -0.5, { grass: 3 }, { for: 'the dry heap by the fire', since: DRY }); a.to(-0.5, 5.5); a.holds({ grass: 2 })
    const { says } = await a.act('put_down', { what: 'long grass', on })
    assert.equal(a.s.heaps.find(h => h.id === id)?.has.grass?.n, 5, `${on}: ${says}`); assert.match(says, /^You walked to the long grass\. 2 bunches of long grass lie with the other long grass on the floor by the right wall, under your roof now\./, on); agrees(a, says, 'long grass')
  }
})
test('two kinds go each to their place, and a basket that is full goes where he names', async t => {
  const a = at(t); a.to(-0.5, 5); a.holds({ stick: 3, fern: 5 })
  const { says } = await a.act('put_down', { what: 'five ferns and three sticks', on: 'floor under my roof' })
  assert.equal(a.s.heaps.length, 2, says); for (const h of a.s.heaps) assert(within(a.h, h.x, h.z), says); assert.doesNotMatch(says, /You still hold/)
  a.to(-0.5, 5); a.s.heaps = []; a.holds({ basket: 1, roots: 4 })
  const two = await a.act('put_down', { what: 'basket', on: 'floor under my roof' }), h = a.s.heaps[0]!
  assert.equal(h.into, 'basket', two.says); assert(within(a.h, h.x, h.z) && !doorAt(a.s.built, h.x, h.z), two.says); assert.match(two.says, /under your roof now, with 4 roots in it/)
})
test('"ground under the shelter cover" is his shelter, and its look says so', async t => {
  const a = at(t), low = shelter(a.w), [x, z] = outOf(a.h, 6, 0)
  a.s.built = a.s.built.map(b => (b.site === low.id ? { ...b, x, z, turn: a.h.turn } : b)); a.stand([x, z + 3]); a.well(); a.holds({ fern: 3 })
  const { says } = await a.act('put_down', { what: 'ferns', on: 'ground under the shelter cover' }), h = a.s.heaps[0]!
  assert(Math.hypot(h.x - x, h.z - z) < 1.2, says); assert.match(says, /on the ground under the roof of your shelter now/); agrees(a, says, 'ferns')
})
test('no roof, no way there or another thing with that name: it is as before, and nothing is lost', async t => {
  const a = at(t); a.s.built = a.s.built.filter(b => b.what !== 'roof'); a.to(4, 3); a.holds({ stick: 2 })
  await a.act('put_down', { what: 'sticks', on: 'floor under my roof' }); assert.equal(a.s.heaps.reduce((n, h) => n + (h.has.stick?.n ?? 0), a.s.carry.stick?.n ?? 0), 2)
  const b = at(t); b.stand(outOf(b.h, 0, 40)); b.well(); b.holds({ stick: 2 }); const far = await b.act('put_down', { what: 'sticks', on: 'floor under my roof' })
  assert(b.s.carry.stick?.n === 2 ? /You still hold 2 sticks\.$/.test(far.says) : b.s.heaps.some(h => within(b.h, h.x, h.z)), far.says)
  for (const on of ['right wall of the house', 'on the wall', 'left half of the roof', 'beams on the posts', 'ground', 'grass', 'fire', 'floor beside my bed', 'flat stones stacked under the left half of the roof', 'door of reed and grass', 'stiff tray', 'basket of nuts']) assert.equal(homeSpot(on), undefined, on)
})
