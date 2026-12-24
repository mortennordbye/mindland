/** How often he thinks: more while somebody looks in, and less when nobody does. */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { Purse } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind } from '../src/server/mind.ts'
import { World } from '../src/server/world.ts'
import { HOUR } from '../src/shared/clock.ts'
import { STARTLED } from '../src/shared/state.ts'
import { Virtual } from '../tools/virtual.ts'
import './home.ts' // always the same land

const usage = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null }

test('he thinks more often while somebody looks in, at once when they come, and he is not told', async t => {
  const at = Date.UTC(2027, 0, 1) + 9 * HOUR, clock = new Virtual(at), dir = mkdtempSync(join(tmpdir(), 'ai-pace-')), w = new World(dir, clock.now, clock), thoughts: number[] = [], sent: string[] = [], stop = new AbortController()
  t.after(() => w.stop())
  Object.assign(w.state, { woke: at, events: [{ at, text: 'Walked to the lake' }] })
  const create = async (p: Anthropic.MessageCreateParams) => { thoughts.push(clock.now()); sent.push(JSON.stringify(p.messages)); return { content: [{ type: 'tool_use', id: `t${thoughts.length}`, name: 'feel', input: { feeling: 'calm', why: 'the water' } }], stop_reason: 'tool_use', usage } as unknown as Anthropic.Message }
  const mind = new Mind({ world: w, client: { messages: { create } }, purse: new Purse(dir, 1, clock.now), memory: new Memory(dir), journal: new Journal(dir), see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 120_000, near: 45_000 })
  const life = mind.live(stop.signal), count = async (ms: number) => { const n = thoughts.length; await clock.run(clock.now() + ms); return thoughts.length - n }
  await count(1000)
  const alone = await count(20 * 60_000); assert(alone >= 8 && alone <= 11, `alone: ${alone}`)
  await clock.run(thoughts.at(-1)! + 60_000); const before = thoughts.length
  w.watch(true); await clock.run(clock.now() + 2000); assert.equal(thoughts.length, before + 1, 'he does not stand still when somebody comes')
  const seen = await count(20 * 60_000); assert(seen >= 22 && seen <= 28, `seen: ${seen}`)
  w.watch(false); await count(1000); const again = await count(20 * 60_000); assert(again >= 8 && again <= 11, `alone again: ${again}`)
  assert.doesNotMatch(sent.join(), /window|watch|looks in/i)
  stop.abort(); void life
})

test('when no sleep comes he hears only that, and it does not count as a sleep', async t => {
  const at = Date.UTC(2027, 0, 1) + 22 * HOUR, clock = new Virtual(at), dir = mkdtempSync(join(tmpdir(), 'ai-awake-')), w = new World(dir, clock.now, clock), journal = new Journal(dir)
  t.after(() => w.stop())
  Object.assign(w.state, { woke: at, events: [{ at, text: STARTLED }] })
  const create = async () => ({ content: [{ type: 'tool_use', id: 'a', name: 'sleep', input: {} }], stop_reason: 'tool_use', usage }) as unknown as Anthropic.Message
  const mind = new Mind({ world: w, client: { messages: { create } }, purse: new Purse(dir, 1, clock.now), memory: new Memory(dir), journal, see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 0 })
  const thought = mind.think(); await clock.run(clock.now() + HOUR); await thought
  const did = journal.steps.find(s => s.kind === 'thought')!.did![0]!
  assert.equal(did.result, 'You lie still with closed eyes, but no sleep comes. You are wide awake.'); assert.equal(did.ok, false)
  assert.equal(w.state.activity.kind, 'idle'); assert(!w.state.events.some(e => /^(Fell|Went to sleep)/.test(e.text)))
})
