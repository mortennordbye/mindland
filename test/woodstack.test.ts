/** With "order": he stacks wood along a wall of his house, or lays a cover over his wood, and the wood in it stays dry as far as the cover is good. */
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { house, shelter } from './home.ts'
import { DRY, his, WET } from './his.ts'
import { wants } from '../src/server/woodstack.ts'
import { HOUR } from '../src/shared/clock.ts'
import type { Have } from '../src/shared/craft.ts'
import { local, outOf, type Built } from '../src/shared/made.ts'
import { isStack } from '../src/shared/stack.ts'
import { placeAt } from '../src/shared/store.ts'
import type { Try } from '../src/server/trying.ts'

const LIVE = 'home,turns,rows,evening,knack,order'
function at(t: TestContext, grow = LIVE, now = DRY) {
  const a = his(t, now, grow), h = house(a.w), well = () => { Object.assign(a.s, { woke: a.w.now(), relieved: a.w.now() }); a.s.body = { ...a.s.body, at: a.w.now(), food: 90, water: 90, warm: 90, health: 100, sleep: 90, wet: 0, fear: 0, sick: 0, hurt: 0 } as never }
  a.s.heaps = []; a.s.fires = []
  const to = (u: number, v: number) => { a.stand(outOf(h, u, v)); a.s.heading = h.turn; well() }, batch = (has: Have, wet = 0) => Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet }]))
  return { ...a, h, to, pile: (u: number, v: number, has: Have, wet = 0) => { const [x, z] = outOf(h, u, v); a.s.heaps = [...a.s.heaps, { id: `h${++a.s.made}`, x, z, has: batch(has, wet) }] }, stack: () => a.s.built.find(isStack), wood: () => { const b = a.s.built.find(isStack), g = a.s.heaps.find(o => b && o.in === b.id)?.has ?? {}; return Object.fromEntries(Object.entries(g).map(([k, o]) => [k, o.n])) }, all: (k: string) => (a.s.carry[k]?.n ?? 0) + a.s.heaps.reduce((n, o) => n + (o.has[k]?.n ?? 0), 0) }
}
const tries = (action: string, things: string[], idea = '', on = '') => ({ action, things, ...(idea && { idea }), ...(on && { on }) })

/** What he says of his wood in his diary, in his wishes and when he lays it down, here as what he tries. */
const MAKES: [Try, 'cover' | 'stack'][] = [
  [tries('stack', ['12 sticks'], "a fire's worth of dry sticks, stacked and always waiting"), 'stack'], [tries('stack', ['12 sticks'], 'a pile for more than one fire'), 'stack'], [tries('stack', ['12 sticks'], 'dry sticks kept for the fire, for a fire when I call for it', 'outside by the right wall'), 'stack'],
  [tries('pile up', ['12 sticks'], 'dry wood for the fire'), 'stack'], [tries('build', ['12 sticks', '4 bunches of long grass'], 'a wood stack by my house'), 'cover'], [tries('store', ['12 sticks'], 'a wood pile'), 'stack'],
  [tries('spread', ['5 bunches of long grass'], 'a roof over my wood'), 'cover'], [tries('build', ['6 reeds', '12 sticks'], 'a roof over my wood'), 'cover'], [tries('lay', ['6 reeds'], 'keep the rain off', 'pile of sticks'), 'cover'], [tries('tie', ['5 bunches of long grass'], 'a cover over the sticks beside my house'), 'cover'],
]
/** These he did already, and they are another thing. */
const OTHERS: Try[] = [
  tries('stack', ['4 sticks'], 'a rack of sticks to lay herbs on and dry them', 'ground beside the shelter'), tries('stack', ['3 sticks'], 'a rack of sticks, high off the ground, to dry herbs on'), tries('tie', ['long grass'], 'a cover of long grass tied onto the row of leaning sticks, to keep rain and wind off'),
  tries('weave', ['3 reeds'], 'a thick reed cover that keeps the rain and wind off', 'cover on the sticks'), tries('spread', ['8 reeds', '10 bunches of long grass'], 'Cover the right half of the roof with reeds and long grass, so the rain stays off the house', 'right half of the roof'), tries('stack', ['1 pole', '3 flat stones'], 'the prop pole standing up on the flat stones, reaching to the left beam', 'flat stones'),
  tries('spread', ['6 reeds'], 'mend the roof so my wood stays dry', 'roof'), tries('stack', ['6 sticks'], 'dry sticks for a fire', 'floor under the roof'), tries('stack', ['12 sticks'], 'a wall of sticks'), tries('stack', ['6 sticks'], 'a fire', 'fire'),
]
test('his words for a stack of wood and for a cover over it are that, and his other words stay what they were', () => {
  for (const [t, is] of MAKES) assert.equal(wants(t), is, JSON.stringify(t))
  for (const t of OTHERS) assert.equal(wants(t), undefined, JSON.stringify(t))
})
test('each of these words makes a stack outside along a wall of his house, and nothing is lost', async t => {
  for (const [words] of MAKES) {
    const a = at(t); a.to(2.6, 4.4); a.pile(2.6, 4, { stick: 12 }); a.holds({ grass: 5, reed: 6 })
    const roof = a.s.built.filter(b => b.what === 'roof').map(b => JSON.stringify(b.mix)), { says } = await a.act('try', { ...words }), b = a.stack()
    if (process.env.SHOW) console.log(JSON.stringify(words), '\n  ', says)
    assert(b, `${JSON.stringify(words)}: ${says}`); assert.deepEqual(a.s.built.filter(b => b.what === 'roof').map(b => JSON.stringify(b.mix)), roof)
    const [u, v] = local(a.h, b.x, b.z); assert(Math.abs(u) > 2.2 || v < -2.2, `${u} ${v}`)
    assert.deepEqual(a.wood(), { stick: 8 }, says); assert.equal(a.all('stick'), 8); assert.match(says, /You set four sticks into the earth along the right wall of your house and laid the wood between them\. 8 sticks lie in it\./)
    assert.doesNotMatch(says, /\d+ %|damp|rain|dry|good|better/)
    const look = a.w.describe(); if (process.env.SHOW) console.log('  ', look.split('\n').filter(l => /stack/.test(l)).join('\n   ')); assert.match(look, /In the wood stack: 8 sticks \(dry\)\./)
  }
})
test('a cover with no wood, or too little of it, makes nothing, and it is no work on the roof', async t => {
  const a = at(t); a.to(2.6, 4.4); a.holds({ grass: 5, stick: 2 }); const { says } = await a.act('try', tries('spread', ['5 bunches of long grass'], 'a roof over my wood'))
  assert(!a.stack()); assert.match(says, /Nothing under it stands up, and the wind takes it off again\. There are only 2 sticks here\./)
})
test('a cover "on the sticks" goes on the leaning sticks of his shelter when they stand there, also when loose sticks lie beside them', async t => {
  for (const [on, is] of [['sticks', false], ['pile of sticks', true]] as const) {
    const a = at(t); a.s.built = []; a.to(3, 6); const low = shelter(a.w); a.s.built = a.s.built.filter(b => b.what === 'frame'); a.stand([low.x + 1.2, low.z]); a.holds({ bark: 12, stick: 9 })
    const { says } = await a.act('try', tries('spread', ['12 pieces of bark'], 'bark on top, one over the other', on)); SHOW(says); assert.equal(!!a.stack(), is, says)
  }
})
test('"my wood" is what he holds and what lies outside, and not what is under his roof or for a work', async t => {
  const a = at(t); a.to(2.6, 4.4); a.holds({ stick: 9, grass: 5 }); a.pile(1, 0.3, { pole: 3 }); a.pile(3.4, 3.2, { log: 2 }); a.s.heaps = a.s.heaps.map(h => (h.has.log ? { ...h, for: 'the roof of my house', since: DRY } : h))
  await a.act('try', { ...MAKES[6]![0] }); assert.deepEqual(a.wood(), { stick: 5 }); assert.equal(a.all('pole'), 3); assert.equal(a.all('log'), 2)
})
test('wood that he lays down without a word goes into the stack, and other things do not stay in it', async t => {
  const a = at(t); a.to(2.6, 4.4); a.holds({ stick: 12, grass: 5 }); await a.act('try', { ...MAKES[6]![0] }); assert.equal(a.wood().stick, 8)
  a.to(-0.5, 4.6); a.holds({ stick: 4 }); const put = await a.act('put_down', { what: 'sticks' }); assert.match(put.says, /^You walked to the wood stack\. 4 sticks lie in the wood stack now\.$/); assert.equal(a.wood().stick, 12)
  a.to(-0.5, 4.6); a.holds({ log: 1 }); assert.match((await a.act('put_down', { what: 'log', on: 'my wood pile' })).says, /1 log lies in the wood stack now\.$/)
  a.holds({ herbs: 3 }); assert.match((await a.act('put_down', { what: 'herbs', on: 'wood stack' })).says, /The herbs fall down between the wood, and you take them up again\. You still hold 3 bunches of herbs\./); assert.equal(a.s.carry.herbs?.n, 3)
  a.to(-0.5, 4.6); a.holds({ stick: 4 }); assert.match((await a.act('put_down', { what: 'sticks', on: 'floor under the roof' })).says, /under your roof now\./); assert.equal(a.wood().stick, 12)
  a.to(3.4, 0); a.holds({}); const took = await a.act('gather', { what: 'sticks', how_many: 3 }); assert(a.s.carry.stick?.n === 3, took.says)
  const look = await a.act('look_at', { target: 'wood stack' }); if (process.env.SHOW) console.log(look.says); assert.match(look.says, /Four sticks stand in the earth.*Long grass lies over it, tied with more of it\..*In it lie/)
})
test('a stack is filled and covered again by his words', async t => {
  const a = at(t); a.to(2.6, 4.4); a.holds({ stick: 12 }); const bare = await a.act('try', { ...MAKES[0]![0] }); assert.match(bare.says, /Nothing lies over the wood\./); const b = () => a.stack()!
  assert.equal(placeAt(a.s.built, { x: b().x, z: b().z, in: b().id }).rain, 1)
  a.holds({ stick: 5 }); assert.match((await a.act('try', tries('put', ['5 sticks'], '', 'wood stack'))).says, /^5 sticks lie in the wood stack now\.$/); assert.equal(a.wood().stick, 13)
  a.holds({ grass: 6 }); const over = await a.act('try', tries('spread', ['6 bunches of long grass'], 'a cover over my wood')); assert.match(over.says, /You laid the long grass over the wood stack\. Long grass lies over it/); assert.equal(a.wood().stick, 13); assert.equal(a.s.built.filter(isStack).length, 1)
  assert(placeAt(a.s.built, { x: b().x, z: b().z, in: b().id }).rain < 0.3)
  a.s.built = a.s.built.map(o => (isStack(o) ? { ...o, wear: 0.5 } : o)); assert(placeAt(a.s.built, { x: b().x, z: b().z, in: b().id }).rain > 0.5)
  for (const act of [() => a.act('go_on', { thing: 'wood stack' }), () => a.act('try', tries('mend', ['5 reeds'], '', 'wood stack'))]) { a.s.built = a.s.built.map(o => (isStack(o) ? { ...o, wear: 0.5 } : o)); a.holds({ reed: 5 }); const { says } = await act(); if (process.env.SHOW) console.log(says); assert.match(says, /over the wood stack, where the old/); assert(b().wear < 0.01, says) }
})
test('after rain the wood in it is drier than the wood beside it, and the cover wears away', async t => {
  const a = at(t); a.to(2.6, 4.4); a.holds({ stick: 12, reed: 6 }); await a.act('try', tries('build', ['12 sticks', '6 reeds'], 'a roof over my wood')); a.pile(4.5, 0, { stick: 3 })
  await a.clock.run(WET + 3 * HOUR, () => false); const g = (id: string | undefined) => a.s.heaps.find(h => h.in === id && h.has.stick)!.has.stick!.wet
  const inn = g(a.stack()!.id), out = g(undefined); assert(out > 0.3 && inn < out / 2, `${inn} in it, ${out} beside it`); assert(a.stack()!.wear > 0)
  a.s.built = a.s.built.map(o => (isStack(o) ? { ...o, wear: 0.93 } : o)); await a.clock.run(a.clock.now() + HOUR, () => false); assert(!a.stack(), 'it falls to pieces'); assert(a.all('stick') >= 11, 'and the wood lies there')
})
test('without a house near it he sets it before him, and without "order" nobody makes one', async t => {
  const a = at(t, LIVE); a.s.built = []; shelter(a.w); a.to(3, 6); a.holds({ stick: 12, grass: 5 }); const { says } = await a.act('try', { ...MAKES[6]![0] }); assert(a.stack(), says); assert.match(says, /in front of you/)
  const o = at(t, 'home,turns,rows,evening,knack'); o.to(2.6, 4.4); o.holds({ stick: 12, grass: 5 }); for (const [w] of MAKES) await o.act('try', { ...w }); assert(!o.stack())
})
test('the wood comes out of it, and then it can be taken apart', async t => {
  const a = at(t); a.to(2.6, 4.4); a.holds({ stick: 12, rope: 1, reed: 5 }); await a.act('try', tries('tie', ['12 sticks', '5 reeds', 'rope'], 'a roof over my wood')); const b = a.stack() as Built; assert(b.mix.body!.parts!.rope === 1)
  assert.match((await a.act('take_apart', { thing: 'wood stack' })).says, /would fall down/); a.s.heaps = a.s.heaps.filter(h => h.in !== b.id)
  assert.match((await a.act('take_apart', { thing: 'wood stack' })).says, /^You took the wood stack apart\./); assert(!a.stack())
})

/** A life with a whole stack at the right wall, in which 8 dry sticks lie. */
async function stacked(t: TestContext) { const a = at(t); a.to(2.6, 4.4); a.holds({ stick: 12, grass: 5 }); await a.act('try', { ...MAKES[6]![0] }); assert.equal(a.wood().stick, 8); return a }
const SHOW = (says: string) => { if (process.env.SHOW) console.log(says); return says }
const loose = (a: { s: { heaps: { in?: string; has: object }[] } }) => a.s.heaps.filter(h => !h.in && 'stick' in h.has).length
test('the spot that he names wins over the stack, and at the wall of the stack his wood goes in it', async t => {
  const a = await stacked(t)
  for (const [on, into] of [['inside by the left wall', false], ['outside by the left wall', false], ['floor under the roof', false], ['beside the door', false], ['outside by the right wall', true], ['where I keep my wood', true], ['the pile of sticks', true]] as const) {
    a.s.heaps = a.s.heaps.filter(h => h.in); a.s.heaps[0]!.has.stick!.n = 8; a.to(-0.5, 4.6); a.s.carry = {}; a.holds({ stick: 2 })
    const says = SHOW((await a.act('put_down', { what: 'sticks', on })).says); assert.equal(a.wood().stick, into ? 10 : 8, `${on}: ${says}`); assert.equal(loose(a), into ? 0 : 1, `${on}: ${says}`)
  }
})
test('wood for the fire stays at the cold ash, and wood for a work goes to a heap of its own', async t => {
  const a = await stacked(t); a.to(0.5, 5.5); a.s.fires = [{ id: 'f1', x: a.s.x + 0.8, z: a.s.z, until: a.w.now() - 5 * HOUR }]; a.holds({ stick: 3 })
  SHOW((await a.act('put_down', { what: 'sticks' })).says); assert.equal(a.wood().stick, 8); assert.equal(loose(a), 1); assert.doesNotMatch((await a.act('burn', { what: 'sticks' })).says, /too far/)
  for (const why of ['the left wall of my house', 'a toy, and not for the fire']) { const b = await stacked(t); b.to(-0.5, 4.6); b.holds({ stick: 3 }); SHOW((await b.act('put_down', { what: 'sticks', for: why })).says); assert.equal(b.wood().stick, 8, why) }
})
test('a fire that burns near the stack does not keep his wood out when he walked there for it', async t => {
  const a = await stacked(t), b = a.stack()!; a.to(-0.5, 4.8); a.s.fires = [{ id: 'f1', x: b.x + 1.5, z: b.z, until: a.w.now() + 5 * HOUR }]; a.holds({ stick: 3 })
  const { says } = await a.act('put_down', { what: 'sticks' }); SHOW(says); assert.equal(a.wood().stick, 11, says)
})
test('wet wood goes in the stack too: he hears how wet it is, and it dries there', async t => {
  const a = await stacked(t), lay = async (k: string, n: number, wet: number) => { a.to(-0.5, 4.6); a.s.carry = { [k]: { n, old: 0, wet } } as never; return SHOW((await a.act('put_down', { what: k })).says) }
  assert.match(await lay('log', 1, 0.9), /1 log lies in the wood stack now\. It is wet\.$/)
  assert.match(await lay('stick', 4, 1), /4 sticks lie in the wood stack now\. They are wet, and the sticks that lay there were dry\. Together they are damp now\.$/)
  assert.match(a.w.describe(), /In the wood stack: .*1 log \(wet\)/); const wet = () => a.s.heaps.find(h => h.in)!.has, was = wet().log!.wet
  await a.clock.run(a.w.now() + 5 * HOUR, () => false); assert(wet().log!.wet < was - 0.2, `${was} to ${wet().log!.wet}`)
})
test('what has no room in a full stack stays in his paws, and the next load goes where his wood goes without one', async t => {
  const a = await stacked(t), g = a.s.heaps.find(h => h.in)!.has; let n = 8
  for (;;) { g.stick!.n = n + 1; a.to(3.4, 0); a.s.carry = {}; a.holds({ stick: 1 }); if (/full/.test((await a.act('put_down', { what: 'sticks', on: 'wood stack' })).says)) break; n++; assert(n < 200) }
  a.s.heaps.find(h => h.in)!.has.stick!.n = n - 2; a.to(-0.5, 4.6); a.s.carry = {}; a.holds({ stick: 6 })
  const part = SHOW((await a.act('put_down', { what: 'sticks' })).says), left = a.s.carry.stick!.n; assert.match(part, new RegExp(`It is full, and you still hold ${left} sticks\\.$`)); assert.equal(loose(a), 0)
  const next = SHOW((await a.act('put_down', { what: 'sticks' })).says); assert.equal(loose(a), 1, next); assert(!a.s.carry.stick, next)
})
test('a stack far from his house takes no wood that he lays down at home', async t => {
  const a = await stacked(t), b = a.stack()!, [x, z] = outOf(a.h, 9, 2); a.s.built = a.s.built.map(o => (o.id === b.id ? { ...o, x, z } : o)); a.s.heaps = a.s.heaps.map(h => (h.in ? { ...h, x, z } : h))
  a.to(-0.5, 4.6); a.holds({ stick: 3 }); const { says } = await a.act('put_down', { what: 'sticks' }); SHOW(says); assert.equal(a.wood().stick, 8); assert.equal(loose(a), 1)
})

test('his picture or a wall that he chose later is the place of his wood, and not the stack', async t => {
  const a = await stacked(t), p = a.w.grown.part('order') as unknown as { open: () => unknown; done: () => unknown }, piece = (where: string, id = 1) => [{ id, kind: 'stuff', of: 'stick', where, home: a.h.id, at: 0 }] as never
  const lay = async (on?: string) => { a.s.heaps = a.s.heaps.filter(h => h.in); a.s.heaps[0]!.has.stick!.n = 8; a.to(-0.5, 4.6); a.s.carry = {}; a.holds({ stick: 2 }); const { says } = await a.act('put_down', { what: 'sticks', ...(on && { on }) }); SHOW(says); return a.wood().stick === 10 }
  p.open = () => piece('inside by the left wall'); assert(!await lay()); p.open = () => piece('outside by the right wall'); assert(await lay(), 'there the stack stands'); p.open = () => [] as never
  p.done = () => piece('inside by the left wall'); assert(!await lay(), 'it is so since he made the stack'); p.done = () => [] as never
  const b = await stacked(t); assert.equal(b.wood().stick, 8)
  const again = async (on?: string) => { b.s.heaps = b.s.heaps.filter(h => h.in); b.s.heaps[0]!.has.stick!.n = 8; b.to(-0.5, 4.6); b.s.carry = {}; b.holds({ stick: 2 }); await b.act('put_down', { what: 'sticks', ...(on && { on }) }); return b.wood().stick === 10 }
  assert(await again()); await again('inside by the left wall'); assert(await again(), 'one time is not a choice'); await again('inside by the left wall'); assert(!await again(), 'he chose another wall')
})
