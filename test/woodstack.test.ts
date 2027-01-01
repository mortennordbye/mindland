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
  [tries('pile up', ['12 sticks'], 'dry wood for the fire, kept for later'), 'stack'], [tries('build', ['12 sticks', '4 bunches of long grass'], 'a wood stack by my house'), 'stack'], [tries('store', ['12 sticks'], 'a wood pile'), 'stack'],
  [tries('spread', ['5 bunches of long grass'], 'a roof over my wood'), 'cover'], [tries('build', ['6 reeds', '12 sticks'], 'a roof over my wood'), 'cover'], [tries('lay', ['6 reeds'], 'keep the rain off', 'pile of sticks'), 'cover'], [tries('tie', ['5 bunches of long grass'], 'a cover over the sticks beside my house'), 'cover'],
  [tries('stack', ['12 sticks'], 'a proper damn wood pile, kept off the wet ground for when it rains'), 'stack'], [tries('lay', ['5 bunches of long grass'], 'a cover of long grass over my damn wood'), 'cover'],
  ...['wood stack', 'pile of sticks', 'my wood'].map((on): [Try, 'cover'] => [tries('spread', ['5 bunches of long grass'], 'a cover over the sticks', on), 'cover']),
]
/** These he did already, and they are another thing. */
const OTHERS: Try[] = [
  tries('stack', ['4 sticks'], 'a rack of sticks to lay herbs on and dry them', 'ground beside the shelter'), tries('stack', ['3 sticks'], 'a rack of sticks, high off the ground, to dry herbs on'), tries('tie', ['long grass'], 'a cover of long grass tied onto the row of leaning sticks, to keep rain and wind off'),
  tries('weave', ['3 reeds'], 'a thick reed cover that keeps the rain and wind off', 'cover on the sticks'), tries('spread', ['8 reeds', '10 bunches of long grass'], 'Cover the right half of the roof with reeds and long grass, so the rain stays off the house', 'right half of the roof'), tries('stack', ['1 pole', '3 flat stones'], 'the prop pole standing up on the flat stones, reaching to the left beam', 'flat stones'),
  // What a roof is made of is not what lies under it.
  ...['a roof of sticks and reeds', 'a thick roof of poles and reeds', 'a good roof of sticks and grass', 'a tight roof of sticks', 'a cover of sticks and reeds', 'a roof of reeds on sticks', 'a roof of sticks that keeps the rain off'].flatMap(idea => [tries('build', ['8 reeds', '8 sticks'], idea), tries('lay', ['8 reeds', '8 sticks'], idea)]),
  tries('stack', ['8 sticks'], 'a proper damn stack to stand on, so my paws reach the beam'), tries('stack', ['6 sticks'], 'wood off the ground for the fire now'),
  tries('spread', ['6 reeds'], 'mend the roof so my wood stays dry', 'roof'), tries('stack', ['6 sticks'], 'dry sticks for a fire', 'floor under the roof'), tries('stack', ['12 sticks'], 'a wall of sticks'), tries('stack', ['6 sticks'], 'a fire', 'fire'),
  tries('spread', ['6 bunches of long grass'], 'a cover over the sticks'), tries('spread', ['6 bunches of long grass'], 'a cover over the sticks', 'sticks'), tries('spread', ['6 bunches of long grass'], 'a cover over the sticks', 'row of leaning sticks'),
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
    const { says } = await a.act('try', tries('spread', ['12 pieces of bark'], is ? 'a cover that keeps the rain off' : 'bark on top, one over the other', on)); SHOW(says); assert.equal(!!a.stack(), is, says)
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

/** What he really said of wood, stacks, rows, covers and poles, in what he tried and in what he laid things down for. None of it was a wood stack. */
const REAL: [string, string[], string, string][] = [
  ["tie", ["1 bunch of long grass"], "a cover of long grass tied onto the row of leaning sticks, to keep rain and wind off", "row of leaning sticks"], ["weave", ["3 reeds"], "a thick reed cover that keeps the rain and wind off", "cover on the sticks"],
  ["weave", ["1 bunch of long grass"], "close the last gap in the reed and grass cover", "cover on the sticks"], ["stack", ["4 sticks"], "a rack of sticks to lay herbs on and dry them, apart from the heap", "ground beside the shelter"],
  ["stack", ["3 sticks"], "a rack of sticks, high off the ground, to dry herbs on", ""], ["weave", ["5 bunches of long grass"], "a woven grass shelf on the sticks that holds herbs to dry", "row of leaning sticks of rope and stick"],
  ["hang", ["1 bunch of herbs"], "", "leaning sticks of the shelter"], ["tie", ["4 vines", "8 sticks"], "a drying rack of sticks bound with vine, with a long pole across the top", "drying rack"],
  ["spread", ["2 bunches of long grass"], "a cover on the sticks of the shelter, keeping out rain", "shelter"], ["tie", ["1 pole", "1 vine"], "a pole lashed along the top of the shelter, by the vine", "top beam"],
  ["lean", ["1 pole"], "the long pole leans along the top beam of the shelter, under the vine", "top beam of the shelter"], ["spread", ["3 bunches of long grass"], "a thick dry bed of long grass under the shelter cover", "bed of long grass"],
  ["cut", ["1 dark smooth stone", "1 pole"], "a pole with one pointed end for digging holes", "pole"], ["tie", ["1 pole", "spool of red thread"], "a pole bound across the posts as a beam of the house", "posts"],
  ["tie", ["rope", "pole and beams"], "", ""], ["spread", ["1 log"], "Lay a pole across the right half of the roof, so the reeds have something to lie on", "right half of the roof"],
  ["tie", ["1 rope", "2 poles"], "poles lashed across the posts as beams to carry the roof", "beams on the posts"], ["tie", ["poles lashed", "2 bunches of long grass"], "a rope of long grass to bind the poles fast onto the beams of the left half of the roof", ""],
  ["tie", ["poles lashed", "beams on the posts of pole and rope"], "the poles bound fast to the beams over the left half of the roof, both ends held tight", "beams on the posts of pole and rope"], ["lean", ["poles lashed"], "the poles leaning up against the beams under the left half of the roof, top held fast so they don't slide", "beams on the posts of pole and rope"],
  ["tie", ["2 bunches of long grass", "poles lashed"], "rope to bind the poles lashed fast to the beams so they stay up", "beams on the posts of pole and rope"], ["tie", ["1 bunch of long grass"], "bind the poles lashed fast to the beams above so they cannot slide off", "poles lashed"],
  ["lean", ["poles lashed", "1 bunch of long grass"], "poles lashed leaning up against the beams, held fast so they stay up", "beams on the posts of pole and rope"], ["lean", ["poles lashed"], "one end of the poles lashed leaning high on the wall and beams, so the top is held before the rest goes up", "left wall of stick"],
  ["tie", ["2 bunches of long grass"], "bind the top of the poles lashed fast to the beams overhead", "poles lashed"], ["lean", ["poles lashed"], "poles lashed leaning with the top on the beams, so they rest up there", "beams on the posts of pole and rope"],
  ["tie", ["2 bunches of long grass"], "a rope of long grass, twisted tight, long enough to bind both ends of the poles to the beams", ""], ["tie", ["4 bunches of long grass"], "a long rope of twisted long grass, long enough to bind both ends of the poles to the beams", ""],
  ["tie", ["1 rope", "poles lashed"], "the poles lashed bound fast to the beams at the left end with the rope, both ends tight", "beams"], ["tie", ["4 bunches of long grass", "poles lashed"], "long grass bunches tied fast to the poles lashed on the beams, so each bunch is held", "beams"],
  ["tie", ["long grass", "the holes of the cover"], "", "cover on the sticks of grass"], ["tie", ["poles lashed", "long grass"], "", "beams on the posts of pole and rope"],
  ["tie", ["poles lashed", "rope of long grass"], "", "beam of the left roof"], ["tie", ["poles lashed", "rope"], "", "beams on the posts"],
  ["lean", ["1 poles lashed"], "one end of the lashed poles up on the left beam, held there so it stays", "beams on the posts"], ["lean", ["1 pole"], "a prop pole set upright under the left beam, so the lashed poles can be bound onto it", "beams on the posts"],
  ["lean", ["1 pole"], "a prop pole standing up from the stone stack to the left beam, its top held fast", "beams on the posts"], ["lean", ["1 pole"], "a prop pole standing on the stone stack, its top against the front beam", "beams on the posts"],
  ["tie", ["4 bunches of long grass"], "a rope of long grass, twisted tight, long enough to bind the poles to the beam", ""], ["lean", ["1 poles lashed"], "one end of the lashed poles up on the left beam, held fast by the rope", "beams on the posts"],
  ["stack", ["1 pole", "3 flat stones"], "the prop pole standing up on the flat stones, reaching to the left beam", "flat stones"], ["tie", ["poles lashed", "long grass"], "", "prop pole standing up"],
  ["tie", ["poles lashed", "long grass"], "", "beams on the posts"], ["lean", ["1 poles lashed"], "one end of the poles lashed up onto the beam of the left roof, held by the prop pole", "beam of the left roof"],
  ["tie", ["4 bunches of long grass"], "a rope of long grass, twisted and tied, long enough to bind one end of the poles lashed to the beam", ""], ["tie", ["poles lashed", "rope"], "", "beams on the posts of pole and rope"],
  ["hang", ["1 rope", "1 poles lashed"], "one end of the poles lashed pulled up and hung from the beam of the left roof by the rope, with the prop pole holding the other end", "beams on the posts of pole and rope"], ["tie", ["4 bunches of long grass"], "a second rope of long grass, twisted and tied, long enough to raise one end of the poles lashed up to the beam", ""],
  ["tie", ["4 bunches of long grass"], "a rope of long grass, long enough to throw over the beam and tie the poles to", ""], ["tie", ["rope", "rope"], "", "poles lashed"],
  ["tie", ["1 bunch of long grass"], "a rope on the poles lashed, with a free end to go over the beam", "poles lashed"], ["tie", ["4 bunches of long grass"], "one long even rope of long grass, twisted, long enough to go over the beam and back down to the poles lashed", ""],
  ["tie", ["1 rope"], "the rope tied fast on the poles lashed, free end hanging up to go over the beam", "poles lashed"], ["hang", ["1 rope"], "the free end thrown over the beam, then pulled so one end of the poles lashed rises onto the prop pole, and tied to the beam", "beam"],
  ["tie", ["3 bunches of long grass"], "a rope of long grass, long enough to go over the beam and pull the poles up", ""], ["throw", ["1 rope"], "throw the rope over the beam, so one end hangs down to pull the poles up", "beam"],
  ["tie", ["1 rope", "prop pole standing up"], "tie the rope's end to the prop pole, so the free end can go up over the beam and pull the poles up", ""], ["throw", ["1 rope"], "throw the rope up over the beam from the prop pole, so one end comes down to pull the lashed poles up", "beam"],
  ["tie", ["1 rope", "prop pole standing up"], "tie the rope end to the prop pole, high up under the beam, so it can be pulled over the beam and lift the poles lashed", "prop pole standing up"], ["tie", ["1 rope"], "tie the rope round the beam above, so its free end hangs down to pull the poles lashed up", "beam"],
  ["hang", ["1 rope"], "hang the rope over the beam, with one end down to the poles lashed, so it can lift them", "beam"], ["tie", ["rope"], "", "poles lashed"],
  ["throw", ["1 rope"], "rope over the beam, so one end can be pulled up to the poles lashed", "beam"], ["tie", ["1 rope", "1 prop pole standing up"], "the rope tied fast to the beam, with the prop pole standing under it, so the poles lashed can be pulled up", "beam"],
  ["lean", ["1 poles lashed"], "the lashed poles leaning on the prop pole under the beam, so one end can be lifted up and tied", "prop pole standing up"], ["tie", ["1 rope"], "the rope tied fast over the front of the beam, so the poles lashed can be pulled up under it", "beam"],
  ["tie", ["1 line", "1 poles lashed"], "the line tied to the poles lashed, run over the front beam, so the poles can be pulled up under the roof", "beam"],
]
const LAID_FOR = [
  "a roof pole across the beams, so the reeds have something to lie on", "roof cover on the right half, so the rain stays off", "feeding the fire", "cooking it on the fire",
  "the right half of the roof", "cooking on the fire once it burns", "tinder for the fire",
  "dry fine stuff for the fire", "wood for the fire", "to wait dry under the roof for the fire",
  "keeping dry sticks under the roof", "mending the trap, when I bring more sticks", "keeping the roots dry under the roof", "cooking on the fire",
  "dry sticks kept under the roof, for a fire when I call for it", "weaving the door and the roof, kept dry", "the wall, to close the open side", "the door and roof, kept dry",
  "the right wall of the house, to close the gap", "closing the right wall, so no wind comes in there", "keeping it out of the dog's reach until the fire is lit", "dry sticks for the fire, kept under my roof",
  "keeping it safe until the fire is lit", "keeping food under the roof", "dry fine kindling for the fire, always waiting here", "kindling for the fire",
  "feeding the fire so it keeps burning", "dry kindling for the next fire, kept under the roof", "keeping the fire going", "a dry heap of long grass by my fire",
  "feeding the low fire", "the heap by the fire, so it never runs dry", "the dry heap of long grass by the fire, so it never runs out", "the dry heap of long grass by the fire, under my roof, so it never runs out",
  "the dry heap of long grass by the fire, kept under the roof", "cooking on the fire, so my belly stays well", "feeding the fire so it grows again", "beams on the posts of the house, where the weather has worn them",
  "beams carrying the roof", "fuel to keep the fire going", "fuel for the fire", "the dry heap by the fire, kept under the roof",
  "fuel, the fire is low", "the dry heap by the fire", "the dry heap by the fire, under the roof", "the dry heap of long grass by the fire",
  "keeping the fire going through the night", "dry heap by the fire", "lying across the beams under the left half of the roof, to hold the reed", "holding up the left half of the roof, so the reed stays on",
  "waiting here until I work out how to get them up on the beams", "keeping it for cooking on the fire later, out of the cat's reach", "dry sticks kept under my roof by the fire, for lighting it later", "the left half of the roof, to hold the reed and grass",
  "holding the left half of the roof", "laying across the beams of the left roof", "holding the top up against the beams, so I can tie it fast", "a prop, so the lashed poles can go up on the beams",
  "lying on the beams, to be tied fast with rope at both ends", "a dry heap of long grass by the fire", "keeping the roots laid by, dry under the roof", "keeping the ferns dry for the fire",
  "feeding the fire that is low", "a dry heap for the fire, under the roof", "keeping dry under the roof", "a stack to stand on, so my paws reach the beam",
  "props for the beam of the left roof", "a prop standing up under the left beam", "a prop standing up under the beam", "waiting until a better way to lift them to the beam comes to me",
  "lifting them up to the beam, with the prop pole under it", "lifting one end up to the beam", "resting one end up so I can stand the prop under the beam with them", "lifting one end up under the beam of the left roof",
  "lifting one end up onto the beam of the left roof", "one end up on the beam of the left roof, to be tied there", "dry heap of long grass for the fire later", "the beam, once I find a free spot to tie it",
  "lifting them onto the prop pole under the beam", "holding one end up under the beam",
]
/** Things and works that only have the wood in their words. */
const NOT_KEPT: [string, string?][] = [
  ['a stack to stand on, so my paws reach the beam'], ['a stack to stand on, so my paws reach the beam', 'under the left beam'], ['a pile of sticks to light a fire with'], ['dry grass under the wood for the fire, then I light it'], ['a row of sticks to keep the wind off the fire'], ['dry sticks for the fire, kept under my roof'], ['a stack'], ['a pile of sticks'], ['dry sticks for the fire'],
  ['a pile to keep the fire for the night'], ['a pile to keep the rain off the fire'], ["a fire's worth of dry sticks, stacked and always waiting", 'floor under the roof'], ["a fire's worth of dry sticks, stacked and always waiting", 'by the fire'], ['a wood stack', 'left wall of the house'], ['a pile, not for the fire'], ['a wood stack to sit on'], ['a pile to keep the dog dry'],
]
const NOT_OVER = ['a sled for wood', 'a basket for my wood', 'a mat for my wood', 'a sling for wood', 'a door that keeps rain from the dry wood inside', 'dry grass under the wood for the fire, then I light it', 'a rope for my wood', 'mend the roof so my wood stays dry', 'a wall of reeds to keep the rain off my wood', 'grass on the wood so it burns', 'a bed on the sticks', 'a roof across the poles', 'a cover across the poles, so the rain stays off', 'a roof on my sticks', 'a cover on my sticks that keeps the rain off', 'a roof that covers all, of poles and reeds', 'a cover of poles that keeps the rain off', 'a roof on top of the sticks', 'a roof over sticks', 'a roof over the sticks', 'a cover over the poles', 'a cover on top of sticks', 'a roof above the sticks', 'a roof over the logs']
const KEEPS_IT: ['cover' | 'stack', string, string[], string, string?][] = [
  ['stack', 'stack', ['8 sticks'], "a fire's worth of dry sticks, stacked and always waiting"], ['stack', 'stack', ['8 sticks'], 'a pile for more than one fire'], ['stack', 'stack', ['8 sticks'], 'dry sticks kept for the fire, for a fire when I call for it', 'outside by the right wall'], ['stack', 'stack', ['8 sticks'], 'wood for the winter'], ['stack', 'stack', ['8 sticks'], 'keeping dry for the fire'], ['stack', 'stack', ['8 sticks'], 'a row of sticks that stays dry', 'ground beside the house'],
  ['cover', 'spread', ['6 reeds'], 'a roof over my wood'], ['cover', 'lay', ['6 reeds'], 'keep the rain off', 'pile of sticks'], ['cover', 'make', ['6 reeds'], 'a small roof for the firewood, so it stays dry'], ['cover', 'build', ['6 reeds', '12 sticks'], 'a cover for my wood'],
]
test('only words that say that the wood is to be kept, or that something goes over it, make a stack, and no other thing, work or place', () => {
  const is = (action: string, things: string[], idea: string, on = '') => wants(tries(action, things, idea, on))
  for (const [want, ...o] of KEEPS_IT) assert.equal(is(...o), want, JSON.stringify(o))
  for (const o of REAL) assert.equal(is(...o), undefined, JSON.stringify(o))
  for (const o of LAID_FOR) assert.equal(is('stack', ['8 sticks'], o), undefined, o)
  for (const [idea, on] of NOT_KEPT) assert.equal(is('stack', ['8 sticks'], idea, on), undefined, `${idea} | ${on}`)
  for (const idea of NOT_OVER) for (const a of ['weave', 'spread', 'build', 'tie']) assert.equal(is(a, ['6 reeds', '8 sticks'], idea), undefined, `${a} ${idea}`)
})
test('the stack that he names is the stack, also with its place, and wood for "beside the house" goes in it', async t => {
  const a = await stacked(t)
  for (const on of ['wood stack by the right wall', 'wood stack by the right wall', 'wood stack outside', 'wood stack beside the house', 'my wood stack under its cover', 'with my wood', 'dry wood', 'outside the house', 'beside the house', 'by the house']) {
    a.s.heaps = a.s.heaps.filter(h => h.in); a.s.heaps[0]!.has.stick!.n = 8; a.to(-0.5, 4.6); a.s.carry = {}; a.holds({ stick: 2 })
    const says = SHOW((await a.act('put_down', { what: 'sticks', on })).says); assert.equal(a.wood().stick, 10, `${on}: ${says}`)
  }
  a.to(-0.5, 4.6); a.s.carry = {}; a.holds({ stick: 2 }); await a.act('put_down', { what: 'sticks' }); assert.equal(a.wood().stick, 12, 'and wood without a word still goes there')
  a.to(-0.5, 4.6); a.s.carry = {}; a.holds({ herbs: 2 }); assert.doesNotMatch((await a.act('put_down', { what: 'herbs', on: 'beside the house' })).says, /stack/)
})
test('wood that he lays down for a place under his roof does not go in the stack and keeps its reason', async t => {
  const a = await stacked(t); a.to(-0.5, 4.6); a.holds({ stick: 3 }); const says = SHOW((await a.act('put_down', { what: 'sticks', for: 'the fire, kept under my roof' })).says)
  assert.equal(a.wood().stick, 8, says); assert.match(a.s.heaps.find(h => !h.in && h.has.stick)!.for ?? '', /the fire, kept under your roof/)
})
test('bark that he puts on the stack with other wood goes in with it, and with a cover the wood goes in too', async t => {
  const a = await stacked(t); a.to(3.4, 0.2); a.holds({ bark: 2, stick: 4 }); SHOW((await a.act('try', tries('put', ['2 pieces of bark', '4 sticks'], '', 'wood stack'))).says); assert.deepEqual(a.wood(), { stick: 12, bark: 2 })
  a.s.carry = {}; a.holds({ reed: 6, stick: 3 }); const says = SHOW((await a.act('try', tries('put', ['6 reeds', '3 sticks'], 'a cover over my wood', 'wood stack'))).says); assert.equal(a.wood().stick, 15, says); assert(a.stack()!.mix.body!.parts!.reed, says); assert(!a.s.carry.stick)
  a.holds({ bark: 9, stick: 2 }); a.s.built = a.s.built.map(b => (b.store ? { ...b, wear: 0 } : b)); SHOW((await a.act('try', tries('put', ['6 pieces of bark', '2 sticks'], 'a cover over my wood', 'wood stack'))).says); assert.equal(a.wood().stick, 17)
})
test('when something stops him at this work, all of it lies there', async t => {
  const has = (a: Awaited<ReturnType<typeof stacked>>) => Object.fromEntries(['stick', 'grass', 'reed', 'rope'].map(k => [k, a.all(k) + (a.stack()?.mix.body?.parts?.[k] ?? 0)])), stop = async (a: Awaited<ReturnType<typeof stacked>>, t: Try) => {
    let out = false; const all = a.w.making.tries.attempt(t); void all; await a.clock.run(a.clock.now() + 5000, () => false); out = a.s.activity.kind === 'try'; assert(out, JSON.stringify(all)); a.s.activity = { kind: 'idle' } as never
  }
  const a = at(t); a.to(3.4, 1); a.holds({ stick: 12, grass: 5, rope: 1 }); const was = has(a); await stop(a, tries('tie', ['12 sticks', '5 bunches of long grass', '1 rope'], 'a roof over my wood')); assert(!a.stack()); assert.deepEqual(has(a), was)
  await a.act('try', tries('tie', ['12 sticks', '5 bunches of long grass', '1 rope'], 'a roof over my wood')); assert(a.stack()); assert.deepEqual(has(a), was); assert.equal(a.wood().stick, 8)
  a.to(3.4, 0); a.s.carry = {}; a.holds({ reed: 6 }); a.s.built = a.s.built.map(b => (b.store ? { ...b, wear: 0.5 } : b)); const then = has(a); await stop(a, tries('spread', ['6 reeds'], 'a cover over my wood')); assert.deepEqual(has(a), then); assert.equal(a.stack()!.wear, 0.5)
  await a.act('try', tries('spread', ['6 reeds'], 'a cover over my wood')); assert.equal(has(a).reed, 6); assert(a.stack()!.wear < 0.01); assert(!a.s.heaps.some(h => h.has.reed)); assert.equal(a.wood().stick, 8)
})
