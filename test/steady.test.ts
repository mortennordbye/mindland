/** His mind stays on the work that he began: what the night adds waits behind it, long work counts as his choice, and what is over or known is not told again and again. From his life on 29 December 2026. */
import { at as free, shelter, thing } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { nearlySame } from '../src/server/alike.ts'
import { buildingOf, namesWork, promises, serves } from '../src/server/chosen.ts'
import { Purse } from '../src/server/cost.ts'
import { DayList } from '../src/server/daylist.ts'
import { didOf } from '../src/server/didof.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind } from '../src/server/mind.ts'
import { Will } from '../src/server/will.ts'
import { markEnds, openStep, Wishes, type Wish } from '../src/server/wishes.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { setGrow, type Grow } from '../src/shared/grow.ts'
import { siteFor } from '../src/shared/made.ts'
import { Virtual } from '../tools/virtual.ts'

const BORN = Date.UTC(2027, 5, 1), NINE = BORN + 5 * DAY + until(9, BORN), ON: Grow[] = ['drive', 'matter', 'needs', 'pace', 'hangs', 'sense', 'turns', 'home']
const HOUSE = 'To have a house of wood next to my shelter, with a door that shuts.', BEAMS = 'Finish the beams, so they lie fast across the posts'
const steps = (...all: string[]) => all.map(text => ({ text }))
const PLAN = steps(BEAMS, 'Close the roof with poles and sticks', 'Cover the roof with reeds')
const PLAIN = { dream: 'Grass.', stays: [], i_am: '', wishes: [], no_longer_true: [] }
const goods = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, n]) => [k, { n, old: 0, wet: 0 }]))

/** Nine in the morning. Four posts of his house stand beside his shelter, and the beams on them are half done. */
function life(t: TestContext, from = NINE) {
  setGrow(ON); const log = console.error; console.error = () => {}
  const dir = mkdtempSync(join(tmpdir(), 'ai-steady-')), clock = new Virtual(from), w = new World(dir, clock.now, clock), s = w.state; w.mortal = false
  t.after(() => { w.stop(); console.error = log; setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  Object.assign(s, { born: BORN, items: [], news: [], heaps: [], carry: {}, events: [] }); const h = shelter(w)
  const p = siteFor('house', s.built, { x: h.x + 6, z: h.z, heading: 0 }, []); if (typeof p === 'string') throw new Error(p)
  for (const side of ['front left', 'front right', 'back left', 'back right'] as const) thing(w, 'post', p, { site: 's99', side })
  const beams = thing(w, 'beams', p, { site: 's99', side: '' }, 0.5), memory = new Memory(dir), journal = new Journal(dir), { wishes } = memory, sent: Anthropic.MessageCreateParamsNonStreaming[] = [], replies: object[][] = []; beams.mix = {}
  const well = () => { const now = w.now(), s = w.state; Object.assign(s.body, { at: now, food: 90, water: 90, warm: 80, health: 95, calm: 80, wet: 0, fear: 0, sick: 0, hurt: 0 }); Object.assign(s, { relieved: now, washed: now, drank: now, waits: null }); if (s.activity.kind !== 'sleep') s.activity = { kind: 'idle' } }
  s.woke = from - HOUR; const all = w.describe.bind(w); w.describe = (...a) => all(...a).split('\n').filter(o => !o.startsWith('Animals near you: ')).join('\n')
  const client = { messages: { create: async (p: Anthropic.MessageCreateParamsNonStreaming) => { sent.push(structuredClone(p)); const content = replies.shift() ?? [{ type: 'text', text: p.output_config?.format ? JSON.stringify(PLAIN) : 'Hm.' }]; return { content, stop_reason: content.some(b => 'name' in b) ? 'tool_use' : 'end_turn', usage: { input_tokens: 100, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null } } as unknown as Anthropic.Message } } }
  const mind = new Mind({ world: w, client, purse: new Purse(dir, 1, clock.now), see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 0, memory, journal })
  let n = 0
  const read = () => { const c = sent.at(-1)!.messages.at(-1)!.content; return typeof c === 'string' ? c : c.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('\n') }
  /** One thought with this act. It gives the words that he reads in it. */
  const think = async (name?: string, input: object = {}) => { await clock.run(clock.now() + 0.05 * HOUR); well(); if (name) replies.push([{ type: 'tool_use', id: `c${++n}`, name, input }]); let over = false; const done = mind.think().finally(() => { over = true }); await clock.run(clock.now() + DAY, () => over); await done; return read() }
  /** He sleeps now, and dreams this. */
  const night = async (d: object) => { replies.push([{ type: 'text', text: JSON.stringify({ ...PLAIN, ...d }) }]); const now = w.now(); w.state.activity = { kind: 'sleep', start: now, until: now + 9 * HOUR } as typeof s.activity; await mind.dream(); return read() }
  return { did: () => journal.steps.findLast(o => o.kind === 'thought')!.did!, dir, clock, w, get s() { return w.state }, h, p, get beams() { return w.state.built.find(b => b.what === 'beams')! }, memory, journal, wishes, think, night, go: async (hours: number) => { await clock.run(clock.now() + hours * HOUR); well() } }
}
const axe = (more: object = {}) => ({ wishes: [{ number: 0, wish: 'To have a sharp axe, so thick wood goes quicker', is: 'new', steps: [{ step: 'Hit a stone until it has an edge', done: false }], work_on: true, ...more }] })
type Life = ReturnType<typeof life>
const wants = (l: Life) => { const house = l.wishes.add(HOUSE, '', NINE - DAY, BORN)!, friend = l.wishes.add('To see the lake', '', NINE - DAY, BORN)!; l.wishes.plan(friend, steps('Go to the lake'), true, NINE - HOUR); l.wishes.plan(house, PLAN, false, NINE - DAY); house.stood = NINE - DAY; return { house, friend } }

test('a new wish of the night waits behind the building that he began, and that work leads next', async t => {
  const l = life(t, NINE + 11 * HOUR), { house, friend } = wants(l); await l.think(); await l.night(axe())
  const n = l.wishes.open.find(w => /axe/.test(w.text))!; assert(n.plan?.length, 'it is there with its plan'); assert.equal(l.wishes.front?.id, friend.id)
  l.wishes.takeTurns(NINE + 30 * HOUR, false); assert.equal(l.wishes.front?.id, house.id)
  l.wishes.takeTurns(NINE + 40 * HOUR, true); assert.equal(l.wishes.front?.id, house.id); l.wishes.workOn(n, NINE + 41 * HOUR); assert.equal(l.wishes.front?.id, n.id, 'by day he chooses freely'); assert(!n.behind)
})
test('without a half-done building, or when nothing more can be done for it, the new wish leads as before', async t => {
  for (const how of ['whole', 'no step', 'not begun'] as const) {
    const l = life(t, NINE + 11 * HOUR), { house } = wants(l); if (how === 'whole') for (const what of ['roof', 'wall', 'floor', 'door'] as const) for (const side of what === 'roof' ? ['left', 'right'] as const : what === 'wall' ? ['back', 'left', 'right', 'front'] as const : ['' as const]) thing(l.w, what, l.p, { site: 's99', side })
    if (how === 'whole') l.beams.left = 0; if (how === 'not begun') l.s.built = l.s.built.filter(b => b.site !== 's99'); if (how === 'no step') l.wishes.stepsDone(house, [1, 2, 3], { lived: NINE })
    await l.think(); await l.night(axe()); assert.match(l.wishes.front!.text, /axe/, how); l.w.stop()
  }
})
test('a building that stood still for two of his days, also in its turn, holds back no tool', t => {
  setGrow(ON); const dir = mkdtempSync(join(tmpdir(), 'ai-steady-')); t.after(() => { setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  const w = new Wishes(dir), at = (h: number) => NINE + h * HOUR, house = w.add(HOUSE, '', NINE - DAY, BORN)!, lake = w.add('To see the lake', '', NINE - DAY, BORN)!; w.plan(lake, steps('Go to the lake'), false, at(0)); w.plan(house, PLAN, true, at(0)); w.stands(house, 5, at(0))
  const tool = w.add('To have a sharp axe', '', at(10), BORN)!; assert.equal(w.mayLead(tool, at(10), true), false); w.plan(tool, steps('Hit a stone'), false, at(10))
  w.takeTurns(at(25), false); assert.equal(w.front?.id, lake.id); w.takeTurns(at(50), false); assert.equal(w.front?.id, tool.id, 'it had its turn and nothing moved')
  const two = w.add('To have a rope ladder', '', at(60), BORN)!; assert.equal(w.mayLead(two, at(60), true), true); w.stands(house, 6, at(61)); assert.equal(w.mayLead(two, at(62), true), false, 'it moves again')
  // The same without a turn for it: it was only not in his mind. But not for ever.
  delete house.stood; house.front = undefined; assert.equal(w.mayLead(two, at(61 + 50), true), false); assert.equal(w.mayLead(two, at(61 + 97), true), true)
  const again = new Wishes(dir); assert.deepEqual(again.find(two.id)!.behind, true); assert.deepEqual(again.find(house.id)!.stands, house.stands)
})
test('when the same work fails again and again, the tool that waits behind it may come', t => {
  setGrow(ON); const dir = mkdtempSync(join(tmpdir(), 'ai-steady-')); t.after(() => { setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  const w = new Wishes(dir), house = w.add(HOUSE, '', NINE - DAY, BORN)!, tool = w.add('To have a sharp axe', '', NINE, BORN)!; w.plan(house, PLAN, true, NINE); w.stands(house, 5, NINE); w.plan(tool, steps('Hit a stone'), w.mayLead(tool, NINE, true), NINE)
  w.takeTurns(NINE + 25 * HOUR, false); assert.equal(w.front?.id, house.id, 'alone with it the house stays'); for (let i = 0; i < 4; i++) w.vain(house, 'Tried to cut the pole'); w.takeTurns(NINE + 26 * HOUR, false); assert.equal(w.front?.id, tool.id)
})
test('the building of a wish: only what is begun and not whole, and how far it is', t => {
  const l = life(t), { house, friend } = wants(l), food = l.wishes.add('To have food in my house', '', NINE, BORN)!
  assert.equal(buildingOf(house, l.s), l.s.built.filter(b => b.site === 's99').reduce((n, b) => n + b.work - b.left, 0)); assert.equal(buildingOf(friend, l.s), undefined); assert.equal(buildingOf(food, l.s), undefined)
  const roof = l.wishes.add('To have a shelter that keeps me dry', '', NINE, BORN)!; assert.equal(buildingOf(roof, l.s), undefined, 'that one is whole')
})

test('the parts of a house are the house, and the parts of other things are not', t => {
  const l = life(t), { house, friend } = wants(l), act = (thing: string, head: string, on?: string) => serves(house, { name: 'put_down', input: { what: thing, ...(on && { on }) }, head, moved: '' })
  for (const n of ['beams', 'the beams on the posts', 'roof', 'wall', 'floor of the house', 'door']) assert(namesWork(house, n), n)
  for (const n of ['roof of my shelter', 'fence posts', 'floor of the storehouse', 'wall of the garden', 'bed']) assert(!namesWork(house, n), n); assert(!namesWork(friend, 'beams'))
  assert(act('2 poles', 'Two poles here, ready for the beams.')); assert(act('pole', 'Good for the beams. I carry it home.')); assert(act('pole', 'Up it goes.', 'posts')); assert(act('sticks', 'These are for the roof.'))
  for (const [what, head, on] of [['sticks', 'Sticks for the roof of my shelter.'], ['reeds', 'I lay them on the floor.'], ['sticks', 'By the door they are out of my way.'], ['pole', 'A pole for the fence posts.'], ['pole', 'For the fire, beside the posts.'], ['pole', 'A long one.'], ['stone', 'A stone for the beams.']] as [string, string, string?][]) assert(!act(what, head, on), head)
  assert(promises(house, 'I will finish the beams now.')); assert(!promises(house, 'I will mend the roof of my shelter.')); assert(!promises(house, 'I will finish the beams tomorrow.'))
})
test('two hours at the beams are his choice, and so is an act that begins soon after the end of another one', t => {
  const l = life(t), { house, friend } = wants(l), { wishes } = l, at = (h: number) => NINE + h * HOUR
  assert.equal(wishes.chose(house, at(3), false, at(3), at(3)), false); assert.equal(wishes.chose(house, at(6), false, at(6), at(5.4)), false); assert.equal(wishes.front?.id, friend.id)
  assert.equal(wishes.chose(house, at(8.2), false, at(8.2), at(7.6)), true, 'the end is more than two hours later, the begin is not'); wishes.workOn(friend, at(9)); assert.equal(wishes.chose(house, at(12), false, at(12), at(10)), true, 'one long work alone')
  wishes.workOn(friend, at(12.5)); assert.equal(wishes.chose(house, at(13), false, at(13), at(11.9)), false, 'not from one that he chose less than an hour ago')
})
test('in his thoughts: one long work at the beams brings the house in front', async t => { // the same chance each time: an animal that comes by can end the work early
  t.mock.method(Math, 'random', () => 0.5)
  const l = life(t), { house } = wants(l), spot = { x: l.p.x + 1, z: l.p.z + 1 }; l.beams.left = l.beams.work; l.beams.mix = {}; Object.assign(l.s, { ...spot, carry: goods({ pole: 4, vine: 4 }) }); await l.think()
  await l.think('try', { action: 'tie', things: ['4 poles', '4 vines'], on: 'posts', idea: 'beams across the posts' }); assert.equal(l.wishes.front?.id, house.id)
})

const OPEN = /The beams on the posts of the house that you began are/g, times = (t: string) => (t.match(OPEN) ?? []).length
test('how his work stands comes at the start, when it changed, beside it and with stuff for it in his paws, and else not', async t => {
  const l = life(t), far = free(-8, -8), to = (at: { x: number; z: number }, carry: Record<string, number> = {}) => Object.assign(l.s, { x: at.x, z: at.z, carry: goods(carry) }), { house } = wants(l); l.wishes.workOn(house, NINE - HOUR); const near = { x: l.p.x + 5, z: l.p.z }
  to(near); assert(times(await l.think()) >= 1, 'at the start'); const next = await l.think(); assert.equal(times(next), 0, next); assert.doesNotMatch(next, /still takes|is missing/, 'and not beside the step either')
  to({ ...near, z: near.z + 1 }); assert.equal(times(await l.think()), 0, 'another side is no news'); to(near, { stone: 1 }); assert.equal(times(await l.think()), 0); to(near, { pole: 1 }); assert.equal(times(await l.think()), 1, 'he holds a pole')
  to(near); assert.equal(times(await l.think()), 0); l.beams.left = l.beams.work * 0.2; assert.equal(times(await l.think()), 1, 'it changed'); assert.equal(times(await l.think()), 0); to(l.p); assert.equal(times(await l.think()), 1, 'beside it'); assert(far)
})

test('when a thing is made, the tries for it that failed are over, and other ones stay', async t => {
  const l = life(t), { house } = wants(l), found = ['You tried to weave the vines and the ferns. It begins to be a basket. Then the vines are at an end.', 'You tried to weave the reeds. It falls apart.', 'You tried to cut the log. The wood only gets a dent.']; await l.think()
  Object.assign(house, { found: [...found], learned: { at: NINE, text: found[0] } }); l.s.carry = goods({ reed: 12, vine: 3 }); await l.think('try', { action: 'weave', things: ['12 reeds', '2 vines'], idea: 'a basket' })
  assert.match(l.did()[0]!.result!, /You have 1 basket/); assert.deepEqual(house.found, [found[2]]); assert.equal(house.learned, undefined)
})
test('a step whose end is there does not stand open: a fire, a thing or a stone that came after he wrote it', t => {
  const l = life(t), { s, wishes } = l, w = wishes.add('To have warm evenings', '', NINE, BORN)!, plan = (...all: string[]) => { wishes.plan(w, [], true, NINE); wishes.plan(w, steps(...all, 'Sing'), true, NINE) }, open = () => { markEnds(w, s, l.w.now()); return openStep(w)!.text }, ev = (text: string, h = 1) => { s.events = [{ at: NINE + h * HOUR, text }] }
  const SPARK = 'Find a better stone to strike, so the sparks will come'
  plan(SPARK); assert.equal(open(), SPARK); ev('Made a fire', -1); assert.equal(open(), SPARK, 'that one was before'); ev('Tried to make a fire'); assert.equal(open(), SPARK); ev('Made a fire'); assert.equal(open(), 'Sing'); assert.match(wishes.sayPlan(w), /sparks will come \(You have made a fire since you wrote this\)/); assert(!w.plan![0]!.done, 'only he calls it done')
  for (const text of ['Feed the fire before noon', 'Make a fire each evening', 'Make a fire and cook the roots', 'Make a fire by the lake', 'Gather sticks for a fire', 'Sit by the fire']) { plan(text); assert.equal(open(), text) }
  plan('Make a rope of long grass'); ev('Made a basket'); assert.match(open(), /rope/); ev('Made a rope'); assert.equal(open(), 'Sing')
  const STONE = 'Look for another dark smooth stone, so I have one to spare'; plan(STONE); s.events = []; s.carry = goods({ flint: 2 }); assert.equal(open(), STONE); s.carry = goods({ flint: 3 }); assert.equal(open(), 'Sing'); assert.match(wishes.sayPlan(w), /You have three dark smooth stones with you/)
  s.carry = {}; ev('Gathered 1 dark smooth stone'); assert.equal(open(), 'Sing'); ev('Gathered 1 stone'); assert.equal(open(), STONE); plan('Fetch a log'); ev('Gathered 1 log'); assert.equal(open(), 'Fetch a log', 'nobody sees where he wants it')
  // The night writes the same step again: it keeps its time. A step from before this has none, and then nobody knows.
  plan(SPARK); ev('Made a fire'); wishes.plan(w, steps(SPARK), true, NINE + 9 * HOUR); assert.equal(w.plan![0]!.at, NINE); markEnds(w, s, l.w.now()); assert.match(wishes.sayPlan(w), /You have made a fire/); delete (w as Wish).plan![0]!.at; markEnds(w, s, l.w.now()); assert.doesNotMatch(wishes.sayPlan(w), /made a fire/)
})

test('what came of a thing that he wanted for the day', () => {
  setGrow(ON); const whole = (e: string, ...x: string[]) => didOf(e, x).whole
  assert(whole('Light a fire with birch bark and roast the roots while it is hot.', 'Made a fire', 'Cooked 2 roots over the fire')); assert(!whole('Light a fire with birch bark and roast the roots while it is hot.', 'Cooked 2 roots over the fire', 'Tried to make a fire'))
  assert.deepEqual(didOf('Get a stone and reeds, so the mat lies still.', ['Gathered 1 stone']), { did: ['you gathered a stone'], whole: false }); assert(whole('Get a stone and reeds, so the mat lies still.', 'Gathered 1 stone', 'Gathered 3 reeds'))
  assert(whole('Lay the wet moss and grass on the rack by the door, and gather some berries.', 'Put moss on the drying rack', 'Hung grass on the drying rack', 'Gathered 5 berries')); assert(!whole('Put the loose ferns in the basket.', 'Put ferns on the ground')); assert(whole('Finish the beams on the posts.', 'Built the beams on the posts')); assert(!whole('Finish the beams on the posts.', 'Worked on the beams on the posts'))
  assert(whole('Pick up the blue thread, the shell and the walking stick.', 'Picked up the spool of blue thread', 'Gathered 1 shell', 'Picked up the walking stick')); assert(!whole('Fetch the stone.', 'Gathered 1 dark smooth stone'))
  for (const e of ['Eat no more than one berry.', 'Look into the fish trap.', 'Gather roots each morning.', 'Sit by the lake.', 'Be kind.', '']) assert(!whole(e, 'Ate a berry', 'Gathered 3 roots', 'Made a fire'), e); setGrow([])
})
test('the list of the day leaves out what he did, says what he began, and does not forget it', t => {
  const { dir, s, w } = life(t), list = new DayList(dir), night = NINE - 11 * HOUR; list.leaves({ for_the_day: ['Make a fire.', 'Fetch a stone and reeds.', 'Look into the trap.'] }, night, NINE - 10 * HOUR, 1, () => true)
  const says = (l = list) => l.tell(s, w.now(), night, true)?.text; assert.equal(says(), 'Before you slept you wanted this for the day: Make a fire. Fetch a stone and reeds. Look into the trap.')
  s.events = [{ at: NINE - 10.5 * HOUR, text: 'Gathered 2 reeds' }, { at: NINE, text: 'Made a fire' }, { at: NINE, text: 'Gathered 1 stone' }]; assert.equal(says(), 'Before you slept you wanted this for the day: Fetch a stone and reeds. Since then you gathered a stone. Look into the trap.'); s.events = []; assert.doesNotMatch(says()!, /fire/); assert.match(list.over(s, NINE + 13 * HOUR, night)!, /Make a fire/, 'the night hears all of it')
  list.leaves({ for_the_day: ['Make a fire.'] }, NINE, NINE + HOUR, 1, () => true); s.events = [{ at: NINE + 2 * HOUR, text: 'Made a fire' }]; assert.equal(list.tell(s, NINE + 3 * HOUR, NINE, true), undefined)
})

test('a thought that says nearly the same as one of today is not kept twice', async t => {
  const l = life(t), one = 'Day 6, morning, at the shelter: The five shells lie in a row by the door. The mat is nearly done, and I will weave the edge after the rain.', two = 'The five shells lie in a row by the door. The mat is still nearly done. I will weave the edge after the rain.'
  const keep = async (thought: string) => { await l.think('keep_thought', { thought }); return [l.did()[0]!.result, l.s.diary.length, l.memory.moments.filter(m => m.text.startsWith('You thought')).length] }
  assert.deepEqual(await keep(one), ['It stays in your head.', 1, 1]); assert.deepEqual(await keep(two), ['You thought nearly the same today already, and it is still in your head.', 1, 1]); assert.equal((await keep(two.replace('five', 'nine')))[1], 2, 'another number is news')
  assert(!nearlySame(one, 'The dog came to me at the lake and sat down.')); await l.go(24); l.s.activity = { kind: 'idle' }; await l.think(); assert.equal((await keep(two))[0], 'It stays in your head.', 'another day')
})

test('a word about tomorrow comes back on the next day, and not after he did it', t => {
  const l = life(t), { s, memory } = l, a = (name: string, input: object, result = '') => ({ name, input: input as Record<string, unknown>, ok: true, result }), w = memory.will, say = (...x: string[]) => w.after([], x, '', NINE)
  for (const x of ['Tomorrow: reeds, the mat.', 'Tomorrow I go back for the shell.', 'Tomorrow I will go back for the shell.', 'Tomorrow the mat, first thing.']) { const v = new Will(mkdtempSync(join(tmpdir(), 'ai-steady-'))); v.after([], [x], '', NINE); assert.deepEqual(v.begun.map(b => b.text), [x]) }
  say('Tomorrow it rains again.', 'Tomorrow the roots will be dry.', 'Tomorrow I rest by the lake.', 'Tomorrow is a new day for me.', 'I said tomorrow, and that is over.', 'In the morning the trap was empty.'); assert.equal(w.begun.length, 0)
  say('Tomorrow I go back for the shell.', 'Tomorrow: reeds, the mat.'); const comes = (h: number) => { for (let i = 0; i < 40; i++) { const x = w.passing(s, memory, '', NINE + h * HOUR + i * 41 * 60_000, new Set(), () => undefined); w.undo(); if (/these were your words/.test(x ?? '')) return x } }
  s.woke = NINE - HOUR; assert.equal(comes(2), undefined, 'not before he slept'); s.woke = NINE + 20 * HOUR; assert.match(comes(21)!, /Tomorrow/)
  w.after([a('walk_to', { target: 'shell' }), a('look_at', { target: 'mat' })], [], '', NINE + 22 * HOUR); assert.equal(w.begun.length, 2); w.after([a('pick_up', { thing: 'shell' })], [], '', NINE + 22 * HOUR); assert.deepEqual(w.begun.map(b => b.text), ['Tomorrow: reeds, the mat.']); w.after([a('try', { action: 'weave', things: ['2 reeds'], on: 'mat' })], [], '', NINE + 23 * HOUR); assert.equal(w.begun.length, 0)
})
test('an older plan and an older list of the day still open', t => {
  setGrow(ON); const dir = mkdtempSync(join(tmpdir(), 'ai-steady-')); t.after(() => { setGrow([]); rmSync(dir, { recursive: true, force: true }) }); const w = new Wishes(dir), o = w.add(HOUSE, '', NINE, BORN)!; w.plan(o, PLAN, true, NINE); assert(w.mayLead(w.add('To see the sea', '', NINE, BORN)!, NINE), 'nobody has looked at the house yet'); w.stands(o, 5, NINE + HOUR); w.stands(o, 5, NINE + 5 * HOUR); assert.equal(o.stands!.at, NINE + HOUR); w.stands(o, undefined, NINE + 6 * HOUR); assert.equal(o.stands, undefined)
})
