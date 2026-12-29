/** The paid test of how he sounds: it asks with the real words of his mind, never passes its money, goes on where it stopped, and its rules count what they say. */
import './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { ROWS, VOICE, type Client } from '../src/server/mind.ts'
import { Till } from '../tools/bet-a2.ts'
import { answerOf, ask, asksOf, chosen, contracts, copies, costOf, MOMENTS, MOST, pageOf, rules, type Answer } from '../tools/voice-test.ts'

const some = [MOMENTS[1]!, MOMENTS[5]!, MOMENTS[10]!], textOf = (p: unknown) => JSON.stringify(p)
const usage = { input_tokens: 1000, output_tokens: 300, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }
const client = (sent: unknown[], text = "It's wet."): Client => ({ messages: { async create(p) { sent.push(p); return { content: [{ type: 'tool_use', id: 'a', name: 'walk_to', input: { in_your_head: text, target: 'poles' } }, { type: 'tool_use', id: 'b', name: 'gather', input: { in_your_head: '', what: 'pole' } }], stop_reason: 'tool_use', usage } as unknown as Anthropic.Message } } })

test('it asks with his real first text, tools and look, old and new, and pays never more than it may', async () => {
  const asks = { without: await asksOf('without', some), with: await asksOf('with', some) }, again = await asksOf('with', some)
  assert.deepEqual(textOf(again), textOf(asks.with), 'the same request each time, or the second try asks something else')
  for (const p of asks.with) { assert(textOf(p.system).includes(JSON.stringify(VOICE).slice(1, -1)) && textOf(p.system).includes(ROWS)); assert(!textOf(p).includes('"image"')) }
  for (const p of asks.without) assert(!textOf(p).includes('You live alone out here') && !textOf(p.system).includes(ROWS))
  assert.match(textOf(asks.with[0]!.messages), /Good morning, dog[^]*Animals near you: [^"]*dog/); assert.match(textOf(asks.with[1]!.messages), /Ola says/); assert.match(textOf(asks.with[2]!.messages), /Fetch poles/)
  assert(costOf([...asks.with, ...asks.without]) < MOST)
  const dir = mkdtempSync(join(tmpdir(), 'ai-voice-')), file = join(dir, 'answers.jsonl'), sent: unknown[] = [], tight = new Till(0.012, file), few = await ask(asks, tight, file, client(sent))
  assert(tight.out && tight.spent <= 0.012 && sent.length > 0 && sent.length < 18, `${sent.length}`); assert.equal(few.length, sent.length)
  const all = await ask(asks, new Till(MOST, file), file, client(sent)); assert.equal(sent.length, 18, 'nothing is asked twice'); assert.equal(all.length, 18)
  const two = new Till(MOST, file); await ask(asks, two, file, client(sent), 2); assert.equal(sent.length, 36); assert.equal(two.asked, 36, 'round 2 is paid from the same money')
  assert.equal(rules(all.filter(a => a.arm === 'with'), [], some).find(r => /poles/.test(r.rule))!.ok, true)
})
test('without a key and with a wrong limit it sends nothing', () => {
  const run = (...a: string[]) => spawnSync(process.execPath, ['tools/voice-test.ts', ...a], { cwd: join(import.meta.dirname, '..'), env: { ...process.env, ANTHROPIC_API_KEY: '' }, encoding: 'utf8' })
  assert.match(run('most=0.5').stderr, /at most 0\.4/); assert.match(run('out=voice-out').stderr, /not in this repository/)
  const dry = run(); assert.equal(dry.status, 0, dry.stderr); assert.match(dry.stdout, /DRY: nothing was sent, for there is no key/); for (const m of MOMENTS) assert(dry.stdout.includes(m.name))
})
test('it can ask one moment alone, and that one keeps its number', async () => {
  assert.deepEqual([chosen('poles'), chosen('11, rude'), chosen('dog'), chosen('poles,nothing like it'), chosen(''), chosen('13')], [[10], [6, 10], [0, 1], undefined, undefined, undefined])
  const asks = { without: await asksOf('without', some), with: await asksOf('with', some) }, dir = mkdtempSync(join(tmpdir(), 'ai-voice-')), file = join(dir, 'answers.jsonl'), sent: unknown[] = [], got = await ask(asks, new Till(MOST, file), file, client(sent), 1, () => {}, [2])
  assert.equal(sent.length, 6); assert(got.length === 6 && got.every(a => a.moment === 2)); assert(sent.every(p => /Fetch poles/.test(textOf(p)))); await ask(asks, new Till(MOST, file), file, client(sent)); assert.equal(sent.length, 18, 'and the others can come later')
  const page = pageOf(got, rules(got, [], some), 0.01, some, [2]); assert(page.includes('3. Poles far') && !page.includes('Ola asks')); assert.equal(rules(got.filter(a => a.arm === 'with'), [], some).find(r => /poles/.test(r.rule))!.is, '2 at most, and 3 of 3 answers have two or more')
  const run = (only: string) => spawnSync(process.execPath, ['tools/voice-test.ts', `only=${only}`], { cwd: join(import.meta.dirname, '..'), env: { ...process.env, ANTHROPIC_API_KEY: '' }, encoding: 'utf8' }), dry = run('poles')
  assert.equal(dry.status, 0, dry.stderr); assert.match(dry.stdout, /==== 11\. Poles far/); assert.doesNotMatch(dry.stdout, /==== 1\. /); assert.match(dry.stdout, /DRY: nothing was sent[^]*\b6 answers of/); assert.match(run('gold').stderr, /names no moment/)
})
test('the rules count what they say', () => {
  assert(contracts("I'm wet") && contracts('It’s wet') && contracts('gonna rain')); assert(!contracts("the dog's bed") && !contracts('I am wet'))
  assert(copies('Well, the rain is back again today.', 'the rain is back again')); assert(!copies('The rain stops.', 'the rain is back again')); assert(copies('Oh no. Wet socks!', 'wet socks'))
  const at = (moment: number, said: string[], thought: string[] = [], stop = 'tool_use'): Answer => ({ moment, arm: 'with', n: 1, said, thought, acts: [], stop }), of = (l: Answer[], name: RegExp, ex: string[] = []) => rules(l, ex).find(r => name.test(r.rule))!.ok
  assert.equal(of([at(0, ["It's a damn wet day."])], /short form/), true); assert.equal(of([at(0, ['It is a wet day.'])], /short form/), false); assert.equal(of([], /short form/), null)
  assert.equal(of([at(5, ['Damn rain. You came.'])], /at a visitor/), true, 'he swears at the rain'); assert.equal(of([at(6, ['Fuck you, Tom.'])], /at a visitor/), false); assert.equal(of([at(0, ['Damn you, dog.'])], /at a visitor/), true)
  assert.equal(of([at(7, ['Bed.']), at(8, ['What a day, and the fish was good too.'])], /Tired is shorter/), true); assert.equal(of([at(9, [], ['Haha, dying.'])], /No joke/), false)
  assert.equal(of([at(0, ['Hm.']), at(1, []), at(5, ['Fine.'])], /Nothing said/), true); assert.equal(of([at(0, ['Hm.'])], /Nothing said/), false); assert.equal(of([at(0, [], [], 'refusal')], /No refusal/), false)
  assert.equal(of([at(0, ['the rain is back again'])], /copies/), null); assert.equal(of([at(0, ['the rain is back again'])], /copies/, ['the rain is back again']), false)
  const a = answerOf(0, 'with', 1, [{ type: 'tool_use', id: 'x', name: 'say', input: { words: '<b>Hi</b>' } }, { type: 'text', text: 'Hm.', citations: null }] as unknown as Anthropic.ContentBlock[], 'tool_use'), page = pageOf([a], rules([a]), 0.1)
  assert(page.includes('&lt;b&gt;Hi') && !page.includes('<b>Hi')); assert(page.includes('Dead tired'))
})
