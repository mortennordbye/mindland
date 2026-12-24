import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { Purse } from '../src/server/cost.ts'
import { Inner } from '../src/server/inner.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind, type Client } from '../src/server/mind.ts'
import { Tastes, tone, type With } from '../src/server/taste.ts'
import { Will } from '../src/server/will.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, MINUTE, until } from '../src/shared/clock.ts'
import { outOf } from '../src/shared/made.ts'
import { allSeen } from '../src/shared/seen.ts'
import { SENSES, sensed } from '../src/shared/senses.ts'
import { belongs, blocked, caveToWorld } from '../src/shared/land.ts'
import { landmarksNear } from '../src/shared/landmarks.ts'
import { terrain } from '../src/shared/terrain.ts'
import { at as free, fire as burn, house, LAND, NATURE, shelter, SOURCES, thing } from './home.ts'

const newDir = () => mkdtempSync(join(tmpdir(), 'ai-heart-'))
const BAD = /\b(simulat\w*|game|AI|model|user|prompt|system|server|token|page|website|virtual|assistant|error|undefined|null|NaN|should|must|need to|could|why not|try to)\b|\?|\d+ m\b/i
const pool: With = { key: 'place:pool', name: 'the pool', much: 1 }, fire: With = { key: 'place:fire', name: 'the fire', much: 1 }
const T0 = Date.UTC(2026, 10, 2)
let ids = 0
const call = (name: string, input: object) => ({ type: 'tool_use', id: `${name}${ids++}`, name, input })

function life(t: TestContext, replies: object[][] = [], o: { dir?: string; at?: number } = {}) {
  const dir = o.dir ?? newDir(), clock = { at: o.at ?? T0 + until(8, T0) }, world = new World(dir, () => clock.at), memory = new Memory(dir), journal = new Journal(dir)
  const sent: Anthropic.MessageCreateParamsNonStreaming[] = []
  const client: Client = { messages: { async create(p) {
    sent.push(structuredClone(p))
    const r = replies.shift() ?? [{ type: 'text', text: '...' }]
    return { content: r, usage: { input_tokens: 100, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null }, stop_reason: r.some(b => 'name' in b) ? 'tool_use' : 'end_turn' } as unknown as Anthropic.Message
  } } }
  world.state.seen = allSeen()
  t.after(() => world.stop())
  const mind = new Mind({ world, client, purse: new Purse(dir, 1), see: async () => Buffer.from('x'), name: 'Test', model: 'claude-haiku-5-5', gap: 0, memory, journal })
  const told = (i = -1) => (sent.at(i)!.messages.at(-1)!.content as Anthropic.ContentBlockParam[]).map(b => (b.type === 'text' ? b.text : '')).filter(Boolean).join('\n')
  return { dir, clock, world, memory, journal, sent, mind, told }
}

/** A spot in each kind of land, in a cave and at a ford, wherever the nearest one is. */
function far(): [number, number][] {
  const [x, z] = LAND.at, out: [number, number][] = [caveToWorld(terrain().cavesNear(x, z, 600)[0]!, 0, 0), landmarksNear(x, z, 300).find(l => l.name === 'ford')!.at]
  for (const k of ['wild meadow', 'pine slope', 'old forest', 'stone hill', 'clay bank', 'berry slope'] as const) find: for (let r = 0; r < 600; r += 6) for (let a = 0; a < 6.28; a += 6 / (r + 6)) { const p: [number, number] = [x + Math.cos(a) * r, z + Math.sin(a) * r]; if (belongs(k, ...p) > 0.95 && !blocked(...p)) { out.push(p); break find } }
  return out
}

test('taste: it grows slowly out of what he feels, too much makes it dull, a rest brings it back, and it can change', () => {
  const dir = newDir(), a = new Tastes(dir)
  let now = T0
  a.live([pool], 0.4, 'pool', now, T0)
  assert(Math.abs(a.all[0]!.v) < 0.2) // one time makes no taste
  const day = (felt: number, times: number) => { for (let i = 0; i < times; i++) { a.live([pool], felt, 'pool', now += 2 * HOUR, T0); a.live([fire], -0.2, 'fire', now += 2 * HOUR, T0) } }
  day(0.5, 25)
  assert(a.like('place:pool', now) > 0.25); assert(a.like('place:fire', now) < 0)
  const tired = a.like('place:pool', now)
  assert(a.like('place:pool', now + 3 * DAY) > tired + 0.05)
  assert.deepEqual(new Tastes(dir).all, a.all)
  day(-0.8, 60)
  assert(a.like('place:pool', now) < 0)
})

test('taste: a strong moment counts for more, and two lives start with another tiny chance', () => {
  const at = (felt: number, born = T0) => { const t = new Tastes(newDir()), start = t.live([pool], 0, '', T0, born); void start; const before = t.all[0]!.v; t.live([pool], felt, '', T0 + 2 * HOUR, born); return t.all[0]!.v - before }
  assert(at(0.9) > 2.4 * at(0.3))
  const start = (born: number) => { const t = new Tastes(newDir()); t.live([pool], 0, '', T0, born); return t.all[0]!.v }
  assert.notEqual(start(T0), start(T0 + 12_345_000)); assert(Math.abs(start(T0)) <= 0.12)
})

test('taste: he notices a clear one once, in plain words, and later that it changed', () => {
  const a = new Tastes(newDir()), news: string[] = []
  let now = T0
  const live = (felt: number, times: number) => { for (let i = 0; i < times; i++) { a.live([pool], felt, 'pool', now += 3 * HOUR, T0); a.live([{ ...fire, much: 0.01 }], 0, 'fire', now += 2 * HOUR, T0); const n = a.news(now); if (n) news.push(n) } }
  live(0.9, 40)
  assert.deepEqual(news, ['You notice that you like the pool.'])
  assert.match(a.words(), /^You like: the pool\.$/)
  live(-0.9, 60)
  assert.deepEqual(news.slice(1), ['You notice that you do not like the pool as much as before.', 'You notice that you do not like the pool.'])
  for (const n of news) assert.doesNotMatch(n, BAD)
})

test('the tone of his own words', () => {
  assert(tone('I am happy and warm') > 0.5); assert(tone('I did not like the wet grass') < 0); assert.equal(tone('The pool is there'), 0)
})

test('senses: they follow the world, and every phrase is a short fact that fits a life in a garden', t => {
  const l = life(t), s = l.world.state, keys = (now = l.clock.at) => sensed(s, now).map(x => x.sense.key)
  assert(new Set(SENSES.map(x => x.key)).size === SENSES.length)
  const all = SENSES.flatMap(x => x.say)
  assert.equal(new Set(all).size, all.length); assert(all.length > 110)
  for (const p of [...all, ...SENSES.map(x => x.name)]) { assert.doesNotMatch(p, BAD, p); assert(p.length < 90, p) }
  assert(!keys().includes('fire crackles'))
  burn(l.world, 3)
  assert(['fire crackles', 'smoke', 'heat of the fire'].every(k => keys().includes(k)))
  assert.deepEqual(keys(), keys())
  const h = house(l.world), lean = shelter(l.world), inside = outOf(h, 0.4, 0.4), under = outOf(lean, 0, 0)
  ;[s.x, s.z] = inside
  assert(keys().includes('dry wood') && keys().includes('wooden floor') && !keys().includes('fresh leaves'))
  ;[s.x, s.z] = under
  assert(keys().includes('fresh leaves') && !keys().includes('dry wood'))
  const ate = (what: string) => { s.events = [{ at: l.clock.at, text: `Ate ${what}` }]; s.ate = l.clock.at + 2 * MINUTE }
  assert(!keys().includes('ripe fruit')); ate('fruits'); assert(keys(l.clock.at + 3 * MINUTE).includes('ripe fruit')); assert(!keys(l.clock.at + HOUR).includes('ripe fruit'))
  ate('cooked fish'); assert(keys(l.clock.at + 3 * MINUTE).includes('warm food') && !keys(l.clock.at + 3 * MINUTE).includes('raw fish'))
  // Over a year each of them comes, wherever it belongs.
  const seen = new Set<string>(), bed = thing(l.world, 'garden bed', { ...free(14, 1), turn: 0 }), whole = s.built, holes = s.built.map(b => (b.what === 'cover' ? { ...b, wear: 0.9 } : b))
  s.rows = [{ planted: 0, grown: 1, wet: 1, old: 0 }]; s.washed = s.drank = s.woke = 1
  const rests = s.built.find(b => b.what === 'bed') ?? thing(l.world, 'bed', { ...free(-6, 12), turn: 0 }), spots = [...NATURE.map(p => p.stand), [rests.x, rests.z] as const, inside, under, [bed.x, bed.z + 1.1] as const, SOURCES.find(o => o.what === 'fruit')!.at, SOURCES.find(o => o.what === 'herbs')!.at, ...far()], food = ['fruit', 'berries', 'roots', 'nuts', 'fish', 'cooked roots', 'mushrooms'], did = ['Cooked roots over the fire', 'Cut branches from a tree', 'Worked on the wall'], paws = ['clay', 'log', 'resin', 'herbs']
  for (let i = 0; i < 48 * 24; i += 1) for (const [x, z] of i % 3 ? [spots[i % spots.length]!] : spots) {
    const now = l.clock.at + i * HOUR
    Object.assign(s, { x, z, washed: now - 1, drank: now - 1, ate: now - 1, woke: now - 1, built: i % 2 ? whole : holes, carry: { [paws[i % 4]!]: { n: 1, old: 0, wet: 0 } }, fires: [{ id: 'f', x: x + 1, z, until: i % 2 ? now + HOUR : now - HOUR }], heaps: [{ id: 'h', x, z, has: { fish: { n: 1, old: i % 7 ? 0 : 0.9, wet: 0 } } }] })
    s.events = [{ at: now - 1, text: did[i % 3]! }, { at: now - 1, text: `Ate ${food[i % 7]}` }]
    s.body.wet = i % 5 ? 0 : 1; s.wild.hog.path = [[x + 1, z], [x + 1.01, z]]; s.wild.hog.start = 0; s.wild.hog.then = 'sniff'
    for (const o of sensed(s, now)) { seen.add(o.sense.key); assert(o.strong <= 1) }
  }
  assert.deepEqual(SENSES.map(x => x.key).filter(k => !seen.has(k)), [])
})

test('senses: at most two in a thought, often none, and not the same phrase again soon', t => {
  const l = life(t), inner = new Inner(l.world, l.memory), told: string[] = []
  let none = 0
  burn(l.world, 24)
  for (let i = 0; i < 240; i++) { const now = inner.sense([]); assert(now.length <= 2); if (!now.length) none++; told.push(...now); l.clock.at += 6 * MINUTE }
  assert(none > 150); assert(told.length > 10)
  told.forEach((p, i) => assert(!told.slice(Math.max(0, i - 12), i).includes(p), p))
})

test('a smell brings back an old moment with the same smell', t => {
  const l = life(t), at = l.clock.at
  l.memory.air = ['smoke']; const old = l.memory.keep({ at: at - 5 * DAY, text: 'Bernard told me about the sea.', kind: 'kept', place: '', feeling: 'calm', mood: 60, strength: 0.6 })
  l.memory.air = []; l.memory.keep({ at: at - 5 * DAY, text: 'A grey stone lay in the grass.', kind: 'kept', place: '', feeling: 'calm', mood: 60, strength: 0.6 })
  assert.deepEqual(old.with, ['smoke'])
  const inner = new Inner(l.world, l.memory)
  assert.deepEqual(l.memory.recall('nothing', '', 60, at, new Set(), 2, inner.pull), [])
  burn(l.world, 11)
  for (let i = 0; i < 10 && !/smoke/.test(inner.scent); i++) { inner.sense([]); l.clock.at += HOUR }
  assert.match(inner.scent, /smoke/)
  assert.deepEqual(l.memory.recall('nothing', '', 60, at, new Set(), 2, inner.pull).map(m => m.text), ['Bernard told me about the sea.'])
})

test('what he said and did not do comes back as his own words. What he did does not', t => {
  const l = life(t), w = new Will(newDir()), now = l.clock.at, s = l.world.state
  w.after([{ name: 'rest', input: {} }], ['I will draw the pool one day. I\'ll stay here for a while. I want to see the "olive tree" at night.'], 'pool', now)
  assert.deepEqual(w.begun.map(b => b.text), ['I will draw the pool one day.', "I want to see the 'olive tree' at night."])
  s.items = [{ id: 'test cap', name: 'red cap', x: s.x + 3, z: s.z }] // what else lies near him is chance
  const back: string[] = [], told = new Set<number>()
  for (let i = 1; i < 60; i++) { s.fun = { at: now + i * HOUR, level: 80 }; const p = w.passing(s, l.memory, 'pool', now + i * HOUR, told, () => undefined); if (p) back.push(p) }
  assert(back.some(b => /^(Today|On day).* these were your words: "I will draw the pool one day\."$/.test(b)), back.join('\n'))
  assert(back.some(b => /^You have never been at|^There is a .* You have never looked at it closely\.$/.test(b)))
  for (const b of back) assert.doesNotMatch(b, BAD, b)
  w.after([{ name: 'draw', input: { title: 'x' }, ok: true }], [], 'pool', now)
  assert(!w.begun.some(b => /draw/.test(b.text)))
})

test('he is never told that he has not been where he remembers to have been', t => {
  const l = life(t), w = new Will(newDir()), far = NATURE.filter(p => p.name !== 'great tree'), out: string[] = []
  l.world.state.items = []
  for (const p of far) l.memory.keep({ at: l.clock.at - DAY, text: `x ${p.name}`, kind: 'kept', place: p.name, feeling: 'calm', mood: 60, strength: 0.6 })
  w.after([], [], '', l.clock.at)
  for (let i = 0; i < 20; i++) { l.clock.at += HOUR; l.world.state.fun = { at: l.clock.at, level: 80 }; const p = w.passing(l.world.state, l.memory, '', l.clock.at, new Set(l.memory.moments.map(m => m.id)), () => undefined); if (p) out.push(p) }
  assert.deepEqual(out.filter(o => /never/.test(o)), ['You have never been at the great tree.'])
})

test('boredom grows, is never advice, and only something new ends it', t => {
  const l = life(t), s = l.world.state, w = new Will(newDir()), out: string[] = []
  s.fun = { at: l.clock.at, level: 10 }
  w.after([], [], 'pool', l.clock.at)
  for (let i = 0; i < 12; i++) { l.clock.at += HOUR; const p = w.passing(s, l.memory, 'pool', l.clock.at, new Set(), () => undefined); if (p) out.push(p) }
  assert(out.length >= 10); assert(new Set(out).size > 5)
  assert(out.some(o => /pool/.test(o)))
  for (const o of out) assert.doesNotMatch(o, BAD, o)
})

test('in his head: no metres, far places only at a start, the hour once, and what a voice says stays whole', async t => {
  const l = life(t, [[call('feel', { feeling: 'calm', why: 'the pool' })]])
  l.world.hear('It is 4.0 m, and the pool is 3.0 m, to your left', 'Eve')
  await l.mind.think()
  assert.match(l.told(), /"It is 4\.0 m, and the pool is 3\.0 m, to your left"/); assert.match(l.told(), /great tree \(far away, /); assert.match(l.told(), /It is day 1, in the morning/)
  await l.mind.think()
  assert.doesNotMatch(l.told(), /great tree \(|\d m,|It is day|\d\d:\d\d/)
  l.clock.at += HOUR
  await l.mind.think()
  assert.match(l.told(), /It is day 1, in the morning/)
})

test('an older life starts, keeps all, and its tastes begin with what it remembers', async t => {
  const l = life(t)
  l.memory.keep({ at: l.clock.at - 3 * DAY, text: 'I was happy here.', kind: 'kept', place: 'pool', feeling: 'happy', mood: 90, strength: 0.6 }); l.world.writeDiary('mine'); l.world.stop()
  for (const f of ['tastes.json', 'will.json', 'senses.json']) assert(!existsSync(join(l.dir, f)))
  const b = life(t, [], { dir: l.dir, at: l.clock.at })
  assert.equal(b.world.state.diary[0]!.text, 'mine'); assert.equal(b.memory.moments.length, 1); assert.equal(b.memory.tastes.all[0]!.key, 'place:pool')
  await b.mind.think()
  assert(readdirSync(l.dir).filter(f => /tastes|will|senses/.test(f)).length === 3)
})

test('a walk to the water does not come up by itself', t => {
  const l = life(t), w = new Will(newDir()), now = l.clock.at, s = l.world.state, said: string[] = []
  l.memory.keep({ at: now, text: 'Walked to the pool', kind: 'small', place: 'pool', feeling: 'calm', mood: 60, strength: 0.3 }); l.memory.keep({ at: now, text: 'Built the fence', kind: 'happened', place: 'pool', feeling: 'calm', mood: 60, strength: 0.8 })
  w.after([], [], 'pool', now)
  for (let i = 13; i < 60; i++) { s.fun = { at: now + i * HOUR, level: 80 }; const p = w.passing(s, l.memory, 'pool', now + i * HOUR, new Set(), () => undefined); w.told(); if (p) said.push(p) }
  assert(said.some(p => /For no reason.*Built the fence/.test(p))); assert(!said.some(p => /Walked to the pool/.test(p)))
})
