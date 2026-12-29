/** With "idle" a rest has room for what his paws and his mouth do, and the world does it when it can. In a free moment he sees at times what lies there for no use, and his night may name one such thing. */
import { SEED } from './home.ts' // first: always the same land
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { Purse } from '../src/server/cost.ts'
import { DayList } from '../src/server/daylist.ts'
import { Idle, realOf, shown } from '../src/server/idle.ts'
import type { Interests } from '../src/server/interests.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind, type Client } from '../src/server/mind.ts'
import { actWords } from '../src/server/onmind.ts'
import { isFact } from '../src/server/said.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { setGrow, type Grow } from '../src/shared/grow.ts'
import { allSeen } from '../src/shared/seen.ts'
import { doing } from '../src/web/words.ts'
import { Virtual } from '../tools/virtual.ts'

assert(SEED)
const DAY0 = Date.UTC(2027, 3, 1), T0 = DAY0 + until(10, DAY0), ON: Grow[] = ['drive', 'needs', 'pace', 'learns', 'lore', 'sense', 'wise', 'interest', 'between']
let ids = 0
const call = (name: string, input: object = {}) => ({ type: 'tool_use', id: `${name}${ids++}`, name, input }), sits = (meanwhile: string, minutes = 5) => call('rest', { minutes, meanwhile })
function life(t: TestContext, more: Grow[] = ['idle'], dir = mkdtempSync(join(tmpdir(), 'ai-idle-'))) {
  setGrow([...ON, ...more]); t.mock.method(Math, 'random', () => 0.5)
  const clock = new Virtual(T0), world = new World(dir, clock.now, clock), memory = new Memory(dir), journal = new Journal(dir), sent: Anthropic.MessageCreateParamsNonStreaming[] = []
  t.after(() => { world.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  let reply: object[] = []
  const client: Client = { messages: { async create(p) { sent.push(structuredClone(p)); return { content: reply.length ? reply : [{ type: 'text', text: 'Hm.' }], usage: { input_tokens: 100, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }, stop_reason: reply.some(b => 'name' in b) ? 'tool_use' : 'end_turn' } as unknown as Anthropic.Message } } }
  world.mortal = false; Object.assign(world.state, { born: T0 - 10 * DAY, woke: T0 - HOUR, seen: allSeen(), events: [], items: [], heaps: [] })
  const mind = new Mind({ world, client, purse: new Purse(dir, 1, clock.now), see: async () => Buffer.from('x'), name: 'Test', model: 'claude-haiku-5-5', gap: 0, memory, journal, long: false })
  const think = async (...acts: object[]) => {
    const s = world.state; Object.assign(s.body, { at: clock.now(), food: 90, water: 90, warm: 80, health: 100, calm: 80, company: 80, purpose: 80, sick: 0, fear: 0 }); Object.assign(s, { waits: null, drank: clock.now(), relieved: clock.now(), washed: clock.now(), fun: { at: clock.now(), level: 80 } })
    reply = acts; let done = false, bad: unknown; mind.think().catch(e => { bad = e }).finally(() => { done = true }); await clock.run(clock.now() + 12 * HOUR, () => done); if (bad) throw bad
    return { told: [sent.at(-1)!.messages.at(-1)!.content].flat().filter(b => typeof b !== 'string').flatMap(b => (b.type === 'text' ? [b.text] : [])).join('\n'), out: journal.steps.findLast(o => o.kind === 'thought')!.did!.map(d => d.result) }
  }
  const lay = (id: string, name: string) => { const s = world.state; s.items = [...s.items, { id, name, x: s.x + 0.5, z: s.z, mine: true }] }
  return { dir, clock, world, memory, mind, sent, think, lay, says: (text: string) => { reply = [{ type: 'text', text }] }, go: (h: number) => clock.run(clock.now() + h * HOUR), events: () => world.state.events.map(e => e.text), idle: () => world.grown.part<Idle>('idle')! }
}

test('which of his words the world can do', () => {
  for (const [t, act] of [['I blow the whistle', 'blow'], ['trying the wooden whistle, once', 'blow'], ['toss a stone into the stream', 'throw'], ['stacking stones', 'stack']] as const) assert.equal((realOf(t) as { action?: string }).action, act, t)
  assert.deepEqual(realOf('hum "over the hill and home"'), { sing: 'over the hill and home' }); assert.deepEqual(realOf('watching the fire and humming'), { sing: 'Hm, hm, hmm' })
  for (const t of ['turning a leaf in my paws', 'rolling a pebble', 'thinking about the whistle', 'looking at the whistle', 'nothing', 'I do not sing', 'chewing a grass stem', 'cleaning the whistle', 'tossing a stone from paw to paw', 'whistling through my teeth']) assert.equal(realOf(t), undefined, t)
  assert.equal(shown('Turning a leaf in my paws.'), 'turning a leaf in his paws'); assert.equal(shown('nothing'), undefined); assert.equal(shown(undefined), undefined)
})
/** What he answered in a test of the forms, all of it. Only the first one is an act of the world. */
const ANSWERS = [
  'hum a little tune while I watch the flames lick the sticks',
  'listening to the drops tapping on the fern roof',
  'look at the blue tit hopping in the low branches',
  'look at the blue tit hopping in the thin branches of the tree beside me',
  'look at the blue tit hopping in the thin branches',
  'look at the blue tit in the thin branches above me',
  'look at the blue tit in the thin branches',
  'look at the dog, and wait to see if it comes nearer',
  'look at the dog, keeping my paws still and my voice low',
  'look at the dog',
  'look at the drops tapping on the roof, first here, then there',
  'look at the drops tapping the roof, first here, then there',
  'look at the fire and watch the sparks go up into the dark',
  'look at the fire, watching the sparks climb up into the dark',
  'look at the fire, watching the sticks catch and the sparks go up into the dark',
  'look at the rain tapping on the roof, first here, then there',
  'look at the robin hopping in the thin branches near me',
  'look at the robin hopping in the thin young trees',
  'look at the robin in the low dead branches',
  'look at the robin on the low branch, and let it be',
  'look at the robin on the thin dead branch',
  'look at the water and the fish trap lying in the stream',
  'look at the water running over the stones and listen to its small sounds',
  'look at the water running over the stones, and listen to its small sounds',
  'look at the water running over the stones, and the fish trap lying in it',
  'look at the water running over the stones',
  'looking at the flames and listening to the blackbird above',
  'poking the fire now and then with a stick, listening to the blackbird',
  'poking the fire now and then with a stick, watching the sparks go up',
  'pulling at a long blade of grass, turning it between my paws',
  'pulls a stem of long grass through my fingers',
  'turning a bit of dry grass over in my paws, watching the flames',
  'turning a blade of long grass between my fingers, watching the robin',
  'turning a dark smooth stone over in my paws, slowly',
  'turning a dark smooth stone over in my paws',
  'turning a dry leaf over in my paws, watching the dog from the corner of my eye',
  'turning a dry reed over in my paws and watching the fire',
  'turning a dry stick in my paws, watching the sparks go up into the dark',
  'turning a dry stick over in my paws, poking the embers now and then',
  'turning a dry stick over in my paws, slowly',
  'turning a long blade of grass over in my paws, picking at its edge',
  'turning a long grass stem between my paws',
  'turning a small stick over in my paws',
  'turning a small stone over and over in my paws, watching the water',
  'turning a smooth pebble over in my paws, watching the water',
  'turning a smooth stone over in my paws, and watching the drops tap the roof',
  'turning the pine cone over in my paws',
  'turning the wooden whistle over in my paws, watching the robin',
  'turns a stick in my paws and feeds the fire now and then',
  'watch the drops tap on the roof, first here, then there',
  'watching the blue tit hop in the thin branches above',
  'watching the drops fall one step off, turning a small stone in my paws',
  'watching the robin hop about in the grass, turning a dry stick over in my paws',
  'watching the robin hop about the thin branches, paws loose in my lap',
  'watching the robin hop in the grass, turning a fern frond over in my paws',
  'watching the robin hop in the thin grass',
  'watching the robin, turning a dry leaf over in my paws',
  'watching the wind move the herbs on the rack',
  'watching the wind ruffle the water, fur still wrong way',
]
test('what sounds like an act and is none stays with his paws', () => {
  assert.equal(ANSWERS.length, 59); assert.deepEqual(ANSWERS.filter(t => realOf(t)), [ANSWERS[0]]); assert.deepEqual(realOf(ANSWERS[0]!), { sing: 'Hm, hm, hmm' })
  for (const t of ['tossing a small stone up and catching it', 'tossing a stone, catching it', 'tossing a pebble up and down', 'turning a stick while the blackbird sings', 'the blackbird sings above me, my paws are still', 'poking the fire while the kettle hums', 'flicking water at the stones', 'flicking ash off a stone', 'throwing bits of bark past the stone', 'leaning on the pile of stones', 'trying to whistle back at the blackbird', 'playing with the whistle in my paws', 'blowing on my paws beside the whistle', 'throwing a stone for the dog', 'toss a dark smooth stone from one paw to the other', 'tossing the stone between my paws', 'chuck a stone at the damn squirrel', 'throw my flint stone away', 'rolling a stone and flicking it', 'humming in my head']) assert.equal(realOf(t), undefined, t)
  for (const [t, act] of [['skipping stones on the stream', 'throw'], ['throwing a small stone away', 'throw'], ['blowing softly into the wooden whistle', 'blow'], ['balancing pebbles on each other', 'stack']] as const) assert.equal((realOf(t) as { action?: string })?.action, act, t)
})
test('stones of a pile stay where they lie: only those in his paws fly or stand on each other', async t => {
  const l = life(t), s = l.world.state, pile = { id: 'h9', x: s.x + 0.6, z: s.z, has: { stone: { n: 5, old: 0, wet: 0 } } }; s.heaps = [pile]
  for (const words of ['stacking stones', 'throwing a stone']) { const { out } = await l.think(sits(words)); assert.match(out[0]!, /^You rested/); assert.equal(l.world.state.heaps[0]!.has.stone!.n, 5, words) }
  l.world.state.carry = { stone: { n: 4, old: 0, wet: 0 } }; await l.think(sits('stacking stones')); assert.equal(l.world.state.heaps[0]!.has.stone!.n, 5); assert.equal(l.world.state.carry.stone!.n, 4)
  l.world.state.heaps = []; await l.think(sits('stacking stones')); assert.equal(l.world.state.carry.stone?.n, 1); assert(l.events().some(e => /^Put stones on each other/.test(e)))
})
test('he sits and turns a leaf: it is shown, it gives him nothing, and it goes no further than words', async t => {
  const l = life(t), { world } = l; let seen = ''; world.on('change', () => { if (world.state.activity.kind === 'rest') seen = doing(world.state) })
  const { out } = await l.think(sits('turning a leaf in my paws')); assert.match(out[0]!, /^You rested/); assert.match(seen, /^Resting until .*, turning a leaf in his paws$/); assert.deepEqual([world.state.carry, world.state.items], [{}, []])
  assert.equal(actWords('rest', { minutes: 5, meanwhile: 'turning a leaf in my paws' }), 'Rest, turning a leaf in his paws'); assert.equal(actWords('rest', { minutes: 5 }), 'Rest')
})
test('he sits and blows his whistle: it sounds. Without a whistle he only rests, and hears of no fault', async t => {
  const l = life(t); l.lay('whistle', 'wooden whistle'); const { out } = await l.think(sits('blowing the whistle')); assert.match(out[0]!, /^A high, soft note comes out of the whistle\. You rested/); assert(l.events().some(e => /^Blew into a wooden whistle/.test(e)))
  const m = life(t), is = await m.think(sits('blowing the whistle')); assert.match(is.out[0]!, /^You rested/); assert(!m.events().some(e => /whistle|Tried/.test(e)))
  const h = life(t), hums = await h.think(sits('humming')); assert.match(hums.out[0]!, /^You rested/); assert(h.world.state.said?.song); assert(h.events().includes('Sang a song'))
})
test('what the whistle did is the answer to his own question about it', async t => {
  const l = life(t), asks = l.world.grown.part<Interests>('interest')!; l.lay('whistle', 'wooden whistle'); const q = { about: 'thing:whistle', words: 'It is mine.', question: 'what sound comes out of the whistle', found: [], born: T0, fed: T0, same: 0, heard: [] }
  ;(asks.all as object[]).push(q); await l.think(sits('turning the whistle in my paws')); assert.deepEqual(q.found, []); await l.think(sits('blowing the whistle')); assert.match(String(q.found[0]), /breath makes a sound in a wooden whistle\.$/)
})
test('a voice in the middle of it ends it, and he does not sit down after it', async t => {
  const l = life(t); l.lay('whistle', 'wooden whistle'); l.clock.after(3000, () => l.world.hear('Hello', 'Ola')); await l.think(sits('blowing the whistle', 60)); assert(!l.events().includes('Sat down to rest'), l.events().join('; '))
})
test('in a free moment he sees what lies there, twice a day at most and never two in a row', async t => {
  const l = life(t); l.lay('whistle', 'wooden whistle'); l.world.state.fires = [{ x: l.world.state.x, z: l.world.state.z + 1, until: T0 - HOUR, coal: 3 }] as never
  const LINE = /The wooden whistle lies beside you\.|Charcoal lies in the ash beside you\. It leaves black lines on what it touches\./, all: string[] = []; let n = 0, row = 0
  for (let i = 0; i < 20; i++) { const { told } = await l.think(call('rest', { minutes: 1, meanwhile: 'nothing' })), m = LINE.exec(told); if (m) { all.push(m[0]); n++; assert.equal(row, 0, 'not in the thought after one'); row = 1; assert(isFact(m[0])) } else row = 0; await l.go(0.5) }
  assert.equal(n, 2); assert.equal(new Set(all).size, 2, 'and not the same one again')
  const free = [[{ name: 'rest', ok: true }]]; assert.equal(l.idle().passing([], free), undefined); const m = life(t), p = m.idle(); m.lay('whistle', 'wooden whistle'); await m.think(); assert.match(p.passing(['If I can call someone with my whistle.'], free)!.text, /^(?:The wooden whistle lies beside you\. You wondered if you can call someone with your whistle\.)/)
  m.world.state.items = []; assert.equal(p.passing([], free), undefined, 'nothing is there'); assert.equal(p.passing([], [[{ name: 'gather', ok: true }]]), undefined)
})
test('the night may name one thing for no use, and words for somebody who is away. Both are asked for only when they can be', async t => {
  const night = async (more: Grow[], d: object) => {
    const l = life(t, more); for (let i = 0; i < 3; i++) l.memory.people.hear('Ola', T0 - 5 * DAY + i * DAY); await l.think(); const now = l.clock.now(); Object.assign(l.world.state, { slept: 0, activity: { kind: 'sleep', start: now, until: now + 9 * HOUR } }); l.sent.length = 0; l.says(JSON.stringify({ dream: '', stays: [], i_am: '', wishes: [], no_longer_true: [], for_the_day: [], ...d })); await l.go(0.2); if (!l.sent.some(p => p.output_config?.format)) await l.mind.dream(); return { l, p: l.sent.find(p => p.output_config?.format)! }
  }
  const props = (p: Anthropic.MessageCreateParamsNonStreaming) => Object.keys((p.output_config!.format as unknown as { schema: { properties: object } }).schema.properties), a = await night(['idle'], { for_no_use: 'Sit by the water and look at the sky.', to_somebody: { who: 'Ola', words: 'It is quiet here.' } })
  assert(props(a.p).includes('for_no_use') && props(a.p).includes('to_somebody')); assert.match(JSON.stringify(a.p.messages), /Between you and others:\\nOla is not here now\./)
  const off = await night([], {}); assert(!props(off.p).includes('for_no_use'))
  const dir = mkdtempSync(join(tmpdir(), 'ai-idle-')); t.after(() => rmSync(dir, { recursive: true, force: true })); setGrow([...ON, 'idle']); const d = new DayList(dir)
  assert.deepEqual(d.leaves({ for_the_day: ['Mend the roof.'], for_no_use: 'Lie in the grass and count birds' }, T0, T0, 1, () => true), ['Mend the roof.', 'Lie in the grass and count birds. (for no use)'])
  const s = { born: 0, back: [], events: [] } as never; assert.equal(d.tell(s, T0 + 1, undefined, true)!.text, 'Before you slept you wanted this for the day: Mend the roof. What you felt like doing, for no use at all: Lie in the grass and count birds.')
})
test('off: the tool and each word as before, and a broken file is an empty one', async t => {
  const rest = (p: Anthropic.MessageCreateParamsNonStreaming) => JSON.stringify(p.tools!.find(o => 'name' in o && o.name === 'rest')), run = async (more: Grow[]) => { const l = life(t, more); l.lay('whistle', 'wooden whistle'); await l.think(call('rest', { minutes: 5 })); await l.go(1); await l.think(); return l }
  const off = await run([]), on = await run(['idle']); assert.doesNotMatch(JSON.stringify(off.sent), /What your paws fiddle|whistle lies beside you\./); assert.match(rest(on.sent[0]!), /"meanwhile":\{"type":"string","description":"What your paws fiddle with, or what your mouth does, while you sit there\. A few words\."\}/); assert(!existsSync(join(off.dir, 'idle.json')))
  assert.equal(JSON.stringify(off.sent[0]!.messages), JSON.stringify(on.sent[0]!.messages)); assert.equal(JSON.stringify(off.sent[0]!.tools!.filter(o => 'name' in o && o.name !== 'rest')), JSON.stringify(on.sent[0]!.tools!.filter(o => 'name' in o && o.name !== 'rest')))
  for (const bad of ['{', '{"v":1}', '{"v":1,"at":{"x":"y"}}']) { writeFileSync(join(on.dir, 'idle.json'), bad); assert(new Idle({ dir: on.dir, body: on.world as never })) }
})
