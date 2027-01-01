/** With "order": a spot at his home that he names is that spot, the answer and the next look name the same place, and what he lays down without a word goes where he keeps it. */
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { house, shelter, thing } from './home.ts'
import { DRY, his } from './his.ts'
import { spotsOf, type Where } from '../src/server/place.ts'
import type { Picture } from '../src/server/picture.ts'
import { onlyKeeps, together } from '../src/server/reasons.ts'
import { homeSpot, kindOf, putsAway, STAYS, staysHere } from '../src/server/spots.ts'
import { withEvening } from '../src/server/then.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { isLight } from '../src/shared/seasons.ts'
import { some } from '../src/shared/craft.ts'
import { doorAt, keptFree, local, outOf, placeFor, siteFor, walkable, within, type Built, type Heap } from '../src/shared/made.ts'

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
    assert(h, `${on}: ${says}`); assert(spotsOf(a.s, a.h, h).includes(spot), `${on}: ${says}`); agrees(a, says, 'stones')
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

// ---- what stays free

test('the way to the door, the fire and the bed stay free, whatever he lays down and wherever he stands', async t => {
  const a = at(t), [bx, bz] = outOf(a.h, 1.2, -0.9), [fx, fz] = outOf(a.h, 1.5, 4.4); thing(a.w, 'bed', { x: bx, z: bz, turn: a.h.turn }); a.s.fires = [{ id: 'f1', x: fx, z: fz, until: a.w.now() - DAY }]
  let n = 7; const luck = () => (n = (n * 1103515245 + 12345) % 2147483648) / 2147483648, all = ['stick', 'fern', 'grass', 'roots', 'stone axe', 'reed', 'pole'], where = ['', '', 'ground', 'floor under my roof', 'home']
  for (let i = 0; i < 200; i++) {
    clear(a); const u = luck() * 7 - 3.5, v = luck() * 6.5 - 1.3, [x, z] = outOf(a.h, u, v); if (walkable(a.s.built).blocked(x, z)) continue
    a.to(u, v); a.s.heading = luck() * 6.28; const what = all[Math.floor(luck() * all.length)]!, on = where[Math.floor(luck() * where.length)]!
    a.holds({ [what]: 2 }); a.w.making.tries.walking(!on, () => a.w.making.tries.layDown(what, on))
    for (const h of a.s.heaps) { const kept = keptFree(a.s, h.x, h.z); assert(!kept || (kept === 'fire' && /stick|pole|roots|fern|grass|reed/.test(what)) || (kept === 'bed' && /fern|grass/.test(what)), `${what} on "${on}" at ${u.toFixed(1)} ${v.toFixed(1)}: ${kept}`) }
  }
})

// ---- each kind has its place

test('what he lays down at home without a word goes to the place of its kind, and the place stays when it is empty', async t => {
  const a = at(t); a.to(-0.5, 3.6); a.holds({ grass: 2 })
  const one = (await a.act('put_down', { what: 'long grass' })).says, was = a.s.heaps[0]!; assert(within(a.h, was.x, was.z), one); agrees(a, one, 'long grass')
  clear(a); a.to(3, 2.6); a.holds({ fern: 3 }); await a.act('put_down', { what: 'ferns' }); assert(Math.hypot(a.s.heaps[0]!.x - was.x, a.s.heaps[0]!.z - was.z) < 0.01)
  a.to(3, 2.6); a.holds({ stone: 3 }); const out = (await a.act('put_down', { what: 'stones' })).says, stones = a.s.heaps.find(h => h.has.stone)!; assert(!within(a.h, stones.x, stones.z), out); agrees(a, out, 'stones')
  const f = JSON.parse(readFileSync(join(a.dir, 'spots.json'), 'utf8')); assert.deepEqual(f.all.map((p: { kind: string }) => p.kind), ['dry stuff', 'stones'])
})
test('a wall that he names two times is the place from then on, and one other time is not', async t => {
  const a = at(t); a.s.built = a.s.built.filter(b => b.what !== 'table'); const lay = async (on?: string) => { clear(a); a.to(-0.5, 3.6); a.holds({ grass: 2 }); await a.act('put_down', { what: 'long grass', ...(on && { on }) }); return spotsOf(a.s, a.h, a.s.heaps[0]!)[0] }
  await lay('by the right wall'); assert.equal(await lay(), 'inside by the right wall'); await lay('by the back wall'); assert.equal(await lay(), 'inside by the right wall'); await lay('by the back wall'); await lay('by the back wall'); assert.equal(await lay(), 'inside by the back wall')
})
test('his picture of his place comes first', async t => {
  const a = at(t), p = a.w.grown.part('order') as unknown as { open: () => unknown }; p.open = () => [{ id: 1, kind: 'stuff', of: 'grass', where: 'inside by the left wall', home: a.h.id, at: 0 }] as never
  a.to(-0.5, 3.6); a.holds({ grass: 2 }); const { says } = await a.act('put_down', { what: 'long grass' }); assert.equal(spotsOf(a.s, a.h, a.s.heaps[0]!)[0], 'inside by the left wall', says)
})
test('what he wants in his picture and then lays down with the same words is done', async t => {
  for (const where of ['inside by the left wall', 'inside by the right wall', 'inside by the back wall', 'outside by the left wall', 'outside by the right wall', 'behind the house', 'beside the door', 'by the fire'] satisfies Where[]) for (const words of [true, false]) {
    const a = at(t), p = a.w.grown.part('order') as unknown as Picture, [x, z] = outOf(a.h, 1.5, 4.4); a.s.built = a.s.built.filter(b => b.what !== 'table'); a.s.fires = [{ id: 'f1', x, z, until: a.w.now() + 3 * HOUR }]
    a.to(-3.3, 2.5); a.holds({ grass: 2 }); assert.equal(p.takes([{ what: 'long grass', where }], a.s, a.w.now()).length, 1, where); p.pulse(a.s, a.w.now()); assert.equal(p.open().length, 1)
    const { says } = await a.act('put_down', { what: 'long grass', ...(words && { on: where }) }); p.pulse(a.s, a.w.now()); assert.equal(p.open().length, 0, `${where}: ${says}`); assert(p.forOwner()[0]?.done)
  }
})
test('in the evening a tool goes where he keeps it, also in the dark, and with "order" his evening says so', async t => {
  const evening = () => JSON.stringify(withEvening([{ name: 'sleep', input_schema: { type: 'object' } }]))
  assert.deepEqual(putsAway({ what: 'stone axe' }), { on: 'where I keep it' }); assert.equal(putsAway({ what: 'long grass' }), undefined); assert.equal(putsAway({ what: 'stone axe', on: 'bed' }), undefined)
  const b = at(t, DRY + 12 * HOUR); b.to(-0.5, 3.4); b.holds({ 'stone axe': 1 }); assert.match((await b.act('put_down', { what: 'stone axe' })).says, /beside you/) // in the dark he names the place, or it lies beside him
  for (const on of ['where I keep it', 'its place']) {
    const a = at(t, DRY + 12 * HOUR), id = a.pile(1.3, 0.4, { 'stone axe': 1 }); assert(!isLight(a.w.now(), a.s)); a.to(-0.5, 3.4); a.holds({ 'stone axe': 1 })
    const { says } = await a.act('put_down', { what: 'stone axe', ...(on && { on }) }); assert.equal(a.s.heaps.find(h => h.id === id)?.has['stone axe']?.n, 2, `${on}: ${says}`)
    assert.match(evening(), /a tool that you left goes where you keep it\./)
  }
})
test('he is stopped on the way to the spot: he still has it in his paws, and reads that', async t => {
  const a = at(t); a.to(-0.5, 6.5); a.holds({ grass: 2 }); const run = a.w.toSpot.bind(a.w)
  a.w.toSpot = to => { const says = run(to); void a.clock.wait(600).then(() => { a.w.changed('Woke up all at once') }); return says }
  const { says } = await a.act('put_down', { what: 'long grass', on: 'floor under my roof' }); assert.match(says, /^You walked .+ You still hold 2 bunches of long grass\.$/); assert.equal(a.s.carry.grass?.n, 2); assert.equal(a.s.heaps.length, 0)
})
test('what he works with, what is for a work and what is for the fire stays beside him', async t => {
  const a = at(t), beside = async (input: Record<string, unknown>, k: string, set = () => {}) => { clear(a); a.to(3, 2.6); set(); a.holds({ [k]: 2 }); const { says } = await a.act('put_down', input); assert.match(says, / lie (?:with .*)?on the ground /); assert(a.s.heaps.some(h => h.has[k] && Math.hypot(h.x - a.s.x, h.z - a.s.z) < 1.5), says); assert.doesNotMatch(says, /walked/) }
  await beside({ what: 'sticks', for: 'the fence' }, 'stick'); await beside({ what: 'sticks', [STAYS]: true }, 'stick')
  await beside({ what: 'sticks' }, 'stick', () => { a.s.fires = [{ id: 'f1', x: a.s.x + 1, z: a.s.z, until: a.w.now() + HOUR }] })
  const act = (name: string, input: object, id = '1') => ({ id, name, input })
  assert(staysHere([act('put_down', { what: 'sticks' }), act('try', { action: 'tie', things: ['sticks'] })], 0)); assert(!staysHere([act('put_down', { what: 'sticks' }), act('try', { action: 'tie', things: ['2 reeds'] })], 0))
  assert(!staysHere([act('walk_to', { target: 'house' }), act('put_down', { what: 'sticks' }), act('say', { text: 'so' })], 1)); assert.deepEqual(['stone axe', 'stone', 'pole', 'stick', 'grass', 'roots', 'fish'].map(k => kindOf(k)).slice(0, 5), ['tools', 'stones', 'poles', 'sticks', 'dry stuff'])
})
test('a broken file, a file of another form and a house that is gone do him no harm', async t => {
  for (const text of ['{', '[]', '{"v":1,"all":[null,{"home":1},{"home":"s1","kind":"tools","u":"x","v":0}],"round":[1]}', '{"v":9}']) {
    const a = at(t); writeFileSync(join(a.dir, 'spots.json'), text); const { Spots } = await import('../src/server/spots.ts'), body = (a.w.making.tries.spots as unknown as Record<string, unknown>)
    assert(body); const s = new Spots({ get state() { return a.s }, grown: a.w.grown } as never, a.dir); a.to(-0.5, 0); assert(s.find('grass', undefined, undefined, () => true), text)
  }
  const a = at(t); a.to(-0.5, 0); a.holds({ grass: 1 }); await a.act('put_down', { what: 'long grass' }); a.s.built = []; a.holds({ grass: 1 }); assert.match((await a.act('put_down', { what: 'long grass' })).says, /beside you/)
})

// ---- his camp stays tidy

const kinds = (a: Life) => a.s.heaps.map(h => Object.keys(h.has).join('+')).sort()
test('load after load at home makes one heap of each kind, whatever words he has for laying it by', async t => {
  const a = at(t); for (const [what, k, why, u, v] of [['roots', 'roots', 'keeping roots laid by for winter', 3, 2.6], ['nuts', 'nuts', 'keeping nuts laid by for winter', -3.5, 1], ['roots', 'roots', 'laying by roots for winter', 2, 6], ['sticks', 'stick', undefined, 3, 1], ['sticks', 'stick', 'keeping sticks dry', -3, 3], ['logs', 'log', undefined, 3.4, 2], ['long grass', 'grass', undefined, -2.5, 4], ['ferns', 'fern', 'later', 3, 0]] as const) { a.to(u, v); a.s.carry = {}; a.holds({ [k]: 2 }); await a.act('put_down', { what, ...(why && { for: why }) }) }
  assert.equal(a.s.heaps.length, 3 + Number(kinds(a).some(k => k === 'log')), kinds(a).join(' | ')); for (const h of a.s.heaps) assert(spotsOf(a.s, a.h, h).some(s => / wall$/.test(s)), JSON.stringify(h))
  const food = a.s.heaps.find(h => h.has.roots)!; assert.equal(food.has.roots!.n, 4); assert.equal(food.for, 'winter')
})
test('the props for one beam are one heap, and what is for two works is two', async t => {
  const a = at(t); for (const why of ['props for the beam of the left roof', 'a prop standing up under the beam', 'a stack to stand on, so my paws reach the beam']) { a.to(-0.5, 0); a.s.carry = {}; a.holds({ pole: 1 }); await a.act('put_down', { what: 'pole', on: 'floor under the roof', for: why }) }
  assert.equal(a.s.heaps.length, 1); assert.equal(a.s.heaps[0]!.for, 'the beam')
  a.to(-0.5, 0); a.holds({ pole: 1 }); await a.act('put_down', { what: 'pole', on: 'floor under the roof', for: 'the bed' }); assert.equal(a.s.heaps.length, 2)
  assert.equal(together('the dog, a soft spot under the roof', 'the beam'), undefined); assert.equal(together('a dry heap for the fire, under the roof', 'the roof'), undefined); assert.equal(together(undefined, 'the beam'), undefined)
})
test('two reasons join only when nothing true gets lost', () => {
  for (const [one, two] of [['not for the fire', 'sticks for the fire'], ['the beam of the shelter', 'the beam of my house'], ['the beam of the shelter', 'the beam'], ['the dog\'s bed', 'my bed'], ['the basket for Ada', 'a new basket'], ['props for the left wall', 'the right wall'], ['a rope to tie the beam', 'a rope for the fish trap'], ['the beams', 'the left wall of the house'], ['the roof', 'the left half of the roof'], ['cooking on the fire', 'the low fire'], ['later, when I have a better way to tie it', 'winter'], ['winter', 'later'], ['keeping it dry', 'winter'], [undefined, 'keeping it laid by, and for the dog when he\'s hungry']] as const) { assert.equal(together(one, two), undefined, `${one} + ${two}`); assert.equal(together(two, one), undefined, `${two} + ${one}`) }
  for (const [one, two, is] of [['winter', undefined, 'winter'], ['keeping roots laid by for winter', 'winter', 'winter'], ['keeping roots laid by for winter', undefined, 'winter'], ['later, when I have a better way to tie it', undefined, 'later, when I have a better way to tie it'], ['props for the beam of the left roof', 'a prop standing up under the beam', 'the beam'], ['the left wall of the house', 'props for the left wall', 'the left wall'], ['fuel, the fire is low', 'sticks for the fire', 'the fire']] as const) { assert.deepEqual(together(one, two), { for: is }, `${one} + ${two}`); assert.deepEqual(together(two, one), { for: is }, `${two} + ${one}`) }
})
test('after a walk to another thing than his house, what he lays down without a spot lies there', async t => {
  const act = (name: string, input: object) => ({ name, input }), down = act('put_down', { what: '3 sticks', for: 'dry sticks kept under my roof by the fire, for lighting it later' })
  for (const target of ['cold ash', 'drying rack', 'stiff tray', 'shelter', 'dog', 'right wall of the house']) assert(staysHere([act('walk_to', { target }), down], 1), target)
  for (const target of ['house', 'my house', 'the hut', 'home']) assert(!staysHere([act('walk_to', { target }), down], 1), target)
  assert(!staysHere([act('walk_to', { target: 'cold ash' }), act('walk_to', { target: 'house' }), down], 2)); assert(staysHere([act('walk_to', { target: 'drying rack' }), act('put_down', { what: 'nuts' }), down], 2)); assert(!staysHere([act('walk_to', { target: 'drying rack' }), act('put_down', { what: 'nuts', on: 'floor under my roof' }), down], 2))
  const a = at(t); a.to(3, 2.6); a.s.fires = [{ id: 'f1', x: a.s.x + 0.8, z: a.s.z, until: a.w.now() - 2 * DAY }]; a.holds({ stick: 3 }) // ash that is cold since long
  await a.act('put_down', { ...down.input, ...(staysHere([act('walk_to', { target: 'cold ash' }), down], 1) && { [STAYS]: true }) })
  const { says } = await a.act('burn', { what: 'sticks' }); assert.doesNotMatch(says, /too far/)
})
test('in the dark he lays a thing beside him also by a fire, and never walks for nothing', async t => {
  const s0 = at(t).s; let now = DRY; while (isLight(now, s0)) now += HOUR / 2
  for (const k of ['stone axe', 'flat stone']) for (const fire of [true, false]) {
    const a = at(t, now); a.to(3.5, 3); if (fire) a.s.fires = [{ id: 'f1', x: a.s.x + 1, z: a.s.z, until: a.w.now() + 3 * HOUR }]
    a.holds({ [k]: 1 }); const from = [a.s.x, a.s.z], { says } = await a.act('put_down', { what: k }); assert.match(says, /beside you/, says); assert.doesNotMatch(says, /walked/, says); assert.deepEqual([a.s.x, a.s.z], from, says)
  }
  // the day ends on the way: he lays it where he went, not beside him
  const a = at(t); a.to(3.5, 4); a.holds({ grass: 2 }); const run = a.w.toSpot.bind(a.w); a.w.toSpot = to => { const says = run(to); a.s.fires = [{ id: 'f9', x: to.stand[0] + 0.5, z: to.stand[1], until: a.w.now() + HOUR }]; return says }
  const { says } = await a.act('put_down', { what: 'long grass' }); assert.match(says, /^You walked /); assert.doesNotMatch(says, /beside you/)
})
test('each spot along a wall counts, also when a processor rounds another way', t => {
  const a = at(t), find = () => a.w.making.tries.spots!.find('grass', { at: 'in', wall: 'left' } as never, undefined, () => false), counts = [0, 1e-9, -1e-9].map(off => {
    clear(a); a.to(-0.5, 0); let n = 0
    for (let to = find(); to && Math.abs(to.u + 1.4) < 0.01; to = find()) { a.pile(to.u, to.v * (1 - off) + off, { grass: 1 }); n++ }
    return n
  })
  assert(counts[0]! >= 2 && counts.every(n => n === counts[0]), counts.join())
})
test('wet stuff does not go to the dry, and a heap that is full gets no more', async t => {
  const a = at(t), lays = async (k: string, n: number, wet = 0, input = {}) => { a.to(-0.5, 0); a.s.carry = {}; a.holds({ [k]: n }); a.s.carry = { [k]: { ...a.s.carry[k]!, wet } }; return (await a.act('put_down', { what: some(2, k).slice(2), ...input })).says }
  await lays('stick', 4); await lays('stick', 4, 0.9); assert.deepEqual(a.s.heaps.map(h => h.has.stick!.n), [4, 4]); assert(a.s.heaps.some(h => h.has.stick!.wet < 0.05))
  await lays('stick', 2, 0.1); assert.deepEqual(a.s.heaps.map(h => h.has.stick!.n).sort(), [4, 6]) // a little damp is the same
  clear(a); for (let i = 0; i < 12; i++) agrees(a, await lays('grass', 10), 'long grass')
  assert(a.s.heaps.length >= 3, String(a.s.heaps.length)); for (const h of a.s.heaps) assert(h.has.grass!.n < 40, String(h.has.grass!.n))
})
test('what a person, an animal or another work is named for is not laid by', () => {
  for (const why of ['the dog\'s spot, soft and dry', 'Ada, when she comes later', 'the fence, later', 'keeping it laid by, and for the dog when he\'s hungry', 'keeping it dry, and for the fence', 'a spot for the dog, soft and off the wet ground']) assert(!onlyKeeps(why), why)
  for (const why of [undefined, 'winter', 'keeping roots laid by for winter, out of the rain', 'later, when I have a better way to tie it', 'keeping food under the roof']) assert(onlyKeeps(why), why)
})
test('the spot of a piece that is done is the place of its kind from then on', async t => {
  const a = at(t), p = a.w.grown.part('order') as unknown as Picture, lay = async (on?: string) => { a.to(-0.5, 3.6); a.s.carry = {}; a.holds({ grass: 2 }); await a.act('put_down', { what: 'long grass', ...(on && { on }) }); p.pulse(a.s, a.w.now()); return spotsOf(a.s, a.h, a.s.heaps.at(-1)!)[0] }
  a.s.built = a.s.built.filter(b => b.what !== 'table'); assert.equal(await lay('by the right wall'), 'inside by the right wall'); p.takes([{ what: 'long grass', where: 'inside by the left wall' }], a.s, a.w.now())
  a.s.heaps = []; assert.equal(await lay(), 'inside by the left wall'); assert.equal(p.open().length, 0); a.s.heaps = []; assert.equal(await lay(), 'inside by the left wall')
  assert(JSON.parse(readFileSync(join(a.dir, 'spots.json'), 'utf8')).all.find((o: { kind: string }) => o.kind === 'dry stuff').u < 0)
  a.s.heaps = []; await lay('by the back wall'); a.s.heaps = []; await lay('by the back wall'); a.s.heaps = []; assert.equal(await lay(), 'inside by the back wall')
})
test('beside the door is beside it, also when the old shelter stands there, and straight before it is not', async t => {
  const a = at(t), [sx, sz] = outOf(a.h, -0.5, 2.6); assert(!spotsOf(a.s, a.h, { x: sx, z: sz }).includes('beside the door'))
  const low = shelter(a.w), [x, z] = outOf(a.h, 0.05, 3.39); a.s.built = a.s.built.map(b => (b.site === low.id ? { ...b, x, z, turn: a.h.turn - 1.3 } : b)); const [bx, bz] = outOf(a.h, -1.7, 2.3); thing(a.w, 'table', { x: bx, z: bz, turn: a.h.turn }); a.to(-3.4, 2.5); a.holds({ stone: 2 }) // so the shelter stands at his real camp
  const { says } = await a.act('put_down', { what: 'stones', on: 'beside the door' }), [u, v] = a.uv(a.s.heaps[0]!); assert(Math.hypot(u + 0.5, v - 1.7) < 2.2, `${u} ${v}: ${says}`); agrees(a, says, 'stones')
})
test('he lays nothing through a wall', async t => {
  for (const on of ['by the right wall', 'floor under the right half of the roof']) { const a = at(t); a.to(2.6, 0.2); a.holds({ stick: 2 }); const { says } = await a.act('put_down', { what: 'sticks', on }); assert(within(a.h, a.s.heaps[0]!.x, a.s.heaps[0]!.z), says); assert(within(a.h, a.s.x, a.s.z) || Math.abs(a.uv(a.s)[0] + 0.5) < 0.6, `${says} ${a.uv(a.s)}`); assert.match(says, /^You walked/) }
})
test('old ash keeps nothing beside him, a fire does only with what burns or cooks, and the whole camp is his home', async t => {
  const a = at(t), by = async (out: number, what: string, k: string) => { clear(a); a.to(6.5, 3); a.s.fires = [{ id: 'f1', x: a.s.x + 1, z: a.s.z, until: a.w.now() - out }]; a.holds({ [k]: 2 }); return (await a.act('put_down', { what })).says }
  assert.match(await by(2 * DAY, 'sticks', 'stick'), /^You walked/); assert.doesNotMatch(await by(-HOUR, 'sticks', 'stick'), /walked/); assert.match(await by(-HOUR, 'stones', 'stone'), /^You walked/)
})

// ---- what he sets down stands square

test('what he sets down by his house stands square to it, and in it along a wall', async t => {
  const a = at(t), turned = (turn: number) => Math.abs(((turn - a.h.turn) / (Math.PI / 2)) - Math.round((turn - a.h.turn) / (Math.PI / 2))) * 90, was = JSON.stringify(a.s.built); let n = 0
  for (const [u, v] of [[-3.5, 1], [3.6, 0], [-0.5, 4.6], [0, -3.8], [-0.5, 0]] as const) for (let i = 0; i < 12; i++) for (const what of ['table', 'bed'] as const) {
    const [x, z] = outOf(a.h, u, v), b = { ...a.s.built[0]!, id: 'new', what, name: what, site: undefined, side: undefined } as never, to = placeFor(b, a.s.built, { x, z, heading: i * 0.5236 }, 0, [], a.s.fires)
    if (!to) continue
    n++; assert(turned(to.turn) < 1, `${what} at ${u} ${v}: ${turned(to.turn)}`); assert(!doorAt(a.s.built, to.x, to.z), `${what} at ${u} ${v} is in the way`)
  }
  assert(n > 60, `${n}`); assert.equal(JSON.stringify(a.s.built), was, 'nothing that stands is moved')
})
test('a second home stands square to the first one, and not on the way to its door', t => {
  const a = at(t); let n = 0
  for (const kind of ['shelter', 'house'] as const) for (const [u, v] of [[-5, 0], [5, 2], [0, -5], [-0.5, 7], [-0.5, 3]] as const) for (let i = 0; i < 12; i++) {
    const [x, z] = outOf(a.h, u, v), to = siteFor(kind, a.s.built, { x, z, heading: i * 0.5236 }, [])
    if (typeof to === 'string') continue
    const k = (to.turn - a.h.turn) / (Math.PI / 2); n++; assert(Math.abs(k - Math.round(k)) < 0.01); assert(!doorAt(a.s.built, to.x, to.z), `${kind} from ${u} ${v}`)
  }
  assert(n > 10, `${n}`)
})

// ---- old things, and old reasons

test('a shelter before the door is seen there, comes apart in its order, and he hears what is still good and what lies open', async t => {
  const a = at(t), low = shelter(a.w), [x, z] = outOf(a.h, -0.5, 3.6), put = (b: Built) => ({ ...b, x, z, turn: a.h.turn, wear: 0.4 }); a.s.built = a.s.built.map(b => (b.site === low.id ? put(b) : b))
  a.to(-0.4, 1.2); assert(look(a).some(l => /^Your shelter \(.*, close before the door of your house\)/.test(l)), look(a).join('\n'))
  const went = a.w.goTo(outOf(a.h, -0.5, 6)); await a.clock.run(a.clock.now() + HOUR, () => a.s.activity.kind === 'idle'); assert(a.s.events.some(e => /^Went round the shelter to get out of the door$/.test(e.text)), went)
  a.to(-0.4, 1.2); const many = a.s.events.filter(e => /^Went round/.test(e.text)).length; a.w.goTo(outOf(a.h, -0.5, 6)); await a.clock.run(a.clock.now() + HOUR, () => a.s.activity.kind === 'idle'); assert.equal(a.s.events.filter(e => /^Went round/.test(e.text)).length, many, 'not each time')
  clear(a); a.stand(outOf(a.h, -2, 3.6)); a.well(); a.s.heaps = [{ id: 'h1', x, z, has: { spear: { n: 1, old: 0, wet: 0 } } }]
  const frame = (await a.act('take_apart', { thing: 'frame' })).says; assert.match(frame, /rests on it, and it comes off first\.$/)
  const cover = (await a.act('take_apart', { thing: 'cover' })).says; assert.match(cover, /^You took the .+ apart\. .+ (is|are) still good\. The rest is rotten\.$/)
  await a.clock.run(a.clock.now() + HOUR, () => a.s.activity.kind === 'idle'); assert(a.s.news.some(n => /^1 spear that was under it lies in the open now\.$/.test(n)), JSON.stringify(a.s.news))
  const good = Object.entries(a.s.heaps.reduce<Record<string, number>>((n, h) => { for (const [k, b] of Object.entries(h.has)) if (k !== 'spear') n[k] = (n[k] ?? 0) + b.n; return n }, {})); for (const [k, n] of good) assert(cover.toLowerCase().includes(some(n, k)), `${cover} ${k} ${n}`)
})
test('a find under the shelter is told when its roof is gone, and a frame alone is called a frame', async t => {
  const a = at(t), low = shelter(a.w), [x, z] = outOf(a.h, 5, 0); a.s.built = a.s.built.map(b => (b.site === low.id ? { ...b, x, z, turn: a.h.turn } : b)); a.s.items = [{ id: 'i1', name: 'whistle', x, z } as never]
  a.stand(outOf(a.h, 5, 2)); a.well(); await a.act('take_apart', { thing: 'cover' }); await a.clock.run(a.clock.now() + HOUR, () => a.s.activity.kind === 'idle')
  assert(a.s.news.some(n => /^The whistle that was under it lies in the open now\.$/.test(n)), JSON.stringify(a.s.news)); assert(look(a).some(l => /^The frame of a shelter \(/.test(l)), look(a).join('\n')); assert(!look(a).some(l => /nother shelter/.test(l)))
})
test('one axe more lies with the other stone axe', async t => {
  const a = at(t); a.pile(1.4, 0.4, { 'stone axe': 1 }); a.to(-0.5, 3.6); a.holds({ 'stone axe': 1 }); assert.match((await a.act('put_down', { what: 'stone axe' })).says, /1 stone axe lies with the other stone axe on /)
})
test('a heap whose old work is over is loose, and one whose work is open or unknown keeps its words', t => {
  const a = at(t); a.to(3, 2.6); const old = a.w.now() - 3 * DAY, say = (why: string, since: number) => { clear(a); const [x, z] = [a.s.x + 0.8, a.s.z]; a.s.heaps = [{ id: 'h1', x, z, has: { stick: { n: 2, old: 0, wet: 0 } }, for: why, since }]; return look(a).find(l => /^On the .*sticks/.test(l))! }
  assert.doesNotMatch(say('the rope', old), /rope/); assert.match(say('the rope', a.w.now()), /rope/); assert.match(say('fish, when you find where they are', old), /fish/); assert.match(say('the fire', old), /fire/)
})
