/** More acts in one thought: he does them one after the other, and what comes between ends the row. */
import { spot } from './home.ts' // always the same land
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { Purse } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind } from '../src/server/mind.ts'
import { LEFT, STOPPED } from '../src/server/pace.ts'
import { World } from '../src/server/world.ts'
import { HOUR } from '../src/shared/clock.ts'
import { setGrow } from '../src/shared/grow.ts'
import { chanceOf } from '../tools/grow-lives.ts'
import { Virtual } from '../tools/virtual.ts'
import { life as made, MOMENTS, timeOf, WORDS } from '../tools/voice-test.ts'

type Act = [name: string, input: Record<string, unknown>]
const ROW: Act[] = [['gather', { what: 'sticks', in_your_head: 'Wood for the wall.' }], ['gather', { what: 'poles' }], ['put_down', { what: 'sticks' }], ['put_down', { what: 'poles' }]]
const text = (p: Anthropic.MessageCreateParamsNonStreaming) => JSON.stringify(p.messages.at(-1))
/** Sticks and poles lie beside him, and the first thought is this row. at: called at each change of his world. */
function life(t: TestContext, row = ROW, at?: (w: World) => void) {
  setGrow(['drive', 'needs', 'pace', 'sense', 'rows']); const dir = mkdtempSync(join(tmpdir(), 'ai-rows-')), clock = new Virtual(Date.UTC(2027, 5, 1) + 10 * HOUR), sent: Anthropic.MessageCreateParamsNonStreaming[] = []
  let w = new World(dir, clock.now, clock); t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  const [x, z] = spot(12, 1, 2.2), pile = (id: string, k: string, dx: number) => ({ id, x: x + dx, z, has: { [k]: { n: 3, old: 0, wet: 0 } } })
  Object.assign(w.state, { x, z, woke: clock.now(), relieved: clock.now(), drank: clock.now(), washed: clock.now(), items: [], carry: {}, heaps: [pile('h1', 'stick', 0.6), pile('h2', 'pole', -0.6)], events: [{ at: clock.now(), text: 'Woke up' }] }); Object.assign(w.state.body, { food: 90, water: 90, warm: 80, health: 95 })
  const client = { messages: { create: async (p: Anthropic.MessageCreateParamsNonStreaming) => { sent.push(structuredClone(p)); return { content: sent.length > 1 ? [{ type: 'text', text: 'Hm.' }] : row.map(([name, input], i) => ({ type: 'tool_use', id: `c${i}`, name, input })), stop_reason: sent.length > 1 ? 'end_turn' : 'tool_use', usage: { input_tokens: 100, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null } } as unknown as Anthropic.Message } } }
  const mind = () => new Mind({ world: w, client, purse: new Purse(dir, 1, clock.now), see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 0, memory: new Memory(dir), journal: new Journal(dir) })
  if (at) w.on('change', () => at(w))
  let m = mind()
  const think = async () => { let over = false; const done = m.think().finally(() => { over = true }); await clock.run(clock.now() + 2 * HOUR, () => over); assert(over); await done }
  return { clock, sent, think, get w() { return w }, mind: () => m, did: () => new Journal(dir).steps.findLast(s => s.kind === 'thought' && s.did?.length === row.length)!.did!, again: () => { w.save(); w.stop(); w = new World(dir, clock.now, clock); m = mind() } }
}
const results = (l: ReturnType<typeof life>) => l.did().map(d => d.result)
/** While he takes up the poles, the second act. */
const inSecond = (what: (w: World) => void) => { let done = false; return (w: World) => { if (!done && w.state.activity.kind === 'gather' && w.state.carry.stick) { done = true; what(w) } } }

test('four acts in one thought: one request, all of them done, and he hears of each', async t => {
  const l = life(t); await l.think(); assert.equal(l.sent.length, 1)
  assert.deepEqual(l.did().map(d => d.ok), [true, true, true, true]); assert.deepEqual(l.w.state.carry, {}); for (const r of results(l)) assert(r !== STOPPED && r !== LEFT)
  await l.think(); assert.equal(l.sent.length, 2); for (const r of results(l)) assert(text(l.sent[1]!).includes(JSON.stringify(r)), r)
})

test('a dog comes in the second act: that one ends as it does, and the rest is not done', async t => {
  const l = life(t, ROW, inSecond(w => w.changed('Saw a dog between the trees'))); await l.think()
  assert.deepEqual(results(l).slice(2), [STOPPED, STOPPED]); assert.deepEqual(l.did().map(d => d.ok), [true, true, false, false]); assert.equal(l.w.state.carry.stick?.n, 3)
  await l.think(); assert.equal(text(l.sent[1]!).split(STOPPED).length - 1, 2)
})

test('one act in the middle does not work: the body stops there, and what he says goes on', async t => {
  const l = life(t, [ROW[0]!, ['put_down', { what: 'fish' }], ROW[2]!, ['say', { words: 'No fish.' }]]); await l.think()
  assert.match(results(l)[1]!, /^You have no fish in your paws/); assert.equal(results(l)[2], LEFT); assert.equal(l.w.state.carry.stick?.n, 3); assert.equal(l.did()[3]!.ok, true); assert.equal(l.w.state.said?.text, 'No fish.')
})

test('a voice in a long act ends the row, and his next thought hears it', async t => {
  let done = false; const l = life(t, [['rest', { minutes: 60 }], ...ROW], w => { if (!done && w.state.activity.kind === 'rest') { done = true; w.clock.after(20_000, () => w.hear('Hello, are you there?', 'Ann')) } }), from = l.clock.now(); await l.think()
  assert(l.clock.now() - from < HOUR, 'he did not rest to the end'); assert.deepEqual(results(l).slice(1), [STOPPED, STOPPED, STOPPED, STOPPED]); assert.deepEqual(l.w.state.carry, {})
  await l.think(); assert.match(text(l.sent[1]!), /are you there\?/)
})

test('the program ends in the middle of a row: what is done stays, and nothing of the rest is done twice', async t => {
  const l = life(t); let second = false; const w = l.w, look = inSecond(() => { second = true }); w.on('change', () => look(w)); void l.mind().think().catch(() => {}); await l.clock.run(l.clock.now() + HOUR, () => second); assert(second)
  void l.mind().ends(); l.again(); await l.clock.run(l.clock.now() + HOUR); const { carry, heaps } = l.w.state, all = (k: 'stick' | 'pole') => (carry[k]?.n ?? 0) + heaps.reduce((n, h) => n + (h.has[k]?.n ?? 0), 0)
  assert.deepEqual([all('stick'), all('pole'), carry.stick?.n], [3, 3, 3]); await l.think(); assert.equal(l.sent.length, 2); assert.match(text(l.sent[1]!), /You have 3 sticks now/)
})

/** The posts of a house stand beside him, and what he laid down for the beams lies far off, where he cannot see it. Nearer, other poles grow. Gives what came of each act of this row. */
async function far(t: TestContext, grow: typeof WORDS.with, ...row: Act[]) {
  const m = MOMENTS.find(o => o.kind === 'poles')!, { random } = Math; Math.random = chanceOf(900); t.after(() => { Math.random = random })
  const h = await made(grow, timeOf(m.hour, false)); t.after(() => h.ends()); await m.play(h); const s = h.s(), heap = s.heaps[0]!; assert(Math.hypot(heap.x - s.x, heap.z - s.z) > 30); const look = JSON.stringify(h.asked.messages.at(-1)); assert(look.includes('Places you know further away: poles and vines'))
  await h.think(...row); await h.think()
  return { s: h.s(), says: (h.asked.messages.at(-1)!.content as Anthropic.ContentBlockParam[]).flatMap(b => (b.type === 'tool_result' ? [String(b.content)] : [])) }
}
const TO: Act = ['walk_to', { in_your_head: 'Poles for the house.', target: 'poles and vines' }]
test('a whole piece of work far away in one row: there, take it, back, lay it down and tie it', async t => {
  const { s, says } = await far(t, WORDS.with, TO, ['pick_up', { thing: 'vines', how_many: 2 }], ['pick_up', { thing: 'poles', how_many: 2 }], ['walk_to', { target: 'house' }], ['put_down', { what: 'poles' }], ['try', { action: 'tie', things: ['1 pole', '1 vine'], on: 'posts', idea: 'a beam for the house' }])
  assert.deepEqual(says.map(r => r.split('.')[0]), ['You walked to the poles and vines', 'You took up 2 vines that lay there', 'You took up 2 poles that lay there', 'You walked to the house', '2 poles lie on the ground beside you now', 'You began the beams on the posts, for a long time'])
  assert(s.built.some(b => b.what === 'beams')); assert.equal(s.heaps[0]!.has.pole!.n, 4, 'they came from the far heap')
})
test('to look closely and to lay it on a thing happen at the place where he is then', async t => {
  const { says } = await far(t, WORDS.with, TO, ['look_at', { target: 'poles' }], ['gather', { what: 'poles', how_many: 1 }], ['walk_to', { target: 'posts' }], ['put_down', { what: 'pole', on: 'posts' }])
  assert.match(says[1]!, /^A pole\./); assert.match(says[2]!, /^You took up 1 pole that lay there/); assert.match(says[3]!, /^You walked to the posts/); assert(says[4] !== LEFT && says[4] !== STOPPED && !/far away|within reach/.test(says[4]!), says[4])
})
test('the name that he reads for his heap leads to it, and so do "the poles that you laid down". Without "rows" it is as before: to the poles that grow nearer', async t => {
  const vines: Act = ['pick_up', { thing: 'vines' }]
  for (const target of ['poles and vines', 'the vines and poles', 'the poles that you laid down']) { const { says } = await far(t, WORDS.with, ['walk_to', { target }], vines); assert.match(says[1]!, /^You took up 4 vines/, target) }
  const { says } = await far(t, WORDS.with, ['walk_to', { target: 'poles' }], ['pick_up', { thing: 'poles' }]); assert.match(says[1]!, /^You have 3 poles now/, 'plain "poles" are the nearest ones')
  assert.match((await far(t, WORDS.without, TO, vines)).says[1]!, /^There are no vines within reach/)
})
test('"the bed of leaves that you laid" is his bed and no heap of leaves, and a heap has its own name in many words', async t => {
  const { says } = await far(t, WORDS.with, ['walk_to', { target: 'the bed of vines that you laid' }]), plain = await far(t, WORDS.without, ['walk_to', { target: 'the bed of vines that you laid' }]); assert.equal(says[0], plain.says[0])
  for (const target of ['the heap of vines that you laid down', 'where you put the vines', 'the 4 vines you left there']) assert.match((await far(t, WORDS.with, ['walk_to', { target }], ['pick_up', { thing: 'vines' }])).says[1]!, /^You took up 4 vines/, target)
})

test('he falls asleep in the middle of a row: after the night he looks again before he does the rest', async t => {
  const l = life(t, [['sleep', { in_your_head: 'Tired.' }], ...ROW]); l.w.state.woke = l.clock.now() - 20 * HOUR; let over = false
  void l.mind().think().finally(() => { over = true }); await l.clock.run(l.clock.now() + 30 * HOUR, () => over)
  assert(over); assert(l.w.state.events.some(e => /^Woke up/.test(e.text) && e.at > l.clock.now() - HOUR)); assert.deepEqual(results(l).slice(1), [STOPPED, STOPPED, STOPPED, STOPPED]); assert.deepEqual(l.w.state.carry, {})
})
