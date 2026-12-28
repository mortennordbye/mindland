/** His wishes take turns, his food speaks when he is hungry, and the night hears how it went with each wish. Only with "turns". */
import { at as free, shelter } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { wiser, NIGHT } from '../src/server/dreams.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { could } from '../src/server/could.ts'
import { FOOD_LORE, Mind } from '../src/server/mind.ts'
import { Purse } from '../src/server/cost.ts'
import { lean, presentAt, type Heard } from '../src/server/present.ts'
import { filledToday, newToday } from '../src/server/today.ts'
import { Wishes } from '../src/server/wishes.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { STUFF } from '../src/shared/craft.ts'
import { fresh } from '../src/shared/drive.ts'
import { setGrow, type Grow } from '../src/shared/grow.ts'

const BORN = Date.UTC(2027, 5, 1), NOON = BORN + 5 * DAY + until(11, BORN), ON: Grow[] = ['drive', 'needs', 'pace', 'hangs', 'sense', 'turns'], OFF = ON.filter(g => g !== 'turns')
const steps = (...all: string[]) => all.map(text => ({ text }))
function mine(t: TestContext, when = '') {
  setGrow(ON); const dir = mkdtempSync(join(tmpdir(), 'ai-turns-')); t.after(() => { setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  const w = new Wishes(dir), food = w.add('To have food enough for many days, not only fish, and to learn which things are safe to eat', 'each morning', NOON - 3 * DAY, BORN)!, friend = w.add('To have company, someone who stays near, maybe the hedgehog, without my frightening it', when, NOON - 2 * DAY, BORN)!, house = w.add('To build a house', '', NOON - DAY, BORN)!
  w.plan(food, steps('Dry the herbs', 'Fetch roots'), true, NOON); w.plan(friend, steps('Sit near the hedgehog'), false, NOON - DAY); w.plan(house, steps('Dig a hole', 'Raise a post'), false, NOON - DAY)
  return { dir, w, food, friend, house, front: () => w.front?.id, turn: (days: number, hungry = false) => { w.takeTurns(NOON + days * DAY, hungry); return w.front?.id } }
}

test('after a day in front the wish that waited longest takes the place, and nothing ends', t => {
  const { w, food, friend, house, turn, front } = mine(t)
  assert.equal(turn(0.5), food.id); w.worked(food, NOON + 0.9 * DAY); assert.equal(turn(0.95), food.id)
  assert.equal(turn(1), friend.id, 'that he gathered does not begin the day anew'); assert.equal(turn(1.9), friend.id); assert.equal(turn(2), house.id); assert.equal(turn(3), food.id); assert.equal(turn(4), friend.id)
  assert.equal(w.open.length, 3); assert.equal(w.open.filter(o => o.works).length, 1); assert(front())
})
test('hunger brings the food at once, and after it the other one has the rest of its day', t => {
  const { w, food, friend, house, turn } = mine(t)
  turn(1); assert.equal(turn(1.5, true), food.id); assert.equal(turn(1.7, true), food.id); assert.equal(turn(1.75), friend.id); assert.equal(turn(2.2), friend.id, 'half of its day was left'); assert.equal(turn(2.26), house.id)
  turn(2.3, true); w.end(house, 'done', NOON); assert.notEqual(turn(2.4), house.id, 'the one that ended does not come back')
  assert.equal(turn(2.4), friend.id)
})
test('when a plan is over the food is not the first that comes, and alone it leads only every other day', t => {
  const { w, food, friend, house, turn } = mine(t)
  w.stepsDone(food, [1, 2], { lived: NOON }); assert.equal(turn(0.1), friend.id); w.stepsDone(friend, [1], { lived: NOON }); assert.equal(turn(0.2), house.id)
  w.stepsDone(house, [1, 2], { lived: NOON }); assert.equal(turn(0.3), house.id, 'nothing else is there, so it stays')
  w.end(house, 'done', NOON); w.end(friend, 'dropped', NOON); w.plan(food, steps('Smoke fish'), true, NOON + 0.3 * DAY)
  assert.equal(turn(1.4), undefined); assert.equal(turn(2), undefined); assert.equal(turn(2, true), food.id); assert.equal(w.end(food, 'done', NOON), undefined); assert.equal(turn(2), undefined)
})
test('his own choice counts at once, a step that he ticks off is no choice, and the night does not bring the food back', t => {
  const { w, food, friend, house, turn, front } = mine(t)
  turn(1); w.stepsDone(food, [1], { lived: NOON + DAY }); assert.equal(front(), friend.id); w.workOn(food, NOON + 1.1 * DAY); assert.equal(front(), food.id); assert.equal(turn(2.05), food.id); assert.notEqual(turn(2.1), food.id)
  assert.equal(w.mayLead(food), false); assert.equal(w.mayLead(friend), false); assert.equal(w.mayLead(w.add('To see the lake', '', NOON, BORN)!), true); assert(house)
})
test('a wish that he has only for its hour does not lead, and one without a plan says what he wants', t => {
  const { w, food, friend, house, turn } = mine(t), lived = NOON + DAY
  for (const o of [friend, house]) w.end(o, 'dropped', NOON)
  w.add('look into the fish trap', 'each morning', NOON, BORN); const lake = w.add('To see the lake', '', NOON, BORN)!
  assert.equal(turn(1), lake.id); assert.equal(w.sayShort(lake, lived), 'You want this too: To see the lake.'); w.worked(lake, lived); assert.equal(w.sayShort(lake, lived), 'You work on this: To see the lake.')
  assert.match(w.sayShort(food, lived)!, /^You work on this: To have food enough for many days, not only fish\. The step that is open: Dry the herbs\.$/)
  turn(2.1); assert.match(w.sayPlan(w.front!), /^You want this too\. It is wish 1: /)
})
test('which wish comes to his mind: not the one in front, none of each evening, and company when an animal is near', t => {
  const { w, food, friend, house } = mine(t, 'each evening'), later = NOON + 10 * HOUR
  assert.equal(w.passing(later)?.id, house.id); assert.equal(w.passing(later, true)?.id, friend.id); w.came([friend], later); assert.equal(w.passing(later + HOUR, true), undefined); assert.equal(w.quiet(later + 3 * HOUR, true)?.id, friend.id)
  w.end(house, 'done', later); assert.equal(w.passing(later + DAY), undefined); assert(food.works)
})
test('his file: off and on again, an older program in between, and a clock that goes back', t => {
  const { dir, w, food, friend, turn } = mine(t), file = join(dir, 'wishes.json')
  turn(1); const kept = readFileSync(file, 'utf8')
  setGrow(OFF); const o = new Wishes(dir); assert.equal(o.takeTurns(NOON + 9 * DAY, true), false); assert.equal(readFileSync(file, 'utf8'), kept); assert.match(o.sayShort(o.working!, NOON)!, /^You work on this: /)
  o.workOn(o.find(food.id)!, NOON + 1.5 * DAY); assert.deepEqual(o.find(food.id)!.front, NOON, 'without the switch nothing of it is written')
  setGrow(ON); const n = new Wishes(dir); n.takeTurns(NOON + 1.5 * DAY, false); assert.equal(n.front!.id !== undefined, true); assert.equal(n.open.filter(x => x.works).length, 1)
  n.takeTurns(NOON + 5 * DAY, false); assert.equal(n.front!.front, NOON + 5 * DAY); assert(friend); assert.equal(n.takeTurns(NOON + 2 * DAY, false), false, 'the clock went back: its day begins now'); assert.equal(n.front!.front, NOON + 2 * DAY); assert.equal(n.takeTurns(NOON + 3 * DAY, false), true)
})
test('the night hears of each wish if it led, what came of it, and that much was done and no step is over', t => {
  const { w, food, friend, house, turn } = mine(t), at = (days: number) => [NOON + days * DAY, NOON + (days - 0.8) * DAY] as const
  turn(0); assert.equal(w.went(food, ...at(0.5)), 'It came first in your mind today.'); assert.equal(w.went(house, ...at(0.5)), 'It did not come first in your mind today.')
  for (let i = 0; i < 7; i++) w.acted(food, NOON + 0.3 * i * DAY); w.worked(food, NOON + 2.4 * DAY, 'You hung herbs. They dried.')
  assert.equal(w.went(food, ...at(2.5)), 'It has come first in your mind for some days. This came of it today: You hung herbs. They dried. For some days you have done something for it again and again, and no step of it was over.')
  w.plan(food, steps('Dry each herb'), false, NOON + 2.5 * DAY); assert.match(w.went(food, ...at(2.5)), /again and again/, 'other words for a step do not begin it anew'); w.stepsDone(food, [1], { lived: NOON + 2.5 * DAY })
  assert.match(w.went(food, ...at(2.5)), /You called each step of its plan done, and you still want it\.$/); turn(2.6); assert.equal(w.went(food, ...at(2.7)).split('.')[0], 'For a part of this day it came first in your mind'); assert(friend)
})

function world(t: TestContext, grow = ON) {
  setGrow(grow); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOON })
  const dir = mkdtempSync(join(tmpdir(), 'ai-turns-')), w = new World(dir); t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  Object.assign(w.state, { born: BORN, items: [], news: [], heaps: [], carry: {}, sky: [] }); return { w, dir }
}
const well = (w: World, food = 90) => { const now = w.now(); Object.assign(w.state.body, { at: now, food, water: 90, warm: 80, health: 95, wet: 0, fear: 0, sick: 0, hurt: 0 }); Object.assign(w.state, { relieved: now, washed: now, drank: now, woke: now - HOUR, waits: null, activity: { kind: 'idle' } }); w.describe(true) }
const ABOUT = /\b(eat|food|fill|roots|herbs|fish)\b.*\./
test('not hungry: one line of his food at most, and not the same one again. Hungry: all of it', t => {
  const { w } = world(t); shelter(w); const home = free(0, 0); w.state.heaps = [{ id: 'h1', x: home.x, z: home.z, has: { roots: { n: 3, old: 0, wet: 0 }, herbs: { n: 2, old: 0, wet: 0 } } }]; Object.assign(w.state.known, { 'ate roots': NOON, 'well roots': NOON, 'ate herbs': NOON, 'well herbs': NOON })
  Object.assign(w.state, { x: home.x, z: home.z }); let heard: Heard = {}
  const reads = (food: number) => { well(w, food); const p = presentAt(w, false, heard); heard = p.heard ?? heard; return p.lines.filter(l => ABOUT.test(l) && !l.startsWith('You are')) }
  for (const food of [90, 50]) { heard = {}; assert.equal(reads(food).length, 1, `${food}`); assert.deepEqual(reads(food), []); t.mock.timers.tick(4 * HOUR); assert.equal(reads(food).length, 1) }
  const all = reads(20); assert.match(all.join(' '), /Here at home you have .* to eat\..*fill you/); assert.deepEqual(reads(20), all, 'in hunger it stands in each thought')
})
test('in the cold time with almost nothing to eat the food stays in front before he is hungry', t => {
  const { w } = world(t), s = w.state, at = (day: number) => { s.born = w.now() - day * DAY; well(w) }; s.built = []; s.pot = null
  at(14); assert.equal(lean(w), false, 'in the summer he finds more tomorrow'); at(30); assert.equal(lean(w), false); at(33); assert(lean(w)); at(40); assert(lean(w))
  assert.match(presentAt(w, false, {}).lines.join(' '), /You have no food/); s.carry = { 'dried herbs': { n: 2, old: 0, wet: 0 } } as never; assert(lean(w), 'a few bites are nothing'); s.carry = { 'cooked fish': { n: 6, old: 0, wet: 0 } } as never; assert.equal(lean(w), false)
})
test('in the cold time only food at home and in his paws is a store', t => {
  const { w } = world(t), s = w.state; shelter(w); const home = free(0, 0), put = (far: number) => { s.heaps = [{ id: 'h1', x: home.x + far, z: home.z, has: { 'cooked fish': { n: 6, old: 0, wet: 0 } } }]; well(w); Object.defineProperty(w.grown.needs, 'stores', { configurable: true, get: () => s.heaps }) }
  s.pot = null; s.carry = {}; s.born = w.now() - 40 * DAY; Object.assign(s, { x: home.x, z: home.z }); put(0); assert.equal(lean(w), false); put(150); assert(lean(w)); s.x += 150; assert(lean(w), 'also when he stands beside it')
})
test('nothing that he notices about what a thing could become is hidden while he is calm, for it counts as told', () => {
  setGrow(ON); const all = Object.fromEntries(Object.keys(STUFF).map(k => [k, 9])), yes = { frame: true, cover: true, posts: 4, beams: true, roof: true, front: true, shelterAt: () => true, houseAt: () => true, bedAt: () => true, water: true, light: true, rain: 0, wind: 0, dry: 1, skill: 1, tree: () => true, rawRoots: true }
  const says = [{ ...yes, fire: true }, { ...yes, fire: false }, { ...yes, fire: false, frame: false, cover: false, posts: 0, beams: false, roof: false }].flatMap(r => could(all, r, () => false).map(o => o.says)); assert(says.length > 20 && says.some(t => t.startsWith('You have known roots'))); for (const t of says) assert.doesNotMatch(t, FOOD_LORE)
  setGrow([])
})
test('what he ate, what was new, and the words of the form', t => {
  const { w } = world(t), s = w.state; well(w); s.events = [{ at: NOON, text: `Ate ${'cooked fish'}` }, { at: NOON, text: 'Ann said: "Ate roots"' }]; Object.assign(s.known, { 'ate cooked fish': NOON, 'well cooked fish': NOON, 'ate herbs': 1, 'well herbs': 1 })
  s.built = [{ id: 'b9', what: 'drying rack', name: 'drying rack', x: 1, z: 1, turn: 0, craft: 0, at: NOON, mix: {}, work: 1, left: 0, wear: 0 } as never]; s.heaps = [{ id: 'h9', in: 'b9', x: 1, z: 1, has: { herbs: { n: 6, old: 0, wet: 0 } } }]
  assert.equal(filledToday(s, NOON - DAY), 'Today you ate fish from the fire. All that hangs at the drying rack fills you less than one fish from the fire.'); s.heaps[0]!.has.herbs!.n = 40; assert.doesNotMatch(filledToday(s, NOON - DAY), /less than/)
  const f = { ...fresh(), from: 1, used: { fox: { n: 1, at: NOON }, 'try tie grass,stick': { n: 1, at: NOON }, 'try hang herbs': { n: 1, at: NOON }, '1,-2:pool': { n: 2.2, at: NOON }, 'build fish trap': { n: 1, at: NOON } } }
  assert.equal(newToday(s, f, NOON - DAY), 'New to you today: the fox and to tie long grass and sticks.'); assert.equal(newToday(s, { ...f, used: {} }, NOON - DAY), 'Nothing that you met today was new to you.'); assert.equal(newToday(s, { ...f, used: { 'gather herbs': { n: 1, at: NOON } } }, NOON - DAY), '')
  const day = (g: Grow[]) => { setGrow(g); return (wiser(NIGHT, false, 0).properties as unknown as { for_the_day: { description: string } }).for_the_day.description }; assert.match(day(OFF), /your food, your trap/); assert.doesNotMatch(day(ON), /food|trap/)
})

test('in his thoughts: the last line follows the turn, the food does not repeat itself, and in hunger it is there each time', async t => {
  setGrow(ON); let at = NOON; const dir = mkdtempSync(join(tmpdir(), 'ai-turns-')), sent: Anthropic.MessageCreateParamsNonStreaming[] = [], w = new World(dir, () => at); w.mortal = false
  t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  Object.assign(w.state, { born: BORN, items: [] }); Object.assign(w.state.wild.hog, { met: 0 }); const memory = new Memory(dir), { wishes } = memory
  const client = { messages: { create: async (p: Anthropic.MessageCreateParamsNonStreaming) => { sent.push(structuredClone(p)); return { content: [{ type: 'text', text: 'Hm.' }], stop_reason: 'end_turn', usage: { input_tokens: 100, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null } } as unknown as Anthropic.Message } } }
  const mind = new Mind({ world: w, client, purse: new Purse(dir, 1, () => at), see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 0, memory, journal: new Journal(dir) })
  const food = wishes.add('To have food enough', '', NOON - DAY, BORN)!, house = wishes.add('To build a house', '', NOON - DAY, BORN)!; wishes.plan(food, steps('Fetch roots'), true, NOON); wishes.plan(house, steps('Dig a hole'), false, NOON)
  const reads = async (hours: number, level = 90) => { at += hours * HOUR; well(w, level); await mind.think(); return (sent.at(-1)!.messages.at(-1)!.content as Anthropic.ContentBlockParam[]).flatMap(b => (b.type === 'text' ? [b.text] : [])).join('\n') }
  const until_ = async (r: RegExp, level?: number) => { let last = ''; for (let i = 0; i < 9 && !r.test(last); i++) last = await reads(0.2, level); assert.match(last, r); return last } // a bird or his own words can come first
  Object.assign(w.state.carry, { herbs: { n: 2, old: 0, wet: 0 }, mushrooms: { n: 1, old: 0, wet: 0 } }); Object.assign(w.state.known, { 'ate herbs': NOON, 'well herbs': NOON, 'ate mushrooms': NOON, 'ill mushrooms': NOON })
  const begins = await reads(0); assert.match(begins, /wish 1: To have food/); assert.match(begins, /Raw mushrooms made you ill one time\./, 'a danger is told at any time'); assert.doesNotMatch(begins, /well after it/); await until_(/You (work on|want) this( too)?: To have food enough\. The step that is open: Fetch roots\.$/); assert.doesNotMatch((await reads(0.2)).split('\n').at(-1)!, /food enough/, 'the same words do not come again')
  const hungers = await reads(0.2, 20); assert.match(hungers.split('\n').at(-1)!, /this( too)?: To have food enough/); assert.match(hungers, /^You have eaten (bunches of )?herbs before, and you were well after it\.$/m, 'what he knows of food comes with the hunger'); assert.match((await reads(0.1, 20)).split('\n').at(-1)!, /this( too)?: To have food enough/, 'in hunger each time')
  const turned = await reads(24); assert.match(turned, /You want this too\. It is wish 2: To build a house/); await until_(/You want this too: To build a house\. The step that is open: Dig a hole\.$/)
})
test('when the same try for the wish in front comes to nothing again and again, another one has its turn before its day is over', t => {
  const { w, food, friend, turn, front } = mine(t)
  for (let n = 0; n < 3; n++) w.vain(food, 'Tried to dig for roots. It did not work')
  w.vain(food, 'Tried to make a fire'); w.vain(friend, 'Tried to dig for roots. It did not work'); assert.equal(turn(0.2), food.id, 'three times, and one of another kind')
  w.vain(food, 'Tried to dig for roots. It did not work'); assert.equal(turn(0.3, true), food.id, 'he is hungry, so the food stays'); assert.notEqual(turn(0.3), food.id)
  const now = front(); assert.equal(turn(0.6), now, 'the new one has a day of its own, and the count begins again'); assert.equal(w.open.length, 3)
})

/** at(day, hour): which wish leads then. */
function hours(t: TestContext) { const m = mine(t, 'each evening'); return { ...m, at: (day: number, hour: number, hungry = false) => { m.w.takeTurns(NOON + day * DAY + (hour - 11) * HOUR, hungry); return m.front() } } }
test('a wish for each evening leads in the evening, the house by day, and what it interrupts has the rest of its turn', t => {
  const { w, food, friend, house, at } = hours(t)
  assert.equal(at(0, 18), friend.id); assert.equal(at(0, 21.9), friend.id); assert.equal(at(0, 22.1), food.id, 'the food comes back'); w.workOn(house, NOON + DAY - 2 * HOUR)
  assert.equal(at(1, 9), house.id); assert.equal(at(1, 14), house.id); assert.equal(at(1, 17.4), house.id)
  for (let h = 17.6; h < 21.9; h += 0.2) assert.equal(at(1, h), friend.id, `${h}`)
  for (const h of [22.1, 30, 37]) assert.equal(at(1, h), house.id, `${h}`) // eight hours before the evening, and 16 are left
  assert.equal(at(2, 14.2), food.id, 'after a day in all the turn is over'); assert.equal(at(2, 19), friend.id); assert.equal(at(3, 9), food.id, 'the food has its whole turn, not only the morning'); assert.equal(w.open.length, 3)
})
test('an evening wish that stands there since yesterday without holding a place goes in the morning', t => {
  const { w, food, friend, house, at } = hours(t); w.takeTurns(NOON, false); w.workOn(friend, NOON + 7 * HOUR); assert.equal(at(1, 8), house.id); assert.equal(at(1, 18), friend.id); assert.equal(at(2, 8), house.id); assert(food)
})
test('hunger in the evening: the food at once, then the evening wish, and after the evening the house', t => {
  const { w, food, friend, house, at } = hours(t); w.workOn(house, NOON)
  assert.equal(at(0, 18), friend.id); assert.equal(at(0, 19, true), food.id); assert.equal(at(0, 19.5), friend.id); assert.equal(at(0, 20, true), food.id); assert.equal(at(0, 23), house.id); assert.equal(at(1, 16.9), house.id, 'its turn is over, and the food had the place yesterday'); assert.equal(at(1, 17.2), house.id)
  assert.equal(at(1, 17.4, true), food.id); assert.equal(at(1, 18), friend.id, 'he has eaten in the evening'); assert.equal(at(1, 21.3, true), food.id); assert.equal(at(1, 21.5), house.id, 'not for less than an hour')
  assert.equal(at(1, 21.7), house.id)
})
test('the only wish that can lead stays in front, and nothing flips', t => {
  const { w, food, friend, house, at } = hours(t); for (const o of [house, food]) w.end(o, 'done', NOON); w.workOn(friend, NOON - 16 * HOUR)
  for (const h of [9, 9.2, 10, 14, 19, 23, 33, 60]) assert.equal(at(0, h), friend.id, `${h}`)
  const morning = w.add('To greet the sun', 'each morning', NOON, BORN)!; w.plan(morning, steps('Sit on the hill'), false, NOON); for (const h of [14, 14.2, 14.4, 16]) assert.equal(at(3, h), friend.id, `${h}`); assert.equal(at(4, 7), morning.id); for (const h of [13, 14, 14.2]) assert.equal(at(4, h), morning.id, 'neither has its hour, so nothing changes'); assert.equal(at(4, 18), friend.id)
})
test('only the food and an evening wish: there is always one in front, and hunger in the evening leaves the food there', t => {
  const { w, food, friend, house, at } = hours(t); w.end(house, 'done', NOON)
  for (let h = 11; h < 200; h += 0.5) { const id = at(0, h, h % 24 >= 21 && h % 24 < 22.5); assert(id, `${h}`); if (h % 24 >= 17.5 && h % 24 < 21) assert.equal(id, friend.id, `${h}`) } assert(food)
})
test('in the evening he can do something else, end the wish, or fail with it, and it does not take the place again', t => {
  const { w, friend, house, at } = hours(t), eve = NOON + 7 * HOUR; w.workOn(house, NOON)
  at(0, 18); w.plan(friend, steps('Hum softly'), true, eve); assert.equal(at(0, 22.5), house.id, 'a new plan for it keeps the place of the house')
  at(1, 18); w.workOn(house, eve + DAY + HOUR); assert.equal(at(1, 19.2), house.id, 'he chose it'); assert.equal(at(1, 21), house.id)
  assert.equal(at(2, 18), friend.id); for (let n = 0; n < 4; n++) w.vain(friend, 'Tried to call it'); assert.equal(at(2, 19), house.id); assert.equal(at(2, 19.3), house.id)
  w.workOn(house, eve + 3 * DAY - 8 * HOUR); assert.equal(at(3, 18), friend.id); w.end(friend, 'done', eve + 3 * DAY); assert.equal(at(3, 18.5), house.id); assert.equal(at(4, 9.5), house.id)
})
test('what he chose himself by day has its turn, also after a meal, and the night puts no evening wish in front', t => {
  const { w, food, friend, house, at } = hours(t); w.workOn(house, NOON); w.workOn(friend, NOON + HOUR); assert.equal(at(0, 14), friend.id); assert.equal(at(0, 15, true), food.id); assert.equal(at(0, 16), friend.id)
  assert.equal(w.mayLead(w.add('To hear the owl', 'each night', NOON, BORN)!), false)
})
test('the hour is the one on his clock, not the time of his life', t => {
  const { w, friend, house, front } = mine(t, 'each evening'); w.workOn(house, NOON - 5 * HOUR); w.takeTurns(NOON + HOUR, false, NOON + 8 * HOUR); assert.equal(front(), friend.id); w.takeTurns(NOON + 2 * HOUR, false, NOON + 22 * HOUR); assert.equal(front(), house.id)
})
