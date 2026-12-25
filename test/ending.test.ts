/** The program is stopped while he thinks or dreams: a real process, the real client, and a stand-in for the service on this computer. */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { ending } from '../src/server/ending.ts'
import './tmp.ts'

const src = (f: string) => JSON.stringify(join(import.meta.dirname, '../src', f)), MODEL = 'claude-haiku-5-5'
/** His world with his mind, put together as in the real program. see: how his eyes answer. */
const LIFE = (dir: string, url: string, o: { asleep?: boolean; patience: number; look: string }) => `import Anthropic from '@anthropic-ai/sdk'
import { counted, Purse } from ${src('server/cost.ts')}
import { ending } from ${src('server/ending.ts')}
import { faults } from ${src('server/faults.ts')}
import { Journal } from ${src('server/journal.ts')}
import { forLife } from ${src('server/keep.ts')}
import { Memory } from ${src('server/memory.ts')}
import { Mind } from ${src('server/mind.ts')}
import { World } from ${src('server/world.ts')}
import { allSeen } from ${src('shared/seen.ts')}
forLife({ mine() {} }); faults.goOn = true
const dir = ${JSON.stringify(dir)}, world = new World(dir), H = 1_200_000
world.pauses = true; world.state.seen = allSeen()
if (${!!o.asleep} && !world.state.lastThought) { const now = world.now(); Object.assign(world.state, { born: now - 40 * H, woke: now - 20 * H, relieved: now, activity: { kind: 'sleep', start: now, until: now + 8 * H, bed: true } }); world.changed('Fell asleep') }
const purse = new Purse(dir, 1), client = counted(new Anthropic({ apiKey: 'none', baseURL: ${JSON.stringify(url)}, maxRetries: 0 }), purse)
let broken = () => {}
const eyes = { see: () => new Promise((done, no) => { broken = () => no(new Error('Browser closed')); ${o.look} }), close: async () => { broken(); await new Promise(r => setTimeout(r, 50)) } }
const mind = new Mind({ world, client, purse, see: () => eyes.see(), model: ${JSON.stringify(MODEL)}, gap: 600_000, memory: new Memory(dir), journal: new Journal(dir) })
process.on('SIGTERM', ending({ world, mind: () => mind, eyes, lost: client.lost, patience: ${o.patience}, exit: () => process.exit(0) }))
void mind.live(); if (${!!o.asleep}) void mind.dream()
console.log('lives')`

type Body = Anthropic.MessageCreateParamsNonStreaming
/** The stand-in. Each request waits here until the test answers it. */
async function service(t: TestContext) {
  const asked: { body: Body; res: ServerResponse }[] = []
  const server = createServer(async (req, res) => { let text = ''; for await (const part of req) text += part; asked.push({ body: JSON.parse(text) as Body, res }) }).listen(0, '127.0.0.1')
  await new Promise(r => server.once('listening', r)); t.after(() => { server.close(); server.closeAllConnections() })
  const answers = (i: number, content: object[], stop_reason: string) => asked[i]!.res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ id: `m${i}`, type: 'message', role: 'assistant', model: MODEL, content, stop_reason, stop_sequence: null, usage: { input_tokens: 10_000, output_tokens: 1000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } }))
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, asked, answers }
}
const PRICE = (10_000 * 0.1 + 1000 * 0.5) / 1e6
const until = async (ok: () => boolean, what: string) => { for (let i = 0; !ok(); i++) { if (i > 1200) throw new Error(`It took too long: ${what}`); await new Promise(r => setTimeout(r, 25)) } }
function start(t: TestContext, dir: string, url: string, o: Partial<Parameters<typeof LIFE>[2]> = {}) {
  const p = spawn(process.execPath, ['--input-type=module', '-e', LIFE(dir, url, { patience: 20_000, look: "done(Buffer.from('x'))", ...o })], { cwd: join(import.meta.dirname, '..'), stdio: ['ignore', 'pipe', 'pipe'] }), it = { p, said: '', bad: '' }
  p.stdout.on('data', d => { it.said += d }); p.stderr.on('data', d => { it.bad += d }); t.after(() => p.kill('SIGKILL'))
  return it
}
const file = <T = Record<string, unknown>>(dir: string, f: string) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as T
const steps = (dir: string) => { const all = new Map<number, { id: number; kind: string; text?: string; did?: { name: string; result?: string }[] }>(); if (existsSync(join(dir, 'journal.jsonl'))) for (const l of readFileSync(join(dir, 'journal.jsonl'), 'utf8').trim().split('\n').filter(Boolean)) { const s = JSON.parse(l) as { id: number; kind: string }; all.set(s.id, s) } return [...all.values()] }
const paid = (dir: string) => (existsSync(join(dir, 'cost.json')) ? file<{ spent: number }>(dir, 'cost.json').spent : 0)
const ended = (l: ReturnType<typeof start>) => until(() => l.p.exitCode !== null || l.p.signalCode !== null, 'the end')
const act = (id: string, name: string, input: object) => ({ type: 'tool_use', id, name, input }), WARM = act('a1', 'talk_to_yourself', { words: 'The grass is wet.' })
const write = (f: string, o: object) => writeFileSync(f, JSON.stringify(o))
const newDir = () => mkdtempSync(join(tmpdir(), 'ai-ending-'))
const text = (b: Body) => JSON.stringify(b.messages)
/** One good thought first, so that there is a conversation. gap is long, so a voice brings the next one: here a new start of the program does. */
async function talked(t: TestContext, s: Awaited<ReturnType<typeof service>>) {
  const dir = newDir(), l = start(t, dir, s.url); await until(() => s.asked.length === 1, 'the first request'); s.answers(0, [WARM], 'tool_use')
  await until(() => steps(dir).some(j => j.did?.[0]?.result), 'the first act'); l.p.kill('SIGTERM'); await ended(l); assert.equal(l.p.exitCode, 0, l.bad)
  const world = file<{ lastThought: number }>(dir, 'world.json'); assert(world.lastThought)
  return dir
}
/** The next thought begins at once. */
const later = (dir: string) => { const all = [['world.json', 'lastThought'], ['talk.json', 'thought']] as const; for (const [f, k] of all) { const o = file(dir, f); write(join(dir, f), { ...o, [k]: (o[k] as number) - 3_600_000 }) } }

test('a stop in the middle of a thought waits for the answer: it is paid, its act begins, and the conversation goes on after the start', { timeout: 120_000 }, async t => {
  const s = await service(t), dir = await talked(t, s); assert.equal(paid(dir).toFixed(6), PRICE.toFixed(6)); later(dir)
  const l = start(t, dir, s.url); await until(() => s.asked.length === 2, 'the second request'); assert.equal(s.asked[1]!.body.messages.length, 3)
  l.p.kill('SIGTERM'); await new Promise(r => setTimeout(r, 400)); assert.equal(l.p.exitCode, null, 'it waits')
  s.answers(1, [act('a2', 'turn', { degrees: 90 }), act('a3', 'rest', { minutes: 30 }), act('a4', 'turn', { degrees: 10 })], 'tool_use'); await ended(l); assert.equal(l.p.exitCode, 0, l.bad)
  assert.equal(paid(dir).toFixed(6), (2 * PRICE).toFixed(6)); assert.equal(steps(dir).filter(j => j.kind === 'trouble').length, 0); assert.equal(l.bad, '')
  assert.equal(file<{ activity: { kind: string } }>(dir, 'world.json').activity.kind, 'rest', 'the act of this thought began'); assert.equal(file(dir, 'world.json').waits, null)
  later(dir); const w = file<{ activity: object }>(dir, 'world.json'); w.activity = { kind: 'idle' }; write(join(dir, 'world.json'), w)
  start(t, dir, s.url); await until(() => s.asked.length === 3, 'the third request')
  assert.equal(s.asked[2]!.body.messages.length, 5, 'the same conversation'); assert.match(text(s.asked[2]!.body), /The grass is wet/); assert.match(text(s.asked[2]!.body), /You did not get to it/)
})

test('an answer that does not come in time: the end does not wait longer, the request is paid once, and nothing else of it stays', { timeout: 120_000 }, async t => {
  const s = await service(t), dir = await talked(t, s); later(dir)
  const talk = file(dir, 'talk.json'), l = start(t, dir, s.url, { patience: 500 }); await until(() => s.asked.length === 2, 'the second request')
  l.p.kill('SIGTERM'); await ended(l); assert.equal(l.p.exitCode, 0, l.bad)
  const lost = paid(dir) - PRICE; assert(lost > 0.0005 && lost < 0.02, `${lost}`)
  assert.deepEqual(file(dir, 'talk.json').talk, talk.talk); assert.equal(steps(dir).filter(j => j.kind === 'trouble').length, 0); assert.equal(file(dir, 'world.json').waits, null)
  start(t, dir, s.url); await until(() => s.asked.length === 3, 'the same thought again'); assert.equal(s.asked[2]!.body.messages.length, 3)
})

test('a stop while his eyes make the picture: no request goes out, and it is no fault', { timeout: 120_000 }, async t => {
  const s = await service(t), dir = await talked(t, s); later(dir)
  for (const look of ["console.log('looks'); setTimeout(() => done(Buffer.from('x')), 600)", "console.log('looks')"]) { // the second one never comes, and then the browser is closed under it
    const l = start(t, dir, s.url, { look, patience: 1500 }); await until(() => /looks/.test(l.said), 'the look'); l.p.kill('SIGTERM'); await ended(l)
    assert.equal(l.p.exitCode, 0, l.bad); assert.equal(s.asked.length, 1); assert.equal(paid(dir).toFixed(6), PRICE.toFixed(6)); assert.equal(steps(dir).filter(j => j.kind === 'trouble').length, 0); assert.equal(file(dir, 'world.json').waits, null)
  }
  start(t, dir, s.url); await until(() => s.asked.length === 2, 'the thought'); assert.equal(s.asked[1]!.body.messages.length, 3, 'the same conversation')
})

test('a stop in the middle of a dream waits for it. When it does not come, it is paid, and he dreams after the start', { timeout: 120_000 }, async t => {
  const s = await service(t), dream = { dream: 'You fly over the hill.', stays: [], i_am: '', wishes: [], no_longer_true: [] }, dir = newDir()
  const a = start(t, dir, s.url, { asleep: true, patience: 500 }); await until(() => s.asked.length === 1, 'the dream'); a.p.kill('SIGTERM'); await ended(a); assert.equal(a.p.exitCode, 0, a.bad)
  const lost = paid(dir); assert(lost > 0.0005, `${lost}`); assert.equal(steps(dir).filter(j => j.kind === 'trouble' || j.kind === 'dream').length, 0)
  const b = start(t, dir, s.url, { asleep: true }); await until(() => s.asked.length === 2, 'the dream again'); b.p.kill('SIGTERM'); await new Promise(r => setTimeout(r, 300)); assert.equal(b.p.exitCode, null)
  s.answers(1, [{ type: 'text', text: JSON.stringify(dream) }], 'end_turn'); await ended(b); assert.equal(b.p.exitCode, 0, b.bad)
  assert.deepEqual(steps(dir).filter(j => j.kind === 'dream').map(j => j.text), [dream.dream]); assert.equal(steps(dir).filter(j => j.kind === 'trouble').length, 0); assert.equal((paid(dir) - lost).toFixed(6), PRICE.toFixed(6))
  const c = start(t, dir, s.url, { asleep: true }); await until(() => /lives/.test(c.said), 'the start'); await new Promise(r => setTimeout(r, 500)); assert.equal(s.asked.length, 2, 'one dream in a night')
})

test('a second signal ends it at once, and all is saved and counted one time', async () => {
  const did: string[] = [], it = ending({ world: { save: () => { did.push('save') } }, mind: () => ({ ends: () => new Promise(() => {}) }), eyes: { close: async () => { did.push('close') } }, lost: () => { did.push('lost') }, exit: () => { did.push('exit') }, patience: 30 })
  it(); it(); it(); assert.deepEqual(did, ['save', 'lost', 'save', 'exit'])
  await new Promise(r => setTimeout(r, 80)); assert.deepEqual(did.filter(d => d !== 'close'), ['save', 'lost', 'save', 'exit'])
})
