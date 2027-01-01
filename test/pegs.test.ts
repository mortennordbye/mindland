/** With "order": pegs in a wall of his house, and his tools hang on them. */
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { house } from './home.ts'
import { DRY, his } from './his.ts'
import { HOUR } from '../src/shared/clock.ts'
import { local, outOf, within } from '../src/shared/made.ts'
import { isPegs, pegsLeft, pegsOf } from '../src/shared/pegs.ts'
import { wantsPegs } from '../src/server/pegs.ts'
import type { Try } from '../src/server/trying.ts'

const tries = (action: string, things: string[], idea?: string, on?: string, where?: string): Try => ({ action, things, ...(idea && { idea }), ...(on && { on }), ...(where && { where }) })
/** What he can say when he wants pegs. He never said it until now, so these are words as he uses them for his other things. */
const PEGS = [
  tries('push', ['4 sticks'], 'pegs to hang my tools on', 'back wall'), tries('push', ['3 sticks'], 'hooks for my axe and my rope, off the floor', 'right wall of the house'), tries('stick', ['2 sticks'], 'to hang my axe on', 'wall'),
  tries('hammer', ['3 sticks', '1 stone'], 'three pegs in the wall, to hang the axe, the spear and the rope', 'left wall'), tries('drive', ['4 short sticks'], 'pegs in the wall so my tools hang and do not lie on the floor'), tries('make', ['3 sticks'], 'pegs in the wall for my tools'),
  tries('push', ['1 stick'], 'a stick pushed into the wall to hang my cloak on', 'back wall of the house'), tries('make', ['4 sticks'], 'hooks to hang my tools on', 'house', 'inside'), tries('tie', ['3 sticks', '1 rope'], 'hooks on the wall for the axe and the digging stick', 'back wall'),
  tries('wedge', ['3 sticks'], 'between the stones of the wall, so I can hang my tools up off the floor', 'right wall'), tries('put', ['2 sticks'], 'pegs', 'the back wall'), tries('hit', ['4 sticks'], 'pegs to hang my things on, off the floor', 'wall of the house'),
  tries('build', ['5 sticks'], 'a row of pegs on the back wall, one for each tool'), tries('push', ['4 sticks'], 'pegs in the wall to hold my tools', 'back wall'), tries('push', ['4 sticks'], 'pegs for the wall, to hang my tools on', 'back wall'), tries('push', ['4 sticks'], 'pegs that stay tight in the wall and keep my axe off the floor', 'back wall'),  tries('push', ['4 sticks'], 'good strong pegs', 'back wall'), tries('push', ['4 sticks'], 'make wall pegs for my axe', 'back wall'), tries('make', ['3 sticks'], 'tight wall pegs for my rope', 'right wall'),
]
/** His own words, out of his journal, and others that are work on something else. */
const NOT = [
  tries('hang', ['8 bunches of herbs'], 'herbs hung under the roof on the leaning sticks, to dry in the air', 'leaning sticks'), tries('tie', ['5 sticks', '2 bunches of long grass'], 'a rack of sticks to hang herbs off the ground'), tries('lean', ['4 sticks'], 'a rack of sticks to hang herbs on, set high and apart from the heap'),
  tries('stack', ['3 sticks'], 'a rack of sticks, high off the ground, to dry herbs on'), tries('tie', ['3 bunches of long grass'], 'a line of long grass across the rack bar, to hang roots on so they dry in the wind', 'drying rack'), tries('tie', ['rope'], 'tie the rope round the beam above, so its free end hangs down to pull the poles lashed up', 'beam'),
  tries('lean', ['4 sticks'], 'Lean sticks between the posts on the windy side, to start a wall that keeps the wind out', 'posts of the house', 'left'), tries('lean', ['poles lashed'], 'one end of the poles lashed leaning high on the wall and beams, so the top is held before the rest goes up', 'left wall of stick'),
  tries('weave', ['6 reeds', '3 bunches of long grass'], 'A door of woven reeds and long grass, hung in the gap so it shuts.', 'gap in the house wall', 'front'), tries('weave', ['7 sticks', '6 reeds'], 'A front wall of sticks and reeds woven between the posts, so the wind stays out.', 'front side of the house, between the posts', 'front'),
  tries('put', ['sticks'], 'closing the right wall, so no wind comes in there', 'right wall of the house'), tries('stack', ['4 sticks', '2 stones'], 'the back wall', 'back wall'), tries('push', ['4 sticks'], 'into the gaps of the wall, so no wind comes in', 'back wall'), tries('push', ['3 sticks'], 'to make the wall thicker', 'back wall'),
  tries('hang', ['stone axe'], 'off the floor', 'wall'), tries('hang', ['rope'], 'on a hook in the wall', 'back wall'), tries('hang', ['digging stick'], 'so it is dry', 'right wall'), tries('hang', ['stone axe', '2 sticks', 'a pole'], 'pegs', 'wall'), tries('hang', ['4 sticks'], 'on the wall, off the floor', 'wall'),
  tries('push', ['4 sticks'], 'pegs for the ropes', 'ground'), tries('hit', ['4 sticks'], 'pegs in the ground to tie the rope to'), tries('push', ['1 stick'], 'a prop against the wall, to hold the beam', 'wall'), tries('lean', ['2 sticks'], 'to hang my axe on', 'back wall'), tries('make', ['1 stick'], 'a hook to catch fish'),
  tries('tie', ['1 stick', '1 rope'], 'a hook on the line for fish'), tries('make', ['1 stick'], 'a hook to pull down a branch'), tries('push', ['3 sticks'], 'pegs that hold the door shut', 'door'), tries('tie', ['1 stick'], 'a hook on the door'), tries('push', ['2 sticks'], 'to hang the line from', 'back wall'),
  tries('push', ['2 poles'], 'to hang my tools on', 'wall'), tries('push', ['6 sticks'], 'pegs', 'roof'), tries('tie', ['6 sticks'], 'a shelf on the wall, off the floor', 'back wall'), tries('push', ['4 sticks'], 'pegs for a fence'), tries('make', ['2 sticks'], 'a peg'), tries('stack', ['12 sticks'], 'up from the floor by the wall', 'back wall'),
  tries('push', ['4 sticks'], 'pegs to hold the wall', 'back wall'), tries('push', ['4 sticks'], 'pegs to keep the wall tight', 'back wall'), tries('push', ['4 sticks'], 'pegs, so the wall stays up', 'back wall'), tries('push', ['4 sticks'], 'pegs for the wall', 'back wall'), tries('hammer', ['4 sticks', '1 stone'], 'pegs for the back wall'),
  tries('push', ['4 sticks'], 'pegs in the wall to keep it tight', 'back wall'), tries('push', ['4 sticks'], 'strong pegs to keep the wall tight', 'back wall'), tries('push', ['4 sticks'], 'pegs, to make the wall strong', 'back wall'), tries('push', ['4 sticks'], 'pegs to hold the sticks of the wall', 'back wall'), tries('fix', ['4 sticks'], 'fix the wall with pegs', 'back wall'),
  tries('push', ['3 sticks'], 'hooks to hang things on', 'tree'), tries('put', ['5 sticks'], 'off the floor', 'back wall'), tries('tie', ['3 sticks'], 'to hang my axe on the wall', 'wall'),
]
test('he makes pegs only when his own words say so', () => {
  for (const t of PEGS) assert.ok(wantsPegs(t), JSON.stringify(t))
  for (const t of NOT) assert.ok(!wantsPegs(t), JSON.stringify(t))
})

const LIVE = 'home,turns,rows,evening,knack,order,sense,hangs', SHOW = (t: string) => { if (process.env.SHOW) console.log('  ', t); return t }
function at(t: TestContext, grow = LIVE, now = DRY, full = false) {
  const a = his(t, now, grow), h = house(a.w), well = () => { Object.assign(a.s, { woke: a.w.now(), relieved: a.w.now() }); a.s.body = { ...a.s.body, at: a.w.now(), food: 90, water: 90, warm: 90, health: 100, sleep: 90, wet: 0, fear: 0, sick: 0, hurt: 0 } as never }
  a.s.heaps = []; a.s.fires = []; if (!full) a.s.built = a.s.built.filter(b => b.what !== 'bed' && b.what !== 'table') // they stand at the back wall
  const to = (u: number, v: number) => { a.stand(outOf(h, u, v)); a.s.heading = h.turn; well() }, all = () => a.s.built.filter(isPegs), on = () => { const b = all()[0], g = a.s.heaps.find(o => b && o.in === b.id)?.has ?? {}; return Object.fromEntries(Object.entries(g).map(([k, o]) => [k, o.n])) }
  return { ...a, h, to, pegs: all, on, all: (k: string) => (a.s.carry[k]?.n ?? 0) + a.s.heaps.reduce((n, o) => n + (o.has[k]?.n ?? 0), 0) }
}
async function pegged(t: TestContext, side = 'back', n = 4) { const a = at(t); a.to(0, 0); a.holds({ stick: n }); SHOW((await a.act('try', tries('push', [`${n} sticks`], 'pegs in the wall to hang my tools on', `${side} wall`))).says); assert.equal(a.pegs().length, 1); a.s.carry = {}; return a }

test('each of these words puts pegs in a wall, inside and on free ground, and nothing else changes', async t => {
  for (const words of PEGS) {
    const a = at(t); a.to(0, 0); a.holds({ stick: 5, stone: 1, rope: 1 }); const plainly = (all: typeof a.s.built) => JSON.stringify(all.map(b => ({ ...b, wear: 0 }))), walls = plainly(a.s.built), { says } = await a.act('try', { ...words }), [b] = a.pegs(); SHOW(`${JSON.stringify(words)}\n   ${says}`)
    assert(b, `${JSON.stringify(words)}: ${says}`); const [u, v] = local(a.h, b.x, b.z), side = /\b(back|left|right) wall/.exec(`${words.on} ${words.idea}`)?.[1]
    assert(within(a.h, b.x, b.z)); assert(Math.abs(u) > 1.5 || v < -1.4, `${u} ${v}`); if (side) assert.equal(b.pegs!.side, side)
    assert.equal(a.all('stick') + pegsOf(b), 5); assert.equal(a.all('stone'), 1); assert.equal(a.all('rope'), 1); assert.equal(plainly(a.s.built.filter(o => o !== b)), walls); assert.doesNotMatch(says, /\d|good|better|tool/)
    SHOW(a.w.describe().split('\n').filter(l => /peg/.test(l)).join('\n'))
  }
})
test('what he hangs there is off the floor, each thing on its own peg, and he takes it down again', async t => {
  const a = await pegged(t); a.holds({ 'stone axe': 1, rope: 1, 'digging stick': 1, spear: 1, basket: 1 })
  assert.match(SHOW((await a.act('try', tries('hang', ['stone axe'], '', 'pegs'))).says), /stone axe hangs on the pegs in the back wall now/); a.to(0, 0)
  assert.match(SHOW((await a.act('try', tries('hang', ['rope'], 'off the floor', 'wall'))).says), /rope hangs on the pegs in the back wall now/); a.to(0, 0)
  assert.match(SHOW((await a.act('try', tries('hang', ['spear'], '', 'left wall'))).says), /^Nothing in the left wall holds it up\. 1 spear hangs on the pegs in the back wall now/); a.to(0, 0)
  assert.match(SHOW((await a.act('put_down', { what: 'digging stick', on: 'its peg' })).says), /hangs on the pegs/); a.to(0, 0)
  assert.deepEqual(a.on(), { 'stone axe': 1, rope: 1, spear: 1, 'digging stick': 1 }); assert.match(SHOW((await a.act('try', tries('hang', ['basket'], '', 'pegs'))).says), /There is no room for it on the pegs in the back wall/); assert.equal(a.s.carry.basket?.n, 1)
  SHOW(a.w.describe().split('\n').filter(l => /peg/.test(l)).join('\n')); SHOW((await a.act('look_at', { target: 'pegs' })).says)
  SHOW((await a.act('gather', { what: 'stone axe' })).says); assert.equal(a.s.carry['stone axe']?.n, 1); assert.equal(a.on()['stone axe'], undefined)
  SHOW((await a.act('pick_up', { thing: 'pegs' })).says); assert.equal(a.pegs().length, 1)
})
test('a tool that he puts away without a word goes on a free peg, and the spot that he names comes before that', async t => {
  const a = await pegged(t, 'right')
  for (const [on, hangs] of [[undefined, true], ['where I keep it', true], ['by the right wall', true], ['right wall', true], ['floor by the right wall', false], ['by the left wall', false], ['floor under the roof', false], ['outside by the right wall', false], ['left wall', false]] as const) {
    a.s.heaps = []; a.to(-0.5, 0); a.s.carry = {}; a.holds({ 'stone axe': 1 }); const says = SHOW(`${on}: ${(await a.act('put_down', { what: 'stone axe', ...(on && { on }) })).says}`); assert.equal(a.on()['stone axe'] ?? 0, hangs ? 1 : 0, says); assert.equal(a.all('stone axe'), 1)
  }
  a.s.heaps = []; a.to(-0.5, 5); a.s.carry = {}; a.holds({ 'stone axe': 1 }); assert.match(SHOW((await a.act('put_down', { what: 'stone axe' })).says), /hangs on the pegs/); assert(within(a.h, a.s.x, a.s.z))
  for (const k of ['stone', 'stick', 'pot', 'fish']) { a.s.heaps = []; a.to(-0.5, 0); a.s.carry = {}; a.holds({ [k]: 1 }); SHOW((await a.act('put_down', { what: k })).says); assert.deepEqual(a.on(), {}) }
})
test('a wall that is not done, the door, his bed and a fire keep the pegs away', async t => {
  const a = at(t); a.to(0, 0); a.holds({ stick: 4 }); const w = a.s.built.find(b => b.what === 'wall' && b.side === 'back')!; a.s.built = a.s.built.map(b => (b === w ? { ...b, left: b.work / 2 } : b))
  assert.match(SHOW((await a.act('try', PEGS[0]!)).says), /The back wall of your house is not done\. The sticks find no hold in it/); assert.equal(a.s.carry.stick!.n, 4); assert.equal(a.pegs().length, 0)
  a.to(0, 0); await a.act('try', tries('make', ['4 sticks'], 'pegs in the wall for my tools')); assert.notEqual(a.pegs()[0]!.pegs!.side, 'back')
  const b = at(t); b.to(0.3, 0.3); b.holds({ stick: 4 }); const [x, z] = outOf(b.h, 0, -1.1); b.s.fires = [{ id: 'f1', x, z, until: 0 }]; SHOW((await b.act('try', PEGS[0]!)).says); assert.equal(b.pegs().length, 0); assert.equal(b.s.carry.stick!.n, 4)
  const c = at(t, LIVE, DRY, true); c.to(0, 0); c.holds({ stick: 4 }); assert.match(SHOW((await c.act('try', PEGS[0]!)).says), /There is no free part of the back wall where your paws reach it/); c.to(0, 0); await c.act('try', tries('make', ['4 sticks'], 'pegs in the wall for my tools')); assert.match(c.pegs()[0]!.pegs!.side, /left|right/)
})
test('from outside he goes in first, and never hangs anything through the wall', async t => {
  const a = at(t); a.to(0, -2.6); a.holds({ stick: 4 }); SHOW((await a.act('try', PEGS[0]!)).says); assert.equal(a.pegs().length, 1); assert(within(a.h, a.s.x, a.s.z))
  a.to(0, -2.4); a.holds({ rope: 1 }); SHOW((await a.act('try', tries('hang', ['rope'], '', 'pegs'))).says); assert.equal(a.on().rope, 1); assert(within(a.h, a.s.x, a.s.z))
})
test('when something stops him at this work the sticks lie there, and the next try takes them', async t => {
  const a = at(t); a.to(0, -0.5); a.holds({ stick: 4 }); a.w.making.tries.attempt(PEGS[0]!); await a.clock.run(a.clock.now() + 5000, () => false); assert.equal(a.s.activity.kind, 'try'); a.s.activity = { kind: 'idle' } as never; assert.equal(a.pegs().length, 0); assert.equal(a.all('stick'), 4)
  await a.act('try', PEGS[0]!); assert.equal(pegsOf(a.pegs()[0]!), 4); assert.equal(a.all('stick'), 0)
})
test('a peg breaks in time, its thing lies on the floor, and a new stick mends it', async t => {
  const a = await pegged(t); a.to(0, 0); a.holds({ 'stone axe': 1, rope: 1, spear: 1, 'digging stick': 1 }); for (const k of ['stone axe', 'rope', 'spear', 'digging stick']) { await a.act('try', tries('hang', [k], '', 'pegs')); a.to(0, 0) }
  const was = a.pegs()[0]!.wear; assert(was > 0 && was < 0.05, `${was}`); a.s.built = a.s.built.map(b => (b.pegs ? { ...b, wear: 0.3 } : b)); a.s.news = []; a.w.making.tries.stores.tick(); SHOW(a.s.news.join(' ')); assert.match(a.s.news.join(), /A peg broke in the back wall of your house, and the digging stick fell down\. It lies on the floor there now\./)
  assert.deepEqual(a.on(), { 'stone axe': 1, rope: 1, spear: 1 }); assert.equal(a.all('digging stick'), 1); SHOW((await a.act('look_at', { target: 'pegs' })).says)
  a.to(0, 0); SHOW((await a.act('go_on', { thing: 'pegs', hours: 1 })).says); a.holds({ stick: 2 }); SHOW((await a.act('go_on', { thing: 'pegs', hours: 1 })).says); assert.equal(pegsLeft(a.pegs()[0]!), 4); assert.equal(a.all('stick'), 1)
  a.to(0, 0); SHOW((await a.act('try', tries('push', ['1 stick'], 'one more peg in the wall'))).says); assert.equal(pegsOf(a.pegs()[0]!), 5); assert.equal(a.all('stick'), 0); assert.equal(a.pegs().length, 1)
})
test('a wall that is gone lets the pegs fall, and nothing is lost', async t => {
  const a = await pegged(t); a.to(0, 0); a.holds({ 'stone axe': 1, spear: 1 }); for (const k of ['stone axe', 'spear']) { await a.act('try', tries('hang', [k], '', 'pegs')); a.to(0, 0) }
  a.s.built = a.s.built.map(b => (b.what === 'wall' ? { ...b, left: b.work * 0.1 } : b)); a.w.making.tries.stores.tick(); assert.equal(a.pegs().length, 1) // he works on the wall
  a.s.built = a.s.built.filter(b => b.what !== 'wall'); a.s.news = []; a.w.making.tries.stores.tick(); SHOW(a.s.news.join(' ')); assert.equal(a.pegs().length, 0); assert.deepEqual([a.all('stone axe'), a.all('spear'), a.all('stick')], [1, 1, 4]); assert(a.s.heaps.every(h => !h.in))
})
test('a blanket lies over two pegs, and what dries there dries', async t => {
  const a = await pegged(t); a.to(0, 0); a.holds({ 'woven blanket': 1, herbs: 2, rope: 1 }); SHOW((await a.act('try', tries('hang', ['woven blanket'], '', 'pegs'))).says); a.to(0, 0); SHOW((await a.act('try', tries('hang', ['2 bunches of herbs'], '', 'pegs'))).says); a.to(0, 0)
  assert.match(SHOW((await a.act('try', tries('hang', ['rope'], '', 'pegs'))).says), /no room/); await a.clock.run(a.w.now() + 30 * HOUR, () => false); assert.equal(a.on()['dried herbs'], 2)
})
test('without pegs a tool for the wall goes up on the beams, and without "order" all is as before', async t => {
  const a = at(t); a.to(0, 0); a.holds({ 'stone axe': 1, stick: 4 }); SHOW((await a.act('try', tries('hang', ['stone axe'], 'off the floor', 'wall'))).says)
  const b = at(t, LIVE.replace(',order', '')); b.to(0, 0); b.holds({ stick: 4, 'stone axe': 1 }); SHOW((await b.act('try', PEGS[0]!)).says); assert.equal(b.pegs().length, 0); SHOW((await b.act('try', tries('hang', ['stone axe'], 'off the floor', 'wall'))).says)
})

test('he puts down all that he holds in one go, each thing where it belongs, and hears what stays with him', async t => {
  for (const [what, rest] of [[undefined, true], ['all', false], ['everything', false], ['rope, stone axe and sticks', false]] as const) for (const v of [0, 5]) {
    const a = await pegged(t); a.to(0, v); a.holds({ rope: 1, 'stone axe': 1, stick: 3 }); const { says } = await a.act('put_down', { ...(what && { what }) }); SHOW(`${what}: ${says}`)
    assert.deepEqual(a.on(), rest ? { rope: 1 } : { rope: 1, 'stone axe': 1 }); assert.deepEqual(Object.keys(a.s.carry), rest ? ['stone axe'] : []); assert.deepEqual([a.all('stick'), a.all('rope'), a.all('stone axe')], [3, 1, 1]); assert.match(says, /3 sticks lie/)
    if (rest) assert.match(says, /You still hold 1 stone axe\.$/); else assert.doesNotMatch(says, /still hold/)
  }
  const a = at(t); a.to(0, 0); a.holds({ rope: 1, 'stone axe': 1, stick: 3 }); SHOW((await a.act('put_down', { what: 'all' })).says); assert.deepEqual(a.s.carry, {}) // no pegs
})
test('when something stops him between two things he hears what he still holds', async t => {
  for (const how of ['act', 'news']) {
    const a = await pegged(t); a.to(0, 0); a.holds({ rope: 1, 'stone axe': 1, stick: 3 }); let says = ''; const all = a.acts.near('put_down', { in_your_head: '', what: 'rope, stone axe and sticks' }, () => {}).then(o => { says = o[0] })
    await a.clock.run(a.clock.now() + 1000, () => a.s.activity.kind === 'try'); assert.equal(a.on().rope, 1)
    if (how === 'act') a.s.woke = a.w.now() + 1; else a.s.activity = { kind: 'walk', path: [[a.s.x, a.s.z]], from: a.w.now(), until: a.w.now() + 600_000 } as never
    await a.clock.run(a.clock.now() + 300_000, () => !!says); await all; SHOW(says); assert.match(says, /^1 rope hangs on the pegs in the back wall now\. You still hold (?:1 stone axe and 3 sticks|3 sticks and 1 stone axe)\.$/); assert.equal(a.s.carry['stone axe']!.n, 1); assert.equal(a.s.carry.stick!.n, 3)
  }
})
test('the words for them are right for one and for more, near and far', async t => {
  for (const n of [1, 4]) { const a = await pegged(t, 'back', n); a.to(0, 0); a.holds({ rope: 1 }); await a.act('try', tries('hang', ['rope'], '', 'pegs'))
    for (const v of [0, 4]) for (const target of ['peg', 'pegs', 'hooks', 'my pegs']) { a.to(0, v); const says = SHOW((await a.act('look_at', { target })).says); assert.match(says, n > 1 ? /^Four short sticks look out of the back wall .* On them hangs 1 rope/ : /^One short stick looks out of the back wall .* On it hangs 1 rope/) }
    a.to(0, 5); const says = SHOW((await a.act('pick_up', { thing: n > 1 ? 'pegs' : 'peg' })).says); assert.match(says, n > 1 ? /^The pegs are too far away/ : /^The peg is too far away/) }
})
test('"on its peg, so I find it in the morning" is the peg, whatever comes after it', async t => {
  const a = await pegged(t)
  for (const idea of ['on its peg, so I find it in the morning', 'on its peg so I find it in the morning', 'on the peg, off the floor', 'up on a peg, dry for tomorrow', 'hung on its peg where it stays safe']) { a.s.heaps = []; a.to(0, 0); a.s.carry = {}; a.holds({ 'stone axe': 1 }); const says = SHOW((await a.act('try', tries('hang', ['stone axe'], idea))).says); assert.equal(a.on()['stone axe'], 1, says) }
})
test('a wall that is worn is told as worn, and not as one that he did not make', async t => {
  const a = at(t); a.to(0, 0); a.holds({ stick: 4 }); a.s.built = a.s.built.map(b => (b.what === 'wall' ? { ...b, wear: 0.8 } : b))
  const says = SHOW((await a.act('try', PEGS[0]!)).says); assert.match(says, /^The back wall of your house is worn, with large holes\. The sticks find no hold in it\./); a.to(0, 0); const any = SHOW((await a.act('try', tries('make', ['4 sticks'], 'pegs in the wall for my tools'))).says); assert.match(any, /^The walls of your house are worn, with large holes\./); assert.equal(a.s.carry.stick!.n, 4)
})
test('from each side of his house he walks in to his pegs', async t => {
  const a = await pegged(t)
  for (const [u, v] of [[5, 0], [-5, 0], [0, -5], [9, -2], [-9, -3], [8, 8], [0, -11], [14, 0], [0, -16]] as const) { a.s.heaps = []; a.to(u, v); a.s.carry = {}; a.holds({ 'stone axe': 1 }); const says = SHOW(`${u},${v} ${(await a.act('try', tries('hang', ['stone axe'], '', 'pegs'))).says}`); assert.equal(a.on()['stone axe'], 1, says); assert(within(a.h, a.s.x, a.s.z)) }
})
test('from outside he walks in to take a thing from his pegs', async t => {
  const a = await pegged(t); for (const [u, v] of [[0, -2.6], [5, 0], [0, 5]] as const) { a.to(0, 0); a.s.heaps = []; a.s.carry = {}; a.holds({ 'stone axe': 1 }); await a.act('put_down', { what: 'stone axe', on: 'pegs' }); a.to(u, v); const says = SHOW((await a.act('gather', { what: 'stone axe' })).says); assert.equal(a.s.carry['stone axe']?.n, 1, says); assert(within(a.h, a.s.x, a.s.z)) }
})
test('a fire that he makes beside them takes nothing from his pegs that he does not name', async t => {
  const a = await pegged(t); const tools = { 'stone axe': 1, rope: 1, 'digging stick': 1, 'dried herbs': 1 }; a.to(0, 0); a.holds(tools); await a.act('try', tries('hang', Object.keys(tools), '', 'pegs')); assert.deepEqual(a.on(), tools)
  for (let i = 0; i < 60 && !a.s.fires.some(f => f.until > a.w.now()); i++) { a.to(0, -3); a.s.carry = {}; a.holds({ stick: 8, grass: 3 }); await a.act('try', tries('rub', ['2 sticks', 'dry grass'], 'a fire')) ; assert.deepEqual(a.on(), tools) }
  assert(a.s.fires.some(f => f.until > a.w.now()), 'no fire came'); a.to(0, -3); a.s.carry = {}; a.holds({ stick: 2 }); SHOW((await a.act('put_down', { what: 'wood', on: 'fire' })).says); assert.deepEqual(a.on(), tools)
  for (const what of ['digging stick', 'rope', 'stone axe', 'dried herbs']) { a.to(0, -3); a.s.carry = {}; SHOW((await a.act('try', tries('burn', [what], '', 'fire'))).says); assert.equal(a.all(what), 1) }
})
test('what somebody else put there is told and taken as his own, and a find that has a name does not hang', async t => {
  const a = await pegged(t); const b = a.pegs()[0]!; a.s.heaps = [{ id: 'h900', x: b.x, z: b.z, in: b.id, for: 'for the winter', has: { rope: { n: 1, old: 0, wet: 0 } } }]; a.to(0, 0); a.holds({ 'stone axe': 1 })
  await a.act('put_down', { what: 'stone axe' }); assert.deepEqual(a.on(), { rope: 1, 'stone axe': 1 }); SHOW((await a.act('gather', { what: 'rope' })).says); assert.equal(a.s.carry.rope!.n, 1)
  const cap = a.s.items.find(i => i.id === 'cap')!; for (const v of [0, 5]) { a.to(0, v); a.s.holding = cap.id; const says = SHOW((await a.act('try', tries('hang', [cap.name], '', 'pegs'))).says); assert.match(says, /The red cap does not stay on the pegs\. You still hold it\.$/); assert.equal(a.s.holding, cap.id) }
})
test('his rope or his axe hangs inside and he works outside behind that wall: he hears where it hangs, and nothing breaks', async t => {
  const a = await pegged(t, 'back'), b = a.pegs()[0]!; a.s.heaps = [{ id: 'h900', x: b.x, z: b.z, in: b.id, has: { rope: { n: 1, old: 0, wet: 0 }, 'stone axe': { n: 1, old: 0, wet: 0 } } }]
  for (const [words, what] of [[tries('tie', ['4 sticks', 'rope'], 'a rack to dry fish on'), 'rope'], [tries('tie', ['4 sticks', '1 rope'], 'a shelf'), 'rope'], [tries('cut', ['1 pole', 'stone axe'], 'short sticks'), 'stone axe'], [tries('cut', ['1 pole', 'my axe'], 'a sharp end'), 'stone axe'], [tries('tie', ['4 sticks'], 'a rack, tied with my rope'), 'rope']] as const) {
    a.to(0, -2.5); a.s.carry = {}; a.holds({ stick: 4, pole: 1 }); const built = a.s.built.length, { says } = await a.act('try', { ...words }); SHOW(`${JSON.stringify(words)}: ${says}`)
    assert.match(says, new RegExp(`^Your ${what} hangs on the pegs in the back wall of your house\\.`)); assert.doesNotMatch(says, /rolls off|break/); assert.deepEqual([a.all('stick'), a.all('pole'), a.all('rope'), a.all('stone axe'), a.s.built.length], [4, 1, 1, 1, built])
  }
  a.to(0, 0); a.s.carry = {}; a.holds({ stick: 4 }); assert.doesNotMatch(SHOW((await a.act('try', tries('tie', ['4 sticks', 'rope'], 'a rack to dry fish on'))).says), /hangs on the pegs/) // inside it is beside him
})
