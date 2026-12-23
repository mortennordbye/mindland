import './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { Purse } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { ALL_TOOLS, Mind, type Client } from '../src/server/mind.ts'
import { Will } from '../src/server/will.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, MINUTE, timeWords, until } from '../src/shared/clock.ts'
import { inside } from '../src/shared/senses.ts'

const call = (name: string, input: object) => ({ type: 'tool_use', id: name, name, input })

test('an act has a place for his thought first, and what he says or keeps has none', () => {
  const of = (name: string) => ALL_TOOLS.find(t => t.name === name)!.input_schema
  assert.deepEqual([Object.keys(of('walk_to').properties as object), of('walk_to').required], [['in_your_head', 'target'], ['in_your_head', 'target']])
  assert.deepEqual(of('say').required, ['words'])
})
test('he has no clock: each time of the day is told in words', () => {
  for (let i = 0; i < 24 * 60; i += 10) assert.match(timeWords(i * MINUTE + 500 * HOUR), /^[a-z ]+$/)
})

/** A life at an hour of the day. */
function life(t: TestContext, hour: number) {
  const at = until(hour, Date.UTC(2027, 3, 1)) + Date.UTC(2027, 3, 1), world = new World(mkdtempSync(join(tmpdir(), 'ai-thought-')), () => at); t.after(() => world.stop())
  world.state.born = at - 3 * DAY
  return { world, at, s: world.state }
}
const slept = (hour: number, awake: number, t: TestContext) => { const { world, at, s } = life(t, hour); s.woke = at - awake * HOUR; world.sleep(); const a = s.activity as { start: number; until: number }; return (a.until - a.start) / HOUR }

test('at night he sleeps until the morning, and in the day he takes a nap', t => {
  for (const [hour, awake] of [[22, 15], [22, 5], [1, 4], [3, 6]] as const) assert(Math.abs(slept(hour, awake, t) - ((6.5 - hour + 24) % 24)) < 1.6, `${hour}: ${slept(hour, awake, t)}`)
  assert(slept(13, 6, t) < 4)
})

test('a full belly is told, and "You feel good" is not said to a body in need', t => {
  const { world, s } = life(t, 11)
  Object.assign(s.body, { food: 95, warm: 80, health: 100, calm: 80, company: 80, purpose: 80 }); Object.assign(s, { woke: s.born + 3 * DAY - 2 * HOUR, drank: world.now(), relieved: world.now(), washed: world.now() }); s.fun = { at: world.now(), level: 80 }; s.mood = { at: world.now(), level: 70 }
  assert.match(world.describe(), /Your belly is full\..*You feel /)
  s.body.food = 10; assert.doesNotMatch(world.describe(), /You feel (good|happy|calm)|belly is full/)
})

test('stress, boredom and loneliness are felt in the body, stay with him, and end with a relief that is told once', () => {
  const n = { calm: 20, company: 5, fun: 20, purpose: 20 }, a = inside(n, 0, [], 1), b = inside(n, 0, a.low, 2)
  assert.deepEqual(a.low, ['calm', 'company', 'fun', 'purpose']); a.lines.forEach((l, i) => assert.notEqual(l, b.lines[i]))
  const over = inside({ calm: 80, company: 80, fun: 80, purpose: 80 }, 0, b.low, 3); assert.equal(over.lines.length, 4); assert.deepEqual(over.low, [])
  assert.deepEqual(inside({ calm: 80, company: 80, fun: 80, purpose: 80 }, 0, [], 3).lines, [])
  for (let h = 0; h < 6; h++) for (const v of [5, 20]) for (const l of inside({ calm: v, company: v, fun: v, purpose: v }, 0, [], h).lines) assert.doesNotMatch(l, /\d|\bshould\b|could|need to|must|try/)
})

test('an act that did not work ends no plan of his and is nothing that he was with', async t => {
  const { world, at } = life(t, 11), dir = mkdtempSync(join(tmpdir(), 'ai-thought-')), memory = new Memory(dir), sent: string[] = []
  const replies = [[{ type: 'text', text: 'I will draw the great tree one day.' }], [call('draw', { title: 'the great tree', lines: 'no' })], [call('look_at_drawing', { number: 7 })]]
  const client = { messages: { create: async (p: unknown) => { sent.push(JSON.stringify(p)); const content = replies.shift() ?? [{ type: 'text', text: '...' }]; return { content, stop_reason: content.some(b => b.type === 'tool_use') ? 'tool_use' : 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } } } } } as unknown as Client
  const mind = new Mind({ world, client, purse: new Purse(dir, 1, () => at), see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 0, memory, journal: new Journal(dir) })
  for (let i = 0; i < 3; i++) await mind.think()
  assert(memory.will.begun.some(b => /draw the great tree/.test(b.text)))
  const w = new Will(mkdtempSync(join(tmpdir(), 'ai-thought-')))
  w.after([], ['I will draw the pool one day.'], '', at)
  w.after([{ name: 'draw', input: { title: 'pool' }, ok: true, done: false }], [], '', at); assert.equal(w.begun.length, 1)
  w.after([{ name: 'draw', input: { title: 'pool' }, ok: true }], [], '', at); assert.equal(w.begun.length, 0)
})
