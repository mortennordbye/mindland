/** What people and a computer can do to him: many visitors, a full disk, a browser that hangs, a start that cannot work. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs, { appendFileSync, chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmdirSync, writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { request, type IncomingMessage } from 'node:http'
import { connect, createServer, type AddressInfo, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { APIConnectionError, APIConnectionTimeoutError } from '@anthropic-ai/sdk'
import { counted } from '../src/server/cost.ts'
import { Eyes, type Hidden } from '../src/server/eyes.ts'
import { Journal } from '../src/server/journal.ts'
import { append, forLife, moved, unsaved } from '../src/server/keep.ts'
import { Memory } from '../src/server/memory.ts'
import { Past } from '../src/server/past.ts'
import { deathOf, keep, setDeath } from '../src/server/revisions.ts'
import { Turns, whoAsks } from '../src/server/visitors.ts'
import { openWindow } from '../src/server/window.ts'
import { World } from '../src/server/world.ts'
import { HOUR } from '../src/shared/clock.ts'
import { live, type View } from '../src/shared/state.ts'
import { Virtual } from '../tools/virtual.ts'
import './home.ts'

const T0 = Date.UTC(2027, 0, 1), folder = () => mkdtempSync(join(tmpdir(), 'ai-safe-'))
function pageIn() { const dist = folder(); mkdirSync(join(dist, 'garden')); for (const f of ['index.html', 'main.js', 'raccoon.bin', 'garden.bin', 'admin.html', 'admin.js']) writeFileSync(join(dist, f), f); return dist }
const from = (at: string, forwarded?: string) => ({ socket: { remoteAddress: at }, headers: forwarded ? { 'x-forwarded-for': forwarded } : {} }) as unknown as IncomingMessage

test('who asks: only a proxy that we trust can say it, and one home is one visitor', t => {
  t.mock.method(console, 'log', () => {})
  const none = whoAsks(), k8s = whoAsks('10.42.0.0/16, 127.0.0.1')
  assert.equal(none(from('::ffff:10.42.0.7', '8.8.8.8')), '10.42.0.7')
  assert.equal(k8s(from('::ffff:10.42.0.7', '8.8.8.8')), '8.8.8.8')
  assert.equal(k8s(from('10.42.0.7', '1.1.1.1, 8.8.8.8, 10.42.3.3')), '8.8.8.8', 'what the visitor wrote itself does not count')
  assert.equal(k8s(from('9.9.9.9', '8.8.8.8')), '9.9.9.9')
  assert.equal(k8s(from('127.0.0.1', 'rubbish')), '127.0.0.1')
  const one = k8s(from('127.0.0.1', '2001:db8:1:2:aaaa::1')); assert.equal(one, k8s(from('127.0.0.1', '2001:0db8:1:2::99'))); assert.equal(one, k8s(from('127.0.0.1', '2001:db8:1:ff::99')), 'one home has 256 nets'); assert.notEqual(one, k8s(from('127.0.0.1', '2001:db8:1:102::99')))
  assert.throws(() => whoAsks('proxy.example'), /TRUSTED_PROXY/); assert.throws(() => whoAsks('10.0.0.0/x'), /TRUSTED_PROXY/)
})

test('one address cannot take the turns of the others, and all together have an end each day', () => {
  let now = 0
  const turns = new Turns({ gap: 20_000, ten: 6, day: 40, all: 60 }, () => now), ask = (who: string) => (turns.wait(who) ? 0 : (turns.took(who), 1))
  let bad = 0
  for (; now < 86_000_000; now += 20_000) bad += ask('script')
  assert.equal(bad, 40); assert.equal(ask('Ingrid'), 1); assert.equal(ask('Ingrid'), 0); assert(turns.wait('Ingrid') <= 20_000)
  let many = 0
  for (let i = 0; i < 500; i++) many += ask(`net ${i}`)
  assert.equal(many, 19); now += 2 * 86_400_000; assert.equal(ask('script'), 1)
})

test('a day of many voices takes nothing from his own memories', () => {
  const m = new Memory(folder()), at = T0, put = (text: string, i: number, kind: 'happened' | 'kept' = 'happened', strength = 0.4) => m.keep({ at: at + i * 20_000, text, kind, place: '', feeling: '', mood: 55, strength })
  for (let i = 0; i < 2400; i++) put(`My own ${i}`, i - 260_000, i % 4 ? 'happened' : 'kept', 0.05)
  put('Ingrid said: "hello"', 0, 'kept') // he kept this on purpose
  for (let i = 0; i < 4320; i++) put(`A voice said: "${i}"`, i, 'happened', 0.5)
  assert.equal(m.moments.filter(o => o.text.startsWith('My own')).length, 2400)
  assert.equal(m.moments.filter(o => o.text.startsWith('A voice')).length, 400); assert.equal(m.moments.at(-1)!.text, 'A voice said: "4319"')
  assert(m.moments.some(o => o.text.startsWith('Ingrid')))
  assert.equal(new Memory(m.dir).moments.length, 2801)
})

test('that something came to mind is on the disk with the next thing that is saved', () => {
  const dir = folder(), m = new Memory(dir), file = join(dir, 'memory.json'), read = () => (JSON.parse(readFileSync(file, 'utf8')) as { moments: { back: number }[] }).moments[0]!.back
  m.keep({ at: T0, text: 'A smooth stone lies at the pool', kind: 'kept', place: 'pool', feeling: '', mood: 55, strength: 0.8 })
  const found = m.recall('the stone', 'pool', 55, T0 + 1, new Set(), 3); assert.equal(found.length, 1); m.came(found, T0 + 1); assert.equal(read(), 0)
  m.wishes.add('See the hill', '', T0 + 2, T0); assert.equal(read(), 1)
})

async function serve(t: TestContext) {
  const clock = new Virtual(T0), w = new World(folder(), clock.now, clock), view = (): View => ({ now: T0, name: 'Test', state: w.state, cost: null })
  const garden = openWindow(w, view, () => undefined, pageIn(), undefined, undefined, undefined, whoAsks('127.0.0.1')).listen(0, '127.0.0.1')
  await new Promise(r => garden.once('listening', r)); t.after(() => { garden.close(); garden.closeAllConnections(); w.stop() })
  const port = (garden.address() as AddressInfo).port, own = `127.0.0.1:${port}`
  const ask = (path: string, who: string, body?: object) => new Promise<number>((done, no) => { const r = request({ port, host: '127.0.0.1', path, method: body ? 'POST' : 'GET', headers: { Host: own, Origin: `http://${own}`, 'X-Forwarded-For': who, 'Content-Type': 'application/json' } }, a => { a.on('data', () => {}); done(a.statusCode!) }); r.on('error', no); r.end(body && JSON.stringify(body)) })
  return { w, garden, ask }
}

test('two visitors can speak at the same moment, and one alone cannot open windows without an end', async t => {
  const { w, garden, ask } = await serve(t)
  assert.deepEqual([await ask('/say', '8.8.8.8', { text: 'one' }), await ask('/say', '8.8.8.8', { text: 'two' }), await ask('/say', '9.9.9.9', { text: 'three' })], [204, 429, 204])
  assert.deepEqual(w.state.unheard.map(u => u.text), ['one', 'three'])
  for (let i = 0; i < 8; i++) w.hear(`more ${i}`)
  assert.equal(await ask('/say', '7.7.7.7', { text: 'too much' }), 409, 'he cannot keep it, and the window says so'); assert.equal(w.state.unheard.length, 10)
  w.state.unheard = w.state.unheard.slice(0, 2); assert.equal(await ask('/say', '7.7.7.7', { text: 'again' }), 204, 'words that were not taken do not count as his')
  assert.deepEqual([await ask('/letter', '8.8.8.8', { text: 'one' }), await ask('/letter', '8.8.8.8', { text: 'two' }), await ask('/letter', '9.9.9.9', { text: 'three' })], [204, 429, 204])
  const codes = await Promise.all(Array.from({ length: 25 }, () => ask('/news', '8.8.8.8')))
  assert.deepEqual([codes.filter(c => c === 200).length, codes.filter(c => c === 503).length], [20, 5])
  assert.equal(await ask('/news', '9.9.9.9'), 200)
  for (let i = 0; i < 12; i++) await Promise.all(Array.from({ length: 18 }, () => ask('/news', `7.7.7.${i}`)))
  assert.equal(garden.windows(), 200)
  let open = 0; const own = (garden.address() as AddressInfo).port, idle: Socket[] = []
  for (let i = 0; i < 400; i++) await new Promise<void>(done => { const s = connect(own, '127.0.0.1', () => { open++; done() }); s.on('error', () => {}); s.on('close', () => { open-- }); idle.push(s) })
  t.after(() => { for (const s of idle) s.destroy() })
  for (let i = 0; i < 1500 && open > 300; i++) await new Promise(r => setTimeout(r, 20))
  assert(open > 200 && open <= 300, `${open}`) // 500 with the windows. Each one takes a file, and he needs some too
})

test('the long view of the past is not made again for each request, and one address gets only some places in the line', async t => {
  const clock = new Virtual(T0), w = new World(folder(), clock.now, clock), p = new Past(folder(), () => ({ name: '', state: w.state, page: null }), v => v, w), made = t.mock.method(p, 'progress')
  t.after(() => w.stop())
  const ask = (path: string, who: string) => new Promise<number>(done => { let is = 0; const res = { destroyed: false, headersSent: false, writeHead(c: number) { is = c; return res }, end() { done(is) } }; p.answer(path, new URLSearchParams(), res as never, false, undefined, who) })
  const codes = await Promise.all([...Array.from({ length: 10 }, () => ask('progress', '8.8.8.8')), ask('progress', '9.9.9.9')])
  assert.deepEqual([codes.slice(0, 10).filter(c => c === 503).length, codes[10]], [4, 200]); assert(made.mock.callCount() < 7)
  // A line that is empty again has room again.
  assert.equal(await ask('life', '8.8.8.8'), 200)
})

test('a disk that takes nothing does not end him: his body waits, and all is written when it works again', async t => {
  const clock = new Virtual(T0), dir = folder(), w = new World(dir, clock.now, clock), m = new Memory(dir), j = new Journal(dir), said: string[] = []
  t.mock.method(console, 'error', (...a: unknown[]) => { said.push(a.join(' ')) })
  forLife({ mine: () => {} }); t.after(() => { forLife(undefined); chmodSync(dir, 0o755); w.stop() })
  await clock.run(T0 + HOUR); const food = w.state.body.food
  chmodSync(dir, 0o555)
  const files = readdirSync(dir).filter(f => /\.jsonl?$/.test(f)); for (const f of files) chmodSync(join(dir, f), 0o444)
  j.write({ at: T0, kind: 'event', feeling: '', mood: 50, place: '', text: 'in the dark' })
  m.keep({ at: T0, text: 'In the dark', kind: 'kept', place: '', feeling: '', mood: 55, strength: 0.8 }); w.writeDiary('in the dark')
  assert(unsaved()); assert.equal(w.state.waits?.why, 'errors')
  const then = w.state.body.food
  w.canAct(); assert(w.state.waits, 'a thought that works does not end this')
  await clock.run(T0 + 20 * HOUR)
  assert(w.state.body.food >= then - 1 && food - then < 5, 'he does not live hours that nobody keeps')
  assert.equal(said.filter(l => /could not be written/.test(l)).length, 1, said.join('\n'))
  chmodSync(dir, 0o755); for (const f of files) chmodSync(join(dir, f), 0o644)
  await clock.run(T0 + 21 * HOUR)
  assert.equal(unsaved(), undefined); assert.equal(w.state.waits, null)
  const has = (f: string) => readFileSync(join(dir, f), 'utf8').includes('n the dark')
  assert(has('world.json') && has('memory.json')); assert.equal(new Journal(dir).steps.at(-1)!.text, 'in the dark')
})

test('one file that did not work once is written with the next save, also in another folder, and he goes on without a restart', async t => {
  const clock = new Virtual(T0), dir = folder(), w = new World(dir, clock.now, clock), j = new Journal(dir), step = (at: number) => j.write({ at, kind: 'event', feeling: '', mood: 50, place: '', text: 'x' })
  t.mock.method(console, 'error', () => {}); forLife({ mine: () => {} }); t.after(() => { forLife(undefined); w.stop() })
  const day = 86_400_000, tmp = join(dir, 'journal/index.json.tmp')
  step(T0 - 15 * day); mkdirSync(tmp); step(T0); assert(unsaved()); w.changed(); assert.equal(w.state.waits?.why, 'errors')
  rmdirSync(tmp); await clock.run(T0 + HOUR)
  assert.equal(unsaved(), undefined); assert.equal(w.state.waits, null); assert(existsSync(join(dir, 'journal/index.json'))); keep(dir, 'hours')
  // One folder that never works does not hold up his world.
  mkdirSync(tmp); step(T0 + 2 * day); w.state.name = 'Later'; w.save(); assert(readFileSync(join(dir, 'world.json'), 'utf8').includes('Later'))
  rmdirSync(tmp); w.save()
  // He dies while the disk is full: the note waits, does not end the program, and is not taken for "he lives".
  mkdirSync(join(dir, 'died.json.tmp')); setDeath(dir, { at: 5, why: 'old age' }); assert.equal(deathOf(dir), null); assert(unsaved())
  rmdirSync(join(dir, 'died.json.tmp')); w.save(); assert.equal(deathOf(dir)?.why, 'old age')
})

test('a line that a crash cut does not take the next one with it', () => {
  const dir = folder(), j = new Journal(dir), step = (j: Journal, text: string) => j.write({ at: T0, kind: 'event', feeling: '', mood: 50, place: '', text })
  step(j, 'one'); appendFileSync(join(dir, 'journal.jsonl'), '{"id":2,"at":1,"ki')
  const next = new Journal(dir); step(next, 'two'); step(next, 'three'); assert.deepEqual(new Journal(dir).steps.map(s => s.text), ['one', 'two', 'three'])
})

test('a request without an answer in time counts as money, and another fault does not', async () => {
  let paid = 0
  const ask = (e: Error) => counted({ messages: { create: async () => { throw e } } }, { pay: usd => { paid += usd } }).messages.create({ model: 'claude-haiku-5-5', max_tokens: 16_000, messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'x'.repeat(1e6) } }, { type: 'text', text: 'word '.repeat(8000) }] }] })
  await assert.rejects(ask(new Error('529')), /529/); assert.equal(paid, 0)
  const down = (code: string) => new APIConnectionError({ message: 'Connection error.', cause: new TypeError('fetch failed', { cause: Object.assign(new Error(code), { code }) }) })
  for (const code of ['ECONNREFUSED', 'ENOTFOUND']) { await assert.rejects(ask(down(code))); assert.equal(paid, 0) }
  await assert.rejects(ask(new APIConnectionTimeoutError())); assert(paid > 0.0019 && paid < 0.0022, `${paid}`)
  paid = 0; await assert.rejects(ask(down('UND_ERR_SOCKET'))); assert(paid > 0.0019, 'the line broke after all was sent')
  const dear = (cache_control?: { type: 'ephemeral'; ttl?: '1h' }) => { paid = 0; return counted({ messages: { create: async () => { throw new APIConnectionTimeoutError() } } }, { pay: usd => { paid += usd } }).messages.create({ model: 'claude-haiku-5-5', max_tokens: 1, messages: [{ role: 'user', content: 'x'.repeat(400_000) }], ...(cache_control && { cache_control }) }).catch(() => paid) }
  const plain = await dear(), five = await dear({ type: 'ephemeral' }), hour = await dear({ type: 'ephemeral', ttl: '1h' })
  assert(five > plain && hour > five, 'what goes into the cache costs more')
})

test('a hidden browser that hangs is ended, and the next look starts a new one', async () => {
  const did: string[] = [], never = () => new Promise<never>(() => {}), limits = { open: 40, first: 40, look: 40, close: 40 }
  const browser = (evaluate: () => Promise<unknown>, close = async () => { did.push('close') }) => async (_: string, started: (b: Omit<Hidden, 'page'>) => void) => { const b = { close, kill: async () => { did.push('kill') } }; started(b); return { ...b, page: { evaluate } as unknown as Hidden['page'] } }
  let how = browser(never)
  const eyes = new Eyes('', limits, (u, s) => how(u, s)), view = {} as View
  await assert.rejects(eyes.see(view), /did not answer/); assert.deepEqual(did, ['close'])
  how = browser(never, never); await assert.rejects(eyes.see(view), /did not answer/); assert.deepEqual(did, ['close', 'kill'])
  how = async (_, started) => { started({ close: never, kill: async () => { did.push('kill') } }); return never() }
  await assert.rejects(eyes.see(view), /the start/); assert.deepEqual(did, ['close', 'kill', 'kill'])
  how = browser(async () => 'data:image/jpeg;base64,aGk='); assert.equal((await eyes.see(view)).toString(), 'hi')
})

test('the first picture of a browser may be slow, a later one may not, and a new browser is slow again', async () => {
  let wait = 60, started = 0
  const limits = { open: 500, first: 2000, look: 30, close: 40 }, view = {} as View
  const eyes = new Eyes('', limits, async (_, tell) => { started++; const b = { close: async () => {}, kill: async () => {} }; tell(b); return { ...b, page: { evaluate: (async () => { await new Promise(r => setTimeout(r, wait)); return 'data:,aGk=' }) as Hidden['page']['evaluate'] } } })
  await eyes.see(view); await assert.rejects(eyes.see(view), /did not answer/)
  await eyes.see(view); wait = 0; await eyes.see(view); assert.equal(started, 2)
})

test('a start that cannot work changes nothing in his files and leaves no copy', async () => {
  const probe = createServer().listen(0, '127.0.0.1'); await new Promise(r => probe.once('listening', r)); const same = String((probe.address() as AddressInfo).port); await new Promise(r => probe.close(r))
  const dir = folder(), old = JSON.stringify({ ...JSON.parse(readFileSync(join(import.meta.dirname, 'saves/v1/world.json'), 'utf8')), version: undefined }); // a life of version 0
  writeFileSync(join(dir, 'world.json'), old)
  const start = (env: object) => spawnSync(process.execPath, [join(import.meta.dirname, '../src/server/index.ts')], { env: { PATH: process.env.PATH, DATA_DIR: dir, PORT: '1', HOST: '203.0.113.1', ...env }, encoding: 'utf8', timeout: 60_000 })
  for (const env of [{}, { TRUSTED_PROXY: 'my proxy' }, { ANTHROPIC_API_KEY: 'x', MIND: 'on', MODEL: 'none' }, { MIND: 'on', HOST: '127.0.0.1', PORT: '0' }, { HOST: '127.0.0.1', PORT: same, METRICS_PORT: same }]) {
    const r = start(env)
    assert.equal(r.status, 1, r.stderr); assert(r.stderr.trim())
    if ('MIND' in env && !('MODEL' in env)) assert.match(r.stderr, /no key/)
    assert.equal(readFileSync(join(dir, 'world.json'), 'utf8'), old); assert(!existsSync(join(dir, 'revisions'))); assert(!existsSync(join(dir, 'running')))
  }
})

test('the clock of the computer was a year ahead and is right again: his body lives on, and his age is right', t => {
  let now = T0
  const dir = folder(), clock = new Virtual(T0), w = new World(dir, () => now, clock); w.state.woke = T0; w.save(); w.stop()
  now = T0 + 365 * 86_400_000
  const ahead = new World(dir, () => now, clock); ahead.rest(60); ahead.stop()
  now = T0 + HOUR
  const right = new World(dir, () => now, clock); t.after(() => right.stop())
  const a = right.state.activity as { until: number }, food = right.state.body.food
  assert.equal(right.state.born, T0); assert.equal(right.state.body.at, now); assert(a.until - now < 3 * HOUR)
  right.canAct(); assert(live(right.state, now + 10 * HOUR).body.food < food, 'he gets hungry again')
})

test('a disk that gets full in the middle of a line leaves no part of it, and the next try writes it once', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'ai-safe-')), 'log.jsonl'), good = fs.appendFileSync; append(file, 'one\n')
  fs.appendFileSync = ((f: number, text: string) => { good(f, text.slice(0, 7)); throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' }) }) as typeof good; syncBuiltinESMExports()
  try { assert.throws(() => append(file, 'two two\nthree\n'), /ENOSPC/); assert.throws(() => moved(file, 'four four\n'), /ENOSPC/) } finally { fs.appendFileSync = good; syncBuiltinESMExports() }
  assert.equal(readFileSync(file, 'utf8'), 'one\n'); append(file, 'two two\nthree\n'); assert.equal(readFileSync(file, 'utf8'), 'one\ntwo two\nthree\n')
})
