import assert from 'node:assert/strict'
import fs, { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { request, type IncomingMessage, type ServerResponse } from 'node:http'
import { syncBuiltinESMExports } from 'node:module'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { constants, createGunzip, gunzipSync, gzipSync } from 'node:zlib'
import { test, type TestContext } from 'node:test'
import { admin } from '../src/server/admin.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Past, type Kept } from '../src/server/past.ts'
import { copy, keep, prepare, restore } from '../src/server/revisions.ts'
import { openWindow, outside } from '../src/server/window.ts'
import { real } from '../src/server/time.ts'
import { World } from '../src/server/world.ts'
import { older } from '../src/server/grown.ts'
import { heap, thing } from './home.ts'
import { DAY, dayOf, HOUR, MINUTE } from '../src/shared/clock.ts'
import { apply, bestTime, dayStart, dayTo, diff, indexAt, largestMark, markNear, OFF, replay, squaresOf, stood, stopsOf, thingsOf, tidy, walkedOn, wayOf, type DayRecord, type Life, type Line, type Mark, type Patch, type Sum } from '../src/shared/past.ts'
import type { View } from '../src/shared/state.ts'

const dir = () => mkdtempSync(join(tmpdir(), 'ai-past-')), T0 = dayStart(62000) + 8 * HOUR
const over = (a: unknown, b: unknown) => { const d = diff(a, b); return d === undefined ? a : apply(a, JSON.parse(JSON.stringify(d)) as Patch) }
const turns = async (n = 8) => { for (let i = 0; i < n; i++) await new Promise(r => setImmediate(r)) }
const past = (w: World, d: string) => { const p = new Past(d, () => ({ name: w.state.name, state: w.state, page: null }), v => outside({ ...v, now: 0, cost: null }), w); w.on('change', p.note); return p }

test('a difference and its replay give the same state, for any states', () => {
  let seed = 5
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = <T>(l: T[]) => l[Math.floor(rnd() * l.length)]!
  const any = (deep: number): unknown => {
    const k = rnd()
    if (deep < 1 || k < 0.45) return pick<unknown>([0, 1, -3, rnd() * 100, 1.7e12 + rnd(), true, false, null, '', 'word', 'a long text that goes on and on. '.repeat(4) + rnd(), NaN, undefined])
    if (k < 0.7) return Array.from({ length: Math.floor(rnd() * 6) }, () => any(deep - 1))
    return Object.fromEntries(Array.from({ length: Math.floor(rnd() * 6) }, () => [pick(['a', 'b', '0', '7', '__proto__', 'constructor', 'at']), any(deep - 1)]))
  }
  const change = (v: unknown, deep: number): unknown => {
    if (rnd() < 0.15 || typeof v !== 'object' || v === null) return any(deep)
    if (Array.isArray(v)) { const l = v.slice(); const k = rnd(); if (k < 0.3) l.push(any(1)); else if (k < 0.5) l.shift(); else if (k < 0.6) l.splice(Math.floor(rnd() * 3), 1, any(1), any(1)); else if (l.length) { const i = Math.floor(rnd() * l.length); l[i] = change(l[i], deep - 1) } return l }
    const o = { ...v } as Record<string, unknown>, k = pick(['a', 'b', '0', 'new'])
    if (rnd() < 0.2) delete o[k]; else o[k] = change(o[k], deep - 1)
    return o
  }
  for (let run = 0; run < 400; run++) {
    let v = any(4), last = tidy(v)
    for (let i = 0; i < 12; i++) { const before = JSON.stringify(last); v = change(v, 4); const next = over(last, v); assert.deepEqual(next, tidy(v)); assert.equal(JSON.stringify(last), before, 'the old state stays as it was'); last = next }
  }
  assert.equal(({} as Record<string, unknown>).polluted, undefined)
})

test('a difference is small: a list that moves on, one field deep inside, a long text', () => {
  const log = Array.from({ length: 60 }, (_, i) => ({ at: i, text: `event ${i}` })), a = tidy({ log, deep: { x: { y: 1, z: [1, 2, { q: 1 }] } }, text: 'x'.repeat(500) })
  const b = { log: [...log.slice(1), { at: 60, text: 'event 60' }], deep: { x: { y: 1, z: [1, 2, { q: 2 }] } }, text: `${'x'.repeat(250)}y${'x'.repeat(250)}` }
  assert(JSON.stringify(diff(a, b)).length < 160, JSON.stringify(diff(a, b)))
  const next = over(a, b) as typeof b
  assert.equal(next.log.length, 40, 'of a long log the end is enough')
  assert.equal((over(a, { ...b, deep: { x: { y: 1, z: [1, 2, { q: 1 }] } } }) as typeof b).deep, (a as typeof b).deep, 'what is the same is the same object')
  assert.deepEqual(replay([{ t: 1, d: { a: [1] } }, { t: 2, all: { a: 1 } }, { t: 3, d: { a: [2] } }, { t: 4, d: [0, 1, 1, []] }, { t: 5, d: { a: [9] } }, { t: 6, all: { a: 3 } }]).map(m => [m.t, (m.v as { a: number }).a]), [[2, 1], [3, 2], [6, 3]])
})

/** Each moment is compared as a whole with the one before it: slow, and what the quick way must give. */
function whole(day: { t: number; v: Kept }[], own: boolean, old: boolean): Line<Kept>[] {
  const lines: Line<Kept>[] = []
  let last: unknown
  for (const m of day) {
    const v = own ? m.v : outside({ ...m.v, now: 0, cost: null }), was = old ? older(v as View) : v
    if (last === undefined) { last = tidy(was); lines.push({ t: m.t, all: last as Kept }); continue }
    const p = diff(last, was)
    if (p) { last = apply(last, p); lines.push({ t: m.t, d: p }) } else if (m.t - lines.at(-1)!.t > OFF / 4) lines.push({ t: m.t, d: {} })
  }
  return lines
}
const FORMS = [[true, false], [false, false], [true, true], [false, true]] as const
type Got = { day: DayRecord<Kept>; keep: string }
const dayFrom = (p: Past, d: number, own: boolean, old: boolean) => new Promise<Got>((done, no) => { let keep = ''; const res = { destroyed: false, headersSent: false, once() {}, writeHead(c: number, h: Record<string, string>) { if (c !== 200) no(new Error(`${c}`)); keep = h['Cache-Control']!; return res }, end(b: Buffer) { done({ day: JSON.parse(gunzipSync(b).toString()) as Got['day'], keep }) } }; p.answer('day', new URLSearchParams(`d=${d}${old ? '' : '&kinds'}`), res as unknown as ServerResponse, own) })
async function sameAs(p: Past, d: number, name: string) {
  for (const [own, old] of FORMS) {
    const { day } = await dayFrom(p, d, own, old), slow = JSON.parse(JSON.stringify(whole(p.lines(d), own, old))) as Line<Kept>[]
    assert.deepEqual(replay(day.lines), replay(slow), `${name}, day ${d}`)
    assert.equal(JSON.stringify(day.lines), JSON.stringify(slow), `${name}, day ${d}: also the lines are the same`)
  }
}

test('the look back compares only what is new, and each moment is the same as when all is compared', async t => {
  t.mock.method(real, 'wait', async () => {})
  const saves = join(import.meta.dirname, 'saves')
  for (const v of readdirSync(saves).filter(f => f.startsWith('v'))) {
    const d = join(dir(), 'life'), w = new World(dir()); w.stop(); cpSync(join(saves, v), d, { recursive: true })
    const p = new Past(d, () => ({ name: '', state: w.state, page: null }), v => outside({ ...v, now: 0, cost: null }), w), days = readdirSync(join(d, 'past')).flatMap(f => (/^\d+/.exec(f) ?? []).map(Number)).filter(n => n < dayOf(Date.now()))
    assert(days.length > 1); for (const n of new Set(days)) await sameAs(p, n, v)
  }
})

test('also with many things, over midnight, and while the day grows or ends', async t => {
  const { w, p, pass } = life(t), some = ['bench', 'table', 'box', 'shelf', 'chair'] as const
  t.mock.method(real, 'wait', async () => {})
  for (let i = 0; i < 150; i++) thing(w, some[i % 5]!, { x: w.state.x + 20 + (i % 20) * 3, z: w.state.z + Math.floor(i / 20) * 3, turn: i }, { name: i % 3 ? some[i % 5]! : `bench ${i}` })
  for (let i = 0; i < 30; i++) heap(w, { stick: 1 + (i % 4), clay: 2 })
  const act = (i: number) => { // things come, change and go, at the end, at the beginning and in the middle, and some come back as they were
    const s = w.state, b = s.built
    if (i % 5 === 0) s.built = b.slice(1); else if (i % 5 === 1) s.built = b.filter((_, k) => k !== 100 + i); else if (i % 5 === 2) s.built = [...b.slice(0, 40), { ...b[40]!, wear: i / 100 }, ...b.slice(41)]; else if (i % 5 === 3) thing(w, 'bench', { x: s.x + 9, z: s.z + 30 + i, turn: 0 }); else s.built = b.map(o => ({ ...o }))
    if (i % 4 === 0) s.heaps = [s.heaps.at(-1)!, ...s.heaps.slice(0, -1)]
    w.changed(['Washed', 'Kept a thought', 'Drank water'][i % 3]!)
  }
  for (let i = 0; i < 40; i++) { if (i % 6 === 0) w.walkTo(i % 12 ? 'pool' : 'great tree'); act(i); pass(HOUR / 2) }
  await turns(); const today = dayOf(Date.now()); assert(today > 62000)
  for (let d = 62000; d <= today; d++) await sameAs(p, d, 'many things')
  // Each look at the clock is 11 ms later, so the world gets a turn after each moment, and it lives on.
  let now = 1e9, n = 0; t.mock.method(performance, 'now', () => (now += 11))
  for (const until of ['grows', 'ends'] as const) for (const [own, old] of FORMS.slice(0, 2)) {
    act(++n); now += 5000; const d = dayOf(Date.now()), was = JSON.parse(JSON.stringify(whole(p.lines(d), own, old))) as Line<Kept>[]
    let there = false; const got = dayFrom(p, d, own, old).finally(() => { there = true })
    await turns(2); assert(!there, 'the world has its turn'); if (until === 'ends') pass(DAY); act(++n)
    const { day, keep } = await got
    assert.deepEqual(day.lines, was, `${until}: as it was when it was asked`); assert.equal(keep, 'no-store', 'what is not whole is asked for again')
    await turns(); now += 5000; await sameAs(p, d, until) // the whole of it
  }
})

test('the way he walked ends where he is, and the squares keep it', () => {
  const walk = { kind: 'walk', path: [[0, 0], [10, 0], [10, 10]] as [number, number][], start: 1000 }
  assert.deepEqual(wayOf([{ t: 1000, s: { activity: walk } }, { t: 9000, s: { activity: walk } }], 16_000, 1), [[[0, 0], [10, 0], [10, 5]]])
  assert.deepEqual(wayOf([{ t: 1000, s: { activity: walk } }, { t: 6000, s: { activity: { kind: 'idle' } } }], 1e9, 1), [[[0, 0], [5, 0]]])
  const been = walkedOn(walkedOn({}, [[[0, 0], [10, 0]]]), [[[-5000, 700], [-5000, 701]]])
  assert.deepEqual(squaresOf(been), [[2, 2], [6, 2], [10, 2], [-4998, 702]], 'also far out')
  assert.deepEqual(walkedOn(been, [[[0, 0], [10, 0]]]), been); assert.equal(walkedOn(been, []), been); assert.deepEqual(squaresOf({}), [])
  assert.deepEqual(diff(been, walkedOn(been, [[[12, 0], [12, 1]]])), { '0,0': ['f'] }, 'a day keeps only the blocks that are new')
})

test('things with a place are found under any name in the state', () => {
  assert.deepEqual(thingsOf({ walls: [{ id: 1, at: [2, 3], what: 'wall', deep: { no: 1 } }, null], items: [{ id: 'cap', x: 1, z: 1 }], built: [{ id: 'b', x: 1, z: 2, held: true }], log: [{ at: 5, text: 'x' }], n: 4 }), { walls: [{ id: 1, what: 'wall', x: 2, z: 3 }] })
})

function life(t: TestContext, d = dir()) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: T0 })
  const w = new World(d)
  w.pauses = false
  t.after(() => w.stop())
  return { w, d, p: past(w, d), pass: (ms: number) => { for (let k = 0; k < ms; k += 5000) t.mock.timers.tick(5000) } }
}

test('every moment of a life comes back as it was, also after the day is packed, and he and his world are not touched', async t => {
  const { w, d, p, pass } = life(t), was: { t: number; v: unknown }[] = []
  w.on('change', () => was.push({ t: Date.now(), v: tidy(w.state) }))
  w.state.skills['making fire'] = { level: 1, at: T0, day: 0, times: 0, told: 3 }; heap(w, { flint: 2, grass: 2, stick: 9 }); for (let i = 0; i < 20 && !w.state.fires.length; i++) { w.making.tries.attempt({ action: 'hit', things: ['2 flint', '1 grass', '3 sticks'], idea: 'fire' }); while (w.state.activity.kind !== 'idle') pass(5000) } w.say('It is warm.'); w.hear('A secret for him', 'Anna'); w.writeDiary('One.')
  for (let i = 0; i < 8; i++) { w.walkTo(i % 2 ? 'pool' : 'great tree'); pass(2 * HOUR) }
  w.sleep(); pass(12 * HOUR); await turns()
  const again = new Past(d, () => ({ name: '', state: w.state, page: null }), v => v, w), files = readdirSync(join(d, 'past'))
  assert(files.includes('62000.jsonl.gz') && !files.includes('62000.jsonl') && files.includes('62001.jsonl'), files.join())
  for (const q of [p, again]) for (const [i, m] of was.entries()) if (was[i + 1]?.t !== m.t) assert.deepEqual(q.at(m.t)?.v.state, m.v, `at ${m.t}`)
  assert.equal(p.at(dayStart(62001))!.t, dayStart(62001), 'the next day begins with a whole picture')
  assert(!/past|record/i.test(w.describe()))
  assert.deepEqual(JSON.parse(readFileSync(join(d, 'world.json'), 'utf8')).state, undefined)
  const marks = p.life().marks.map(m => m.text)
  assert(marks.includes('Made a fire, for the first time'), marks.join('; '))
  const packed = readFileSync(join(d, 'past', '62000.jsonl.gz'))
  pass(DAY); await turns()
  assert.deepEqual(readFileSync(join(d, 'past', '62000.jsonl.gz')), packed, 'an old file is never written again')
  assert.deepEqual(p.progress(true).days.map(r => r.d), [62000, 62001, 62002])
  // The long view can be lost: it is made again from the days.
  const rows = readFileSync(join(d, 'past', 'days.jsonl'), 'utf8')
  rmSync(join(d, 'past', 'days.jsonl'))
  const p3 = new Past(d, () => ({ name: '', state: w.state, page: null }), v => outside({ ...v, now: 0, cost: null }), w); await turns()
  assert.equal(readFileSync(join(d, 'past', 'days.jsonl'), 'utf8'), rows)
  assert.equal(p3.life().days.length, 1)
})

test('a crash in the middle of a line, or between packing and removing, costs one line at most', async t => {
  const { w, d, p, pass } = life(t), file = join(d, 'past', '62000.jsonl')
  w.walkTo('fire'); pass(120_000)
  const good = p.lines(62000).length, before = p.at(Date.now())!.v
  appendFileSync(file, '{"t":123,"d":{"state":{"x":[')
  w.removeAllListeners('change') // the old process is gone
  const p2 = past(w, d)
  assert.equal(p2.lines(62000).length, good + 1)
  assert.deepEqual(p2.at(Date.now())!.v.state, tidy(w.state))
  assert.deepEqual(p2.lines(62000)[good - 1]!.v.state, before.state)
  pass(1000); w.say('More.')
  assert.equal(p2.at(Date.now())!.v.state.said!.text, 'More.')
  // Both files are there: the open one is whole and counts.
  writeFileSync(file + '.gz', 'half a file')
  w.removeAllListeners('change')
  const p3 = past(w, d)
  assert.equal(p3.at(Date.now())!.v.state.said!.text, 'More.')
  pass(DAY); await turns()
  assert.deepEqual(readdirSync(join(d, 'past')).filter(f => f.startsWith('62000')), ['62000.jsonl.gz'])
  assert.equal(p3.lines(62000).at(-1)!.v.state.said!.text, 'More.')
})

test('a record that cannot be written does not stop him, and it goes on later', t => {
  const { w, d, p, pass } = life(t), said = t.mock.method(console, 'error', () => undefined)
  rmSync(join(d, 'past'), { recursive: true }); writeFileSync(join(d, 'past'), 'in the way')
  w.say('Hello.'); w.walkTo('fire'); pass(60_000)
  assert.equal(w.state.said!.text, 'Hello.'); assert.equal(said.mock.callCount(), 1)
  rmSync(join(d, 'past')); mkdirSync(join(d, 'past'))
  w.say('Again.')
  assert.equal(p.at(Date.now())!.v.state.said!.text, 'Again.')
})

test('after a restore the record goes on, and the time that was taken back stays readable', t => {
  const { w, d, p, pass } = life(t)
  w.writeDiary('Old.'); pass(60_000)
  const name = keep(d, 'hours', Date.now()), then = Date.now()
  pass(HOUR); w.say('This will be lost.'); const lost = Date.now()
  pass(HOUR); w.stop(); restore(d, name, Date.now()); const now = Date.now()
  pass(MINUTE)
  const w2 = new World(d); t.after(() => w2.stop())
  const p2 = past(w2, d)
  assert.equal(p2.at(lost)!.v.state.said!.text, 'This will be lost.')
  assert.equal(p2.at(Date.now())!.v.state.said, null)
  assert.deepEqual(p2.breaks, [{ at: now, to: then }])
  assert.deepEqual(p2.life().breaks, p2.breaks)
  assert(!Object.keys(JSON.parse(readFileSync(join(d, 'world.json'), 'utf8')) as object).includes('past'))
  void p
})

test('while the computer was off nothing is made up', t => {
  const { w, d, pass } = life(t)
  pass(MINUTE); w.stop()
  t.mock.timers.setTime(Date.now() + 5 * HOUR)
  const w2 = new World(d); t.after(() => w2.stop())
  const p = past(w2, d), off = stood(p.lines(62000))
  assert.equal(off.length, 1); assert(off[0]![1] - off[0]![0] > 4 * HOUR)
  assert.equal(indexAt([], 5), -1)
})

test('the second copy takes the record while it grows, and a day that is packed later counts once', async () => {
  const d = dir(), to = dir(), w = new World(d); prepare(to); w.stop(); w.save(); keep(d, 'by-hand', T0)
  const p = join(d, 'past'), q = join(to, 'past'), line = (t: number) => JSON.stringify({ t, d: { state: { x: [t] } } }) + '\n', whole = JSON.stringify({ t: T0, all: { name: 'A', state: { ...w.state, x: 1 } } }) + '\n'
  mkdirSync(p, { recursive: true }); writeFileSync(join(p, '62000.jsonl'), whole + Array.from({ length: 20_000 }, (_, i) => line(T0 + i + 1)).join(''))
  const grow = setInterval(() => appendFileSync(join(p, '62000.jsonl'), line(T0 + 30_000)), 0)
  for (let i = 0; i < 5; i++) await copy(d, to, T0)
  clearInterval(grow)
  assert(readFileSync(join(p, '62000.jsonl')).subarray(0, readFileSync(join(q, '62000.jsonl')).length).equals(readFileSync(join(q, '62000.jsonl'))))
  writeFileSync(join(p, '62000.jsonl.gz'), gzipSync(readFileSync(join(p, '62000.jsonl')))); rmSync(join(p, '62000.jsonl'))
  // Both are there when a disk was full in between: the longer one is whole.
  const back = dir(), r = (o: string) => new Past(o, () => ({ name: '', state: w.state }), v => v, w).lines(62000).length, n = r(d)
  mkdirSync(join(back, 'past')); for (const f of ['62000.jsonl']) writeFileSync(join(back, 'past', f), readFileSync(join(q, f))); writeFileSync(join(back, 'past/62000.jsonl.gz'), readFileSync(join(p, '62000.jsonl.gz')))
  assert.equal(r(back), n); assert(n > 20_000)
  await copy(d, to, T0); assert(!existsSync(join(q, '62000.jsonl')) && existsSync(join(q, '62000.jsonl.gz')))
})

async function serve(t: TestContext) {
  const d = dir(), w = new World(d), journal = new Journal(d), memory = new Memory(d), dist = dir()
  mkdirSync(join(dist, 'garden')); for (const f of ['index.html', 'main.js', 'raccoon.bin', 'garden.bin', 'admin.html', 'admin.js', 'progress.js']) writeFileSync(join(dist, f), f)
  const p = past(w, d), view = (): View => ({ now: Date.now(), name: 'Test', state: w.state, cost: null })
  const s = openWindow(w, view, () => undefined, dist, undefined, admin({ world: w, view, journal, memory, mind: () => undefined, dir: d, dist, past: p }), p.public).admin.listen(0, '127.0.0.1')
  await new Promise(r => s.once('listening', r))
  t.after(() => { s.close(); s.closeAllConnections(); w.stop() })
  return { w, p, journal, memory, base: `http://127.0.0.1:${(s.address() as AddressInfo).port}` }
}

test('a window outside gets the past without his inner life, and without what people said to him', async t => {
  const { w, base, memory } = await serve(t), d = dayOf(Date.now())
  w.hear('A secret word: walnut', 'Annabel'); w.feel('jealous', 'because of the walnut'); w.wild.post('Dear walnut', 'Bobby')
  w.state.news.push('walnut news'); w.state.recipes.push({ key: 'k', name: 'walnut soup', times: 1 }); w.state.skills.drawing = { level: 0.7, at: 1, day: 1, times: 1, told: 0 }
  w.writeDiary('A walnut thought.'); w.making.pages.write('A page', 'Text', 1, Date.now()); w.writeDiary('First walnut page.'); w.writeDiary('Second page.'); w.state.diary.push({ at: Date.now(), text: 'A walnut thought from an old record' }); w.changed('Kept a thought'); w.changed('Drew a picture: walnut and me'); w.changed('Hung a drawing on the wall: walnut'); w.changed('Became ill'); w.say('A fine day'); w.changed('Made a fire')
  memory.night(1, Date.now(), 'A walnut dream', 'I am a walnut')
  for (const path of [`past/day?d=${d}`, 'past/life', 'past/progress', 'past/way', 'past/drawings']) {
    const r = await fetch(`${base}/${path}`), text = await r.text()
    assert.equal(r.status, 200, path)
    // The last page that he wrote in his diary was open for all at that moment, as it is now. His thoughts never were, also not from a record that does not say what they are.
    assert(!/walnut|Annabel|Bobby|jealous/i.test(text.replaceAll('First walnut page.', '')), `${path}: ${/.{40}(walnut|Annabel|Bobby|jealous).{20}/i.exec(text)?.[0]}`)
    if (path === 'past/progress') assert.deepEqual((apply({ bars: {}, low: {}, skills: {}, did: {}, things: {}, made: 0, at: [0, 0], been: {} }, (JSON.parse(text) as { days: { sum: Patch }[] }).days[0]!.sum) as Sum).skills, {})
  }
  const day = await (await fetch(`${base}/past/day?d=${d}`)).json() as DayRecord<Kept>, last = replay(day.lines as Line<Kept>[]).at(-1)!.v
  assert.deepEqual(last.state.diary.map(e => e.text), ['Second page.']); assert.equal(last.state.feeling, null); assert.deepEqual(last.state.events.slice(-5).map(e => e.text), ['Wrote in the diary', 'Drew a picture', 'Hung a drawing on the wall', 'Said: "A fine day"', 'Made a fire'])
  // The big moments and the counts follow the same list. The page behind the scenes has everything.
  const all = async (path: string) => (await fetch(`${base}/${path}`)).text()
  for (const path of [`past/day?d=${d}`, 'past/life', 'past/progress']) assert.doesNotMatch(await all(path), /Kept a thought|Became ill|"kept"|"became"/, path)
  for (const path of [`admin/past/day?d=${d}`, 'admin/past/progress']) { const text = await all(path); assert(/Kept a thought, for the first time/.test(text) && /Became ill/.test(text) && /Drew a picture: walnut and me/.test(text), path) }
  assert(day.marks.some(m => m.text === 'Drew a picture, for the first time'))
  assert(day.marks.some(m => m.kind === 'visit'))
  const own = await (await fetch(`${base}/admin/past/day?d=${d}`)).text(), dreams = await (await fetch(`${base}/admin/past/life`)).json() as Life
  assert(own.includes('jealous') && dreams.marks.some(m => m.kind === 'dream'))
  assert.equal((await fetch(`${base}/admin/past/life`, { headers: { 'X-Forwarded-For': '1.2.3.4' } })).status, 404)
})

test('wrong input at the addresses of the past gives a plain answer', async t => {
  const { base, w, p } = await serve(t), code = async (at: string, o?: RequestInit) => (await fetch(`${base}/${at}`, o)).status, d = dayOf(Date.now())
  for (const q of ['', '?d=', '?d=abc', '?d=-1', '?d=1.5', '?d=../world', '?d=99999999', '?d=1e4', '?d=%00']) assert.equal(await code(`past/day${q}`), 400, q)
  assert.equal(await code(`past/day?d=${d + 1}`), 404); assert.equal(await code('past/'), 404); assert.equal(await code('past/days.jsonl'), 404); assert.equal(await code('past/../world.json'), 404); assert.equal(await code('past/%2e%2e%2fworld.json'), 404)
  assert.equal(await code('past/drawings?before=x'), 400); assert.equal(await code(`past/day?d=${d}`, { method: 'POST' }), 405)
  for (const q of ['then', 'steps?at=x', 'steps?at=-5', 'then?at=NaN', 'memory?at=1e99']) assert.equal(await code(`admin/${q}`), q === 'then' ? 404 : 400, q)
  assert.equal(await code('admin/then?at=5000'), 404)
  // All 60 ask at the same moment. Over the network a busy computer spreads them out, and then nobody has to wait.
  const many = await Promise.all(Array.from({ length: 60 }, () => new Promise<number>(done => { let is = 0; const res = { destroyed: false, headersSent: false, writeHead(c: number) { is = c; return res }, end() { done(is) } }; p.answer('life', new URLSearchParams(), res as unknown as ServerResponse, false) })))
  assert.deepEqual([many.filter(c => c === 200).length, many.filter(c => c === 503).length], [30, 30], 'a crowd does not take all the time of the world')
  assert.equal(w.state.activity.kind, 'idle')
})

test('one who asks for all days again and again gets a small part of the time, and one who looks back waits for nothing', async t => {
  const { w, d, p, pass } = life(t), day = 62000, shown = join(d, '.shown')
  for (let i = 0; i < 8; i++) { w.walkTo(i % 2 ? 'pool' : 'great tree'); pass(10 * HOUR); await turns() }
  assert(w.state.born && p.life().days[0]![1] >= day + 3)
  let now = 1000, read = 0; const rests: number[] = [], lines = p.lines.bind(p)
  t.mock.method(performance, 'now', () => now); t.mock.method(real, 'wait', async (ms: number) => { rests.push(ms); now += ms })
  p.lines = n => { read++; now += 500; return lines(n) }
  const ask = (n: number, own = false, q = 'kinds') => new Promise<string>(done => { const res = { destroyed: false, headersSent: false, writeHead() { return res }, end(b?: Buffer) { done(b?.toString('base64') ?? '') } }; p.answer('day', new URLSearchParams(`d=${n}&${q}`), res as unknown as ServerResponse, own) })
  const first = await ask(day); assert(first); await turns(); assert(rests[0]! <= 200, 'the first days come at once')
  assert.deepEqual(readdirSync(shown), [`${day}-false-false.gz`]); assert.equal(await ask(day), first); assert.equal(read, 1); assert.equal(rests.length, 1)
  await ask(day, true); await turns(); assert.equal(readdirSync(shown).length, 1, 'what only the owner may see is not laid down there')
  // Today is made anew after some seconds, for each of its two forms.
  const today = dayOf(Date.now()); read = 0
  for (let i = 0; i < 3; i++) for (const q of ['kinds', '']) { w.changed(`Washed ${i}`); await ask(today, false, q); await turns() }
  assert(read <= 4 && read >= 2, `${read}`)
  now += 60_000; read = 0; rests.length = 0; const from = now
  for (let i = 0; i < 36; i++) { w.changed('Washed'); await ask(today, true); await turns() } // for the owner today is never late
  assert(rests.every(ms => ms <= 5000) && rests.at(-1)! > 1500, rests.join()); assert(read * 500 < 0.3 * (now - from), 'a small part of the time')
  // A start begins without any, because a new program can show less.
  const again = new Past(d, () => ({ name: '', state: w.state, page: null }), v => v, w); assert(!existsSync(shown)); again.note()
})

test('a ready day that is broken on the disk is made again', async t => {
  const { w, d, p, pass } = life(t)
  for (let i = 0; i < 11; i++) { w.walkTo(i % 2 ? 'pool' : 'great tree'); pass(DAY); await turns() }
  t.mock.method(real, 'wait', async () => {})
  const ask = (n: number, own = false, q = 'kinds') => new Promise<string>(done => { const res = { destroyed: false, headersSent: false, writeHead() { return res }, once() {}, end(b?: Buffer) { done(gunzipSync(b!).toString()) } }; p.answer('day', new URLSearchParams(`d=${n}&${q}`), res as unknown as ServerResponse, own) })
  const file = join(d, '.shown', '62000-false-false.gz'), first = await ask(62000), others = async () => { for (let i = 1; i < 10; i++) { await ask(62000 + i, true); await ask(62000 + i, true, ''); await ask(62000 + i, false, '') } } // more than the 24 that it has at hand
  await others(); assert.equal(await ask(62000), first); await others()
  writeFileSync(file, readFileSync(file).subarray(0, 90)); assert.equal(await ask(62000), first); assert(readFileSync(file).length > 90)
})

test('what is ready on the disk never stands in the way: a folder that stays, a full disk, and one who asks for too much of it', async t => {
  const { w, d, p, pass } = life(t), shown = join(d, '.shown'), good = { rm: fs.rmSync, write: fs.writeFileSync }, back = () => { fs.rmSync = good.rm; fs.writeFileSync = good.write; syncBuiltinESMExports() }
  t.after(back); t.mock.method(console, 'error', () => {}); t.mock.method(real, 'wait', async () => {})
  for (let i = 0; i < 11; i++) { w.walkTo(i % 2 ? 'pool' : 'great tree'); pass(DAY); await turns() }
  const open: (() => void)[] = [], ask = (from: Past, n: number, { q = 'kinds', own = false, who = '' } = {}) => new Promise<number>(done => { let code = 0; const res = { destroyed: false, headersSent: false, writeHead(c: number) { code = c; return res }, once(_: string, f: () => void) { open.push(f) }, end() { done(code) } }; from.answer('day', new URLSearchParams(`d=${n}&${q}`), res as unknown as ServerResponse, own, undefined, who) })
  // The disk gets full: nothing of the folder stays, and he gets his answer.
  fs.writeFileSync = ((f: string, b: Buffer) => { good.write(f, b.subarray(0, 9)); throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' }) }) as unknown as typeof good.write; syncBuiltinESMExports()
  assert.equal(await ask(p, 62000), 200); assert(!existsSync(shown)); back()
  // Nine days are on the disk and no longer at hand. One address gets six of them at a time.
  for (let i = 1; i < 10; i++) await ask(p, 62000 + i)
  for (let i = 1; i < 10; i++) for (const q of ['kinds', '', 'own']) await ask(p, 62000 + i, { q: q === 'own' ? '' : q, own: q !== 'own' })
  assert.deepEqual(await Promise.all([1, 2, 3, 4, 5, 6, 7].map(i => ask(p, 62000 + i, { who: 'x' }))), [200, 200, 200, 200, 200, 200, 503]); assert.equal(open.length, 6)
  assert.equal(await ask(p, 62007, { who: 'y' }), 200); for (const f of open.splice(0)) f(); assert.equal(await ask(p, 62008, { who: 'x' }), 200)
  // The folder cannot be taken away at a start. The look back is there all the same.
  fs.rmSync = ((f: string, o: object) => { if (String(f).endsWith('.shown')) throw new Error('EBUSY'); good.rm(f, o) }) as typeof good.rm; syncBuiltinESMExports()
  const again = new Past(d, () => ({ name: '', state: w.state, page: null }), v => v, w)
  assert.equal(again.life().days[0]![0], 62000); assert.equal(await ask(again, 62001), 200)
})

test('the thoughts of a packed day are there when one looks back', () => {
  const d = dir(), j = new Journal(d), OUT = 86_400_000
  for (let i = 0; i < 40; i++) j.write({ at: T0 + i * OUT, kind: 'thought', feeling: 'calm', mood: 50, place: '', self: [`day ${i}`] })
  assert(j.steps.length < 40, 'older days are packed')
  for (const k of [0, 5, 20, 39]) assert.equal(j.page(j.after(T0 + k * OUT + 10), 1)[0]!.self![0], `day ${k}`)
  assert.equal(j.after(T0 - 1), 0)
})

test('behind the scenes the lists follow the moment', async t => {
  const { base, journal, memory, w } = await serve(t), at = Date.now()
  const step = (at: number, text: string) => journal.write({ at, kind: 'thought', feeling: 'calm', mood: 50, place: '', self: [text] })
  step(at - 1000, 'early'); step(at + 60_000, 'late')
  memory.night(1, at - 500, 'dream one', 'I am small'); memory.night(2, at + 60_000, 'dream two', 'I am big')
  const wish = memory.wishes.add('See the hill', '', at - 900, w.state.born)!
  wish.ended = at + 5000; wish.is = 'done'
  const get = async <T>(p: string) => await (await fetch(`${base}/admin/${p}at=${at + 10}`)).json() as T
  assert.deepEqual((await get<{ self: string[] }[]>('steps?')).map(s => s.self), [['early']])
  assert.deepEqual((await get<{ selves: { text: string }[] }>('memory?')).selves.map(s => s.text), ['I am small'])
  assert.deepEqual((await get<{ is: string; end: unknown }[]>('wishes?')).map(w => [w.is, w.end]), [['open', null]])
  w.state.diary.push({ at: at - 700, text: 'early page' }, { at: at + 60_000, text: 'late page' })
  const [today] = await get<{ day: number; thoughts: number; diary: { text: string }[]; dream: string }[]>('days?')
  assert.deepEqual([today!.thoughts, today!.diary.map(e => e.text)], [1, ['early page']], 'the last day is only a part')
  step(at + 24 * HOUR, 'another day')
  assert.equal((await get<{ day: number }[]>('days?'))[0]!.day, today!.day)
  assert((await (await fetch(`${base}/admin/days?before=`)).json() as { day: number }[])[0]!.day > today!.day)
  const then = await get<{ self: string; needs: object; state: { x: number } }>('then?')
  assert.equal(then.self, 'I am small'); assert(Math.abs(then.state.x - w.state.x) < 1e-3); assert('food' in then.needs)
  assert(existsSync(join(memory.dir, 'past')))
})

test('the way over days without a record goes on in the same direction', () => {
  const days: Life['days'] = [[1, 9], [11, 14], [18, 24]]
  assert.deepEqual([dayTo(days, 9, 1), dayTo(days, 10, 1), dayTo(days, 15, 1), dayTo(days, 25, 1)], [9, 11, 18, undefined])
  assert.deepEqual([dayTo(days, 17, -1), dayTo(days, 10, -1), dayTo(days, 0, -1), dayTo(days, 18, -1)], [14, 9, undefined, 18])
  assert.deepEqual([dayTo(days, 15), dayTo(days, 17), dayTo(days, 10), dayTo(days, 0), dayTo(days, 30), dayTo([], 3)], [14, 18, 9, 1, 24, undefined])
})

test('a day opens just before the largest thing that happened, and the button for the next event does not stop at each meal', () => {
  const d = 62000, at = (h: number) => dayStart(d) + h * HOUR, mark = (h: number, kind: Mark['kind'], text: string): Mark => ({ at: at(h), kind, text }), first = ', for the first time'
  const small = [mark(3, 'visit', 'Somebody spoke to him'), mark(4, 'first', `Drank water${first}`), mark(5, 'first', `A robin lands on the grass${first}`)], trap = mark(17, 'made', `Built the fish trap${first}`), roof = mark(9, 'made', 'Built the left half of the roof')
  assert.equal(largestMark([...small, trap])!.text, trap.text); assert.equal(largestMark([...small, trap, roof])!.text, roof.text, 'a home is larger'); assert.equal(largestMark([roof, mark(11, 'made', 'Built the right half of the roof')])!.at, at(11), 'the newest of two')
  assert.equal(largestMark([trap, mark(2, 'end', 'Died of old age')])!.kind, 'end'); assert.equal(largestMark(small.slice(1)), undefined); assert.equal(largestMark([]), undefined)
  const go = bestTime(d, [...small, trap]); assert(go < trap.at && go >= trap.at - MINUTE, 'just before it'); assert.equal(bestTime(d, small.slice(1)), dayStart(d) + DAY / 2); assert.equal(bestTime(d, [mark(0, 'made', 'Built the bench')]), dayStart(d), 'not on the day before')
  const events = ['Ate a root', 'Walked to the pool', 'Drank water', 'Gathered 3 sticks', 'Laid down 3 sticks', 'Sang a song', 'Stood up'].map((text, i) => mark(10 + i / 10, 'first', text)), said = (marks: Mark[]) => stopsOf(events, marks).map(e => e.text)
  assert.deepEqual(said([trap]), ['Sang a song']); assert.deepEqual(said([]), ['Ate a root', 'Drank water', 'Gathered 3 sticks', 'Laid down 3 sticks', 'Sang a song'], 'on a day with nothing else they are all there is')
})
test('a finger finds a mark from farther away than a mouse', () => {
  const marks: Mark[] = [{ at: dayStart(62000) + 12 * HOUR, kind: 'made', text: 'Built the bench' }, { at: dayStart(62000) + 13 * HOUR, kind: 'made', text: 'Built the table' }], at = (px: number, finger: boolean) => markNear(marks, dayStart(62000) + 12 * HOUR - (px / 360) * DAY, 360, finger)?.text
  assert.equal(at(5, false), 'Built the bench'); assert.equal(at(15, false), undefined); assert.equal(at(15, true), 'Built the bench'); assert.equal(at(40, true), undefined); assert.equal(at(-12, true), 'Built the table', 'the nearest one')
})

test('a window that is open gets a sign of life that a page can see', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const { base } = await serve(t)
  for (const path of ['news', 'admin/news']) {
    const from = (await fetch(`${base}/${path}`)).body!.getReader(), words = new TextDecoder()
    let text = words.decode((await from.read()).value)
    t.mock.timers.tick(25_000)
    while (!text.includes('event: alive\ndata: 1\n\n')) { const { value, done } = await from.read(); assert(!done); text += words.decode(value) }
    await from.cancel()
  }
})

/** The news as they come over the line, and what a browser can read of them at once. */
async function newsOf(base: string, accept?: string) {
  const { hostname, port } = new URL(base), raw: Buffer[] = []
  const res = await new Promise<IncomingMessage>((done, no) => request({ hostname, port, path: '/news?kinds', agent: false, headers: accept === undefined ? {} : { 'Accept-Encoding': accept } }, done).on('error', no).end()), small = res.headers['content-encoding'] === 'gzip', gone = new Promise<void>(r => res.once('close', r))
  let text = ''
  const read = small ? res.on('data', (b: Buffer) => raw.push(b)).pipe(createGunzip({ flush: constants.Z_SYNC_FLUSH })) : res.on('data', (b: Buffer) => raw.push(b))
  read.on('data', (b: Buffer) => { text += b.toString() }).on('error', () => {}); res.on('error', () => {})
  return { res, small, raw, gone, all: () => text, until: async (end: string) => { while (!text.includes(end) || !text.endsWith('\n\n')) await new Promise(r => setTimeout(r, 1)); return text } }
}

test('the news are packed for who can read it, each one is there at once, and a window can begin at any time', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const { w, base } = await serve(t), never = await Promise.all([newsOf(base), newsOf(base, 'gzip;q=0, br'), newsOf(base, 'identity')]), some: Awaited<ReturnType<typeof newsOf>>[] = await Promise.all([newsOf(base, 'gzip'), newsOf(base, 'br, GZIP;q=0.5'), newsOf(base, 'deflate, gzip;q=1.0, *;q=0')])
  assert.deepEqual([...never, ...some].map(n => n.small), [false, false, false, true, true, true])
  for (let i = 0; i < 6; i++) {
    if (i === 3) some.push(await newsOf(base, 'gzip')) // it does not have what came before
    w.say(`Word ${i} æøå`); for (const n of [...never, ...some]) await n.until(`Word ${i} æøå`) // no later message helps it on
    t.mock.timers.tick(25_000); for (const n of [...never, ...some]) { while (n.all().split('event: alive').length - 1 < (n === some[3] ? i - 2 : i + 1)) await new Promise(r => setTimeout(r, 1)) }
  }
  const words = (text: string) => text.split('\n\n').filter(Boolean).map(m => m.replace(/"now":\d+/, '')), plain = words(never[0]!.all())
  for (const n of [...never, ...some.slice(0, 3)]) assert.deepEqual(words(n.all()), plain); const late = words(some[3]!.all()).slice(1); assert(late.length >= 6); assert.deepEqual(late, plain.slice(-late.length), 'the same words') // the world can have something of its own to tell in between
  const size = (n: { raw: Buffer[] }) => Buffer.concat(n.raw).length; assert(size(some[0]!) < size(never[0]!) / 2, `${size(some[0]!)} of ${size(never[0]!)}`)
  for (const n of some) assert.equal(gunzipSync(Buffer.concat(n.raw), { finishFlush: constants.Z_SYNC_FLUSH }).toString(), n.all(), 'one gzip stream that is not over')
  for (const n of [...never, ...some]) n.res.destroy()
})

test('a window that takes nothing any more is closed, packed or not, and the others go on', async t => {
  const { w, base } = await serve(t), good = await newsOf(base, 'gzip'), stuck = await Promise.all(['gzip', 'identity'].map(a => newsOf(base, a)))
  for (const n of stuck) { n.res.unpipe(); n.res.removeAllListeners('data'); n.res.pause() }
  let seed = 3; const noise = () => Array.from({ length: 40_000 }, () => (seed = (seed * 16807) % 2147483647).toString(36)).join('')
  for (let i = 0; i < 60; i++) { w.state.said = { text: `${i}. ${noise()}`, at: i } as typeof w.state.said; w.changed(); await good.until(`"${i}. `) }
  for (const n of stuck) { n.res.resume(); await n.gone }
  w.say('Still here'); await good.until('Still here'); good.res.destroy()
})
