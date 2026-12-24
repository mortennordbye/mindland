/** What must not hold him in a circle: his own thoughts, what was not so, the same wish twice, and the small land that he knows. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { Purse } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory, type Moment } from '../src/server/memory.ts'
import { Mind, type Client } from '../src/server/mind.ts'
import { timeOf, Wishes } from '../src/server/wishes.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, hourOf, until } from '../src/shared/clock.ts'
import { landmarksNear } from '../src/shared/landmarks.ts'
import { sourcesNear } from '../src/shared/nature.ts'
import { seasonOf, yearDay } from '../src/shared/seasons.ts'
import { allSeen, freshSeen } from '../src/shared/seen.ts'
import { LAND } from './home.ts'

let ids = 0
const call = (name: string, input: object) => ({ type: 'tool_use', id: `${name}${ids++}`, name, input }), says = (text: string) => [{ type: 'text', text }]
const NIGHT = { dream: 'Water.', stays: [], i_am: '', wishes: [], no_longer_true: [] }
const folder = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-later-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
function life(t: TestContext, replies: object[][] = []) {
  const dir = folder(t), clock = { at: Date.now() + until(9, Date.now()) }, world = new World(dir, () => clock.at), memory = new Memory(dir), journal = new Journal(dir), sent: Anthropic.MessageCreateParamsNonStreaming[] = []
  world.state.seen = allSeen(); world.mortal = false
  const client: Client = { messages: { async create(p) { sent.push(structuredClone(p)); const r = replies.shift() ?? says('Hm.'); return { content: r, usage: { input_tokens: 9, output_tokens: 9 }, stop_reason: r.some(b => 'name' in b) ? 'tool_use' : 'end_turn' } as unknown as Anthropic.Message } } }
  t.after(() => world.stop())
  const start = (from = new Memory(dir)) => new Mind({ world, client, purse: new Purse(dir, 1), see: async () => Buffer.from('x'), name: 'Test', model: 'claude-haiku-5-5', gap: 0, memory: from, journal })
  const text = () => sent.at(-1)!.messages.flatMap(m => (typeof m.content === 'string' ? [m.content] : m.content.map(b => (b.type === 'text' ? b.text : '')))).join('\n')
  /** He sleeps a whole night, and wakes up. */
  const night = async (mind: Mind) => {
    const at = clock.at += until(21, clock.at); world.state.events = [...world.state.events, { at, text: 'Went to sleep in the bed' }]; world.state.activity = { kind: 'sleep', start: at, until: at + 9 * HOUR, bed: true }
    clock.at += HOUR; await mind.dream(); clock.at = at + 9 * HOUR; world.state.activity = { kind: 'idle', start: clock.at }; world.state.events = [...world.state.events, { at: clock.at, text: 'Woke up' }]; world.state.woke = world.state.slept = clock.at
  }
  return { dir, clock, world, memory, journal, sent, mind: start(memory), start, text, night }
}

const PALE = ['The pale mushroom stands beside the hedge, and the robin eats small things there, not roots or herbs.', 'The robin eats small things beside the hedge where the pale mushroom stands, not roots or herbs at all.']

test('a new conversation has at most three kept thoughts, none nearly the same as another, and none from before the night', async t => {
  const l = life(t), all = [...PALE, 'Six sticks lean on the fallen log, and the back side is open.', 'Clay from the bank cracks near fire.', 'Reeds float.', `day 1, evening: The hedgehog came close.`]
  for (const thought of all) { l.world.writeDiary(thought); l.clock.at += HOUR }
  await l.mind.think()
  const heading = /Thoughts that you kept:\n([\s\S]*?)\n\n/.exec(l.text())![1]!.split('\n')
  assert.equal(heading.length, 3); assert.match(heading[2]!, /The hedgehog came close/); assert.doesNotMatch(heading[2]!, /day 1.*day 1/); assert.doesNotMatch(l.text(), /robin eats/)
  l.world.writeDiary(PALE[0]!); l.world.writeDiary(PALE[1]!); rmSync(join(l.dir, 'talk.json')); await l.start().think()
  assert.equal(l.text().match(/robin eats/g)!.length, 1, 'only the newer one of two that are nearly the same')
  await l.night(l.mind); await l.mind.think()
  assert.doesNotMatch(l.text(), /Thoughts that you kept/); assert.doesNotMatch(l.text(), /Reeds float/)
  for (const thought of all) assert(l.world.readDiary().includes(thought), 'he can go over all of them')
})

test('what he kept for something that he began comes back after the night through his memory, and one that says the same again takes the place of the old one', async t => {
  const l = life(t, [[call('wish', { wish: 'Finish the willow basket' }), ...PALE.map(thought => call('keep_thought', { thought })), call('keep_thought', { thought: 'The willow basket has a round bottom now, and its sides are open.' })], says('Hm.'), says(JSON.stringify(NIGHT))])
  await l.mind.think()
  assert.deepEqual(l.memory.moments.filter(m => /robin/.test(m.text)).map(m => m.text), [`You thought: ${PALE[1]}`])
  await l.mind.think(); assert.doesNotMatch(JSON.stringify(l.sent.at(-1)!.messages.at(-1)), /You thought/, 'it is in this conversation already')
  await l.night(l.mind); await l.mind.think()
  assert.doesNotMatch(l.text(), /Thoughts that you kept/); assert.match(l.text(), /\(day 1, .*\) You thought: The willow basket has a round bottom now/)
})

const SPLINTER = 'There is a splinter in my palm that I have not looked at yet.'
const old = (at: number, text: string, more: Partial<Moment> = {}) => ({ at, text, kind: 'night' as const, place: '', feeling: '', mood: 55, strength: 0.7, ...more })

test('the night can mark what he thought as not so, on the evidence of the day. He remembers both, and what must stay has no number', async t => {
  const looked = call('look_at', { target: 'splinter in my palm', in_your_head: 'Now I look for it.' }), found = 'The skin of my paw is whole, and no splinter is in it.'
  const answer = { ...NIGHT, dream: 'A whale sang.', no_longer_true: [{ number: 1, found }, { number: 1, found: 'Again.' }, { number: 7, found }, { number: 2, found: 'A whale sang.' }] }
  const l = life(t, [[looked], says('Good.'), says(JSON.stringify(answer))]), before = l.clock.at - 3 * DAY
  l.world.state.born -= 4 * DAY
  l.memory.keep(old(before, SPLINTER)); l.memory.keep(old(before + 1, 'Got ill from eating mushrooms.', { kind: 'happened' })); l.memory.keep(old(before + 2, 'Found out how to make fire', { kind: 'happened' })); l.memory.keep(old(before + 3, 'Was almost dead', { kind: 'happened', deep: true })); l.memory.keep(old(before + 4, 'The brown mushrooms made me ill.')); l.memory.keep(old(before + 5, 'The pool is deep.'))
  await l.mind.think(); await l.mind.think(); await l.night(l.mind)
  const words = String(l.sent.at(-1)!.messages[0]!.content), older = /Older memories:\n([\s\S]*?)\n\n/.exec(words)![1]!
  assert.match(words, /What came of it: .*There is no splinter in it/); assert.match(older, /1\. \(.*\) There is a splinter/); assert.match(older, /2\. \(.*\) The pool is deep/)
  for (const l of older.split('\n').filter(l => /ill|fire|dead/.test(l))) assert.match(l, /^\(/)
  const m = l.memory.moments.find(m => /splinter in my palm/.test(m.text) && m.kind === 'night')!
  assert.equal(m.text, `Once you thought: "${SPLINTER}" Later you found: ${found}`); assert(m.strength <= 0.36)
  assert(l.memory.moments.some(m => m.text === 'The pool is deep.'), 'a dream is no evidence'); assert.equal(new Memory(l.dir).moments.find(o => o.id === m.id)!.text, m.text)
})

test('an old belief that the day speaks against comes into the dream, also when chance would leave it out', async t => {
  const l = life(t, [[call('look_at', { target: 'splinter in my palm' })], says('Good.'), says(JSON.stringify(NIGHT))]), before = l.clock.at - 9 * DAY
  l.memory.keep(old(before, SPLINTER, { strength: 0.6 })); for (let i = 0; i < 60; i++) l.memory.keep(old(before + i * HOUR, `Bird ${i} sang in tree ${i * 7}.`, { strength: 1 }))
  await l.mind.think(); await l.mind.think(); await l.night(l.mind)
  assert.match(String(l.sent.at(-1)!.messages[0]!.content), /\d\. \(.*\) There is a splinter/)
})

test('a wish that cannot be done ends as that, and not as one that came true', async t => {
  const l = life(t, [[call('wish', { wish: 'Get the splinter out' })], [call('change_wish', { number: 1, end: 'could not be' })]])
  await l.mind.think(); l.clock.at += 2 * HOUR; l.world.describe(); const was = l.world.state.body.purpose; await l.mind.think()
  assert(l.memory.moments.some(m => m.text === 'Something you wanted could not be: Get the splinter out')); assert.equal(l.memory.wishes.open.length, 0); assert(l.world.state.body.purpose <= was)
})

test('the same wish stands once, and the new time counts', async t => {
  const l = life(t, [[call('wish', { wish: 'See the hill' }), call('wish', { wish: 'see the hill.', when: 'tomorrow' })]]), { wishes } = l.memory
  await l.mind.think(); await l.mind.think()
  assert.deepEqual(wishes.open.map(w => [w.text, w.when]), [['See the hill', 'tomorrow']]); assert.match(JSON.stringify(l.sent.at(-1)!.messages), /You carry this wish already\. It is wish 1\./)
  const two = wishes.add('Swim', '', l.clock.at, l.world.state.born)!; wishes.change(two, 'See the hill', undefined, l.clock.at, l.world.state.born)
  assert.deepEqual(wishes.open.map(w => w.id), [two.id])
})

test('a season is a time: before winter comes in autumn, and spring only when it is spring, also when the year had to wait', t => {
  const now = Date.now(), born = now - hourOf(now) * HOUR + 8 * HOUR, at = (when: string, day: number, away = 0) => { const v = timeOf(when, born + day * DAY, born, away); return v && yearDay(v, { born, away }) }
  const near = (is: number | null, day: number) => assert(is !== null && Math.abs(is - day) < 0.5, `${is} is not ${day}`)
  near(at('before winter', 3), 30); near(at('before the first snow', 3), 30); near(at('before winter', 32), 34); near(at('when spring comes', 30), 0); near(at('in autumn', 3), 24); near(at('next summer', 20), 12); near(at('after the winter', 30), 0); near(at('when the snow melts', 40), 0); near(at('when the winter is over', 40), 0); near(at('in the fall', 3), 24)
  for (const w of ['at the spring', 'before I fall asleep', 'when Ingrid comes', 'when I fall']) assert.equal(at(w, 3), null, w)
  const wishes = new Wishes(folder(t)), set = born + 30 * DAY; wishes.add('Plant', 'when spring comes', set, born)
  const due = wishes.open[0]!.due!; assert.equal(seasonOf(due, { born }), 'spring'); assert.equal(wishes.now(due, [], '', { born }).length, 1); assert.equal(wishes.now(due, [], '', { born, away: 2 * DAY }).length, 0); assert.equal(wishes.now(due + 2 * DAY, [], '', { born, away: 2 * DAY }).length, 1)
})

test('now and then he hears where the land that he has seen ends: a fact, once a day, and never when he has other needs', t => {
  const l = life(t), { state: s } = l.world, { will } = l.memory, noon = l.clock.at + until(12, l.clock.at), body = structuredClone(s.body)
  const ask = (now: number) => { // in some hours of quiet all that can come up by itself has its turn
    const got: string[] = []
    for (let i = 0; i < 40; i++) { s.fun = { at: now, level: 90 }; will.after([], [], '', now + i); const g = will.passing(s, l.memory, '', now + i * HOUR / 1.3, new Set(), () => undefined); will.told(); if (g) got.push(g) }
    return got.filter(g => /further than you have ever been|never been in the land behind/.test(g))
  }
  const life_ = (now: number) => { Object.assign(s, { woke: now - HOUR, relieved: now, washed: now, body: { ...body, at: now, food: 80, water: 80, warm: 80, health: 90, calm: 80, sick: 0 } }) }
  s.seen = freshSeen(); s.seen.things = Object.fromEntries(sourcesNear([s.x, s.z], 25).map(o => [o.id, 1]))
  for (const n of landmarksNear(...LAND.at, 24)) s.seen.places[n.id] = { at: 0, what: n.name, spot: n.at, stand: n.stand }
  life_(noon); s.body.food = 20; assert.deepEqual(ask(noon), []); life_(noon + 3 * DAY); s.body.warm = 20; assert.deepEqual(ask(noon + 3 * DAY), [])
  life_(noon + 6 * DAY); const got = ask(noon + 6 * DAY); assert(got.length >= 1 && got.length <= 2, got.join('|')); t.diagnostic(got.join(' | '))
  for (const g of got) { assert.match(g, /^(You see .+ from here, (close|a few steps away|not far|far away), (in front of you|behind you|to your (left|right))\. You have never been in the land behind .+\.|The land goes on (in front of you|behind you|to your (left|right)), further than you have ever been\.)$/); assert.doesNotMatch(g, /\d|could|should|maybe/) }
  s.seen.places = {}; life_(noon + 12 * DAY); assert.match(ask(noon + 12 * DAY)[0]!, /^The land goes on /)
  s.seen = allSeen([s.x, s.z], 160); life_(noon + 18 * DAY); assert.deepEqual(ask(noon + 18 * DAY), [], 'when he knows all of it, nothing is said')
})
