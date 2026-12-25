/** The second paid test of Grow, lived with stand-ins: the money limit, the file of answers, and the same start for both lives. */
import './home.ts'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import Anthropic from '@anthropic-ai/sdk'
import { worst } from '../src/server/cost.ts'
import type { Client } from '../src/server/mind.ts'
import { setGrow } from '../src/shared/grow.ts'
import { ARMS, luck, prepare, rowOf, run, sure, tell, Till, top, weighed, type Row } from '../tools/bet-a2.ts'
import { chanceOf, live } from '../tools/grow-lives.ts'
import { planning, POLICIES } from '../tools/minds.ts'

const FAR = 'claude-sonnet-5-6', folder = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-bet-')); t.after(() => { setGrow([]); rmSync(d, { recursive: true, force: true }) }); return d }
const ask = (chars = 4000, model = 'claude-haiku-5-5') => ({ model, max_tokens: 1000, system: 'x'.repeat(chars), messages: [{ role: 'user', content: 'Hm.' }] }) as Anthropic.MessageCreateParamsNonStreaming
const answer = (out: number, input = 0) => ({ content: [{ type: 'text', text: 'Hm.' }], stop_reason: 'end_turn', usage: { input_tokens: input, output_tokens: out, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null } }) as unknown as Anthropic.Message
/** A saved test life of some days. */
async function saved(dir: string, days: number): Promise<string> {
  const from = join(dir, 'saved'), log = console.error; console.error = () => {}
  try { await live({ dir: from, policy: POLICIES.walker(), days, seed: 420, life: 1, grow: [] }) } finally { console.error = log }
  const w = JSON.parse(readFileSync(join(from, 'world.json'), 'utf8')) as { born: number; time?: number }, end = readFileSync(join(from, 'journal.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => (JSON.parse(l) as { at: number }).at).reduce((a, b) => Math.max(a, b))
  writeFileSync(join(from, 'trial.json'), JSON.stringify({ start: w.born, now: end, days, dollars: 1, gap: 240, model: 'claude-haiku-5-5', spent: 0, seconds: 0, failed: 0, visits: [], said: [] }))
  return from
}

test('no request goes out when its dearest answer could pass the limit, not even with a request on its way, and each answer is in the file at once', async t => {
  const file = join(folder(t), 'answers.jsonl'), p = ask(), most = 5.5 * top(p), till = new Till(most, file); let real = 0
  assert(top(p) > worst(p), 'dearer than what the life itself counts with'); assert(top({ ...p, cache_control: { type: 'ephemeral', ttl: '1h' } }) > top(p))
  const c = till.client({ messages: { create: async () => { real++; const lines = existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').length : 0; assert.equal(lines, real - 1); return answer(1000, 4000) } } }, { pair: 1, arm: 'with' })
  let n = 0; for (; n < 50; n++) try { await c.messages.create(p) } catch { break }
  assert(n >= 4 && till.spent <= most && till.out, `${n}`); assert.equal(real, n); await assert.rejects(c.messages.create(ask(1)), /could go over/, 'after that nothing goes out')
  const again = new Till(most, file); assert.deepEqual([again.asked, +again.spent.toFixed(9)], [n, +till.spent.toFixed(9)], 'a new start knows what was spent')
  const two = new Till(1.5 * top(p), join(folder(t), 'b.jsonl')), slow = two.client({ messages: { create: async () => { await new Promise(r => setTimeout(r, 20)); return answer(1) } } }, { pair: 1, arm: 'with' }), both = await Promise.allSettled([slow.messages.create(p), slow.messages.create(p)])
  assert.deepEqual(both.map(b => b.status), ['fulfilled', 'rejected'])
  writeFileSync(file, '{"usd":0.1}\n{"us'); assert.throws(() => new Till(1, file), /nobody knows what was spent/)
})

test('a lost request counts as the dearest one, and an answer that is a fault costs nothing', async t => {
  const p = ask(), till = new Till(1, join(folder(t), 'a.jsonl')), bad = (e: Error) => till.client({ messages: { create: async () => { throw e } } }, { pair: 1, arm: 'with' }).messages.create(p)
  await assert.rejects(bad(new Anthropic.APIConnectionTimeoutError())); assert.equal(till.spent, top(p))
  await assert.rejects(bad(new Anthropic.APIError(529, undefined, 'busy', undefined))); assert.equal(+till.spent.toFixed(12), +top(p).toFixed(12)); assert.deepEqual([till.asked, till.lost], [2, 2])
})

test('both lives begin as the same copy, only one of them has the long thought, and the saved life stays as it was', { timeout: 120_000 }, async t => {
  const dir = folder(t), from = await saved(dir, 2), print = () => readdirSync(from, { withFileTypes: true }).filter(f => f.isFile()).map(f => [f.name, readFileSync(join(from, f.name), 'utf8')]).sort(), before = print(), out = join(dir, 'bet'), said: string[] = []
  const start = join(out, 'pair1', 'start'), log = console.error; console.error = () => {}; t.after(() => { console.error = log })
  const r = await prepare(from, start, 7); assert(r.days >= 3); assert.deepEqual(print(), before); assert(!existsSync(join(start, 'talk.json'))); assert(existsSync(join(start, 'drive.json')))
  const world = JSON.parse(readFileSync(join(start, 'world.json'), 'utf8')); world.fun = { ...world.fun, level: 16 }; writeFileSync(join(start, 'world.json'), JSON.stringify(world)) // so that he is bored for sure
  const d = JSON.parse(readFileSync(join(start, 'drive.json'), 'utf8')); d.used = {}; writeFileSync(join(start, 'drive.json'), JSON.stringify(d))
  const dice = chanceOf(4), plan = { from: [from], out, pairs: 1, days: 1, seed: 1 }, till = new Till(Infinity, join(out, 'answers.jsonl'))
  const standIn = (w: import('../src/server/world.ts').World) => weighed(planning(() => w, POLICIES.stayer(), dice, FAR)), see = async () => Buffer.from('x')
  const rows = await run(plan, till, standIn, { see, print: l => said.push(l) })
  assert.deepEqual(rows.map(r => `${r.arm} ${r.day}`).sort(), ['with 0', 'with 1', 'without 0', 'without 1']); const [a, b] = ARMS.map(arm => rows.find(r => r.arm === arm && r.day === 1)!) as [Row, Row]
  assert.equal(a.long, 0); assert(b.long >= 1 && b.plans >= 1 && b.fresh >= 1, JSON.stringify(b)); assert(a.usd > 0.02 && a.usd < 0.2 && b.usd > 0.02, `${a.usd} ${b.usd}`)
  const lines = readFileSync(join(out, 'answers.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as { arm: string; kind: string }); assert(!lines.some(l => l.arm === 'without' && l.kind === 'long')); assert.equal(lines.length, till.asked)
  assert.equal((await run(plan, till, () => { throw new Error('not again') }, { see })).length, 4, 'what is done is not done again')
  const more = await run({ ...plan, days: 2 }, till, standIn, { see }); assert.equal(more.length, 6); assert.deepEqual(rowOf(join(out, 'pair1', 'with'), 1, 'with', 2, JSON.parse(readFileSync(join(start, 'trial.json'), 'utf8')).now + 8 * 3_600_000, more.at(-1)!.usd).tries, more.find(r => r.arm === 'with' && r.day === 2)!.tries)
  const poor = new Till(till.spent + 0.01, join(out, 'answers.jsonl')); await run({ ...plan, days: 3 }, poor, standIn, { see }); assert(poor.out && poor.spent <= poor.most); assert.equal(readFileSync(join(out, 'days.jsonl'), 'utf8').trim().split('\n').length, 6, 'a part of a day is not counted')
  const days = join(out, 'days.jsonl'), broken = new Till(Infinity, join(out, 'answers.jsonl')), had = readFileSync(days, 'utf8')
  await assert.rejects(run({ ...plan, days: 4 }, broken, () => ({ messages: { create: async () => { throw new Anthropic.APIError(500, undefined, 'down', undefined) } } }), { see }), /stopped: Four/); assert(broken.lost < 9); assert.equal(readFileSync(days, 'utf8'), had, 'the whole days stay')
  writeFileSync(days, had.trim().split('\n').map(l => JSON.parse(l) as Row).filter(r => !(r.arm === 'without' && r.day === 2)).map(r => JSON.stringify({ ...r, died: r.arm === 'with' && r.day === 2 }) + '\n').join(''))
  assert.deepEqual((await run({ ...plan, days: 4 }, new Till(Infinity, join(out, 'answers.jsonl')), standIn, { see })).map(r => `${r.arm} ${r.day}`).sort(), ['with 0', 'with 1', 'with 2', 'without 0', 'without 1', 'without 2'], 'after a death the other one ends the day, and no more')
})

test('the table counts only days that both lives have, and does not say more than so few pairs can', () => {
  const row = (pair: number, arm: Row['arm'], day: number, fresh: number, o: Partial<Row> = {}): Row => ({ pair, arm, day, fresh, tries: fresh, kinds: 0, ground: 0, things: ['bed'], plans: 0, done: 0, gone: 0, long: 0, mood: 50, fun: 50, died: false, usd: 0.06, ...o })
  const pair = (k: number, up: number) => [row(k, 'without', 0, 0), row(k, 'with', 0, 0), row(k, 'without', 1, 1), row(k, 'with', 1, 1 + up, { things: ['bed', 'chair'] }), row(k, 'without', 2, 1), row(k, 'with', 2, 1 + up), row(k, 'with', 3, 90)]
  assert.match(tell([...pair(1, 2)]), /^tries of something new +1\.00 +3\.00 +2\.00; 2\.00$/m); assert.match(tell(pair(1, 2)), /things finished +0\.00 +0\.50/); assert.match(tell(pair(1, 2)), /a story and no answer/)
  assert.match(tell([...pair(1, 2), ...pair(2, 4)]), /2\.00, 4\.00; 3\.00 \(-9\.71 to 15\.71\)/); assert.equal(luck([1, 2, 3]), 0.25); assert.equal(luck([0, 0]), 1); assert.equal(luck(Array(10).fill(1)), 2 / 1024); assert.match(sure([1, 2]), /50 of 100.*no answer/); assert.match(sure([1, 2, 1, 3, 2, 1]), /3 of 100.*an answer for these starts/); assert.match(sure([1, -2, 1]), /no answer/); assert.match(tell([]), /No pair/)
  const dead = [row(1, 'without', 0, 0), row(1, 'with', 0, 0), row(1, 'without', 1, 1), row(1, 'with', 1, 5, { died: true }), row(1, 'without', 2, 90)]; assert.match(tell(dead), /deaths \(in all\) +0\.00 +1\.00/); assert.match(tell(dead), /something new +1\.00 +5\.00/, 'counted up to the day of the death')
})

test('without most= nothing can be sent, and the real life and a folder in this repository are refused', t => {
  const dir = folder(t), y = folder(t), cmd = (...a: string[]) => { const r = spawnSync(process.execPath, [join(import.meta.dirname, '..', 'tools', 'bet-a2.ts'), ...a], { env: { PATH: process.env.PATH }, encoding: 'utf8' }); return [r.status, r.stderr + r.stdout] as const }
  assert.match(cmd()[1], /Without most= it sends nothing/); assert.match(cmd(`from=${y}`, `out=${dir}/x`)[1], /No trial lives/); assert.equal(existsSync(join(dir, 'x')), false)
  writeFileSync(join(y, 'trial.json'), '{}')
  assert.match(cmd(`from=${y}`, `out=${dir}/x`, 'most=1')[1], /There is no key/); assert.match(cmd(`from=${y}`, `out=${import.meta.dirname}/x`)[1], /not in this repository/); assert.match(cmd(`from=${y}`, `out=${dir}/x`, 'most=no')[1], /There is no key|above 0/); assert.equal(existsSync(join(dir, 'x')), false)
})
