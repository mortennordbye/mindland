/** The lab: lives without a model through the real Mind, and the one measure. All later work is judged by it, so it must be the same each time and hard to fool. */
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { DAY, HOUR } from '../src/shared/clock.ts'
import type { Kind } from '../src/shared/matter.ts'
import { live } from '../tools/grow-lives.ts'
import { measure, shared, stepsOf } from '../tools/measure.ts'
import { legOf, POLICIES, type Policy } from '../tools/minds.ts'

const all = mkdtempSync(join(tmpdir(), 'lab-')), ROOT = join(import.meta.dirname, '..'), TOOL = join(ROOT, 'tools/grow-lives.ts')
after(() => rmSync(all, { recursive: true, force: true }))
let made = 0
const folder = () => join(all, `f${++made}`)
const run = (policy: Policy, days: number, life = 1, dir = folder()) => live({ dir, policy, days, seed: 420, life }).then(m => ({ m, dir }))
const thoughts = (dir: string) => stepsOf(dir).filter(s => s.kind === 'thought')
/** All that he did and what came of it, with the hour. */
const story = (dir: string) => thoughts(dir).map(s => [s.at, s.mood, s.did])
let first: ReturnType<typeof run> | undefined
const tinker = () => (first ??= run(POLICIES.tinkerer(), 2))

test('a walker lives two days through the real tools, and it costs nothing', async () => {
  const { m, dir } = await run(POLICIES.walker(), 2), did = thoughts(dir).flatMap(s => s.did ?? [])
  assert(Math.abs(m.days - 2) < 0.01 && !m.died); assert.equal(m.tries, 0); assert(m.walks > 50 && m.acts > 100)
  assert(did.every(d => typeof d.result === 'string' && d.ok !== undefined)); assert(did.some(d => /^You drank water/.test(d.result!)) && did.some(d => /^You ate /.test(d.result!)) && did.some(d => /^You slept/.test(d.result!)))
  assert(stepsOf(dir).every(s => !s.usd && s.kind !== 'trouble')); assert(!existsSync(join(dir, 'cost.json')))
  assert(stepsOf(dir).some(s => s.kind === 'dream'), 'the night of the real mind came too')
  // The conversation begins again when it is long, as in a paid life. Else the size of a request would say how many thoughts a day has.
  assert(m.request.mean > 2000 && m.request.most < 20_000, JSON.stringify(m.request))
  assert(m.fun.low < m.fun.mean && m.mood.low < m.mood.mean)
})

test('the same life is the same to the last act, and another life is another one', async () => {
  const a = await tinker(), b = await run(POLICIES.tinkerer(), 2)
  assert.deepEqual(b.m, a.m); assert.deepEqual(story(b.dir), story(a.dir)); assert.equal(readFileSync(join(b.dir, 'world.json'), 'utf8'), readFileSync(join(a.dir, 'world.json'), 'utf8'))
  const c = await run(POLICIES.tinkerer(), 0.5, 2); assert.notDeepEqual(story(c.dir).slice(0, 20).map(s => s[2]), story(a.dir).slice(0, 20).map(s => s[2]))
})

test('a tinkerer tries on each day, with acts and things of many kinds, and says no idea of his own', async () => {
  const { dir, m } = await tinker(), from = thoughts(dir)[0]!.at, tries = thoughts(dir).flatMap(s => (s.did ?? []).filter(d => d.name === 'try').map(d => ({ day: Math.floor((s.at - from) / DAY), ...(d.input as { action: string; things: string[]; idea?: string }) })))
  for (const day of [0, 1]) assert(tries.filter(t => t.day === day).length >= 5, `day ${day}`)
  assert(new Set(tries.map(t => t.action)).size > 8); assert(tries.every(t => t.things.length)); assert(m.tries / m.acts > 0.15)
  assert(tries.filter(t => t.idea).length < tries.length / 5) // only the care for his body (a fire) has one
})

test('a replay does the same acts again, and the same comes of them', async () => {
  const { m, dir } = await tinker(), again = await run(POLICIES.replay({ from: dir }), 2)
  assert.deepEqual(story(again.dir), story(dir)); assert.deepEqual(again.m, m)
  assert.throws(() => POLICIES.replay(), /needs the folder/)
})

test('a homebody makes himself a home, and a policy only reads the world', async () => {
  const policy = POLICIES.homebody(), { m, dir } = await run((w, chance, n) => {
    w.making.tries.play.sees('') // the engine makes this empty part of the state when it is read the first time
    const was = JSON.stringify(w.state), moves = policy(w, chance, n)
    assert.equal(JSON.stringify(w.state), was); return moves
  }, 1.2)
  assert(m.tries >= 3)
  const { built } = JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8')) as { built: { what: string; left: number }[] }
  for (const what of ['frame', 'cover', 'bed of leaves']) assert(built.some(b => b.what === what && b.left <= 0), what)
})

test('a fault ends the life with an error, and leaves the program as it was', async () => {
  const { random } = Math, { threadCpuUsage } = process, seed = process.env.SEED, log = console.error
  console.error = () => {}
  try { await assert.rejects(run(() => { throw new Error('broken mind') }, 1), /broken mind/) } finally { console.error = log }
  assert.equal(Math.random, random); assert.equal(process.threadCpuUsage, threadCpuUsage); assert.equal(process.env.SEED, seed)
  const one = run(() => [], 0.05); await assert.rejects(run(() => [], 0.05), /One life at a time/); await one
})

const kind = (id: string, of: string[], depth: number, more: Partial<Kind> = {}): Kind => ({ id, is: `thing ${id}`, one: id, many: id, kg: 0.2, shape: 'lump', depth, of, at: 1, hard: Number(id.slice(1)) / 10, ...more }) as Kind
/** A saved life of version 5, with more files in it. */
function life(files: Record<string, unknown> = {}): string {
  const dir = folder()
  cpSync(join(import.meta.dirname, 'saves/v5'), dir, { recursive: true })
  for (const [f, v] of Object.entries(files)) writeFileSync(join(dir, f), typeof v === 'string' ? v : JSON.stringify(v))
  return dir
}

test('the measure reads a saved life of today, and changes nothing in it', () => {
  const dir = life(), look = () => readdirSync(dir, { recursive: true }).map(f => { const s = statSync(join(dir, String(f))); return [f, s.size, s.mtimeMs] }), was = look(), m = measure(dir)
  assert.deepEqual(look(), was)
  assert(m.days > 0.5 && !m.died && m.acts === 0 && m.mood.mean > 0 && m.fun.low > 0) // that life had no thoughts, only events
  assert.deepEqual([m.kinds, m.depth, m.laws, m.walls, m.ground, m.isOf], [0, 0, 0, 0, 0, []])
  assert(Object.values(m).flatMap(v => (typeof v === 'object' ? Object.values(v) : [v])).every(v => typeof v !== 'number' || Number.isFinite(v)))
  assert.throws(() => measure(folder()), /no life/)
})

test('kinds and depth are counted from what they were made of, and not from what the table says', () => {
  const m = (kinds: Kind[]) => { const { kinds: n, depth, isOf } = measure(life({ 'matter.json': { v: 1, next: 9, kinds } })); return { n, depth, isOf } }
  // Raw nature in the table is not his work.
  assert.deepEqual(m([kind('~1', [], 0), kind('~2', [], 3)]), { n: 0, depth: 0, isOf: [] })
  // Clay is raw, rope is made: a chain through both the id and the real name.
  assert.deepEqual(m([kind('~1', ['clay'], 1), kind('~2', ['~1', 'clay'], 2), kind('~3', ['thing ~2'], 3)]), { n: 3, depth: 3, isOf: ['thing ~1', 'thing ~2', 'thing ~3'] })
  assert.equal(m([kind('~1', ['rope'], 2)]).depth, 2)
  // A table that says too much, and a ring.
  assert.equal(m([kind('~1', ['clay'], 40)]).depth, 1)
  assert(m([kind('~1', ['~2'], 9), kind('~2', ['~1'], 9)]).depth <= 2)
  // Other names for the same thing are one kind.
  assert.equal(m([kind('~1', ['clay'], 1, { hard: 0.5 }), kind('~2', ['clay'], 1, { hard: 0.51, is: 'burnt clay' }), kind('~3', ['clay'], 1, { hard: 0.9 })]).n, 2)
})

test('laws, walls, ground, wishes and the bars', () => {
  const at = (JSON.parse(readFileSync(join(import.meta.dirname, 'saves/v5/world.json'), 'utf8')) as { body: { at: number } }).body.at, area = (o: object) => ({ v: 1, i: 0, j: 0, high: {}, laid: {}, hue: {}, ...o })
  const wish = (id: number, is: string, plan?: object[]) => ({ id, at, text: `w${id}`, when: '', due: null, is, ended: null, met: at, ...(plan && { plan }) })
  const m = measure(life({
    'laws.json': { v: 1, next: 3, laws: [{ id: 'j:1', used: 2 }, { id: 'j:2', used: 0 }], open: [{}, {}, {}] }, 'matter.json': { v: 1, next: 2, kinds: [kind('~1', ['clay'], 1, { law: 'c:burn' })] },
    'area.0_0.json': area({ high: { '1,1': 0.2, '1,2': 0 }, laid: { '1,1': 'stone', '3,3': 'stone' } }), 'area.-1_2.json': area({ hue: { '5,5': 'red' } }), 'area.note.json': 'no area',
    'wishes.json': { next: 9, wishes: [wish(1, 'done', [{ text: 'a' }]), wish(2, 'open', [{ text: 'a' }]), wish(3, 'done'), wish(4, 'dropped', [])] },
    'trial-bars.jsonl': `${[[at - HOUR, 80, 60], [at, 20, 40], [at + HOUR, 0, 0]].map(([at, fun, mood]) => JSON.stringify({ at, fun, mood })).join('\n')}\n{"at":`,
  }))
  assert.deepEqual([m.laws, m.walls, m.ground], [2, 3, 0.75]) // a law counts when it was used
  assert.deepEqual(m.goals, { set: 2, done: 1 }); assert.deepEqual([m.fun, m.mood], [{ mean: 50, low: 20 }, { mean: 50, low: 40 }])
})

test('an act counts when the world began it', () => {
  const step = (id: number, did: object[]) => JSON.stringify({ id, at: id, kind: 'thought', mood: 50, feeling: '', place: '', did, tokens: { new: 100 * id, cached: 50, out: 9 } })
  const d = (name: string, result?: string, ok = true) => ({ name, input: {}, ...(result && { result, ok }) }), dir = life()
  rmSync(join(dir, 'journal'), { recursive: true, force: true })
  writeFileSync(join(dir, 'journal.jsonl'), [step(1, [d('try', 'It holds.')]), step(1, [d('try', 'It holds.'), d('try', 'You have no clay in your paws or beside you.'), d('try', 'It did not work.')]), step(2, [d('walk_to', 'You walked to the pool.'), d('walk_to', 'You are already at the pool.'), d('say', 'You spoke aloud.'), d('try'), d('eat', 'x', false)])].join('\n'))
  const m = measure(dir)
  assert.deepEqual([m.acts, m.tries, m.walks], [3, 2, 1]); assert.deepEqual(m.request, { mean: 200, most: 250 })
})

test('how much two lives share', () => {
  const m = (...isOf: string[]) => ({ ...measure(life()), isOf }), a = m('glass', 'lime')
  assert.equal(shared(a, a), 1); assert.equal(shared(a, m('soap')), 0); assert.equal(shared(a, m('glass', 'soap')), 1 / 3); assert.equal(shared(m('glass'), a), shared(a, m('glass'))); assert.equal(shared(m(), m()), 0)
})

test('a long way is cut where one walk ends', () => {
  assert.deepEqual(legOf([[0, 0], [30, 0]], 10), [10, 0]); assert.deepEqual(legOf([[0, 0], [3, 0], [3, 4]], 10), [3, 4]); assert.deepEqual(legOf([[0, 0], [0, 8], [8, 8]], 10), [6, 8]); assert.deepEqual(legOf([[1, 1]]), [1, 1])
})

test('the lab never lives where somebody lives, and never where a key could be used', async () => {
  const real = folder(), was = process.env.DATA_DIR
  mkdirSync(real); process.env.DATA_DIR = real
  try {
    for (const dir of [real, join(real, 'new')]) await assert.rejects(run(() => [], 1, 1, dir), /belongs to the real raccoon/)
    const tool = (args: string[], env = {}) => { const r = spawnSync(process.execPath, [TOOL, ...args], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, ANTHROPIC_API_KEY: '', MIND: '', ...env } }); return `${r.status} ${r.stderr}` }
    assert.match(tool([`out=${real}`]), /^1 .*belongs to the real raccoon/); assert.match(tool(['policy=replay', `from=${real}`]), /^1 .*belongs to the real raccoon/)
    assert.match(tool([], { ANTHROPIC_API_KEY: 'x', MIND: 'on' }), /^1 The lab has no model/)
    for (const bad of [['policy=wizard'], ['days=0'], ['count=1.5'], ['speed=3'], ['days']]) assert.match(tool(bad), /^1 /, bad.join())
    assert.match(tool(['grow=laws']), /needs "matter"/)
    assert.deepEqual(readdirSync(real), [])
  } finally { if (was === undefined) delete process.env.DATA_DIR; else process.env.DATA_DIR = was }
  await assert.rejects(run(() => [], 1, 1, life()), /not empty/)
  const out = folder(), says = execFileSync(process.execPath, [TOOL, 'policy=walker', 'days=0.1', 'count=2', `out=${out}`], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, ANTHROPIC_API_KEY: '' } })
  assert.match(says, /shared 1 and 2: 0\.00/); assert.deepEqual(says.trim().split('\n').filter(l => l.startsWith('{')).map(l => JSON.parse(l) as object), [1, 2].map(i => measure(join(out, `walker-${i}`))))
})
