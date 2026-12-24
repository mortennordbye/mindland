import assert from 'node:assert/strict'
import { test } from 'node:test'
import { slides, typing } from '../src/web/keys.ts'
import { renewal } from '../src/web/renew.ts'
import { keep, read } from '../src/web/store.ts'
import { stream } from '../src/web/stream.ts'

const g = globalThis as Record<string, unknown>

test('a connection that dies without a word is seen, and a new one is made', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1e12 })
  class Source extends EventTarget {
    static CLOSED = 2
    static all: Source[] = []
    readyState = 1; closed = false
    onopen?: () => void; onerror?: () => void
    constructor() { super(); Source.all.push(this) }
    close() { this.closed = true }
    say(name: string) { this.dispatchEvent(new MessageEvent(name, { data: '1' })) }
  }
  const page = Object.assign(new EventTarget(), { hidden: false }), contact: boolean[] = []
  Object.assign(g, { EventSource: Source, document: page })
  t.after(() => { delete g.EventSource; delete g.document })
  const pass = (s: number) => { for (let i = 0; i < s; i++) t.mock.timers.tick(1000) }
  const stop = stream('news', { message: () => undefined }, ok => contact.push(ok))
  Source.all[0]!.onopen!()
  for (let i = 0; i < 8; i++) { pass(25); Source.all[0]!.say('alive') }
  assert.deepEqual([contact, Source.all.length], [[true], 1], 'a quiet world that is there')
  pass(70)
  assert.deepEqual([contact, Source.all.length, Source.all[0]!.closed], [[true, false], 2, true])
  Source.all[1]!.onopen!()
  assert.equal(contact.at(-1), true)
  page.hidden = true; page.dispatchEvent(new Event('visibilitychange'))
  pass(200)
  assert.deepEqual([contact.length, Source.all.length], [3, 2], 'a hidden page asks for nothing')
  page.hidden = false; page.dispatchEvent(new Event('visibilitychange'))
  assert.equal(Source.all.length, 3)
  stop(); pass(200)
  assert.equal(Source.all.length, 3)
})

test('after an update an open page loads itself again, one time for each build, and not while somebody would lose something', t => {
  const kept = new Map<string, string>(), store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }
  Object.defineProperty(g, 'sessionStorage', { configurable: true, value: store })
  t.after(() => { delete g.sessionStorage })
  let busy = false, loads = 0
  const page = () => { const r = renewal(() => busy, () => { loads++ }); return (b?: string) => { r.build(b); r.look(); r.look() } }
  let see = page()
  see(); see('a'); see('a'); see(undefined); assert.equal(loads, 0, 'the same program, or an old one that names no build')
  busy = true; see('b'); assert.equal(loads, 0, 'it waits')
  see('a'); busy = false; see('a'); assert.equal(loads, 0, 'the old program is back')
  busy = true; see('b'); busy = false; see('b'); assert.equal(loads, 1); see('b'); assert.equal(loads, 1, 'only once')
  see = page(); see('b'); assert.equal(loads, 1, 'also when a proxy gave out the old file: the new page takes what it hears first')
  for (let i = 0; i < 20; i++) { see = page(); see(i % 2 ? 'a' : 'b'); see(i % 2 ? 'b' : 'a') }
  assert.equal(loads, 2, 'two programs in turn behind one address do not make it go round')
  Object.defineProperty(g, 'sessionStorage', { configurable: true, get() { throw new Error('SecurityError') } })
  see = page(); see('a'); see('c'); assert.equal(loads, 2)
})

test('a browser that keeps nothing still keeps it while the page is open', t => {
  Object.defineProperty(g, 'localStorage', { configurable: true, get() { throw new Error('SecurityError') } })
  t.after(() => { delete g.localStorage })
  assert.equal(read('bars'), null)
  keep('bars', 'off')
  assert.equal(read('bars'), 'off')
})

test('a slider keeps only the arrow keys, a text field keeps all', () => {
  const key = (code: string, at: object) => ({ code, composedPath: () => [at] }) as unknown as KeyboardEvent
  const range = { tagName: 'INPUT', type: 'range' }, text = { tagName: 'INPUT', type: 'text' }, page = { tagName: 'BODY' }
  assert.deepEqual([range, text, { tagName: 'TEXTAREA' }, page, {}].map(at => typing(key('KeyW', at))), [false, true, true, false, false])
  assert.deepEqual([slides(key('ArrowLeft', range)), slides(key('KeyW', range)), slides(key('ArrowLeft', page))], [true, false, false])
})
