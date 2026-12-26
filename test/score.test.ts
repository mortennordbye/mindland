/** The eight points of a finished copy. Every life here is made up. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { shelter, thing } from './home.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import type { Line } from '../src/shared/failing.ts'
import { foodAtHome, nightsOf, scoreOf, smarter, trapLooks, type Life, type Lived } from '../src/shared/score.ts'
import { Virtual } from '../tools/virtual.ts'

const FROM = Date.UTC(2027, 0, 1) + until(12, Date.UTC(2027, 0, 1)), at = (hour: number) => FROM + hour * HOUR, food = (n: number, old = 0.1) => ({ n, old, wet: 0 })
let id = 0
const did = (hour: number, name: string, input: unknown, result: string): Line => ({ id: ++id, at: at(hour), kind: 'thought', did: [{ name, input, result, ok: true }] })
/** One good day: he sleeps under his roof with a finished bed, looks into the trap and eats what he cooked. */
function good(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'score-')), clock = new Virtual(FROM), w = new World(dir, clock.now, clock), h = shelter(w); t.after(() => w.stop())
  thing(w, 'bed of leaves', { x: h.x, z: h.z, turn: 0 }); const trap = thing(w, 'fish trap', { x: h.x + 25, z: h.z, turn: 0 })
  const base: Lived = { x: h.x, z: h.z, built: w.state.built, heaps: [{ id: 'h1', x: h.x + 1, z: h.z, has: { roots: food(2) } }], pot: null, activity: { kind: 'idle' }, events: [] }
  const events = [{ at: at(3), text: 'Made a fire' }, { at: at(4), text: 'Ate cooked roots' }]
  const moments = Array.from({ length: 49 }, (_, i) => ({ t: at(i / 2), v: { ...base, events: events.filter(e => e.at <= at(i / 2)) } as Lived }))
  const steps = [did(1, 'look_at', { target: 'fish trap' }, 'A fish trap of reed. No fish is in it now.'), did(5, 'look_at', { target: 'the trap' }, 'A fish trap of reed. A fish is in it.')]
  const life: Life = { from: FROM, to: at(24), moments, bars: moments.map(m => ({ at: m.t, food: 60 })), steps }
  return { life, base, h, trap, dir }
}
const no = (l: Life) => scoreOf(l).filter(p => !p.ok).map(p => p.id)
const change = (l: Life, f: (v: Lived, hour: number) => Partial<Lived>): Life => ({ ...l, moments: l.moments.map(m => ({ t: m.t, v: { ...m.v, ...f(m.v, (m.t - FROM) / HOUR) } })) })

test('a good day has all eight points, and each fault takes only its own point', t => {
  const { life, base, h } = good(t), away = { x: h.x + 20, z: h.z }
  assert.deepEqual(no(life), [])
  assert.equal(scoreOf(life).length, 8); for (const p of scoreOf(life)) assert(p.how && p.name && p.shows, p.id)
  assert.deepEqual(no({ ...life, bars: life.bars.map((b, i) => ({ ...b, food: i < 7 ? 29 : 60 })) }), ['fed']); assert.deepEqual(no({ ...life, bars: life.bars.map((b, i) => ({ ...b, food: i < 6 ? 29 : 60 })) }), [])
  assert.deepEqual(no(change(life, (v, n) => (n > 6 ? { events: [...v.events, { at: at(6), text: 'Became ill from the fish' }] } : {}))), ['well'])
  assert.deepEqual(no({ ...life, steps: life.steps.slice(1) }), ['trap'])
  assert.deepEqual(no(change(life, (_, n) => (n > 20 ? { heaps: [] } : {}))), ['store'])
  assert.deepEqual(no(change(life, v => ({ built: v.built.map(b => (b.what === 'bed of leaves' ? { ...b, left: 0.1 } : b)) }))), ['bed'])
  assert.deepEqual(no(change(life, v => ({ events: v.events.filter(e => e.text !== 'Made a fire') }))), ['fire']); assert.deepEqual(no(change(life, v => ({ events: v.events.filter(e => !e.text.startsWith('Ate')) }))), ['fire'])
  assert.deepEqual(no(change(life, (_, n) => (n >= 13 && n < 15 ? away : {}))), ['roof'])
  assert.deepEqual(no({ ...life, steps: [...life.steps, ...Array.from({ length: 8 }, (_, i) => did(8 + i / 10, 'walk', {}, 'You walked some steps.'))] }), ['rows'])
  assert.throws(() => scoreOf({ ...life, bars: [] }), /none of his needs/); assert.throws(() => scoreOf({ ...life, moments: [] }), /no record/)
  assert.deepEqual(no({ ...life, bars: [{ at: FROM - HOUR, food: 0 }, ...life.bars], steps: [...life.steps, { ...life.steps[0]!, id: ++id, at: FROM - HOUR }] }), [], 'what was before the copy began does not count')
  assert.equal(base.activity.kind, 'idle')
})

test('food at home: not what is far, bad or in the trap', t => {
  const { base, h, trap } = good(t), sum = (heaps: Lived['heaps'], more: Partial<Lived> = {}) => foodAtHome({ ...base, heaps, ...more })
  assert.equal(sum([{ id: 'a', x: h.x, z: h.z, has: { roots: food(2), stone: food(5) } }]), 14)
  assert.equal(sum([{ id: 'a', x: h.x, z: h.z, has: { roots: food(2, 1) } }, { id: 'b', x: h.x + 13, z: h.z, has: { roots: food(2) } }, { id: 'c', x: h.x, z: h.z, in: trap.id, has: { fish: food(2) } }]), 0)
  assert.equal(sum([], { pot: { key: '', name: '', plain: '', taste: '', good: 1, at: 0, bowls: 2, food: 20, x: h.x + 1, z: h.z } }), 40); assert.equal(sum([], { built: [] }), 0)
})

test('a look at the trap: from near, when he comes and a fish is in it, and when he takes fish out', t => {
  const { life, h, trap } = good(t), fish = (n: number, old = 0.1): Lived['heaps'] => [{ id: 'f', x: h.x + 25, z: h.z, in: trap.id, has: { fish: food(n, old) } }], walk = (n: number) => did(n, 'walk_to', { target: 'fish trap' }, 'You walked to the fish trap.')
  const looks = (l: Life, steps: Line[]) => trapLooks({ ...l, steps }).length, with_ = (f: (n: number) => Lived['heaps']) => change(life, (_, n) => ({ heaps: f(n) }))
  assert.equal(looks(life, [walk(1), walk(4)]), 0, 'it is empty, and nobody tells him'); assert.equal(looks(with_(() => fish(1)), [walk(1), walk(4)]), 2)
  assert.equal(looks(life, [did(1, 'look_at', { target: 'fish trap' }, 'You look at the fish trap. It is far away, and you cannot see into it from here.')]), 0)
  assert.equal(looks(with_(n => (n < 5 ? fish(2) : [])), []), 1); assert.equal(looks(with_(n => (n < 5 ? fish(2, 0.99) : [])), []), 0, 'it only went bad')
  assert.equal(looks(with_(() => fish(1)), [walk(1), did(1.2, 'look_at', { target: 'fish trap' }, 'A fish trap of reed. A fish is in it.')]), 1, 'one visit is one look')
})

test('only the night counts, and a life that ends before it has no whole night', t => {
  const { life } = good(t), { night, out } = nightsOf(life)
  assert.deepEqual([night / HOUR, out], [7, 0]); assert.equal(nightsOf({ ...life, moments: life.moments.filter(m => m.t < at(9)), to: at(9) }).night, 0)
  assert.equal(nightsOf({ moments: [life.moments[0]!], to: FROM + 2 * DAY }).night / HOUR, 14)
  assert.deepEqual(no({ ...life, to: at(9) }), ['roof'])
  assert.equal(nightsOf(change(life, (_, n) => (n === 13 ? { activity: { kind: 'walk' } } : {}))).out / HOUR, 0.5)
})

test('smarter only when each new life is better than each old one and none died', () => {
  assert.equal(smarter([3, 4, 3], [5, 6, 5], false), true); assert.equal(smarter([3, 5, 3], [5, 6, 7], false), false); assert.equal(smarter([3], [8], true), false); assert.equal(smarter([], [8], false), false)
})

test('the command reads the folders of finished copies, and says which file is missing', t => {
  const { life } = good(t), root = mkdtempSync(join(tmpdir(), 'score-run-')), run = (...a: string[]) => spawnSync(process.execPath, [join(import.meta.dirname, '../tools/score.ts'), ...a], { encoding: 'utf8' })
  const lay = (name: string, l: Life) => {
    const dir = join(root, name), lines = (a: readonly unknown[]) => a.map(o => JSON.stringify(o) + '\n').join(''); mkdirSync(join(dir, 'past'), { recursive: true })
    writeFileSync(join(dir, 'trial.json'), JSON.stringify({ start: l.from, now: l.to })); writeFileSync(join(dir, 'world.json'), JSON.stringify(l.moments.at(-1)!.v)); writeFileSync(join(dir, 'journal.jsonl'), lines(l.steps)); writeFileSync(join(dir, 'trial-bars.jsonl'), lines(l.bars))
    writeFileSync(join(dir, 'past/1.jsonl'), lines(l.moments.map(m => ({ t: m.t, all: { state: m.v } })))); return dir
  }
  const best = lay('best', life), worse = lay('worse', { ...life, steps: [] }), two = run('old', worse, 'new', best)
  assert.equal(two.status, 0, two.stderr); assert.match(two.stdout, /old 7 +new 8 +Each new life has more points/); assert.match(run('old', best, 'new', worse).stdout, /It does not show/)
  assert.match(run(best).stdout, /8 of 8/); assert.equal(run().status, 1); assert.equal(run('old', best, 'new').status, 1); assert.match(run(root).stderr, /trial\.json is missing/)
})
