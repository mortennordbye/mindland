/** When he names the beams of his house, the world answers about the beams, and not about a wall or a half of the roof. */
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { house, thing } from './home.ts'
import { DRY, his } from './his.ts'
import { outOf } from '../src/shared/made.ts'

function inHouse(t: TestContext) {
  const a = his(t, DRY, 'home,turns,better'), h = house(a.w)
  a.stand(outOf(h, 0.2, 0.3))
  const part = (what: string, side = '') => a.s.built.find(b => b.site === h.id && b.what === what && (b.side ?? '') === side)!
  const wears = (what: string, side: string, wear: number) => { a.s.built = a.s.built.map(b => (b === part(what, side) ? { ...b, wear } : b)) }
  return { ...a, h, part, wears }
}
const OTHER = /wall|roof is|half of the roof/

test('a rope that he ties on the beam is on the beams, whatever he wants with it', async t => {
  const a = inHouse(t)
  for (const more of [{}, { idea: 'the rope goes round the beam, so that its end hangs down and lifts the poles' }, { where: 'top', idea: 'tie it fast to the beam' }, { where: 'front', idea: 'the rope tied fast over the front of the beam, so that the poles go up under it' }]) for (const on of ['beam', 'the beams', 'beams on the posts']) {
    a.holds({ rope: 1 })
    const { says } = await a.act('try', { action: 'tie', things: ['1 rope'], on, ...more })
    assert.match(says, /\bbeams\b/, `${on} ${JSON.stringify(more)}: ${says}`); assert.doesNotMatch(says, OTHER, `${on} ${JSON.stringify(more)}: ${says}`)
    assert.equal(a.s.carry.rope?.n, 1, says)
  }
})

test('a thing of his that he names with the rope does not turn the beam into a roof or a wall', async t => {
  const a = inHouse(t), [x, z] = outOf(a.h, 0.8, 0.6)
  thing(a.w, 'figure', { x, z, turn: 0 }, { name: 'tall pole that stands' }); a.holds({ rope: 1 })
  const { says } = await a.act('try', { action: 'tie', things: ['1 rope', '1 tall pole that stands'], on: 'beam', idea: 'the rope fast on the beam, and the tall pole under it, so that the poles can go up' })
  assert.match(says, /\bbeams\b/, says); assert.doesNotMatch(says, OTHER, says)
})

test('a rope that he hangs on the beam hangs there, also when his idea has words for work on a wall', async t => {
  const a = inHouse(t); a.wears('wall', 'back', 0.4)
  for (const idea of ['', 'hang the rope over the beam, to close the gap and lift the poles', 'one end carries the poles up']) {
    a.holds({ rope: 1 }); a.s.heaps = []
    const { says } = await a.act('try', { action: 'hang', things: ['1 rope'], on: 'beam', idea })
    assert.match(says, /^The rope hangs from the beams under your roof\./, `${idea}: ${says}`)
  }
  assert.equal(a.part('wall', 'back').wear > 0.35, true)
  a.wears('roof', 'right', 0.7); a.holds({ rope: 1 }); a.s.heaps = []
  assert.match((await a.act('try', { action: 'hang', things: ['1 rope'], on: 'beam' })).says, /The right half of the roof is thin, and when it rains, much of it comes through to it\./)
})

test('whole beams take no more wood, and a line from side to side is still a line', async t => {
  const a = inHouse(t); a.holds({ pole: 1 })
  const { says } = await a.act('try', { action: 'lean', things: ['1 pole'], on: 'beam', where: 'left', idea: 'the pole up on the beam' })
  assert.match(says, /^The beams on the posts are whole, and there is no room for more on them\./, says)
  a.holds({ rope: 2 }); const line = await a.act('try', { action: 'tie', things: ['2 ropes'], on: 'beams', idea: 'a line across the room to hang herbs on' })
  assert.match(line.says, /\bline\b/, line.says); assert.equal(a.s.built.some(b => b.what === 'line'), true)
})

test('he sees the beams when he looks for a beam', async t => {
  const a = inHouse(t), { says } = await a.act('look_at', { target: 'beam' })
  assert.match(says, /beams on the posts/i, says)
})

test('worn beams are mended with wood, and a rope alone does not mend them', async t => {
  const a = inHouse(t); a.wears('beams', '', 0.4); a.holds({ rope: 1 })
  const no = await a.act('try', { action: 'tie', things: ['1 rope'], on: 'beam', idea: 'the rope round the beam' })
  assert.match(no.says, /beams/, no.says); assert.doesNotMatch(no.says, OTHER, no.says); assert.equal(a.part('beams').wear > 0.35, true)
  a.holds({ rope: 1, pole: 4 })
  const yes = await a.act('try', { action: 'tie', things: ['4 poles', '1 rope'], on: 'beams', idea: 'new poles for the old beams' })
  assert.match(yes.says, /beams on the posts (is|are) whole again/, yes.says)
})

test('grass and sticks on the beams are still work on the roof, and a wall is still a wall', async t => {
  const a = inHouse(t); a.wears('roof', 'right', 0.6); a.holds({ grass: 16 })
  const roof = await a.act('try', { action: 'tie', things: ['16 grass'], on: 'beams', idea: 'grass over the beams, so that the rain stays out' })
  assert.match(roof.says, /right half of the roof/, roof.says)
  a.wears('wall', 'left', 0.5); a.holds({ stick: 10, rope: 1 })
  const wall = await a.act('try', { action: 'tie', things: ['10 sticks', '1 rope'], on: 'beams', idea: 'the left wall closed again between the beams and the ground' })
  assert.match(wall.says, /left wall/, wall.says)
})

test('a wall that is worn: sticks at the beam to close the gap go to that wall', async t => {
  const a = inHouse(t); a.wears('wall', 'left', 0.5); a.holds({ stick: 12 })
  const { says } = await a.act('try', { action: 'tie', things: ['12 sticks'], on: 'beam', idea: 'close the gap where the wind comes in' })
  assert.match(says, /left wall/, says); assert.doesNotMatch(says, /beams on the posts are whole/)
})

test('no beams lie there yet, or they are half done: the rope is not for a wall', async t => {
  const a = inHouse(t), all = a.s.built
  for (const idea of ['', 'the rope round the beam, so that the poles go up']) for (const half of [false, true]) {
    a.s.built = all.flatMap(b => (b.what === 'roof' ? [] : b.what !== 'beams' ? [b] : half ? [{ ...b, left: b.work / 2 }] : [])); a.holds({ rope: 1 })
    const { says } = await a.act('try', { action: 'tie', things: ['1 rope'], on: 'beam', ...(idea && { idea }) })
    assert.match(says, /\bbeams\b/, `${half} ${says}`); assert.doesNotMatch(says, /wall/, says)
  }
})

test('half done beams that lack rope take it, with each word for the act, and only full ones need no more', async t => {
  for (const action of ['weave', 'tie']) for (const full of [false, true]) {
    const a = inHouse(t)
    a.s.built = a.s.built.flatMap(b => (b.what === 'roof' ? [] : b.what !== 'beams' ? [b] : [{ ...b, left: b.work / 2, mix: Object.fromEntries(Object.entries(b.mix).map(([k, m]) => [k, k === 'lace' ? { ...m, has: full ? m.need : 0 } : m])) }])); a.holds({ rope: 4 })
    const { says } = await a.act('try', { action, things: ['4 ropes'], on: 'beam', idea: 'the rope round the beams' }), has = a.part('beams').mix.lace!.has
    assert.match(says, /\bbeams\b/, says); assert.equal(/need no more/.test(says), full, `${action} ${says}`); if (!full) assert(has > 0, `${action} ${says}`)
  }
})
