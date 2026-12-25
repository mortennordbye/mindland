/** The lab: lives without a model through the real Mind, and the one measure. All later work is judged by it, so it must be the same each time and hard to fool. */
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import './tmp.ts'
import { checkFolder, mainOf, realFolders } from '../tools/trial.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import type { Kind } from '../src/shared/matter.ts'
import { FEELS, NEED_KEYS, needLines, STRAYS, strays, TOMORROW, type NeedNow, type NeedStep } from '../src/shared/need.ts'
import { unsureSays, type Tie } from '../src/shared/ties.ts'
import { careOf, middle, rules, table, type Care, type Row } from '../tools/care-report.ts'
import { live } from '../tools/grow-lives.ts'
import { measure, shared, stepsOf } from '../tools/measure.ts'
import { careIn, heardIn, legOf, POLICIES, type Policy } from '../tools/minds.ts'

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
  // An answer that the mind threw away stands in the log with its acts, but without what came of them.
  const saved = folder(); mkdirSync(saved); writeFileSync(join(saved, 'journal.jsonl'), [{ id: 1, kind: 'thought', did: [{ name: 'sleep', input: {} }] }, { id: 2, kind: 'thought', did: [{ name: 'drink', input: {}, result: 'There is no water within reach.', ok: true }, { name: 'rest', input: { minutes: 5 } }] }].map(o => JSON.stringify(o)).join('\n'))
  const moves = POLICIES.replay({ from: saved }); assert.deepEqual([0, 1].map(n => moves(null as never, () => 0, n)), [[], [{ name: 'drink', input: {} }]])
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
  // A name that he gives adds words to the table, and nothing new to his world.
  const had = kind('~1', ['clay'], 1), twin = kind('~2', ['clay'], 1, { hard: 0.1 })
  assert.equal(m([had, { ...twin, named: 'glim', one: 'glim', many: 'glims', before: ['hard lump', 'hard lumps'] }]).n, 1)
})

test('laws, walls, ground, wishes and the bars', () => {
  const at = (JSON.parse(readFileSync(join(import.meta.dirname, 'saves/v5/world.json'), 'utf8')) as { body: { at: number } }).body.at, area = (o: object) => ({ v: 1, i: 0, j: 0, high: {}, laid: {}, hue: {}, ...o })
  const wish = (id: number, is: string, plan?: object[]) => ({ id, at, text: `w${id}`, when: '', due: null, is, ended: null, met: at, ...(plan && { plan }) })
  const m = measure(life({
    'laws.json': { v: 1, next: 3, laws: [{ id: 'j:1', used: 2 }, { id: 'j:2', used: 0 }], canon: { 'c:dry': { used: 1 }, 'c:off': { used: 0, off: true } }, open: [{}, {}, {}] }, 'matter.json': { v: 1, next: 2, kinds: [kind('~1', ['clay'], 1, { law: 'c:burn' })] },
    'area.0_0.json': area({ high: { '1,1': 0.2, '1,2': 0 }, laid: { '1,1': 'stone', '3,3': 'stone' } }), 'area.-1_2.json': area({ hue: { '5,5': 'red' } }), 'area.note.json': 'no area',
    'wishes.json': { next: 9, wishes: [wish(1, 'done', [{ text: 'a' }]), wish(2, 'open', [{ text: 'a' }]), wish(3, 'done'), wish(4, 'dropped', [])] },
    'trial-bars.jsonl': `${[[at - HOUR, 80, 60, 'sleep'], [at, 20, 40, 'walk'], [at + HOUR, 0, 0, 'idle']].map(([at, fun, mood, does]) => JSON.stringify({ at, fun, mood, does })).join('\n')}\n{"at":`,
  }))
  assert.deepEqual([m.laws, m.walls, m.ground], [3, 3, 0.75]) // a law counts when it was used
  assert.deepEqual(m.goals, { set: 2, done: 1 }); assert.deepEqual([m.fun, m.mood], [{ mean: 50, awake: 20, low: 20 }, { mean: 50, low: 40 }])
})

test('an act counts when the world began it', () => {
  const step = (id: number, did: object[]) => JSON.stringify({ id, at: id, kind: 'thought', mood: 50, feeling: '', place: '', did, tokens: { new: 100 * id, cached: 50, out: 9 } })
  const d = (name: string, result?: string, ok = true) => ({ name, input: {}, ...(result && { result, ok }) }), dir = life()
  rmSync(join(dir, 'journal'), { recursive: true, force: true })
  writeFileSync(join(dir, 'journal.jsonl'), [step(1, [d('try', 'It holds.')]), step(1, [d('try', 'It holds.'), d('try', 'You have no clay in your paws or beside you.'), d('try', 'It did not work.')]), step(2, [d('walk_to', 'You walked to the pool.'), d('walk_to', 'You are already at the pool.'), d('say', 'You spoke aloud.'), d('try'), d('eat', 'x', false)])].join('\n'))
  const m = measure(dir)
  assert.deepEqual([m.acts, m.tries, m.walks], [3, 2, 1]); assert.deepEqual(m.request, { mean: 200, most: 250 })
  // Where the log has the mark of the world, the words of the answer do not count. An act of a moment has no such mark.
  const b = (name: string, result: string, begun: boolean, ok = true) => ({ name, input: {}, result, ok, begun })
  writeFileSync(join(dir, 'journal.jsonl'), step(1, [b('try', 'There is no fire here that burns.', true), b('try', 'Somebody wrote a new sentence for a refusal.', false), b('walk_to', 'You walked to the pool.', true), b('turn', 'You turned.', false), b('put_down', 'You carry nothing.', false)]))
  const n = measure(dir); assert.deepEqual([n.acts, n.tries, n.walks], [3, 1, 1])
})

test('a law counts when the log says that it answered a try, whatever the book says', () => {
  const dir = life({ 'laws.json': { v: 1, laws: [{ id: 'j:1', used: 9 }, { id: 'j:2', used: 9 }], open: [] } })
  assert.equal(measure(dir).laws, 2)
  writeFileSync(join(dir, 'journal.jsonl'), [1, 2].map(id => JSON.stringify({ id, at: id, kind: 'event', mood: 50, text: 'A law answered.', law: 'j:1' })).join('\n'))
  assert.equal(measure(dir).laws, 1)
})

test('how much two lives share', () => {
  const m = (...kinds: Kind[]) => measure(life({ 'matter.json': { v: 1, next: 9, kinds } })), of = (id: string, is: string, more: Partial<Kind> = {}) => kind(id, ['clay'], 1, { is, ...more })
  const glass = { hard: 0.8, clear: 0.9 }, lime = { hard: 0.1, bites: 0.7 }, soap = { soft: 0.6, dissolves: 0.8 }, a = m(of('~1', 'glass', glass), of('~2', 'quicklime', lime))
  assert.equal(shared(a, a), 1); assert.equal(shared(a, m(of('~1', 'soap', soap))), 0); assert.equal(shared(m(), m()), 0)
  const b = m(of('~5', 'glass', glass), of('~6', 'soap', soap)); assert.equal(shared(a, b), 1 / 3); assert.equal(shared(b, a), 1 / 3)
  // A judge that says it in other words, or with numbers a little apart, makes no other world. The same word is enough too.
  assert.equal(shared(a, m(of('~1', 'clear melted sand', { hard: 0.86, clear: 0.84 }), of('~2', 'burnt chalk', lime))), 1)
  assert.equal(shared(m(of('~1', 'glass', glass)), m(of('~1', 'glass', soap))), 1)
  assert.equal(shared(m(of('~1', 'glass', glass)), m(of('~1', 'red glass', { ...glass, hue: 'red' }))), 0)
})

test('the real life is known from every checkout', () => {
  const main = realpathSync(mkdtempSync(join(all, 'main-'))), tree = join(main, '.claude/worktrees/one'), far = join(all, 'elsewhere'), git = (cwd: string, ...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, stdio: 'pipe' })
  git(main, 'init', '-q'); git(main, 'commit', '-q', '--allow-empty', '-m', 'x'); git(main, 'worktree', 'add', '-q', tree)
  mkdirSync(join(main, 'data')); writeFileSync(join(main, '.env'), `RACCOON_NAME=x\nDATA_DIR="${far}"\n`)
  assert.equal(mainOf(tree), main); assert.equal(mainOf(main), main); assert.equal(mainOf(all), all)
  for (const at of [tree, main]) {
    const real = realFolders(at, { BACKUP_DIR: join(all, 'second') })
    for (const f of [join(main, 'data'), join(main, 'data/new'), main, far, join(far, 'in'), join(all, 'second')]) assert.throws(() => checkFolder(f, real), /belongs to the real raccoon/, `${f} from ${at}`)
    checkFolder(join(main, 'trials/one'), real); checkFolder(join(tree, 'new'), real)
  }
  const DATA = join(main, 'DATA'); if (existsSync(DATA)) assert.throws(() => checkFolder(DATA, realFolders(tree, {})), /real raccoon/) // a Mac: the same folder
  // This checkout itself, wherever the test runs.
  assert.throws(() => checkFolder(join(mainOf(ROOT), 'data')), /real raccoon/)
  // A worktree whose main checkout is gone: nobody knows where he lives, so nothing begins.
  const lost = folder(); mkdirSync(lost); writeFileSync(join(lost, '.git'), 'gitdir: /nowhere/at/all\n'); assert.throws(() => realFolders(lost))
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

test('each word about his body and his things is known, and other lines are not', () => {
  const at = 40 * DAY
  for (const key of NEED_KEYS) for (const step of [1, 2, 3, 4] as NeedStep[]) for (let pulse = 0; pulse < 12; pulse++) {
    const o: NeedNow = { key, step, since: at, pulse, at: at + pulse * HOUR, level: 5, before: 12 }, [text] = needLines([o]), [l, ...more] = careIn([text!])
    assert(l && !more.length, text); assert.deepEqual([l.kind, l.key, l.step], ['need', key, step === 4 && !FEELS[key].steps.critical ? 3 : step], text)
  }
  for (const key of NEED_KEYS) for (let n = 0; n < STRAYS.length; n++) assert.equal(careIn([strays(key, 'the drying rack', n)])[0]?.kind, 'strays')
  for (const t of TOMORROW.flatMap(o => o.says)) assert.equal(careIn([t])[0]?.kind, 'tomorrow')
  for (const key of NEED_KEYS) for (const t of FEELS[key].eases) assert.equal(careIn([t])[0]?.kind, 'relief')
  const tie: Tie = { id: 'b1', name: 'fish trap', x: 0, z: 0, since: at, worth: 0.6, at, gave: {}, seen: at, look: 'd:4|k:1', n: 0, runs: [] }
  for (const look of ['d:4|k:1', 'd:4|h fish:1|k:1', 'b:2']) for (let n = 0; n < 3; n++) for (const made of [true, undefined]) { const t = unsureSays({ ...tie, look, n, ...(made && { made }) }, undefined, at + DAY); assert.equal(careIn([t])[0]?.kind, 'thing', t) }
  assert.equal(careIn(['It is morning. You meant this for each morning: look into the fish trap.'])[0]?.kind, 'meant')
  // The old words stand together in one line.
  assert.deepEqual(careIn(['Your eyes close by themselves. You are hungry. You are dirty. You are wet.']).map(l => [l.key, l.step, l.new_]), [['food', 2, false], ['clean', 2, false], ['sleep', 2, false]])
  assert.equal(careIn(['You have not looked into your fish trap today.'])[0]?.kind, 'thing')
  assert.deepEqual(careIn(['It is day 5, in the morning.', 'A fish trap of vine. A fish is in it.', 'You walked to the fish trap.', 'You feel good.', 'It is cool and it rains.', 'What you work on now is wish 1.']), [])
})

test('what the last request told him, and nothing from the night', () => {
  const p = (content: unknown, more = {}) => ({ model: 'm', max_tokens: 1, messages: [{ role: 'user', content: 'old' }, { role: 'user', content }], ...more }) as Parameters<typeof heardIn>[0]
  assert.deepEqual(heardIn(p([{ type: 'tool_result', tool_use_id: 'a', content: 'You drank.' }, { type: 'text', text: 'One.\nTwo.' }], { tools: [{ name: 'eat', input_schema: { type: 'object' } }] })), { lines: ['One.', 'Two.'], came: ['You drank.'], tools: new Set(['eat']) })
  assert.equal(heardIn(p('x', { output_config: { format: { type: 'json_schema', schema: {} } } })), undefined)
})

test('a keeper makes a trap on his first day and takes his fish out of it, and a worker forgets it', async () => {
  const { dir } = await run(POLICIES.keeper(), 3), did = (dir: string) => { const all = thoughts(dir), from = all[0]!.at; return all.flatMap(s => (s.did ?? []).map(d => ({ day: (s.at - from) / DAY, ...d }))) }, all = did(dir)
  const made = all.find(d => d.name === 'try' && (d.input as { idea?: string }).idea === 'fish trap' && d.begun); assert(made && made.day < 1)
  assert(all.some(d => d.name === 'wish' && (d.input as { when?: string }).when === 'each morning')); assert(all.filter(d => d.name === 'look_at' && /fish trap/.test(JSON.stringify(d.input))).length >= 2)
  assert(all.some(d => d.name === 'eat' && /^You ate \d+ fish/.test(d.result ?? '')))
  const other = did((await run(POLICIES.worker(), 3)).dir); assert(other.some(d => d.begun && (d.input as { idea?: string }).idea === 'fish trap')); assert(!other.some(d => d.name === 'look_at' || d.name === 'wish'))
})

test('the one who is as he was makes a plan, ticks its steps off and looks at things a lot', async () => {
  const { dir } = await run(POLICIES.real(), 2), did = thoughts(dir).flatMap(s => s.did ?? []), n = (name: string) => did.filter(d => d.name === name).length
  assert(n('wish') >= 1 && n('change_wish') >= 2); assert(n('look_at') / did.length > 0.12 && n('look_at') / did.length < 0.45); assert(did.filter(d => d.name === 'change_wish').every(d => d.ok))
})

test('a life of care is counted, its season is another one, and its purse gets empty by numbers only', async () => {
  const o = { policy: 'worker', grow: 'drive', days: 1.5, seed: 420, life: 1 } as const, a = await careOf(o), poor = await careOf({ ...o, from: 31 })
  assert(Math.abs(a.days - 1.5) < 0.02 && !a.died && a.acts > 50 && a.thoughts > 50); assert(Math.abs(a.usd - a.thoughts * 3 * 0.0007) < 1e-9)
  assert(a.lines > 0 && a.again <= a.lines && a.still > 0 && a.still < 3 && a.low < 60); assert.notDeepEqual(poor, a); assert.deepEqual(await careOf(o), a)
})

test('the table and its rules', () => {
  const care = (more: Partial<Care> = {}): Care => ({ days: 15, died: false, acts: 100, thoughts: 100, usd: 0.2, hungry: 1, hurts: 1, critical: 0, hours: {}, low: 20, lines: 5, again: 1, most: 2, over: 0, kinds: {}, often: [], fish: [4, 6], waits: [], strong: 4, alone: 2, still: 0.5, ...more })
  const rows = (more: Partial<Care> = {}, worker: Partial<Care> = { hungry: 8 }): Row[] => (['drive', 'drive,needs'] as const).flatMap(grow => [{ policy: 'keeper', grow, season: 'spring', life: 1, care: care(grow === 'drive' ? {} : more) }, { policy: 'worker', grow, season: 'spring', life: 1, care: care(worker) }]), bad = (r: Row[]) => rules(r).filter(o => !o.ok).map(o => o.text)
  assert.deepEqual(bad(rows()), []); assert.equal(rules(rows()).length, 7)
  for (const [more, says] of [[{ died: true }, /no life dies/], [{ acts: 79 }, /acts not under/], [{ hungry: 2.1 }, /hungry hours/], [{ fish: [13, 14] }, /within 12 hours/], [{ fish: [], waits: [30] }, /within 12 hours/], [{ strong: 6 }, /strong on day 5/], [{ strong: undefined }, /strong on day 5/], [{ alone: 6 }, /body alone/], [{ over: 1 }, /new lines/]] as const) { const b = bad(rows(more as Partial<Care>)); assert.equal(b.length, 1, JSON.stringify(more)); assert.match(b[0]!, says) }
  const lines = table(rows()).split('\n'); assert.equal(lines.length, 6); assert(lines.filter(Boolean).every(l => l.length === lines[0]!.length))
  assert.deepEqual([middle([3, 1, 2]), middle([1, 2, 3, 6])], [2, 2.5])
})
