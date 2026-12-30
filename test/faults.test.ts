import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import Anthropic from '@anthropic-ai/sdk'
import { endOf, Purse } from '../src/server/cost.ts'
import { faults, Unclear } from '../src/server/faults.ts'
import { asked } from '../src/server/part.ts'
import { Hand } from '../src/server/hand.ts'
import { Journal } from '../src/server/journal.ts'
import { openMetrics } from '../src/server/metrics.ts'
import { Memory } from '../src/server/memory.ts'
import { CONTACT, FACTS, Mind, type Client } from '../src/server/mind.ts'
import { cut, whole } from '../src/server/speech.ts'
import { forLife, save, unsaved } from '../src/server/keep.ts'
import { heal, keep, read } from '../src/server/revisions.ts'
import { HELD, TalkFile } from '../src/server/talk.ts'
import { real } from '../src/server/time.ts'
import { Will } from '../src/server/will.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, MINUTE, until } from '../src/shared/clock.ts'
import { allSeen, knownPlaces } from '../src/shared/seen.ts'
import { needs } from '../src/shared/state.ts'
import { claimsIn, contrary, idle, lifeIn, lost, meant, again, report, silent, stands, storesIn, stuck, typesIn, CHECKS, type Life } from '../tools/faults.ts'
import { Virtual } from '../tools/virtual.ts'
import { nextAt } from './home.ts'

// What must not go wrong when Claude does not answer, refuses, or answers with nothing, and what he is told then.

const newDir = () => mkdtempSync(join(tmpdir(), 'ai-faults-'))
const usage = (o: object = {}) => ({ input_tokens: 100, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null, ...o }) as Anthropic.Usage
let ids = 0
const call = (name: string, input: object) => ({ type: 'tool_use', id: `${name}${ids++}`, name, input })
type Reply = Error | { content: object[]; stop_reason?: string; stop_details?: object; usage?: Anthropic.Usage }
const says = (...content: object[]): Reply => ({ content }), full = usage({ output_tokens: 6_100 }), refusal: Reply = { content: [], stop_reason: 'refusal' }

/** A life on a clock of its own. The same folder again is a restart. */
function life(t: TestContext, replies: Reply[] = [], o: { dir?: string; at?: number; always?: Reply; hang?: number; see?: () => Promise<Buffer> } = {}) {
  const dir = o.dir ?? newDir(), clock = { at: o.at ?? nextAt(8) }, world = new World(dir, () => clock.at), memory = new Memory(dir), journal = new Journal(dir), purse = new Purse(dir, 1)
  world.state.seen = allSeen()
  const sent: Anthropic.MessageCreateParamsNonStreaming[] = []
  const client: Client = { messages: { async create(p) {
    sent.push(structuredClone(p))
    if (o.hang && sent.length >= o.hang) await new Promise(() => {})
    const r = replies.shift() ?? o.always ?? says({ type: 'text', text: '...' })
    if (r instanceof Error) throw r
    return { usage: usage(), stop_reason: r.content.some(b => 'name' in b) ? 'tool_use' : 'end_turn', ...r } as unknown as Anthropic.Message
  } } }
  t.after(() => world.stop())
  const mind = new Mind({ world, client, purse, see: o.see ?? (async () => Buffer.from('x')), name: 'Test', model: 'claude-haiku-5-5', gap: 0, memory, journal })
  const told = (i = -1) => (sent.at(i)!.messages.at(-1)!.content as Anthropic.ContentBlockParam[]).map(b => (b.type === 'text' ? b.text : b.type === 'tool_result' ? String(b.content) : '')).filter(Boolean).join('\n')
  const asleep = () => { world.state.activity = { kind: 'sleep', start: clock.at, until: clock.at + 8 * HOUR, bed: true } }
  return { dir, clock, world, memory, journal, purse, sent, mind, told, asleep }
}
const mailbox = (w: World, x: number, z: number) => { w.state.built = [{ id: 'mb', what: 'mailbox', name: 'mailbox', x, z, turn: 0, craft: 1, at: 0, mix: {}, work: 1, left: 0, wear: 0 }] }
const quiet = (t: TestContext) => { const log = console.error; console.error = () => {}; t.after(() => { console.error = log }) }
const turn = () => new Promise(r => setImmediate(r))
/** The real loop. Each wait takes no time here, but it goes by on his clock. */
async function live(l: ReturnType<typeof life>, done: () => boolean) {
  const waits: number[] = [], stop = new AbortController()
  Object.assign(l.world, { clock: { ...real, after: () => () => {}, wait: async (ms: number) => { waits.push(ms); l.clock.at += ms; await turn() } } })
  void l.mind.live(stop.signal)
  for (let i = 0; i < 5000 && !done(); i++) await turn()
  stop.abort()
  return waits
}

test('refused or cut again and again: his body waits, it is counted, and the waits grow', async t => {
  quiet(t)
  for (const stop_reason of ['refusal', 'max_tokens', 'something_new']) {
    const l = life(t, [], { always: { content: [call('say', { words: 'x' })], stop_reason } }), at = l.clock.at, was = needs(l.world.state, at)
    const waits = await live(l, () => l.clock.at > at + 8 * 3 * HOUR)
    const n = needs(l.world.state, l.clock.at)
    assert.equal(l.world.state.waits?.why, 'errors', stop_reason)
    assert(n.food > was.food - 3 && n.water > was.water - 3 && n.health > was.health - 1, `${stop_reason}: ${JSON.stringify(n)}`)
    assert(l.mind.failed > 5); assert.deepEqual(waits.slice(0, 4), [1, 2, 4, 8].map(m => m * 60_000))
    assert.equal(l.journal.steps.filter(s => s.kind === 'trouble').length, l.mind.failed)
    assert.equal(l.world.state.lastThought, null); assert.equal(l.world.state.said, null)
    assert(l.purse.today > 0)
  }
})

test('when no picture can be made for some minutes he thinks without one, and the next good one ends it', async t => {
  quiet(t)
  let good = false, asked = 0
  const l = life(t, [], { see: async () => { asked++; if (!good) throw new Error('no browser'); return Buffer.from('x') } }), pictures = () => l.sent.filter(p => JSON.stringify(p.messages.at(-1)).includes('"image"')).length
  for (const wait of [60_000, 120_000]) { await assert.rejects(l.mind.think(), /no browser/); l.clock.at += wait } // the waits of a thought that failed
  await l.mind.think(); assert.equal(asked, 3); assert.equal(l.mind.unseen, 3)
  assert.match(l.told(0), /\nYour eyes are tired, and nothing that you see has clear edges\./); assert.match(l.told(0), /Places you know|Around you|You stand/); assert.equal(pictures(), 0)
  // It is told once, and the next tries are apart and on the side.
  l.world.state.heading += 1; await l.mind.think(); assert.doesNotMatch(l.told(), /Your eyes/); assert.equal(asked, 3)
  l.clock.at += 6 * 60_000; await l.mind.think(); assert.equal(asked, 4); await turn(); assert.equal(l.mind.unseen, 4)
  good = true; l.clock.at += 6 * 60_000; await l.mind.think(); assert.equal(pictures(), 0); await turn()
  await l.mind.think(); assert.equal(pictures(), 1); assert.match(l.told(), /Your eyes see clear edges again\./); assert.equal(l.mind.unseen, 0)
  l.world.state.heading += 1; await l.mind.think(); assert.equal(pictures(), 2); assert.doesNotMatch(l.told(), /Your eyes/)
  // Two that fail at once are not enough: it can be a moment.
  good = false; for (let i = 0; i < 5; i++) { l.world.state.heading += 1; await assert.rejects(l.mind.think(), /no browser/) }
  // The program ends while he goes on without: he hears of the end of it also after the start.
  l.clock.at += 4 * 60_000; l.world.state.heading += 1; await l.mind.think(); assert.match(l.told(), /Your eyes are tired/); l.world.save(); l.world.stop()
  const again = life(t, [], { dir: l.dir, at: l.clock.at }); await again.mind.think(); assert(again.sent[0]!.messages.length > 1, 'the same conversation'); assert.match(again.told(), /Your eyes see clear edges again\./)
  again.world.state.heading += 1; await again.mind.think(); assert.doesNotMatch(again.told(), /Your eyes/); again.world.stop()
})

test('words that were refused are not sent again. They stay in the log, and he is told nothing about it', async t => {
  const l = life(t, [says(), refusal, says(), refusal, refusal, refusal])
  l.world.hear('good words', 'Ingrid'); await l.mind.think()
  l.world.hear('rude words', 'Eve'); await assert.rejects(l.mind.think())
  await l.mind.think()
  assert.doesNotMatch(l.told(), /rude|refus/); assert.match(l.told(), /good words/)
  assert(l.world.state.events.some(e => /rude words/.test(e.text)) && l.journal.steps.some(s => s.heard?.some(h => /rude words/.test(h))))
  l.world.hear('are they rude words?', 'Bernard')
  await assert.rejects(l.mind.think()); assert.doesNotMatch(l.told(), /Eve said/) // also not as a memory
  // When it goes on, it can be older words, and then anything from before.
  await assert.rejects(l.mind.think()); assert.match(l.told(), /good words/)
  await assert.rejects(l.mind.think()); assert.doesNotMatch(l.told(), / said: "/)
  l.asleep(); await l.mind.dream()
  assert.doesNotMatch(String(l.sent.at(-1)!.messages[0]!.content), /rude/)
})

test('why Claude refused stands in the log, for a thought and for a dream, and he reads nothing of it', async t => {
  quiet(t)
  const why: Reply = { content: [], stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'reasoning_extraction', explanation: 'It asks\nfor hidden words.' } }, REASON = /ended with refusal \(reasoning_extraction: It asks for hidden words\.\)$/
  const l = life(t, [], { always: why }), troubles = () => l.journal.steps.filter(s => s.kind === 'trouble')
  await live(l, () => troubles().length > 0); assert.match(troubles()[0]!.text!, REASON)
  await assert.rejects(l.mind.think(), REASON); assert.doesNotMatch(l.told(), /hidden words|reasoning/)
  const n = troubles().length; l.asleep(); await l.mind.dream().catch(() => {}); assert.match(troubles().slice(n).at(-1)!.text!, REASON)
  assert.equal(endOf({ stop_reason: 'refusal', stop_details: { type: 'refusal', category: null, explanation: null } }), 'refusal'); assert.equal(endOf({ stop_reason: 'max_tokens' }), 'max_tokens')
})

test('a dream that Claude refused takes nothing out of the conversation: each act still has its answer', async t => {
  quiet(t)
  const act = call('look_at', { target: 'smooth stone' }), l = life(t, [says(act), refusal])
  await l.mind.think()
  l.asleep(); await l.mind.dream()
  l.world.state.activity = { kind: 'idle', start: l.clock.at }
  await l.mind.think()
  const next = l.sent[2]!.messages
  assert.equal(next.length, 3); assert((next[2]!.content as Anthropic.ContentBlockParam[]).some(b => b.type === 'tool_result' && b.tool_use_id === act.id))
})

test('what came of his last acts reaches him when the conversation starts again, also after a fault and a restart, but not after a night', async t => {
  const acts = [call('look_at', { target: 'smooth stone' }), call('walk_to', { target: 'moon' }), call('talk_to_yourself', { words: 'hm' })], stone = /What came of the last things that you did:\nThe smooth stone is too far away[^]*No way goes up to the moon\./
  const l = life(t, [{ content: acts, usage: full }, new Error('down')])
  await l.mind.think()
  await assert.rejects(l.mind.think()); assert.equal(l.sent[1]!.messages.length, 1); assert.match(l.told(), stone); assert.doesNotMatch(l.told(), /Nobody heard it/)
  l.world.save(); l.world.stop()
  const b = life(t, [], { dir: l.dir, at: l.clock.at + 1000 })
  await b.mind.think(); assert.match(b.told(), stone)
  await b.mind.think(); assert.equal(b.sent[1]!.messages.length, 3); assert.doesNotMatch(b.told(), /moon/)
  const n = life(t, [{ content: acts, usage: full }])
  await n.mind.think(); n.clock.at += 1000; n.world.state.slept = n.clock.at; await n.mind.think()
  assert.doesNotMatch(n.told(), /What came of/)
})

test('a late life begins with a long first request, and its conversation goes on all the same, also after a restart', async t => {
  const hm = (cached: number): Reply => ({ content: [{ type: 'text', text: 'hm' }], usage: usage({ cache_read_input_tokens: cached }) })
  const a = life(t, [hm(14_000), hm(17_000)])
  for (let i = 0; i < 2; i++) await a.mind.think()
  assert.equal(a.sent[1]!.messages.length, 3)
  a.world.save(); a.world.stop()
  const b = life(t, [hm(19_800), hm(20_000)], { dir: a.dir, at: a.clock.at + 1000 })
  for (let i = 0; i < 3; i++) await b.mind.think()
  assert.deepEqual(b.sent.map(p => p.messages.length), [5, 7, 1])
})

test('an answer with nothing in it is a moment without an act: the conversation goes on, and nothing empty is sent back', async t => {
  const l = life(t, [says(call('look_at', { target: 'smooth stone' })), says(), says({ type: 'thinking', thinking: '', signature: 's' })])
  for (let i = 0; i < 4; i++) await l.mind.think()
  assert.match(l.told(1), /too far away/)
  assert.deepEqual(l.sent[3]!.messages.map(m => m.role), ['user', 'assistant', 'user', 'user', 'user'])
  assert.deepEqual(l.sent[3]!.messages.slice(0, 4), l.sent[2]!.messages)
  assert(l.sent.every(p => p.messages.every(m => m.content.length > 0)))
  assert.equal(l.mind.failed, 0); assert(l.world.state.lastThought)
})

test('what is told once is told again after a fault, and only once after a good answer', async t => {
  quiet(t)
  const l = life(t, [new Error('down')], { hang: 4 }), s = l.world.state
  l.memory.wishes.add('Swim', 'in 1 hour', l.clock.at, s.born)
  mailbox(l.world, 3, -7); l.world.wild.post('hello', 'Ingrid')
  s.habits.facts = ['Your legs took you to the pool.']; s.news = ['The knife broke.']
  for (let i = 0; i < 3; i++) l.memory.people.hear('Bernard', l.clock.at - (10 - i) * DAY)
  l.clock.at += 1.1 * HOUR
  await live(l, () => l.sent.length >= 3)
  for (const once of ['The knife broke.', 'Your legs took you', 'The flag of the mailbox goes', 'moment that you meant for a wish of yours: 1. Swim', 'Bernard last spoke to you']) {
    assert(l.told(0).includes(once), once); assert(l.told(1).includes(once), `again: ${once}`); assert(!l.told(2).includes(once), `once: ${once}`)
  }
  assert.deepEqual(l.memory.wishes.open.map(w => [w.due, w.when]), [[null, '']])
})

test('what comes up by itself is not used up by a fault', t => {
  const l = life(t), w = new Will(newDir()), s = l.world.state, now = l.clock.at, taste = l.memory.tastes
  w.after([{ name: 'rest', input: {} }], ['I will draw the pool one day.'], 'pool', now)
  const pass = (at: number) => w.passing(s, l.memory, 'pool', at, new Set(l.memory.moments.map(m => m.id)), () => undefined), was = structuredClone(w.begun)
  for (let i = 1; i < 30; i++) { assert(pass(now + 3 * HOUR)); w.undo(); assert.deepEqual(w.begun, was) }
  pass(now + 3 * HOUR); w.told(); assert.equal(pass(now + 3 * HOUR), undefined)
  for (let i = 0; i < 12; i++) taste.live([{ key: 'rain', name: 'the rain', much: 1 }], 1, '', now + i * 6 * HOUR, s.born)
  const news = taste.news(now + 4 * DAY); assert.match(news!, /like the rain/)
  taste.undo(); assert.equal(taste.news(now + 4 * DAY), news); taste.told(); assert.equal(taste.news(now + 9 * DAY), undefined)
})

test('the program stops while a request is open: after the start the words are still speech', async t => {
  const a = life(t, [], { hang: 2 })
  await a.mind.think()
  a.world.hear('Do you like the sea?', 'Ingrid')
  void a.mind.think(); for (let i = 0; i < 20; i++) await turn()
  assert.equal(a.sent.length, 2); a.world.changed(); a.world.stop()
  const b = life(t, [], { dir: a.dir, at: a.clock.at + 1000 })
  await b.mind.think()
  assert.equal(b.sent[0]!.messages.length, 3); assert.match(b.told(), /Ingrid says: "Do you like the sea\?"/)
  assert.equal(b.world.state.unheard.length, 0)
  await b.mind.think(); assert.doesNotMatch(b.told(), /sea/)
})

test('"nobody has spoken to you" is only said when it is true, and a letter is no visit', async t => {
  const l = life(t, [{ content: [{ type: 'text', text: 'hi' }], usage: full }]), { people } = l.memory, born = l.world.state.born
  l.world.hear('I am from Bergen', 'Ingrid'); await l.mind.think()
  assert.match(l.told(), /Nobody called Ingrid has spoken to you before\./)
  l.clock.at += 5 * MINUTE; l.world.hear('Do you remember me?', 'Ingrid'); await l.mind.think()
  assert.doesNotMatch(l.told(), /Nobody called/); assert.match(l.told(), /Somebody called Ingrid has spoken to you before, for the first time on day 1, in the morning\./)
  mailbox(l.world, l.world.state.x, l.world.state.z + 0.5); l.world.wild.post('hello', 'Anna')
  const b = life(t, [says(call('read_letter', {}))], { dir: (l.world.save(), l.world.stop(), l.dir), at: l.clock.at })
  await b.mind.think(); await b.mind.think()
  assert.match(b.told(), /Nobody called Anna has spoken to you before\./)
  const anna = b.memory.people.find('Anna')!; assert.deepEqual([anna.visits, anna.said], [0, 0])
  b.clock.at += DAY; b.world.hear('It is me', 'Anna'); await b.mind.think()
  assert.match(b.told(), /Nobody called Anna has spoken to you before\./)
  assert.match(people.about(people.find('Ingrid')!, born, 0), /has spoken to you once before, the last time on day 1/)
})

test('with \"between\" his words have a name: what he promises the dog is no promise to a voice', t => {
  const l = life(t), now = l.clock.at, says = (to: string | undefined, words: string, voices = ['Ola']) => { const w = new Will(newDir()); w.after([{ name: 'say', input: { ...(to !== undefined && { to }), words } }], [words], '', now, voices); return w.begun.map(b => b.to) }
  const FISH = "I'll give you some fish later."; assert.deepEqual([says(undefined, FISH), says('Ola', FISH), says('the voice', FISH)], [['Ola'], ['Ola'], ['Ola']])
  for (const to of ['dog', 'the dog', 'myself']) assert.deepEqual(says(to, FISH), [], to); assert.deepEqual(says('Ola', FISH, ['Ola', 'Anna']), ['Ola'])
})
test('his own plans: an act that fits closes them, and nothing is said about what did not happen', t => {
  const l = life(t), now = l.clock.at
  for (const [said, name, input] of [['I will make a fire tonight before it gets dark.', 'try', { action: 'burn', things: ['3 sticks'] }], ['I will sleep under the big tree tonight.', 'sleep', {}], ['I want to talk to Ingrid about the sea.', 'say', { words: 'Hello' }], ['I will cook something in the pot.', 'try', { action: 'cook', things: ['2 mushrooms'] }]] as const) {
    const w = new Will(newDir())
    w.after([], [said], '', now); assert.equal(w.begun.length, 1)
    w.after([{ name, input, ok: false }], [], '', now); assert.equal(w.begun.length, 1)
    w.after([{ name, input, ok: true }], [], '', now); assert.deepEqual(w.begun, [], said)
  }
  const w = new Will(newDir()), out: string[] = []
  w.after([], ['I will see the red hill.'], '', now)
  for (let i = 1; i < 60; i++) { l.world.state.fun = { at: now + i * HOUR, level: 80 }; const p = w.passing(l.world.state, l.memory, '', now + i * HOUR, new Set(), () => undefined); if (p) out.push(p) }
  assert(out.some(o => o.includes('these were your words: "I will see the red hill."'))); assert(!out.some(o => /not happened|to yourself/.test(o)))
})

test('the dream knows only what he really did, and the whole day', async t => {
  const l = life(t, [{ content: [{ type: 'text', text: 'a cut thought' }, call('say', { words: 'I never said this' })], stop_reason: 'max_tokens' }, says(call('feel', { feeling: 'sad' }), call('remember', {}), call('say', {}))])
  await assert.rejects(l.mind.think()); await l.mind.think()
  const from = l.clock.at, base = { place: '', feeling: 'calm', mood: 60, kind: 'thought' as const, stop: 'tool_use' }
  for (let i = 0; i < 150; i++) l.journal.write({ ...base, at: from + i * 5 * MINUTE, self: [`thought ${i}`], did: [{ name: 'feel', input: { feeling: 'calm', why: `reason ${i}` }, ok: true }, ...(i % 40 === 5 ? [{ name: 'say', input: { words: `word ${i}` }, ok: true }] : [])] })
  l.clock.at = from + 150 * 5 * MINUTE; l.asleep(); await l.mind.dream()
  const text = String(l.sent.at(-1)!.messages[0]!.content), day = text.slice(text.indexOf('Your day:')).split('\n').slice(1).filter(s => /^day/.test(s))
  assert.doesNotMatch(text, /undefined|never said|cut thought/)
  assert(day.length <= 160 && day.length > 150, String(day.length)); assert.match(day[0]!, /^day 1, in the morning:/); assert.match(day.at(-1)!, /^day 1, late in the evening:/)
  for (const i of [5, 45, 85, 125]) assert(text.includes(`You said: "word ${i}"`))
})

test('a short fault at the start of the night does not cost him the dream', async t => {
  quiet(t)
  const night = says({ type: 'text', text: JSON.stringify({ dream: 'A pool.', stays: [], i_am: '', wishes: [] }) })
  const l = life(t, [...Array.from({ length: 4 }, () => new Error('down')), night]), at: number[] = []
  l.asleep()
  for (let i = 0; i < 100; i++) { const n = l.sent.length; l.world.changed(); await turn(); await turn(); if (l.sent.length > n) at.push(i); l.clock.at += 60_000 }
  assert.deepEqual(at, [0, 5, 20, 50, 80]); assert.equal(l.memory.dreams.length, 1)
})

test('a new wish in the night does not write over an old one', async t => {
  const l = life(t, [says({ type: 'text', text: JSON.stringify({ dream: 'd', stays: [], i_am: '', wishes: [{ number: 1, wish: 'New one', is: 'new' }, { number: 1, wish: 'Old one', is: 'new' }, { number: 2, wish: 'Second, changed', is: 'changed' }] }) })])
  for (const w of ['Old one', 'Second']) l.memory.wishes.add(w, '', l.clock.at, l.world.state.born)
  l.asleep(); await l.mind.dream()
  assert.deepEqual(l.memory.wishes.open.map(w => w.text), ['Old one', 'Second, changed', 'New one'])
})

test('a wish for a person comes one time in each visit', async t => {
  const l = life(t), at = [] as boolean[]
  await l.mind.think()
  l.memory.wishes.add('Ask about the sea', 'when Ingrid speaks', l.clock.at, l.world.state.born)
  for (const after of [0, 20 * MINUTE, 50 * MINUTE, 50 * MINUTE, 3 * HOUR]) { l.clock.at += after; l.world.hear(`Hello ${at.length}`, 'Ingrid'); await l.mind.think(); at.push(/moment that you meant/.test(l.told())) }
  assert.deepEqual(at, [true, false, false, false, true])
})

test('one thought is one request, also when nobody answers', async t => {
  let asked = 0
  const s = createServer((_, res) => { asked++; res.writeHead(500, { 'Content-Type': 'application/json' }).end('{}') }).listen(0, '127.0.0.1')
  await new Promise(r => s.once('listening', r)); t.after(() => { s.close(); s.closeAllConnections() })
  const client = new Anthropic({ ...CONTACT, apiKey: 'none', baseURL: `http://127.0.0.1:${(s.address() as AddressInfo).port}` })
  await assert.rejects(client.messages.create({ model: 'claude-haiku-5-5', max_tokens: 1, messages: [{ role: 'user', content: 'x' }] }))
  assert.equal(asked, 1)
  assert.match(readFileSync(join(import.meta.dirname, '../src/server/index.ts'), 'utf8'), /new Anthropic\(CONTACT\)/)
})

test('odd inputs do no harm: a very large turn, and a way to try that is a word of the language', async t => {
  const l = life(t, [says(call('turn', { degrees: 1e308 }), call('try', { action: 'constructor', things: ['stick'] }))])
  await l.mind.think(); await l.mind.think()
  assert(Number.isFinite(l.world.state.heading)); assert.match(l.told(), /You do not know how to "constructor"/)
})

test('the page that explains him has his real first text', () => {
  assert(readFileSync(join(import.meta.dirname, '../docs/how-it-works.html'), 'utf8').includes(`You can do whatever you want.${FACTS}`))
})

const HALF = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/
/** Each text of a request. JSON would hide half a character. */
const textsOf = (v: unknown): string[] => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(textsOf) : [])
const unread = (message = '400 The request body is not valid JSON') => Object.assign(new Error(message), { status: 400 })

test('a text is never cut inside a character', () => {
  assert.equal(cut('ab🦝', 3), 'ab'); assert.equal(cut('ab🦝', 4), 'ab🦝'); assert.equal(cut('🦝🦝', 2), '🦝'); assert.equal(cut('abc', 2), 'ab')
  assert.deepEqual(whole({ a: ['x\ud83e', 1, null], b: 'fine 🦝' }), { a: ['x\ufffd', 1, null], b: 'fine 🦝' })
})

test('a letter that is cut at a small picture leaves whole characters in his memory', async t => {
  const l = life(t, [says(call('read_letter', {})), says(call('remember', { memory: `${'a'.repeat(299)}🦝`, about: 'Ann' }))])
  mailbox(l.world, l.world.state.x + 1, l.world.state.z); l.world.hear('hello', 'Ann')
  assert(l.world.wild.post(`${'a'.repeat(299)}🦝🦝`, 'Ann'))
  await l.mind.think(); await l.mind.think()
  assert(l.memory.moments.some(m => /^A letter/.test(m.text)), 'he read it')
  assert.deepEqual([...l.memory.moments.map(m => m.text), ...textsOf(l.memory.people.all)].filter(x => HALF.test(x)), [])
})

test('an old memory with half a character stops no thought and no dream', async t => {
  const l = life(t)
  l.memory.keep({ at: l.clock.at - HOUR, place: '', feeling: '', mood: 50, text: 'Ann said: "I like your hut \ud83e"', kind: 'happened', strength: 1, held: true })
  l.world.hear('do you remember my hut?', 'Ann')
  await l.mind.think(); quiet(t); l.asleep(); await l.mind.dream()
  assert.equal(l.sent.length, 2)
  for (const p of l.sent) { assert(textsOf(p).some(x => x.includes('I like your hut'))); assert.deepEqual(textsOf(p).filter(x => HALF.test(x)), []) }
})

test('when Claude cannot read the request again and again, the words that can be the reason stay out, and the log says it without them', async t => {
  quiet(t)
  const l = life(t), create = async (p: Anthropic.MessageCreateParamsNonStreaming) => { l.sent.push(structuredClone(p)); await turn(); if (textsOf(p).some(x => /strange words/.test(x))) throw unread(); return { usage: usage(), stop_reason: 'end_turn', content: [{ type: 'text', text: 'hm' }] } as unknown as Anthropic.Message }
  const mind = new Mind({ world: l.world, client: { messages: { create } }, purse: l.purse, see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 0, memory: l.memory, journal: l.journal })
  l.world.hear('strange words', 'Eve')
  await live({ ...l, mind }, () => l.world.state.lastThought !== null)
  assert.notEqual(l.world.state.lastThought, null); assert(l.sent.length <= 6, `${l.sent.length} requests`)
  const said = l.journal.steps.filter(s => s.kind === 'trouble').map(s => s.text)
  assert(said.some(x => /3 times in a row, so a part of the words stays out/.test(x!))); assert(said.every(x => !/strange|Eve/.test(x!)))
  assert(l.world.state.events.some(e => /strange words/.test(e.text)), 'they stay in the log')
})

test('no money at Claude comes as 400 too, and then no word of his is left out', async t => {
  const l = life(t, Array.from({ length: 6 }, () => unread('400 Your credit balance is too low to access the Anthropic API')))
  l.world.hear('good words', 'Ingrid')
  for (let i = 0; i < 6; i++) await assert.rejects(l.mind.think())
  await l.mind.think(); assert.match(l.told(), /good words/)
})

/** As in the real program: it goes on after a fault. */
const goesOn = (t: TestContext) => { quiet(t); faults.goOn = true; t.after(() => { faults.goOn = false }) }

test('when our code breaks in an act, he reads a fact, the log says where, and his next act works', async t => {
  goesOn(t)
  const l = life(t, [says(call('look_at', { target: 'sky' }), call('walk_to', {}), call('turn', { degrees: 'left' }), call('turn', { degrees: 90 })), says()])
  l.world.lookAt = () => { const none = undefined as unknown as { season: number }; return `${none.season}` }
  await l.mind.think(); await l.mind.think()
  const did = l.journal.steps.find(s => s.did?.length)!.did!
  assert.deepEqual(did.map(d => [d.result, d.ok]).slice(0, 3), [['It did not go as you meant.', false], ['Nothing happened. It was not clear where to, or at what.', false], ['Nothing happened. It was not clear how far you turn.', false]])
  assert.equal(did[3]!.ok, true)
  assert.doesNotMatch(JSON.stringify(l.sent.at(-1)!.messages), /undefined|season|Cannot read/)
  const said = l.journal.steps.filter(s => s.kind === 'trouble').map(s => s.text)
  assert.equal(said.length, 1); assert.match(said[0]!, /look_at.*TypeError: Cannot read properties of undefined.*/)
})

test('words that nobody can read are no fault of a side part: he hears it, and the animals go on', t => {
  goesOn(t); const part = { name: 'pets' } as never, was = faults.count
  assert.throws(() => asked(part, () => { throw new Unclear('Nothing happened. It was not clear which thing.') }), Unclear); assert.equal(faults.count, was); assert.equal(asked(part, () => 'on'), 'on', 'it goes on')
  assert.equal(asked(part, () => { throw new TypeError('ours') }), undefined); assert.equal(faults.count, was + 1); assert.equal(asked(part, () => 'on'), undefined, 'a fault of ours still ends it until the next start')
})
test('an act that breaks when his legs are on the way already: the walk still ends, and his mind does not wait for it for ever', async t => {
  goesOn(t); t.mock.timers.enable({ apis: ['setTimeout'] })
  const l = life(t, [says(call('walk', { turn_degrees: 0, metres: 3 })), says(call('talk_to_yourself', { words: 'hm' }))]), walks = l.world.wild.walks
  l.world.wild.walks = () => { l.world.wild.walks = walks; throw new Error('a broken animal') }
  let free = false; void l.mind.think().then(() => { free = true }) // a thought ends when his body is free
  for (let i = 0; i < 50 && l.world.state.activity.kind !== 'walk'; i++) await turn()
  assert.equal(l.world.state.activity.kind, 'walk'); assert(!free)
  l.clock.at += 60_000; t.mock.timers.tick(60_000); for (let i = 0; i < 50 && !free; i++) await turn()
  assert(free); assert.equal(l.world.state.activity.kind, 'idle')
  const [did] = l.journal.steps.find(s => s.did?.length)!.did!; assert.equal(did!.result, 'You do not know what came of it.'); assert.equal(did!.ok, true)
  await l.mind.think(); const { tries } = JSON.parse(readFileSync(join(l.dir, 'talk.json'), 'utf8')) as { tries: number }
  assert.equal(tries, 0, 'nobody knows that it failed, so it is no failed try')
})

test('in a test a fault in an act comes out as it is', async t => {
  const l = life(t, [says(call('look_at', { target: 'sky' }))])
  l.world.lookAt = () => { throw new TypeError('broken') }
  await assert.rejects(l.mind.think(), /broken/)
})

/** A world with its real timers, on a clock that the test moves. */
function timed(t: TestContext, dir = newDir()) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_800_000_000_000 })
  const world = new World(dir), said: string[] = [], log = console.error
  console.error = (m: unknown) => { said.push(String(m)) }
  t.after(() => { console.error = log; world.stop(); faults.goOn = false })
  const go = (ms: number) => { for (let i = 0; i < ms; i += 1000) t.mock.timers.tick(1000) }
  return { world, said, go }
}
const PARTS: [string, (w: World) => () => void][] = [
  ['his habits', w => { const { habits } = w, was = habits.consider; habits.consider = () => { throw new TypeError('broken') }; return () => { habits.consider = was } }],
  ['the hedgehog', w => { const { wild } = w.state, { hog } = wild; delete (wild as { hog?: object }).hog; return () => { wild.hog = hog } }],
  ['the fox', w => { const { beasts } = w.wild, { d } = beasts, was = d.all; d.all = { fox: {} } as typeof was; w.state.woke = 1; beasts.arm(); return () => { d.all = was } }],
]
for (const [part, damage] of PARTS) {
  test(`a fault in a side part (${part}) does not end his life. The log has it once, and the part goes on later`, t => {
    faults.goOn = true
    const { world, said, go } = timed(t), beats = world.state.body.at
    const repair = damage(world)
    go(10 * 60_000)
    const mine = said.filter(m => m.includes(part))
    assert(mine.length >= 1 && mine.length <= 2, said.join('\n')); assert.equal(new Set(said).size, said.length, 'each kind once') // the step and the time until the next one can break in two places
    assert.match(mine[0]!, /^A side part of the world broke, and the world goes on without this step/)
    assert(world.state.body.at > beats, 'his body lives on')
    repair(); const before = said.length, { clock } = world, after = clock.after; let steps = 0
    Object.assign(world, { clock: { ...clock, after: (ms: number, f: () => void) => after(ms, () => { steps++; f() }) } })
    go(5 * 60_000); assert.equal(said.length, before); assert(steps > 5, 'the timers go on')
  })
  test(`in a test a fault in a side part (${part}) comes out`, t => {
    const { world, go } = timed(t)
    assert.throws(() => { damage(world); go(10 * 60_000) })
  })
}

test('a side part that breaks at once is not tried again and again: it waits a minute', t => {
  faults.goOn = true
  const { world, go } = timed(t); let tries = 0
  world.habits.consider = () => { tries++; world.state.habits.doing = { when: 'in the morning', act: 'drink', place: 'pool', step: 'walk', walked: true, told: 'no' }; throw new TypeError('broken') }
  go(10 * 60_000); assert(tries >= 8 && tries <= 11, `${tries}`); assert.equal(world.alone, false, 'he does not do a habit that did not begin')
})

const lines = (l: ReturnType<typeof life>) => l.sent.flatMap(p => textsOf(p.messages)).filter(x => /Berta/.test(x)).length
test('a 400 that is not about words leaves nothing out: a closed account, a picture, a long request', async t => {
  for (const why of ['400 This organization has been disabled.', '400 messages.0.content.0.image.source.base64: Could not process image', '400 prompt is too long: 210000 tokens > 200000 maximum']) {
    const l = life(t, Array.from({ length: 7 }, () => unread(why))); l.world.hear('My sister is called Berta', 'Ingrid')
    for (let i = 0; i < 7; i++) { await assert.rejects(l.mind.think()); assert.match(l.told(), /Berta/, why); assert.equal(l.world.state.unheard.length, 1, why) }
    assert(!existsSync(join(l.dir, HELD)))
  }
})

test('when the request fails also without the words, they were not the reason: all of it comes back, and stays', async t => {
  const l = life(t, [says(call('look_at', { target: 'moon' })), ...Array.from({ length: 9 }, () => unread())]); await l.mind.think()
  l.world.hear('My sister is called Berta', 'Ingrid')
  const said: string[] = []; for (let i = 0; i < 9; i++) await l.mind.think().catch((e: Error) => said.push(e.message))
  assert.equal(said.length, 9); assert.match(said[5]!, /So they are not the reason/); assert(said.slice(6).every(x => !/words/.test(x)))
  assert.equal(l.world.state.unheard.length, 1); assert(!existsSync(join(l.dir, HELD)))
  const all = l.sent.map(p => textsOf(p.messages).join('\n')), berta = all.map(x => /Berta/.test(x))
  assert.deepEqual(berta, [false, true, true, true, false, false, false, true, true, true], 'three times with them, three times without, and then with them again')
  await l.mind.think(); assert.match(l.told(), /Berta/); assert.match(l.told(), /moon/); assert.equal(l.world.state.unheard.length, 0)
})

test('a restart while words are left out loses nothing that somebody said', async t => {
  const l = life(t, [says(call('look_at', { target: 'moon' })), ...Array.from({ length: 4 }, () => unread())]); await l.mind.think()
  l.world.hear('My sister is called Berta', 'Ingrid')
  for (let i = 0; i < 4; i++) await assert.rejects(l.mind.think())
  assert.equal(l.world.state.unheard.length, 0); assert(existsSync(join(l.dir, HELD)))
  l.world.save(); l.world.stop()
  const b = life(t, [], { dir: l.dir, at: l.clock.at + 1000 }); assert.equal(b.world.state.unheard.length, 1); assert(!existsSync(join(l.dir, HELD)))
  await b.mind.think(); assert.match(b.told(), /says: "My sister is called Berta"/); assert.match(b.told(), /What came of the last things that you did/)
})

test('when older words were the reason, what somebody has just said still reaches him', async t => {
  const l = life(t), create = async (p: Anthropic.MessageCreateParamsNonStreaming) => { l.sent.push(structuredClone(p)); if (textsOf(p.messages).some(x => /strange words/.test(x))) throw unread(); return { usage: usage(), stop_reason: 'end_turn', content: [{ type: 'text', text: 'hm' }] } as unknown as Anthropic.Message }
  l.world.hear('strange words', 'Eve'); l.world.state.unheard = []; l.clock.at += 1000
  const mind = new Mind({ world: l.world, client: { messages: { create } }, purse: l.purse, see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 0, memory: l.memory, journal: l.journal })
  l.world.hear('My sister is called Berta', 'Ingrid')
  for (let i = 0; i < 4; i++) await assert.rejects(mind.think())
  await mind.think(); assert.equal(l.world.state.unheard.length, 1); const was = lines(l)
  await mind.think(); assert(lines(l) > was); assert.equal(l.world.state.unheard.length, 0); assert.doesNotMatch(l.told(), /strange/)
})

test('an animal that breaks in the middle does its first half one time, goes home for an hour, and the others go on', t => {
  faults.goOn = true
  const { world, said, go } = timed(t), s = world.state, now = world.now(), d = world.wild.beasts.d
  s.woke = now; s.body.food = 90; s.body.health = 100; s.heaps = [{ id: 'h1', x: s.x + 30, z: s.z, has: { fish: { n: 40, old: 0, wet: 0 } } }]
  const [h] = s.heaps, one = { path: [[h!.x, h!.z], [h!.x + 0.001, h!.z]], start: now - 9000, pace: 1, until: now, trust: 8, gained: 0, day: 0, good: 0, bad: 0, nature: 'bold', born: 0, span: 1e12, n: 1, name: null, met: false, next: 0 }
  d.all = { fox: { ...one, then: 'eat', job: 'steal', goal: 'h1' }, mouse: { ...one, den: d.at, then: 'away', job: 'home' } } as unknown as typeof d.all // the den of the fox is not in the file
  world.wild.beasts.arm(); const fish: number[] = []
  for (let i = 0; i < 6; i++) { go(61_000); fish.push(s.heaps.find(o => o.id === 'h1')?.has.fish?.n ?? 0) }
  assert(fish[0]! >= 39 && fish.every(n => n === fish[0]), `${fish}`)
  assert.equal(said.filter(m => /the fox/.test(m)).length, 1); const { fox, mouse } = d.all
  assert.deepEqual([fox!.job, fox!.then, fox!.mouth, fox!.goal], ['home', 'away', undefined, undefined]); assert(fox!.until > now + HOUR * 0.9)
  assert(mouse!.until > now, 'the mouse after it had its turn')
})
test('what the magpie has in its beak when it breaks is not lost', t => {
  faults.goOn = true
  const { world, go } = timed(t), s = world.state, now = world.now(), d = world.wild.beasts.d, thing = { id: 'ring', name: 'ring', x: 0, z: 0, mine: true } as unknown as NonNullable<typeof d.beak>
  s.woke = now; d.nests = []; d.beak = thing; d.all = { magpie: { mouth: 'ring', job: 'carry', then: 'sit', until: now, path: null, born: 0, span: 1e12 } } as unknown as typeof d.all
  world.wild.beasts.arm(); go(5000)
  assert.equal(d.beak, undefined); assert([...s.items, ...d.nests.flatMap(n => n.has)].some(i => i.id === 'ring'))
})

/** He stands at a place where his body begins a rest by itself, for the first time. */
function habit(t: TestContext) {
  faults.goOn = true
  const l = timed(t), { world } = l, s = world.state, told: string[] = []; s.seen = allSeen(); s.woke = world.now(); world.on('habit', (x: string) => { told.push(x) })
  const p = knownPlaces(s)[0]!; Object.assign(s, { x: p.stand[0], z: p.stand[1] })
  const doing = () => { s.habits.doing = { when: 'in the morning', act: 'rest', place: p.name, step: 'walk', walked: false, told: 'no', first: true } }
  return { ...l, s, told, doing }
}
test('he is told of a habit only when his body really began it, and one that breaks is not begun again each minute', t => {
  const { world, s, told, doing } = habit(t), { rest } = world
  world.rest = () => { throw new TypeError('broken') }
  doing(); assert.equal(world.habits.next(), false); assert.deepEqual(told, []); assert.equal(s.habits.doing, null); assert.equal(s.habits.ran, world.now(), 'the next habit waits as after a good one')
  world.rest = rest; doing(); assert.equal(world.habits.next(), true); assert.equal(told.length, 1); assert.match(told[0]!, /^Before you thought of it, you sat down/); assert.equal(s.activity.kind, 'rest')
})
test('a habit that breaks where his walk ends does not end the program, and his body and his mind are free', async t => {
  const { world, s, go, doing } = habit(t), was = faults.count
  s.activity = { kind: 'walk', path: [[s.x, s.z], [s.x + 1, s.z]], start: world.now(), to: 'another spot' }; world.goesOn()
  let free = false; void world.settled().then(() => { free = true })
  doing(); world.rest = () => { throw new TypeError('broken') }
  go(60_000); await Promise.resolve()
  assert(free); assert.equal(world.state.activity.kind, 'idle'); assert.equal(world.state.habits.doing, null); assert.equal(faults.count, was + 1)
})
test('what counts his habits can break: what happened is still written', t => {
  const { world, s, said } = habit(t)
  ;(s.habits as { all?: unknown }).all = undefined
  world.changed('Drank water'); assert.equal(s.events.at(-1)!.text, 'Drank water'); assert.equal(said.filter(m => /his habits/.test(m)).length, 1)
})

test('the hand waits a minute after a fault too', t => {
  faults.goOn = true
  const { world, go } = timed(t), hand = new Hand({ world, dir: '', journal: { on() {}, write() {} } as unknown as Journal }); let tries = 0
  t.after(() => hand.stop()); hand.tick = () => { tries++; throw new TypeError('broken') }
  go(60_000); assert.equal(tries, 1); go(60_000); assert.equal(tries, 2)
})

test('an act that leaves his body in something without an end: he stands, and has a timer again', t => {
  const { world, go } = timed(t), s = world.state; s.woke = world.now()
  s.activity = { kind: 'walk', start: world.now(), to: 'nowhere' } as unknown as typeof s.activity
  world.goesOn(); assert.equal(s.activity.kind, 'idle')
  s.relieved = 0; world.goesOn(); go(3000); assert.notEqual(world.state.activity.kind, 'idle', 'his body still does what it must')
})

test('a number counts what our code broke, and an act that broke is no failed thought', async t => {
  goesOn(t)
  const l = life(t, [says(call('look_at', { target: 'sky' }))]), was = faults.count
  const server = openMetrics({ world: l.world, journal: l.journal, purse: l.purse, safe: { kept: 0, backup: false, copied: 0, copyWorks: true, keep: () => {}, second: () => {} }, dir: l.dir, mind: () => l.mind, windows: () => 0 }).listen(0, '127.0.0.1')
  await new Promise(r => server.once('listening', r)); t.after(() => { server.close(); server.closeAllConnections() })
  l.world.lookAt = () => { throw new TypeError('broken') }
  await l.mind.think()
  l.world.wild.walks = l.world.wild.walks.bind(l.world.wild); l.world.wild.beasts.walks = () => { throw new TypeError('broken') }; l.world.wild.walks(); l.world.wild.walks()
  const text = await (await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/metrics`)).text()
  assert.match(text, new RegExp(`raccoon_faults_total ${was + 3}\n`)); assert.match(text, /raccoon_failed_thoughts_total 0\n/)
})

test('when the next timer of his body cannot be set, the old one still runs', t => {
  const { world, go } = timed(t), now = world.now(); world.state.woke = now
  const rest = { kind: 'rest', start: now, until: now + 2000 } as const
  world.acts({ ...rest }); assert.throws(() => world.acts({ kind: 'walk', start: now, to: 'nowhere' } as unknown as typeof rest))
  world.state.activity = { ...rest }; go(3000); assert.equal(world.state.activity.kind, 'idle')
})

test('a copy that was made while words waited does not bring him back to that time at the next start', async t => {
  const l = life(t, Array.from({ length: 3 }, () => unread())); l.world.hear('My sister is called Berta', 'Ingrid')
  for (let i = 0; i < 3; i++) await assert.rejects(l.mind.think())
  assert(existsSync(join(l.dir, HELD))); l.world.save()
  const copy = keep(l.dir, 'hours', l.clock.at)!; assert(!Object.keys(read(l.dir, copy).files).includes(HELD), 'no part of him')
  await l.mind.think(); assert(!existsSync(join(l.dir, HELD)))
  l.clock.at += MINUTE; l.world.writeDiary('This I thought after the copy'); l.world.save()
  assert.equal(heal(l.dir, l.clock.at), undefined); assert.match(readFileSync(join(l.dir, 'world.json'), 'utf8'), /after the copy/)
})

test('while the disk takes nothing, the words that waited stay in their file, and he hears them once', async t => {
  const l = life(t, Array.from({ length: 6 }, () => unread())); l.world.hear('My sister is called Berta', 'Ingrid')
  for (let i = 0; i < 5; i++) await assert.rejects(l.mind.think())
  l.world.save(); assert(existsSync(join(l.dir, HELD)))
  t.mock.method(console, 'error', () => {}); forLife({ mine: () => {} }); chmodSync(l.dir, 0o500)
  t.after(() => { chmodSync(l.dir, 0o700); forLife(undefined) })
  await l.mind.think().catch(() => {}); assert(unsaved()); assert.equal(l.world.state.unheard.length, 1); assert(existsSync(join(l.dir, HELD)), 'his world is not written yet')
  chmodSync(l.dir, 0o700); await l.mind.think(); assert.match(l.told(), /Berta/); l.world.save(); await l.mind.think(); assert(!unsaved()); assert(!existsSync(join(l.dir, HELD)))
  assert.equal(l.world.state.unheard.length, 0)
})

test('a voice ends the long wait after faults, but no request comes sooner than a minute after the one before it', async t => {
  quiet(t)
  const clock = new Virtual(nextAt(8)), dir = newDir(), world = new World(dir, clock.now, clock), tries: number[] = []; let good = false
  world.state.seen = allSeen(); t.after(() => world.stop())
  const client: Client = { messages: { async create() { tries.push(clock.now()); if (!good) throw new Error('down'); return { ...says({ type: 'text', text: 'hm' }), usage: usage(), stop_reason: 'end_turn' } as unknown as Anthropic.Message } } }
  const mind = new Mind({ world, client, purse: new Purse(dir, 1, clock.now), see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 120_000, memory: new Memory(dir), journal: new Journal(dir) }), end = new AbortController(); t.after(() => end.abort())
  void mind.live(end.signal)
  await clock.run(clock.now() + 150 * 60_000); assert(tries.length > 7)
  await clock.run(tries.at(-1)! + 5 * 60_000); const n = tries.length, at = clock.now()
  world.hear('Hello', 'Ingrid'); await clock.run(at + 1000); assert.equal(tries.length, n + 1, 'the voice ends the wait'); assert(tries.at(-1)! - at < 1000)
  // Each voice ends one wait, and many voices do not make many requests.
  for (let i = 0; i < 9; i++) { world.hear(`Are you there? ${i}`, 'Ingrid'); await clock.run(clock.now() + 5000) }
  assert.equal(tries.length, n + 1); await clock.run(at + 62_000); assert.equal(tries.length, n + 2)
  await clock.run(at + 20 * 60_000); assert.equal(tries.length, n + 2, 'words that wait since then are no new voice')
  good = true; world.state.unheard = []; world.hear('Now?', 'Ingrid'); await clock.run(clock.now() + 1000); assert.equal(tries.length, n + 3); assert.equal(mind.failed, 0); assert.equal(world.state.waits, null)
})

test('when ten words wait for him, the next ones are not taken, and none of the first ones goes', async t => {
  const l = life(t, []), w = l.world
  for (let i = 0; i < 10; i++) { assert(w.hear(`word ${i}`, 'Ingrid') > 0); l.clock.at += 1000 }
  const was = JSON.stringify([w.state.unheard, w.state.heard, w.state.events])
  assert.equal(w.hear('one more', 'Eve'), 0); assert.equal(JSON.stringify([w.state.unheard, w.state.heard, w.state.events]), was)
  await l.mind.think(); assert.match(l.told(), /word 0/); assert.match(l.told(), /word 9/); assert.doesNotMatch(l.told(), /one more/)
  assert(w.hear('one more', 'Eve') > 0)
  w.mortal = false; for (let i = 0; i < 12; i++) assert(w.hear(`x ${i}`) > 0); assert.equal(w.state.unheard.length, 10, 'without a mind nobody hears them, and the last ones stay for it')
})

test('a conversation that is over does not come back from a write that waited for the disk', t => {
  quiet(t); forLife({ mine() {} }); t.after(() => forLife(undefined))
  const dir = newDir(), file = new TalkFile(dir, 'x'), talk = { thought: 1, at: 1, system: '', tools: [], talk: [{ role: 'user' as const, content: 'old' }], results: [], told: [], known: [], lines: [], day: 1, before: [] }
  chmodSync(dir, 0o500); file.save(talk); assert(unsaved())
  file.drop(); chmodSync(dir, 0o700); save(join(dir, 'other.json'), 1)
  assert(!unsaved()); assert(existsSync(join(dir, 'other.json')) && !existsSync(join(dir, 'talk.json'))); assert.equal(file.load(), undefined)
})

test('what was said before his death does not come to him after it', async t => {
  const l = life(t, Array.from({ length: 4 }, () => unread())); l.world.hear('My sister is called Berta', 'Ingrid')
  for (let i = 0; i < 4; i++) await assert.rejects(l.mind.think())
  l.clock.at += HOUR; l.world.state.back = [{ at: l.clock.at, of: 'cold' }] as never; l.world.save(); l.world.stop()
  const b = life(t, [], { dir: l.dir, at: l.clock.at + 1000 }); assert.equal(b.world.state.unheard.length, 0); assert(!existsSync(join(l.dir, HELD)))
})

// ---- tools/faults.ts: the silent faults of the world, in small lives that nobody lived

type Did = [name: string, input: object, result: string]
/** A thought: minutes after the one before it, what he read, what he did, and what he said to himself. */
type Made = { after?: number; read?: string; did?: Did[]; self?: string }
const MORNING = 1_900_000_000_000 - ((1_900_000_000_000 - 6 * 3_600_000) % DAY) + 8 * HOUR
function lifeOf(all: Made[], files: Record<string, unknown> = {}): Life {
  const dir = newDir()
  let at = MORNING
  const steps = all.map((o, i) => ({ id: i + 1, at: at += (o.after ?? 5) * MINUTE, kind: 'thought', feeling: 'good', mood: 60, place: '', self: o.self ? [o.self] : [], did: (o.did ?? []).map(([name, input, result]) => ({ name, input, result, ok: true })) }))
  mkdirSync(join(dir, 'raw'))
  writeFileSync(join(dir, 'journal.jsonl'), `${steps.map(s => JSON.stringify(s)).join('\n')}\n{"id":99,"at`) // a crash cut the last line
  writeFileSync(join(dir, 'raw', '2030-01-01.jsonl'), all.map((o, i) => JSON.stringify({ id: i + 1, sent: [`Now:\n${o.read ?? 'You are at the stream.'}`], answer: [] })).join('\n'))
  for (const [f, v] of Object.entries(files)) writeFileSync(join(dir, `${f}.json`), JSON.stringify(v))
  return lifeIn(dir)
}
const many = (n: number, f: (i: number) => Made) => Array.from({ length: n }, (_, i) => f(i)), whats = (all: { what: string }[]) => all.map(f => f.what).join('\n')

test('faults 1: a work with another name, and a walk to his own store', () => {
  const l = lifeOf([
    { did: [['try', { action: 'dig', things: ['1 stick'], idea: 'an open spot for a fire' }, 'You began the garden bed, for a long time.']] },
    { after: 120, did: [['go_on', { thing: 'the spot' }, 'You went on with the garden bed.']] },
    { after: 60, did: [['try', { action: 'weave', things: ['6 reeds'], idea: 'a mat to lie on' }, 'You began the mat of reeds.']] },
    { did: [['walk_to', { target: 'herbs' }, 'You walked to the herbs.']] },
    { read: 'On the drying rack: 4 bunches of herbs (wet).', did: [['walk_to', { target: 'stream' }, 'You walked to the stream.']] },
    { did: [['walk_to', { target: 'herbs' }, 'You walked to the herbs.']] },
    { read: 'On the drying rack: 4 bunches of herbs (wet).', did: [['eat', { what: 'herbs' }, 'You ate 1 bunch of herbs.']] },
  ]), all = meant(l)
  assert.deepEqual(all.map(f => [f.times, /garden bed|own store/.exec(f.what)?.[0]]), [[2, 'garden bed'], [1, 'own store']], whats(all))
  assert(all[0]!.hours! > 2.9 && all[0]!.hours! < 3.1, String(all[0]!.hours))
})
test('faults 2: the same poor result three times in two days, not over many days and not what works', () => {
  const slides: Did = ['put_down', { what: '2 poles', on: 'row of leaning sticks' }, 'It slides down from the row of leaning sticks. 2 poles lie on the ground beside you now.'], hangs: Did = ['put_down', { what: 'herbs', on: 'drying rack' }, '1 bunch of herbs hangs on the drying rack now. The wind goes round it.']
  assert.match(whats(again(lifeOf(many(3, () => ({ did: [slides] }))))), /put_down, frame, fell apart/)
  assert.equal(again(lifeOf(many(3, () => ({ after: 36 * 60, did: [slides] })))).length, 0)
  assert.equal(again(lifeOf(many(6, () => ({ did: [hangs] })))).length, 0)
  assert.match(whats(again(lifeOf(many(8, i => ({ did: [i % 2 ? ['pick_up', { thing: 'roots' }, 'You have 3 roots now.'] : ['put_down', { what: '3 roots', on: 'basket' }, '3 roots are in the basket now, and it stands beside you.']] }))))), /laid roots down and soon took/)
})
test('faults 3: he waits for food that does not change', () => {
  const rest: Did = ['rest', { minutes: 120 }, 'You rested.'], self = 'I wait until the roots are dry.', wait = (how: string[]) => idle(lifeOf(how.map((h, i) => ({ after: i ? 120 : 5, read: `In the basket: 4 roots${h}.`, self, did: [rest] }))))
  const [f, ...no] = wait(['', '', ''])
  assert.equal(f?.times, 2); assert.match(f!.what, /waited for his roots/); assert.equal(no.length, 0)
  assert.equal(wait([' (wet)', ' (still damp)', ' (almost dry)']).length, 0)
})
test('faults 4: a field, a word, a part and an act that the code knows and the life does not', () => {
  const code = [
    { file: 'src/server/trails.ts', code: "/** Only with \"trails\". */\nexport type Path = {\n  id: string; at: number; n: number\n  worn?: true // so often he went\n  old?: true\n  by: 'legs' | 'wheel' | 'boat'\n}\nconst A = 'The grass is flat here.', B = `Your ${x} is bare now.`, C = 'Nothing grows on this path.'\n" },
    { file: 'src/server/usual.ts', code: "const DOES = (name: string) => name === 'gather'\n" },
  ], paths = many(40, () => ({})).map((_, i) => ({ id: `p${i}`, at: i, n: 1, by: i % 2 ? 'legs' : 'wheel', ...(i > 30 && { old: true }) }))
  const takes = many(24, i => ({ did: [i % 2 ? ['gather', { what: 'sticks' }, 'You have 2 sticks now.'] : ['pick_up', { thing: 'sticks' }, 'You have 2 sticks now.']] as Did[] })), look = (l: Life) => silent(l, { code, born: () => undefined, events: [] })
  const all = look(lifeOf(takes, { trails: { paths } })), says = whats(all)
  assert.match(says, /Path, 40 times in trails\.paths\. Never there: "worn" \(line 4\); "by" was never boat\./)
  assert.match(says, /"trails" is on, and none of its 3 lines/)
  assert.match(says, /gather and pick_up alike.*src\/server\/usual\.ts:1\./)
  const heard = look(lifeOf(takes.map(o => ({ ...o, read: 'The grass is flat here.' })), { trails: { paths } }))
  assert.doesNotMatch(whats(heard), /none of its/)
  assert.match(whats(look(lifeOf(takes))), /No sign that these parts are on: trails/)
  assert.deepEqual(typesIn(code[0]!.code, 'a.ts')[0]!.fields.map(f => f.name), ['id', 'at', 'n', 'worn', 'old', 'by'])
})
test('faults 5: a line that stands all day, also when the way to it is another one', () => {
  const ways = ['to your left', 'behind you'], l = lifeOf(many(30, i => ({ read: `You are hungry.\n${i % 3 ? `Two stones lie far from here, ${ways[i % 2]}, where you last saw them.` : ''}\n${i % 3 ? '' : 'An owl calls in the dark tree.'}` }))), all = stands(l)
  assert.equal(all.length, 1, whats(all)); assert.equal(all[0]!.times, 20); assert.match(all[0]!.examples[0]!, /Two stones/)
})
test('faults 6: two texts that cannot both be true', () => {
  const both = contrary(lifeOf([{ read: 'In your paws you have two sticks.\nIt still takes sticks or poles, and you have no sticks or poles here.' }]))
  assert.match(whats(both), /One text said both of stick/)
  assert.match(whats(contrary(lifeOf([{ read: 'In a basket that stands there (close, to your left): 2 roots.', did: [['go_on', { thing: 'basket' }, 'There is no "basket" beside you.']] }]))), /both of basket/)
  assert.match(whats(contrary(lifeOf([{ read: 'Here at home you have a fish to eat.\nOn the drying rack: 2 fish (wet).' }]))), /how many fish/)
  assert.equal(contrary(lifeOf([{ read: 'The fire burns.' }, { read: 'The fire is out.' }, { read: 'What stands here: mat of reeds (close, behind you).', did: [['gather', { what: 'reeds' }, 'There are no reeds within reach.']] }])).length, 0)
  assert.deepEqual(claimsIn('The drying rack is whole.').map(c => [c.of, c.is]), [['drying rack', 'whole']])
})
test('faults 7: what goes away without a word, and food that gets old at once', () => {
  const rack = (t: string): Made => ({ read: `On the drying rack: ${t}.` })
  assert.match(whats(lost(lifeOf([rack('4 roots'), rack('2 roots')]))), /roots went away from the drying rack/)
  assert.equal(lost(lifeOf([{ ...rack('4 roots'), did: [['eat', { what: '2 roots' }, 'You ate 2 roots.']] }, rack('2 roots')])).length, 0)
  assert.match(whats(lost(lifeOf([{ read: 'In the fish trap: 1 fish.' }, { after: 900, read: 'In the fish trap: 3 fish (they smell old).' }]))), /got old before he used it, up to 3 at the same moment/)
  const world = { built: [{ id: 'b1', name: 'tray' }], heaps: [{ id: 'h1', in: 'b1', has: { fish: { n: 2, old: 0.9 } } }] }
  assert.match(whats(lost(lifeOf([{}], { world }))), /2 fish in his tray went bad/)
})
test('faults 8: a step of his plan with many acts that does not move', () => {
  const read = 'You work on this: To have food. The step that is open: Dry the roots in the wind. On the way you found out: It is hard.', turn: Did = ['put_down', { what: 'roots' }, '3 roots lie on the ground beside you now.']
  const [f] = stuck(lifeOf(many(14, () => ({ after: 60, read, did: [turn] }))))
  assert.equal(f?.times, 14); assert.match(f!.what, /"Dry the roots in the wind\."/)
  assert.equal(stuck(lifeOf(many(5, () => ({ after: 60, read, did: [turn] })))).length, 0)
})
test('faults: the report has the most hours first, a quiet life has nothing in it, and nothing of the folder changes', () => {
  assert.equal([1, 2, 3, 5, 6, 7, 8].flatMap(n => CHECKS[n]![1](lifeOf([{ did: [['drink', {}, 'You drank water.']] }, {}]))).length, 0)
  const text = report([{ check: 5, what: 'a line', times: 90, examples: [] }, { check: 2, what: 'short', times: 9, hours: 0.5, examples: [] }, { check: 1, what: 'long', times: 1, hours: 3, examples: ['one'], where: 'a.ts:1' }])
  assert.deepEqual([...text.matchAll(/\] (a line|short|long)/g)].map(m => m[1]), ['long', 'short', 'a line']); assert.match(text, /\n5 A line that always stands: 1/)
  assert.deepEqual([...storesIn('On the drying rack: 1 fish (almost dry), 2 vines and 10 bunches of herbs (wet).').get('drying rack')!].map(o => [o.k, o.n, o.how]), [['fish', 1, 'almost dry'], ['vine', 2, ''], ['herbs', 10, 'wet']])
  assert.doesNotMatch(readFileSync(join(import.meta.dirname, '../tools/faults.ts'), 'utf8'), /writeFile|appendFile|unlink|rmSync|mkdir/)
})
