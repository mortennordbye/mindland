/** Who gets in, and that nobody can take all places: the health check, his eyes and the other visitors always have a way in. */
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import http, { request, type RequestListener, type Server, type ServerOptions } from 'node:http'
import { syncBuiltinESMExports } from 'node:module'
import { connect, type AddressInfo, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { brotliDecompressSync, gunzipSync } from 'node:zlib'
import { admin } from '../src/server/admin.ts'
import { envOf, Eyes } from '../src/server/eyes.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { openMetrics } from '../src/server/metrics.ts'
import type { Safe } from '../src/server/revisions.ts'
import { whoAsks } from '../src/server/visitors.ts'
import { namesOf, openWindow } from '../src/server/window.ts'
import { World } from '../src/server/world.ts'
import type { View } from '../src/shared/state.ts'
import { Virtual } from '../tools/virtual.ts'
import './home.ts'

const T0 = Date.UTC(2027, 0, 1), folder = () => mkdtempSync(join(tmpdir(), 'ai-gate-')), wait = (ms: number) => new Promise(r => setTimeout(r, ms))
const portOf = (s: Server) => (s.address() as AddressInfo).port
type Ask = { path?: string; head?: Record<string, string>; method?: string }
/** The status and the start of the body. */
const ask = (s: Server, { path = '/', head = {}, method = 'GET' }: Ask = {}) => new Promise<{ code: number; body: string }>(done => {
  const r = request({ port: portOf(s), host: '127.0.0.1', path, method, agent: false, headers: { Host: 'home.example', ...head } }, a => { let body = ''; a.on('data', d => { body += d; if (path.endsWith('/news')) done({ code: a.statusCode!, body }) }); a.on('end', () => done({ code: a.statusCode!, body })) })
  r.on('error', () => done({ code: 0, body: '' })); r.end()
})
async function serve(t: TestContext, trusted?: string) {
  const dir = folder(), dist = folder(); mkdirSync(join(dist, 'garden')); for (const f of ['index.html', 'main.js', 'raccoon.bin', 'garden.bin', 'admin.html', 'admin.js']) writeFileSync(join(dist, f), f)
  t.mock.method(console, 'log', () => {}); t.mock.method(console, 'error', () => {})
  const clock = new Virtual(T0), world = new World(dir, clock.now, clock), memory = new Memory(dir), journal = new Journal(dir), view = (): View => ({ now: T0, name: 'Test', state: world.state, cost: null }), names = namesOf('home.example')
  const garden = openWindow(world, view, () => undefined, dist, names, admin({ world, view, journal, memory, mind: () => undefined, dir, dist, names }), undefined, whoAsks(trusted), true)
  const numbers = openMetrics({ world, journal, purse: undefined, safe: { kept: 0, backup: false, copied: 0, copyWorks: false, keep: () => {} } as unknown as Safe, dir, mind: () => undefined, windows: garden.windows })
  const all = [garden, garden.admin, numbers], sockets: Socket[] = []
  await Promise.all(all.map(s => new Promise<void>(r => s.listen(0, '127.0.0.1', () => r()))))
  t.after(() => { for (const s of sockets) s.destroy(); for (const s of all) { s.close(); s.closeAllConnections() } world.stop() })
  /** Many connections that begin something and do not end it. Gives back how many are open. */
  const many = async (n: number, text: (i: number) => string) => {
    const mine: Socket[] = [], one = (i: number) => new Promise<void>(done => { const s = connect(portOf(garden), '127.0.0.1', () => { s.write(text(i)); done() }); s.on('error', () => done()); s.resume(); mine.push(s); sockets.push(s) })
    for (let i = 0; i < n; i += 50) { await Promise.all(Array.from({ length: Math.min(50, n - i) }, (_, k) => one(i + k))); await wait(20) } // more at once do not fit into the line of the system
    await wait(500)
    return () => mine.filter(s => !s.destroyed && !s.readableEnded).length
  }
  return { garden, numbers, many }
}
/** A message that never ends. */
const half = (who: string) => `POST /say HTTP/1.1\r\nHost: home.example\r\nOrigin: http://home.example\r\nContent-Type: application/json\r\nX-Forwarded-For: ${who}\r\nContent-Length: 1000\r\n\r\n{`

test('one address cannot take all places, with a proxy and without one', async t => {
  const alone = await serve(t), open = await alone.many(520, () => half('9.9.9.9'))
  assert(open() > 50 && open() <= 100, `${open()}`)
  const behind = await serve(t, '127.0.0.1'), held = await behind.many(300, () => half('9.9.9.9'))
  assert(held() > 50 && held() <= 100, `${held()}`)
  assert.deepEqual([(await ask(behind.garden, { head: { 'X-Forwarded-For': '9.9.9.9' } })).code, (await ask(behind.garden, { head: { 'X-Forwarded-For': '8.8.8.8' } })).code], [503, 200])
})

test('when all places are taken, the health check and the page for his eyes still answer', async t => {
  const { garden, numbers, many } = await serve(t, '127.0.0.1')
  await many(520, i => half(`9.9.${i % 200}.9`))
  assert.equal((await ask(garden, { path: '/healthz' })).code, 0, 'the window is full')
  assert.equal((await ask(numbers, { path: '/healthz' })).code, 200)
  assert.equal((await ask(garden.admin, { path: '/?eyes' })).code, 200)
})

test('who begins a request and does not end it loses the place, and the news go on', async t => {
  // The real limits are 15 seconds. The test takes the numbers that the window asks for, and lets its servers have a fifth of them.
  const asked: ServerOptions[] = [], create = http.createServer as (o: ServerOptions, f: RequestListener) => Server
  const made = t.mock.method(http, 'createServer', (o: ServerOptions, f: RequestListener) => { asked.push(o); return create(Object.fromEntries(Object.entries(o).map(([k, ms]) => [k, ms / 5])), f) }); syncBuiltinESMExports()
  const back = () => { made.mock.restore(); syncBuiltinESMExports() }; t.after(back)
  const { many } = await serve(t); back()
  assert.deepEqual(asked.slice(0, 2), Array(2).fill({ headersTimeout: 15_000, requestTimeout: 15_000, connectionsCheckingInterval: 5000 }))
  const slow = await many(20, i => (i % 2 ? half('9.9.9.9') : 'GET / HTTP/1.1\r\nHost: ho')), news = await many(3, () => 'GET /news HTTP/1.1\r\nHost: home.example\r\n\r\n')
  assert.deepEqual([slow(), news()], [20, 3])
  for (let i = 0; i < 300 && slow(); i++) await wait(100)
  assert.deepEqual([slow(), news()], [0, 3])
})

test('under a strange name nothing opens, and the answer says which setting is missing', async t => {
  const { garden } = await serve(t)
  for (const path of ['/', '/news', '/page', '/past/life', '/eyes.jpg', '/main.js']) for (const Host of ['evil.example', '192.168.1.20:8940']) {
    const { code, body } = await ask(garden, { path, head: { Host } })
    assert.equal(code, 421, path); assert.match(body, /WINDOW_HOSTS/); assert(body.includes(Host.replace(':8940', '')))
  }
  for (const Host of ['home.example', 'HOME.example:80', `127.0.0.1:${portOf(garden)}`, 'localhost', '[::1]:8940']) assert.deepEqual([(await ask(garden, { head: { Host } })).code, (await ask(garden, { path: '/news', head: { Host } })).code], [200, 200], Host)
  assert.equal((await ask(garden, { path: '/healthz', head: { Host: '10.42.0.7:8940' } })).code, 200)
  assert.deepEqual(namesOf(' A.example, b.example ,,', '192.168.1.20'), ['127.0.0.1', 'localhost', '[::1]', '192.168.1.20', 'a.example', 'b.example'])
  assert.deepEqual(namesOf('', '0.0.0.0'), ['127.0.0.1', 'localhost', '[::1]'])
})

test('the admin page answers only our own page and a direct visit, and one address has only some open', async t => {
  const { garden } = await serve(t), path = '/admin/steps', own = 'http://home.example'
  for (const head of [{}, { 'Sec-Fetch-Site': 'none' }, { 'Sec-Fetch-Site': 'same-origin' }, { Origin: own }] as Record<string, string>[]) assert.equal((await ask(garden, { path, head })).code, 200, JSON.stringify(head))
  for (const head of [{ 'Sec-Fetch-Site': 'same-site' }, { 'Sec-Fetch-Site': 'cross-site' }, { Origin: 'http://other.example' }, { Origin: 'null' }] as Record<string, string>[]) for (const s of [garden, garden.admin]) assert.equal((await ask(s, { path, head })).code, 404, JSON.stringify(head))
  const codes = await Promise.all(Array.from({ length: 25 }, () => ask(garden, { path: '/admin/news' })))
  assert.deepEqual([codes.filter(c => c.code === 200).length, codes.filter(c => c.code === 503).length], [20, 5])
})

test('the hidden browser gets no key and has its sandbox', async t => {
  assert.deepEqual(envOf({ PATH: '/bin', HOME: '/h', ANTHROPIC_API_KEY: 'k', MY_TOKEN: 't', LC_ALL: 'C' }), { PATH: '/bin', HOME: '/h', LC_ALL: 'C' })
  const dir = folder(), fake = join(dir, 'chromium'), out = join(dir, 'out')
  writeFileSync(fake, `#!/bin/sh\n{ env; echo "$@"; } > '${out}'\nexit 1\n`); chmodSync(fake, 0o755)
  const { CHROMIUM_PATH, CHROMIUM_SANDBOX, ANTHROPIC_API_KEY } = process.env, set = (k: string, v?: string) => { if (v === undefined) delete process.env[k]; else process.env[k] = v }
  t.after(() => { set('CHROMIUM_PATH', CHROMIUM_PATH); set('CHROMIUM_SANDBOX', CHROMIUM_SANDBOX); set('ANTHROPIC_API_KEY', ANTHROPIC_API_KEY) })
  set('CHROMIUM_PATH', fake); set('ANTHROPIC_API_KEY', 'not-a-real-key')
  for (const how of [undefined, 'off']) {
    set('CHROMIUM_SANDBOX', how)
    await assert.rejects(new Eyes(() => 'http://127.0.0.1:1').see({} as View))
    assert(existsSync(out)); const got = readFileSync(out, 'utf8')
    assert.doesNotMatch(got, /not-a-real-key/); assert.equal(got.includes('--no-sandbox'), how === 'off')
  }
})

test('the example for a cluster is safe as it is', () => {
  const read = (f: string) => readFileSync(join(import.meta.dirname, '..', f), 'utf8'), pod = read('deploy/deployment.yaml'), rules = read('deploy/ciliumnetworkpolicy.yaml')
  assert.match(pod, /name: ADMIN_IN_WINDOW\n\s+value: "off"/); assert.match(pod, /name: METRICS_PORT\n\s+value: "9464"/)
  assert.deepEqual([...pod.matchAll(/path: \/healthz\n\s+port: (\w+)/g)].map(m => m[1]), ['metrics', 'metrics', 'metrics'])
  assert.match(rules, /- host\n\s+- health\n\s+toPorts:\n\s+- ports:\n\s+- port: "9464"/)
  assert.doesNotMatch(rules, /matchPattern/); assert.equal([...rules.matchAll(/matchName: (.*)/g)].every(m => m[1] === 'api.anthropic.com'), true)
  assert.match(read('Dockerfile'), /CHROMIUM_SANDBOX=off/); assert.match(read('deploy/httproute.yaml'), /ADMIN_IN_WINDOW must be "off"/)
})

test('what is on his mind is only for a window that has the admin page', async t => {
  const { garden } = await serve(t), path = '/admin/mind'
  assert.deepEqual(await ask(garden, { path }), { code: 200, body: '{"mind":null}' })
  assert.equal((await ask(garden, { path, head: { 'Sec-Fetch-Site': 'cross-site' } })).code, 404)
  assert.equal((await ask(garden, { path: '/admin/mind?at=x' })).code, 400)
  const dir = folder(), dist = folder(); mkdirSync(join(dist, 'garden')); for (const f of ['index.html', 'main.js', 'raccoon.bin', 'garden.bin', 'admin.html', 'admin.js']) writeFileSync(join(dist, f), f)
  const clock = new Virtual(T0), world = new World(dir, clock.now, clock), view = (): View => ({ now: T0, name: 'Test', state: world.state, cost: null }), names = namesOf('home.example')
  const shut = openWindow(world, view, () => undefined, dist, names, admin({ world, view, journal: new Journal(dir), memory: new Memory(dir), mind: () => undefined, dir, dist }))
  await new Promise<void>(r => shut.listen(0, '127.0.0.1', () => r()))
  t.after(() => { shut.close(); shut.closeAllConnections(); world.stop() })
  assert.equal((await ask(shut, { path })).code, 404)
})

test('the page comes in the smaller form to who can read it, in the other one to the rest, and one time only', async t => {
  const { garden } = await serve(t)
  const get = (path: string, head: Record<string, string>) => new Promise<{ code: number; how?: string; tag: string; body: Buffer }>((done, no) => { const r = request({ port: portOf(garden), host: '127.0.0.1', path, agent: false, headers: { Host: 'home.example', ...head } }, a => { const all: Buffer[] = []; a.on('data', d => all.push(d)); a.on('end', () => done({ code: a.statusCode!, how: a.headers['content-encoding'], tag: a.headers.etag!, body: Buffer.concat(all) })) }); r.on('error', no); r.end() })
  const all = { 'Accept-Encoding': 'gzip, deflate, br, zstd' }
  for (let i = 0; i < 100 && (await get('/main.js', all)).how !== 'br'; i++) await wait(20)
  for (const path of ['/', '/main.js']) {
    const small = await get(path, all), old = await get(path, { 'Accept-Encoding': 'gzip' })
    assert.deepEqual([small.how, old.how], ['br', 'gzip']); assert.notEqual(small.tag, old.tag)
    assert.deepEqual(brotliDecompressSync(small.body), gunzipSync(old.body), path)
    for (const tag of [small.tag, old.tag]) for (const head of [all, {}]) assert.deepEqual([(await get(path, { ...head, 'If-None-Match': tag })).code, (await get(path, { ...head, 'If-None-Match': tag })).tag], [304, tag])
  }
  assert.equal((await get('/main.js', { 'Accept-Encoding': 'gzip, br;q=0' })).how, 'gzip')
  assert.equal((await get('/main.js', {})).how, 'gzip'); assert.equal((await get('/garden.bin', all)).how, 'gzip', 'it is numbers, and this form saves nothing')
})
