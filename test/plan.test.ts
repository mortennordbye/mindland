/** The model of the night thinks with him at the moments that count, and his plan stays with him. */
import { thing } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { APIConnectionTimeoutError } from '@anthropic-ai/sdk'
import type Anthropic from '@anthropic-ai/sdk'
import { counted, priceOf, Purse, worst } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { stepsIn } from '../src/server/long.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind, type Client, type Options } from '../src/server/mind.ts'
import { Wishes } from '../src/server/wishes.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, MINUTE, until } from '../src/shared/clock.ts'

const DAYS = 'claude-haiku-5-5', NIGHTS = 'claude-sonnet-5-6'
const call = (name: string, input: object, id = name) => ({ type: 'tool_use', id, name, input }), says = (text: string) => ({ type: 'text', text })
const think = (signature: string) => ({ type: 'thinking', thinking: 'hm', signature })
type Reply = { content?: object[]; stop_reason?: string; usage?: object; error?: Error }
const usage = { input_tokens: 100, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null }
const NOON = Date.UTC(2027, 3, 1), START = NOON + until(7, NOON)

/** A life in which he wakes at seven after a night, with a body that is well. go() moves the clock. */
function life(t: TestContext, o: Partial<Options> = {}, slept = 7) {
  const log = console.error; console.error = () => {}; t.after(() => { console.error = log })
  const dir = mkdtempSync(join(tmpdir(), 'ai-plan-')), sent: Anthropic.MessageCreateParamsNonStreaming[] = [], replies: Reply[] = []
  let at = START
  const client: Client = { messages: { async create(p) {
    sent.push(structuredClone(p))
    const r = replies.shift() ?? {}
    if (r.error) throw r.error
    const content = r.content ?? [says('Hm.')]
    return { stop_reason: content.some(b => 'name' in b) ? 'tool_use' : 'end_turn', usage, ...r, content } as unknown as Anthropic.Message
  } } }
  const well = (w: World) => { const now = at; Object.assign(w.state.body, { at: now, food: 90, water: 90, warm: 80, health: 100, calm: 80, company: 80, purpose: 80, sick: 0, fear: 0 }); Object.assign(w.state, { drank: now, relieved: now, washed: now, waits: null }); w.state.activity = { kind: 'idle' } }
  const start = (limit = 1) => {
    const world = new World(dir, () => at), purse = new Purse(dir, limit, () => at), memory = new Memory(dir), journal = new Journal(dir)
    world.mortal = false; t.after(() => world.stop())
    if (!world.state.lastThought) { world.state.born = START - 3 * DAY; world.state.events = []; night(world, START, slept) }
    well(world)
    return { world, purse, memory, journal, mind: new Mind({ world, client, purse, see: async () => Buffer.from('x'), name: 'Test', model: DAYS, dreams: NIGHTS, gap: 0, memory, journal, ...o }) }
  }
  const night = (w: World, end: number, hours: number) => { w.state.events.push({ at: end - hours * HOUR, text: 'Went to sleep' }, { at: end, text: 'Woke up' }); w.state.woke = end }
  let l = start()
  return {
    get l() { return l }, dir, sent, replies, night: (hours = 7) => night(l.world, at, hours), again: (limit?: number) => { l.world.save(); l.world.stop(); l = start(limit) },
    go: (hours: number) => { at += hours * HOUR }, models: () => sent.map(p => (p.model === NIGHTS ? 'N' : 'D')).join(''),
    think: async (...r: Reply[]) => { replies.push(...r); well(l.world); await l.mind.think(); return l.journal.steps.findLast(s => s.kind === 'thought')! },
  }
}
const wordsOf = (p: Anthropic.MessageCreateParamsNonStreaming) => (p.messages.at(-1)!.content as Anthropic.ContentBlockParam[]).flatMap(b => (b.type === 'text' ? [b.text] : [])).join('\n')
const FAILS: Reply = { content: [call('walk_to', { in_your_head: 'There?', target: 'moon' })] }

test('the first thought after a whole night goes to the model of the night, once, and the day goes on in the same conversation', async t => {
  const a = life(t), first = await a.think({ content: [think('night'), says('A roof first.'), call('talk_to_yourself', { words: 'Poles.' })], usage: { ...usage, output_tokens: 9000, output_tokens_details: { thinking_tokens: 8000 } } })
  assert.deepEqual([first.model, first.long, first.first], [NIGHTS, 'morning', true])
  const [m] = a.sent; assert.deepEqual([m!.output_config, m!.max_tokens > 8000, m!.thinking, m!.tool_choice], [{ effort: 'medium' }, true, { type: 'adaptive', display: 'summarized' }, undefined])
  assert.doesNotMatch(JSON.stringify(m), /cache_control/, 'nobody reads that cache, so it is not paid for')
  assert(Math.abs(a.l.purse.today - priceOf(NIGHTS, { ...usage, output_tokens: 9000 } as unknown as Anthropic.Usage)) < 1e-9, 'it is paid once')
  a.go(0.1); await a.think(); a.go(0.1); await a.think()
  assert.equal(a.models(), 'NDD')
  const [, d, e] = a.sent
  assert.equal(d!.messages.length, 3, 'its long thinking does not make the conversation too long')
  assert.deepEqual(d!.messages[0], m!.messages[0]); assert.deepEqual((d!.messages[1]!.content as object[])[0], think('night'), 'the block goes back as it came. The API leaves out what the other model cannot read')
  assert.deepEqual([d!.tools, (d!.system as Anthropic.TextBlockParam[])[0]!.text], [m!.tools, (m!.system as Anthropic.TextBlockParam[])[0]!.text]); assert(d!.cache_control)
  assert.deepEqual(e!.messages.slice(0, 3), d!.messages)
  a.go(DAY / HOUR - 0.2); a.night(); assert.equal((await a.think()).long, 'morning', 'the next morning again')
})

test('no long thought after a short night, without a model of the night, when it is off, or with little money', async t => {
  const of = async (o: Partial<Options>, slept?: number, paid = 0) => { const a = life(t, o, slept); a.l.purse.pay(paid); return (await a.think()).long }
  assert.equal(await of({}), 'morning')
  assert.equal(await of({}, 2), undefined)
  assert.equal(await of({ dreams: undefined }), undefined); assert.equal(await of({ dreams: DAYS }), undefined); assert.equal(await of({ long: false }), undefined)
  assert.equal(await of({ long: () => false }), undefined); assert.equal(await of({}, 7, 0.8), undefined)
  let most = 0; await of({ long: usd => { most = usd; return true } })
  assert(most > 0.12 && most < 0.2, `${most}`)
})

test('tries in a row that did not work bring it too, in the middle of the conversation, at most three times a day and never close together', async t => {
  const a = life(t); await a.think()
  for (let i = 0; i < 3; i++) { a.go(0.1); await a.think({ content: [think(`day${i}`), call('walk_to', { in_your_head: 'There?', target: 'moon' }, `w${i}`)] }) }
  a.go(0.1); assert.equal((await a.think()).model, DAYS, 'the morning is only some minutes ago')
  a.go(2); const s = await a.think({ content: [think('stuck'), says('Not there.')] })
  assert.deepEqual([s.model, s.long, s.first], [NIGHTS, 'stuck', false])
  const big = a.sent.at(-1)!, before = a.sent.at(-2)!
  assert.deepEqual(big.messages.slice(0, before.messages.length), before.messages, 'the same conversation'); assert.match(JSON.stringify(big.messages), /"day2"/); assert.deepEqual(big.tools, before.tools)
  a.go(0.1); await a.think(); assert.deepEqual(a.sent.at(-1)!.messages.slice(0, big.messages.length), big.messages); assert.match(JSON.stringify(a.sent.at(-1)), /"stuck"/)
  let long = 1
  for (let n = 0; n < 4; n++) { for (let i = 0; i < 3; i++) { a.go(0.1); await a.think(FAILS) } a.go(2); if ((await a.think()).long) long++ }
  assert.equal(long, 3); assert.equal(a.models().replaceAll('D', ''), 'NNNN')
})

test('only when he is stuck: none in the morning or after quiet hours, one after three tries in vain, two a day at most, and its words stay after a restart', async t => {
  const o = { mornings: false }, a = life(t, o), vain = async () => { for (let i = 0; i < 3; i++) { a.go(0.1); assert.equal((await a.think(FAILS)).long, undefined) } a.go(2) }
  assert.equal((await a.think()).long, undefined); a.go(5); assert.equal((await a.think()).long, undefined, 'four quiet hours are no reason')
  await vain(); const s = await a.think({ content: [think('stuck'), says('Hm.'), call('talk_to_yourself', { in_your_head: 'The ground here is empty. I look at the stream.', words: 'On.' }), call('feel', { in_your_head: 'Better.', feeling: 'calm', why: 'the stream' })] })
  assert.deepEqual([s.model, s.long, s.first], [NIGHTS, 'stuck', false])
  const kept = () => a.l.memory.moments.filter(m => m.text.startsWith('You thought: ')); assert.deepEqual(kept().map(m => [m.text, Math.round(m.strength * 10), m.kind]), [['You thought: The ground here is empty. I look at the stream.', 5, 'happened']])
  a.again(); assert.equal(kept().length, 1); assert.equal((await a.think()).long, undefined)
  await vain(); const moon = { content: [call('walk_to', { in_your_head: 'x'.repeat(900), target: 'moon' })] }; assert.equal((await a.think(moon)).long, 'stuck'); assert.equal(kept().length, 2); assert(kept()[1]!.text.length < 620); assert(kept()[1]!.but, 'what came of it stands with it')
  await vain(); assert.equal((await a.think()).long, undefined, 'two a day'); assert.equal(a.models().replaceAll('D', ''), 'NN')
  a.go(24); assert.equal((await a.think()).long, 'stuck', 'the next day again')
})

test('stuck and without money, or when the answer is no use, the small model thinks and nothing is kept', async t => {
  for (const [paid, bad] of [[0.8, []], [0, [{ error: new Error('down') }]], [0, [{ content: [call('say', { in_your_head: 'x', words: 'x' })], stop_reason: 'max_tokens' }]]] as [number, Reply[]][]) {
    const a = life(t, { mornings: false }); for (let i = 0; i < 3; i++) { await a.think(FAILS); a.go(0.1) }
    a.l.purse.pay(paid); const s = await a.think(...bad, { content: [says('Hm.')] }); assert.deepEqual([s.model, s.long], [DAYS, undefined]); assert(!a.l.memory.moments.some(m => m.text.startsWith('You thought: ')))
  }
  const a = life(t); a.go(2); for (let i = 0; i < 4; i++) { await a.think(FAILS); a.go(2.1) } assert.match(a.models(), /N/); assert(!a.l.memory.moments.some(m => m.text.startsWith('You thought: ')), 'with "on" it is as before')
})

test('what he has begun stands in the first text and beside his plan, and not two times when he sees it', async t => {
  const a = life(t, { dreams: undefined }), s = a.l.world.state, all = () => wordsOf(a.sent.at(-1)!), many = () => all().split('The bed is only begun').length - 1
  const bed = thing(a.l.world, 'bed', { x: s.x + 30, z: s.z, turn: 0 }, {}, 0.1)
  await a.think({ content: [call('wish', { wish: 'A bed', steps: ['Ferns'] })] }); assert.match(all(), /What you have begun:\nThe bed is only begun\./)
  a.go(0.1); await a.think(); assert.equal(many(), 0); a.go(3); await a.think(); assert.match(all(), /not done: Ferns\nWhat you have begun:\nThe bed/)
  Object.assign(bed, { x: s.x + 1 }); a.go(3); await a.think({ usage: { ...usage, output_tokens: 7000 } }); a.go(0.1); await a.think()
  assert.equal(a.sent.at(-1)!.messages.length, 1); assert.equal(many(), 1); assert.doesNotMatch(all(), /What you have begun/)
})

test('what he made ends the row of tries, and a visitor is no moment for it', async t => {
  const a = life(t); await a.think(); a.go(2.1)
  thing(a.l.world, 'bed', { x: a.l.world.state.x + 1, z: a.l.world.state.z, turn: 0 }, {}, 0.5); a.l.world.settled = async () => {} // its hours take no time here
  for (const r of [FAILS, FAILS, { content: [call('go_on', { in_your_head: 'On.', thing: 'bed', hours: 0.25 })] }, FAILS, FAILS]) { a.go(0.1); await a.think(r) }
  assert.match(JSON.stringify(a.l.journal.steps.filter(s => s.did?.[0]?.name === 'go_on')), /"ok":true/); a.go(0.1); assert.equal((await a.think()).long, undefined)
  a.l.world.state.built = []
  a.go(0.1); await a.think(FAILS)
  a.l.world.hear('Hello', 'Ida'); assert.equal((await a.think()).long, undefined)
  a.go(0.1); assert.equal((await a.think()).long, 'stuck')
})

test('hours in which nothing stays bring it when his body is well, and work on something does not', async t => {
  const a = life(t); await a.think(); a.go(3.9); assert.equal((await a.think()).long, undefined)
  a.l.world.changed('Worked on the shelter'); a.go(3.9); assert.equal((await a.think()).long, undefined)
  a.go(0.2); a.l.world.state.body.sick = 1e15; a.replies.push({}); await a.l.mind.think(); assert.equal(a.models().at(-1), 'D', 'an ill body has other things to do')
  assert.equal((await a.think()).long, 'stuck')
  a.go(3); assert.equal((await a.think()).long, 'stuck'); a.go(1); assert.equal((await a.think()).long, undefined)
})

test('when it fails, is refused, is cut or says nothing, the model of the day thinks at once, and he is told all of it', async t => {
  for (const bad of [{ error: new Error('down') }, { content: [], stop_reason: 'refusal' }, { content: [call('say', { words: 'x' })], stop_reason: 'max_tokens' }, { content: [think('x')] }] as Reply[]) {
    const a = life(t); a.l.world.hear('Do you like rain?', 'Ida'); const s = await a.think(bad, { content: [says('Yes.')] })
    assert.equal(a.models(), 'ND'); assert.deepEqual([s.model, s.long, s.self], [DAYS, undefined, ['Yes.']])
    assert.deepEqual(a.sent[1]!.messages, a.sent[0]!.messages); assert.match(wordsOf(a.sent[1]!), /rain\?/); assert.equal(a.l.world.state.said, null)
    const no = a.l.journal.steps.find(s => s.kind === 'trouble')!
    assert.deepEqual([no.long, no.model], ['morning', NIGHTS])
    if (!bad.error) assert(a.l.purse.today > priceOf(NIGHTS, usage as unknown as Anthropic.Usage), 'an answer that is no use costs money too')
    a.go(0.1); await a.think(); assert.equal(a.models(), 'NDD'); assert.equal(a.sent[2]!.messages.length, 3)
  }
})

test('a restart gives no new long thoughts, and the limit of a day holds also when its line breaks', async t => {
  const a = life(t); await a.think(); a.again(); a.go(0.1); await a.think(); assert.equal(a.models(), 'ND')
  let paid = 0
  const body = a.sent[0]!, broken = counted({ messages: { create: async () => { throw new APIConnectionTimeoutError() } } }, { pay: usd => { paid += usd } })
  await assert.rejects(broken.messages.create(body))
  assert(paid > 0.12 && paid <= worst(body), `${paid}`)
  // Whatever he spent before, a long thought that costs all that it can stays under the limit.
  for (let spent = 0; spent < 1; spent += 0.05) { const b = life(t); b.l.purse.pay(spent); await b.think({ usage: { ...usage, input_tokens: 9000, output_tokens: 12_000 } }); assert(b.models() === 'D' || b.l.purse.today < 0.95, `${spent}`) }
})

const PLAN = ['Find where long straight poles grow', 'Cut four poles', 'Set them up in a corner of the wood']
test('he writes a plan with a wish, says what is done, and sees it at a start, again after some hours, and not at each thought', async t => {
  const a = life(t, { dreams: undefined })
  await a.think({ content: [call('wish', { wish: 'A house', steps: PLAN })] })
  a.go(0.1); await a.think({ content: [call('change_wish', { number: 1, done: [1] })] })
  assert.match(JSON.stringify(a.sent[1]!.messages.at(-1)), /You want this now\. It is wish 1\. You have a plan for it now, and it is what you work on\./)
  a.go(0.1); await a.think()
  assert.match(JSON.stringify(a.sent[2]!.messages.at(-1)), /You call this done: Find where long straight poles grow\. The first step that is not done: Cut four poles/)
  const TOLD = 'What you work on now is wish 1: A house\nYour plan for it:\n1. Find where long straight poles grow (done)\n2. Cut four poles\n3. Set them up in a corner of the wood\nThe first step that is not done: Cut four poles'
  for (let i = 0; i < 4; i++) { a.go(0.3); await a.think(); assert.doesNotMatch(wordsOf(a.sent.at(-1)!), /Your plan for it/) }
  a.go(2); await a.think(); assert(wordsOf(a.sent.at(-1)!).includes(TOLD)); assert(a.sent.at(-1)!.messages.length > 1)
  a.go(0.1); await a.think({ usage: { ...usage, output_tokens: 7000 } }); assert.doesNotMatch(wordsOf(a.sent.at(-1)!), /Your plan for it/)
  a.go(0.1); await a.think(); assert.equal(a.sent.at(-1)!.messages.length, 1); assert(wordsOf(a.sent.at(-1)!).includes(TOLD), 'a new conversation begins with it')
  a.go(0.1); a.again(); await a.think(); assert(a.sent.at(-1)!.messages.length > 1); assert.doesNotMatch(wordsOf(a.sent.at(-1)!), /Your plan for it/, 'a restart is nothing that happens to him')
  a.go(3); await a.think(); assert(wordsOf(a.sent.at(-1)!).includes(TOLD), 'and the plan is still there')
  a.go(0.1); await a.think({ content: [call('change_wish', { number: 1, end: 'came true' })] }); a.go(4); await a.think(); assert.doesNotMatch(wordsOf(a.sent.at(-1)!), /Your plan for it/)
  for (const p of a.sent) assert.doesNotMatch(wordsOf(p), /should|must|need to/i)
})

test('a thought that failed did not show him his plan', async t => {
  const a = life(t, { dreams: undefined }); await a.think({ content: [call('wish', { wish: 'A house', steps: PLAN })] }); a.go(3.1)
  await assert.rejects(a.think({ error: new Error('down') })); await a.think()
  assert.match(wordsOf(a.sent.at(-1)!), /Your plan for it/)
})

test('at most one plan is what he works on, at most eight steps, and the same step stays done', t => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-plan-')), w = new Wishes(dir), a = w.add('A house', '', 1, 0)!, b = w.add('A boat', '', 1, 0)!
  w.plan(a, [{ text: 'Poles' }, { text: 'Roof' }]); w.stepsDone(a, [1, 9]); w.plan(a, [{ text: 'poles.' }, { text: 'Beams' }, { text: 'Roof' }])
  assert.deepEqual(a.plan, [{ text: 'poles.', done: true }, { text: 'Beams' }, { text: 'Roof' }]); assert.equal(w.working, a)
  w.plan(b, Array.from({ length: 12 }, (_, i) => ({ text: `step ${i}` }))); assert.equal(b.plan!.length, 8); assert.equal(w.working, b); assert.equal(w.open.filter(o => o.works).length, 1)
  assert.match(w.say(a, 0), /with a plan that waits/); assert.doesNotMatch(w.say(b, 0), /plan/)
  w.workOn(a); assert.equal(new Wishes(dir).working!.text, 'A house'); w.end(a, 'done', 2); assert.equal(w.working, undefined); assert.equal(a.plan!.length, 3)
  w.plan(b, []); assert.equal(b.plan, undefined)
  // A life from before has wishes without a plan.
  writeFileSync(join(dir, 'wishes.json'), JSON.stringify({ next: 2, wishes: [{ id: 1, at: 1, text: 'Old', when: '', due: null, is: 'open', ended: null, met: 1 }] }))
  const old = new Wishes(dir); assert.equal(old.working, undefined); assert.doesNotMatch(old.say(old.open[0]!, 0), /plan/)
  assert.deepEqual(stepsIn('1. Poles (done)\n- Roof\n\n'), [{ text: 'Poles', done: true }, { text: 'Roof' }]); assert.equal(stepsIn([3]), undefined)
})

test('a plan that nobody can read changes nothing, and nothing is told that is not so', async t => {
  const a = life(t, { dreams: undefined }), results = () => (a.sent.at(-1)!.messages.at(-1)!.content as Anthropic.ContentBlockParam[]).flatMap(b => (b.type === 'tool_result' ? [String(b.content)] : []))
  await a.think({ content: [call('wish', { wish: 'A house', steps: 7 }, 'a'), call('wish', { wish: 'A boat' }, 'b'), call('change_wish', { number: 1, done: [1] }, 'c'), call('change_wish', { number: 1, work_on: true }, 'd'), call('change_wish', { number: 1, steps: ['Bark'] }, 'e'), call('change_wish', { number: 1, done: [4] }, 'f'), call('change_wish', { number: 1, steps: [] }, 'g')] }); a.go(0.1); await a.think()
  assert.deepEqual(results(), ['Nothing happened. It was not clear which steps.', 'You want this now. It is wish 1.', 'You have no plan for this wish.', 'You have no plan for this wish.', 'You have a plan for it now, and it is what you work on.', 'That step was done already, or it is not in your plan. The first step that is not done: Bark', 'You have no plan for it any more.'])
  assert.deepEqual(a.l.memory.wishes.open.map(w => w.text), ['A boat'])
})

test('the night sees his plan and can change it, or make one for a new wish', async t => {
  const a = life(t), { memory, world, journal } = a.l, step = (step: string, done = false) => ({ step, done })
  const house = memory.wishes.add('A house', '', START, world.state.born)!; memory.wishes.plan(house, PLAN.map(text => ({ text })))
  await a.think()
  const dream = async (wishes: object[]) => { a.go(14); a.replies.push({ content: [says(JSON.stringify({ dream: 'Water.', stays: [], i_am: 'I build.', wishes, no_longer_true: [] }))] }); const now = world.now(); world.state.activity = { kind: 'sleep', start: now, until: now + 7 * HOUR } as typeof world.state.activity; await a.l.mind.dream(); a.go(10); return a.sent.at(-1)! }
  const asked = await dream([{ number: 1, wish: 'A house', is: 'changed', steps: [step(PLAN[0]!, true), step('Bend young trees')], work_on: false }])
  assert.match(String(asked.messages[0]!.content), /What you work on now is wish 1: A house\nYour plan for it:\n1\. Find/)
  assert.deepEqual([house.text, house.plan, house.works], ['A house', [{ text: PLAN[0], done: true }, { text: 'Bend young trees' }], true]); assert.match(journal.steps.at(-1)!.wishes![0]!, /^A plan for "A house": Find .*\(done\); Bend young trees$/)
  await dream([{ number: 0, wish: 'A boat', is: 'new', steps: [step('Bark')], work_on: true }])
  assert.equal(memory.wishes.working!.text, 'A boat'); assert.equal(house.works, undefined)
  a.night(8); await a.think(); assert.match(wordsOf(a.sent.at(-1)!), /What you work on now is wish 2: A boat/)
  await dream([{ number: 2, wish: 'A boat', is: 'let go', steps: [step('Bark')], work_on: true }]); assert.equal(memory.wishes.working, undefined)
  assert(JSON.parse(readFileSync(join(a.dir, 'wishes.json'), 'utf8')).wishes.length === 2)
})
