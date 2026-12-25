import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs, { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { syncBuiltinESMExports } from 'node:module'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import './tmp.ts'
import { copy, deathOf, heal, keep, layAway, list, prepare, read, restore, rightClock, setDeath, watchOver } from '../src/server/revisions.ts'
import { running, take, Taken } from '../src/server/running.ts'
import { eachCut } from './cut.ts'

const DAY = 86_400_000, T0 = Date.UTC(2027, 0, 1)
function life() {
  const dir = mkdtempSync(join(tmpdir(), 'ai-rev-')), put = (f: string, t: unknown) => writeFileSync(join(dir, f), typeof t === 'string' ? t : JSON.stringify(t)), get = (f: string) => readFileSync(join(dir, f), 'utf8')
  put('world.json', { diary: ['one'] }); put('memory.json', { moments: [1] }); put('cost.json', { spent: 0.4 })
  put('journal.jsonl', `{"id":1,"at":${T0 - 5}}\n{"id":2,"at":${T0 + 5}}\n`)
  return { dir, put, get }
}

test('an old revision comes back whole, the money and the newer files stay safe, and it can be undone', () => {
  const { dir, put, get } = life(), name = keep(dir, 'hours', T0)
  put('world.json', { diary: ['bad'] }); put('memory.json', { moments: [] }); put('texts.json', { new: 1 }); put('cost.json', { spent: 0.9 })
  const aside = restore(dir, name, T0 + 10)
  assert.deepEqual([get('world.json'), get('memory.json'), get('cost.json')], ['{"diary":["one"]}', '{"moments":[1]}', '{"spent":0.9}'])
  assert(!existsSync(join(dir, 'texts.json')))
  assert.equal(get('journal.jsonl'), `{"id":1,"at":${T0 - 5}}\n`)
  assert.deepEqual(readdirSync(aside).sort(), ['journal.jsonl', 'memory.json', 'texts.json', 'world.json'])
  assert.match(readFileSync(join(aside, 'world.json'), 'utf8'), /bad/)
})

test('a broken, cut or lost file heals at the start, also when the newest revision is broken itself', () => {
  for (const hurt of ['{"diary":["o', '', null]) for (const file of ['world.json', 'memory.json']) {
    const { dir, put, get } = life()
    keep(dir, 'hours', T0)
    writeFileSync(join(dir, 'revisions', '2027-01-02T00-00-00.000Z_hours.json.gz'), 'rubbish')
    if (hurt === null) rmSync(join(dir, file)); else put(file, hurt)
    assert.match(heal(dir, T0 + 2 * DAY)!, new RegExp(file.replace('.', '\\.')))
    assert.equal(get('world.json'), '{"diary":["one"]}'); assert.equal(get('memory.json'), '{"moments":[1]}')
    assert.equal(heal(dir), undefined)
  }
})

test('without a revision a broken world stops the start and changes nothing, and a new world is fine', () => {
  const { dir, put, get } = life()
  put('world.json', '{')
  assert.throws(() => heal(dir), /Nothing was changed/)
  assert.throws(() => keep(dir, 'hours'), /broken/)
  assert.equal(get('world.json'), '{')
  assert.equal(heal(mkdtempSync(join(tmpdir(), 'ai-rev-'))), undefined)
})

test('after a restore the start leaves the old state alone, also when it had fewer files', () => {
  const { dir, put, get } = life(), first = keep(dir, 'hours', T0)
  put('drawings.jsonl', '{}\n'); put('world.json', { diary: ['later'] }); keep(dir, 'hours', T0 + 1000)
  restore(dir, first, T0 + 2000)
  assert.equal(heal(dir, T0 + 3000), undefined)
  assert.equal(get('world.json'), '{"diary":["one"]}'); assert(!existsSync(join(dir, 'drawings.jsonl')))
})

test('memories without a world never get a new world', () => {
  const { dir } = life()
  rmSync(join(dir, 'world.json'))
  assert.throws(() => heal(dir), /world.json is lost/)
})

test('a year of revisions stays small, keeps old ones, and keeps those made by hand', () => {
  const { dir } = life()
  keep(dir, 'by-hand', T0)
  for (let t = T0 + 1000; t < T0 + 365 * DAY; t += DAY / 4) keep(dir, 'hours', t)
  const all = list(dir)
  assert(all.length > 100 && all.length < 130, String(all.length))
  assert.equal(all[0]!.why, 'by-hand')
  for (let i = 1; i < all.length; i++) assert(all[i]!.at - all[i - 1]!.at < 14 * DAY)
})

test('the conversation in his head may be gone at a start, and nothing goes back', () => {
  const { dir, put, get } = life()
  put('talk.json', { talk: [] }); keep(dir, 'hours', T0)
  rmSync(join(dir, 'talk.json')); put('world.json', { diary: ['one', 'two'] })
  assert.equal(heal(dir, T0 + 1000), undefined)
  assert.equal(get('world.json'), '{"diary":["one","two"]}')
})

test('a running world is found on each port, an old note is not, and the note is in no copy of him', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-run-')), s = createServer((_, a) => a.end('ok')).listen(0, '127.0.0.1'), pace = { beat: 20, look: 10, looks: 8 }
  await new Promise(r => s.once('listening', r))
  const url = `http://127.0.0.1:${(s.address() as AddressInfo).port}`, file = join(dir, 'running'), change = (o: object) => writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), ...o }))
  assert.equal(await running(dir, pace), null)
  writeFileSync(join(dir, 'world.json'), '{"diary":[]}')
  const hold = await take(dir, () => {}, pace); hold.tell({ url, admin: 'http://127.0.0.1:1' })
  assert.deepEqual([(await running(dir, pace))?.url, (await running(dir, pace))?.admin], [url, 'http://127.0.0.1:1'])
  await assert.rejects(take(dir, () => {}, pace), (e: Error) => e instanceof Taken && e.message.includes(url))
  assert.deepEqual(Object.keys(read(dir, keep(dir, 'by-hand')).files), ['world.json'])
  s.close(); s.closeAllConnections()
  assert.equal((await running(dir, pace))?.url, url) // it does not answer, but its heart beats
  // Another container: the number of the process says nothing there, only the beat.
  hold.end(); assert(!existsSync(file))
  const at = { id: 'x', pid: 2 ** 30, where: 'another place', beat: 1, url }
  writeFileSync(file, JSON.stringify(at))
  let n = 1; const beats = setInterval(() => change({ beat: ++n }), 20)
  await assert.rejects(take(dir, () => {}, pace), Taken)
  clearInterval(beats)
  const next = await take(dir, () => {}, pace) // it stopped, so it is gone
  assert.notEqual(JSON.parse(readFileSync(file, 'utf8')).id, 'x'); next.end()
  // A crash on this computer: nobody waits.
  const slow = { beat: 1000, look: 60_000, looks: 9 }, one = await take(dir, () => {}, pace); change({ id: 'before', pid: 2 ** 30 })
  assert.equal(await running(dir, slow), null)
  one.end(); assert(existsSync(file)) // only its own note
})

/** A world that writes who it is into one file, all the time. */
const WORLD = (dir: string) => `import { appendFileSync } from 'node:fs'
import { take } from ${JSON.stringify(join(import.meta.dirname, '../src/server/running.ts'))}
let hold
try { hold = await take(${JSON.stringify(dir)}, () => { console.log('lost'); process.exit(3) }, { beat: 300, look: 250, looks: 5 }) } catch (e) { console.log(e.message); process.exit(1) }
console.log('lives')
setInterval(() => { hold.check(); appendFileSync(${JSON.stringify(join(dir, 'who'))}, process.pid + '\\n') }, 5)`
function start(dir: string) {
  const p = spawn(process.execPath, ['--input-type=module', '-e', WORLD(dir)], { stdio: ['ignore', 'pipe', 'inherit'] }), it = { p, said: '' }
  p.stdout.on('data', d => { it.said += d })
  return it
}
const until = async (ok: () => boolean, what: string) => { for (let i = 0; !ok(); i++) { if (i > 2000) throw new Error(`It took too long: ${what}`); await new Promise(r => setTimeout(r, 25)) } }

test('two starts at the same moment: one world lives, and the others end without a word', async t => {
  for (const old of [false, true]) for (let round = 0; round < 3; round++) {
    const dir = mkdtempSync(join(tmpdir(), 'ai-two-'))
    if (old) writeFileSync(join(dir, 'running'), JSON.stringify({ id: 'x', pid: 1, where: 'another place', beat: 1 })) // a crash in another container
    const all = [start(dir), start(dir), start(dir)]
    t.after(() => { for (const w of all) w.p.kill('SIGKILL') })
    await until(() => all.every(w => w.said), 'the answers')
    await until(() => all.filter(w => w.p.exitCode === null).length === 1, 'only one is left')
    await until(() => existsSync(join(dir, 'who')) && readFileSync(join(dir, 'who'), 'utf8').endsWith('\n'), 'its first line') // this file is there a moment before its line. The note "running" has no such moment: it gets its name when it is whole
    await new Promise(r => setTimeout(r, 200))
    const lives = all.filter(w => w.p.exitCode === null); assert.equal(lives.length, 1); assert.equal(lives[0]!.said, 'lives\n')
    // On a very slow computer a late start can take the folder from the first one. The first one then ends before the other writes, so their lines are never mixed.
    const turns = readFileSync(join(dir, 'who'), 'utf8').trim().split('\n').filter((l, i, all) => l !== all[i - 1])
    assert.equal(turns.at(-1), String(lives[0]!.p.pid)); assert.equal(new Set(turns).size, turns.length, 'two worlds never write at the same time')
    lives[0]!.p.kill('SIGKILL')
  }
})

test('a world that stood still for long finds another one in its place, ends, and writes nothing', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-still-')), a = start(dir)
  t.after(() => a.p.kill('SIGKILL'))
  await until(() => a.said === 'lives\n', 'the first world')
  a.p.kill('SIGSTOP')
  const b = start(dir)
  t.after(() => b.p.kill('SIGKILL'))
  await until(() => b.said === 'lives\n', 'the second world')
  writeFileSync(join(dir, 'who'), '')
  a.p.kill('SIGCONT')
  await until(() => a.p.exitCode !== null, 'the end of the first world')
  await new Promise(r => setTimeout(r, 100))
  assert.deepEqual([a.p.exitCode, a.said, b.p.exitCode], [3, 'lives\nlost\n', null])
  // One write can have been on its way to the disk at the moment when it was stopped.
  assert(readFileSync(join(dir, 'who'), 'utf8').split('\n').filter(l => l === String(a.p.pid)).length <= 1)
})

test('a world that stood still cannot write a death into the life of the next one', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-dies-')), src = (f: string) => JSON.stringify(join(import.meta.dirname, '../src/server', f))
  const run = `import { take } from ${src('running.ts')}
import { forLife, put } from ${src('keep.ts')}
import { setDeath } from ${src('revisions.ts')}
const hold = await take(${JSON.stringify(dir)}, () => { console.log('lost'); process.exit(3) }, { beat: 300, look: 250, looks: 5 }); forLife({ mine: () => hold.check() })
let last = Date.now(); console.log('lives')
setInterval(() => { if (Date.now() - last > 1000) { put(${JSON.stringify(join(dir, 'any.json'))}, '{}'); setDeath(${JSON.stringify(dir)}, { at: 1, why: 'cold' }) } last = Date.now() }, 5)`
  const p = spawn(process.execPath, ['--input-type=module', '-e', run], { stdio: ['ignore', 'pipe', 'inherit'] }); let said = ''; p.stdout.on('data', d => { said += d }); t.after(() => p.kill('SIGKILL'))
  await until(() => said === 'lives\n', 'the first world'); p.kill('SIGSTOP')
  const b = start(dir); t.after(() => b.p.kill('SIGKILL')); await until(() => b.said === 'lives\n', 'the second world')
  p.kill('SIGCONT'); await until(() => p.exitCode !== null, 'the end of the first world')
  assert.deepEqual([p.exitCode, deathOf(dir), existsSync(join(dir, 'any.json'))], [3, null, false])
})

test('"just stop" ends nothing when the world runs in another container', { timeout: 240_000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-stop-')), p = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)']); let beat = 1
  const beats = setInterval(() => writeFileSync(join(dir, 'running'), JSON.stringify({ id: 'x', pid: p.pid, where: 'another place', beat: ++beat })), 50); t.after(() => { clearInterval(beats); p.kill('SIGKILL') })
  await new Promise(r => setTimeout(r, 200))
  const stop = spawn(process.execPath, [join(import.meta.dirname, '../tools/dev.ts'), 'stop'], { env: { ...process.env, DATA_DIR: dir }, stdio: 'ignore' }); t.after(() => stop.kill('SIGKILL'))
  await until(() => stop.exitCode !== null, 'the answer'); assert.deepEqual([stop.exitCode, p.exitCode, p.signalCode], [1, null, null])
})

// ---- a change of his files that is cut, and what is not sure

const H = 3_600_000, silent = <T>(f: () => T): T => { const e = console.error; console.error = () => {}; try { return f() } finally { console.error = e } }
const break_ = (dir: string, name: string) => writeFileSync(join(dir, 'revisions', name), 'rubbish')
const place = () => { const to = mkdtempSync(join(tmpdir(), 'ai-rev-b-')); prepare(to); return to }
/** All files, without the copies and what was laid aside. */
const all = (dir: string) => Object.fromEntries(readdirSync(dir, { recursive: true, withFileTypes: true }).filter(f => f.isFile() && !/set-aside|revisions/.test(f.parentPath)).map(f => [join(f.parentPath, f.name).slice(dir.length), readFileSync(join(f.parentPath, f.name), 'utf8')]).sort())

test('the power goes at each point of a restore: his files are of one moment, and the next start goes on', () => {
  let moved = 0
  const cuts = eachCut((cut, at) => {
    const { dir, put } = life(), name = keep(dir, 'hours', T0)
    put('world.json', { diary: ['later'] }); put('memory.json', { moments: [1, 2] }); put('texts.json', { new: 1 })
    const old = all(dir)
    if (!cut(() => restore(dir, name, T0 + 10))) return false
    if (existsSync(join(dir, 'upgrade-ready')) || existsSync(join(dir, 'restoring'))) moved++
    const said = heal(dir, T0 + 20), is = all(dir)
    if (is['/world.json'] === old['/world.json']) { assert.equal(said, undefined); assert.deepEqual(is, old, `cut ${at}`) } else {
      assert.deepEqual([is['/world.json'], is['/memory.json'], is['/texts.json']], ['{"diary":["one"]}', '{"moments":[1]}', undefined], `cut ${at}`)
      assert.equal(is['/journal.jsonl'], `{"id":1,"at":${T0 - 5}}\n`)
      assert.equal(list(dir).filter(e => e.why === 'restored').length, 1); assert.equal(is['/past/breaks.jsonl']!.trim().split('\n').at(-1), JSON.stringify({ at: T0 + 10, to: T0 }))
    }
    assert(!readdirSync(dir).some(f => /upgrade|restoring|tmp/.test(f)), `cut ${at}`)
    return true
  })
  assert(cuts > 20 && moved > 5, `${cuts} ${moved}`)
})

test('the power goes at each point when he comes back from the second copy: he is never a new one, and all of him comes', async () => {
  const one = life(), backup = place()
  mkdirSync(join(one.dir, 'past')); one.put('past/1.json', 'first day'); keep(one.dir, 'hours', T0); await copy(one.dir, backup, T0)
  const cuts = eachCut(cut => {
    const dir = join(mkdtempSync(join(tmpdir(), 'ai-rev-')), 'new'), was = cut(() => heal(dir, T0 + 5, backup))
    heal(dir, T0 + 6, backup)
    const is = all(dir)
    assert.deepEqual([is['/world.json'], is['/memory.json'], is['/past/1.json']], ['{"diary":["one"]}', '{"moments":[1]}', 'first day'])
    return was
  })
  assert(cuts > 15, String(cuts))
})

test('a copy that cannot be made during a heal does not lead to an older and older one', () => {
  const { dir, put, get } = life()
  for (const h of [10, 8, 6, 4, 2]) { put('world.json', { diary: [`page ${h}`] }); keep(dir, 'hours', T0 - h * H) }
  put('world.json', '{')
  chmodSync(join(dir, 'revisions'), 0o555)
  try { assert.throws(() => heal(dir, T0)) } finally { chmodSync(join(dir, 'revisions'), 0o755) }
  heal(dir, T0 + 1); assert.equal(get('world.json'), '{"diary":["page 2"]}')
})

test('at most one step back by itself, and it is told. With two broken copies he waits for a person', () => {
  const make = () => { const l = life(), names = [6, 4, 2].map(h => { l.put('world.json', { diary: [`page ${h}`] }); return keep(l.dir, 'hours', T0 - h * H) }); l.put('world.json', '{'); return { ...l, names } }
  const a = make(); break_(a.dir, a.names[2]!)
  assert.match(heal(a.dir, T0)!, /one step older, and he has lost the time/); assert.equal(a.get('world.json'), '{"diary":["page 4"]}')
  const safe = silent(() => watchOver(a.dir, () => {})); assert.deepEqual(safe.healed, { at: T0, older: true })
  const b = make(); break_(b.dir, b.names[2]!); break_(b.dir, b.names[1]!); const was = all(b.dir)
  assert.throws(() => heal(b.dir, T0), /world\.json is broken.*newest two\. Nothing was changed.*npm run revisions restore/); assert.deepEqual(all(b.dir), was); assert(!existsSync(join(b.dir, 'set-aside')))
  restore(b.dir, b.names[0]!, T0); assert.equal(b.get('world.json'), '{"diary":["page 6"]}')
  // The newest copy is good in the second place.
  const c = make(), backup = place(); mkdirSync(join(backup, 'revisions')); cpSync(join(c.dir, 'revisions'), join(backup, 'revisions'), { recursive: true }); break_(c.dir, c.names[2]!)
  heal(c.dir, T0, backup); assert.equal(c.get('world.json'), '{"diary":["page 2"]}')
  // Before a restore by hand there is another life.
  const d = make(); const back = (restore(d.dir, d.names[0]!, T0), list(d.dir).at(-1)!); break_(d.dir, back.name)
  assert.equal(heal(d.dir, T0 + 1), undefined); d.put('world.json', '{'); assert.throws(() => heal(d.dir, T0 + 1), /before a restore by hand/)
})

test('a file of the computer is no part of him, and a file that cannot be read is not broken', () => {
  const { dir, put, get } = life(); keep(dir, 'hours', T0)
  put('world.json', { diary: ['one', 'two'] }); put('._world.json', 'rubbish')
  assert.equal(heal(dir, T0 + 1), undefined); assert.equal(get('world.json'), '{"diary":["one","two"]}')
  assert(!('._world.json' in read(dir, keep(dir, 'hours', T0 + 2)).files))
  chmodSync(join(dir, 'world.json'), 0)
  try { for (let i = 0; i < 3; i++) assert.throws(() => heal(dir, T0 + 3 + i), /cannot be read \(EACCES\)\. Nothing was changed/) } finally { chmodSync(join(dir, 'world.json'), 0o644) }
  assert(!existsSync(join(dir, 'set-aside')))
})

test('a dead one stays dead, whatever is lost or broken', () => {
  const dead = () => { const l = life(); keep(l.dir, 'hours', T0 - 2 * H); setDeath(l.dir, { at: T0, why: 'cold' }); return { ...l, last: keep(l.dir, 'death', T0) } }
  for (const [what, hurt] of Object.entries({
    'the note': l => { rmSync(join(l.dir, 'died.json')) },
    'the note and the last copy': l => { rmSync(join(l.dir, 'died.json')); break_(l.dir, l.last) },
    'the world and the last copy': l => { l.put('world.json', '{'); break_(l.dir, l.last) },
    'a note with nothing in it': l => { l.put('died.json', 'null'); break_(l.dir, l.last) },
    'all but the copies': l => { for (const f of ['died.json', 'world.json', 'memory.json']) rmSync(join(l.dir, f)); break_(l.dir, l.last) },
  } satisfies Record<string, (l: ReturnType<typeof dead>) => void>)) {
    const l = dead(); hurt(l)
    try { heal(l.dir, T0 + 5) } catch (e) { assert.match((e as Error).message, /No copy brings him back/, what); assert.match((e as Error).message, /Nothing was changed/); continue }
    assert.equal(deathOf(l.dir)?.why, 'cold', what)
  }
  const l = dead(), backup = place(); mkdirSync(join(backup, 'revisions')); cpSync(join(l.dir, 'revisions'), join(backup, 'revisions'), { recursive: true }); break_(backup, l.last)
  const lost = mkdtempSync(join(tmpdir(), 'ai-rev-')); assert.throws(() => heal(lost, T0 + 5, backup), /No copy brings him back/); assert.deepEqual(readdirSync(lost), [])
  // By hand he can live again, and that stays so.
  restore(l.dir, list(l.dir)[0]!.name, T0 + 6); assert.equal(deathOf(l.dir), null); assert.equal(heal(l.dir, T0 + 7), undefined)
  break_(l.dir, list(l.dir).at(-1)!.name); assert.equal(heal(l.dir, T0 + 8), undefined); assert.equal(deathOf(l.dir), null)
  // A dead one that is put back is still dead.
  const m = dead(); restore(m.dir, m.last, T0 + 6); assert.equal(list(m.dir).at(-1)!.why, 'death')
  // A crash between the note and the copy: the next start keeps the copy, also when there is a fresh one.
  const n = life(); keep(n.dir, 'hours'); setDeath(n.dir, { at: 1, why: 'cold' }); watchOver(n.dir, () => {}); assert.equal(list(n.dir).at(-1)!.why, 'death')
})

test('the power goes at each point when the old life is laid away: no half of him lives, and the same command goes on', () => {
  const make = () => { const { dir, put } = life(), backup = place(); mkdirSync(join(dir, 'past')); put('past/1.json', 'day'); setDeath(dir, { at: T0, why: 'cold' }); keep(dir, 'death', T0); for (const f of ['revisions', 'past', 'journal.jsonl']) cpSync(join(dir, f), join(backup, f), { recursive: true }); mkdirSync(join(dir, 'lost+found')); chmodSync(join(dir, 'lost+found'), 0o500); mkdirSync(join(dir, '.of-the-disk')); return { dir, backup } } // the disk makes these, and nobody else may move them
  let half = 0
  const cuts = eachCut((cut, at) => {
    const { dir, backup } = make()
    if (!cut(() => layAway(dir, backup))) return false
    if (existsSync(join(dir, 'new-life'))) { half++; for (const f of [() => heal(dir, T0 + 1, backup), () => keep(dir, 'hours'), () => restore(dir, 'x')]) assert.throws(f) } else if (existsSync(join(dir, 'world.json'))) { heal(dir, T0 + 1, backup); assert.equal(deathOf(dir)?.why, 'cold', `cut ${at}`) } else return true // the last word was written
    silent(() => layAway(dir, backup))
    assert.deepEqual(readdirSync(dir).sort(), ['.of-the-disk', 'archive', 'cost.json', 'lost+found'], `cut ${at}`); assert.deepEqual(readdirSync(backup).sort(), ['archive', 'copies-of-him.txt'])
    const [old] = readdirSync(join(dir, 'archive')), kept = join(dir, 'archive', old!)
    for (const f of ['world.json', 'memory.json', 'died.json', 'journal.jsonl', 'past', 'revisions', 'cost.json']) assert(existsSync(join(kept, f)), `cut ${at}: ${f}`)
    assert.deepEqual(readdirSync(join(backup, 'archive', old!)).sort(), ['journal.jsonl', 'past', 'revisions'])
    assert.equal(heal(dir, T0 + 2, backup), undefined)
    return true
  })
  assert(cuts > 15 && half > 8, `${cuts} ${half}`)
  const { dir } = make(); assert.throws(() => layAway(dir, mkdtempSync(join(tmpdir(), 'ai-rev-'))), /prepare-backup/); assert(existsSync(join(dir, 'world.json')))
  const l = life(); assert.throws(() => layAway(l.dir), /He lives/)
})

test('a time after now stops the start and changes nothing, and by hand his times come back', () => {
  const { dir, put, get } = life(), ahead = T0 + 365 * DAY
  put('world.json', { diary: [], body: { at: ahead }, woke: ahead - H, born: T0 - DAY, away: 365 * DAY + 7 }); put('memory.json', { moments: [{ at: ahead - 5 }] })
  const was = all(dir)
  assert.throws(() => heal(dir, T0), /clock.*One of the two is wrong\. Nothing was changed.*right-clock/); assert.deepEqual(all(dir), was)
  cutClock(dir)
  assert.match(rightClock(dir, T0)!, /went back/); assert.deepEqual(JSON.parse(get('world.json')), { diary: [], body: { at: T0 }, woke: T0 - H, born: T0 - DAY, away: 7 }, 'and he is no younger by the wrong year'); assert.deepEqual(JSON.parse(get('memory.json')), { moments: [{ at: T0 - 5 }] })
  assert.equal(heal(dir, T0), undefined); assert.equal(rightClock(dir, T0), undefined)
  // A copy from a clock that was ahead does not count as the newest one for ever.
  const l = life(); keep(l.dir, 'hours', ahead); for (let i = 0; i < 30; i++) { l.put('world.json', { diary: [`day ${i}`] }); keep(l.dir, 'hours', T0 + i * DAY) }
  l.put('world.json', '{'); heal(l.dir, T0 + 31 * DAY); assert.equal(l.get('world.json'), '{"diary":["day 29"]}')
  // One without a number has only its time.
  const o = life(), name = keep(o.dir, 'hours', ahead); fs.renameSync(join(o.dir, 'revisions', name), join(o.dir, 'revisions', name.replace('_1.json', '.json'))); o.put('world.json', '{')
  assert.throws(() => heal(o.dir, T0), /has not come yet.*Nothing was changed/)
})
/** The change of the clock is one change too: after a cut all of his times moved, or none. */
function cutClock(from: string) {
  eachCut((cut, at) => {
    const dir = join(mkdtempSync(join(tmpdir(), 'ai-rev-')), 'l'); cpSync(from, dir, { recursive: true })
    if (!cut(() => rightClock(dir, T0))) return false
    try { heal(dir, T0) } catch { rightClock(dir, T0) }
    assert.equal(JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8')).body.at, T0, `cut ${at}`); assert.equal(JSON.parse(readFileSync(join(dir, 'memory.json'), 'utf8')).moments[0].at, T0 - 5, `cut ${at}`)
    return true
  })
}

test('copies do not fill the disk: half ones go away, many starts are thinned out, and there is always room for his world', async t => {
  const { dir, put } = life(), names = () => readdirSync(join(dir, 'revisions')); keep(dir, 'hours', T0)
  put('revisions/2027-01-01T00-00-01.000Z_hours_2.json.gz.tmp', 'half'); keep(dir, 'hours', T0 + 1); assert(!names().some(f => f.endsWith('.tmp')))
  for (let i = 0; i < 2 * 24 * 5; i++) keep(dir, 'start', T0 + i * 12 * 60_000)
  assert(names().length <= 12 + 49, String(names().length))
  const before = names(), put_ = fs.writeFileSync, stat = fs.statfsSync, back = () => { fs.writeFileSync = put_; fs.statfsSync = stat; syncBuiltinESMExports() }
  t.after(back)
  fs.statfsSync = (() => ({ bavail: 1000, bsize: 1000 })) as unknown as typeof stat; syncBuiltinESMExports()
  assert.throws(() => keep(dir, 'hours', T0 + 3 * DAY), /only 1 MB free/); back(); assert.deepEqual(names(), before)
  // A program that starts again and again keeps one copy, but one of the old form is not enough.
  const l = life(); for (let i = 0; i < 5; i++) watchOver(l.dir, () => {}); assert.equal(list(l.dir).length, 1)
  keep(l.dir, 'before-upgrade'); watchOver(l.dir, () => {}); assert.deepEqual(list(l.dir).map(e => e.why), ['start', 'before-upgrade', 'start'])
  // The disk takes half of it, as Linux does.
  fs.writeFileSync = ((f: string, d: string | Buffer, o: object) => { put_(f, d.slice(0, 20), o); throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' }) }) as typeof put_; syncBuiltinESMExports()
  assert.throws(() => keep(dir, 'hours', T0 + 3 * DAY), /ENOSPC/); back(); assert.deepEqual(names(), before)
  // A broken copy here does not stop the others on their way to the second copy.
  const m = life(), there = place(); keep(m.dir, 'hours', T0); break_(m.dir, keep(m.dir, 'hours', T0 + 1)); keep(m.dir, 'hours', T0 + 2); mkdirSync(join(m.dir, 'past')); m.put('past/1.json', 'day')
  assert.equal(await copy(m.dir, there, T0 + 3), 4); assert.deepEqual(list(there).map(e => e.n), [1, 3]); break_(m.dir, keep(m.dir, 'hours', T0 + 4)); assert.equal(await copy(m.dir, there, T0 + 5), 0)
  // Nobody knows whose life lies in the second copy.
  const backup = place(); mkdirSync(join(backup, 'revisions')); break_(backup, '2027-01-01T00-00-00.000Z_hours_1.json.gz')
  await assert.rejects(copy(dir, backup, T0), /nobody knows whose/); assert.equal(readdirSync(join(backup, 'revisions')).length, 1)
})
