/** He has an evening, and the work that he names for tomorrow stays his. Made-up lives. */
import { at as free, shelter, thing } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { jobFor } from '../src/server/chosen.ts'
import { Purse } from '../src/server/cost.ts'
import { DayList } from '../src/server/daylist.ts'
import { jobNeeds, liesOutside, oneJob } from '../src/server/evening.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind } from '../src/server/mind.ts'
import { toolsFor } from '../src/server/mind-tools.ts'
import { onMind } from '../src/server/onmind.ts'
import { beforeIn } from '../src/server/then.ts'
import { Wishes, type Wish } from '../src/server/wishes.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, hourOf } from '../src/shared/clock.ts'
import { growsIn, setGrow, type Grow } from '../src/shared/grow.ts'
import { homesOf, siteFor } from '../src/shared/made.ts'
import { needs } from '../src/shared/state.ts'
import { Virtual } from '../tools/virtual.ts'

const BORN = Date.UTC(2027, 5, 1), at = (h: number, day = 5) => BORN + (day * 24 + h - 6) * HOUR // he is born at six in the morning. h: more than 24 is on the next day
const WITHOUT: Grow[] = ['drive', 'matter', 'needs', 'pace', 'hangs', 'learns', 'lore', 'sense', 'wise', 'turns', 'home', 'rows'], WITH: Grow[] = [...WITHOUT, 'evening']
const HOUSE = 'To have a house of wood next to my shelter', steps = (...all: string[]) => all.map(text => ({ text })), PLAN = steps('Finish the beams, so they lie fast across the posts', 'Close the roof with poles and sticks')
const PLAIN = { dream: 'Grass.', stays: [], i_am: '', wishes: [], no_longer_true: [] }

function life(t: TestContext, from: number, grow = WITH, old?: string) {
  setGrow(grow); const log = console.error; console.error = () => {}
  const dir = old ?? mkdtempSync(join(tmpdir(), 'ai-evening-')), clock = new Virtual(from), w = new World(dir, clock.now, clock), s = w.state; w.mortal = false
  t.after(() => { w.stop(); console.error = log; setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  if (!old) {
    Object.assign(s, { born: BORN, items: [], news: [], heaps: [], carry: {}, events: [], woke: from - 12 * HOUR }); const h = shelter(w)
    const p = siteFor('house', s.built, { x: h.x + 6, z: h.z, heading: 0 }, []); if (typeof p === 'string') throw new Error(p)
    for (const side of ['front left', 'front right', 'back left', 'back right'] as const) thing(w, 'post', p, { site: 's99', side })
    thing(w, 'beams', p, { site: 's99', side: '' }, 0.5).mix = {}
  }
  const memory = new Memory(dir), journal = new Journal(dir), { wishes } = memory, sent: Anthropic.MessageCreateParamsNonStreaming[] = [], replies: object[][] = []
  const well = () => { const now = w.now(), s = w.state; Object.assign(s.body, { at: now, food: 90, water: 90, warm: 80, health: 95, calm: 80, wet: 0, fear: 0, sick: 0, hurt: 0 }); Object.assign(s, { relieved: now, washed: now, drank: now, waits: null }) }
  const all = w.describe.bind(w); w.describe = (...a) => all(...a).split('\n').filter(o => !o.startsWith('Animals near you: ')).join('\n')
  const client = { messages: { create: async (p: Anthropic.MessageCreateParamsNonStreaming) => { sent.push(structuredClone(p)); const content = (p.output_config?.format ? undefined : replies.shift()) ?? [{ type: 'text', text: p.output_config?.format ? JSON.stringify(PLAIN) : 'Hm.' }]; return { content, stop_reason: content.some(b => 'name' in b) ? 'tool_use' : 'end_turn', usage: { input_tokens: 100, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null } } as unknown as Anthropic.Message } } }
  const mind = new Mind({ world: w, client, purse: new Purse(dir, 1, clock.now), see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 0, memory, journal })
  let n = 0
  const read = () => { const c = sent.at(-1)!.messages.at(-1)!.content; return typeof c === 'string' ? c : c.flatMap(b => (b.type === 'text' ? [b.text] : b.type === 'tool_result' ? [`= ${String(b.content)}`] : [])).join('\n') }
  const think = async (name?: string, input: object = {}) => { well(); if (name) replies.push([{ type: 'tool_use', id: `c${++n}`, name, input }]); let over = false; const done = mind.think().finally(() => { over = true }); await clock.run(clock.now() + DAY, () => over); await done; return read() }
  return { dir, clock, w, mind, memory, journal, wishes, think, well, sent, get s() { return w.state }, did: () => journal.steps.findLast(o => o.kind === 'thought')!.did!, go: async (to: number) => { await clock.run(to); well() } }
}
const wants = (l: { wishes: Wishes }, now: number) => { const lake = l.wishes.add('To see the lake', '', now - 3 * DAY, BORN)!, house = l.wishes.add(HOUSE, '', now - 3 * DAY, BORN)!; l.wishes.plan(house, PLAN, false, now - 3 * DAY); l.wishes.plan(lake, steps('Go to the lake'), true, now); return { lake, house } }
const heap = (id: string, x: number, z: number, has: Record<string, number>, wet = 0) => ({ id, x, z, has: Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet }])) })

test('the sleep has its two places only with the word, and they stand behind his thought', t => {
  const a = life(t, at(20)), sleep = (l: typeof a) => toolsFor(l.w).find(o => o.name === 'sleep')!.input_schema as { properties: Record<string, unknown>; required: string[] }
  assert.deepEqual(sleep(a).required, ['in_your_head', 'before', 'tomorrow']); assert.deepEqual(Object.keys(sleep(a).properties), sleep(a).required)
  const rest = toolsFor(a.w).filter(o => o.name !== 'sleep'); setGrow(WITHOUT); assert.deepEqual(sleep(a).required, ['in_your_head']); assert.deepEqual(toolsFor(a.w).filter(o => o.name !== 'sleep'), rest)
  assert.throws(() => growsIn('evening'), /needs/)
})
test('what he does before he lies down is read flat, and to sleep is no part of it', () => {
  const { acts } = beforeIn('sleep', { before: [{ act: 'walk_to', what: 'the house', then: [{ act: 'pick_up', what: 'stone axe' }] }, { act: 'sleep' }, { act: 'put_down', what: 'stone axe', on: 'ground' }] })
  assert.deepEqual(acts.map(a => a.name), ['walk_to', 'pick_up', 'put_down']); assert.deepEqual(beforeIn('sleep', { before: 'null' }).acts, []); assert.deepEqual(beforeIn('walk_to', { before: [{ act: 'drink' }] }).acts, [])
})
test('he puts his things away, and then he sleeps, also when one of the acts does not work', async t => {
  const l = life(t, at(21.5)), { s } = l; s.woke = at(6); s.carry = { grass: { n: 2, old: 0, wet: 0 } }
  await l.think('sleep', { in_your_head: 'Done for today.', before: [{ act: 'pick_up', what: 'golden crown' }, { act: 'put_down', what: 'long grass' }], tomorrow: 'Lay the rest of the beams' })
  const did = l.did(); assert.deepEqual(did.map(d => d.name), ['pick_up', 'put_down', 'sleep']); assert.match(did[0]!.result!, /There is no/); assert.equal(did[1]!.ok, true); assert.equal(did[2]!.ok, true)
  assert(!('before' in (did[2]!.input as object))); assert(!l.s.carry.grass); assert(l.s.events.some(e => e.text === 'Woke up')); assert(l.clock.now() > at(28))
})
test('after a nap the same conversation goes on, with one answer to that call and all of it in it', async t => {
  const l = life(t, at(19)); l.s.woke = at(6); await l.think('sleep', { in_your_head: 'A short one.', before: [{ act: 'pick_up', what: 'golden crown' }], tomorrow: '' }); assert(hourOf(l.w.now()) < 21)
  const next = await l.think(), r = (l.sent.at(-1)!.messages.at(-1)!.content as Anthropic.ContentBlockParam[]).filter(b => b.type === 'tool_result'); assert.equal(r.length, 1); assert.equal(r[0]!.is_error, false); assert.match(String(r[0]!.content), /There is no "golden crown"\..*but only for a short time\./); assert.match(next, /the evening is not over/)
})
test('one job: the first when he names two, and in his own words', () => {
  for (const [said, is] of [['Tomorrow I will finish the beams, then fetch reeds.', 'Finish the beams'], ['cut two poles for the last wall and bring them home', 'Cut two poles for the last wall'], ['Weave the mat; look into the trap', 'Weave the mat'], ['Tomorrow: the roof.', 'The roof']] as const) assert.equal(oneJob(said), is)
  for (const none of ['', '  ', 'nothing', 'null', 'None.', undefined, 7]) assert.equal(oneJob(none), undefined, String(none))
})
test('a job finds the wish that it is for, and in doubt none', t => {
  const l = life(t, at(20)), { lake, house } = wants(l, at(20)); assert.equal(jobFor('Finish the beams', l.wishes.open, lake), house); assert.equal(jobFor('Cut two poles for the house', l.wishes.open, lake), house); assert.equal(jobFor('Walk to the lake', l.wishes.open), lake); assert.equal(jobFor('Weave a mat', l.wishes.open, lake), undefined)
})
test('a part of the house and a step of a plan come before a word that two wishes share', () => {
  const w = (id: number, text: string, ...plan: string[]) => ({ id, text, is: 'open', at: 0, plan: steps(...plan) }) as unknown as Wish, house = w(1, HOUSE, ...PLAN.map(s => s.text)), dry = w(2, 'To keep dry sticks under my roof', 'Make a basket for the dry sticks'), lake = w(3, 'To see the lake', 'Walk to the lake'), all = [dry, house, lake]
  for (const [text, is] of [['Lay sticks over the beams', house], ['Gather sticks for the house roof', house], ['Fetch sticks for the roof of the house', house], ['Close the roof with poles and sticks', house], ['Cut two poles for the beams', house], ['Set a post at each corner', house], ['Make a basket for the dry sticks', dry], ['Put dry sticks in a basket', dry], ['Walk to the lake', lake], ['Finish the beams so no rain comes in', house], ['Finish the beams before I walk to the lake, not after', house]] as const) for (const front of [undefined, dry, house]) assert.equal(jobFor(text, all, front)?.id, is.id, text)
  for (const text of ['Not the beams again', 'No more work on the house', 'Never the lake', 'I will not go on with the house', "Don't touch the beams"]) assert.equal(jobFor(text, all, house), undefined, text)
  for (const text of ['Not the beams again', 'No more beams.', 'Never go to the lake again', "I won't go to the lake", 'I will not go on with the house']) assert.equal(oneJob(text), undefined, text)
  assert.equal(oneJob('Close the roof so the rain does not come in'), 'Close the roof so the rain does not come in')
})
test('in the morning he hears his own words once, and the wish of that work leads his day', async t => {
  const l = life(t, at(21.5)), { house, lake } = wants(l, at(20)); l.s.woke = at(6); assert.equal(l.wishes.front, lake)
  await l.think('sleep', { in_your_head: 'Done.', before: [], tomorrow: 'Finish the beams' })
  assert.equal(l.mind.job?.when, 'Today'); const morning = await l.think(); assert.match(morning, /Before you slept you said what you go at today: "Finish the beams\."/); assert.match(morning, /still takes/); assert.equal(l.wishes.front?.id, house.id)
  await l.go(l.clock.now() + HOUR); assert.doesNotMatch(await l.think(), /Before you slept you said/)
  l.wishes.workOn(l.wishes.find(lake.id)!, l.clock.now()); await l.think(); assert.equal(l.wishes.front?.id, lake.id, 'he chose another one, and it stays')
})
test('without the word nothing of it is there', async t => {
  const l = life(t, at(21.5), WITHOUT), { lake } = wants(l, at(20)); l.s.woke = at(6)
  await l.think('sleep', { in_your_head: 'Done.', before: [{ act: 'drink' }], tomorrow: 'Finish the beams' }); assert.deepEqual(l.did().map(d => d.name), ['sleep'])
  assert.doesNotMatch(await l.think(), /you said what you go at/); assert.equal(l.wishes.front?.id, lake.id); assert.equal(l.mind.job, undefined)
})
test('a new wish of the night waits behind the work that he named, and hunger still comes first', t => {
  setGrow(WITH); const dir = mkdtempSync(join(tmpdir(), 'ai-evening-')); t.after(() => { setGrow([]); rmSync(dir, { recursive: true, force: true }) }); const w = new Wishes(dir)
  const lake = w.add('To see the lake', '', at(8), BORN)!, mat = w.add('To have a mat of reeds', '', at(8), BORN)!, food = w.add('To have more food', '', at(8), BORN)!; w.plan(lake, steps('Go to the lake'), true, at(8)); w.plan(mat, steps('Weave the reeds'), false, at(8)); w.plan(food, steps('Look for nuts'), false, at(8))
  w.keeps(mat.id); const bell = w.add('To have a bell', '', at(26), BORN)!; assert.equal(w.mayLead(bell, at(26), true), false); w.plan(bell, steps('Hit a stone'), false, at(26))
  assert.deepEqual(w.leads(at(30)), { moved: true }); assert.equal(w.front, mat); w.takeTurns(at(36), true); assert.equal(w.front, food); w.takeTurns(at(37), false); assert.equal(w.front, mat)
  w.takeTurns(at(60), false); assert.equal(w.front, mat, 'a day in front does not move it'); w.keeps(undefined); w.takeTurns(at(61), false); assert.notEqual(w.front, mat)
})
test('the job ends when it is done, when another one is named, or after two days without anything for it', t => {
  const l = life(t, at(20)), { s } = l, d = new DayList(l.dir), find = (id: number) => l.wishes.find(id), name = (x: string, h: number) => d.names(x, undefined, s, at(h), at(h), l.wishes.open)
  name('Weave a mat', 21); assert(d.looks(s, at(30), at(30), find)); assert(d.looks(s, at(68), at(68), find)); assert(!d.looks(s, at(70), at(70), find))
  name('Fetch the bird house', 21); s.events = [{ at: at(31), text: 'Picked up the bird house' }]; assert(!d.looks(s, at(32), at(32), find))
  name('Weave a mat', 45); name('Dig a hole', 46); assert.equal(d.job(s)!.text, 'Dig a hole'); name('', 46.5); assert.equal(d.job(s)!.text, 'Dig a hole')
  const { house } = wants(l, at(20)); name('Finish the beams', 70); assert.equal(d.job(s)!.wish, house.id); d.touches(house.id, at(100)); assert(d.looks(s, at(140), at(140), find)); l.wishes.end(l.wishes.find(house.id)!, 'done', at(141)); assert(!d.looks(s, at(141), at(141), find))
})
test('a job on a part of a building ends when that part is built, and only then', t => {
  const l = life(t, at(20)), { s } = l, d = new DayList(l.dir), ends = (job: string, ...did: string[]) => { d.names(job, undefined, s, at(21), at(21), l.wishes.open); assert.equal(d.job(s)!.text, job); s.events = did.map((text, i) => ({ at: at(31 + i / 10), text })); return !d.looks(s, at(32), at(32), id => l.wishes.find(id)) }
  for (const job of ['Finish the beams', 'Tie the beams', 'Lay the beams', 'Lay the rest of the beams', 'Bind the beams with vines', 'Go on with the beams', 'The beams']) for (const is of ['Built the beams', 'Built the beams on the posts']) assert(ends(job, 'Worked on the beams', is), `${job}: ${is}`)
  for (const [job, is] of [['Tie the beams', 'Worked on the beams'], ['Lay sticks over the beams', 'Built the beams'], ['Cut two poles for the beams', 'Built the beams'], ['Set the posts', 'Built the post'], ['Set a post at each corner', 'Built the post'], ['Close the roof with sticks', 'Built the left half of the roof'], ['Look at the beams', 'Built the beams']] as const) assert(!ends(job, is), `${job}: ${is}`)
})
test('one truth: his words "Tomorrow: ..." become the job when he names none, and they do not come from two places', async t => {
  const l = life(t, at(20.5)); l.s.woke = at(6); l.memory.will.after([], ['Tomorrow I will weave a mat of reeds.'], '', at(20)); assert.equal(l.memory.will.begun.length, 1)
  await l.think('sleep', { in_your_head: 'Done.', before: [], tomorrow: '' }); assert.equal(l.mind.job?.text, 'Weave a mat of reeds'); assert.equal(l.memory.will.begun.length, 0)
})
test('an entry of the night that says the same as the job is not told twice, and it does not sound like his words', t => {
  const l = life(t, at(21)), d = new DayList(l.dir); d.names('Weave a mat', undefined, l.s, at(21), at(21), []); d.leaves({ for_the_day: ['Weave a mat.', 'Look into the trap.'] }, at(22), at(27), 1, () => true)
  const { text } = d.tell(l.s, at(30), at(22), true)!; assert.equal(text, 'In the night this came to you for the day: Look into the trap.'); assert(!/mat/.test(text))
})
test('an older program keeps the job in the file, and without the word nobody hears of it', t => {
  const l = life(t, at(21)), d = new DayList(l.dir); d.names('Weave a mat', undefined, l.s, at(21), at(21), []); setGrow(WITHOUT); const o = new DayList(l.dir); assert.equal(o.job(l.s), undefined); o.wakes(5, () => ['A']); o.leaves({ for_the_day: ['Look into the trap.'] }, at(22), at(27), 1, () => true)
  assert.match(readFileSync(join(l.dir, 'day.json'), 'utf8'), /Weave a mat/); assert.match(o.tell(l.s, at(30), at(22), true)!.text, /^Before you slept you wanted this/); setGrow(WITH); assert.equal(new DayList(l.dir).job(l.s)!.text, 'Weave a mat')
  writeFileSync(join(l.dir, 'day.json'), '{"v":1,"rules":[]}'); assert.equal(new DayList(l.dir).job(l.s), undefined)
})
test('at dusk he knows what of his lies under the open sky, and only then', t => {
  const l = life(t, at(18)), { s } = l, h = s.built.find(b => b.what === 'frame')!; s.heaps = [heap('h1', h.x + 9, h.z + 9, { 'stone axe': 1 }), heap('h2', h.x + 8, h.z - 8, { grass: 3 }), heap('h3', h.x + 8, h.z + 2, { grass: 3 }, 0.8), heap('h4', h.x, h.z, { spear: 1 })]
  const { text } = liesOutside(s, at(18))!; assert.match(text, /^Under the open sky lie/); assert.match(text, /a stone axe/); assert.match(text, /three bunches of long grass/); assert.doesNotMatch(text, /spear|\d|should|must/); assert.equal(liesOutside(s, at(12)), undefined); s.heaps = []; assert.equal(liesOutside(s, at(18)), undefined)
})
test('by the fire one thing of the day comes back to him, once, and not his work', async t => {
  const l = life(t, at(18.5)), { s } = l; s.woke = at(6); const keep = (text: string, h: number) => l.memory.keep({ at: at(h), place: '', feeling: 'calm', mood: 60, text, kind: 'happened', strength: 0.6, held: true })
  keep('Saw the fox near the stream', 11); keep('Built the beams on the posts', 12); keep('After you eat, you often sit down.', 13); await l.think(); assert.doesNotMatch(await l.think(), /comes to your mind/)
  l.s.fires = [{ id: 'f1', x: l.s.x + 1, z: l.s.z, until: at(23) }] as typeof s.fires; const says = await l.think(); assert.match(says, /This comes to your mind:\n\(day 6, .*\) Saw the fox near the stream/); assert.doesNotMatch(says, /Built|often sit/); assert.doesNotMatch(await l.think(), /Saw the fox/)
})
test('in the evening by the fire his legs are still, and he sits as long as he meant to', async t => {
  const long = async (grow: Grow[], day: number) => { const l = life(t, at(18.5, day), grow); l.s.woke = at(12, day); l.s.fires = [{ id: 'f1', x: l.s.x + 1, z: l.s.z, until: at(24, day) }] as typeof l.s.fires; l.well(); l.w.wild.stop(); l.w.rest(240); await l.clock.run(at(23, day), () => l.s.activity.kind === 'idle'); l.w.stop(); return (l.w.now() - at(18.5, day)) / HOUR }
  const is: number[] = [], was: number[] = []; for (const day of [6, 7]) { is.push(await long([...WITH, 'restless'], day)); was.push(await long([...WITHOUT, 'restless'], day)) }
  assert(is.every(h => h > 3.9) && was.every(h => h < 3.5), `${is} / ${was}`)
})
test('what he knows of what the work needs', t => { const l = life(t, at(8)), says = jobNeeds({ text: 'Finish the beams', at: 0, lived: 0 }, l.s, undefined, at(8)); assert.match(says!, /^The beams.* are .*half done\. It still takes/); assert.equal(jobNeeds({ text: 'Sing a song', at: 0, lived: 0 }, l.s, undefined, at(8)), undefined) })
test('the page shows the work of tomorrow', async t => {
  const l = life(t, at(20)); l.s.woke = at(6); await l.think('sleep', { in_your_head: 'Done.', before: [], tomorrow: 'Weave a mat' })
  assert(onMind(l.journal, l.wishes, BORN, undefined, { state: l.s, now: l.w.now(), job: { when: 'Tomorrow', text: 'Weave a mat' } })!.next.some(n => n.when === 'Tomorrow' && n.text === 'Weave a mat'))
})

/** He lies down at this hour. When does he sleep, and until when? */
async function lies(t: TestContext, h: number, o: { grow?: Grow[]; woke?: number; sick?: true } = {}) {
  const l = life(t, at(h), o.grow); l.s.woke = at(o.woke ?? 6); if (o.sick) l.s.body.sick = at(48); const says = l.w.sleep(true), a = l.s.activity
  return { l, says, kind: a.kind, hours: a.kind === 'sleep' ? (a.until - a.start) / HOUR : 0 }
}
test('the long night begins later, and who is ill or worn out sleeps as early as he wants', async t => {
  const was = await lies(t, 18.5, { grow: WITHOUT }); assert(was.hours > 9, `${was.hours}`)
  const early = await lies(t, 18.5); assert(early.hours < 1, `${early.hours}`); const night = await lies(t, 21.2); assert(night.hours > 7, `${night.hours}`)
  assert((await lies(t, 18.5, { sick: true })).hours > 9); assert((await lies(t, 18.5, { woke: -8 })).hours > 9)
  const fresh = await lies(t, 17, { woke: 9 }); assert.notEqual(fresh.kind, 'sleep'); assert.match(fresh.says, /no sleep comes. It is early, and you are not tired yet\./)
})
test('why no sleep comes is true, also in the evening', async t => {
  assert.match((await lies(t, 18.3, { woke: 7.5 })).says, /no sleep comes\. It is early, and you are not tired yet\./); assert.match((await lies(t, 18.3, { woke: 17 })).says, /You slept not long ago, and you are not tired yet\./)
  assert.match((await lies(t, 22, { woke: 20.5 })).says, /You slept not long ago/)
})
for (const [what, from, woke, most] of [['in the evening', 18.1, 9.5, 5], ['in the night, when he woke at midnight', 24.1, 24, 6]] as const) test(`he only wants to sleep, and he lies there longer each time: ${what}`, async t => {
  const l = life(t, at(from), [...WITH, 'restless']), long: number[] = []; l.s.woke = at(woke)
  for (let i = 0; i < 40; i++) { l.well(); assert.match(l.w.sleep(true), i || from < 24 ? /./ : /no sleep comes/); const a = l.s.activity; if (a.kind !== 'rest') break; const start = l.clock.now(); await l.clock.run(start + DAY, () => l.s.activity.kind === 'idle'); long.push(Math.round((l.clock.now() - start) / HOUR * 60)) }
  t.diagnostic(`${long.join()} minutes`); assert.equal(l.s.activity.kind as string, 'sleep'); assert(long.length >= 3 && long.length <= most, long.join()); assert(long[0]! <= 11 && long[2]! > 20)
})
test('after a morning sleep that was enough he lies there as long as before', async t => {
  const l = life(t, at(9)); l.s.woke = at(8); for (let i = 0; i < 4; i++) { l.well(); assert.match(l.w.sleep(true), /no sleep comes/); const a = l.s.activity as { start: number; until: number }; assert.equal(Math.round((a.until - a.start) / HOUR * 60), 45); await l.clock.run(a.until + 1000) }
})
test('rain, cold or a fire that goes out in his nap does not begin his night, and takes nothing from it', async t => {
  for (const what of ['rain', 'cold', 'fire']) {
    const l = life(t, at(18.6)), { s } = l; s.woke = at(6); l.well(); if (what === 'fire') s.fires = [{ id: 'f1', x: s.x + 1, z: s.z + 1, at: at(18), until: at(18.8), big: 1 }] as never
    l.w.sleep(true); assert.equal(l.s.activity.kind, 'sleep', what); if (what === 'cold') l.s.body.warm = 5; if (what === 'rain') { l.s.built = []; l.s.body.wet = 0.45; l.s.sky = [{ kind: 'rain', from: at(18.5), until: at(20.5) }] as never }
    await l.clock.run(at(21), () => l.s.activity.kind === 'idle'); const up = l.clock.now(), woke = l.s.events.findLast(e => /^Woke up/.test(e.text))!.text; t.diagnostic(`${what}: ${hourOf(up).toFixed(2)} ${woke}`)
    assert(up <= at(19.45) && (what !== 'rain' || up < at(19.2)), what); assert.equal(woke, what === 'rain' ? 'Woke up from the rain' : 'Woke up')
    await l.clock.run(up + HOUR / 12); l.well(); l.s.sky = []; l.w.sleep(true); const a = l.s.activity; assert(a.kind !== 'sleep' || (a.until - a.start) < HOUR, `${what}: the long night waits`)
    await l.clock.run(at(21.2)); l.well(); l.w.sleep(true); const b = l.s.activity; assert(b.kind === 'sleep' && b.until > at(28), what)
  }
})
test('a nap in the evening takes no sleep from his night, and his memory waits for the night', async t => {
  const { l } = await lies(t, 19), was = needs(l.s, at(19)).sleep; let woke = false; l.w.on('event', (e: string) => { if (e === 'Woke up') woke = true })
  await l.clock.run(at(23), () => woke); assert(hourOf(l.clock.now()) < 20.5, 'he wakes in the same evening'); const now = needs(l.s, l.w.now()).sleep; assert(now >= was && now < was + 25, `${was} ${now}`)
  await l.go(at(21.2)); l.w.sleep(true); const a = l.s.activity; assert(a.kind === 'sleep' && a.until - a.start > 7 * HOUR)
})
/** Five days in his own bed: he lies down in the evening and again when it is late. How rested he is each morning. */
async function days(t: TestContext, day: number, grow: Grow[], ill: boolean, again = true): Promise<number[]> {
  const l = life(t, at(6, day), grow), h = homesOf(l.s.built).find(h => h.kind === 'shelter')!, bed = thing(l.w, 'bed of leaves', { x: h.x, z: h.z, turn: 0 }), out: number[] = []; l.s.woke = at(6, day)
  for (let d = 0; d < 5; d++) {
    for (const x of again ? [18.5, 21.2] : [18.5]) { await l.go(at(x, day + d)); if (ill && d < 3) l.s.body.sick = l.w.now() + DAY; if (l.s.activity.kind === 'idle') { Object.assign(l.s, { x: bed.x, z: bed.z }); l.w.sleep(true) } }
    for (let i = 0; i < 9 && l.clock.now() < at(29, day + d); i++) { await l.clock.run(at(31.5, day + d), () => l.s.activity.kind === 'idle'); if (l.clock.now() < at(29, day + d)) l.w.sleep(true) } // the rain wakes him, and he lies down again
    await l.clock.run(at(31.5, day + d)); l.well(); if (l.s.activity.kind === 'sleep') continue; out.push(needs(l.s, l.w.now()).sleep)
  }
  return out
}
for (const [name, day, ill] of [['summer', 5, false], ['winter', 40, false], ['ill', 5, true]] as const) test(`five days: he does not lose the sleep that he needs, ${name}`, async t => {
  const was = await days(t, day, WITHOUT, ill), is = await days(t, day, WITH, ill), says = `${was.map(Math.round)} / ${is.map(Math.round)}`
  assert.equal(is.length, 5); assert(is.every((n, i) => n >= was[i]! - 4 && n > 75), says)
})
