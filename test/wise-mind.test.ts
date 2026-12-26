/** With "wise": his dream makes a rule of what happened, his rules stand in the first text of the day, a short list waits when he wakes, and he sees signs. And with "sense": no voice is lost by a dream, no fact stands three times, and the limit of the day holds. */
import { house, shelter, thing } from './home.ts'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { APIConnectionTimeoutError } from '@anthropic-ai/sdk'
import type Anthropic from '@anthropic-ai/sdk'
import { counted, priceOf, Purse } from '../src/server/cost.ts'
import { DayList, sentence } from '../src/server/daylist.ts'
import { Journal } from '../src/server/journal.ts'
import { mostFor } from '../src/server/judge.ts'
import { LONG_ANSWER } from '../src/server/long.ts'
import { Memory } from '../src/server/memory.ts'
import { NIGHT_EACH, wiser } from '../src/server/dreams.ts'
import { Mind, RULES, type Client } from '../src/server/mind.ts'
import { CAREFUL, dreamCost, gapAfter, REST } from '../src/server/pace.ts'
import { isFact } from '../src/server/said.ts'
import { count } from '../src/server/wise-marks.ts'
import type { Wisdom, WiseFile } from '../src/server/wise.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { setGrow, type Grow } from '../src/shared/grow.ts'
import type { Goods } from '../src/shared/made.ts'
import type { Grade } from '../src/shared/wise.ts'
import { liveTrial, type Trial } from '../tools/trial.ts'

const DAYS = 'claude-haiku-5-5', NIGHTS = 'claude-sonnet-5-6', NOON = Date.UTC(2027, 3, 1), START = NOON + until(10, NOON)
const SENSE: Grow[] = ['drive', 'needs', 'pace', 'sense'], WISE: Grow[] = [...SENSE, 'learns', 'lore', 'wise']
const usage = { input_tokens: 100, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null }
const PLAIN = { dream: 'Grass.', stays: [], i_am: '', wishes: [], no_longer_true: [] }
type Sent = Anthropic.MessageCreateParamsNonStreaming
type Reply = { content?: object[]; stop_reason?: string; usage?: object; error?: Error; wait?: Promise<void> }
const goods = (o: Record<string, number>): Goods => Object.fromEntries(Object.entries(o).map(([k, n]) => [k, { n, old: 0, wet: 0 }]))

function life(t: TestContext, grow: Grow[] = WISE) {
  setGrow(grow); const log = console.error; console.error = () => {}
  const dir = mkdtempSync(join(tmpdir(), 'ai-wise-mind-')), sent: Sent[] = [], replies: Reply[] = []; let at = START
  const raw: Client = { messages: { async create(p) {
    sent.push(structuredClone(p)); const r = replies.shift() ?? {}; await r.wait; if (r.error) throw r.error
    return { stop_reason: 'end_turn', usage, ...r, content: r.content ?? [{ type: 'text', text: p.output_config?.format ? JSON.stringify(PLAIN) : 'Hm.' }] } as unknown as Anthropic.Message
  } } }
  const well = (w: World) => { Object.assign(w.state.body, { at, food: 90, water: 90, warm: 80, health: 100, calm: 80, company: 80, purpose: 80, sick: 0, fear: 0, wet: 0 }); Object.assign(w.state, { drank: at, relieved: at, washed: at, waits: null }); if (w.state.activity.kind !== 'sleep') w.state.activity = { kind: 'idle' } }
  const start = () => {
    const world = new World(dir, () => at, { now: () => at, after: () => () => {}, wait: () => Promise.resolve() }), purse = new Purse(dir, 1, () => at), memory = new Memory(dir), journal = new Journal(dir); world.mortal = false
    if (!world.state.lastThought) Object.assign(world.state, { born: START - 3 * DAY, events: [], woke: START - 3 * HOUR })
    well(world); world.changed()
    return { world, purse, memory, journal, mind: new Mind({ world, client: counted(raw, purse), purse, see: async () => Buffer.from('x'), name: 'Test', model: DAYS, dreams: NIGHTS, gap: 0, memory, journal, long: false }) }
  }
  let l = start(); t.after(() => { l.world.stop(); setGrow([]); console.error = log })
  const a = {
    get l() { return l }, dir, sent, replies, now: () => at, well: () => well(l.world), go: (h: number) => { at += h * HOUR },
    get p() { return l.world.grown.part<Wisdom>('wise')! }, get f() { return a.p.file as WiseFile },
    again: () => { l.world.save(); l.world.stop(); l = start() },
    think: async (...r: Reply[]) => { replies.push(...r); well(l.world); await l.mind.think(); return textOf(sent.at(-1)!) },
    lies: () => { l.world.state.activity = { kind: 'sleep', start: at, until: at + 8 * HOUR } as typeof l.world.state.activity; l.world.state.events.push({ at, text: 'Fell asleep' }) },
    /** He sleeps from now for eight hours, dreams this, and wakes. */
    night: async (d: object = {}) => {
      replies.push({ content: [{ type: 'text', text: JSON.stringify({ ...PLAIN, ...d }) }] }); a.lies(); l.world.changed(); while (l.mind.dreaming) await new Promise(r => setTimeout(r, 1)); const p = sent.at(-1)!
      at += 8 * HOUR; l.world.state.activity = { kind: 'idle' }; l.world.state.woke = at; well(l.world); l.world.state.events.push({ at, text: 'Woke up' }); l.world.changed(); return p
    },
    /** A tally with so many events for it. */
    often: (key: string, text: string, n = 2) => { for (let i = 0; i < n; i++) count(a.f, { key, ok: true, text }, at - (n - i) * DAY) },
  }
  return a
}
const textOf = (p: Sent) => { const c = p.messages.at(-1)!.content; return typeof c === 'string' ? c : c.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('\n') }
const systemOf = (p: Sent) => (typeof p.system === 'string' ? p.system : p.system!.map(b => b.text).join('')), formOf = (p: Sent) => JSON.stringify(p.output_config!.format)
const times = (text: string, part: string) => text.split(part).length - 1
const TRAP = 'After a night there was fish in the trap.', RULE = 'The trap has fish after a night.'

test('off is nothing: no field, no file, no rule and no list', async t => {
  const a = life(t, WISE.filter(g => g !== 'wise')); await a.think(); a.go(11); const p = await a.night({ for_the_day: ['Eat grass'], proved: { key: 'trap night', words: RULE } }), x = await a.think()
  assert.doesNotMatch(formOf(p) + textOf(p) + systemOf(a.sent.at(-1)!) + x, /for_the_day|proved|What your days have shown|It is spring\.|found out in your life|you wanted this/); assert(!existsSync(join(a.dir, 'day.json')))
})

test('the dream gets what his days have shown, makes one rule of it, and by day it stands in the first text, the same until the next night', async t => {
  const a = life(t); a.often('trap night', TRAP); await a.think(); assert.doesNotMatch(systemOf(a.sent[0]!), /found out in your life/)
  a.go(11); const p = await a.night({ proved: { key: 'trap night', words: RULE } })
  assert.match(textOf(p), /What your days have shown:\ntrap night: After a night there was fish in the trap\. It was so each time\./); assert.match(textOf(p), /How it is with you now:\n(.+\n)+It is spring\./)
  assert.match(formOf(p), /"proved"/); assert.deepEqual((p.output_config!.format!.schema as { required: string[] }).required, NIGHT_EACH.required, 'an answer without any of it is as good')
  await a.think(); const day = systemOf(a.sent.at(-1)!); assert(day.endsWith(`\n\n${RULES}\n${RULE}`), day); assert.match(a.l.journal.steps.findLast(s => s.kind === 'dream')!.wishes!.join(), /A rule of his own: The trap has fish/)
  // It falls by day. The first text stays, also after a new start of the program and in a new conversation. He hears of it as a fact.
  for (const h of [1, 2]) { a.go(h); count(a.f, { key: 'trap night', ok: false, text: 'The trap was empty after a night.' }, a.now()) } a.f.memo.says = []
  await a.think({ usage: { ...usage, input_tokens: 40_000 } }); a.again(); Object.assign(a.f, { rules: [] }); a.f.memo.says = []; await a.think(); assert.equal(a.sent.at(-1)!.messages.length, 1); assert.equal(systemOf(a.sent.at(-1)!), day)
  a.go(8); assert.doesNotMatch(systemOf(await a.night()), /found out in your life/, 'the dream gets them as they are'); await a.think(); assert.doesNotMatch(systemOf(a.sent.at(-1)!), /found out in your life/)
})
test('a rule that nothing carries is refused, and the night goes on', async t => {
  for (const proved of [{ key: 'one fish', words: 'One raw fish is good.' }, { key: 'trap night', words: 'Snow is soft.' }, { key: 'trap night', words: 'The trap had 3 fish.' }, { key: 'trap night' }, { key: 7, words: RULE }, null, 'x', { key: 'trap night', words: 'The purple whale fills the trap with fish.' }]) {
    const a = life(t); a.often('trap night', TRAP); a.go(11); await a.night({ dream: 'A purple whale sang.', proved }); assert.deepEqual(a.p.rulesOf(), [], JSON.stringify(proved)); assert.equal(a.l.memory.dreams.length, 1); a.l.world.stop()
  }
})
test('with a curly apostrophe and a hyphen a rule stands too', async t => {
  const a = life(t); a.often('trap night', TRAP); a.go(11); await a.night({ proved: { key: 'trap night', words: 'The fish-trap isn’t without fish after a night' } }); assert.deepEqual(a.p.rulesOf(), ["The fish trap isn't without fish after a night."])
})
test('two traps in one whole look: each line says which one, and of one trap he reads only one time of his last look', async t => {
  const a = life(t), w = a.l.world, s = w.state, at = (dx: number) => thing(w, 'fish trap', { x: s.x + dx, z: s.z, turn: 0 }), one = at(1), two = at(120), { ties, feels } = w.grown
  for (const [b, ago] of [[one, 30], [two, 80]] as const) { ties!.made(s, b, a.now() - 90 * HOUR); feels!.looked(s, b, a.now() - ago * HOUR) }
  const looks = async (dx: number) => { a.well(); s.body.food = 20; s.x += dx; w.changed(); const x = await a.think(); return x.slice(x.indexOf('Now:')).split('\n').filter(l => /fish trap/i.test(l) && !/^(Around you|What stands here)/.test(l)) }
  for (const dx of [0, 40, 60]) {
    const all = await looks(dx), text = all.join('\n'); t.diagnostic(text); assert(all.length); assert.doesNotMatch(text, /of yours|one of your fish/)
    for (const name of ['your fish trap', 'your other fish trap']) { const mine = all.filter(l => l.toLowerCase().includes(name)); assert(mine.filter(l => /looked/.test(l)).length < 2, text); assert(!(mine.some(l => /beside you/.test(l)) && mine.some(l => / lies /.test(l))), text) }
    a.go(9)
  }
})
test('twelve rules at most go into the first text', async t => {
  const a = life(t); a.f.rules = Array.from({ length: 20 }, (_, i) => ({ key: `made ${i}`, words: `Reeds bend when they are ${'abcdefghijklmnopqrst'[i]}.`, for: 3, against: 0, is: 'firm' as const, at: START - (20 - i) * HOUR })); a.go(11); await a.night(); await a.think()
  assert.equal(times(systemOf(a.sent.at(-1)!), 'Reeds bend'), 12)
})

const WANTS = { for_the_day: ['Look into the fish trap', 'finish the drying rack!', 'Look into the fish trap again', 'Fly with the purple whale', 'Eat 3 roots', 'Hang the herbs'], after_it: 'Gather wood for the fire', before_the_cold: 'Dried fish under the roof' }
const lived = (a: ReturnType<typeof life>) => a.l.world.state.events.push(...['Built the fish trap', 'Worked on the drying rack', 'Gathered herbs', 'Hung herbs on the line', 'Made a fire with wood', 'Dried fish under the roof'].map(text => ({ at: a.now() - HOUR, text })))
test('when he wakes he reads the list once, again only in a new conversation of that day, and the next night takes it away', async t => {
  const a = life(t); await a.think(); a.go(11); lived(a); await a.night({ dream: 'A purple whale.', ...WANTS })
  const says = 'Before you slept you wanted this for the day: Look into the fish trap. Finish the drying rack. Hang the herbs.'
  const x = await a.think(); assert(x.includes(says), x); assert.doesNotMatch(x, /whale\.? Fly|after that|cold time/); assert(x.indexOf('Now:') < x.indexOf(says), 'his body comes first')
  assert.doesNotMatch(await a.think(), /you wanted this/); assert.doesNotMatch(await a.think({ usage: { ...usage, input_tokens: 40_000 } }), /you wanted this/)
  a.again(); a.go(1); assert((await a.think()).includes(says)); assert.doesNotMatch(await a.think(), /you wanted this/)
  a.go(11); const p = await a.night(); assert.match(textOf(p), /What you wanted for this day, before it came: Look into the fish trap\./); assert.doesNotMatch(await a.think(), /you wanted this/)
})
test('with a higher grade he looks further ahead', async t => {
  for (const [grade, next, cold] of [[1, false, false], [2, true, false], [3, true, false], [4, true, true]] as [Grade, boolean, boolean][]) {
    const a = life(t); a.f.grade = grade; a.go(11); lived(a); const p = await a.night(WANTS), x = await a.think(), s = formOf(p)
    assert.deepEqual([s.includes('after_it'), s.includes('before_the_cold'), /What you want for after that: Gather wood for the fire\./.test(x), /What you want before the cold time: Dried fish under the roof\./.test(x)], [next, cold, next, cold], x); assert.equal(/for the days after/.test(s), grade > 2); a.l.world.stop()
  }
})
test('pain or an illness hides the list, and it comes when that is over', async t => {
  const a = life(t); a.go(11); lived(a); await a.night(WANTS)
  a.l.world.state.body.sick = a.now() + 9 * HOUR; await a.l.mind.think(); assert.doesNotMatch(textOf(a.sent.at(-1)!), /you wanted this/)
  a.well(); a.l.world.state.body.water = 3; a.l.world.changed(); await a.l.mind.think(); assert.doesNotMatch(textOf(a.sent.at(-1)!), /you wanted this/)
  a.go(1); assert.match(await a.think(), /you wanted this for the day: Look into/); assert.doesNotMatch(await a.think(), /you wanted this/)
})
test('a thought that failed has told him nothing, and a broken file, a death and a clock that went back are safe', async t => {
  const a = life(t); a.go(11); lived(a); await a.night(WANTS); await a.think({ error: new Error('down') }).catch(() => {}); assert.match(await a.think(), /you wanted this/)
  a.l.world.save(); const list = () => new DayList(a.dir), s = a.l.world.state, tell = (d = list(), now = a.now(), o = s, last = a.l.memory.last?.start) => d.tell(o, now, last, true)
  assert(tell()); assert(!tell(list(), a.now() + 2 * DAY)); assert(!tell(list(), a.now(), { ...s, back: [{ at: a.now(), of: 'cold' }] } as never))
  const d = list(); d.wentBack(a.now() - 20 * HOUR, 20 * HOUR); assert(tell(d, a.now() - 20 * HOUR, { ...s, born: s.born - DAY }, 0))
  for (const bad of ['{', '[]', '{"v":2}', '{"v":1,"rules":[],"list":{}}']) { writeFileSync(join(a.dir, 'day.json'), bad); assert(!tell()); assert.deepEqual(list().rules, []) }
})
test('only plain sentences reach him, and a second dream of the same night takes nothing away', () => {
  assert.deepEqual(['look at the trap', 'Eat – then "rest"!', 'Eat 2 roots', '', 7, 'Read the file', 'x'.repeat(300)].map(sentence), ['Look at the trap.', 'Eat, then rest.', undefined, undefined, undefined, undefined, undefined])
  const dir = mkdtempSync(join(tmpdir(), 'ai-day-')), d = new DayList(dir); assert.deepEqual(d.leaves({ for_the_day: ['Rest'] }, START, START, 0, () => true), ['Rest.']); d.leaves({}, START + 3 * HOUR, START + 3 * HOUR, 0, () => true)
  assert.match(readFileSync(join(dir, 'day.json'), 'utf8'), /Rest\./); d.leaves({ for_the_day: 'no list' }, START + DAY, START + DAY, 0, () => true); assert.doesNotMatch(readFileSync(join(dir, 'day.json'), 'utf8'), /Rest/)
  setGrow(WISE); assert(Object.keys(wiser(NIGHT_EACH, false, 4).properties).every(k => k !== 'proved')); setGrow([])
})

test('a sign comes behind what is now, once while nothing changed, and not in pain', async t => {
  const a = life(t), s = a.l.world.state; await a.think(); a.f.grade = 1; a.f.counts = { stored: 2 }; const has = () => { s.carry = { berries: { n: 4, old: 0.8, wet: 0 } } }; has()
  a.well(); s.body.water = 3; a.l.world.changed(); await a.l.mind.think(); assert.doesNotMatch(textOf(a.sent.at(-1)!), /not as fresh/)
  a.go(1); a.well(); a.l.world.changed(); has(); const x = await a.think(), sign = /The berries in your paws are not as fresh as before\. .*/.exec(x)?.[0]; assert(sign && isFact(sign), x); assert(x.indexOf('\n\n') < x.indexOf(sign), 'the block of now is over before it')
  has(); assert.doesNotMatch(await a.think(), /not as fresh/); a.again(); a.l.world.state.carry = { berries: { n: 4, old: 0.8, wet: 0 } }; assert.doesNotMatch(await a.think(), /not as fresh/)
})

test('a voice that comes while a thought is on its way is not lost when he dreams before the answer', async t => {
  const a = life(t, SENSE), { world, mind } = a.l; await a.think(); let answer = () => {}; const wait = new Promise<void>(r => { answer = r })
  a.replies.push({ wait }); a.well(); const thought = mind.think(); for (let i = 0; i < 50 && a.sent.length < 2; i++) await new Promise(r => setTimeout(r, 2))
  world.hear('Are you there, friend?', 'Ida'); a.lies(); await mind.dream(); assert.equal(a.sent.length, 3); answer(); await thought
  assert.equal(world.state.unheard.length, 1); world.state.activity = { kind: 'idle' }; assert.match(await a.think(), /Are you there, friend\?/)
})

test('a half built house: what its wall still needs stands in one place', async t => {
  const a = life(t, SENSE), { world, memory } = a.l, s = world.state, h = house(world); s.built = s.built.filter(b => !['roof', 'door'].includes(b.what)); const wall = s.built.find(b => b.what === 'wall')!; wall.left = wall.work / 2
  Object.assign(s, { x: h.x, z: h.z, carry: goods({ stick: 4 }) }); const w = memory.wishes.add('A good life here', '', a.now() - DAY, START - 3 * DAY)!; memory.wishes.plan(w, [{ text: 'Finish the house' }, { text: 'Sing' }], true, 0); w.moved = a.now()
  const x = await a.think(), y = await a.think(); for (const p of [x, y]) assert.equal(times(p, 'half done'), 1, p)
  assert.match(x, /no roof/, 'what else the house does not have is still said'); assert.match(x, /Finish the house/)
  // A shelter without a cover, the same.
  const b = life(t, SENSE), o = b.l.world.state, k = shelter(b.l.world); o.built = o.built.filter(b => b.what !== 'cover'); Object.assign(o, { x: k.x, z: k.z }); const v = b.l.memory.wishes.add('A good life here', '', b.now() - DAY, START - 3 * DAY)!; b.l.memory.wishes.plan(v, [{ text: 'Finish the shelter' }], true, 0); v.moved = b.now()
  const z = await b.think(); assert.doesNotMatch(z.split('Finish the shelter')[1]!, /leaning sticks/, z)
  // Far away nothing else says it, so there it stands beside the step.
  Object.assign(s, { x: h.x + 120, carry: {} }); assert.match((await a.think({ usage: { ...usage, input_tokens: 40_000 } }), await a.think()), /Finish the house\. .*half done/)
})

test('a dream that got lost or was cut is a short one in the next try, and a cut one keeps its model', async t => {
  const tries = async (r: Reply) => { const a = life(t, SENSE); a.lies(); const s = a.l.world.state.activity as { until: number }; for (let i = 0; i < 4; i++) { a.replies.push(r); await a.l.mind.dream(); a.go(1.6); s.until = a.now() + 8 * HOUR } a.l.world.stop(); return a.sent.map(p => [p.model, p.output_config!.effort]) }
  assert.deepEqual((await tries({ error: new APIConnectionTimeoutError() })).slice(0, 3), [[NIGHTS, 'high'], [NIGHTS, 'low'], [DAYS, 'low']])
  assert.deepEqual(await tries({ stop_reason: 'max_tokens' }), [[NIGHTS, 'high'], [NIGHTS, 'low'], [DAYS, 'low']])
})
test('no dream can pass the limit of the day, and the line leaves room for the longest one', async t => {
  for (const [spent, model, effort] of [[0, NIGHTS, 'high'], [0.88, NIGHTS, 'low'], [0.95, DAYS, 'low'], [0.999]] as [number, string?, string?][]) {
    const a = life(t, SENSE); a.l.purse.pay(spent); a.lies(); a.replies.push({ error: new APIConnectionTimeoutError() }); await a.l.mind.dream()
    assert.deepEqual(a.sent.map(p => [p.model, p.output_config!.effort]), model ? [[model, effort]] : [], `${spent}`); assert(a.l.purse.today <= 1); if (!model) { await a.l.mind.dream(); assert.equal(a.sent.length, 0) } else assert(spent + mostFor(a.sent[0]!) <= 1); a.l.world.stop()
  }
  const most = dreamCost(NIGHTS); assert(Math.abs(most - priceOf(NIGHTS, { input_tokens: 15_000, output_tokens: LONG_ANSWER } as Anthropic.Usage)) < 1e-9 && most > 0.1)
  const over = (today: number, dream?: number) => gapAfter(undefined, { today, limit: 1 }, 0.999, { gap: 1000, near: 1000, watched: false, ...(dream && { dream }) }) > 1000
  assert(over(REST - most + 0.01, most) && !over(REST - most - 0.01, most) && !over(REST - most + 0.01)); assert(CAREFUL - most + most <= 1); assert(gapAfter(undefined, { today: 0, limit: 0.05 }, 0.5, { gap: 1000, near: 1000, watched: false, dream: most }) >= 1000)
})
test('when the longest answer does not fit under the limit any more he rests until there is new money', async t => {
  const a = life(t, SENSE), stop = new AbortController(); a.l.purse.pay(0.99); const rest = a.l.world.rest.bind(a.l.world); a.l.world.rest = (...o) => { stop.abort(); return rest(...o) }; await a.l.mind.live(stop.signal)
  assert.equal(a.sent.length, 0); assert.equal(a.l.world.state.waits?.why, 'money')
})
test('a trial counts the longest answer of a dream before it asks', async t => {
  const log = console.error; console.error = () => {}; t.after(() => { console.error = log; setGrow([]) })
  for (const [spent, dreams] of [[0.9, false], [0.5, true]] as const) {
    const asked: Sent[] = [], dir = mkdtempSync(join(tmpdir(), 'ai-trial-wise-')), start = NOON + until(21, NOON), trial: Trial = { start, now: start, days: 1, dollars: 1, gap: 120, model: DAYS, dreams: NIGHTS, grow: SENSE.join(), long: false, spent, seconds: 0, failed: 0, visits: [], said: [], ended: '' }
    const client: Client = { messages: { async create(p) { asked.push(p); await new Promise(r => setTimeout(r, 1)); return { stop_reason: p.output_config?.format ? 'end_turn' : 'tool_use', usage, content: [p.output_config?.format ? { type: 'text', text: JSON.stringify(PLAIN) } : { type: 'tool_use', id: `t${asked.length}`, name: 'sleep', input: {} }] } as unknown as Anthropic.Message } } }
    await liveTrial({ dir, trial, client, see: async () => Buffer.from('x'), stop: () => asked.some(p => !!p.output_config?.format) }); assert.equal(asked.some(p => p.output_config?.format), dreams, `${spent}: ${trial.ended}`)
  }
})
