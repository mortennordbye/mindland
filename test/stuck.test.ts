/** Act after act for one wish, and the world is as it was: he hears it as a fact, and the wish does not lead his day until something about it is different. Long honest work is never this. */
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { house, spot, thing } from './home.ts'
import { DRY, his } from './his.ts'
import { Purse } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind } from '../src/server/mind.ts'
import { changes, Rounds } from '../src/server/rounds.ts'
import { Wishes } from '../src/server/wishes.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import type { FormName } from '../src/shared/craft.ts'
import { outOf } from '../src/shared/made.ts'
import { setGrow } from '../src/shared/grow.ts'

const LAMP = 'The heavy bars hang up high under my roof', GARDEN = 'To have a small garden with carrots', SAME = /You have worked for it again and again, and nothing about it is different\./, AS_BEFORE = new RegExp(`You want this: ${'The heavy bars hang up high under my roof'}\\. ${SAME.source}`)
type Act = [name: string, input: Record<string, unknown>]
/** His real thoughts with these acts in them, one after the other. */
function life(t: TestContext) {
  const a = his(t, DRY, 'home,turns,better'), { w, s, dir, clock } = a, h = house(w), memory = new Memory(dir), { wishes } = memory, replies: object[][] = [], read: string[] = []
  a.stand(outOf(h, 0.4, 0.4))
  const client = { messages: { create: async (p: Anthropic.MessageCreateParamsNonStreaming) => { read.push((p.messages.at(-1)!.content as Anthropic.ContentBlockParam[]).flatMap(b => (b.type === 'text' ? [b.text] : b.type === 'tool_result' ? [JSON.stringify(b.content)] : [])).join('\n')); const content = replies.shift() ?? [{ type: 'text', text: 'Hm.' }]; return { content, stop_reason: content.some(b => 'name' in b) ? 'tool_use' : 'end_turn', usage: { input_tokens: 100, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null } } as unknown as Anthropic.Message } } }
  const start = (memory: Memory) => new Mind({ world: w, client, purse: new Purse(dir, 5, () => w.now()), see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 0, memory, journal: new Journal(dir) })
  let mind = start(memory)
  const anew = () => { const m = new Memory(dir); mind = start(m); return { stuck: (id: number) => m.wishes.stuck(m.wishes.find(id)!) } } // a new start of the program
  let n = 0
  const think = async (...acts: Act[]) => {
    a.well(); Object.assign(s, { drank: w.now(), washed: w.now() })
    if (acts.length) replies.push(acts.map(([name, input]) => ({ type: 'tool_use', id: `c${++n}`, name, input: { in_your_head: 'The bars have to go up.', ...input } })))
    let over = false; const done = mind.think().finally(() => { over = true }); await clock.run(clock.now() + 8 * HOUR, () => over); assert(over); await done
    await clock.run(clock.now() + 2 * HOUR, () => s.activity.kind === 'idle')
  }
  return { ...a, h, memory, wishes, think, anew, read, front: () => wishes.front?.id }
}
const wish = (a: ReturnType<typeof life>, text: string, ...steps: string[]) => { const w = a.wishes.add(text, '', a.w.now() - DAY, DRY)!; a.wishes.plan(w, steps.map(text => ({ text })), false, a.w.now()); return w }

function barsOf(t: TestContext) {
  const a = life(t), [x, z] = outOf(a.h, 0.9, 0.7)
  const bars = thing(a.w, 'own' as FormName, { x, z, turn: 0 }, { name: 'heavy bars', how: 'tie', mix: { body: { of: 'pole', need: 1, n: 2, has: 1, fit: 0.7, parts: { pole: 2, vine: 1 } } } } as never)
  const up = wish(a, LAMP, 'Get one end of the heavy bars up on a beam and tie it'), garden = wish(a, GARDEN, 'Dig a bed for the carrots')
  a.wishes.workOn(up, a.w.now()); a.holds({ rope: 1 })
  return { ...a, bars, up, garden }
}
const LIFTS: Act[][] = [
  [['pick_up', { thing: 'heavy bars' }], ['put_down', { what: 'heavy bars' }]],
  [['try', { action: 'tie', things: ['1 rope'], on: 'beam', idea: 'the rope round the beam, to pull the heavy bars up' }]],
  [['try', { action: 'throw', things: ['1 rope'], on: 'beam', idea: 'the rope over the beam, to pull the heavy bars up' }], ['pick_up', { thing: 'rope' }]],
]

test('the bars go up and down and the rope round the beam: he hears that it is as before, and then another wish leads', async t => {
  const a = barsOf(t)
  await a.think(); assert.equal(a.front(), a.up.id)
  for (let i = 0; i < 5; i++) for (const acts of LIFTS) { a.stand(outOf(a.h, 0.4, 0.4)); await a.think(...acts) }
  const told = a.read.filter(x => AS_BEFORE.test(x))
  assert(a.wishes.stuck(a.up), JSON.stringify(a.up.still)); assert.equal(a.front(), a.garden.id); assert.equal(a.up.is, 'open')
  assert(told.length >= 1 && told.length <= 2, `${told.length} times`); for (const x of told) assert.doesNotMatch(AS_BEFORE.exec(x)![0], /\d|should|must|try/)
  // His own word brings it not back, and what he reads then is true.
  await a.think(['change_wish', { number: a.up.id, work_on: true }]); await a.think()
  assert.equal(a.front(), a.garden.id); assert.match(a.read.at(-1)!, SAME); assert.doesNotMatch(a.read.at(-1)!, /What you work on now is wish 1\b/)
  await a.think(['change_wish', { number: a.up.id, steps: ['Stand on a stone and lift the heavy bars'] }]); await a.think()
  assert.equal(a.front(), a.garden.id); assert.doesNotMatch(a.read.at(-1)!, /it is what you work on/)
})

test('his lashed poles leaned on a prop cover nothing, again and again: that leaves all as it was too', async t => {
  const a = life(t), own = (name: string, u: number) => { const [x, z] = outOf(a.h, u, 0.7); return thing(a.w, 'own' as FormName, { x, z, turn: 0 }, { name, how: 'tie', mix: { body: { of: 'pole', need: 1, n: 2, has: 1, fit: 0.7, parts: { pole: 2, vine: 1 } } } } as never) }
  own('poles lashed', 0.9); own('prop pole standing up', -0.9)
  const roof = wish(a, 'The poles lashed hold up the left half of my roof', 'Lean the poles lashed on the prop pole'), garden = wish(a, GARDEN, 'Dig a bed for the carrots'); a.wishes.workOn(roof, a.w.now()); await a.think()
  let says = ''; for (let i = 0; i < 16; i++) { a.stand(outOf(a.h, 0.2, 0.3)); await a.think(['try', { action: 'lean', things: ['1 poles lashed'], on: 'prop pole standing up', idea: 'the poles lashed under the roof, to hold it up' }]); says += a.read.at(-1) }
  await a.think(); says += a.read.at(-1)
  assert.match(says, /You look up\. It covers nothing over you\./); assert(a.wishes.stuck(roof), JSON.stringify(roof.still)); assert.equal(a.front(), garden.id)
})
test('something about it is different: it can lead again', async t => {
  const a = barsOf(t); for (let i = 0; i < 8; i++) a.wishes.asBefore(a.up)
  await a.think(); assert.equal(a.front(), a.garden.id)
  a.s.built = a.s.built.map(b => (b.what === 'roof' && b.side === 'left' ? { ...b, wear: 0.5 } : b)); a.holds({ board: 8, grass: 20 }); await a.think()
  await a.think(['go_on', { thing: 'left half of the roof', hours: 2 }])
  assert.equal(a.wishes.stuck(a.up), false); a.wishes.workOn(a.up, a.w.now()); assert.equal(a.front(), a.up.id)
})

test('when no other wish is there none leads, and nothing is lost', async t => {
  const a = barsOf(t); a.wishes.end(a.garden, 'dropped', a.w.now()); for (let i = 0; i < 8; i++) a.wishes.asBefore(a.up)
  await a.think(); await a.think(); assert.equal(a.front(), undefined); assert.equal(a.wishes.open.length, 1); assert.equal(a.up.plan!.length, 1)
  assert.doesNotMatch(a.read.at(-1)!, /You work on this/)
})

test('long honest work is never as it was before: material for a building, a wall half done, slow digging, one try after the other that ends well', async t => {
  const a = life(t), home = wish(a, 'To build a real house with walls and a roof', 'Close the back wall with sticks and clay'); a.wishes.workOn(home, a.w.now())
  const side = (d: string) => a.s.built.find(b => b.site === a.h.id && b.what === 'wall' && b.side === d)!
  a.s.built = a.s.built.map(b => (b === side('back') ? { ...b, left: b.work * 0.9, mix: Object.fromEntries(Object.entries(b.mix).map(([k, m]) => [k, { ...m, has: 0.5, n: 1 }])) } : b))
  const at = outOf(a.h, 0.4, 2.6), far = outOf(a.h, 6, 9)
  for (let i = 0; i < 12; i++) {
    a.s.heaps = [...a.s.heaps, { id: `g${i}`, x: far[0], z: far[1], has: { stick: { n: 4, old: 0, wet: 0 } } }]; a.stand(far)
    await a.think(['pick_up', { thing: 'sticks' }]); a.stand(at); await a.think(['put_down', { what: 'sticks' }])
  }
  assert.equal(home.still, undefined, 'each load is more than there was')
  for (let i = 0; i < 12; i++) { a.stand(at); await a.think(['go_on', { thing: 'back wall', hours: 0.5 }]) }
  assert.equal(a.wishes.stuck(home), false); assert((a.wishes.find(home.id)!.still?.times ?? 0) < 4, 'the wall')
  const garden = wish(a, 'To have a deep hole in the earth that keeps my food cold', 'Dig the hole deeper'); a.wishes.workOn(garden, a.w.now()); const [x, z] = spot(-12, 12, 2)
  a.stand([x, z]); a.holds({ stick: 1, 'digging stick': 1 })
  for (let i = 0; i < 12; i++) { a.stand([x, z]); await a.think(['try', { action: 'dig', things: ['1 digging stick'], on: 'ground', idea: 'a deep hole in the earth for my food' }]) }
  assert.equal(a.wishes.stuck(garden), false); assert((garden.still?.times ?? 0) < 4, 'the earth')
})

test('what an act left behind: a line made anew is no more work, and a place that he only comes back to is no new one', () => {
  const r = new Rounds(), line = { id: 'b1', what: 'line', name: 'line', x: 0, z: 0, work: 2, left: 0, wear: 0 }, own = { id: 'b2', what: 'own', name: 'heavy bars', x: 9, z: 0, work: 1, left: 0, wear: 0 }, at = (...built: object[]) => ({ carry: {}, heaps: [], built }) as never
  r.left(at(own), 0); assert.equal(r.left(at(own, line), 1).built.length, 1); r.left(at(own), 2); assert.equal(r.left(at(own, { ...line, id: 'b3' }), 3).built.length, 0)
  assert.equal(r.left(at({ ...own, held: true }, line), 4).again, false); assert.equal(r.left(at(own, line), 5).again, true); assert.equal(r.left(at({ ...own, x: 40 }, line), 6).again, false, 'a new place')
  assert.equal(r.left(at({ ...own, x: 40 }, { ...line, wear: 0.5 }), 7).built.length, 0); assert.equal(r.left(at({ ...own, x: 40 }, { ...line, wear: 0.1 }), 8).built.length, 1, 'he mended it')
})

test('it is saved, other words for another thing begin anew, and without the switch nothing is counted', t => {
  const a = barsOf(t); for (let i = 0; i < 9; i++) a.wishes.asBefore(a.up)
  const again = new Wishes(a.dir), w = again.find(a.up.id)!; assert(again.stuck(w)); again.change(w, 'The heavy bars hang high up under my roof', undefined, a.w.now(), DRY); assert(again.stuck(w)); again.change(w, 'To swim to the island', undefined, a.w.now(), DRY); assert(!again.stuck(w))
  assert.match(a.wishes.went(a.up, a.w.now(), 0), SAME)
  setGrow([]); a.wishes.asBefore(a.garden); assert.equal(a.garden.still, undefined); assert.equal(a.wishes.stuck(a.up), false)
})

test('what is eaten or burned and then brought again is new each time: fish for the dog, herbs on the rack, fish of each morning, wood for the fire', () => {
  for (const [kind, n, every] of [['fish', 1, 4], ['herbs', 3, 4], ['fish', 2, 24], ['stick', 6, 3]] as const) {
    const r = new Rounds(), has = { [kind]: { n, old: 0, wet: 0 } }, look = (carry: object, heaps: object[], h: number) => r.left({ carry, heaps, built: [] } as never, h * HOUR)
    for (let i = 0; i < 9; i++) { look({}, [], i * every); look(has, [], i * every + 0.1); assert.equal(look({}, [{ id: 'h', x: 1, z: 1, has }], i * every + 0.2).again, false, `${kind} ${i}`) }
  }
})

test('a fire that burns is different for a wish about a fire', () => {
  const none = { built: [], more: [], again: false }
  assert.equal(changes('A fire burns in my home', none, ['Made a fire'], '2 sticks 2 grass rub a flame'), true); assert.equal(changes('To swim to the island', none, ['Made a fire'], 'a flame'), false)
  assert.equal(changes('To be warm in my home', none, ['Made a fire'], 'rub a flame'), true)
})

test('a new wish is free, also with words of the one that stands still, and it can lead', async t => {
  for (const text of ['To mend the right half of my roof with long grass', 'Long grass tied thick on the right half of the roof', 'To tie the dog with a rope']) {
    const a = barsOf(t), { wishes } = a; wishes.change(a.up, 'All that lies on the left half of my roof is tied fast and still there', undefined, a.w.now(), DRY)
    wishes.plan(a.up, [{ text: 'Tie the long grass on the left half of the roof with rope' }], false, a.w.now()); wishes.workOn(a.up, a.w.now()); for (let i = 0; i < 8; i++) wishes.asBefore(a.up)
    wishes.end(a.garden, 'dropped', a.w.now()); const w = wishes.add(text, '', a.w.now(), DRY)!; assert.equal(w.still, undefined, text)
    wishes.plan(w, [{ text: 'Gather what it needs' }], false, a.w.now()); await a.think(); assert(wishes.stuck(a.up)); assert.equal(a.front(), w.id, text)
  }
})

test('no wish has an open step: one whose steps are all done leads, and he reads that they are done', async t => {
  const a = barsOf(t), { wishes } = a; wishes.stepsDone(a.garden, [1], { lived: a.w.now() }); for (let i = 0; i < 8; i++) wishes.asBefore(a.up)
  await a.think(); assert.equal(a.front(), a.garden.id); let last = ''
  for (let i = 0; i < 4 && !/all over|each step/.test(last.split('\n').at(-1)!); i++) { await a.think(); last = a.read.at(-1)! }
  assert.match(last.split('\n').at(-1)!, /^You (work on|want) this( too)?: To have a small garden with carrots\. You called each step of your plan for it done\.$/)
  wishes.plan(a.garden, [{ text: 'Dig a bed for the carrots' }], false, a.w.now()); await a.think(); assert.equal(a.front(), a.garden.id)
})

test('the most that he ever had is saved: after a new start only more than that is more, and honest stock work frees the wish', t => {
  const a = barsOf(t), look = (r: Rounds, n: number, h: number) => r.left({ carry: n ? { stone: { n, old: 0, wet: 0 } } : {}, heaps: [], built: [] } as never, h * HOUR), frees = (l: ReturnType<typeof look>) => changes('A wall of stones', l, [], 'stones')
  const r = new Rounds(); look(r, 20, 0); look(r, 5, 1); a.wishes.asBefore(a.up, r.best)
  const again = new Rounds(new Wishes(a.dir).best); look(again, 5, 2); assert.equal(frees(look(again, 12, 3)), false, 'he had more before'); assert.equal(frees(look(again, 21, 4)), true)
  const old = new Rounds(undefined); look(old, 5, 0); assert.equal(frees(look(old, 4, 1)), false); assert.equal(frees(look(old, 9, 2)), true, 'an old save: what lay there at the start')
})

test('his mind goes on with the saved amounts', async t => {
  const a = barsOf(t); a.wishes.change(a.up, 'A rope hangs high over the beam', undefined, a.w.now(), DRY); for (let i = 0; i < 8; i++) a.wishes.asBefore(a.up, { rope: 3 })
  const mind = a.anew(); await a.think(); a.holds({ rope: 3 }); await a.think(['look_at', { target: 'rope' }]); assert(mind.stuck(a.up.id)); a.holds({ rope: 4 }); await a.think(['look_at', { target: 'rope' }]); assert(!mind.stuck(a.up.id))
})
