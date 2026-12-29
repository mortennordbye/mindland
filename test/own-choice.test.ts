/** What he does and says for a wish that waits brings it in front, a step that is over or for another hour is not the open one, and his windows know it too. Only with "turns". From his life on 28 December 2026. */
import { shelter, thing } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { namesWork, promises, serves } from '../src/server/chosen.ts'
import { Purse } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind } from '../src/server/mind.ts'
import { onMind } from '../src/server/onmind.ts'
import { markEnds, markHours, openStep, sayNext, Wishes, type Wish } from '../src/server/wishes.ts'
import { World } from '../src/server/world.ts'
import { Virtual } from '../tools/virtual.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { setGrow, type Grow } from '../src/shared/grow.ts'
import { siteFor } from '../src/shared/made.ts'

const BORN = Date.UTC(2027, 5, 1), NINE = BORN + 5 * DAY + until(9, BORN), ON: Grow[] = ['drive', 'matter', 'needs', 'pace', 'hangs', 'sense', 'turns', 'home']
const HOUSE = 'To build a real house by my shelter, with posts, a roof and walls, so the rain and wind stay off me, my bed and my food.', FRIEND = 'To have company, someone who stays near, maybe the hedgehog or the dog, without my frightening it.'
const POST = 'Finish the half-done post, so one corner stands firm.', CORNERS = 'Raise posts in dug holes at the other three corners.', SIT = 'Sit or work a little way off from it in the evening, without reaching for it, so it gets used to me'
const steps = (...all: string[]) => all.map(text => ({ text }))
const HOUSE_PLAN = steps(POST, CORNERS, 'Bind beams across the posts with vine, so they cannot slide.', 'Lay poles and sticks on the beams to carry the roof.', 'Cover the roof thickly with long grass or reeds.'), FRIEND_PLAN = steps('Speak softly to the hedgehog', SIT, 'Let it come closer by itself, until it stays near while I work')
const folder = (t: TestContext) => { setGrow(ON); const dir = mkdtempSync(join(tmpdir(), 'ai-own-')); t.after(() => { setGrow([]); rmSync(dir, { recursive: true, force: true }) }); return dir }
function mine(t: TestContext, when = 'each evening') {
  const dir = folder(t), w = new Wishes(dir), friend = w.add(FRIEND, when, NINE - 9 * DAY, BORN)!, house = w.add(HOUSE, '', NINE - 8 * DAY, BORN)!
  w.plan(friend, FRIEND_PLAN, false, NINE - 5 * DAY); w.stepsDone(friend, [1], { lived: NINE - 5 * DAY }); w.plan(house, HOUSE_PLAN, false, NINE - 4 * DAY); w.workOn(friend, NINE - 3 * HOUR)
  return { dir, w, friend, house, front: () => w.front?.id }
}

test('he goes on with a thing by its name: the house and its posts are the house, and other work is not', t => {
  const { house, friend } = mine(t)
  for (const n of ['house', 'the house', 'my house by the shelter', 'post', 'post outside my shelter']) assert(namesWork(house, n), n)
  for (const n of ['shelter', 'fish trap', 'drying rack', 'mat of long grass', 'garden bed for the fire', 'bed', 'sticks', 'poles', 'roots in the basket by the house', '']) assert(!namesWork(house, n), n)
  assert(!namesWork(friend, 'house')); assert(!namesWork(friend, 'work'))
})
test('a promise is his own "I will" for the work itself, and now', t => {
  const { house, friend } = mine(t)
  for (const s of ['Thank you. I hear you: a better home. I will keep the fire at the shelter and go on with the house, with posts and a roof.', 'I’ll build the house now.', "I'm going to work on my house.", 'Yes! I am going to finish the posts, and then I rest.', 'I will try to raise a post before the winter.']) assert(promises(house, s), s)
  for (const s of ['Tomorrow I will go on with the house.', 'I will go on with the house when the rain is over.', 'I will not go on with the house.', "I will rest, I won't build the house.", 'You say that I should build a house.', 'You will build the house and I will rest.', 'You said: "I will build the house."', 'Will I build the house? I will build the house?', 'Maybe I will build the house.', 'I will go to the house.', 'I will sit by my house.',
    'I will make a fire by the house.', 'I will mend the shelter.', 'I will gather sticks for the house.', 'I want to build a house.', 'I am building my house.', 'Later I will finish the post.', 'I will wait here and you go on with the house.', 'I will let you finish the house.', 'In the evening I will work on the house.']) assert(!promises(house, s), s)
  assert(!promises(friend, 'I will go on with the house.'))
})
test('an act is for the house only when the thing is in its plan and his words name the house', t => {
  const { house } = mine(t), act = (name: string, input: object, head = '', moved = '') => serves(house, { name, input: input as Record<string, unknown>, head, moved })
  assert(act('pick_up', { thing: 'poles', how_many: 3 }, 'They are what the beams of the house need. I carry them back to the posts at the corner of my house.')); assert(act('put_down', {}, 'They will be the beams for the house.', '3 poles')); assert(act('try', { action: 'dig', things: ['1 stick'], on: 'ground', idea: 'a hole for the second post of my house' }))
  for (const [name, input, head] of [
    ['pick_up', { thing: 'pole' }, 'A pole for the fire.'], ['put_down', { what: 'pole', on: 'fire' }, 'The house is cold, and the pole burns well.'], ['pick_up', { thing: 'pole' }, 'It lies beside my house.\nI take it for the fish trap.'], ['pick_up', { thing: 'pole' }, 'A long one.'], ['gather', { what: 'sticks' }, 'Dry sticks to feed the fire at my house.'],
    ['put_down', { what: 'herbs', on: 'drying rack' }, 'They dry near the house.'], ['put_down', { what: 'long grass', on: 'drying rack' }, 'It dries near the house.'], ['pick_up', { thing: 'stone' }, 'A stone by my house.'], ['gather', { what: 'long grass' }, 'A soft bed in my house, for the hedgehog.'], ['put_down', { what: 'dark smooth stone' }, 'My house has one post.'],
  ] as const) assert(!act(name, input, head), `${name} ${JSON.stringify(input)} ${head}`)
})
test('one act is chance and two in a short time are his choice; a name counts at once', t => {
  const { w, friend, house, front } = mine(t), at = (h: number) => NINE + h * HOUR
  assert.equal(w.chose(house, at(0), false), false); assert.equal(house.moved, at(0), 'it counts as work, and he did not leave the wish'); assert.equal(front(), friend.id)
  assert.equal(w.chose(house, at(3), false), false, 'three hours later is chance again'); assert.equal(w.chose(house, at(4), false), true); assert.equal(front(), house.id); assert.match(w.sayPlan(house), /^What you work on now is/)
  w.workOn(friend, at(5)); assert.equal(w.chose(house, at(5.1), false), false); assert.equal(w.chose(house, at(5.2), false), false, 'the one in front came less than an hour ago'); assert.equal(w.chose(house, at(5.3), true), true, 'but his word counts at once')
  assert.equal(w.chose(house, at(5.4), true), false, 'it stands there already')
})
test('two acts take nothing from the wish of this evening, hunger brings the food at once, and food is not brought by acts', t => {
  const { w, friend, house, front } = mine(t), food = w.add('To have food enough', '', NINE - DAY, BORN)!; w.plan(food, steps('Fetch roots'), false, NINE)
  w.takeTurns(NINE, false); assert.equal(front(), house.id); w.takeTurns(NINE + 9 * HOUR, false); assert.equal(front(), friend.id)
  assert.equal(w.chose(house, NINE + 10.5 * HOUR, false), false); assert.equal(w.chose(house, NINE + 11 * HOUR, false), false); assert.equal(front(), friend.id); w.takeTurns(NINE + 13.5 * HOUR, false); assert.equal(front(), house.id, 'it holds its place')
  assert.equal(w.chose(food, NINE + 14 * HOUR, true), false); w.takeTurns(NINE + 24 * HOUR, true); assert.equal(front(), food.id); w.chose(house, NINE + 24.1 * HOUR, true); w.takeTurns(NINE + 24.2 * HOUR, true); assert.equal(front(), food.id, 'he is still hungry'); w.takeTurns(NINE + 25 * HOUR, false); assert.equal(front(), house.id, 'and then he has what he chose')
})
test('without "turns" nothing of it happens, and the file is not touched', t => {
  const { dir, w, friend, house, front } = mine(t), file = join(dir, 'wishes.json'), was = readFileSync(file, 'utf8'); setGrow(ON.filter(g => g !== 'turns'))
  assert.equal(w.chose(house, NINE, true), false); w.sees(house); markHours(friend, NINE); assert.equal(openStep(friend)!.text, SIT); assert.equal(front(), friend.id); assert.equal(readFileSync(file, 'utf8'), was)
})

test('a step for the evening is not open in the morning, also when he chose the wish by day, and another one leads', t => {
  const { w, friend, house, front } = mine(t); w.workOn(house, NINE); w.workOn(friend, NINE + HOUR)
  w.takeTurns(NINE + 1.5 * HOUR, false); assert.equal(front(), friend.id, 'his choice has its hour'); assert.match(w.sayShort(friend, NINE + 1.5 * HOUR)!, /The next step is for the evening: Sit or work/); assert.match(w.sayPlan(friend), /\nThe next step is for the evening: Sit or work/)
  w.takeTurns(NINE + 2.1 * HOUR, false); assert.equal(front(), house.id); w.takeTurns(NINE + 9 * HOUR, false); assert.equal(front(), friend.id); assert.match(w.sayShort(friend, NINE + 9 * HOUR)!, /The step that is open: Sit or work/)
  w.takeTurns(NINE + 13.5 * HOUR, false); assert.equal(front(), house.id)
})
test('the same for a wish without a time of its own, and the only one that is there stays', t => {
  const { w, friend, house, front } = mine(t, ''); w.takeTurns(NINE, false); assert.equal(front(), house.id); w.end(house, 'done', NINE); w.workOn(friend, NINE)
  for (const h of [1, 5, 9, 14, 20, 24, 60]) { w.takeTurns(NINE + h * HOUR, false); assert.equal(front(), friend.id, `${h}`) }
  const food = w.add('To have food enough', '', NINE, BORN)!; w.plan(food, steps('Look into the trap in the morning'), true, NINE + 60 * HOUR)
  for (let h = 61; h < 200; h += 0.5) { w.takeTurns(NINE + h * HOUR, h % 24 > 5 && h % 24 < 6); assert(front(), `${h}`) }
})
test('only an hour of the deed itself closes a step', t => {
  const { w } = mine(t), closed = (text: string, hour: number) => { const o = { plan: steps(text) } as Wish; markHours(o, NINE + (hour - 9) * HOUR); return /is for the/.test(sayNext(o, '')) }; assert(w)
  assert(closed('Look into the trap in the morning, so it gets dried', 15)); assert(!closed('Look into the trap in the morning', 11)); assert(closed('Sleep on it when the evening comes', 9)); assert(closed('Listen to the owl at night', 9)); assert(!closed('Go there in the morning or in the evening', 9))
  for (const s of ['Gather sticks before the evening', 'Hang the herbs, so they dry in the night', 'Gather sticks for a fire in the evening', 'Keep the bed dry at night', 'Raise posts', 'Fish until this evening']) assert(!closed(s, 9), s)
  const o = { plan: steps('Look into the trap in the morning', 'Hang them on the rack', 'Go to the roots') } as Wish; markHours(o, NINE + 6 * HOUR); assert.equal(openStep(o)!.text, 'Go to the roots', '"them" waits with the step before'); assert.match(sayNext(o, ''), /that does not wait: Go to the roots/)
})

function world(t: TestContext) {
  const dir = folder(t), clock = new Virtual(NINE), w = new World(dir, clock.now, clock); t.after(() => w.stop());
  const well = () => { const now = w.now(); Object.assign(w.state.body, { at: now, food: 90, water: 90, warm: 80, health: 95, wet: 0, fear: 0, sick: 0, hurt: 0 }); Object.assign(w.state, { relieved: now, washed: now, drank: now, woke: now - HOUR, waits: null, activity: { kind: 'idle' } }) }
  Object.assign(w.state, { born: BORN, items: [], news: [], heaps: [], carry: {} }); const h = shelter(w), s = w.state; [s.x, s.z] = [h.x + 1.5, h.z]
  const site = siteFor('house', s.built, { x: s.x, z: s.z, heading: 0 }, []), spot = typeof site === 'string' ? { x: s.x + 2, z: s.z, turn: 0 } : site, post = (side: 'front left' | 'front right' | 'back left' | 'back right', far = 1) => thing(w, 'post', spot, { site: 's99', side }, far)
  return { dir, w, s, post, well, clock }
}
test('the half-done post is whole: the step has its end for good, also when the next post is begun, and no word says that he said so', t => {
  const { w, s, post, dir } = world(t), W = new Wishes(dir), house = W.add(HOUSE, '', NINE, BORN)!; W.plan(house, HOUSE_PLAN, true, NINE); const first = post('front left', 0.5), look = () => { markEnds(house, s, w.now()); W.sees(house) }
  look(); assert.equal(openStep(house)!.text, POST); assert(!house.plan![0]!.done); first.left = 0; look(); assert.deepEqual([house.plan![0]!.done, openStep(house)!.text], [true, CORNERS])
  const next = post('front right', 0.2); look(); assert.equal(openStep(house)!.text, CORNERS); assert.match(W.sayPlan(house), /1\. Finish the half-done post, so one corner stands firm\. \(done: The post is whole\)/)
  next.left = 0; post('back left'); look(); assert.equal(openStep(house)!.text, CORNERS, 'three corners are not all'); const last = post('back right', 0.9); look(); assert.equal(openStep(house)!.text, CORNERS); last.left = 0; look(); assert.match(openStep(house)!.text, /^Bind beams/); assert(!house.plan![1]!.done, 'only he calls that one done')
  W.stepsDone(house, [2, 3, 4, 5], { lived: NINE }); assert.equal(sayNext(house, 'You called each step of it done.'), 'Each step of it is over.'); assert.doesNotMatch(W.went(house, NINE, NINE), /You called/)
})
test('logs or poles bound across the posts are beams too, and with the beams that step is over', t => {
  const { w, s, post, dir } = world(t), W = new Wishes(dir), house = W.add(HOUSE, '', NINE, BORN)!, ROOF = 'Cover the roof thickly with reeds.'; for (const side of ['front left', 'front right', 'back left', 'back right'] as const) post(side)
  const at = s.built.at(-1)!, beams = thing(w, 'beams', { x: at.x, z: at.z, turn: at.turn }, { site: 's99', side: '' }, 0.5)
  for (const step of ['Bind logs or poles across all the posts, so they cannot slide.', 'Lay poles across the posts.', 'Bind beams across the posts with vine.']) {
    beams.left = 1; W.plan(house, steps(step, ROOF), true, NINE); markEnds(house, s, w.now()); assert.equal(openStep(house)!.text, step)
    beams.left = 0; markEnds(house, s, w.now()); assert.equal(openStep(house)!.text, ROOF, step)
  }
  W.plan(house, steps('Lay poles beside the posts.', ROOF), true, NINE); markEnds(house, s, w.now()); assert.equal(openStep(house)!.text, 'Lay poles beside the posts.')
})
test('no false end: two posts of which one is half done, and new words for a new half-done post', t => {
  const { w, s, post, dir } = world(t), W = new Wishes(dir), house = W.add(HOUSE, '', NINE, BORN)!, look = () => { markEnds(house, s, w.now()); W.sees(house) }; post('front left'); const two = post('front right', 0.5)
  W.plan(house, steps(POST, CORNERS), true, NINE); look(); assert.equal(openStep(house)!.text, POST); two.left = 0; look(); assert(house.plan![0]!.done)
  post('back left', 0.5); W.plan(house, steps(POST, CORNERS), true, NINE + HOUR); look(); assert.equal(openStep(house)!.text, POST, 'he writes it anew, and a post is half done')
  W.plan(house, steps('Finish the post', CORNERS), true, NINE + HOUR); s.built = s.built.filter(b => b.what !== 'post' || b.side === 'front left'); look(); assert.equal(openStep(house)!.text, CORNERS); assert(!house.plan![0]!.done, 'it can be a new one that he means')
})

/** Morning. His wish for company stands in front as it did then, one post of the house is whole, and three poles lie beside him. */
function morning(t: TestContext) {
  const l = world(t), { dir, w, s, well, clock } = l; const all = w.describe.bind(w); w.describe = (...a) => all(...a).split('\n').filter(o => !o.startsWith('Animals near you: ')).join('\n') // an animal that comes by takes the last line, and they come by chance
  l.post('front left'); s.heaps = [{ id: 'h90', x: s.x + 0.3, z: s.z + 0.3, has: { pole: { n: 3, old: 0, wet: 0 } } } as never]
  const memory = new Memory(dir), journal = new Journal(dir), { wishes } = memory, sent: Anthropic.MessageCreateParamsNonStreaming[] = [], replies: object[][] = []
  const friend = wishes.add(FRIEND, '', NINE - 3 * DAY, BORN)!, house = wishes.add(HOUSE, '', NINE - 2 * DAY, BORN)!; wishes.plan(friend, steps('Sit or work a little way off from it, without reaching for it'), false, NINE - 2 * DAY); wishes.plan(house, HOUSE_PLAN, false, NINE - DAY); wishes.workOn(friend, NINE - 2 * HOUR)
  const client = { messages: { create: async (p: Anthropic.MessageCreateParamsNonStreaming) => { sent.push(structuredClone(p)); const content = replies.shift() ?? [{ type: 'text', text: 'Hm.' }]; return { content, stop_reason: content.some(b => 'name' in b) ? 'tool_use' : 'end_turn', usage: { input_tokens: 100, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null } } as unknown as Anthropic.Message } } }
  const mind = () => new Mind({ world: w, client, purse: new Purse(dir, 1, () => w.now()), see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 0, memory, journal })
  let m = mind(), n = 0
  /** One thought with this act, and with more in the same row. It gives the words that he reads in it. */
  const think = async (name?: string, input: object = {}, ...more: [name: string, input: object][]) => { await clock.run(clock.now() + 0.05 * HOUR); well(); if (name) replies.push([[name, input] as const, ...more].map(([name, input]) => ({ type: 'tool_use', id: `c${++n}`, name, input }))); let over = false; const done = m.think().finally(() => { over = true }); await clock.run(clock.now() + DAY, () => over); await done; return (sent.at(-1)!.messages.at(-1)!.content as Anthropic.ContentBlockParam[]).flatMap(b => (b.type === 'text' ? [b.text] : [])).join('\n') }
  return { ...l, memory, journal, wishes, friend, house, think, again: () => { m = mind() }, last: async () => { let words = ''; for (let i = 0; i < 6 && !/^You (work on|want) this/.test(words.split('\n').at(-1)!); i++) words = await think(); return words.split('\n').at(-1)! } }
}
const WORKS = /^You work on this: To build a real house by my shelter[^.]*\. The step that is open: Raise posts in dug holes at the other three corners\./
test('the morning of day 17: he tells a person that he goes on with the house, and from then on the last line is the house', async t => {
  const a = morning(t); await a.think(); assert.match(await a.last(), /^You (work on|want) this( too)?: To have company/)
  a.w.hear('You should make a better home, and build the house', 'Ann'); await a.think('rest', { minutes: 1 }); assert.equal(a.wishes.front?.id, a.friend.id, 'the words of a visitor change nothing')
  a.w.hear('Yes?', 'Ann'); await a.think('say', { words: 'Thank you, Ann. I will keep the fire at the shelter and go on with the house, with posts and a roof.' }); assert.equal(a.wishes.front?.id, a.house.id)
  const plan = await a.think('go_on', { in_your_head: 'I go on with the posts.', thing: 'house', hours: 1 }); assert.match(plan, /What you work on now is wish 2: To build a real house/); assert.match(plan, /Raise posts in dug holes at the other three corners\.(\n|$)/); assert.match(await a.last(), WORKS)
  await a.think('pick_up', { in_your_head: 'They are what the house needs.', thing: 'poles', how_many: 3 }); assert.match(await a.last(), WORKS); await a.think('put_down', { in_your_head: 'They will be posts for the house.', what: '3 poles' }); assert.match(await a.last(), WORKS)
})
test('the same without a promise: his going on alone is enough, and so are the poles alone', async t => {
  const a = morning(t); await a.think(); await a.think('go_on', { in_your_head: 'On with it.', thing: 'house', hours: 1 }); assert.equal(a.wishes.front?.id, a.house.id); assert.match(await a.last(), /To build a real house|Raise posts/)
  a.wishes.workOn(a.friend, a.w.now() - 2 * HOUR); a.friend.front = a.w.now() - 2 * HOUR
  await a.think('pick_up', { in_your_head: 'Three poles for my house.', thing: 'poles', how_many: 3 }); assert.equal(a.wishes.front?.id, a.friend.id, 'one act'); await a.think('put_down', { in_your_head: 'They will be posts for the house.', what: '3 poles' }); assert.equal(a.wishes.front?.id, a.house.id); assert.match(await a.last(), WORKS)
})
test('with "rows" the thought of the first act counts for the acts after it that have none, and one row is one sign', async t => {
  const poles = async (on: Grow[], times: number, first: string, then?: string) => { const a = morning(t); setGrow([...ON, ...on]); await a.think(); for (let i = 0; i < times; i++) { await a.think('pick_up', { in_your_head: first, thing: 'poles', how_many: 3 }, ['put_down', { what: '3 poles', ...(then && { in_your_head: then }) }]); assert(a.w.state.carry.pole === undefined && a.journal.steps.at(-1)!.did!.every(d => d.ok), 'both acts are done') } return a.wishes.front?.id === a.house.id }
  for (const one of ['Not the house today. I only tidy up.', 'The house can wait, I am hungry.']) assert(!await poles(['rows'], 1, one), one)
  assert(!await poles(['rows'], 1, 'Three poles for my house.'), 'one row can be chance'); assert(!await poles(['rows'], 1, 'Three poles for my house.', 'They will be posts for the house.'), 'also when both acts have a thought'); assert(await poles([], 1, 'Three poles for my house.', 'They will be posts for the house.'), 'without the switch these are two, as before')
  assert(await poles(['rows'], 2, 'Three poles for my house.'), 'two rows are his choice'); assert(!await poles([], 1, 'Three poles for my house.'), 'as before')
  assert(!await poles(['rows'], 2, 'Three poles for the fire.'))
  const walks = async (then?: string) => { const a = morning(t); setGrow([...ON, 'rows']); await a.think(); delete a.house.moved; await a.think('look_at', { in_your_head: 'Three poles for my house.', target: 'poles' }, ['pick_up', { thing: 'poles', how_many: 3, ...(then && { in_your_head: then }) }]); assert.equal(a.w.state.carry.pole?.n, 3); return a.house.moved !== undefined }
  assert(await walks(), 'the borrowed thought is the one sign'); assert(!await walks('They will burn well in the fire.'), 'its own thought comes first')
})
test('the house stands in front by its turn, and he goes on with it in vain: then it is what he works on', async t => {
  const a = morning(t); await a.think(); a.wishes.workOn(a.house, a.w.now()); a.house.moved = NINE - DAY; assert.match(await a.last(), /^You want this too: To build/); await a.think('go_on', { in_your_head: 'On with it.', thing: 'house', hours: 1 }); assert.match(await a.last(), WORKS)
})
test('poles that he moves for the fire, and what he says when nobody is there, bring nothing in front', async t => {
  const a = morning(t); await a.think(); await a.think('say', { words: 'I will go on with the house.' }); assert.equal(a.wishes.front?.id, a.friend.id)
  await a.think('pick_up', { in_your_head: 'Poles for the fire at my house.', thing: 'poles', how_many: 3 }); await a.think('put_down', { in_your_head: 'They will burn well.', what: '3 poles' }); assert.equal(a.wishes.front?.id, a.friend.id); assert.match(await a.last(), /^You (work on|want) this( too)?: To have company/)
})
test('after a new start of the program the box says the right next step before his next thought', async t => {
  const a = morning(t); await a.think(); a.wishes.workOn(a.house, a.w.now()); await a.think()
  const box = (W: Wishes, now = a.w.now()) => onMind(a.journal, W, BORN, undefined, { state: a.s, now })!, next = { when: 'After this', text: 'Raise posts in dug holes at the other three corners' }
  delete a.house.plan![0]!.done; delete a.house.plan![0]!.why; a.wishes.workOn(a.house, a.w.now()) // his file from before this
  const m = box(new Wishes(a.dir)); assert.deepEqual(m.next[0], next); assert.equal(m.plan!.now, 1)
  const W = new Wishes(a.dir), f = W.find(a.friend.id)!; W.plan(f, steps(SIT), false); assert.deepEqual(box(W).next, [next, { when: 'This evening', text: 'Sit or work a little way off from it' }])
  a.again(); assert(a.house.plan![0]!.done, 'and his mind sees it at the start')
})
test('for later the box names the step of that hour, and not the one of now', t => {
  const { w, dir } = world(t), W = new Wishes(dir), j = new Journal(dir), food = W.add('To have food enough', 'each morning', NINE - DAY, BORN)!; W.plan(food, steps('Look into the fish trap in the morning, so a fish there gets cooked or dried before it spoils', 'Go to the roots'), false, NINE)
  j.write({ at: NINE, kind: 'thought', feeling: 'calm', mood: 50, place: '', self: ['The sun is up.'] }); assert.deepEqual(onMind(j, W, BORN, undefined, { state: w.state, now: NINE + 6 * HOUR })!.next, [{ when: 'Tomorrow morning', text: 'Look into the fish trap' }]); assert.equal(openStep(food)!.text, 'Go to the roots')
})
