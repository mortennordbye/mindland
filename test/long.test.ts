/** The parts of his life together: what one part does when another one had a bad time. */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { Purse } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind } from '../src/server/mind.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { Virtual } from '../tools/virtual.ts'
import './home.ts' // always the same land

const T0 = Date.UTC(2027, 0, 1) + 9 * HOUR
const usage = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null }

/** He lives with a mind that only dreams. clock.wrong: how far the clock of the computer is ahead. */
function life(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'ai-long-')), clock = new Virtual(T0), wrong = { by: 0 }, w = new World(dir, () => clock.now() + wrong.by, clock), memory = new Memory(dir), journal = new Journal(dir), sent: string[] = []
  const client = { messages: { create: async (p: Anthropic.MessageCreateParams) => { sent.push(JSON.stringify(p.messages)); return { content: [{ type: 'text', text: '{"dream":"A white boat","stays":[],"i_am":"","wishes":[]}' }], stop_reason: 'end_turn', usage } } } }
  const mind = new Mind({ world: w, client: client as never, purse: new Purse(dir, 1, clock.now), see: async () => Buffer.alloc(0), model: 'claude-haiku-5-5', gap: 120_000, memory, journal })
  w.pauses = true; t.after(() => w.stop())
  const night = async () => { w.canAct(); w.state.woke = w.now() - 16 * HOUR; Object.assign(w.state.body, { food: 80, water: 80, warm: 80 }); w.sleep(); const { until } = w.state.activity as { until: number }; await clock.run(clock.now() + until - w.now() + HOUR); memory.sort(w.state.events, w.state.slept, w.now()) }
  return { w, clock, wrong, memory, mind, sent, night }
}

test('many voices in one night do not take the day from him', async t => {
  const { w, clock, memory } = life(t)
  await clock.run(T0 + 12 * HOUR)
  memory.keep({ at: w.now(), text: 'Built the fence', kind: 'happened', place: '', feeling: '', mood: 60, strength: 0.7, held: true })
  w.state.woke = w.now() - 16 * HOUR; w.sleep(); const { start, until } = w.state.activity as { start: number; until: number }
  await clock.run(clock.now() + HOUR)
  for (let i = 0; i < 250; i++) w.changed(`Ann said: "Wake up ${i}"`)
  await clock.run(clock.now() + until - start)
  memory.sort(w.state.events, w.state.slept, w.now())
  assert.equal(memory.last?.start, start); assert(!memory.moments.find(m => m.text === 'Built the fence')!.held)
  assert(w.state.events.length <= 200)
})

test('the clock was days ahead and is right again: what he remembers goes back with him, and he dreams again', async t => {
  const { w, clock, wrong, memory, sent, night } = life(t)
  await clock.run(T0 + 13 * HOUR); await night(); assert.equal(sent.length, 1)
  wrong.by = 9 * DAY; await clock.run(clock.now() + 14 * HOUR)
  memory.keep({ at: w.now(), text: 'Saw a heron', kind: 'happened', place: '', feeling: '', mood: 60, strength: 0.7, held: true }); memory.wishes.add('A roof', '', w.now(), w.state.born)
  await night(); assert.equal(sent.length, 2)
  wrong.by = 0; await clock.run(clock.now() + 14 * HOUR)
  assert(w.now() < T0 + 6 * DAY)
  for (const at of [memory.dreamed, memory.last!.end, ...memory.dreams.map(d => d.at), ...memory.moments.map(m => m.at), ...memory.wishes.open.map(o => o.at)]) assert(at <= w.now())
  await night(); assert.equal(sent.length, 3)
})
