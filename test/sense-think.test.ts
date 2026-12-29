/** With "sense": what is now stands in each thought, a longer head, his last own words, a plan that goes on, and a night that sees the world. */
import { heap, shelter, spot, thing } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { APIConnectionTimeoutError } from '@anthropic-ai/sdk'
import type Anthropic from '@anthropic-ai/sdk'
import { ANSWER, counted, priceOf, Purse, sizeOf, worst } from '../src/server/cost.ts'
import { Journal, type Step } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind, type Client, type Options } from '../src/server/mind.ts'
import { toolsFor } from '../src/server/mind-tools.ts'
import type { Kept } from '../src/server/needs.ts'
import { presentOf } from '../src/server/present.ts'
import { lastWords } from '../src/server/talk.ts'
import { ended } from '../src/server/vain.ts'
import { kept, markEnds, openStep, Wishes, type Wish } from '../src/server/wishes.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { fill, form } from '../src/shared/craft.ts'
import { setGrow } from '../src/shared/grow.ts'
import { Virtual } from '../tools/virtual.ts'

const DAYS = 'claude-haiku-5-5', NIGHTS = 'claude-sonnet-5-6', NOON = Date.UTC(2027, 3, 1), START = NOON + until(10, NOON)
const call = (name: string, input: object, id = name) => ({ type: 'tool_use', id, name, input }), says = (text: string) => ({ type: 'text', text })
const usage = { input_tokens: 100, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null }
type Reply = { content?: object[]; stop_reason?: string; usage?: object; error?: Error }

function life(t: TestContext, o: Partial<Options> = {}, sense = true) {
  setGrow(['drive', 'needs', 'pace', ...(sense ? ['sense' as const] : [])])
  const log = console.error; console.error = () => {}
  const dir = mkdtempSync(join(tmpdir(), 'ai-sense-')), sent: Anthropic.MessageCreateParamsNonStreaming[] = [], replies: Reply[] = []
  let at = START
  const client: Client = { messages: { async create(p) {
    sent.push(structuredClone(p))
    const r = replies.shift() ?? {}
    if (r.error) throw r.error
    const content = r.content ?? [says('Hm.')]
    return { stop_reason: content.some(b => 'name' in b) ? 'tool_use' : 'end_turn', usage, ...r, content } as unknown as Anthropic.Message
  } } }
  const start = () => {
    const world = new World(dir, () => at), purse = new Purse(dir, 1, () => at), memory = new Memory(dir), journal = new Journal(dir)
    world.mortal = false
    if (!world.state.lastThought) Object.assign(world.state, { born: START - 3 * DAY, events: [], woke: START - 3 * HOUR })
    well(world)
    return { world, purse, memory, journal, mind: new Mind({ world, client, purse, see: async () => Buffer.from('x'), name: 'Test', model: DAYS, gap: 0, memory, journal, long: false, ...o }) }
  }
  const well = (w: World) => { const now = at; Object.assign(w.state.body, { at: now, food: 90, water: 90, warm: 80, health: 100, calm: 80, company: 80, purpose: 80, sick: 0, fear: 0 }); Object.assign(w.state, { drank: now, relieved: now, washed: now, waits: null }); if (w.state.activity.kind !== 'sleep') w.state.activity = { kind: 'idle' } }
  let l = start()
  t.after(() => { l.world.stop(); setGrow([]); console.error = log })
  return { get l() { return l }, dir, sent, replies, go: (hours: number) => { at += hours * HOUR }, now: () => at, again: () => { l.world.save(); l.world.stop(); l = start() }, think: async (...r: Reply[]) => { replies.push(...r); well(l.world); await l.mind.think() } }
}
const textOf = (p: Anthropic.MessageCreateParamsNonStreaming) => (p.messages.at(-1)!.content as Anthropic.ContentBlockParam[]).flatMap(b => (b.type === 'text' ? [b.text] : [])).join('\n')
const count = (text: string, part: string) => text.split(part).length - 1
const full = { usage: { ...usage, input_tokens: 30_000 } } // the conversation has become too long after this one

test('what is now stands first in two equal looks, once in each, and what was sent before stays byte for byte', async t => {
  const a = life(t); heap(a.l.world, { stone: 2 }); a.l.world.state.carry = { stick: { n: 3, old: 0, wet: 0 } }
  await a.think({ content: [{ type: 'thinking', thinking: 'hm', signature: 's' }, says('So.')] }); await a.think(); await a.think()
  const now = presentOf(a.l.world); assert(now.length > 0)
  for (const p of a.sent) { const x = textOf(p); assert(x.includes(`Now:\n${now.join('\n')}`), x); for (const l of now) assert.equal(count(x, l), 1, l); assert.doesNotMatch(x, /You hold nothing|^In your paws: /m) }
  for (const p of a.sent.slice(1)) assert(textOf(p).startsWith('Now:\n'))
  for (const [i, p] of a.sent.slice(1).entries()) { const was = a.sent[i]!; assert.deepEqual([p.system, p.tools, p.messages.slice(0, was.messages.length)], [was.system, was.tools, was.messages], 'the cache and his own thinking hold only when nothing before it is another') }
  assert.deepEqual(a.sent.map(p => [p.output_config, p.cache_control]), a.sent.map(() => [{ effort: 'medium' }, { type: 'ephemeral', ttl: '1h' }]))
  assert.match(JSON.stringify(a.sent[0]!.system), /Each one begins when the one before it is over, at the place where you are then\./)
})

test('without "sense" all of it is as before', async t => {
  const a = life(t, {}, false); await a.think(full); await a.think()
  assert.doesNotMatch(JSON.stringify(a.sent), /Your last words to yourself|Each one begins when/); assert.deepEqual(a.sent[0]!.output_config, { effort: 'low' })
})

test('his head holds more, and when it begins again his last own words go over', async t => {
  const a = life(t), act = { content: [says('The rack needs one more stick.'), call('talk_to_yourself', { words: 'First the grass for the bed, then home.' })] }
  await a.think({ usage: { ...usage, input_tokens: 5000 } }); await a.think({ ...act, usage: { ...usage, input_tokens: 20_000 } }); await a.think({ ...act, ...full })
  assert.deepEqual(a.sent.map(p => p.messages.length), [1, 3, 5])
  a.again(); a.go(1); await a.think({ error: new Error('down') }).catch(() => {}); await a.think()
  for (const p of a.sent.slice(-2)) { assert.equal(p.messages.length, 1); assert.match(textOf(p), /Your last words to yourself: "First the grass for the bed, then home\."/) }
  await a.think(); assert.doesNotMatch(textOf(a.sent.at(-1)!), /last words/)
  assert.equal(lastWords([{ role: 'assistant', content: [{ type: 'tool_use', id: 'a', name: 'say', input: { words: 'Aloud.' } }] }]), '')
})
test('not when they are old, and not after a sleep', async t => {
  const a = life(t), last = { content: [says('To the stream.')], usage: { ...usage, input_tokens: 40_000 } }
  await a.think(); await a.think(last); a.go(5); await a.think()
  assert.equal(a.sent.at(-1)!.messages.length, 1); assert.doesNotMatch(textOf(a.sent.at(-1)!), /last words/)
  const b = life(t); await b.think(); await b.think(last); b.go(1); b.l.world.state.slept = b.now(); b.l.world.state.woke = b.now(); await b.think()
  assert.doesNotMatch(textOf(b.sent.at(-1)!), /last words/)
})

const planOf = (a: ReturnType<typeof life>, steps: string[], at = START - DAY): Wish => { const { wishes } = a.l.memory, w = wishes.add('A good life here', '', at, START - 3 * DAY)!; wishes.plan(w, steps.map(text => ({ text })), true, 0); w.moved = START; return w }
test('the step after "rest until the fever is gone" stands before him when he is well, and nobody calls the first one done', async t => {
  const a = life(t), w = planOf(a, ['Rest and drink until the fever is gone, and eat only what I know', 'Gather roots along the stream'])
  await a.think(); await a.think()
  assert.match(textOf(a.sent[0]!), /1\. Rest and drink until the fever is gone, and eat only what I know \(You are not ill now\)\n2\. Gather roots along the stream\nThe first step that is still open: Gather roots/)
  assert.match(textOf(a.sent[1]!), /The step that is open: Gather roots along the stream\./)
  assert.equal(w.plan![0]!.done, undefined)
  a.l.world.state.body.sick = START + 9 * HOUR; markEnds(w, a.l.world.state, START)
  assert.match(openStep(w)!.text, /^Rest/)
})
test('only these two kinds end by themselves, and in doubt a step stays open', t => {
  const a = life(t), s = a.l.world.state, rack = thing(a.l.world, 'drying rack', { x: s.x + 2, z: s.z, turn: 0 }), bed = thing(a.l.world, 'bed of leaves', { x: s.x - 2, z: s.z, turn: 0 }, { name: 'bed of long grass' }, 0.5)
  rack.at = START; const open = (text: string, at = START - DAY) => { const w = { id: 1, at, text: 'x', plan: [{ text }, { text: 'Sing' }] } as unknown as Wish; markEnds(w, s, START); return openStep(w)!.text !== 'Sing' }
  for (const [text, is] of [
    ['Finish the drying rack', false], ['Finish the rack with a long pole, bound with vine or long grass', false], ['Build a drying rack', false], ['Rest until I am well again', false], ['Let the fever pass', false],
    ['Build a second drying rack', true], ['Build a bigger rack', true], ['Finish the drying rack and hang the fish on it', true], ['Build a rack for the hedgehog', true], ['Finish the bed', true], ['Build a bed of ferns', true], ['Build a garden bed', true],
    ['When the fever is gone, gather wood', true], ['Rest until the fever is gone, then make a fire', true], ['Look for herbs against fever', true], ['Gather more than I need', true], ['Mend the drying rack', true], ['Make rope', true], ['Do not finish the rack', true],
  ] as const) assert.equal(open(text), is, text)
  assert.equal(open('Build a drying rack', START + HOUR), true, 'this rack is older than the wish'); rack.wear = 0.6; assert.equal(open('Finish the drying rack'), true, 'a rack with holes is not whole')
  assert(bed.left > 0)
})
test('beside a step for an unfinished thing stands what it still needs, and not twice when he hears it anyway', async t => {
  const a = life(t), s = a.l.world.state, w = planOf(a, ['Finish the bed'])
  thing(a.l.world, 'bed of leaves', { x: s.x + 40, z: s.z, turn: 0 }, { name: 'bed of long grass' }, 0.5); markEnds(w, s, START)
  assert.match(a.l.memory.wishes.sayShort(w, START)!, /The step that is open: Finish the bed\. .*bed of long grass.* half done\./)
  s.built = []; thing(a.l.world, 'bed of leaves', { x: s.x + 1.5, z: s.z, turn: 0 }, { name: 'bed of long grass' }, 0.5)
  await a.think(); await a.think(); for (const p of a.sent) assert.equal(count(textOf(p), 'half done'), 1, textOf(p))
})
test('what he found out keeps its subject', () => {
  setGrow(['drive', 'needs', 'pace', 'sense']); try {
    const long = `You tried to lay a mushroom on the branch. ${'It is round and smooth, and the wind takes it a little. '.repeat(4)}It lies in the air.`, t = kept(long)
    assert(t.startsWith('You tried to lay a mushroom on the branch. ') && t.endsWith('It lies in the air.') && t.length <= 220, t)
    const ws = new Wishes(mkdtempSync(join(tmpdir(), 'ai-sense-'))), w = ws.add('A roof', '', START, START)!
    ws.plan(w, [{ text: 'Try bark' }], true, 0); ws.worked(w, 0, 'It lies in the air.'); assert.doesNotMatch(ws.sayPlan(w) + ws.sayShort(w, 0), /in the air/)
    ws.worked(w, 0, long); assert.match(ws.sayPlan(w), /You tried to lay a mushroom/)
  } finally { setGrow([]) }
})

test('old memories come for a new thing or a voice, not in a thin moment, and none comes twice in a conversation', async t => {
  const a = life(t), { memory, world } = a.l, keep = (text: string) => memory.keep({ at: START - 2 * DAY, text, kind: 'happened', place: '', feeling: 'calm', mood: 55, strength: 0.8 })
  for (let i = 0; i < 9; i++) keep(`The clay at bank ${'abcdefghi'[i]} was grey and cold`)
  for (let i = 0; i < 9; i++) keep(`Stones ${'abcdefghi'[i]} are good to sit on`)
  const mind = (p: Anthropic.MessageCreateParamsNonStreaming) => textOf(p).split('This comes to your mind:\n')[1]?.split('\n').filter(l => /clay|Stones/.test(l)) ?? []
  await a.think({ content: [says('The clay is grey. The clay.')] }); await a.think({ content: [says('The clay, the clay.')] }); await a.think()
  assert(mind(a.sent[0]!).length > 0); assert.deepEqual([mind(a.sent[1]!), mind(a.sent[2]!)], [[], []])
  heap(world, { stone: 3 }); await a.think(); assert(mind(a.sent[3]!).some(l => /Stones/.test(l)), textOf(a.sent[3]!)); await a.think(); assert.deepEqual(mind(a.sent[4]!), [])
  world.hear('Do you know clay?', 'Ida'); await a.think(); assert(mind(a.sent[5]!).length > 0)
  const all = a.sent.flatMap(mind); assert.equal(new Set(all).size, all.length)
})

test('a lost thought counts as one with a little thinking, a lost dream or long thought as the longest answer', async () => {
  const cost = async (p: Anthropic.MessageCreateParamsNonStreaming) => { let paid = 0; await counted({ messages: { create: async () => { throw new APIConnectionTimeoutError() } } }, { pay: u => { paid += u } }).messages.create(p).catch(() => {}); return paid }
  const base = { model: DAYS, max_tokens: 16_000, messages: [{ role: 'user' as const, content: 'Hello' }] }, out = (n: number) => priceOf(DAYS, { input_tokens: 0, output_tokens: n } as Anthropic.Usage), near = (a: number, b: number) => assert(Math.abs(a - b) < 1e-5, `${a} ${b}`)
  near(await cost({ ...base, cache_control: { type: 'ephemeral', ttl: '1h' }, output_config: { effort: 'low' } }), out(ANSWER))
  near(await cost({ ...base, cache_control: { type: 'ephemeral', ttl: '1h' }, output_config: { effort: 'medium' } }), out(2 * ANSWER))
  for (const effort of ['medium', 'high'] as const) near(await cost({ ...base, output_config: { effort } }), out(16_000))
})

test('the dream sees what is now and what lies where, thinks longer when there is money, and its steps have an end', async t => {
  const DREAM = JSON.stringify({ dream: 'Grass.', stays: [], i_am: '', wishes: [], no_longer_true: [] })
  for (const spent of [0, 0.95]) {
    const a = life(t, { dreams: NIGHTS }), { world, mind, purse } = a.l, s = world.state
    shelter(world); thing(world, 'bed of leaves', { x: s.x + 1, z: s.z, turn: 0 }, { name: 'mat of long grass' }); heap(world, { stone: 2 }); purse.pay(spent)
    s.activity = { kind: 'sleep', start: a.now(), until: a.now() + 8 * HOUR } as typeof s.activity; s.events = [{ at: a.now() - HOUR, text: 'Gathered reeds' }]
    a.replies.push({ content: [says(DREAM)] }); await mind.dream()
    const p = a.sent[0]!, x = textOf(typeof p.messages[0]!.content === 'string' ? { ...p, messages: [{ role: 'user', content: [{ type: 'text', text: p.messages[0]!.content }] }] } : p)
    assert.equal(p.output_config!.effort, spent ? 'low' : 'high'); assert(purse.today - spent >= 0)
    if (!spent) assert(worst(p) <= 1 && sizeOf(p) > 0)
    for (const l of presentOf(world)) assert.equal(count(x, l), 1, l)
    assert.match(x, /What lies where, from the place where you sleep:\n.*stones/); assert.match(JSON.stringify(p.output_config), /One thing to do, and what is there when it is done\./); assert.doesNotMatch(x.split('What lies where')[1]!.split('\n\n')[0]!, /\d/)
  }
})

test('after an illness the block and the step say the same, and while he is ill it stands there once', async t => {
  const a = life(t), s = a.l.world.state; planOf(a, ['Rest until the fever is gone', 'Gather roots']); s.events = [{ at: START - 9 * HOUR, text: 'Became ill from the fish' }, { at: START - HOUR, text: 'Was well again' }]
  await a.think(); const x = textOf(a.sent[0]!); assert.match(x, /The fever is gone, and you are well again\./); assert.match(x, /1\. Rest until the fever is gone \(The fever is gone\)/)
  const b = life(t); b.l.world.state.body.sick = START + 30 * HOUR; await b.l.mind.think(); assert.equal(count(textOf(b.sent[0]!), 'You are ill'), 1, textOf(b.sent[0]!))
})
test('he goes on with a work that he names some steps away, and walks there in the same act', async t => {
  setGrow(['drive', 'needs', 'pace', 'sense']); t.after(() => setGrow([]))
  const clock = new Virtual(START), dir = mkdtempSync(join(tmpdir(), 'ai-sense-')), world = new World(dir, clock.now, clock), s = world.state, journal = new Journal(dir); t.after(() => world.stop())
  const [x, z] = spot(12, 1, 2.2); Object.assign(s, { x, z, built: [], items: [], heaps: [], woke: clock.now(), events: [], carry: { stick: { n: 4, old: 0, wet: 0 } } }); Object.assign(s.body, { food: 80, water: 80, warm: 80 })
  const half = { mix: fill(form('drying rack'), { stick: 3, grass: 4 }).mix, left: form('drying rack').hours * 0.5 }, rack = thing(world, 'drying rack', { x: x + 6, z, turn: 0 }, half), mind = new Mind({ world, client: { messages: { create: async () => ({ content: [call('go_on', { in_your_head: 'The rack.', thing: 'drying rack', hours: 4 })], stop_reason: 'tool_use', usage }) as unknown as Anthropic.Message } }, purse: new Purse(dir, 1, clock.now), memory: new Memory(dir), journal, see: async () => Buffer.from('x'), model: DAYS, gap: 0, long: false })
  const thought = mind.think(); await clock.run(clock.now() + 5 * HOUR); await thought
  assert.match(journal.steps.findLast(j => j.kind === 'thought')!.did![0]!.result!, /^You walked to the drying rack\. You went on with the drying rack\./); assert(Math.hypot(world.state.x - rack.x, world.state.z - rack.z) < 2)
  assert.equal(world.state.built.find(b => b.id === rack.id)!.left, 0, 'one act, and it is whole')
  assert.match(toolsFor(world).find(o => o.name === 'go_on')!.description!, /^Go on with work near you .* you walk there first/)
})
test('the new facts about fire stand in the system text, the same in each thought', async t => {
  const a = life(t); await a.think(); await a.think(); const text = (r: Anthropic.MessageCreateParams) => JSON.stringify(r.system); assert.match(text(a.sent[0]!), /A fire warms, dries wet fur and gives light\./); assert.equal(text(a.sent[0]!), text(a.sent[1]!))
})
test('a full moment: hunger, a trap, food at home and a half rack, and each stands there once', async t => {
  const a = life(t), w = a.l.world, s = w.state; shelter(w); thing(w, 'drying rack', { x: s.x + 3, z: s.z, turn: 0 }, {}, 0.5); thing(w, 'fish trap', { x: s.x + 16, z: s.z + 4, turn: 0 }); w.changed('Built the fish trap'); heap(w, { nuts: 4 })
  s.carry = { stick: { n: 8, old: 0, wet: 0 } }; Object.assign(s.body, { food: 22, water: 40 }); await a.l.mind.think()
  const x = textOf(a.sent[0]!), now = x.slice(x.indexOf('Now:')); for (const part of ['eight sticks', 'hungry', 'Your shelter is', 'fish trap', 'drying rack', 'half done']) assert.equal(count(now, part), 1, `${part}\n${now}`)
  assert.doesNotMatch(now, /8 sticks|Around you: |What stands here: |are thirsty, and/)
})

test('the dream knows that herbs from some days ago are bad, and that the roots that he wants to dry did not dry', async t => {
  for (const wish of ['To dry my roots and carrots for the winter.', 'To see the hill.']) {
    const a = life(t, { dreams: NIGHTS }), { world, mind, memory } = a.l, s = world.state, far = { x: s.x + 30, z: s.z }, lay = (id: string, p: { x: number; z: number }, what: string, old: number) => ({ id, ...p, has: { [what]: { n: 4, old, wet: 0 } } })
    memory.wishes.add(wish, '', a.now(), s.born); s.heaps = [lay('h1', { x: s.x + 0.3, z: s.z }, 'roots', 0.35)]; world.describe(true)
    ;(world.grown.needs!.stores as Kept[]).push({ ...lay('h2', far, 'herbs', 0.1), at: a.now() - 4 * DAY }, { ...lay('h3', far, 'carrots', 0.2), at: a.now() - 3 * DAY })
    a.go(1); Object.assign(s.body, { at: a.now(), food: 90, water: 90 }); world.describe(true)
    s.activity = { kind: 'sleep', start: a.now(), until: a.now() + 9 * HOUR, bed: true }
    a.replies.push({ content: [says(JSON.stringify({ dream: 'Grass.', stays: [], i_am: '', wishes: [], no_longer_true: [] }))] }); await mind.dream()
    const x = a.sent.at(-1)!.messages[0]!.content as string; assert.match(x, /^You left four bunches of herbs behind some days ago, and herbs do not stay good so long\.$/m); assert.doesNotMatch(x, /herbs .*last saw|carrots are (as|some)/)
    assert.equal(/^The roots are as firm and heavy as before\. They did not dry\.\nThe roots are some days old, and they are still good\.$/m.test(x), /roots/.test(wish), x)
  }
})
test('a long sleep at dusk brings his dream when the last one is almost a day ago', async t => {
  for (const [sense, n] of [[true, 1], [false, 0]] as const) {
    const a = life(t, {}, sense), w = a.l.world, at = NOON + until(17, NOON) + DAY; a.go((at - a.now()) / HOUR)
    Object.defineProperty(a.l.memory, 'dreamed', { value: at - 22 * HOUR }); w.state.woke = at - 9 * HOUR
    w.state.activity = { kind: 'sleep', start: at, until: at + 3 * HOUR, bed: true }
    await a.l.mind.dream(); assert.equal(a.sent.length, n)
  }
})
test('in the night after a sleep in the evening he reads that he is not tired yet', t => {
  const a = life(t), w = a.l.world, at = NOON + until(21, NOON); a.go((at - a.now()) / HOUR)
  w.state.woke = at - HOUR / 2; w.state.activity = { kind: 'idle' }
  assert.match(w.sleep(), /no sleep comes\. You slept not long ago, and you are not tired yet\.$/)
  a.go(3); w.state.activity = { kind: 'idle' }; w.state.body.at = a.now(); assert.match(w.sleep(), /^You slept/)
})

const MESH = { id: 'b9', what: 'own', name: 'mesh', turn: 0, craft: 0.5, left: 0, wear: 0, how: 'press', work: 1, mix: { body: { of: 'clay', n: 3, has: 3, need: 3, fit: 0.5, parts: { clay: 2, stick: 1 } } } }
const before = (p: Anthropic.MessageCreateParamsNonStreaming) => /Before now:\n([\s\S]*?)\n\n/.exec(textOf(p))?.[1]?.split('\n').map(l => l.replace(/^day [^:]*: /, '')) ?? []
/** Three times roots on a mesh that keeps nothing, one try and two looks for what is not there. Then the conversation starts again. */
async function vain(t: TestContext, sense = true, more: Reply[] = []) {
  const a = life(t, {}, sense), s = a.l.world.state; s.built = [{ ...MESH, x: s.x + 0.5, z: s.z, at: a.now() } as never]
  const has = () => { a.l.world.state.carry = { roots: { n: 3, old: 0, wet: 0 } } }, act = async (name: string, input: object) => { await a.think({ content: [call(name, input)] }); a.go(0.1) }
  for (let k = 0; k < 3; k++) { has(); await act('put_down', { what: '3 roots', on: 'mesh' }); a.l.world.state.heaps = [] }
  for (let k = 0; k < 2; k++) await act('go_on', { thing: 'line of roots' })
  has(); await act('put_down', { what: '3 roots' })
  for (const r of more) { await a.think(r); a.go(0.1) }
  await a.think(full); a.go(0.1); await a.think(); return { a, list: before(a.sent.at(-1)!) }
}
test('when his thoughts begin again he still knows what came to nothing, and equal ones stand there once', async t => {
  const { a, list } = await vain(t); assert.equal(a.sent.at(-1)!.messages.length, 1); t.diagnostic(list.join('\n'))
  assert.deepEqual(list.filter(l => /mesh/.test(l)), ['Laid 3 roots on the mesh. They did not stay on it. It was so each time.'])
  assert.deepEqual(list.filter(l => /line of roots/.test(l)), ['Wanted to go on with the line of roots. There was no "line of roots" beside you. It was so each time.'])
  assert.equal(list.filter(l => l === 'Laid down 3 roots').length, 1, 'what worked is told as before')
  assert(a.l.world.state.events.filter(e => e.text === 'Laid down 3 roots').length === 4, 'what happened stays as it is')
})
test('without the switch the list of what he did is as before', async t => { const { list } = await vain(t, false); assert.deepEqual(list, Array(4).fill('Laid down 3 roots')) })
test('the end of an act is short and true: only what came to nothing has one, and the list does not grow', () => {
  const at = (k: number) => START + k * 60_000, step = (k: number, name: string, input: object, result: string, ok = true) => ({ id: k, at: at(k), kind: 'thought', feeling: '', mood: 50, place: '', did: [{ name, input, result, ok }] }) as Step, ev = (k: number, text: string) => ({ at: at(k) + 1000, text })
  const list = (events: ReturnType<typeof ev>[], steps: Step[], all = true, told: string[] = []) => ended(events, steps, all, told).map(l => l.text), first = ev(0, 'Woke up'), roots = (k: number) => step(k, 'gather', { what: 'roots' }, 'There are no roots here now. You hold 1 root.')
  setGrow(['sense']); try {
    assert.deepEqual(list([first, ev(1, 'Tried to weave the long grass. It did not work')], [step(1, 'try', { action: 'weave', things: ['long grass'] }, 'Over and under. Then the end jumps out and all of it comes loose. You still hold the long grass.')]), ['Woke up', 'Tried to weave the long grass. It did not work: over and under. Then the end jumps out and all of it comes loose.'])
    assert.deepEqual(list([first, ev(1, 'Laid down 1 bunch of herbs')], [step(1, 'put_down', { what: 'herbs', on: 'the drying rack' }, 'You walked to the drying rack. The drying rack is only begun. There is no stick across it, and the bunch of herbs falls through. 1 bunch of herbs lies on the ground beside you now.')]), ['Woke up', 'Laid 1 bunch of herbs on the drying rack. It did not stay there.'])
    assert.deepEqual(list([first], [step(1, 'pick_up', { thing: 'fish trap' }, 'The fish trap stays where it is. You cannot carry it.')]), ['Woke up', 'Wanted to pick up the fish trap. You could not carry it.'])
    assert.deepEqual(list([first, ev(1, 'Walked to the lake')], [step(1, 'walk_to', { target: 'lake' }, 'You walked towards the lake. You found no way to go nearer.')]), ['Woke up', 'Walked towards the lake. You found no way to go nearer.'])
    // Between two that failed one worked: "each time" would be a lie.
    const worked = step(2, 'gather', { what: 'roots' }, 'You have 3 roots now.'); assert.deepEqual(list([first, ev(2, 'Gathered 3 roots')], [roots(1), worked, roots(3)]), ['Woke up', 'Wanted to gather roots. There were no roots there.', 'Gathered 3 roots', 'Wanted to gather roots. There were no roots there.'])
    assert.deepEqual(list([first, ev(2, 'Gathered 3 roots')], [worked]), ['Woke up', 'Gathered 3 roots'])
    // Not what never began, what broke, or what he hears in any case.
    assert.deepEqual(list([first], [step(1, 'gather', { what: 'roots' }, 'You did not do it.', false), step(2, 'gather', { what: 'roots' }, '')]), ['Woke up']); assert.deepEqual(list([first], [roots(1)], true, [roots(1).did![0]!.result!]), ['Woke up'])
    const many = ['roots', 'herbs', 'fish', 'nuts', 'berries', 'reeds', 'vines'].map((what, k) => step(k + 1, 'gather', { what }, `There are no ${what} within reach.`)); assert.equal(list([first], many).length, 6)
    assert.deepEqual(list([first], many, false), ['Woke up'], 'the night has these answers already')
  } finally { setGrow([]) }
})
test('the end of an act belongs to that act, also when one thought has more of them, and a name stays a name', () => {
  const did = (name: string, input: object, result: string) => ({ name, input, result, ok: true })
  const list = (events: string[], ...all: ReturnType<typeof did>[]) => ended([{ at: START, text: 'Woke up' }, ...events.map((text, i) => ({ at: START + 100 + i, text }))], [{ id: 1, at: START + 50, kind: 'thought', feeling: '', mood: 50, place: '', did: all } as Step]).slice(1).map(l => l.text)
  setGrow(['sense', 'pace']); try {
    assert.deepEqual(list(['Walked to the stream', 'Walked to the lake'], did('walk_to', { target: 'stream' }, 'You walked to the stream.'), did('walk_to', { target: 'lake' }, 'You walked towards the lake. You found no way to go nearer.')), ['Walked to the stream', 'Walked towards the lake. You found no way to go nearer.'])
    assert.deepEqual(list(['Laid down 3 roots', 'Laid down 3 roots'], did('put_down', { what: '3 roots' }, '3 roots lie on the ground beside you now.'), did('put_down', { what: '3 roots', on: 'tray' }, 'It does not stay on the tray. 3 roots lie on the ground beside you now.')), ['Laid down 3 roots', 'Laid 3 roots on the tray. They did not stay on it.'])
    assert.deepEqual(list(['Tried to weave the reeds. It did not work'], did('try', { action: 'weave', things: ['4 reeds'] }, 'You began the fish trap.'), did('go_on', { thing: 'fish trap' }, 'Over and under. Then the end jumps out.')), ['Tried to weave the reeds. It did not work'])
    assert.deepEqual(list([], did('go_on', { thing: 'fish stand' }, 'The fish stand is not done. A good part is missing: reeds. You have no reeds here.')), ['Wanted to go on with the fish stand. The fish stand was not done. You had no reeds there.'])
    assert.deepEqual(list([], did('go_on', { thing: 'fish stand' }, 'The fish stand is not done. A good part is missing: sticks, and vines. You have sticks here, and no vines.')), ['Wanted to go on with the fish stand. The fish stand was not done. You had sticks there, and no vines.'])
    assert.deepEqual(list([], did('gather', { what: 'tin can' }, 'There is no tin can within reach that you can take.')), ['Wanted to gather tin can. There was no tin can within reach that you could take.'])
    assert.deepEqual(list([], did('try', { action: 'cut', things: ['1 tin spoon'], on: 'splinter in my palm' }, 'The tin spoon stays as it is, and nothing comes of it.')), ['Wanted to cut 1 tin spoon on the splinter in your palm. The tin spoon stayed as it was, and nothing came of it.'])
    assert.deepEqual(list([], did('put_down', { what: 'fish trap' }, 'You have no fish in your paws.')), ['Wanted to lay down the fish trap. You had no fish in your paws.'])
  } finally { setGrow([]) }
})
