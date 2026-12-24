import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Past } from '../src/server/past.ts'
import { heal, keep, keepBefore, list, read, restore } from '../src/server/revisions.ts'
import { finish, refuseNewer, same, STEPS, upgrade, VERSION, versionOf, type Files, type Step } from '../src/server/upgrade.ts'
import { Sense } from '../src/server/wander.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { VERSION as LAND } from '../src/shared/terrain.ts'
import { cut, eachCut } from './cut.ts'
import { known, shape } from '../tools/saves.ts'
import { Virtual } from '../tools/virtual.ts'
import './home.ts' // always the same land

const saves = join(import.meta.dirname, 'saves')
const copyOf = (name: string) => { const dir = join(mkdtempSync(join(tmpdir(), 'ai-up-')), 'life'); cpSync(join(saves, name), dir, { recursive: true }); return dir }
/** A life from before the first number. */
const older = () => { const dir = copyOf('v1'); change(dir, w => { delete w.version }); return dir }
const get = (dir: string, f: string) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as Files
const change = (dir: string, how: (w: Files) => void) => { const w = get(dir, 'world.json'); how(w); writeFileSync(join(dir, 'world.json'), JSON.stringify(w)) }
/** Every file in the folder, without the copies. */
const all = (dir: string) => Object.fromEntries(readdirSync(dir, { recursive: true, withFileTypes: true }).filter(f => f.isFile() && !f.parentPath.includes('revisions')).map(f => [join(f.parentPath, f.name).slice(dir.length), readFileSync(join(f.parentPath, f.name), 'base64')]).sort())
/** A step for the tests that changes two files. */
const next: Step = files => { files['world.json'].hat = 'none'; for (const m of files['memory.json'].moments) m.smell = '' }
const MORE = [...STEPS, next]
const START = `v${VERSION}`

test('there is an example of each version, and he lives a day in each one and is still himself', async t => {
  const names = Array.from({ length: VERSION }, (_, i) => `v${i + 1}`)
  assert.deepEqual(readdirSync(saves).filter(f => f.startsWith('v')).sort(), names.sort(), 'make the example of a new version: npm run saves')
  for (const name of names) await t.test(name, async t => {
    const dir = copyOf(name), was = get(dir, 'world.json'), had = get(dir, 'memory.json'), at: number = was.body.at
    assert.equal(versionOf(was), Number(name.slice(1)))
    assert.equal(heal(dir, at), undefined)
    assert.equal(!!upgrade(dir, keepBefore), versionOf(was) < VERSION)
    assert.equal(list(dir).filter(e => e.why === 'before-upgrade').length, versionOf(was) < VERSION ? 1 : 0)
    // The program was off for 10 hours. That is no time for his body, with a new version or without.
    let seed = 5
    const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647, real = Math.random
    Math.random = chance; t.after(() => { Math.random = real })
    const clock = new Virtual(at + 10 * HOUR), w = new World(dir, clock.now, clock), memory = new Memory(dir), journal = new Journal(dir)
    t.after(() => w.stop())
    const past = new Past(dir, () => ({ name: w.state.name, state: w.state, page: null }), v => v, w)
    w.on('change', past.note)
    const ids = (l: { id: string }[]) => l.map(o => o.id), s = w.state
    assert.deepEqual([s.version, s.name, s.born, ids(s.items), ids(s.built), ids(s.heaps), s.diary, s.carry], [VERSION, was.name, was.born, ids(was.items), ids(was.built), ids(was.heaps), was.diary, was.carry])
    assert(s.body.food >= was.body.food && s.body.water >= was.body.water && s.body.health >= was.body.health, 'the update took nothing from his body')
    assert(journal.steps.length > 10 && past.at(at - 12 * HOUR), 'the log and the past can be read')
    const sense = new Sense(w, chance), end = clock.now() + DAY, before = s.events.at(-1)!.at
    while (clock.now() < end) {
      sense.step()
      await clock.run(clock.now() + 21_000)
      await clock.run(clock.now() + DAY, () => w.state.activity.kind === 'idle' || w.alone)
      w.mine()
    }
    w.save()
    const now = get(dir, 'world.json')
    assert.deepEqual([now.version, now.name, now.born], [VERSION, was.name, was.born])
    assert(now.events.at(-1).at > before && now.body.health > 20, 'he did something and is well')
    for (const m of had.moments) assert(memory.moments.some(o => o.id === m.id && o.text === m.text))
    for (const e of was.diary) assert(now.diary.some((d: Files) => d.at === e.at && d.text === e.text))
  })
})

test('the form of what is saved changes only together with the version', () => {
  const was = known(), is = shape()
  assert(Object.keys(is).length > 50 && is['src/shared/state.ts Activity'] && is['src/shared/state.ts State'])
  assert(is['src/shared/craft.ts STUFF']?.includes('grubs') && is['src/shared/craft.ts FORMS']?.includes('frame'), 'a new thing that he can have asks for a new version too')
  assert.equal(was.version, VERSION, 'there is a new step: run "npm run saves" and commit test/saves')
  const other = [...new Set([...Object.keys(was.types), ...Object.keys(is)])].filter(k => was.types[k] !== is[k])
  assert.deepEqual(other, [], 'the form of what is saved has changed. Add a step in src/server/upgrade.ts, then run "npm run saves". See the text at the top of upgrade.ts')
})

test('a life from the small fixed land is refused with plain words, and not one byte of it is changed', () => {
  const dir = older(), was = (change(dir, w => { delete w.land }), all(dir))
  assert.throws(() => upgrade(dir, keepBefore), /small fixed land from before.*Nothing was changed.*just new/); assert.deepEqual(all(dir), was)
})

test('the first step gives an old life the parts that it did not have', () => {
  const dir = older(), full = get(dir, 'world.json')
  change(dir, w => { for (const k of ['relieved', 'washed', 'fun', 'known', 'drank', 'body', 'fires', 'rows', 'carry', 'heaps', 'taken', 'used', 'ways', 'drew', 'waits', 'drawings', 'heard', 'unheard', 'watched', 'mood', 'feeling', 'seen', 'habits', 'slept', 'wild']) delete w[k] })
  assert.match(upgrade(dir, keepBefore)!, /from version 0 to version/)
  const got = get(dir, 'world.json'), w = new World(dir); w.stop()
  assert.deepEqual([got.name, got.items, got.built, got.ways, w.state.name], [full.name, full.items, full.built, [], full.name])
  // It gives the same as a new life has today. When that changes, this step does not, and this line goes away.
  if (VERSION === 1) for (const k of ['body', 'wild', 'habits', 'seen', 'mood', 'fun', 'wall'] as const) assert.deepEqual(Object.keys(got[k]).sort(), Object.keys(w.empty()[k]).sort(), k)
})

test('the power goes at each point of an upgrade: he is all old or all new, and the next start goes on', () => {
  const was = copyOf(START), old = ['world.json', 'memory.json'].map(f => readFileSync(join(was, f), 'utf8'))
  let ready = 0
  const cuts = eachCut((cut, at) => {
    const dir = copyOf(START)
    if (!cut(() => upgrade(dir, keepBefore, MORE))) return false
    const is = ['world.json', 'memory.json'].map(f => readFileSync(join(dir, f), 'utf8'))
    if (existsSync(join(dir, 'upgrade-ready'))) { ready++; assert.throws(() => new World(dir), /in the middle of a change|newer program/, 'no life starts with half of it') } else if (is[0] === old[0]) assert.deepEqual(is, old, `cut ${at}`)
    // The next start.
    refuseNewer(dir, MORE.length)
    assert.match(heal(dir) ?? '', /^$|A change of his files was cut/, `cut ${at}`)
    upgrade(dir, keepBefore, MORE)
    const w = get(dir, 'world.json'), m = get(dir, 'memory.json')
    assert.deepEqual([w.version, w.hat, m.moments.length], [MORE.length, 'none', get(was, 'memory.json').moments.length], `cut ${at}`)
    assert(m.moments.every((o: Files) => o.smell === ''))
    assert.deepEqual(readdirSync(dir).filter(f => /upgrade|tmp/.test(f)), [])
    return true
  })
  assert(cuts > 12 && ready > 2, `${cuts} cuts, ${ready} of them in the middle of the moves`)
})

/** An update that was cut when all files were ready and only the memories were in their place. */
const half = () => {
  const dir = copyOf(START), has = (f: string, word: string) => readFileSync(join(dir, f), 'utf8').includes(word)
  for (let at = 1; !has('memory.json', '"smell"') || has('world.json', '"hat"'); at++) {
    rmSync(dir, { recursive: true }); cpSync(join(saves, START), dir, { recursive: true }); keep(dir, 'by-hand', 1e12)
    assert(cut(at, () => upgrade(dir, keepBefore, MORE)))
  }
  return { dir, name: list(dir)[0]!.name }
}

test('a cut change-over ends before a copy is made or an old one comes back', () => {
  const a = half(), files = read(a.dir, keep(a.dir, 'hours')).files
  assert(files['world.json']!.includes('"hat"') && files['memory.json']!.includes('"smell"'))
  const b = half(); restore(b.dir, b.name); finish(b.dir)
  assert(!readFileSync(join(b.dir, 'memory.json'), 'utf8').includes('"smell"') && !readFileSync(join(b.dir, 'world.json'), 'utf8').includes('"hat"'))
})

test('he lived on with another program after a cut change-over: nothing goes over him, and a copy by hand still works', () => {
  for (const how of [(dir: string) => change(dir, w => { w.diary.push({ at: 1, text: 'three days later' }) }), (dir: string) => writeFileSync(join(dir, 'upgrade-ready', 'change'), '{')]) {
    const { dir, name } = half()
    how(dir)
    const was = all(dir)
    for (const f of [() => heal(dir), () => upgrade(dir, keepBefore, MORE), () => keep(dir, 'hours')]) assert.throws(f, /nobody knows which files are right.*Nothing was changed.*npm run revisions restore/)
    assert.deepEqual(all(dir), was)
    const aside = restore(dir, name)
    assert.equal(heal(dir), undefined); assert(!existsSync(join(dir, 'upgrade-ready')) && existsSync(join(aside, 'upgrade-ready')))
    assert.deepEqual(get(dir, 'world.json').diary, get(join(saves, START), 'world.json').diary)
  }
})

test('the check after a step sees each loss, and lets new fields in', () => {
  const dir = copyOf(START), files = Object.fromEntries(readdirSync(dir).filter(f => /\.jsonl?$/.test(f) && f !== 'journal.jsonl').map(f => [f, f.endsWith('.json') ? get(dir, f) : readFileSync(join(dir, f), 'utf8')])) as Files
  const w = files['world.json']
  Object.assign(w, { holding: 'cap', rows: [{ planted: 1, grown: 1, wet: 1, old: 0 }] }); w.seen.own = [{ name: 'My pool', at: [1, 2] }]; w.wild.hog.name = 'Pip'; w.wild.mail = [{ text: 'letter' }]
  files['will.json'] = { plan: 'the hill' }; files['senses.json'] = { smell: { rain: 1 } }
  const losses: ((f: Files) => void)[] = [
    f => { f['world.json'].seen.own = [] }, f => { f['world.json'].wild.hog.trust = 0 }, f => { f['world.json'].wild.hog.name = null }, f => { f['world.json'].wild.mail = [] }, f => { f['world.json'].skills.building.level = 0 }, f => { f['world.json'].holding = null },
    f => { f['world.json'].known = {} }, f => { f['world.json'].rows = [] }, f => { f['world.json'].mood.level = 1 }, f => { f['world.json'].events = [] }, f => { f['world.json'].fires = [] }, f => { f['world.json'].built[0].x = 999 }, f => { f['memory.json'].moments[0].strength = 0 },
    f => { f['people.json'].people[0].kept = [] }, f => { f['drawings.jsonl'] = 'x\n' }, f => { f['will.json'] = {} }, f => { f['senses.json'].smell.rain = 0 },
  ]
  for (const lose of losses) { const after = structuredClone(files); lose(after); assert.throws(() => same(files, after), /would not be the same/, String(lose)) }
  for (const end of [(f: Files) => { f['died.json'] = { at: 1, why: 'cold' } }, (f: Files) => { f['world.json'].died = { at: 1, why: 'cold' } }]) { const after = structuredClone(files); end(after); assert.throws(() => same(files, after), /must not end his life/) }
  const more = structuredClone(files); next(more); more['new.json'] = {}; more['world.json'].events.push({ at: 1, text: 'x' }); same(files, more)
  // A step says what it changes on purpose, and only that is free.
  const other = structuredClone(files); other['memory.json'].moments[0].strength = 9; same(files, other, ['memory.json/moments/*/strength'])
  assert.throws(() => same(files, other, ['memory.json/moments/*/text']), /memory\.json\/moments\/0\/strength/)
  const step: Step = Object.assign((f: Files) => { f['world.json'].seen.own = null }, { changes: ['world.json/seen/own'] }), to = copyOf(START)
  assert.throws(() => upgrade(to, keepBefore, [...STEPS, (f: Files) => step(f)]), /world\.json\/seen\/own/); assert(upgrade(to, keepBefore, [...STEPS, step]))
})

test('a step that fails, or that takes something from him, changes nothing and says how to go back', () => {
  const bad: [Step, RegExp][] = [
    [() => { throw new Error('no such hat') }, /step from \d+ to \d+ failed: no such hat/],
    [f => { f['world.json'].name = 'Other' }, /world\.json\/name would/], [f => { f['world.json'].born++ }, /world\.json\/born/], [f => { f['memory.json'].moments.pop() }, /memory\.json\/moments/], [f => { delete f['memory.json'] }, /memory\.json is gone/],
    [f => { f['world.json'].items.pop() }, /world\.json\/items/], [f => { f['world.json'].body.food = 1 }, /body\/food/], [f => { f['world.json'].body.at -= HOUR }, /body\/at/], [f => { f['people.json'].people = [] }, /people\.json\/people/], [f => { f['drawings.jsonl'] = '' }, /drawings\.jsonl/],
    [f => { delete f['world.json'].fires }, /"fires" should be a list/], [f => { f['world.json'].slept = NaN }, /"slept" should be a number/], [f => { f['world.json'].wild = undefined }, /"wild" should be/],
  ]
  for (const [step, why] of bad) {
    const dir = copyOf(START), was = all(dir)
    let message = ''
    for (let i = 0; i < 3; i++) try { upgrade(dir, keepBefore, [...STEPS, f => { next(f); step(f) }]) } catch (e) { message = (e as Error).message }
    assert.match(message, why)
    assert.match(message, /Nothing was changed\. He was not started\. .*start the program from before/)
    assert.deepEqual(all(dir), was)
    const copies = list(dir)
    assert.equal(copies.length, 1, 'three starts, one copy'); assert(message.endsWith(`npm run revisions restore ${copies[0]!.name}`))
    assert.deepEqual(read(dir, copies[0]!.name).files['world.json'], readFileSync(join(dir, 'world.json'), 'utf8'))
  }
  const dir = copyOf(START), was = all(dir)
  assert.throws(() => upgrade(dir, () => { throw new Error('the disk is full') }, MORE), /no full copy could be made first: the disk is full/)
  assert.deepEqual(all(dir), was)
})

const starts = (t: TestContext, dir: string) => { const r = spawnSync(process.execPath, [join(import.meta.dirname, '../src/server/index.ts')], { env: { PATH: process.env.PATH, DATA_DIR: dir, PORT: '0' }, encoding: 'utf8', timeout: 60_000 }); t.diagnostic(r.stderr.trim()); return r }
test('a life that is newer than the program, or in a land that it cannot make, is refused and not touched', t => {
  const kinds: [(w: Files) => void, RegExp][] = [[w => { w.version = VERSION + 1 }, /has version \d+, and this program knows only up to version/], [w => { w.land = { version: LAND + 1, seed: 1, from: [0, 0], at: [0, 0] } }, /in a land of version .*never moves to another land/], [w => { w.version = 'two' }, /not a number/]]
  for (const [how, why] of kinds) {
    const dir = copyOf(START); change(dir, how)
    const was = all(dir), r = starts(t, dir)
    assert.equal(r.status, 1); assert.match(r.stderr, why); assert.match(r.stderr, /Nothing was changed/); assert.doesNotMatch(r.stderr, /\n\s+at /)
    assert.deepEqual(all(dir), was); assert(!existsSync(join(dir, 'revisions')))
    assert.throws(() => new World(dir), why); assert.throws(() => upgrade(dir, keepBefore), why)
    assert.deepEqual(all(dir), was)
  }
})

test('a broken newer life does not come back as an older one', () => {
  const dir = copyOf(START)
  keep(dir, 'hours', Date.now() - HOUR)
  change(dir, w => { w.version = VERSION + 1 }); const newer = keep(dir, 'hours')
  assert.throws(() => restore(dir, newer), /newer program/)
  writeFileSync(join(dir, 'world.json'), '{')
  const was = all(dir)
  assert.throws(() => heal(dir), /newer program/)
  assert.deepEqual(all(dir), was)
})

test('the world itself never opens a life of an older version', () => {
  const dir = older(), was = all(dir)
  assert.throws(() => new World(dir), /has version 0, and this program needs version/)
  assert.deepEqual(all(dir), was)
})

test('another name never goes into a life of an older form', () => {
  const dir = older(), was = all(dir), r = spawnSync(process.execPath, [join(import.meta.dirname, '../tools/name.ts'), 'Bo'], { env: { PATH: process.env.PATH, DATA_DIR: dir }, encoding: 'utf8' })
  assert.equal(r.status, 1); assert.match(r.stderr, /has version 0, and this program needs version/); assert.deepEqual(all(dir), was)
})
