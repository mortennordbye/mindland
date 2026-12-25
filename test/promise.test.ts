/** What he tells somebody that he will do comes back to him until it is done, and his mat comes under his roof. */
import { shelter, spot, thing } from './home.ts' // first: always the same land
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { Purse } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind, type Client } from '../src/server/mind.ts'
import { Will } from '../src/server/will.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { setGrow, type Grow } from '../src/shared/grow.ts'
import { homeAt } from '../src/shared/made.ts'
import { allSeen } from '../src/shared/seen.ts'
import { Virtual } from '../tools/virtual.ts'

const DAY0 = Date.UTC(2027, 3, 1), T0 = DAY0 + until(9, DAY0), VOICE = 'Hey why are you lying on the ground you have a mat at the river move it under your shelter. you need to have a good place to sleep'
const SAID = 'Ann, I hear you. I was not sleeping by the river, I only woke up here. I will carry my mat under the shelter. I do not know this mushroom yet, so I will not eat it.'
let ids = 0
const call = (name: string, input: object = {}) => ({ type: 'tool_use', id: `${name}${ids++}`, name, input }), say = (words: string) => call('say', { words })

/** He has a shelter, and his mat of long grass lies some way off. */
function life(t: TestContext, grow: Grow[] = ['drive'], away = 21) {
  const log = console.error; console.error = () => {}; setGrow(grow)
  const dir = mkdtempSync(join(tmpdir(), 'ai-promise-')), clock = new Virtual(T0), world = new World(dir, clock.now, clock), memory = new Memory(dir), journal = new Journal(dir), s = world.state, sent: Anthropic.MessageCreateParamsNonStreaming[] = []
  t.after(() => { world.stop(); console.error = log; setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  let reply: object[] = []
  const client: Client = { messages: { async create(p) { sent.push(structuredClone(p)); return { content: reply.length ? reply : [{ type: 'text', text: 'Hm.' }], usage: { input_tokens: 100, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null }, stop_reason: reply.some(b => 'name' in b) ? 'tool_use' : 'end_turn' } as unknown as Anthropic.Message } } }
  world.mortal = false; Object.assign(s, { born: T0 - 10 * DAY, woke: T0 - HOUR, seen: allSeen(), events: [], items: [], heaps: [] })
  const h = shelter(world); let at = spot(h.x + away - spot(0, 0)[0], 0); for (let a = 0; a < 6.3; a += 0.3) { const [x0, z0] = spot(0, 0), p = spot(h.x + Math.cos(a) * away - x0, h.z + Math.sin(a) * away - z0), d = Math.hypot(p[0] - h.x, p[1] - h.z); if (Math.abs(d - away) < 2) { at = p; break } }
  const mat = thing(world, 'bed of leaves', { x: at[0], z: at[1], turn: 0 }, { name: 'mat of long grass', mix: { soft: { of: 'grass', has: 12, need: 12 } } as never }), mind = new Mind({ world, client, purse: new Purse(dir, 1, clock.now), see: async () => Buffer.from('x'), name: 'Test', model: 'claude-haiku-5-5', gap: 0, memory, journal })
  Object.assign(s, { x: h.x, z: h.z })
  const well = () => { const s = world.state; Object.assign(s.body, { at: clock.now(), food: 90, water: 90, warm: 80, health: 100, calm: 80, company: 80, purpose: 80, sick: 0, fear: 0 }); Object.assign(s, { waits: null, drank: clock.now(), relieved: clock.now(), washed: clock.now(), fun: { at: clock.now(), level: 80 } }) }
  /** One thought. It gives what he was told before it and what came of his acts. */
  const think = async (...acts: object[]) => {
    well(); reply = acts; let done = false, bad: unknown; mind.think().catch(e => { bad = e }).finally(() => { done = true }); await clock.run(clock.now() + 12 * HOUR, () => done); if (bad) throw bad
    return { told: [sent.at(-1)!.messages.at(-1)!.content].flat().filter(b => typeof b !== 'string').flatMap(b => (b.type === 'text' ? [b.text] : [])).join('\n'), out: journal.steps.findLast(o => o.kind === 'thought')!.did!.map(d => d.result) }
  }
  return { dir, clock, world, get s() { return world.state }, h, mat, memory, mind, think, my: () => world.state.built.find(b => b.id === mat.id)!, go: (hours: number) => clock.run(clock.now() + hours * HOUR) }
}
const TOLD = /Ann.*"I will carry my mat under the shelter\."/

test('the whole moment: a voice, his answer, his walk without the mat, the promise that comes back, the mat under the roof, and silence', async t => {
  const l = life(t), { world, think } = l
  world.hear(VOICE, 'Ann'); await think(say(SAID), call('walk_to', { target: 'shelter' }))
  assert.deepEqual(l.memory.will.begun.map(b => [b.text, b.to]), [['I will carry my mat under the shelter.', 'Ann']])
  const next = (await think(call('look_at', { target: 'sky' }))).told; assert.match(next, /You told Ann: "I will carry my mat under the shelter\." Your mat of long grass lies outside, some way off\./)
  assert.doesNotMatch((await think()).told, TOLD, 'not in each thought'); await l.go(1.1); const again = (await think()).told; assert.match(again, TOLD); assert.doesNotMatch(again, /You told Ann/, 'in other words')
  // He goes for it. While he has it in his paws, it is not done.
  const { out } = await think(call('walk_to', { target: 'my mat' }), call('pick_up', { thing: 'my mat' })); assert.match(out[0]!, /^You walked to/); assert.match(out[1]!, /^You rolled up the mat of long grass/); assert.equal(l.memory.will.begun.length, 1)
  const put = await think(call('walk_to', { target: 'shelter' }), call('put_down')); assert.match(put.out[1]!, /^The mat of long grass lies in your shelter now\.$/); assert(homeAt(world.state.built, l.my().x, l.my().z))
  assert.match((await think()).told, /You did what you told Ann\./)
  for (let i = 0; i < 6; i++) { await l.go(1.5); assert.doesNotMatch((await think()).told, /Ann/) }
  assert.equal(l.memory.will.begun.length, 0)
  // And he lies on it in that night.
  await l.clock.run(DAY0 + until(22, DAY0)); await think(call('walk_to', { target: 'shelter' }), call('sleep')); assert(Math.hypot(l.s.x - l.my().x, l.s.z - l.my().z) < 1.3)
})

test('it comes at most four times, after a sleep too, waits while a need hurts, and ends after two days or when he says otherwise', t => {
  const l = life(t), s = l.s, dir = mkdtempSync(join(tmpdir(), 'ai-will-')); t.after(() => rmSync(dir, { recursive: true, force: true }))
  const w = new Will(dir), done = [{ name: 'say', input: { words: SAID }, ok: true }], says: string[] = [], tell = (now: number, may = (_: string) => true) => { const o = w.promised(s, now, may); if (o) { says.push(o.text); o.came() } return o?.text }
  w.after(done, [SAID], 'shelter', T0, ['Ann']); assert.equal(tell(T0, () => false), undefined); assert(tell(T0)); assert.equal(tell(T0 + 0.5 * HOUR), undefined); assert(tell(T0 + 1.1 * HOUR)); assert.equal(tell(T0 + 3 * HOUR), undefined)
  s.woke = T0 + 4 * HOUR; assert(tell(T0 + 4 * HOUR), 'after a sleep'); assert(tell(T0 + 20 * HOUR)); s.woke = T0 + 24 * HOUR; assert.equal(tell(T0 + 24 * HOUR), undefined, 'four times are enough')
  assert.equal(new Set(says.map(x => x.replace(/ Your mat.*/, ''))).size, 4); for (const x of says) { assert.match(x, TOLD); assert.doesNotMatch(x, /\b(should|must|need to|try|remember)\b|\d/) }
  const fresh = (words: string[], ...then: string[]) => { rmSync(join(dir, 'will.json'), { force: true }); const w = new Will(dir); w.after([{ name: 'say', input: { words: words[0] }, ok: true }], words, '', T0, ['Ann']); for (const x of then) w.after([], [x], '', T0 + HOUR); return w }
  assert.equal(fresh([SAID]).promised(s, T0 + 2.1 * DAY, () => true), undefined)
  for (const no of ['I will not carry my mat today, it is too wet.', 'I will leave my mat at the river.', 'I do not want to carry the mat now.']) assert.equal(fresh([SAID], no).begun.length, 0, no)
  for (const on of ['I will not forget my mat.', 'I will not leave my mat outside.', 'I do not see my mat from here.']) assert.equal(fresh([SAID], on).begun.length, 1, on)
})

test('a deed with the thing is what does it, and what is no plan is not kept', t => {
  const l = life(t), dir = mkdtempSync(join(tmpdir(), 'ai-will-')); t.after(() => rmSync(dir, { recursive: true, force: true }))
  const keeps = (text: string, acts: { name: string; input?: object; result?: string }[] = [], to: string | undefined = 'Ann') => { rmSync(join(dir, 'will.json'), { force: true }); const w = new Will(dir); w.after(to === undefined ? [] : [{ name: 'say', input: { words: text }, ok: true }], [text], '', T0, to === undefined ? undefined : [to]); if (acts.length) w.after(acts.map(a => ({ ok: true, input: {}, ...a })) as never, [], 'shelter', T0 + 1); return w.begun.filter(b => !b.done).length }
  for (const no of ['I will not chase it any more.', 'I will never eat this one again.', 'I will not taste it unless I know it.', 'I hope it fills me for the night.', "I won't go to the lake today."]) for (const to of ['Ann', undefined]) assert.equal(keeps(no, [], to), 0, no)
  const mat = 'I will carry my mat under the shelter.'
  assert.equal(keeps(mat, [{ name: 'walk_to', input: { target: 'shelter' } }, { name: 'walk_to', input: { target: 'my mat' } }]), 1); assert.equal(keeps(mat, [{ name: 'pick_up', input: { thing: 'mat' } }]), 1); assert.equal(keeps(mat, [{ name: 'put_down', input: { what: 'sticks' }, result: '3 sticks lie on the ground beside you now.' }]), 1)
  assert.equal(keeps(mat, [{ name: 'put_down', result: 'The mat of long grass lies in your shelter now.' }]), 0); assert.equal(keeps(mat, [{ name: 'put_down', result: 'The mat of long grass lies there now.' }]), 1, 'not where he said')
  assert.equal(keeps('I will go to the great tree this evening.', [{ name: 'walk_to', input: { target: 'great tree' } }]), 0); assert.equal(keeps('I will go to the great tree this evening.', [{ name: 'walk_to', input: { target: 'pool' } }]), 1)
  assert.equal(keeps('I will pick up the red cap for you.', [{ name: 'pick_up', input: { thing: 'red cap' } }]), 0); assert.equal(keeps('I will gather some sticks for the fire.', [{ name: 'gather', input: { what: 'berries' } }]), 1); assert.equal(keeps('I will gather some sticks for the fire.', [{ name: 'gather', input: { what: '3 sticks' } }]), 0)
  assert.equal(keeps('I will go to the stream and fetch my mat.', [{ name: 'walk_to', input: { target: 'stream' } }]), 1); assert(l)
})

test('old lives read as before, a failed answer uses nothing up, and a promise is on the disk with its name', async t => {
  const l = life(t), f = join(l.dir, 'will.json'); writeFileSync(f, JSON.stringify({ begun: [{ at: T0 - HOUR, text: 'I will draw the pool one day.', met: T0 - HOUR, back: 0 }], looked: [], told: {}, quiet: 0, dull: 0, times: 0, still: { place: '', since: 0 }, last: '' }))
  const w = new Will(l.dir); assert.equal(w.begun.length, 1); assert.equal(w.promised(l.s, T0, () => true), undefined)
  w.after([{ name: 'say', input: { words: SAID }, ok: true }], [SAID], '', T0, ['Ann']); assert.match(readFileSync(f, 'utf8'), /"to":"Ann"/)
  const o = w.promised(l.s, T0, () => true)!; assert.equal(w.promised(l.s, T0, () => true)!.text, o.text); o.came(); assert.equal(w.promised(l.s, T0, () => true), undefined); assert.equal(new Will(l.dir).begun.at(-1)!.back, 1)
})

test('8: with his words he puts the stone down, takes the mat, and lays it down under his roof', async t => {
  for (const name of ['mat', 'my mat', 'mat of long grass', 'the grass mat', 'my sleeping mat']) {
    const l = life(t); l.s.items = [{ id: 'stone', name: 'smooth stone', x: l.s.x, z: l.s.z, mine: true }] as never; l.s.holding = 'stone'
    const a = await l.think(call('walk_to', { target: name }), call('pick_up', { thing: name })); assert.match(a.out[0]!, /^You walked to /, name); assert(Math.hypot(l.s.x - l.my().x, l.s.z - l.my().z) < 2.5)
    assert.equal(a.out[1], 'You hold the smooth stone already. One paw does not hold the mat of long grass too.')
    const b = await l.think(call('put_down', { what: 'smooth stone' }), call('pick_up', { thing: name })); assert.deepEqual(b.out, ['You put down the smooth stone.', 'You rolled up the mat of long grass, and you hold it now.'])
    const c = await l.think(call('walk_to', { target: 'shelter' }), call('put_down', { what: name, on: 'ground under the shelter' })); assert.equal(c.out[1], 'The mat of long grass lies in your shelter now.', name)
    l.world.stop()
  }
})
