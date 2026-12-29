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
  const again = new Wishes(dir); assert.equal(again.find(two.id)!.behind, at(62)); assert.deepEqual(again.find(house.id)!.stands, house.stands)
})
test('no new wish waits for ever, however he works on the building', t => {
  const dirs: string[] = []; t.after(() => { setGrow([]); for (const d of dirs) rmSync(d, { recursive: true, force: true }) }); setGrow(ON)
  /** After so many of his hours the wish of the night leads for the first time. every: so often he works on the house. */
  const first = (text: string, every: number, more: string[] = ['To see the lake', 'To sing a new song'], old = false) => {
    const dir = mkdtempSync(join(tmpdir(), 'ai-steady-')); dirs.push(dir); let w = new Wishes(dir), far = 1; const house = w.add(HOUSE, '', NINE, BORN)!; w.plan(house, PLAN, true, NINE); w.stands(house, far, NINE); for (const o of more) w.plan(w.add(o, '', NINE, BORN)!, steps('Go there'), false, NINE)
    const { id } = w.add(text, '', NINE + HOUR, BORN)!; w.plan(w.find(id)!, steps('Weave grass'), w.mayLead(w.find(id)!, NINE + HOUR, true), NINE + HOUR); if (old && w.find(id)!.behind) { Object.assign(w.find(id)!, { behind: true }); w.workOn(house, NINE + HOUR); w = new Wishes(dir) }
    for (let h = 1; h < 24 * 20; h++) { const at = NINE + h * HOUR; if (w.front?.id === id) return h; if (h % every === 0) w.stands(w.find(house.id)!, far += 0.5, at); if (h % 24 === 13) w.mayLead(w.find(id)!, at); w.takeTurns(at, h % 24 === 3) }
    return Infinity
  }
  for (const every of [5, 24, 30, 47, 60, 1000]) { const h = first('To have a sharp axe', every); assert(h > 11 && h <= 7 * 24, `each ${every} hours: ${h}`) }
  assert(first('To have a sharp axe', 30, []) <= 6 * 24, 'also alone with the house'); assert(first('To have a sharp axe', 30, undefined, true) <= 7 * 24, 'also one that a version before this one let wait')
  for (const need of ['To have a warm coat for the frost', 'To keep the cold out at night', 'To have clean water near my bed', 'To sleep dry']) assert.equal(first(need, 30), 1, need)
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
  const l = life(t), { house } = wants(l), found = ['You tried to weave the vines and the ferns. It begins to be a basket. Then the vines are at an end.', 'You tried to weave the reeds. It falls apart.', 'You tried to cut the log. The wood only gets a dent.', 'You tried to weave the reeds. It begins to be a roof. Then the reeds are at an end.', 'You tried to weave the vines. The roof of the basket place is too far up.']; await l.think()
  Object.assign(house, { found: [...found], learned: { at: NINE, text: found[0] } }); l.s.carry = goods({ reed: 12, vine: 3 }); await l.think('try', { action: 'weave', things: ['12 reeds', '2 vines'], idea: 'a basket' })
  assert.match(l.did()[0]!.result!, /You have 1 basket/); assert.deepEqual(house.found, found.slice(1), 'only the try that began to be a basket is over'); assert.equal(house.learned, undefined)
})
test('a step whose end is there does not stand open: a fire, a thing or a stone that came after he wrote it', t => {
  const l = life(t), { s, wishes } = l, w = wishes.add('To have warm evenings', '', NINE, BORN)!, plan = (...all: string[]) => { wishes.plan(w, [], true, NINE); wishes.plan(w, steps(...all, 'Sing'), true, NINE) }, open = () => { markEnds(w, s, l.w.now()); return openStep(w)!.text }, ev = (text: string, h = 1) => { s.events = [{ at: NINE + h * HOUR, text }] }
  const SPARK = 'Find a better stone to strike, so the sparks will come'
  plan(SPARK); assert.equal(open(), SPARK); ev('Made a fire', -1); assert.equal(open(), SPARK, 'that one was before'); ev('Tried to make a fire'); assert.equal(open(), SPARK); ev('Made a fire'); assert.equal(open(), 'Sing'); assert.match(wishes.sayPlan(w), /sparks will come \(You have made a fire since you wrote this\)/); assert(!w.plan![0]!.done, 'only he calls it done')
  for (const text of ['Make a fire and cook the roots', 'Make a fire by the lake']) { plan(text); assert.equal(open(), text) }
  plan('Make a rope, so I can tie the mat'); ev('Made a basket'); assert.match(open(), /rope/); ev('Made a rope'); assert.equal(open(), 'Sing')
  const STONE = 'Look for another dark smooth stone, so I have one to spare'; plan(STONE); s.events = []; s.carry = goods({ flint: 3 }); assert.equal(open(), STONE, 'perhaps he had all three when he wrote it'); delete w.plan![0]!.at; s.carry = goods({ flint: 2 }); assert.equal(open(), STONE); s.carry = goods({ flint: 3 }); assert.equal(open(), 'Sing'); assert.match(wishes.sayPlan(w), /You have three dark smooth stones with you/)
  s.carry = {}; s.heaps = [{ id: 'h9', x: s.x, z: s.z, has: goods({ flint: 1 }) }] as unknown as typeof s.heaps; plan(STONE); assert.equal(open(), STONE); s.heaps = []; s.carry = goods({ flint: 1, stone: 3 }); ev('Gathered 1 dark smooth stone'); assert.equal(open(), STONE, 'that one was his already'); s.carry = goods({ flint: 2 }); assert.equal(open(), 'Sing'); assert.match(wishes.sayPlan(w), /You have more dark smooth stones now than when you wrote this/); s.carry = {}; assert.equal(open(), STONE);
  plan(SPARK); ev('Made a fire'); assert.equal(open(), 'Sing'); s.events = []; assert.equal(open(), 'Sing', 'what happened is not kept for long, and the end stays'); plan('Fetch a log'); ev('Gathered 1 log'); assert.equal(open(), 'Fetch a log', 'nobody sees where he wants it')
  // The night writes the same step again: it keeps its time. A step from before this has none, and then nobody knows.
  plan(SPARK); ev('Made a fire'); wishes.plan(w, steps(SPARK), true, NINE + 9 * HOUR); assert.equal(w.plan![0]!.at, NINE); markEnds(w, s, l.w.now()); assert.match(wishes.sayPlan(w), /You have made a fire/); wishes.plan(w, steps('Sing'), true, NINE); wishes.plan(w, steps(SPARK), true, NINE); delete (w as Wish).plan![0]!.at; markEnds(w, s, l.w.now()); assert.doesNotMatch(wishes.sayPlan(w), /made a fire/)
})

/** Each of these is near to what he did since then or has with him, and it is not that. The step stays open and nothing is said. */
const NEAR_STEPS: [string, string[], Record<string, number>?][] = [
  ...['Make a fire pit with stones', 'Build a fire ring of stones', 'Make a fire in the new clay oven', 'Light a fire on the beach', 'Make a fire that burns all night', 'Make a fire with the bow drill', 'Make a fire and dry the cup in it', 'Make a fire big enough to burn the clay', 'Make a big fire', 'Make a fire starter from bark', 'Keep dry grass at home, so the fire starts at once', 'Make fire with two sticks', 'Build a roof over it, so no fire goes out', 'Make a fire, so it burns until the morning', 'Find a stone to strike and hit it, so the sparks will come', 'Feed the fire before noon', 'Make a fire each evening', 'Gather sticks for a fire', 'Sit by the fire', 'Make two fires', 'Make a fire place'].map((s): [string, string[]] => [s, ['Made a fire']]),
  ['Make a fire', ['Tried to make a fire', 'Tried to make a fire. It did not work', 'Put wood on the fire']],
  ['Make a stone hammer', ['Made a thing: stone knife']], ['Make a stone hammer', ['Made 1 stone axe']], ['Make a hammer', ['Made a thing: stone hammer']], ['Make a rope ladder', ['Made 1 rope']], ['Make a rope', ['Made a thing: rope ladder']], ['Make a bigger basket', ['Made 1 basket']], ['Make a basket with a lid', ['Made 1 basket']], ['Make a basket and hang it', ['Made 1 basket']], ['Make a bed for the dog', ['Made a bed']], ['Make a clay pot', ['Made a clay cup']], ['Make a grass mat', ['Made a grass rope']], ['Build a wall on the left side', ['Built a wall']], ['Make a rope of long grass', ['Made a rope']], ['Build a wall', ['Built the left wall']], ['Make two ropes', ['Made 1 rope']], ['Make a basket', ['Picked up the basket']],
  ...['Take a log to the posts', 'Fetch a log', 'Get a log home', 'Take a pole and raise it at the front corner', 'Find a stone and strike it until it has an edge', 'Take a stone and sharpen it', 'Find a stone with a sharp edge', 'Find a flat stone', 'Find a big flat stone for the hearth', 'Find a long straight pole for the ridge', 'Find a pole, then raise it', 'Find a stone axe', 'Find a stone under the lake', 'Find a second stone', 'Find one more stone', 'Find two stones'].map((s): [string, string[], Record<string, number>] => [s, [], { stone: 1, log: 1, pole: 1 }]),
  ['Find another stone', ['Laid down 1 stone', 'Gathered 1 stone'], { stone: 1 }], ['Find another stone', ['Picked up 1 stone']], ['Find another stone', ['Laid down 1 stone', 'Took the stone apart']], ['Find another stone', ['Gathered 1 dark smooth stone']], ['Find another stone', [], { stone: 5 }],
]
test('a step that is only near to what he did stays open, and nothing false stands beside it', t => {
  const l = life(t), { s, wishes } = l, w = wishes.add('To have calm evenings', '', NINE, BORN)!
  for (const [text, did, has = {}] of NEAR_STEPS) { wishes.plan(w, [], true, NINE); wishes.plan(w, steps(text, 'Sing'), true, NINE); s.events = did.map(text => ({ at: NINE + HOUR, text })); s.carry = goods(has); markEnds(w, s, l.w.now()); assert.equal(openStep(w)!.text, text); assert.doesNotMatch(wishes.sayPlan(w), /when you wrote|since you wrote|with you/, text) }
})
const WHOLE: [string, ...string[]][] = [
  ['Make a fire.', 'Made a fire'], ['Light a fire and roast the root before it is dark.', 'Made a fire', 'Cooked roots over the fire'], ['Make a fire, so I can dry my fur.', 'Made a fire'], ['Pick up the walking stick.', 'Picked up the walking stick'], ['Gather a log and a stone.', 'Gathered 2 logs', 'Gathered 1 stone'],
  ['Make a stone axe.', 'Made a thing: stone axe'], ['Make a rope.', 'Made 1 rope'], ['Finish the beams on the posts.', 'Built the beams on the posts'], ['Put the clay cup on the shelf.', 'Put the clay cup on the shelf'], ['Mend the shelter.', 'Mended the shelter'], ['Drink water.', 'Drank water'],
]
/** What happened is near to it, and it is not the whole of it. */
const NOT_WHOLE: [string, ...string[]][] = [
  // a number, more than one, and how much of it
  ['Gather six poles for the roof.', 'Gathered 1 pole'], ['Fetch two logs.', 'Gathered 1 log'], ['Gather many reeds.', 'Gathered 1 reed'], ['Gather some berries.', 'Gathered 5 berries'], ['Gather dry sticks.', 'Gathered 1 stick'], ['Cook the roots.', 'Cooked roots over the fire'], ['Gather enough wood.', 'Gathered 1 stick'], ['Gather roots each morning.', 'Gathered 1 root'],
  // a part of it
  ['Build the roof.', 'Built the left side of the roof'], ['Build the walls of the house.', 'Built the back wall of the house'], ['Finish the roof on both sides.', 'Built the left side of the roof'], ['Finish the beams, then the roof.', 'Built the beams on the posts'], ['Cook the fish and the root.', 'Cooked fish over the fire'], ['Finish the beams on the posts.', 'Worked on the beams on the posts'], ['Mend the shelter.', 'Mended the roof of the shelter'],
  // another thing, with a longer or a shorter name
  ['Make a rope ladder.', 'Made 1 rope'], ['Make a rope.', 'Made a thing: rope ladder'], ['Make a stone axe.', 'Made a thing: stone knife'], ['Make a fire pit.', 'Made a fire'], ['Finish the axe handle.', 'Made a thing: axe'], ['Find the flat stone.', 'Gathered 1 stone'], ['Fetch the stone.', 'Gathered 1 dark smooth stone'], ['Make a bigger basket.', 'Made 1 basket'],
  // more to do, and a certain place, way or end
  ['Make a fire in the clay oven.', 'Made a fire'], ['Make a fire with two sticks.', 'Made a fire'], ['Make a fire and dry the cup in it.', 'Made a fire'], ['Make a fire that burns all night.', 'Made a fire'], ['Fetch the log home.', 'Gathered 1 log'], ['Find a stone and strike it.', 'Gathered 1 stone'], ['Find a stone.', 'Gathered 1 stone'], ['Put the cup on the shelf.', 'Put the cup on the ground'], ['Hang the fish over the fire.', 'Hung fish on the drying rack'], ['Lay a stone beside the fire.', 'Laid down 1 stone'],
  // not the deed
  ['Make a fire.', 'Tried to make a fire'], ['Find out what the shell does.', 'Gathered 1 shell'], ['Look for the cat at the stones.', 'Gathered 3 stones'], ['Find a new place to fish.', 'Gathered 1 fish'], ['Make no fire.', 'Made a fire'], ['Eat no more than one berry.', 'Ate a berry'], ['Look into the fish trap.', 'Gathered 1 fish'], ['Drink and eat before work.', 'Drank water'], ['Sit by the lake.', 'Drank water'], ['', 'Made a fire'],
]
test('what came of a thing that he wanted for the day: only all of it is whole', () => {
  setGrow(ON); for (const [e, ...x] of WHOLE) assert(didOf(e, x).whole, e); for (const [e, ...x] of NOT_WHOLE) assert(!didOf(e, x).whole, e)
  for (const [e, did, ...x] of [['Gather six poles for the roof.', ['you gathered a pole'], 'Gathered 1 pole'], ['Build the roof.', ['you built the left side of the roof'], 'Built the left side of the roof'], ['Get a stone and reeds, so the mat lies still.', ['you gathered a stone', 'you gathered reeds'], 'Gathered 1 stone', 'Gathered 3 reeds'], ['Make a stone axe and gather reeds.', ['you made a stone axe'], 'Made a thing: stone axe'],
    ['Make a rope ladder.', [], 'Made 1 rope'], ['Find out what the shell does.', [], 'Gathered 1 shell'], ['Find a new place to fish.', [], 'Gathered 1 fish'], ['Make a stone axe.', [], 'Made a thing: stone knife']] as [string, string[], ...string[]][]) assert.deepEqual(didOf(e, x).did, did, e)
  setGrow([])
})
test('the list of the day leaves out what he did, says what he began, and does not forget it', t => {
  const { dir, s, w } = life(t), list = new DayList(dir), night = NINE - 11 * HOUR; list.leaves({ for_the_day: ['Make a fire.', 'Fetch a stone and a reed.', 'Look into the trap.'] }, night, NINE - 10 * HOUR, 1, () => true)
  const says = (l = list) => l.tell(s, w.now(), night, true)?.text; assert.equal(says(), 'Before you slept you wanted this for the day: Make a fire. Fetch a stone and a reed. Look into the trap.')
  s.events = [{ at: NINE - 10.5 * HOUR, text: 'Gathered 1 reed' }, { at: NINE, text: 'Made a fire' }, { at: NINE, text: 'Gathered 1 stone' }]; assert.equal(says(), 'Before you slept you wanted this for the day: Fetch a stone and a reed. Since then you gathered a stone. Look into the trap.'); s.events = []; assert.doesNotMatch(says()!, /fire/); assert.match(list.over(s, NINE + 13 * HOUR, night)!, /Make a fire/, 'the night hears all of it')
  list.leaves({ for_the_day: ['Make a fire.'] }, NINE, NINE + HOUR, 1, () => true); s.events = [{ at: NINE + 2 * HOUR, text: 'Made a fire' }]; assert.equal(list.tell(s, NINE + 3 * HOUR, NINE, true), undefined)
})

const SAME_NOTE: [string, string][] = [['The mat is dry now.', 'The mat is dry.'], ['Day 6, morning, at the lake: The mat is dry. I will weave the edge.', 'Day 6, evening, at home: The mat is still dry, and I will weave the edge.'], ['The bowl leaks. I want a lid for it.', 'I want a lid for it. The bowl leaks!']]
/** Nearly the same words, and they say another thing. Each is tried in both orders. */
const OPPOSITE: [string, string][] = [
  ['The fern bed is dry.', 'The fern bed is not dry.'], ['The bowl holds water.', 'The bowl holds no water.'], ['I trust the knots.', "I don't trust the knots."], ['The fish came back.', 'The fish never came back.'], ['The cat chased the dog to the lake.', 'The dog chased the cat to the lake.'], ['The dog likes nuts and not berries.', 'The dog likes berries and not nuts.'], ['The left side leaks, the right side is good.', 'The right side leaks, the left side is good.'],
  ['The post stands before the wall.', 'The post stands after the wall.'], ['The bowl is under the shelf.', 'The bowl is on the shelf.'], ['The mat is dry.', 'The mat is wet.'], ['The mat was dry.', 'The mat is dry.'], ['Five shells lie here.', 'Four shells lie here.'], ['The mat is done.', 'The mat is nearly done.'], ['The mat is done.', 'Is the mat done?'], ['I gave Ola the bowl.', 'Ola gave me the bowl.'], ['The lake is warm. The bowl is mine.', 'The lake is warm. The bowl is yours.'],
]
const LONG_NOTE = 'Day 6, evening, at home: The bowl is dry. The dog slept by the door and the cat ate a berry. The lake was cold today. I want a lid for the bowl.'
const OTHER_NOTE: [string, string][] = [[LONG_NOTE, 'The bowl is dry.'], [LONG_NOTE, 'The dog ate a berry.'], [LONG_NOTE, 'The lake was cold.'], [LONG_NOTE, `${LONG_NOTE} The cat is ill.`], ['The dog slept by the door and dreamt.', 'The dog slept by the door.'], ['', ''], ['Hm.', 'Ah.']]
test('a thought that says nearly the same as one of today is not kept twice', async t => {
  const l = life(t), one = 'Day 6, morning, at the shelter: The five shells lie in a row by the door. The mat is nearly done, and I will weave the edge after the rain.', two = 'The five shells still lie in a row by the door. The mat is nearly done. I will weave the edge after the rain.'
  const keep = async (thought: string) => { await l.think('keep_thought', { thought }); return [l.did()[0]!.result, l.s.diary.length, l.memory.moments.filter(m => m.text.startsWith('You thought')).length] }
  assert.deepEqual(await keep(one), ['It stays in your head.', 1, 1]); assert.deepEqual(await keep(two), ['You thought nearly the same today already, and it is still in your head.', 1, 1]); assert.equal((await keep(two.replace('five', 'nine')))[1], 2, 'another number is news')
  for (const [a, b] of SAME_NOTE) assert(nearlySame(a, b), b)
  for (const [a, b] of OTHER_NOTE) assert(!nearlySame(a, b), b)
  for (const [a, b] of OPPOSITE) { assert(!nearlySame(a, b), b); assert(!nearlySame(b, a), a) }
  assert(!nearlySame(one, 'The dog came to me at the lake and sat down.')); await l.go(24); l.s.activity = { kind: 'idle' }; await l.think(); assert.equal((await keep(two))[0], 'It stays in your head.', 'another day')
})

const NO_PLANS = ['Tomorrow feels far away from here.', 'Tomorrow I might be hungry again.', 'Tomorrow I will be dry again.', 'Tomorrow I will feel better, I hope.', 'Tomorrow seems a long way off.', 'Tomorrow the sun shines on the lake.', 'Tomorrow the rain stops, and then the wind.', 'Tomorrow, maybe, better luck for me.', 'Tomorrow: sun and no worries.', 'Tomorrow I know more about the lake.', 'Tomorrow brings new fish to the trap.', 'Tomorrow the roots smell better than today.', 'Tomorrow I have a new day at the lake.']
test('a word about tomorrow comes back on the next day, and not after he did it', t => {
  const l = life(t), { s, memory } = l, a = (name: string, input: object, result = '') => ({ name, input: input as Record<string, unknown>, ok: true, result }), w = memory.will, say = (...x: string[]) => w.after([], x, '', NINE)
  for (const x of ['Tomorrow: reeds, the mat.', 'Tomorrow I go back for the shell.', 'Tomorrow I will go back for the shell.', 'Tomorrow the mat, first thing.', 'Tomorrow I will get the shell home.', 'I will see the lake tomorrow.']) { const v = new Will(mkdtempSync(join(tmpdir(), 'ai-steady-'))); v.after([], [x], '', NINE); assert.deepEqual(v.begun.map(b => b.text), [x]) }
  say('Tomorrow it rains again.', 'Tomorrow the roots will be dry.', 'Tomorrow I rest by the lake.', 'Tomorrow is a new day for me.', 'I said tomorrow, and that is over.', 'In the morning the trap was empty.', ...NO_PLANS); assert.equal(w.begun.length, 0)
  say('Tomorrow I go back for the shell.', 'Tomorrow: reeds, the mat.'); const comes = (h: number) => { for (let i = 0; i < 40; i++) { const x = w.passing(s, memory, '', NINE + h * HOUR + i * 41 * 60_000, new Set(), () => undefined); w.undo(); if (/these were your words/.test(x ?? '')) return x } }
  s.woke = NINE - HOUR; assert.equal(comes(2), undefined, 'not before he slept'); s.woke = NINE + 20 * HOUR; assert.match(comes(21)!, /Tomorrow/)
  w.after([a('walk_to', { target: 'shell' }), a('look_at', { target: 'mat' })], [], '', NINE + 22 * HOUR); assert.equal(w.begun.length, 2); w.after([a('pick_up', { thing: 'shell' })], [], '', NINE + 22 * HOUR); assert.deepEqual(w.begun.map(b => b.text), ['Tomorrow: reeds, the mat.']); w.after([a('try', { action: 'weave', things: ['2 reeds'], on: 'mat' })], [], '', NINE + 23 * HOUR); assert.equal(w.begun.length, 0)
})
test('an older plan and an older list of the day still open', t => {
  setGrow(ON); const dir = mkdtempSync(join(tmpdir(), 'ai-steady-')); t.after(() => { setGrow([]); rmSync(dir, { recursive: true, force: true }) }); const w = new Wishes(dir), o = w.add(HOUSE, '', NINE, BORN)!; w.plan(o, PLAN, true, NINE); assert(w.mayLead(w.add('To see the sea', '', NINE, BORN)!, NINE), 'nobody has looked at the house yet'); w.stands(o, 5, NINE + HOUR); w.stands(o, 5, NINE + 5 * HOUR); assert.equal(o.stands!.at, NINE + HOUR); w.stands(o, undefined, NINE + 6 * HOUR); assert.equal(o.stands, undefined)
})
