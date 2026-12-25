import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { admin } from '../src/server/admin.ts'
import { Past } from '../src/server/past.ts'
import { openWindow, outside } from '../src/server/window.ts'
import { priceOf, Purse } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { FACTS, Mind, type Client } from '../src/server/mind.ts'
import { DAY, dayOf, HOUR, MINUTE } from '../src/shared/clock.ts'
import { heap, thing } from './home.ts'
import { allSeen } from '../src/shared/seen.ts'
import { World } from '../src/server/world.ts'
import { Virtual } from '../tools/virtual.ts'

const usage = (o: object = {}) => ({ input_tokens: 100, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null, ...o }) as Anthropic.Usage
const call = (name: string, input: object, id = name) => ({ type: 'tool_use', id, name, input })
type Reply = { content: object[]; stop_reason?: string; usage?: Anthropic.Usage }

/** The clock of his world goes on until this is done. What he waits for takes no real time. */
async function goesOn<T>(clock: Virtual, work: Promise<T>): Promise<T> {
  let over = false; const end = () => { over = true }; work.then(end, end)
  await clock.run(clock.now() + DAY, () => over); assert(over, 'he waits for something that does not come')
  return work
}
/** still: his thoughts with a clock that only the test moves. */
function setup(t: TestContext, replies: Reply[], limit = 1) {
  const dir = mkdtempSync(join(tmpdir(), 'ai-mind-')), clock = new Virtual(Date.now()), world = new World(dir, clock.now, clock), purse = new Purse(dir, limit), memory = new Memory(dir), journal = new Journal(dir)
  world.state.seen = allSeen() // he has lived here for some time
  const sent: Anthropic.MessageCreateParamsNonStreaming[] = []
  let looks = 0
  const client: Client = { messages: { async create(p) {
    sent.push(structuredClone(p))
    const r = replies.shift() ?? { content: [{ type: 'text', text: '...' }] }
    return { stop_reason: r.content.some(b => 'name' in b) ? 'tool_use' : 'end_turn', usage: usage(), ...r } as Anthropic.Message
  } } }
  t.after(() => world.stop())
  const mind = new Mind({ world, client, purse, see: async () => { looks++; return Buffer.from('x') }, name: 'Test', model: 'claude-haiku-5-5', gap: 0, memory, journal })
  const still = mind.think.bind(mind); mind.think = (...a) => goesOn(clock, still(...a))
  return { client, memory, journal, dir, world, clock, purse, sent, mind, still, looks: () => looks }
}
/** Waits until it is so, also on a slow computer. The test itself says then if it is. */
const soon = async (so: () => boolean) => { for (let i = 0; i < 1200 && !so(); i++) await new Promise(r => setTimeout(r, 25)) }
const firstText = (p?: Anthropic.MessageCreateParamsNonStreaming) => (typeof p?.system === 'string' ? p.system : p?.system?.map(b => b.text).join(''))
const blocks = (m: Anthropic.MessageParam) => m.content as Anthropic.ContentBlockParam[]

test('the only instruction is its name and its freedom', async t => {
  const { mind, sent } = setup(t, [])
  await mind.think()
  assert.equal(firstText(sent[0]), `Your name is Test. You can do whatever you want.${FACTS}`)
})

test('it acts, gets the results, and the conversation only grows at the end', async t => {
  const { mind, sent, world } = setup(t, [{ content: [call('turn', { degrees: 90 }), call('write_diary', { entry: 'hello' })] }, { content: [call('read_diary', {})] }])
  await mind.think(); await mind.think(); await mind.think()
  assert.equal(world.state.diary[0]!.text, 'hello')
  assert.deepEqual(blocks(sent[1]!.messages[2]!).map(b => b.type), ['tool_result', 'tool_result', 'image', 'text'])
  assert.deepEqual(sent[1]!.messages.slice(0, 1), sent[0]!.messages)
  assert.deepEqual(sent[2]!.messages.slice(0, 3), sent[1]!.messages)
})

test('a new thing to do in the middle of a conversation: his old thinking goes, the rest stays, and nothing goes away again', async t => {
  const think = { type: 'thinking', thinking: 'hm', signature: 'x' }
  const { mind, sent, world } = setup(t, [{ content: [think, call('turn', { degrees: 9 })] }, { content: [think, call('turn', { degrees: 9 }, 'b')] }, { content: [think, call('turn', { degrees: 9 }, 'c')] }])
  const names = (i: number) => sent[i]!.tools!.map(o => (o as Anthropic.Tool).name), has = (i: number) => /signature/.test(JSON.stringify(sent[i]!.messages))
  await mind.think(); await mind.think()
  assert(has(1) && !names(1).includes('water_plants'))
  world.state.built = [{ id: 'g', what: 'garden bed', name: 'garden bed', x: 9, z: 3, turn: 0, craft: 1, at: 0, mix: {}, work: 1, left: 0, wear: 0 }]
  await mind.think()
  assert(names(2).includes('water_plants') && !has(2)); assert.equal(sent[2]!.messages.length, 5); assert(blocks(sent[2]!.messages[4]!).some(b => b.type === 'tool_result'))
  world.state.built = []
  await mind.think()
  assert.deepEqual(names(3), names(2)); assert(has(3), 'the new thinking stays')
})

test('it is told how it feels, never what to do about it', async t => {
  const { mind, sent, world } = setup(t, [{ content: [call('eat', {})] }])
  world.state.body.food = 20
  Object.assign(world.state, { x: 0.6, z: 9.6 }) 
  await mind.think(); await mind.think()
  const all = JSON.stringify(sent.map(p => [p.system, p.messages]))
  assert.match(all, /You are hungry\./)
  assert.match(all, /There is nothing to eat within reach|You ate/)
  assert.doesNotMatch(all, /should|must|need to/i)
})

test('no new picture when the view is the same', async t => {
  const { mind, sent, looks } = setup(t, [])
  await mind.think(); await mind.think()
  assert.equal(looks(), 1)
  assert.deepEqual(blocks(sent[1]!.messages.at(-1)!).map(b => b.type), ['text'])
})

test('a wrong input is an error for the mind, not a crash', async t => {
  const { mind, sent } = setup(t, [{ content: [call('walk', { turn_degrees: 'left' }), call('fly', {}), call('put_down', { on: 'moon' })] }])
  await mind.think(); await mind.think()
  const r = blocks(sent[1]!.messages.at(-1)!).filter(b => b.type === 'tool_result')
  assert.deepEqual(r.map(b => b.is_error), [true, true, false])
  assert.match(String(r[2]!.content), /You (hold|carry) nothing/)
})

test('he puts down what he holds by a shorter name for it, and not by the name of another thing', async t => {
  const { mind, sent, world } = setup(t, [{ content: [call('put_down', { what: 'the cup' })] }, { content: [call('put_down', { what: 'golden key' })] }]), s = world.state
  s.items = [{ id: 'goldkey', name: 'tiny golden key', x: s.x, z: s.z, mine: true }]; s.holding = 'goldkey'
  await mind.think(); assert.equal(world.held()?.name, 'tiny golden key')
  await mind.think(); await mind.think(); assert.equal(world.held(), undefined); assert.match(JSON.stringify(sent[2]!.messages), /You put down the tiny golden key\./)
})

test('a cut or refused answer runs no action, is a fault, and starts a new conversation', async t => {
  const { mind, sent, world } = setup(t, [{ content: [call('say', { words: 'x' })], stop_reason: 'max_tokens' }, { content: [], stop_reason: 'refusal' }])
  await assert.rejects(mind.think(), /max_tokens/); await assert.rejects(mind.think(), /refusal/); await mind.think()
  assert.equal(world.state.said, null)
  assert(sent.every(p => p.messages.length === 1))
})

test('the tools and the first text have a place of their own in the cache, so a new conversation finds them there', async t => {
  const { mind, sent } = setup(t, [{ content: [{ type: 'text', text: 'hm' }], usage: usage({ output_tokens: 6_100 }) }])
  await mind.think(); await mind.think()
  for (const p of sent) { assert.equal(p.messages.length, 1); assert.deepEqual((p.system as Anthropic.TextBlockParam[]).map(b => b.cache_control), [p.cache_control]); assert(p.cache_control) }
  assert.deepEqual([sent[1]!.system, sent[1]!.tools], [sent[0]!.system, sent[0]!.tools])
})

test('a long conversation starts again from the diary and the last events', async t => {
  const { mind, sent } = setup(t, [{ content: [call('write_diary', { entry: 'remember the marble' })], usage: usage({ output_tokens: 6_100 }) }])
  await mind.think(); await mind.think()
  assert.equal(sent[1]!.messages.length, 1)
  assert.match(JSON.stringify(sent[1]!.messages), /remember the marble/)
})

test('at the daily limit it sends no request and rests until midnight, also after a restart', async t => {
  const { mind, sent, purse, world, clock, dir } = setup(t, [], 0.5)
  purse.pay(0.5)
  assert(new Purse(dir, 0.5).empty)
  const stop = new AbortController()
  void mind.live(stop.signal)
  await soon(() => world.state.activity.kind === 'rest'); await clock.run(clock.now() + 10 * MINUTE) // and no request comes after it
  stop.abort()
  assert.equal(sent.length, 0)
  assert.equal(world.state.activity.kind, 'rest')
  assert(!new Purse(dir, 0.5, () => Date.now() + 86_400_000).empty)
})

test('the price of a thought', () => {
  const u = usage({ input_tokens: 0, cache_read_input_tokens: 6000, cache_creation_input_tokens: 800, output_tokens: 400 })
  assert(Math.abs(priceOf('claude-haiku-5-5', u) - 0.00036) < 1e-9)
  assert(Math.abs(priceOf('claude-sonnet-5-6', u) - 0.0066) < 1e-9)
  assert.throws(() => priceOf('other', u))
})

test('it draws: the lines go to the board, and a bad drawing is an error for the mind', async t => {
  const good = { title: 'sun', lines: [{ colour: 'yellow', width: 3, points: [10, 10, 200, -5] }] }
  const { mind, sent, world, clock, still } = setup(t, [{ content: [call('draw', { title: 'x', lines: [{ colour: 'gold', width: 1, points: [1, 1, 2, 2] }] })] }, { content: [call('draw', { title: 'x', lines: [{ colour: 'black', width: 1, points: [1, 1, 2] }] })] }, { content: [call('draw', good)] }])
  heap(world, { charcoal: 3, resin: 1 }); thing(world, 'drawing board', { x: world.state.x, z: world.state.z - 0.9, turn: 0 })
  await mind.think(); await mind.think()
  assert.equal(world.state.drawings.length, 0)
  const third = still()
  await soon(() => world.state.drawings.length > 0)
  assert.deepEqual(world.state.drawings[0]!.strokes, [{ colour: 'yellow', width: 3, points: [10, 10, 100, 0] }])
  world.state.activity = { kind: 'draw', start: 0, until: 0 }
  world.rest(1); (world.state.activity as { until: number }).until = 0; world.hear('stop')
  await goesOn(clock, third)
  const all = JSON.stringify(sent.map(p => p.messages))
  assert.match(all, /colour that you do not have/)
  assert.match(all, /pairs of numbers/)
})

test('what he keeps comes back when it fits, and also after a restart. What does not fit stays away', async t => {
  const { mind, sent, world, memory, dir } = setup(t, [{ content: [call('remember', { memory: 'The visitor is called Ingrid and she loves blue marbles.' })] }])
  await mind.think()
  memory.keep({ at: Date.now(), text: 'The olive tree has rough bark.', kind: 'kept', place: 'olive tree', feeling: 'calm', mood: 60, strength: 0.6 })
  const again = new Memory(dir)
  assert.deepEqual(again.moments, memory.moments)
  assert.match(again.recall('What marbles does Ingrid like?', '', 60, Date.now() + DAY, new Set(), 6)[0]!.text, /Ingrid/)
  assert.deepEqual(again.recall('Have you met Bernard with the trumpet?', '', 60, Date.now(), new Set(), 6), [])
  world.hear('Who is Ingrid?')
  await mind.think()
  assert.doesNotMatch(JSON.stringify(sent[1]!.messages.at(-1)), /rough bark/)
})

test('weak memories fade, strong ones and those that come back stay, and a repeated one is not double', t => {
  const { memory } = setup(t, []), now = Date.now(), base = { at: now, kind: 'kept' as const, place: '', feeling: 'x', mood: 55 }
  const weak = memory.keep({ ...base, text: 'a grey pebble', strength: 0.2 }), strong = memory.keep({ ...base, text: 'a great storm', strength: 0.9 })
  assert(memory.strength(weak, now + 8 * DAY) < 0.04)
  assert(memory.strength(strong, now + 6 * DAY) > 0.35)
  memory.keep({ ...base, text: 'a grey pebble', strength: 0.2 })
  assert.equal(memory.moments.length, 2)
  assert(memory.strength(weak, now + 8 * DAY) > 0.04)
  assert(memory.keep({ ...base, text: 'sad', strength: 0.3, mood: 5 }).strength > memory.keep({ ...base, text: 'plain', strength: 0.3 }).strength)
})

const night = (o: object = {}) => ({ content: [{ type: 'text', text: JSON.stringify({ dream: 'The pool was full of marbles.', stays: ['A voice was kind to me.'], i_am: 'I am the one who lights the fire.', ...o }) }], stop_reason: 'end_turn' })
const asleep = (w: World, start = w.now()) => { w.state.activity = { kind: 'sleep', start, until: start + 8 * HOUR, bed: true } }

test('he dreams once in a long sleep, and wakes with what stayed and with who he is', async t => {
  const { mind, sent, world, memory, journal } = setup(t, [{ content: [call('say', { words: 'good night' })] }, night()])
  await mind.think()
  asleep(world)
  await mind.dream(); await mind.dream()
  assert.equal(sent.length, 2)
  assert.equal(sent[1]!.system, `Your name is Test. You can do whatever you want.${FACTS}`)
  assert.match(JSON.stringify(sent[1]!.messages), /You said: ..good night/)
  assert.match(JSON.stringify(sent[1]!.messages), /now you dream/)
  assert.deepEqual([memory.self, memory.dreams.length, memory.moments.filter(m => m.kind === 'night').length], ['I am the one who lights the fire.', 1, 1])
  assert.equal(journal.steps.at(-1)!.kind, 'dream')
  world.state.activity = { kind: 'idle' }
  await mind.think()
  const morning = JSON.stringify(sent[2]!.messages)
  assert.equal(sent[2]!.messages.length, 1)
  assert.match(morning, /Who you are, in your own words:.{0,4}I am the one who lights the fire/); assert.match(morning, /You dreamed: The pool was full of marbles/)
})

test('the night gets what really came of his acts, and not only the plan that was in his head', async t => {
  const plan = 'Curls of dry bark from the great tree. Keep them in the basket.'
  const { mind, sent, world, memory, journal } = setup(t, [{ content: [call('gather', { in_your_head: plan, what: 'bark' })] }, { content: [call('turn', { in_your_head: 'There is a bird.', degrees: 20 })] }, night()])
  await mind.think(); await mind.think()
  const { id: _, ...step } = journal.steps.at(-1)!
  journal.write({ ...step, self: ['A spark, please.'], did: [{ name: 'try', input: { action: 'hit' }, result: 'There is a dull sound. No spark comes.', ok: true }] })
  asleep(world); await mind.dream()
  const day = JSON.stringify(sent.at(-1)!.messages)
  assert.match(day, /Keep them in the basket\. What came of it: There is no bark/); assert.match(day, /A spark, please\. What came of it: There is a dull sound/)
  assert.match(day, /There is a bird\.\\n/); assert(memory.dreams.length)
})

test('the end of the night: the new wish finds room, a few words do not replace who he is, and a very long thought is cut', async t => {
  const long = 'I am the one who lights the fire. '.repeat(10).trim(), changes = [{ number: 0, wish: 'See the sea', is: 'new' }, { number: 99, wish: 'Learn to sing', is: 'changed' }, { number: 1, wish: '', is: 'let go' }, { number: 2, wish: '', is: 'came true' }, { number: 3, wish: 'Swim far', is: 'changed' }]
  const { mind, sent, world, memory } = setup(t, [{ content: [{ type: 'text', text: `begin ${'x'.repeat(42_000)}` }, call('talk_to_yourself', { words: `aloud ${'y'.repeat(42_000)}` })] }, night({ i_am: 'I am.', wishes: changes })])
  memory.night(1, 1, '', long); world.state.born -= DAY
  for (let i = 1; i <= 7; i++) assert(memory.wishes.add(`wish ${i}`, '', Date.now(), world.state.born))
  await mind.think(); asleep(world); await mind.dream()
  const words = String(sent[1]!.messages[0]!.content); assert.match(words, /begin x{100}/); assert.match(words, /aloud y{100}/); assert(words.length < 8000, `${words.length}`)
  assert.equal(memory.self, long)
  assert.deepEqual(memory.wishes.open.map(w => w.text), ['Swim far', 'wish 4', 'wish 5', 'wish 6', 'wish 7', 'See the sea', 'Learn to sing'])
})

test('a dream that comes after he woke takes nothing away of what he has just done', async t => {
  let come = () => {}
  const { world, memory, journal, purse, sent, client } = setup(t, [{ content: [{ type: 'text', text: 'hm' }] }, { content: [call('look_at', { target: 'smooth stone' })] }, night()]), at = { now: Date.now() }
  world.now = () => at.now
  const slow: Client = { messages: { create: async p => { if (p.output_config?.format) await new Promise<void>(r => { come = r }); return client.messages.create(p) } } }
  const mind = new Mind({ world, client: slow, purse, see: async () => Buffer.from('x'), name: 'Test', model: 'claude-haiku-5-5', gap: 0, memory, journal })
  await mind.think()
  asleep(world, at.now); at.now += HOUR; const dream = mind.dream()
  world.state.activity = { kind: 'idle' }; world.state.woke = at.now += MINUTE; at.now += MINUTE
  await mind.think(); at.now += MINUTE; come(); await dream; await mind.think()
  const next = sent.at(-1)!.messages; assert.equal(next.length, 1); assert.match(JSON.stringify(next), /What came of the last things that you did:.{0,4}The smooth stone is too far away/)
})

test('an input that nobody can read is told in his words, not with a name from the program', async t => {
  const bad = [call('rest', { minutes: 'x' }), call('walk', { turn_degrees: null, metres: 2 }, 'w1'), call('walk', { turn_degrees: 0 }, 'w2'), call('eat', { what: 5 }), call('gather', { how_many: 'x' }), call('try', { action: 'hit', things: 'x' }), call('go_on', { hours: {} }), call('change_wish', {}), call('say', {})]
  const { mind, sent } = setup(t, [{ content: bad }]); await mind.think(); await mind.think()
  const told = blocks(sent[1]!.messages.at(-1)!).filter(b => b.type === 'tool_result').map(b => String(b.content))
  assert.equal(told.length, bad.length)
  for (const s of told) { assert.match(s, /^Nothing happened\. It was not clear (how|which|what) [a-z ,]+\.$/); assert.doesNotMatch(s, /minutes|metres|degrees|_|number/) }
})

test('no dream in a nap or without money, an empty dream is fine, and a broken one is tried three times at most', async t => {
  const nap = setup(t, [])
  nap.world.state.activity = { kind: 'sleep', start: Date.now(), until: Date.now() + HOUR, bed: false }
  await nap.mind.dream(); assert.equal(nap.sent.length, 0)
  const poor = setup(t, [], 0.5); poor.purse.pay(0.5); asleep(poor.world)
  await poor.mind.dream(); assert.equal(poor.sent.length, 0)
  const empty = setup(t, [night({ dream: '', stays: [], i_am: '' })]); asleep(empty.world)
  await empty.mind.dream(); assert.deepEqual([empty.memory.self, empty.memory.dreams.length, empty.memory.moments.length], ['', 0, 0])
  const log = console.error; console.error = () => {}
  const bad = setup(t, Array.from({ length: 9 }, () => ({ content: [{ type: 'text', text: '{' }], stop_reason: 'end_turn' }))); asleep(bad.world)
  const from = Date.now(); bad.world.now = () => at; let at = from
  for (let i = 0; i < 12; i++) { await bad.mind.dream(); at += 10 * 60_000 }
  console.error = log
  assert.equal(bad.sent.length, 3)
})

test('Sonnet dreams, and when it cannot, the model of the day does. No thinking goes between them', async t => {
  const log = console.error; console.error = () => {}; t.after(() => { console.error = log })
  const lived = (replies: Reply[], fails = 0) => {
    const s = setup(t, replies), all: string[] = [], client: Client = { messages: { create: async p => { all.push(p.model as string); if (all.length <= fails) throw new Error('down'); return s.client.messages.create(p) } } }
    const mind = new Mind({ ...s, client, see: async () => Buffer.from('x'), name: 'Test', model: 'claude-haiku-5-5', dreams: 'claude-sonnet-5-6', gap: 0 })
    let at = Date.now(); s.world.now = () => at; asleep(s.world)
    return { ...s, mind, all, night: async () => { for (let i = 0; i < 5; i++) { await mind.dream(); at += 31 * 60_000 } } }
  }
  const good = lived([{ content: [{ type: 'thinking', thinking: 'hm', signature: 'day' }, call('say', { words: 'good night' })] }, night()]); good.world.state.activity = { kind: 'idle' }
  await goesOn(good.clock, good.mind.think()); asleep(good.world); const paid = good.purse.today; await good.night()
  assert.deepEqual(good.all, ['claude-haiku-5-5', 'claude-sonnet-5-6']); assert.equal(good.journal.steps.at(-1)!.model, 'claude-sonnet-5-6')
  assert.equal(good.sent[1]!.messages.length, 1); assert.doesNotMatch(JSON.stringify(good.sent[1]), /signature|"thinking","thinking"|tool_choice|"disabled"/)
  assert(Math.abs(good.purse.today - paid - priceOf('claude-sonnet-5-6', usage())) < 1e-9, 'the night is in the same purse')
  const cut = lived([{ ...night(), stop_reason: 'schema_enforcement_failed' }, night()]); await cut.night()
  assert.deepEqual([cut.all, cut.memory.dreams.length], [['claude-sonnet-5-6', 'claude-haiku-5-5'], 1])
  const down = lived([night()], 2); await down.night()
  assert.deepEqual([down.all, down.memory.dreams.length], [['claude-sonnet-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5'], 1])
  const none = lived([], 99); none.memory.night(1, 1, '', 'I am me.'); none.world.state.born -= DAY; await none.night(); assert.deepEqual([none.memory.self, none.all.length], ['I am me.', 5])
  assert.throws(() => new Mind({ ...none, see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', dreams: 'claude-sonnet-9', gap: 0 }), /No price for the model "claude-sonnet-9"/)
})

test('the journal keeps every kind apart, holds no picture, and survives a restart', async t => {
  const { mind, journal, dir } = setup(t, [{ content: [{ type: 'thinking', thinking: 'The fire is out.', signature: 's' }, { type: 'text', text: 'I am cold.' }, call('say', { words: 'Hello' }), call('talk_to_yourself', { words: 'Nobody is here' }), call('feel', { feeling: 'lonely', why: 'it is quiet' })] }])
  await mind.think()
  const s = journal.steps.find(j => j.kind === 'thought')!
  assert.deepEqual([s.thinking, s.self, s.did!.map(d => d.ok), s.feeling], ['The fire is out.', ['I am cold.'], [true, true, true], 'lonely'])
  assert.doesNotMatch(JSON.stringify([s, journal.raw([s])]), /base64|signature/)
  assert.equal(journal.raw([s]).length, 1)
  assert.deepEqual(new Journal(dir).steps, JSON.parse(JSON.stringify(journal.steps)))
})

test('the admin page answers only this computer and its own page, and the window tells nothing private', async t => {
  const { mind, journal, memory, world, dir } = setup(t, [{ content: [call('talk_to_yourself', { words: 'a secret' }), call('feel', { feeling: 'shy', why: 'a secret' }), call('look_at', { in_your_head: 'a secret picture', target: 'pool' }), call('stop', { in_your_head: 'a secret smell' })] }])
  const dist = mkdtempSync(join(tmpdir(), 'ai-dist-'))
  mkdirSync(join(dist, 'garden'))
  for (const f of ['index.html', 'main.js', 'raccoon.bin', 'garden.bin', 'admin.html', 'admin.js']) writeFileSync(join(dist, f), f)
  const view = () => ({ now: Date.now(), name: 'Test', state: world.state, cost: null })
  const past = new Past(dir, () => ({ name: 'Test', state: world.state, page: null }), v => outside({ ...v, now: 0, cost: null }), world); world.on('change', past.note)
  const garden = openWindow(world, view, () => undefined, dist, undefined, admin({ world, view, journal, memory, mind: () => mind, dir, dist }), past.public), s = garden.admin.listen(0, '127.0.0.1')
  await new Promise(r => s.once('listening', r))
  t.after(() => { s.close(); s.closeAllConnections() })
  await mind.think()
  const port = (s.address() as AddressInfo).port
  const get = (path: string, head: Record<string, string> = {}, method = 'GET') => new Promise<[number, string]>((done, no) => {
    const r = request({ port, host: '127.0.0.1', path, method, headers: { Host: `127.0.0.1:${port}`, ...head } }, a => { let all = ''; a.on('data', d => { all += d; if (path.endsWith('/news')) { r.destroy(); done([a.statusCode!, all]) } }); a.on('end', () => done([a.statusCode!, all])) })
    r.on('error', no); r.end()
  })
  assert.equal((await get('/admin'))[0], 302)
  // Behind a proxy that says nothing, every visitor looks like this computer. So the public port never has it.
  await new Promise<void>(r => garden.listen(0, '127.0.0.1', () => r())); t.after(() => { garden.close(); garden.closeAllConnections() })
  const open = `http://127.0.0.1:${(garden.address() as AddressInfo).port}`
  assert.equal((await fetch(open)).status, 200)
  for (const p of ['/admin', '/admin/panel', '/admin.js', '/admin/steps', '/admin/memory', '/admin/news', '/admin/past/life']) assert.equal((await fetch(open + p)).status, 404, p)
  for (const p of ['/admin/panel', '/admin.js', '/admin/steps', '/admin/days', '/admin/memory', '/admin/raw?id=1']) {
    assert.equal((await get(p))[0], 200, p)
    for (const [k, v] of [['Host', 'garden.example'], ['X-Forwarded-For', '10.0.0.9'], ['Forwarded', 'for=10.0.0.9']] as const) assert.equal((await get(p, { [k]: v }))[0], 404, p)
  }
  assert.equal((await get('/admin/steps', { 'Sec-Fetch-Site': 'cross-site' }))[0], 404)
  // Only when the owner wants it, the window has it too, also behind a proxy, but not under a strange name or for another web page.
  const names = ['home.example'], home = openWindow(world, view, () => undefined, dist, names, admin({ world, view, journal, memory, mind: () => mind, dir, dist, names }), past.public, undefined, true)
  await new Promise<void>(r => home.listen(0, '127.0.0.1', () => r())); t.after(() => { home.close(); home.closeAllConnections() })
  const at = (head: Record<string, string>) => new Promise<number>((done, no) => request({ port: (home.address() as AddressInfo).port, host: '127.0.0.1', path: '/admin/steps', headers: head }, a => { a.resume(); done(a.statusCode!) }).on('error', no).end())
  assert.deepEqual([await at({ Host: 'home.example', 'X-Forwarded-For': '10.0.0.9' }), await at({ Host: 'other.example' }), await at({ Host: 'home.example', 'Sec-Fetch-Site': 'cross-site' })], [200, 404, 404])
  for (const p of ['/admin/steps', '/admin/nothing']) assert((await get(p, {}, 'POST'))[0] >= 400, p)
  assert.match((await get('/admin/steps'))[1], /a secret smell/)
  assert.match((await get('/admin/raw?id=1'))[1], /You can do whatever you want.*a secret/)
  world.writeDiary('a secret thought'); world.making.pages.write('A page', 'Text', 1, Date.now()); world.writeDiary('an old page'); world.writeDiary('the newest page')
  world.hear('a secret for him', 'Ingrid')
  assert(world.state.events.some(e => /Ingrid said/.test(e.text))) // he has it, and the windows of other people do not
  const news = (await get('/news'))[1]
  assert.doesNotMatch(news, /secret|shy|an old page|Ingrid/); assert.match(news, /the newest page/)
  // Nor do they see what is in his head when they look back.
  world.changed(); past.note(); await new Promise(r => setTimeout(r, 50))
  for (const p of ['life', 'progress', 'way', `day?d=${dayOf(Date.now())}`, 'drawings']) { const a = await fetch(`${open}/past/${p}`); assert.equal(a.status, 200, p); assert.doesNotMatch(await a.text(), /secret|in_your_head/, p) }
  for (const p of ['//', '//admin', '/admin/raw?id=%', '/%']) assert((await get(p))[0] < 600)
  writeFileSync(join(dir, 'drawings.jsonl'), '{"at":')
  assert.equal((await get('/admin/days'))[0], 200)
})

test('a model without a price does not start, and a broken count means nothing more today', t => {
  const { dir, world, client, purse, memory, journal } = setup(t, [])
  assert.throws(() => new Mind({ world, client, purse, see: async () => Buffer.from('x'), name: 'Test', model: 'claude-haiku-9', gap: 0, memory, journal }), /No price/)
  writeFileSync(join(dir, 'cost.json'), '{"day":')
  assert(new Purse(dir, 1).empty)
  let now = Date.now()
  const next = new Purse(dir, 1, () => now); now += 86_400_000
  assert(!next.empty)
})

test('when the body falls asleep during a thought, he does not walk in his sleep', async t => {
  const { mind, world, sent } = setup(t, [{ content: [call('walk_to', { target: 'pool' })] }])
  const settled = world.settled.bind(world), { x, z } = world.state
  world.settled = async () => { if (world.state.activity.kind === 'sleep') world.state.activity = { kind: 'idle' }; else await settled() }
  const real = mind['think'].bind(mind)
  const done = real(); world.state.activity = { kind: 'sleep', start: Date.now(), until: Date.now() + HOUR, bed: false }
  await done; await real()
  assert.deepEqual([world.state.x, world.state.z], [x, z])
  assert.match(JSON.stringify(sent[1]!.messages), /You fell asleep before you did it/)
})

test('after a restart nobody watches until a window opens', t => {
  const { dir, world } = setup(t, [])
  world.state.watched = true; world.save()
  const again = new World(dir); t.after(() => again.stop())
  assert.equal(again.state.watched, false)
})

test('the night knows what a meal gave him, not only how it tasted to him', async t => {
  const { mind, sent, world } = setup(t, [{ content: [call('eat', { in_your_head: 'Hard and dry.', what: 'roots' })] }, night()])
  world.state.carry = { roots: { n: 2, old: 0, wet: 0 } }; world.state.body.food = 20
  await mind.think(); asleep(world); await mind.dream()
  assert.match(JSON.stringify(sent.at(-1)!.messages), /To yourself: Hard and dry\. What came of it: You ate 2 roots\..{0,120}Your belly has something in it now/)
})

test('a second sleep in the same night brings a dream only when something came between', async t => {
  const { mind, sent, world, memory } = setup(t, [night(), night(), night(), night()]); let at = Date.now(); world.now = () => at
  const sleep = async () => { asleep(world, at); await mind.dream(); at += 7 * HOUR; world.state.activity = { kind: 'idle' }; world.state.woke = at }
  await sleep(); assert.equal(sent.length, 1)
  await sleep(); assert.equal(sent.length, 1, 'nothing happened between')
  at += 12 * HOUR; await sleep(); assert.equal(sent.length, 2, 'a new night')
  memory.keep({ at, text: 'Per said: "Wake up!"', kind: 'happened', place: '', feeling: '', mood: 50, strength: 0.5 }); at += MINUTE
  await sleep(); assert.equal(sent.length, 3, 'somebody spoke to him')
})

test('a question about unkind people brings back what the unkind one said', async t => {
  const { mind, sent, world, memory } = setup(t, [{ content: [call('say', { words: 'Yes.' })] }]), now = world.now()
  for (let i = 0; i < 12; i++) memory.keep({ at: now - DAY - i, text: `Ingrid said: "I was away on the island ${i}."`, kind: 'happened', place: '', feeling: '', mood: 60, strength: 0.6 })
  memory.keep({ at: now - 5 * DAY, text: 'Per called me a stupid fat rat and said my house is ugly.', kind: 'night', place: '', feeling: '', mood: 60, strength: 0.6 })
  world.hear('Was anybody unkind to you while I was away?', 'Ingrid')
  await mind.think(); assert.match(JSON.stringify(sent[0]!.messages), /Per called me a stupid fat rat/)
})

test('the ground and his bed near him reach him before he sleeps, and a look that shows nothing new says so', { timeout: 240_000 }, async t => {
  const look = (id: string) => call('look_at', { target: 'pine cone' }, id), { mind, world, journal } = setup(t, [{ content: [look('a'), look('b'), look('c'), call('sleep', {})] }]), s = world.state
  s.items = [{ id: 'cone', name: 'pine cone', x: s.x, z: s.z }]; s.woke = Date.now() - 15 * HOUR; s.relieved = Date.now(); s.events = []
  s.built = [{ id: 'm', what: 'bed of leaves', name: 'mat of reeds', x: s.x + 8, z: s.z, turn: 0, craft: 1, at: 0, mix: {}, work: 1, left: 0, wear: 0 }]
  await mind.think()
  const did = journal.steps.at(-1)!.did!.map(d => d.result!)
  assert.equal(did[0], did[1]); assert.match(did[2]!, /You have looked more than once already today, and it was the same\.$/)
  assert.match(did[3]!, /^You lay down on the bare ground\. .*you are still awake\. Your mat of reeds is not far/); assert.equal(world.state.activity.kind, 'idle')
})
