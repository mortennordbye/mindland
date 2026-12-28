/** When he is truly bored, one long thought gets the facts of his own days, and the plan that he makes then stays before him until its steps are over or it is left alone. */
import './home.ts' // always the same land
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { ahead, without } from '../src/server/ahead.ts'
import { Purse } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { BORED_APART } from '../src/server/long.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind, type Client, type Options } from '../src/server/mind.ts'
import { brief, ending, UNTOUCHED, Wishes } from '../src/server/wishes.ts'
import { real, type Clock } from '../src/server/time.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { BANNED, setGrow, type Grow } from '../src/shared/grow.ts'
import { allSeen, knownPlaces } from '../src/shared/seen.ts'
import { heap } from './home.ts'
import { plainOf, stuff, STUFF } from '../src/shared/craft.ts'
import { live } from '../tools/grow-lives.ts'
import { stepsOf } from '../tools/measure.ts'
import { farMind, planIn, POLICIES } from '../tools/minds.ts'

const DAYS = 'claude-haiku-5-5', NIGHTS = 'claude-sonnet-5-6', NOON = Date.UTC(2027, 3, 1), START = NOON + until(9, NOON)
const call = (name: string, input: object, id = name) => ({ type: 'tool_use', id, name, input }), says = (text: string) => ({ type: 'text', text })
type Reply = { content?: object[]; error?: Error; tokens?: number }

/** A life of ten days in which he is well, and bored as long as dull is true. The long thoughts of the other kinds are off, as in his real life. */
function life(t: TestContext, o: Partial<Options> = {}, grow: Grow[] = ['drive']) {
  const log = console.error; console.error = () => {}; setGrow(grow); t.after(() => { console.error = log; setGrow([]) })
  const dir = mkdtempSync(join(tmpdir(), 'ai-bored-')), sent: Anthropic.MessageCreateParamsNonStreaming[] = [], replies: Reply[] = []; t.after(() => rmSync(dir, { recursive: true, force: true }))
  let at = START
  if (grow.includes('drive')) writeFileSync(join(dir, 'drive.json'), JSON.stringify({ v: 1, from: START - 10 * DAY, used: { x: { n: 4, at: START - HOUR } }, acts: { walk: { n: 90, liked: 0, at: START - HOUR }, sing: { n: 5, liked: 0.4, at: START - HOUR } }, care: { at: 0, level: 0 } }))
  const client: Client = { messages: { async create(p) {
    sent.push(structuredClone(p)); const r = replies.shift() ?? {}; if (r.error) throw r.error
    const content = r.content ?? [says('Hm.')]
    return { stop_reason: content.some(b => 'name' in b) ? 'tool_use' : 'end_turn', usage: { input_tokens: 100, output_tokens: r.tokens ?? 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null }, content } as unknown as Anthropic.Message
  } } }
  // The clock goes on while he works on something, so that nobody waits for minutes of his. For all else it stands, until go().
  let made: World | undefined
  const works: Clock = { ...real, after: (ms, what) => (made?.state.activity.kind === 'try' || made?.state.activity.kind === 'gather' ? real.after(0, () => { at += ms; what() }) : real.after(ms, what)) }
  const world = made = new World(dir, () => at, works), purse = new Purse(dir, 1, () => at), memory = new Memory(dir), journal = new Journal(dir); world.mortal = false; t.after(() => world.stop())
  Object.assign(world.state, { born: START - 10 * DAY, woke: START - 2 * HOUR, events: [] })
  const a = {
    world, purse, memory, journal, dir, sent, replies, dull: true,
    go: (hours: number) => { at += hours * HOUR }, now: () => at, models: () => sent.map(p => (p.model === NIGHTS ? 'N' : 'D')).join(''),
    well: () => { const s = world.state; Object.assign(s.body, { at, food: 90, water: 90, warm: 80, health: 100, calm: 80, company: 80, purpose: 80, sick: 0, fear: 0 }); Object.assign(s, { drank: at, relieved: at, washed: at, waits: null, woke: at - 2 * HOUR, fun: { at, level: a.dull ? 18 : 90 } }); s.activity = { kind: 'idle' } },
    think: async (...r: Reply[]) => { replies.push(...r); a.well(); await mind.think(); return journal.steps.findLast(s => s.kind === 'thought')! },
  }
  const mind = new Mind({ world, client, purse, see: async () => Buffer.from('x'), name: 'Test', model: DAYS, dreams: NIGHTS, gap: 0, memory, journal, long: false, bored: true, ...o })
  return a
}
const wordsOf = (p: Anthropic.MessageCreateParamsNonStreaming) => (p.messages.at(-1)!.content as Anthropic.ContentBlockParam[]).flatMap(b => (b.type === 'text' ? [b.text] : [])).join('\n')
const PLAN: Reply = { content: [call('wish', { wish: 'A wall of stones', steps: ['Carry flat stones', 'Lay them in a row', 'Look at it in the rain'] })] }

test('when he is truly bored, the model of the night thinks once with the facts of his days, and they stay in the conversation', async t => {
  const a = life(t), one = await a.think(PLAN)
  assert.deepEqual([one.long, one.model], ['bored', NIGHTS]); const text = wordsOf(a.sent[0]!)
  assert.match(text, /\nYour days go through your head:\n/); assert.match(text, /Your days went by with this most of all: to walk and to sing\./); assert.match(text, /You carry no wish with you now\./)
  assert(one.recalled!.some(r => /^Your days went by/.test(r)), 'the log has them')
  a.go(0.1); const two = await a.think(); assert.equal(two.model, DAYS); assert.deepEqual(a.sent[1]!.messages[0], a.sent[0]!.messages[0]); assert.doesNotMatch(wordsOf(a.sent[1]!), /go through your head/)
  a.go(3); assert.equal((await a.think()).long, undefined, 'not again so soon')
})

test('it is off when nothing is said, without his drive, and with the switch of the other long thoughts alone', async t => {
  for (const [o, grow] of [[{ bored: undefined }, ['drive']], [{ bored: false }, ['drive']], [{}, []], [{ dreams: undefined }, ['drive']], [{ dreams: DAYS }, ['drive']]] as [Partial<Options>, Grow[]][]) { const a = life(t, o, grow); assert.equal((await a.think()).long, undefined, JSON.stringify([o, grow])); assert.equal(a.models(), 'D') }
})

test('never when he has fun, is spoken to, was spoken to just now, is ill, afraid or in need, and never when too few of his days are known', async t => {
  const no = async (what: string, f: (a: ReturnType<typeof life>) => void) => { const a = life(t), well = a.well; a.well = () => { well(); f(a) }; assert.equal((await a.think()).long, undefined, what) }
  await no('fun', a => { a.world.state.fun.level = 60 }); await no('ill', a => { a.world.state.body.sick = 1e15 }); await no('afraid', a => { a.world.state.body.fear = 40 }); await no('hungry', a => { a.world.state.body.food = 20 }); await no('a full bladder', a => { a.world.state.relieved = a.now() - 2 * DAY })
  const v = life(t); v.world.hear('Hello', 'Ida'); assert.equal((await v.think()).long, undefined); v.go(0.2); assert.equal((await v.think()).long, undefined); v.go(1); assert.equal((await v.think()).long, 'bored')
  const n = life(t); n.world.grown.drives!.file.from = START - DAY; assert.equal((await n.think()).long, undefined)
})

test('one in each of his days, also when it gave no answer, and never when the money of the day is short', async t => {
  const a = life(t); let long = 0; for (let h = 0; h < 72; h += 2) { if ((await a.think()).long) long++; a.go(2) } assert.equal(long, 3)
  const bad = life(t), s = await bad.think({ error: new Error('down') }, { content: [says('Well.')] }); assert.deepEqual([bad.models(), s.long, s.self], ['ND', undefined, ['Well.']])
  assert.doesNotMatch(wordsOf(bad.sent[1]!), /go through your head/, 'he was not told'); assert.equal(bad.journal.steps.find(j => j.kind === 'trouble')!.long, 'bored'); bad.go(3); assert.equal((await bad.think()).long, undefined); bad.go(BORED_APART / HOUR); assert.equal((await bad.think()).long, 'bored')
  let most = 0; for (const paid of [0, 0.3, 0.44, 0.5, 0.7]) { const b = life(t, { bored: usd => { most = usd; return true } }); b.purse.pay(paid); assert.equal(!!(await b.think({ tokens: 12_000 })).long, paid < 0.45, `${paid}`); assert(b.purse.today < 0.71) }
  assert(most > 0.12 && most < 0.16, `${most}`); assert.equal((await life(t, { bored: () => false }).think()).long, undefined)
})

test('a plan that goes on holds the next long thought back, and one that nothing comes of does not', async t => {
  const a = life(t); await a.think(PLAN)
  for (let h = 0; h < 48; h += 8) { a.go(8); if (h === 16) await a.think({ content: [call('change_wish', { number: 1, done: [1] })] }); else assert.equal((await a.think()).long, h === 40 ? 'bored' : undefined, `${h}`) }
})

test('all that he is told then is a fact of his own: no number, no advice, no word of ours, and nothing that he never saw', async t => {
  const a = life(t, {}, ['drive', 'matter', 'laws']), s = a.world.state, d = a.world.grown.drives!
  a.go(48); a.well(); s.seen = allSeen([s.x, s.z])
  const places = knownPlaces(s).filter(p => p.id); assert(places.length >= 2, 'he saw some land'); for (let i = 0; i < 4; i++) d.enjoy(places[0]!.id!, 18, a.now() - (4 - i) * 5 * HOUR)
  heap(a.world, { stick: 3, clay: 2, 'stone axe': 1 })
  d.failed('You tried to press the clay', without('It gets flat. You have 2 pieces now. Then it breaks at the edge.'), a.now()); a.memory.wishes.add('A wall of 9 stones', '', a.now(), s.born)
  const w = a.memory.wishes.add('A warm bed', '', a.now(), s.born)!; a.memory.wishes.plan(w, [{ text: 'Dry the ferns' }, { text: 'Lay them down' }], true, 1); a.memory.wishes.stepsDone(w, [1], { lived: 1, gone: true, why: 'It rained all day' })
  const old = a.memory.wishes.add('A red boat', '', a.now(), s.born)!; a.memory.wishes.end(old, 'dropped', a.now(), 'The wood is too heavy.')
  const facts = ahead({ world: a.world, memory: a.memory, steps: a.journal.steps }), all = facts.join('\n')
  assert.match(all, new RegExp(`it is old to you: the ${places[0]!.name}`)); assert.match(all, /You tried to press the clay, and it did not work\. It gets flat\. Then it breaks at the edge\./); assert.match(all, /never|do not remember that you ever/)
  assert.match(all, /Of this you gave up one step: Dry the ferns\. Your words then: It rained all day\./); assert.match(all, /You wanted this before: A red boat\. You let it go, or it could not be\. Your words then: The wood is too heavy\./); assert.match(all, /This is yours: .*stone axes?/); assert.match(all, /After this you felt better than before: to sing\./)
  for (const f of facts) { assert.doesNotMatch(f.replace('A wall of 9 stones', ''), /\d/, f); assert.doesNotMatch(f, BANNED, f); assert.doesNotMatch(f.replace("or it could not be", ""), /\b(should|must|could|need to|have to|why not|maybe|perhaps|plan to|make a plan)\b|\?|~/i, f); assert(f.length < 420, f) }
  const seen = /ever stood there: (.+)\./.exec(all)?.[1] ?? '', names = new Set(places.map(p => p.name)); for (const n of seen.split(/, | and /).filter(Boolean)) assert(names.has(n.replace(/^the /, '')), n)
  assert(facts.length < 20 && all.length < 2600, `${all.length}`); assert.equal(brief('One two three four five', 12), 'One two ...')
})

test('to lay or to fetch a thing is work for his plan when it moved, and what he picked up was in his paws', async t => {
  const a = life(t); await a.think(PLAN); const w = () => a.memory.wishes.working!, moved = () => w().moved
  a.world.state.carry = {}; heap(a.world, { 'flat stone': 2 })
  a.go(5); const was = moved(); await a.think({ content: [call('put_down', { what: 'flat stones', on: 'big table' })] }); assert.equal(moved(), was, 'there is no table, and nothing moved')
  a.go(1); await a.think({ content: [call('pick_up', { thing: 'flat stone' })] }); assert(a.world.state.carry['flat stone']); const took = moved(); assert(took! > (was ?? 0))
  const facts = () => ahead({ world: a.world, memory: a.memory, steps: a.journal.steps }).filter(f => /ever had it in your paws/.test(f)).join(' ')
  a.go(1); await a.think({ content: [call('put_down', { what: 'flat stones' })] }); assert(moved()! > took!)
  // Without a name for it, only the name of what moved counts, and neither the word for the act nor the place.
  a.go(1); await a.think({ content: [call('pick_up', { thing: 'flat stone' })] }); let last = moved(); a.go(1); await a.think({ content: [call('put_down', {})] }); assert(moved()! > last!); last = moved()
  const step = w().plan!.find(s => !s.done)!, had = step.text; step.text = 'Put flat stones on the ground'; a.world.state.items = [{ id: 'whistle', name: 'wooden whistle', x: a.world.state.x, z: a.world.state.z }]; a.world.state.holding = 'whistle'
  a.go(1); await a.think({ content: [call('put_down', {})] }); assert.equal(a.world.state.holding, null); assert.match(a.world.state.events.at(-1)!.text, /^Put the wooden whistle on the ground/); assert.equal(moved(), last, 'the whistle is no stone'); step.text = had; a.world.state.items = []
  const none = () => { Object.assign(a.world.state, { carry: {}, heaps: [], known: {}, seen: allSeen([a.world.state.x, a.world.state.z]) }) }, stuffs = Object.keys(STUFF); none()
  const kind = stuffs.find(k => plainOf(k) === facts().split('paws: ')[1]!.split(/, | and |\./)[0]!)!; assert(facts().includes(plainOf(kind)))
  heap(a.world, { [kind]: 1 }); a.go(1); await a.think({ content: [call('pick_up', { thing: stuff(kind).one })] }); assert(a.world.state.carry[kind], kind); none(); assert(!facts().includes(plainOf(kind)), 'he had it in his paws')
})

test('the open step is before him in each thought in few words, a step is done or given up with its reason, and what he found out goes with it', async t => {
  const a = life(t); await a.think(PLAN); a.dull = false; const last = () => wordsOf(a.sent.at(-1)!), short = () => /^You work on this: .*$/m.exec(last())?.[0]
  a.go(0.1); await a.think({ content: [call('change_wish', { number: 1, done: [1], why: 'They lie by the pool, seven of them' })] }); assert.equal(short(), 'You work on this: A wall of stones. The step that is open: Carry flat stones.')
  a.go(0.1); await a.think({ content: [call('change_wish', { number: 1, gave_up: [2], why: 'They slide on the wet ground' })] }); assert.equal(short(), 'You work on this: A wall of stones. The step that is open: Lay them in a row. On the way you found out: They lie by the pool, seven of them.')
  a.go(0.1); await a.think(); assert.match(JSON.stringify(a.sent.at(-1)), /You gave this up: Lay them in a row\. The first step that is not done: Look at it in the rain/); assert.match(short()!, /open: Look at it in the rain\. On the way you found out: They slide/)
  a.go(3.1); await a.think(); assert.match(last(), /2\. Lay them in a row \(given up: They slide on the wet ground\)\n3\. Look/); assert.equal(short(), undefined, 'not two times in one thought')
  a.go(0.1); await a.think({ content: [call('change_wish', { number: 1, done: [3] })] }); a.go(0.1); await a.think(); assert.equal(short(), undefined, 'what is over does not hold him')
  assert.match(JSON.stringify(a.sent[0]!.tools), /"gave_up"/); assert.deepEqual(new Wishes(a.dir).working!.plan!.map(p => [!!p.done, !!p.gone]), [[true, false], [false, true], [true, false]])
})

test('what he found out says what he tried, keeps its last whole sentence, and goes after one of his days', async t => {
  const a = life(t), s = a.world.state, short = () => /^You work on this: .*$/m.exec(wordsOf(a.sent.at(-1)!))?.[0] ?? ''; a.dull = false
  await a.think({ content: [call('wish', { wish: 'Dry herbs for the winter', steps: ['Hang the herbs to dry', 'Put them into the box'] })] })
  s.carry = { 'dried herbs': { n: 2, old: 0, wet: 0 } }; a.go(0.1); await a.think({ content: [call('try', { action: 'hang', things: ['dried herbs'] })] })
  a.go(0.1); await a.think(); assert.match(short(), /On the way you found out: You tried to hang [^.]*herbs\. .*Nothing about them changes\.$/); assert.doesNotMatch(short(), /still hold/)
  a.go(25); await a.think(); a.memory.wishes.working!.moved = a.now(); a.go(0.1); await a.think(); assert.match(short(), /^You work on this/); assert.doesNotMatch(short(), /found out/)
  assert.equal(ending('I put the herbs on the rack in the morning, and I looked at them many times until it was dark. They fell. The rack has no top.', 60), 'They fell. The rack has no top.')
  assert.equal(ending('Short one.'), 'Short one.'); assert.match(ending('word '.repeat(60), 40), / \.\.\.$/)
})

test('what he finds out by an act that has nothing to do with his plan is not kept with it, and does not hold the plan alive', async t => {
  const a = life(t); await a.think(PLAN); const moved = () => new Wishes(a.dir).working!, was = moved().moved
  const during = (text: string) => { const settled = a.world.settled.bind(a.world); let n = 0; a.world.settled = () => { if (++n === 2) a.world.changed(text); return settled() } } // the second time is after the act began
  a.dull = false; a.go(1); during('Found out that water comes into a hole near the stream'); await a.think({ content: [call('turn', { degrees: 40 })] })
  assert(a.world.state.events.some(e => /^Found out that water/.test(e.text)))
  assert.equal(moved().moved, was); assert.equal(moved().found, undefined)
})

test('a plan that nothing comes of for some days leaves only that fact, and a touch brings it back', async t => {
  const a = life(t); await a.think(PLAN); a.dull = false; const last = () => wordsOf(a.sent.at(-1)!), days = UNTOUCHED / DAY
  a.go(24 * days - 1); await a.think(); assert.match(last(), /Your plan for it:/)
  a.go(4); await a.think(); assert.match(last(), /You have a plan for this wish, and you have not touched it for some days: A wall of stones$/m); assert.doesNotMatch(last(), /Your plan for it|You work on this|Carry flat/)
  a.go(0.2); await a.think(); assert.doesNotMatch(last(), /not touched|You work on this/, 'and not in each thought')
  a.world.state.away += 9 * DAY; a.go(0.2); await a.think(); assert.match(last(), /You work on this/, 'when nobody was there for him, he did not leave it'); a.world.state.away -= 9 * DAY
  a.go(0.1); await a.think({ content: [call('change_wish', { number: 1, work_on: true })] }); a.go(0.1); await a.think(); assert.match(last(), /You work on this: A wall of stones/)
})

test('without his drive his wishes and his tools are as they were', async t => {
  const a = life(t, {}, []); await a.think(PLAN); a.go(0.1); await a.think({ content: [call('change_wish', { number: 1, done: [1], gave_up: [2], why: 'x' })] }); a.go(0.1); await a.think()
  assert.doesNotMatch(readFileSync(join(a.dir, 'wishes.json'), 'utf8'), /moved|gone|why|found/); for (const p of a.sent) assert(!/gave_up/.test(JSON.stringify(p.tools)) && !/You work on this/.test(wordsOf(p)))
})

test('the stand-in makes a plan only out of the facts, and follows it to its end through the real mind', async t => {
  assert.deepEqual(farMind('Nothing.', () => 0), [])
  const [m] = farMind('You have seen this lie or grow, and you do not remember that you ever had it in your paws: clay.\nYou do not remember that your paws ever tried this: to press.\nYou have seen this, and you do not remember that you ever stood there: the hill.', () => 0)
  assert.deepEqual((m!.input as { steps: string[] }).steps, ['Take some clay', 'Try to press the clay', 'Walk to the hill']); assert.equal(planIn([{ role: 'user', content: 'You work on this: X. The step that is open: Y.' }]), undefined, 'a step that nobody told him is none')
  const dir = join(mkdtempSync(join(tmpdir(), 'ai-far-')), 'life'); t.after(() => rmSync(join(dir, '..'), { recursive: true, force: true }))
  const l = await live({ dir, policy: POLICIES.stayer(), days: 6, seed: 420, life: 1, grow: ['drive', 'matter', 'laws', 'ground'], long: true }), steps = stepsOf(dir)
  assert(l.long >= 1 && l.goals.set >= 1 && l.steps.done >= 2, JSON.stringify([l.long, l.goals, l.steps])); assert.equal(l.steps.set, l.steps.done + l.steps.gone); assert(steps.every(s => !s.usd))
  assert(steps.some(s => s.recalled?.some(r => /^You work on this: .* The step that is open: /.test(r))))
})
