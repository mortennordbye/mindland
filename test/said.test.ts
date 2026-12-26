/** One voice for all parts: what he hears in one look, that he hears it once, and that it costs nothing when no part is on. */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, test, type TestContext } from 'node:test'
import './home.ts'
import { quiet } from './quick.ts'
import { faults } from '../src/server/faults.ts'
import type { Fact, Part } from '../src/server/part.ts'
import { ADVICE, isFact, MOST_LINES, MOST_SAID, MOST_WORDS, Said } from '../src/server/said.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { setGrow, type Grow } from '../src/shared/grow.ts'
import type { State } from '../src/shared/state.ts'

const T0 = Date.UTC(2026, 10, 2, 1), S = {} as State, NEW: Grow[] = ['hangs', 'learns', 'lore', 'trails', 'other', 'sprout', 'swift']
const newDir = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-said-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
afterEach(() => { setGrow([]); faults.goOn = false })
/** A part that says these facts, and remembers what reached him. */
const part = (name: Grow, facts: Fact[]) => { const heard: string[] = []; return { name, facts, heard, tell(): Fact[] { return this.facts }, told(k: readonly string[]) { heard.push(...k) }, held() {}, wentBack() {}, close() {} } }
const fact = (key: string, weight = 0.5, text = 'The grass lies flat here.', again?: number): Fact => ({ key, text, weight, ...(again && { again }) })
const life = (t: TestContext, grow: Grow[]) => { setGrow(grow); const clock = { now: T0 }, dir = newDir(t), w = new World(dir, () => clock.now, { now: () => clock.now, after: () => () => {}, wait: () => Promise.resolve() }); t.after(() => w.stop()); return { w, dir, clock } }

test('the heaviest first, one line from one part, and never more than the lines and the words of one look', t => {
  const said = new Said(newDir(t)), long = `The grass lies ${'flat and wet and '.repeat(9)}cold.`
  const parts = [part('hangs', [fact('a', 0.1), fact('b', 0.9, 'The herbs are dry.')]), part('learns', [fact('c', 0.5, 'The fish stand still.')]), part('lore', [fact('d', 0.7, 'You know where reeds grow.')]), part('trails', [fact('e', 0.6, 'The path is bare earth.')])]
  assert.deepEqual(said.lines(parts, S, T0), ['The herbs are dry.', 'You know where reeds grow.', 'The path is bare earth.'])
  assert.equal(MOST_LINES, 3); assert(long.length < 200)
  const words = said.lines([part('hangs', [fact('x', 1, long)]), part('learns', [fact('y', 0.9, long)]), part('lore', [fact('z', 0.1)])], S, T0)
  assert.deepEqual(words, [long, 'The grass lies flat here.']); assert(words.join(' ').split(' ').length <= MOST_WORDS)
})

test('no two about one place in one look: the lighter one waits for the next', t => {
  const said = new Said(newDir(t)), about = (key: string, weight: number, text: string, ...spots: [number, number][]): Fact => ({ key, text, weight, spots })
  const all = [part('trails', [about('path', 0.6, 'The path is bare earth.', [0, 0], [40, 0])]), part('sprout', [about('green', 0.5, 'The grass stands thick.', [43, 4])]), part('lore', [about('reeds', 0.3, 'You know where reeds grow.', [80, 0])]), part('hangs', [fact('herbs', 0.2, 'The herbs are dry.')])]
  assert.deepEqual(said.lines(all, S, T0), ['The path is bare earth.', 'You know where reeds grow.', 'The herbs are dry.']); said.told(T0)
  assert.deepEqual(said.lines(all, S, T0), ['The grass stands thick.'])
})

test('a fact counts as heard only after told(), then never again, or again after its hours', t => {
  const said = new Said(newDir(t)), once = part('lore', [fact('once')]), again = part('trails', [fact('again', 0.4, 'The path is bare.', 24)]), all = [once, again]
  assert.equal(said.lines(all, S, T0).length, 2); assert.equal(said.lines(all, S, T0).length, 2, 'it did not reach him, so it comes once more'); assert.deepEqual(once.heard, [])
  said.told(T0); assert.deepEqual([once.heard, again.heard], [['once'], ['again']])
  assert.deepEqual(said.lines(all, S, T0 + 23 * HOUR), []); assert.deepEqual(said.lines(all, S, T0 + 24 * HOUR), ['The path is bare.'])
  said.lines([], S, T0 + 24 * HOUR); said.told(T0 + 24 * HOUR); assert.deepEqual(again.heard, ['again'], 'a look without these lines takes them back')
  once.facts = [fact('constructor')]; assert.equal(said.lines([once], S, T0).length, 1)
})

test('no number, no software word and no advice: such a fact is left out and counted once', t => {
  const said = new Said(newDir(t)), bad = ['You see 3 fish.', 'The model is here.', 'You could go there.', 'It is better here.', 'You must not go.', 'the grass is flat.']
  for (const text of bad) assert(!isFact(text), text)
  for (const w of ['should', 'could', 'must', 'maybe', 'perhaps', 'need', 'better', 'try', 'now']) assert(ADVICE.test(`It ${w.toUpperCase()} be.`), w)
  assert(isFact('You know where the bitter mushroom stands.')); assert.equal(said.refused, 0)
  const p = part('lore', bad.map((text, i) => fact(`bad ${i}`, 1, text)))
  for (let i = 0; i < 3; i++) assert.deepEqual(said.lines([p], S, T0), [])
  assert.equal(said.refused, bad.length)
})

test('its file: none before the first fact, a cap, an unknown field stays, and time that was no time for him moves it', t => {
  const dir = newDir(t), file = join(dir, 'said.json'), p = part('lore', [])
  const read = () => { const w = new Said(dir); w.close(); return JSON.parse(readFileSync(file, 'utf8')) as { said: Record<string, number>; more?: number } }
  const said = new Said(dir); said.lines([p], S, T0); said.told(T0); said.held(HOUR)
  writeFileSync(file, JSON.stringify({ v: 1, more: 7, said: { old: T0 } }), { flag: 'wx' }); assert.equal(read().more, 7) // wx: it throws when there is a file already
  const has = new Said(dir), may = (now: number) => has.may(fact('old', 1, undefined, 10), now)
  assert(!may(T0 + 9 * HOUR) && may(T0 + 10 * HOUR)); has.held(5 * HOUR); assert(!may(T0 + 14 * HOUR) && may(T0 + 15 * HOUR)); has.wentBack(T0, 5 * HOUR); assert(may(T0 + 10 * HOUR))
  has.heard(p, Array.from({ length: MOST_SAID }, (_, i) => `k${i}`), T0 + DAY)
  assert(has.may(fact('old'), T0 + DAY), 'the oldest one goes first'); assert(!has.may(fact('k0'), T0 + DAY))
})

test('in his world: a line reaches him with told(), and none of them comes when it hurts', t => {
  const { w, dir, clock } = life(t, ['drive', 'needs', 'lore']), TEXT = 'You know where reeds grow.', p = w.grown.part('lore')!, heard: string[] = []
  Object.assign(p, { tell: () => [fact('reeds', 1, TEXT)], told: (k: string[]) => { heard.push(...k) } })
  assert(w.describe(true).includes(TEXT)); assert(w.describe(true).includes(TEXT)); assert.deepEqual(heard, [])
  Object.assign(w.state.body, { food: 0, water: 0, health: 30 }); const hurt = w.describe(true)
  assert(w.grown.needs!.quiet, 'it hurts'); assert(!hurt.includes(TEXT)); w.told(); assert.deepEqual(heard, [], 'what he did not hear is not told')
  Object.assign(w.state.body, { food: 90, water: 90, health: 100 }); clock.now += HOUR / 10
  for (let i = 0; i < 6 && !heard.length; i++) { w.describe(); clock.now += HOUR / 10 }
  assert.deepEqual(heard, ['reeds']); assert(!w.describe().includes(TEXT))
  w.save(); assert.equal(typeof JSON.parse(readFileSync(join(dir, 'said.json'), 'utf8')).said.reeds, 'number')
})

test('the parts hear each event once, also one that a part makes, and a part that breaks is quiet from then on', t => {
  const { w } = life(t, NEW), saw: (string | undefined)[] = [], learns = w.grown.part('learns')!, lore = w.grown.part('lore')!
  assert.deepEqual(w.grown.parts.map(p => p.name), ['hangs', 'learns', 'sprout', 'lore', 'trails', 'other', 'swift'])
  learns.pulse = (_s, _now, e) => { if (e === 'Sang') w.changed('Heard a bird') }
  lore.pulse = (_s, _now, e) => { saw.push(e) }
  w.changed('Sang'); assert.deepEqual(saw, ['Sang', 'Heard a bird']); w.changed(); assert.equal(saw.length, 3)
  let times = 0; faults.goOn = true; const { error } = console, log: unknown[] = []; console.error = (...a) => { log.push(a) }
  try { lore.pulse = () => { times++; throw new Error('broken') }; w.changed('Sang'); w.changed('Sang') } finally { console.error = error }
  assert.equal(times, 1); assert.equal(log.length, 1); assert.equal(w.grown.by('lore', () => 1), undefined); assert.equal(w.grown.by('learns', () => 1), 1)
})

test('a window gets what stands in the land, the same object as long as it is the same', t => {
  const { w } = life(t, ['trails', 'other']); assert.deepEqual(w.next, {})
  let lines = { key: 'a', lines: [] }; w.grown.part('trails')!.shows = () => lines
  const { next } = w.next; assert.equal(next!.trails, lines); assert.equal(w.next.next, next); assert(!('other' in next!))
  lines = { key: 'b', lines: [] }; assert.notEqual(w.next.next, next)
})

test('off is nothing: no part, no voice, no file, and a pulse that costs nothing', t => {
  const { w, dir } = life(t, ['drive', 'needs']), g = w.grown
  assert.equal(g.parts.length, 0); assert.equal(g.said, undefined); assert.deepEqual(w.next, {}); assert.deepEqual(g.facts(w.state, T0, false), [])
  w.changed('Sang'); w.describe()
  for (const n of ['said', ...NEW]) assert(!existsSync(join(dir, `${n}.json`)), n)
  const ms = quiet(() => { for (let i = 0; i < 100_000; i++) g.pulse(w.state, T0, 'Sang') }); assert(ms < 20, `100000 pulses took ${ms} ms`)
})
