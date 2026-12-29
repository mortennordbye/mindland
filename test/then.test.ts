// What he does when he has walked somewhere: the list in his walk becomes a row of acts in the real world, and Claude gets one answer for each call.
import './home.ts' // always the same land
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind } from '../src/server/mind.ts'
import { LEFT, STOPPED } from '../src/server/pace.ts'
import { Purse } from '../src/server/cost.ts'
import { listIn, REST, THEN } from '../src/server/then.ts'
import { World } from '../src/server/world.ts'
import { HOUR } from '../src/shared/clock.ts'
import { chanceOf } from '../tools/grow-lives.ts'
import { life, MOMENTS, timeOf, WORDS } from '../tools/voice-test.ts'

type Call = [string, object]
const walk = (target: string, ...then: unknown[]): Call => ['walk_to', { in_your_head: 'Poles for the house.', target, then }]
const POLES = [{ act: 'pick_up', what: 'vines', how_many: 2, on: '', with: '' }, { act: 'pick_up', what: 'poles', how_many: 2, on: null }, { act: 'walk_to', what: 'house', on: '' }, { act: 'put_down', what: 'poles', on: 'the ground' }, { act: 'tie', what: 'pole', how_many: 1, with: '1 vine', on: 'posts' }]
/** The posts of a house stand beside him, and his poles and vines lie far off. */
async function made(t: TestContext, grow = WORDS.with, hour?: number) {
  const m = MOMENTS.find(o => o.kind === 'poles')!, { random } = Math; Math.random = chanceOf(900); t.after(() => { Math.random = random })
  const h = await life(grow, timeOf(hour ?? m.hour, false)); t.after(() => h.ends()); await m.play(h); return h
}
type Life = Awaited<ReturnType<typeof made>>
const steps = (h: Life) => new Journal(h.memory.dir).steps.filter(s => s.kind === 'thought'), did = (h: Life) => steps(h).findLast(s => s.did?.length)!.did!
const lastOf = (h: Life) => h.asked.messages.at(-1)!.content as Anthropic.ContentBlockParam[]
/** What he reads for his calls in the next look, and that each call of his has one answer. */
async function says(h: Life) {
  await h.think(); const calls = (h.asked.messages.at(-2)!.content as Anthropic.ContentBlockParam[]).flatMap(b => (b.type === 'tool_use' ? [b.id] : [])), all = lastOf(h).flatMap(b => (b.type === 'tool_result' ? [b] : []))
  assert.deepEqual(all.map(b => b.tool_use_id), calls); return all.map(b => String(b.content))
}

test('the walk with its list: there, take it, back, lay it down and tie it, and one answer for all of it', async t => {
  const h = await made(t); await h.think(walk('poles and vines', ...POLES)); const acts = did(h)
  assert.deepEqual(acts.map(d => [d.name, d.ok]), [['walk_to', true], ['pick_up', true], ['pick_up', true], ['walk_to', true], ['put_down', true], ['try', true]])
  assert(!acts.some(d => THEN in (d.input as object))); assert(h.s().built.some(b => b.what === 'beams')); assert.equal(h.s().heaps[0]!.has.pole!.n, 4)
  const all = await says(h); assert.equal(all.length, 1); assert.equal(all[0], acts.map(d => d.result).join(' ')); assert.doesNotMatch(all[0]!, /rest\./)
})

test('an act in the middle does not work: the rest is not done, and he hears that once', async t => {
  const h = await made(t); await h.think(walk('poles and vines', POLES[0], { act: 'pick_up', what: 'fish' }, ...POLES.slice(2)), ['say', { words: 'No fish.' }]); const acts = did(h)
  assert.deepEqual(acts.map(d => d.ok && d.result !== LEFT), [true, true, acts[2]!.ok, false, false, false, true]); assert.equal(h.s().carry.vine?.n, 2); assert.equal(h.s().said?.text, 'No fish.')
  const all = await says(h); assert.equal(all.length, 2); assert.equal(all[0]!.split(REST.left).length, 2); assert(all[0]!.endsWith(`${acts[2]!.result} ${REST.left}`), all[0])
})

test('the walk itself does not work: nothing of its list is done', async t => {
  const h = await made(t); await h.think(walk('the glass mountain', ...POLES)); assert.deepEqual(h.s().carry, {}); const all = await says(h); assert(all[0]!.endsWith(REST.left), all[0])
})

test('a voice on the way ends the row, and his next thought hears it', async t => {
  const h = await made(t); let done = false; h.w.on('change', () => { if (!done && h.s().carry.vine) { done = true; h.w.hear('Hello, are you there?', 'Ann') } })
  await h.think(walk('poles and vines', ...POLES), walk('stream', { act: 'drink' })); assert(done); assert.equal(did(h).at(-1)!.result, STOPPED)
  const all = await says(h); assert.equal(all[0]!.split(REST.stopped).length, 2); assert.equal(all[1], STOPPED); assert.match(JSON.stringify(lastOf(h)), /are you there\?/)
})

test('he falls asleep on the way: he looks again after the night before he does the rest', async t => {
  const h = await made(t, WORDS.with, 21), from = h.clock.now(); h.w.state.woke = from - 26 * HOUR; await h.think(walk('poles and vines', ...POLES))
  assert(h.s().events.some(e => e.at > from && /^(Fell asleep|Went to sleep)/.test(e.text))); assert(h.s().events.some(e => /^Woke up/.test(e.text))); assert(did(h).slice(-3).every(d => d.result === STOPPED), JSON.stringify(did(h).map(d => d.result))); assert(!h.s().built.some(b => b.what === 'beams'))
})

test('the program ends in the middle: nothing is done twice, and he hears that he did not get to the rest', async t => {
  const h = await made(t), at = h.memory.dir; let half = false; h.w.on('change', () => { half ||= !!h.s().carry.vine })
  void h.mind.ends() // the first mind is over
  const sent: Anthropic.MessageCreateParamsNonStreaming[] = [], client = { messages: { create: async (p: Anthropic.MessageCreateParamsNonStreaming) => { sent.push(structuredClone(p)); const go = sent.length === 1; return { content: go ? [{ type: 'tool_use', id: 'c1', name: 'walk_to', input: walk('poles and vines', ...POLES)[1] }] : [{ type: 'text', text: 'Hm.' }], stop_reason: go ? 'tool_use' : 'end_turn', usage: { input_tokens: 100, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null } } as unknown as Anthropic.Message } } }
  const mind = (w: World) => new Mind({ world: w, client, purse: new Purse(at, 1e6, h.clock.now), see: async () => Buffer.from('x'), name: 'K\u00e5re', model: 'claude-haiku-5-5', gap: 0, memory: new Memory(at), journal: new Journal(at), long: false })
  const one = mind(h.w); void one.think().catch(() => {}); await h.clock.run(h.clock.now() + 3 * HOUR, () => half); assert(half); void one.ends()
  const save = World.prototype.save; save.call(h.w); h.w.stop(); const w = new World(at, h.clock.now, h.clock); t.after(() => w.stop()); w.mortal = false; await h.clock.run(h.clock.now() + HOUR / 2)
  const two = mind(w); let over = false; void two.think().finally(() => { over = true }); await h.clock.run(h.clock.now() + 3 * HOUR, () => over); assert(over); assert.equal(sent.length, 2)
  const count = (k: 'vine' | 'pole') => (w.state.carry[k]?.n ?? 0) + w.state.heaps.reduce((n, o) => n + (o.has[k]?.n ?? 0), 0)
  assert.deepEqual([w.state.carry.vine?.n, w.state.carry.pole?.n, count('vine'), count('pole')], [2, 2, 4, 6])
  const all = (sent[1]!.messages.at(-1)!.content as Anthropic.ContentBlockParam[]).flatMap(b => (b.type === 'tool_result' ? [String(b.content)] : [])); assert.equal(all.length, 1); assert(all[0]!.endsWith(REST.open), all[0]); assert.match(all[0]!, /You took up 2 vines/)
})

test('an empty list is only a walk, and two walks with a list each get their own answer', async t => {
  const h = await made(t); await h.think(walk('poles and vines')); assert.equal(did(h).length, 1); assert.doesNotMatch((await says(h))[0]!, /rest\./)
  await h.think(['walk_to', { in_your_head: '', target: 'poles and vines', then: [{ act: 'pick_up', what: 'poles', how_many: 1 }] }], ['walk_to', { in_your_head: '', target: 'house', then: [{ act: 'put_down', what: 'poles' }] }])
  const all = await says(h); assert.equal(all.length, 2); assert.match(all[0]!, /You took up 1 pole/); assert.match(all[1]!, /You walked to the house\. .*lies on the ground/)
})

test('odd parts of a list harm nothing', async t => {
  assert.deepEqual(listIn('walk_to', { then: [null, 'x', {}, { act: '' }, { act: 'null' }, { act: 'drink', what: '' }] }).acts, [{ name: 'drink', input: {} }])
  for (const then of [undefined, null, {}, '', '[]', 'null', [null, {}, { act: '' }]]) assert.deepEqual(listIn('walk', { then }), { acts: [], more: false })
  // One act alone, or the list as text, is as good. What nobody can read is not lost in silence.
  for (const then of [{ act: 'drink' }, '[{"act":"drink"}]', '{"act":"drink"}']) assert.deepEqual(listIn('walk', { then }), { acts: [{ name: 'drink', input: {} }], more: false })
  for (const then of ['pick up poles', ['pick_up poles'], [{ what: 'poles' }]]) assert.deepEqual(listIn('walk', { then }), { acts: [], more: true })
  assert.deepEqual(listIn('say', { then: [{ act: 'drink' }] }).acts, [])
  assert.deepEqual(listIn('walk_to', { then: [{ act: 'put_down', what: 'poles', on: 'ground', how_many: '2' }, { act: 'eat', what: '1 fish', how_many: 1 }, { act: 'tie', what: 'poles', how_many: 2, with: 'null', on: 'none' }, { act: 'gather', what: 'nuts', how_many: 0 }] }).acts,
    [{ name: 'put_down', input: { what: 'poles', how_many: 2 } }, { name: 'eat', input: { what: '1 fish' } }, { name: 'try', input: { action: 'tie', things: ['2 poles'] } }, { name: 'gather', input: { what: 'nuts' } }])
  for (const odd of [{ act: 'walk_to' }, { act: 'pick_up' }, { act: 'fly', what: 'moon' }, { act: 'tie' }, { act: 'put_down', what: 'gold' }]) { const h = await made(t); await h.think(walk('posts', odd, { act: 'drink' })); const [one] = await says(h); assert(one!.endsWith(REST.left) && !/undefined|null/.test(one!), one) }
  const long = Array.from({ length: 40 }, () => ({ act: 'look_at', what: 'posts' })), h = await made(t); await h.think(walk('posts', ...long)); assert(did(h).length < 20); const [one] = await says(h); assert(/did not get to the rest\.$|did not do the rest\.( Something came between\.)?$/.test(one!), one)
})

test('without "rows" nobody reads a list', async t => { const h = await made(t, WORDS.without); assert(!JSON.stringify(h.asked.tools).includes('"then"')); await h.think(walk('poles and vines', ...POLES)); assert.equal(did(h).length, 1) })
