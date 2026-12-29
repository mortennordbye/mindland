/** With "quiet" a go can be without words. All that reads his words has to know what to do then: his last words, his night, his wishes, his memory, and the box in the window. Without it each word is as before. */
import { SEED } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { Purse } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind, type Client } from '../src/server/mind.ts'
import { onMind } from '../src/server/onmind.ts'
import { lastWords } from '../src/server/talk.ts'
import { ownOf } from '../src/server/wrapped.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { growsIn, setGrow, type Grow } from '../src/shared/grow.ts'

assert(SEED)
const BORN = Date.UTC(2027, 3, 1), START = BORN + 3 * DAY + until(10, BORN), ON: Grow[] = ['drive', 'needs', 'pace', 'sense', 'turns', 'voice', 'rows'], HEAD = 'in_your_head'
type Sent = Anthropic.MessageCreateParamsNonStreaming
const call = (name: string, input: object) => ({ type: 'tool_use', id: `${name}${Math.random()}`, name, input })
/** His real mind in his real world, with answers that we write. */
function life(t: TestContext, more: Grow[] = [], dir = mkdtempSync(join(tmpdir(), 'ai-quiet-'))) {
  setGrow([...ON, ...more]); let at = START; const world = new World(dir, () => at, { now: () => at, after: () => () => {}, wait: () => Promise.resolve() }), memory = new Memory(dir), journal = new Journal(dir), sent: Sent[] = [], replies: object[][] = []
  world.mortal = false; if (!world.state.lastThought) Object.assign(world.state, { born: BORN, events: [], woke: START - 3 * HOUR })
  t.after(() => { world.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  const well = () => { Object.assign(world.state.body, { at, food: 90, water: 90, warm: 80, health: 100, wet: 0, sick: 0, fear: 0, hurt: 0 }); Object.assign(world.state, { drank: at, relieved: at, washed: at, waits: null }); if (world.state.activity.kind !== 'sleep') world.state.activity = { kind: 'idle' } }; well()
  const client: Client = { messages: { async create(p) { sent.push(structuredClone(p)); const content = replies.shift() ?? []; if (!content.length) throw new Error('No line'); return { content, stop_reason: content.some(b => 'name' in b) ? 'tool_use' : 'end_turn', usage: { input_tokens: 100, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } as unknown as Anthropic.Message } } }
  const mind = new Mind({ world, client, purse: new Purse(dir, 1, () => at), see: async () => Buffer.from('x'), name: 'Test', model: 'claude-haiku-5-5', gap: 0, memory, journal, long: false })
  return { world, memory, mind, journal, sent, dir, now: () => at, go: (h: number) => { at += h * HOUR }, think: async (...content: object[]) => { replies.push(content); well(); await mind.think() } }
}
const turn = (words?: string) => call('turn', { ...(words && { [HEAD]: words }), degrees: 10 }), last = (p: Sent) => JSON.stringify(p.messages.at(-1))

test('the switch: off, each tool is as before; on, only the place for his words is another one, and he can leave it out', async t => {
  assert.throws(() => growsIn('quiet'), /needs/)
  const a = life(t); await a.think(turn('Cold.')); const b = life(t, ['quiet']); await b.think(turn())
  const tools = (p: Sent) => p.tools as Anthropic.Tool[], was = tools(a.sent[0]!), is = tools(b.sent[0]!), props = (o: Anthropic.Tool) => o.input_schema.properties as Record<string, { description: string }>
  assert.deepEqual(is.map(o => o.name), was.map(o => o.name)); assert.deepEqual(b.sent[0]!.system, a.sent[0]!.system)
  for (const [i, o] of is.entries()) {
    const old = was[i]!
    if (!(HEAD in props(old))) { assert.deepEqual(o, old); continue }
    assert(old.input_schema.required!.includes(HEAD) && !o.input_schema.required!.includes(HEAD), o.name)
    assert.equal(Object.keys(props(o))[0], HEAD); assert.match(props(o)[HEAD]!.description, /^A few words that slip out of you while your paws work\. Mostly none do: then leave it out\./)
    assert.deepEqual({ ...o, input_schema: { ...o.input_schema, properties: { ...props(o), [HEAD]: props(old)[HEAD] }, required: [HEAD, ...o.input_schema.required!] } }, old)
  }
  assert.match(props(was.find(o => o.name === 'walk_to')!)[HEAD]!.description, /^What you mutter while you do it/)
})

test('his last words go over to the next conversation with their own time, also when he said nothing after them', async t => {
  for (const on of [true, false]) {
    const l = life(t, on ? ['quiet'] : []); await l.think(turn('I left the poles by the brook.')); l.go(0.5); await l.think(turn()); l.go(0.5)
    await l.think().catch(() => {}); await l.think(turn()) // no answer came, so his thoughts begin again
    const says = last(l.sent.at(-1)!); assert.equal(says.includes('Your last words to yourself: \\"I left the poles by the brook.\\"'), on)
  }
  const l = life(t, ['quiet']); await l.think(turn('I left the poles by the brook.')); l.go(5); await l.think(turn()); await l.think().catch(() => {}); await l.think(turn())
  assert(!last(l.sent.at(-1)!).includes('Your last words'), 'words of five hours ago are no last words')
  const talk = [{ role: 'assistant' as const, content: [turn('Damn cold.')] }, { role: 'user' as const, content: 'x' }, { role: 'assistant' as const, content: [turn()] }] as Anthropic.MessageParam[]
  setGrow(growsIn([...ON, 'learns', 'lore', 'wise', 'quiet'].join())); assert.equal(lastWords(talk), 'Damn cold.'); setGrow(ON); assert.equal(lastWords(talk), '')
})

test('the night reads what came of a go without words, and not "You tried something"', async t => {
  const night = async (more: Grow[]) => {
    const l = life(t, more); await l.think(call('put_down', { what: 'fish' })); await l.think(call('put_down', { [HEAD]: 'Damn.', what: 'fish' }))
    l.go(12); Object.assign(l.world.state, { activity: { kind: 'sleep', start: l.now(), until: l.now() + 8 * HOUR } }); await l.mind.dream().catch(() => {})
    return JSON.stringify(l.sent.at(-1)!.messages)
  }
  const was = await night([]), is = await night(['quiet'])
  assert.match(was, /You tried something\. What came of it: You have no fish/); assert(!is.includes('You tried something')); assert.match(is, /: You have no fish in your paws/); assert.match(is, /To yourself: Damn\. What came of it: You have no fish/)
})

test('the window: his last words with their time, and what he does without a word', async t => {
  const l = life(t, ['quiet']); await l.think(turn("My back hurts. I'll rest at the brook soon.")); const cares = () => ({ state: l.world.state, now: l.now() }), box = () => onMind(l.journal, l.memory.wishes, BORN, undefined, cares())!
  assert.equal(box().silent, undefined); assert.match(box().next[0]!.text, /rest at the brook/i)
  l.go(0.5); await l.think(call('gather', { what: 'sticks' }))
  const m = box(); assert.equal(m.words, "My back hurts. I'll rest at the brook soon."); assert.equal(m.clock, '10:00'); assert.deepEqual(m.silent, { clock: '10:30', does: 'Gather sticks' })
  assert.deepEqual(m.next, [], 'what he wanted soon can be done already')
  setGrow(ON); assert.equal(box().silent, undefined, 'off, the box is as before'); setGrow([...ON, 'quiet'])
  assert.equal(ownOf(l.journal.steps.toReversed(), [], BORN, l.now() + 1).thought?.text, m.words, 'and the story of his day has only real words')
})

test('a wish: poles that he takes without a word right after he said what they are for still count for it', async t => {
  const says = async (first: string, more: Grow[] = ['quiet']) => {
    const l = life(t, more), { wishes } = l.memory, a = wishes.add('Weave a basket', '', l.now(), BORN)!, w = wishes.add('Build a house', '', l.now(), BORN)!
    wishes.plan(w, [{ text: 'Bring poles for the house' }], false, 0); wishes.plan(a, [{ text: 'Gather reeds' }], true, 0); l.go(30); await l.think(turn()); wishes.workOn(a, l.now())
    const seen: string[] = [], chose = wishes.chose.bind(wishes); wishes.chose = (...o) => { seen.push(o[0].text); return chose(...o) }
    l.world.state.carry = { pole: { n: 2, old: 0, wet: 0 } }
    await l.think(turn(first)); await l.think(call('put_down', { what: 'poles' })); const did = l.journal.steps.at(-1)!.did![0]!; assert.equal(did.ok, true, did.result); return seen
  }
  assert.deepEqual(await says('These poles are for the house.'), ['Build a house']); assert.deepEqual(await says('Damn cold.'), []); assert.deepEqual(await says('These poles are for the house.', []), [])
})
