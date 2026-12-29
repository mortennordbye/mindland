/** With "between" a promise to the dog, a question that got no answer, what the magpie took and words for somebody who is away come back to him as facts, each a few times, and each has an end. */
import { SEED, spot } from './home.ts'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { Acts } from '../src/server/acts.ts'
import { Between, promisesFood, questionIn } from '../src/server/between.ts'
import { Purse } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind, type Client } from '../src/server/mind.ts'
import type { Being, Pets } from '../src/server/pets.ts'
import { isFact } from '../src/server/said.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { setGrow, type Grow } from '../src/shared/grow.ts'
import { nestTree } from '../src/shared/beasts.ts'
import { rocksNear, treesNear } from '../src/shared/land.ts'
import { tooSmall } from '../src/shared/stone.ts'

assert(SEED)
const BORN = Date.UTC(2027, 3, 1), START = BORN + 5 * DAY + until(10, BORN), ON: Grow[] = ['drive', 'needs', 'pace', 'sense', 'turns', 'pets', 'voice', 'rows']
type Sent = Anthropic.MessageCreateParamsNonStreaming
let ids = 0
const call = (name: string, input: object) => ({ type: 'tool_use', id: `${name}${ids++}`, name, input }), says = (text: string) => ({ type: 'text', text })
/** He says it. to: whom he says it to, as he puts it himself. */
const say = (words: string, to = 'the dog') => call('say', { to, words })
/** His real mind in his real world with a dog beside him, and answers that we write. */
function life(t: TestContext, more: Grow[] = ['between'], dir = mkdtempSync(join(tmpdir(), 'ai-between-'))) {
  setGrow([...ON, ...more]); let at = START; const world = new World(dir, () => at, { now: () => at, after: () => () => {}, wait: () => Promise.resolve() }), memory = new Memory(dir), sent: Sent[] = [], replies: object[][] = [], [x, z] = spot(6, 4)
  world.mortal = false; if (!world.state.lastThought) Object.assign(world.state, { born: BORN, events: [], woke: START - 3 * HOUR })
  t.after(() => { world.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  const well = () => { Object.assign(world.state.body, { at, food: 90, water: 90, warm: 80, health: 100, wet: 0, sick: 0, fear: 0, hurt: 0 }); Object.assign(world.state, { drank: at, relieved: at, washed: at, waits: null }); if (world.state.activity.kind !== 'sleep') world.state.activity = { kind: 'idle' } }; well(); Object.assign(world.state, { x, z })
  const client: Client = { messages: { async create(p) { sent.push(structuredClone(p)); return { content: replies.shift() ?? [says('Hm.')], stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } as unknown as Anthropic.Message } } }
  const fixed: Client = { messages: { async create(p) { const m = await client.messages.create(p); return { ...m, stop_reason: m.content.some(b => 'name' in b) ? 'tool_use' : 'end_turn' } as Anthropic.Message } } }
  const mind = new Mind({ world, client: fixed, purse: new Purse(dir, 1, () => at), see: async () => Buffer.from('x'), name: 'Test', model: 'claude-haiku-5-5', gap: 0, memory, journal: new Journal(dir), long: false })
  const pets = world.grown.part<Pets>('pets')!, dog = (o: Partial<Being> = {}) => ({ id: 'dog.1', kind: 'dog', look: 0, path: [[x + 1.2, z], [x + 1.2, z + 0.001]], start: at - 1000, pace: 0.7, then: 'look', until: at + 5 * DAY, job: 'by him', home: [x, z], nature: 'bold', born: at - 40 * DAY, span: 250 * DAY, trust: 80, gained: 0, day: 0, days: 5, good: 3, bad: 0, name: null, met: true, his: at, at, food: 70, warm: 85, fear: 0, poor: 0, seen: at, ...o }) as Being
  const mine = dog()
  const lives = { world, memory, mind, sent, dir, pets, dog, mine, now: () => at, go: (h: number) => { at += h * HOUR }, is: (there: boolean) => { pets.file.all = there ? [mine] : [] }, between: () => world.grown.part<Between>('between'),
    /** One thought. It gives what he was told before it. */
    think: async (...content: object[]) => { if (content.length) replies.push(content); well(); await mind.think(); return [sent.at(-1)!.messages.at(-1)!.content].flat().filter(b => typeof b !== 'string').flatMap(b => (b.type === 'text' ? [b.text] : [])).join('\n') },
    /** The dog goes, he thinks, and it comes again. */
    comes: async (h = 3.1) => { lives.is(false); lives.go(h / 2); await lives.think(); lives.is(true); lives.go(h / 2); return lives.think() } }
  return lives
}
const PROMISE = "Easy, dog. Got no fish on me, but you'll get some. Promise.", TOLD = /You told the dog that it gets some fish from you/

test('what is a promise of food to an animal, and what is none', () => {
  for (const [t, food] of [[PROMISE, 'fish'], ["I'll share my fish with you.", 'fish'], ['I will bring you something to eat.', undefined], ["You'll get your share, dog.", undefined], ['You get the head. Promise.', undefined], ["I'll save you a piece of these roots.", 'roots'], ["Oh yes, I'll give you all my fish.", 'fish'], ["I'll keep some cooked fish for you.", 'fish'], ['I will share a little with you when I have more roots.', 'roots'], ['I will share more when I have roots and fish to spare.', undefined]] as const) assert.deepEqual(promisesFood(t), food ? { food } : {}, t)
  for (const t of ['I will not reach for you.', "I'll get you!", "I'll catch you, you thief.", "You'll get nothing from me.", "You won't get any fish.", 'Will you get some fish?', "I'll leave you alone.", "You'll get a kick.", "If you stay, you'll get some.", 'Good fish, this one.', "I'll get some fish.", 'I will come back to you.']) assert.equal(promisesFood(t), undefined, t)
  // In doubt it is none.
  for (const t of ["You'll get no fish.", "I'll keep the fish and you get none.", 'I will share the fire with you.', "I'll share my roof with you, dog.", "I'll share this spot with you.", "I'll share the fire with you while I cook the fish.", "I'll share my fish with the cat.", "I'll keep my fish away from you.", "I'll keep you away from my roots.", "I'll get you out of my roots!", "I'll throw you off my fish!", "You will have the fish off me when I'm dead.", "I'll get you one of these days.", "I'll get you for that one.", "I'll save you from that fox, one way or another.", "I'll give you some room.", "I'll leave you some space.", "You'll get some rest here.", "You'll have some company tonight.", "I'll find you a dry piece of ground.", "I'll bring you some long grass for a bed.", "I'll get you a fish trap.", "I'll give you something to be scared of.", "I'll leave you with something to think about.", 'I will bring you something.', "I'll give you a bone. Hah, as if.", "Sure, I'll share my fish with you. In your dreams.", "You'll get some fish. Not now.", "I'll hide it. You get one sniff.", "You'll get your nose burned on that fish.", "You'll get wet fish or nothing", 'You will eat when I say.', 'You have eaten my fish.', 'You can have the root if you sit.', "I'll keep you warm, bony thing."]) assert.equal(promisesFood(t), undefined, t)
  assert.equal(questionIn('Morning. Do you live far from here?'), 'Do you live far from here?'); for (const t of ['Right?', 'You hear?', 'I live here.']) assert.equal(questionIn(t), undefined, t)
})
test('a promise to the dog comes back when the dog comes, at most three times, and ends when the dog has eaten from him', async t => {
  const l = life(t); l.is(true); await l.think(say(PROMISE)); assert.equal(l.between()!.open.length, 1)
  assert.doesNotMatch(await l.think(), TOLD, 'it is still there, so nothing comes'); let n = 0
  for (let i = 0; i < 6; i++) if (TOLD.test(await l.comes())) n++
  assert.equal(n, 3); assert.equal(l.between()!.open.length, 0, 'and then it is over')
  const m = life(t); m.is(true); await m.think(say(PROMISE)); assert.match(await m.comes(), /You told the dog that it gets some fish from you, and it has had nothing from you since\./)
  m.mine.had = { what: 'cooked fish', laid: m.now(), at: m.now() }; m.go(1.2); m.world.changed(); assert.match(await m.think(), /You did what you told the dog\./); assert.equal(m.between()!.open.length, 0)
  for (let i = 0; i < 2; i++) assert.doesNotMatch(await m.comes(), /told the dog/)
})
test('it comes with the fish in his paws too, and not when he is very hungry or somebody speaks', async t => {
  const l = life(t); l.is(true); await l.think(say(PROMISE)); l.is(true); await l.think(); l.go(1.1)
  l.world.state.carry = { fish: { n: 1, old: 0, wet: 0 } }; assert.match(await l.think(), /You told the dog that it gets some fish from you\. You have [^.]*fish in your paws\./); l.go(3.1); assert.doesNotMatch(await l.think(), TOLD, 'the same fish')
  const b = l.between()!; assert.equal(b.passing([], true).text, undefined); l.go(4)
  assert.equal(b.passing(['dog'], false).text, undefined, 'a strong need or a voice'); b.passing([], true).came(); assert.match(b.passing(['dog'], true).text!, TOLD)
})
test('the word "to" is not trusted blindly, and one that he did not mean gets no promise', async t => {
  const l = life(t); l.is(true); await l.think()
  await l.think(say("Easy, dog. You'll get some fish.", 'myself')); assert.equal(l.between()!.open[0]?.who, 'dog.1', 'he calls it in his words')
  const m = life(t); m.is(true); await m.think(); await m.think(say("You'll get some fish.", 'myself')); assert.equal(m.between()!.open.length, 0)
  await m.think(say("You'll get some fish.", 'the cat')); assert.equal(m.between()!.open.length, 0, 'no cat is there')
  for (const to of ['belly', 'Belly', 'Ola', 'Rusk']) { await m.think(say('Come on, you will have your meal soon.', to)); assert.equal(m.between()!.open.length, 0, to) }
})
test('a word that he uses for the dog on two days is its name', async t => {
  const l = life(t); l.is(true); await l.think(); await l.think(say('Come here.', 'Rusk')); await l.think(say('Come here.', 'Rusk')); assert.equal(l.mine.name, null, 'one day is no habit')
  await l.think(say('Come here.', 'buddy')); l.go(24); l.mine.until = l.now() + DAY; await l.think(); await l.think(say('Move.', 'buddy')); assert.equal(l.mine.name, null)
  await l.think(say('Sit.', 'Rusk')); assert.equal(l.mine.name, 'Rusk'); assert.match(await l.comes(1), /Animals near you: Rusk the dog/)
})
test('a name never comes from somebody he knows, his body, a thing, a place or a word from what happened', async t => {
  const l = life(t); l.is(true); l.memory.people.hear('Ola', l.now() - 9 * DAY); l.world.state.items = [{ id: 'x1', name: 'Crooked thing', x: 0, z: 0 }]; l.memory.keep({ at: l.now() - DAY, text: 'Walked to Greywater', kind: 'happened', strength: 0.5, place: '', feeling: 'calm', mood: 70 }); await l.think()
  const all = ['Ola', 'Belly', 'Roof', 'Beams', 'Crooked', 'Greywater', 'Fern', 'River', 'rusk']; for (let day = 0; day < 2; day++) { l.mine.until = l.now() + 2 * DAY; await l.think(); for (const to of all) { await l.think(say('Come here.', to)); assert.equal(l.mine.name, null, to) } l.go(24) }
  l.mine.until = l.now() + 2 * DAY; await l.think(); await l.think(say('Come here.', 'Rusk')); l.go(24); l.mine.until = l.now() + DAY; await l.think(); await l.think(say('Come here.', 'Rusk')); assert.equal(l.mine.name, 'Rusk')
})
test('only what he laid down after his words keeps a promise, and only the food that he named', async t => {
  const l = life(t); l.is(true); await l.think(say(PROMISE)); const o = () => l.between()!.open[0]!, at = l.now()
  const eats = (what: string, laid: number) => { l.mine.had = { what, laid, at: l.now() }; l.world.changed(); return !!o().kept }
  l.go(1); assert(!eats('fish', at - HOUR), 'it lay there before he said it'); assert(!eats('cooked roots', l.now()), 'roots are no fish'); assert.doesNotMatch(await l.comes(), /nothing from you since/, 'but it had something')
  assert(eats('cooked fish', l.now()))
  // In his world: he gives it roots, and then a fish.
  const m = life(t); m.is(true); await m.think(say(PROMISE)); m.go(0.1)
  for (const [what, kept] of [['cooked roots', false], ['fish', true]] as const) { m.mine.food = 40; m.world.state.carry = { [what]: { n: 1, old: 0, wet: 0 } }; assert.match(m.world.offer('dog'), /^You put the food on the grass/); m.go(0.2); m.pets.tick(m.now()); m.world.changed(); assert.equal(m.mine.had?.what, what); assert.equal(!!m.between()!.open[0]!.kept, kept, what) }
})
test('to climb a tree, a rock or something else has a true answer', async t => {
  const l = life(t), s = l.world.state, acts = new Acts({ world: l.world, memory: l.memory }, {} as never), climbs = (on?: string) => { s.activity = { kind: 'idle' }; return acts.do('try', { action: 'climb', things: [], ...(on && { on }), idea: 'to see far' })[0] }; l.is(false)
  const far = (o: { x: number; z: number }) => Math.hypot(o.x - s.x, o.z - s.z), tree = treesNear(s.x, s.z, 90).filter(o => !rocksNear(o.x, o.z, 9).length).sort((a, b) => far(a) - far(b))[0]!, rock = rocksNear(s.x, s.z, 120).filter(o => !tooSmall(o) && !treesNear(o.x, o.z, 9).length).sort((a, b) => far(a) - far(b))[0]!
  Object.assign(s, { x: tree.x + tree.trunk + 0.5, z: tree.z }); assert.equal(climbs('the tree'), 'You climb up the trunk a little way and look round. You see no more than from the ground. Then you climb down again.'); assert(isFact(climbs())); assert.equal(climbs('rock'), 'There is no large rock within reach.'); assert.equal(climbs('the hill'), 'Your paws find no hold there to climb up.')
  Object.assign(s, { x: rock.x + rock.r + 0.5, z: rock.z }); assert.match(climbs('the rock'), /^You climb up on the rock and look round\./); assert.equal(climbs('tree'), 'There is no tree within reach.')
  setGrow(ON); assert.match(climbs('the rock'), /do(?:es)? not know how to "climb"/, 'without the word it is as before')
})
test('a visitor who comes back: the open question and what happened since, once, and an answered one is gone', async t => {
  const l = life(t); l.is(false); l.world.hear('Hello there', 'Ola'); await l.think(say('Ola. Do you have a fire where you live?', 'Ola')); assert.equal(l.between()!.open.length, 1)
  l.go(20); for (const [text, strength, kind] of [['Finished the beams', 0.9, 'happened'], ['Made a fire', 0.7, 'happened'], ['Gathered 2 roots', 0.9, 'small'], ['You thought: rain', 0.9, 'happened'], ['Saw that the dog stays beside him', 0.8, 'happened']] as const) l.memory.keep({ at: l.now() - 5 * HOUR, text, kind, strength, place: '', feeling: 'calm', mood: 70 })
  l.world.hear('I am back', 'Ola'); const told = await l.think(); assert.match(told, /You asked Ola: "Do you have a fire where you live\?" Ola went before you heard an answer\.\nSince Ola was here: Finished the beams\. Saw that the dog stays beside you\. Made a fire\.$/)
  l.world.hear('Yes', 'Ola'); assert.doesNotMatch(await l.think(), /You asked Ola|Since Ola/); assert.equal(l.between()!.open.length, 0)
  await l.think(say('What do you eat at home?', 'Ola')); l.go(0.1); l.world.hear('Bread', 'Ola'); assert.equal(l.between()!.open.length, 0, 'an answer in the same visit')
})
test('a voice that came in his sleep is answered in the morning, and his question goes to that one', async t => {
  const l = life(t); l.is(false); l.world.hear('Hello there', 'Ola'); l.go(6); await l.think(say('Ola. Do you have a fire where you live?', 'Ola')); assert.equal(l.between()!.open[0]?.kind, 'asked')
  l.go(12); l.world.hear('I am back', 'Ola'); assert.match(await l.think(), /You asked Ola: "Do you have a fire where you live\?"/)
})
/** The magpie has its nest here, with this in it. */
function nest(l: ReturnType<typeof life>, name: string) {
  const s = l.world.state, n = { ...nestTree([s.x, s.z])!, has: [{ id: 'own.9', name, x: 0, z: 0, mine: true as const }], seen: true as const }; s.wild.beasts = { ...l.world.state.wild.beasts!, nests: [n] }
  return n
}
test('what the magpie took: seen or by its feather, from his memory of before too, and it ends when he has it', async t => {
  const l = life(t), b = () => l.between()!; l.is(false); nest(l, 'tin spoon'); l.world.changed('Saw the magpie fly off with the tin spoon'); assert.equal(b().open[0]?.kind, 'took')
  b().passing([], true).came(); assert.equal(b().passing(['magpie'], true).text, 'The magpie flew off with the tin spoon. You have not had it back.')
  assert.equal(b().passing(['nest of the magpie'], true).text, 'Something shines in the nest of the magpie. It flew off with the tin spoon.')
  l.world.state.items = [...l.world.state.items, { id: 'own.9', name: 'tin spoon', x: 0, z: 0 }]; l.world.changed(); assert.equal(b().open.length, 0)
  const m = life(t), c = () => m.between()!; nest(m, 'glass marble'); m.world.state.items = [{ id: 'pie.1', name: 'black and white feather', x: 0, z: 0 }]; m.memory.keep({ at: m.now() - DAY, text: 'Saw that the glass marble is gone', kind: 'small', strength: 0.3, place: '', feeling: 'calm', mood: 70 })
  await m.think(); assert.equal(c().open[0]?.kind, 'lost'); assert.equal(c().passing(['magpie'], true).text, 'The magpie has black and white feathers. A black and white feather lay where the glass marble had been.')
  const said = c().passing(['nest of the magpie'], true).text!; assert.doesNotMatch(said, /flew|took/, 'nobody saw who it was'); assert(isFact(said))
})
test('he walks to the nest from afar, climbs, and his spoon is his again', async t => {
  const l = life(t), s = l.world.state; l.is(false); const n = nest(l, 'tin spoon'); l.world.changed('Saw the magpie fly off with the tin spoon')
  const tools = async () => { await l.think(); return (l.sent.at(-1)!.tools!.find(o => 'name' in o && o.name === 'try') as { input_schema: { properties: { action: { enum: string[] } } } }).input_schema.properties.action.enum }
  assert((await tools()).includes('climb')); assert.match(l.world.walkTo('nest of the magpie'), /^You walked to the nest of the magpie/)
  Object.assign(s, { x: n.x + 0.8, z: n.z, activity: { kind: 'idle' } }); assert.match(new Acts({ world: l.world, memory: l.memory }, {} as never).do('try', { action: 'climb', things: [], on: 'nest of the magpie', idea: '' })[0], /^You climb up to the nest and look in\. The tin spoon lies/)
  const back = l.world.state.items.find(i => i.id === 'own.9'); assert(back && Math.hypot(back.x - n.x, back.z - n.z) < 4); assert.equal(l.between()!.open.length, 0)
})
test('the mailbox: beside the line of who is away he reads that a letter reaches them, and the night can give him words', async t => {
  const l = life(t); l.is(false); for (let i = 0; i < 3; i++) { l.memory.people.hear('Ola', l.now() - 12 * DAY + i * DAY) }
  const box = { id: 'b9', what: 'mailbox', x: l.world.state.x + 2, z: l.world.state.z, turn: 0, left: 0, work: 1, wear: 0, mix: {} } as never
  assert.doesNotMatch(await l.think(), /mailbox reaches/, 'without a mailbox it is not true')
  const m = life(t); m.is(false); for (let i = 0; i < 3; i++) m.memory.people.hear('Ola', m.now() - 12 * DAY + i * DAY); m.world.state.built = [box]
  assert.match(await m.think(), /Ola last spoke to you \d+ days ago\. What you write and put into the mailbox reaches those who come by here\./)
  const b = m.between()!, all = m.memory.people.all; assert.equal(b.finds('Bo', 'Come by again.', all, () => true), undefined, 'he knows no Bo'); assert.equal(b.finds('Ola', 'Come by again.', all, () => false), undefined, 'only dreamt')
  assert.equal(b.finds('ola', 'The roof holds now. Come by again!', all, () => true), 'Words for Ola: The roof holds now. Come by again.')
  assert.match(b.writes(false)!.text, /^In the night you found words for Ola: "The roof holds now\. Come by again\." What you write/); m.world.changed('Put a letter in the mailbox'); assert.equal(b.open.length, 0)
})
test('the owner reads each kind of open thing, also the ones that are no food', t => {
  const l = life(t), at = l.world.now(), one = (kind: string, more: object) => ({ who: kind === 'took' || kind === 'lost' || kind === 'gave' ? 'magpie' : 'person 1', call: 'the magpie', kind, at, times: 0, ...more })
  writeFileSync(join(l.dir, 'between.json'), JSON.stringify({ v: 1, calls: {}, all: [one('took', { thing: 'tin spoon', of: 'spoon' }), one('lost', { thing: 'glass marble', of: 'marble' }), one('gave', { thing: 'an acorn' }), one('said', { thing: 'roots' }), one('asked', { text: 'Do you fish?' }), one('words', { text: 'Come back.' })] }))
  assert.deepEqual(new Between({ dir: l.dir, body: l.world, state: l.world.state, now: l.world.now } as never).forOwner().map(o => o.replace(/^The magpie|the magpie/, 'M')), ['M has the tin spoon', 'The glass marble is gone, and a feather lay there', 'M brought him an acorn', 'He told M that it gets some roots', 'He asked M: "Do you fish?"', 'He has words for M: "Come back."'])
})
test('off: tools and each word as before, and a life goes on and off, with a broken file too', async t => {
  t.mock.method(Math, 'random', () => 0.5) // what passes through his mind is by chance
  const run = async (more: Grow[]) => { const l = life(t, more); l.is(true); await l.think(say(PROMISE)); await l.comes(); l.world.hear('Hello', 'Ola'); await l.think(say('Ola. Do you have a fire?', 'Ola')); l.go(20); l.world.hear('Back', 'Ola'); await l.think(); return { l, sent: l.sent } }
  const off = await run([]), on = await run(['between']); assert(!existsSync(join(off.l.dir, 'between.json'))); assert.doesNotMatch(JSON.stringify(off.sent), /"climb"|Who you say it to|You told the dog|Since Ola/); assert.match(JSON.stringify(on.sent), /Who you say it to/)
  const words = (s: Sent[]) => JSON.stringify(s.map(p => p.messages.at(-1))).replace(/say\d+/g, 'id'); assert.equal(words(off.sent.slice(0, 2)), words(on.sent.slice(0, 2)), 'nothing is added where nothing is open')
  on.l.world.save(); const f = join(on.l.dir, 'between.json'), kept = readFileSync(f, 'utf8'); assert.match(kept, /"v":1/)
  for (const bad of ['{', '{"v":2}', '{"v":1,"all":[{"kind":"x"},null],"calls":7}']) { writeFileSync(f, bad); assert.deepEqual(new Between({ dir: on.l.dir, body: on.l.world as never }).open, []) }
})
