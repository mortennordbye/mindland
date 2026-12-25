/** His own drive: joy follows what is new, he gets bored of the same walks, likes grow out of what he does, and he feels how his place looks. */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import './tmp.ts'
import { Drives } from '../src/server/drives.ts'
import { freshBody } from '../src/shared/body.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { BORED_FROM, boredom, boredWords, careAt, careWords, comfort, did, FLOOR, fresh, HALF, JOY, leastFun, lift, likes, met, MOST_USED, usedTo, type DriveFile } from '../src/shared/drive.ts'
import { mayReachHim } from '../src/shared/grow.ts'
import type { Built } from '../src/shared/made.ts'
import { funAt, needs, type State } from '../src/shared/state.ts'

const T0 = Date.UTC(2026, 10, 2) // one of his mornings at 6, see MIDNIGHT in clock.ts
const newDir = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-drive-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
const near = (a: number, b: number, by = 1e-9) => assert(Math.abs(a - b) <= by, `${a} is not ${b}`)

// ---- days of a life. The amounts are the ones of the game: the ones of JOY, and a song 18, gathering 4, to sit on something 15.
type Joy = [name: string, much: number]
type Life = { d: DriveFile; fun: State['fun']; now: number }
const at = (now: number, fun: State['fun']) => ({ activity: { kind: 'idle' }, fun }) as State
const begin = (): Life => ({ d: fresh(), fun: { at: T0, level: 70 }, now: T0 })
/** As World#enjoy does it with his drive. */
const easy = (l: Life, name: string, much: number, now: number) => { const m = met(l.d, name, much, now); l.d = m.drive; return m.much }
/** One day: 16 hours awake with these joys spread over it, then 8 hours of sleep. least and mean are of his fun at each joy, before it comes. */
function day(l: Life, joys: Joy[], enjoy: (l: Life, name: string, much: number, now: number) => number = easy) {
  const start = l.now, step = (16 * HOUR) / joys.length, seen: number[] = []
  joys.forEach(([name, much], i) => {
    const now = start + (i + 1) * step, fun = funAt(at(now, l.fun), now)
    seen.push(fun); l.fun = enjoy === easy ? { at: now, level: lift(fun, easy(l, name, much, now)), least: leastFun(0) } : { at: now, level: Math.min(100, fun + enjoy(l, name, much, now)) }
  })
  const evening = start + 16 * HOUR, end = funAt(at(evening, l.fun), evening), bored = boredom(l.d, end, evening)
  l.fun = { ...l.fun, at: start + DAY, level: end }; l.now = start + DAY // in his sleep it does not fall
  return { end, bored, mean: seen.reduce((a, b) => a + b, 0) / seen.length }
}
/** A day of today, as his real days were: 38 walks and looks at a dozen known places, and 2 tries of the same kind. */
const walks = (n: number): Joy[] => Array.from({ length: 40 }, (_, k) => (k % 20 === 19 ? ['try hit', JOY.attempt] : [`place ${(k * 5 + n) % 12}`, JOY.place]))
/** A day of one who makes things: 13 walks, 6 times gathering, a song, a form that he has built before, and some new things. Each second one is large, so it is a place too, and he goes to see it the next day. */
const makes = (n: number, things: number): Joy[] => {
  const all: Joy[] = [...Array.from({ length: 10 }, (_, k): Joy => [`place ${k % 5}`, JOY.place]), ...Array.from({ length: 3 }, (_, k): Joy => [`place ${5 + ((n * 3 + k) % 15)}`, JOY.place]), ...Array.from({ length: 6 }, (_, k): Joy => [`gather ${k}`, 4]), ['sing', 18], [`build ${n % 8}`, JOY.made], ...Array.from({ length: things }, (_, k): Joy => [`thing ${n} ${k}`, JOY.made]), ...(n ? Array.from({ length: things >> 1 }, (_, k): Joy => [`thing ${n - 1} ${k}`, JOY.place]) : [])]
  return all.map((j, i) => [((i * 7919 + n * 31) % 101), j] as const).sort((a, b) => a[0] - b[0]).map(x => x[1]) // mixed over the day, and the same in each run
}
/** Three meals of a known dish, and the bench by the fire. */
const rests: Joy[] = [['soup', 20], ['bench', 15], ['soup', 20], ['bench', 15], ['soup', 20]]

test('new gives all, the third time under half, and the same again and again nearly nothing', () => {
  let d = fresh()
  const gave = [0, 1, 2, 3, 4].map(k => { const m = met(d, 'the pond', 25, T0 + k * 3 * HOUR); d = m.drive; return m.much })
  assert.equal(gave[0], 25); assert(gave[1]! > 16 && gave[1]! < 20, `${gave[1]}`); assert(gave[2]! > 8 && gave[2]! < 13, `${gave[2]}`)
  for (let k = 1; k < 5; k++) assert(gave[k]! < gave[k - 1]!)
  assert.equal(met(d, 'the hill', 25, T0 + DAY).much, 25) // to be used to one thing says nothing about another
  assert.equal(met(d, 'constructor', 25, T0).much, 25); assert.equal(met(met(d, '__proto__', 25, T0).drive, '__proto__', 25, T0 + DAY).much < 25, true)
})

test('each 3 hours for 15 days: under 15 of 100, never under the floor. After 30 days away it is nearly new', () => {
  let d = fresh(), last = 1
  for (let k = 0; k < 15 * 8; k++) { const m = met(d, 'the pond', 1, T0 + k * 3 * HOUR); d = m.drive; last = m.much; assert(last >= FLOOR, `${k}: ${last}`) }
  assert(last < 0.15, `${last}`)
  const end = T0 + 119 * 3 * HOUR
  assert(met(d, 'the pond', 1, end + 30 * DAY).much > 0.8)
  assert(met(d, 'the pond', 1, end + 5 * DAY).much < 0.3) // some days are not enough
  near(usedTo(d.used['the pond'], end + HALF), usedTo(d.used['the pond'], end) / 2)
  assert.equal(usedTo(undefined, T0), 0)
  // A clock that went back does not make him more used to it.
  assert.equal(usedTo({ n: 2, at: T0 }, T0 - DAY), 2)
})

test('to and fro in one hour wins nothing', () => {
  const sum = (every: number) => { let d = fresh(), all = 0; for (let t = 0; t <= 3 * HOUR; t += every) { const m = met(d, 'the pond', 25, T0 + t); d = m.drive; all += m.much } return all }
  assert(sum(HOUR / 60) < sum(3 * HOUR) + 3, `${sum(HOUR / 60)} against ${sum(3 * HOUR)}`)
  const d = met(fresh(), 'the pond', 25, T0).drive
  assert.equal(met(d, 'the pond', 25, T0).much, 0)
})

test('it never keeps more than its names, and the one from longest ago goes', () => {
  let d = fresh()
  for (let k = 0; k < MOST_USED; k++) d = met(d, `n${k}`, 1, T0 + k).drive
  d = met(d, 'n0', 1, T0 + DAY).drive // he comes back to the first one, so the second is the oldest
  assert.equal(Object.keys(d.used).length, MOST_USED)
  const before = d, more = met(d, 'one more', 1, T0 + 2 * DAY).drive
  assert.equal(Object.keys(more.used).length, MOST_USED); assert('n0' in more.used && 'one more' in more.used && !('n1' in more.used))
  assert.equal(Object.keys(before.used).length, MOST_USED); assert('n1' in before.used) // the old file is not changed
  for (let k = 0; k < 700; k++) d = did(d, `act ${k}`, 0.5, T0 + k)
  assert(Object.keys(d.acts).length <= 300)
})

test('days of today: under the old rule his fun is nearly full, and now he gets bored of the same walks', () => {
  const old = begin(), known: Record<string, number> = {}, life = begin()
  let was = day(old, walks(0)), is = day(life, walks(0))
  assert(is.mean > 80 && is.bored < 0.1, 'the first day in a new land is not dull')
  for (let n = 1; n < 15; n++) {
    was = day(old, walks(n), (_, name, much, now) => { const joy = now - (known[name] ?? -Infinity) > 3 * HOUR ? much : 0; known[name] = now; return joy })
    is = day(life, walks(n))
    if (n >= 5) assert(is.end < 50 && is.bored > 0.6, `day ${n + 1}: fun ${is.end}, bored ${is.bored}`)
  }
  assert(was.end > 90, `${was.end}`); assert(is.end < 40 && is.bored > 0.9, `${is.end} ${is.bored}`)
  // One new valley with eight new places, and the day is good again.
  const out = day(life, [...walks(15).slice(0, 20), ...Array.from({ length: 8 }, (_, k): Joy => [`valley ${k}`, JOY.place])])
  assert(out.end > 60 && out.bored < 0.1, `${out.end} ${out.bored}`)
})

test('the days of one who makes things stay good, with four new things a day. With one they do not', () => {
  const live = (things: number) => { const l = begin(); return Array.from({ length: 30 }, (_, n) => day(l, makes(n, things))).slice(10) }
  const four = live(4), mean = four.reduce((a, d) => a + d.mean, 0) / four.length
  assert(mean > 55 && four.at(-1)!.end >= 60 && four.every(d => d.bored < 0.35), `mean ${mean}, ends ${four.map(d => Math.round(d.end))}`)
  const one = live(1)
  assert(one.at(-1)!.end < 40, `${one.at(-1)!.end}`)
})

test('a day of rest after days of making is no dull day, and after the same walks it is', () => {
  const maker = begin(), walker = begin()
  day(walker, rests) // he knows the soup and the bench
  for (let n = 0; n < 15; n++) { day(maker, makes(n, 5)); day(walker, walks(n)) }
  const a = day(maker, rests), b = day(walker, rests)
  assert(a.bored < 0.5, `${a.bored}`); assert(b.bored > 0.6, `${b.bored}`)
  const week = boredom(maker.d, a.end, maker.now + 5 * DAY); assert(week > 0.4 && week > a.bored + 0.3, `${week} ${a.bored}`) // but not for a week
})

test('to be bored hurts a little and never takes all: 40 days of the same walks leave some fun, and a place that he cares for leaves more', () => {
  const l = begin(), all = Array.from({ length: 40 }, (_, n) => day(l, walks(n))), last = all.slice(-10), mean = last.reduce((a, d) => a + d.mean, 0) / 10
  assert(last.every(d => d.end >= leastFun(0) && d.bored > 0.8), 'and he knows that he is bored'); assert(mean >= leastFun(0) && mean <= 40, `${mean}`)
  assert(leastFun(0) >= 12 && leastFun(0.5) > leastFun(0) + 5 && leastFun(1) < 60); assert.equal(leastFun(NaN), leastFun(0))
  const fun = (f: State['fun'], hours: number) => funAt(at(T0 + hours * HOUR, f), T0 + hours * HOUR)
  assert.equal(fun({ at: T0, level: 70, least: 22 }, 100), 22); assert.equal(fun({ at: T0, level: 10, least: 22 }, 100), 10, 'time alone never gives him fun'); assert.equal(fun({ at: T0, level: 70 }, 100), 0, 'as before without his drive')
})

test('what he knows gives little fun and still does his mood good, but not to and fro', () => {
  let d = fresh(), last = 1; for (let k = 0; k < 40; k++) { const m = met(d, 'the pond', 1, T0 + k * 6 * HOUR, 'walk'); if (k) assert.equal(comfort(d, 'the pond', T0 + k * 6 * HOUR), 1); d = m.drive; last = m.much }
  const end = T0 + 39 * 6 * HOUR; assert(last < 0.15); assert(comfort(d, 'the pond', end + HOUR / 10) < 0.05); assert.equal(comfort(d, 'the hill', end), 1)
  // Work that he knows pleases him more than a walk that he knows.
  assert(met(d, 'the pond', 1, end + 6 * HOUR, 'gather').much > 1.5 * met(d, 'the pond', 1, end + 6 * HOUR, 'walk').much)
})

test('with no fun at all his mood goes to "low" at the worst, and not even there when his body is well', () => {
  const happy = (much: object) => { const s = { activity: { kind: 'idle' }, fun: { at: T0, level: 0 }, body: { ...freshBody(T0), ...much }, woke: T0 - 8 * HOUR, relieved: T0 - 2 * HOUR, washed: T0 - 8 * HOUR, born: T0 - 15 * DAY, events: [] } as unknown as State; return needs(s, T0).happy }
  const plain = happy({}), well = happy({ food: 90, water: 90, warm: 90, calm: 90, health: 100, company: 70, purpose: 75 }) // 45 and 28 are the edges of feelingOf()
  assert(plain > 28, `${plain}`); assert(well > 45, `${well}`)
})

test('bored: only when his fun is low and little was new', () => {
  let news = fresh(), same = fresh()
  for (let k = 0; k < 12; k++) news = met(news, `n${k}`, 25, T0 + k * HOUR).drive
  for (let k = 0; k < 120; k++) same = met(same, `n${k % 5}`, 25, T0 - 5 * DAY + k * HOUR).drive
  const now = T0 + 12 * HOUR
  assert(boredom(same, 5, now) > 0.8); assert(boredom(news, 5, now) < 0.3); assert.equal(boredom(same, 80, now), 0); assert.equal(boredom(fresh(), 0, now), 1)
  for (let fun = 0, last = 1; fun <= 100; fun += 5) { const b = boredom(same, fun, now); assert(b >= 0 && b <= last); last = b }
})

test('what he likes grows slowly out of how he felt, and gives a little more joy', () => {
  let d = fresh()
  assert.equal(likes(d, 'sing'), 0); assert.equal(likes(d, 'constructor'), 0)
  d = did(d, 'sing', 1, T0); assert(likes(d, 'sing') > 0 && likes(d, 'sing') < 0.2, 'one good time is no love')
  for (let k = 0; k < 30; k++) { d = did(d, 'sing', 1, T0 + k * HOUR); d = did(d, 'walk', -0.3, T0 + k * HOUR); d = did(d, 'gather', 0.9, T0 + k * HOUR) }
  assert(likes(d, 'sing') > 0.9 && likes(d, 'sing') <= 1); assert(likes(d, 'walk') < -0.2)
  const more = met(d, 'the song of the rain', 20, T0, 'sing').much; assert(more > 23 && more <= 25, `${more}`)
  assert(met(d, 'the clay by the stream', 4, T0, 'gather').much > 4); assert.equal(met(d, 'the pond', 20, T0, 'walk').much, 20); assert.equal(met(d, 'sing', 20, T0).much, 20, 'a name says nothing of the kind') // what he does not like gives no less
  assert.equal(d.acts.sing!.n, 31)
  for (const odd of [NaN, Infinity, -Infinity, 1e9]) assert(Math.abs(likes(did(d, 'sing', odd, T0), 'sing')) <= 1)
  assert.equal(did(d, 'sing', NaN, T0), d); assert.equal(did(d, '', 1, T0), d)
  for (let k = 0; k < 40; k++) d = did(d, 'sing', -0.5, T0); assert(likes(d, 'sing') < 0) // he can change
})

// ---- his place

let ids = 0
const thing = (what: Built['what'], x = 0, z = 0, more: Partial<Built> = {}): Built => ({ id: `b${++ids}`, what, name: what, x, z, turn: 0, craft: 0.8, at: T0, mix: {}, work: 2, left: 0, wear: 0, ...more })
const KINDS = ['bed', 'table', 'chair', 'bench', 'shelf', 'box', 'fence', 'swing'] as const

test('care: nothing on bare land, more with different whole things and with laid ground', () => {
  assert.equal(careAt([], 0, 0), 0); assert.equal(careAt([], 0, 0, () => false), 0)
  let last = 0
  for (let k = 1; k <= KINDS.length; k++) { const c = careAt(KINDS.slice(0, k).map((w, i) => thing(w, i)), 0, 0); assert(c > last && c < 1, `${k}: ${c}`); last = c }
  const same = careAt(KINDS.map((_, i) => thing('bench', i)), 0, 0); near(same, careAt([thing('bench')], 0, 0)) // eight equal benches are one kind
  const own = (name: string) => thing('own', 1, 1, { name }); assert(careAt([own('ring'), own('star')], 0, 0) > careAt([own('ring'), own('ring')], 0, 0))
  const all = KINDS.map((w, i) => thing(w, i)), worn = all.map(b => ({ ...b, wear: 0.7 })), half = all.map(b => ({ ...b, left: 1 }))
  assert(careAt(worn, 0, 0) < 0.4 * last); assert(careAt(half, 0, 0) < last); assert.equal(careAt(all.map(b => ({ ...b, left: 2 })), 0, 0), 0)
  assert.equal(careAt([thing('mailbox'), thing('bench', 31), thing('chair', 0, 0, { held: true })], 0, 0), 0)
  const path = (long: number) => (x: number, z: number) => x > 0 && x < long && z > 0 && z < 1
  let was = 0; for (const long of [5, 10, 20]) { const c = careAt([], 0, 0, path(long)); assert(c > was); was = c }
  near(careAt([], 3.3, 1.7, path(10)), careAt([], 0, 0, path(10)), 1e-9) // the same path from another spot
  const top = careAt(all, 0, 0, () => true); assert(top > last && top <= 1)
})

test('all that he can hear about himself is a fact in plain words, and each one can come', () => {
  const ADVICE = /\b(should|could|try|maybe|perhaps|why not|you can|must|need to|let us|better)\b|\?/i, said = new Set<string>()
  for (let a = 0; a <= 100; a++) for (let b = 0; b <= 100; b++) for (const say of [boredWords, careWords]) {
    const t = say(a / 100, b / 100); if (t === undefined) continue
    said.add(t); assert(mayReachHim(t), t); assert(!ADVICE.test(t), t); assert(!/\d/.test(t), t)
  }
  assert.equal(said.size, 18, [...said].join('\n'))
  for (const v of [0, 0.35, 0.6, 0.85, 1]) for (const say of [boredWords, careWords]) { assert.equal(say(v, v), undefined); assert.equal(say(v + 0.05, v - 0.04), undefined) }
  assert(boredWords(1, 0)); assert.match(boredWords(0, 1)!, /gone|any more/); assert.match(boredWords(0.65, 1)!, /less bored/)
  assert.match(careWords(0.4, 0.2)!, /more cared for/); assert.match(careWords(0.3, 0.5)!, /less cared for/); assert.equal(careWords(NaN, 0.5), undefined)
})

// ---- the file

test('no file before the first joy, and after a new start he is as he was', t => {
  const dir = newDir(t), file = join(dir, 'drive.json'), a = new Drives(dir)
  a.did('walk', 0.5, T0); a.settle(0.2, T0); a.save(); assert(!existsSync(file))
  assert.equal(a.enjoy('the pond', 25, T0), 25); a.save(); assert(existsSync(file))
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).v, 1)
  const b = new Drives(dir); assert.deepEqual(b.file, a.file)
  const again = b.enjoy('the pond', 25, T0 + 3 * HOUR); assert(again > 15 && again < 25)
})

test('a file that has just begun knows nothing of his days, so it says nothing of them', t => {
  const d = new Drives(newDir(t))
  assert.deepEqual(d.tell(0, T0), []); d.enjoy('p1', 25, T0); assert.deepEqual(d.tell(0, T0 + 47 * HOUR), [])
  assert.equal(d.tell(0, T0 + 6 * DAY).length, 1)
})

test('streams with the same name are places of their own, and a new name makes no new place', t => {
  // The game gives the id. The eight far streams are all called "stream".
  const d = new Drives(newDir(t)), places = Array.from({ length: 8 }, (_, k) => ({ id: `s${k}`, name: 'stream' }))
  const all = places.map((p, k) => d.enjoy(p.id, 25, T0 + k * HOUR, 'walk')); assert.deepEqual(all, places.map(() => 25))
  places[0]!.name = 'my silver water'
  assert(d.enjoy(places[0]!.id, 25, T0 + 9 * HOUR, 'walk') < 20)
})

test('after hours in which he could not act, what was new is as new as before', t => {
  const life = (held: number) => { const d = new Drives(newDir(t)); d.enjoy('p1', 25, T0); d.enjoy('p2', 25, T0 + HOUR); d.held(held); return [d.enjoy('p1', 25, T0 + DAY + held), d.tell(30, T0 + 3 * DAY + held)] }
  assert.deepEqual(life(3 * DAY), life(0))
})

test('a clock that was ahead does not lock his boredom', t => {
  const d = new Drives(newDir(t)); d.enjoy('p1', 25, T0 + 300 * DAY); d.did('walk', 1, T0 + 300 * DAY); d.wentBack(T0, 300 * DAY)
  assert(Object.values(d.file.used).every(h => h.at <= T0)); assert(d.file.from! <= T0); assert.equal(d.tell(0, T0 + 9 * DAY).length, 1)
})

test('one joy more or less makes a day a little better, and never all or nothing', () => {
  const mean = (things: number) => { const l = begin(), all = Array.from({ length: 30 }, (_, n) => day(l, makes(n, things))).slice(10); return all.reduce((a, d) => a + d.mean, 0) / all.length }
  const all = [0, 1, 2, 3, 4].map(mean); for (let k = 1; k < 5; k++) assert(all[k]! > all[k - 1]! && all[k]! < all[k - 1]! + 25, all.join())
  assert(all[2]! > 50 && all[2]! < 60, `two new things: ${all[2]}`)
  assert.equal(lift(100, 25), 100); assert(lift(20, 10) > lift(80, 10) - 60 + 10 && lift(0, 10) > 20)
})

test('he hears a change once, only when it has reached him, and the first look at his place says nothing', t => {
  const d = new Drives(newDir(t)); d.enjoy('p1', 25, T0 - 9 * DAY)
  const first = d.tell(0, T0, 0.5); assert.equal(first.length, 1); assert.match(first[0]!, /bored|One hour|round you/)
  assert.deepEqual(d.tell(0, T0, 0.5), first) // it did not reach him, so it comes again
  d.told(); assert.deepEqual(d.tell(0, T0 + HOUR, 0.5), [])
  assert.deepEqual(d.tell(0, T0 + HOUR), []) // away from home he says nothing of it
  assert.match(d.tell(0, T0 + DAY, 0.65)[0]!, /work of your paws/); d.told(); assert.deepEqual(d.tell(0, T0 + DAY, 0.65), [])
  d.settle(0.1, T0 + 2 * DAY); assert.deepEqual(d.tell(0, T0 + 2 * DAY, 0.1), []) // a new home: another place, no words
  assert.match(d.tell(90, T0 + 3 * DAY, 0.1)[0]!, /gone|any more/); d.told(); assert.deepEqual(d.tell(90, T0 + 3 * DAY, 0.1), [])
})

// ---- his real fifth day: 73 walks to places that he knew, and nothing made
/** His drive file on the evening before, with the counts of his real one. An older program wrote it, so it does not say when something last held him. */
const REAL = (now: number): DriveFile => ({ v: 1, from: now - 4 * DAY, acts: {}, care: { at: now, level: 0.15 }, used: {
  ...Object.fromEntries(([['great tree', 3.1], ['bird', 2.8], ['hedgehog', 2.3], ['mat', 2.8], ['0,0:pool', 2.1], ['gather herb', 1.8], ['0,0:tall rocks', 1.7], ['1,0:ford', 1.6]] as const).map(([id, n], i) => [id, { n, at: now - i * HOUR }])),
  '0,0:drank': { n: 1, at: now - HOUR }, 'gather grass': { n: 1, at: now - 2 * HOUR }, key: { n: 1, at: now - 4 * HOUR }, 'build fish trap': { n: 1, at: now - 14 * HOUR } } })
/** A day of walks to what he knows, with one thing more at noon. It gives how bored he is each hour, and what he hears. */
function same(d: Drives, from: number, fun: number, noon?: (now: number) => void) {
  const heard: string[] = [], level: number[] = [], places = ['great tree', '0,0:pool', 'mat', '0,0:tall rocks', '1,0:ford', '0,0:drank']
  for (let h = 0; h < 16; h++) { const now = from + h * HOUR; for (let k = 0; k < 4; k++) d.enjoy(places[(h + k) % 6]!, JOY.place, now + k * HOUR / 4, 'walk'); if (h === 6) noon?.(now); if (h % 4 === 0) d.enjoy('bird', 10, now, 'rest'); level.push(d.bored(fun, now + HOUR)); heard.push(...d.tell(fun, now + HOUR)); d.told() }
  return { heard, level }
}
const realLife = (t: TestContext) => { const dir = newDir(t); writeFileSync(join(dir, 'drive.json'), JSON.stringify(REAL(T0 - 8 * HOUR))); return new Drives(dir) }

test('his real life: a day of walks to known places is felt on its evening or the next day, and more after two and three', t => {
  const d = realLife(t), one = same(d, T0, 44), two = same(d, T0 + DAY, 44), three = same(d, T0 + 2 * DAY, 44)
  assert(one.level[0]! < 0.2, `${one.level[0]}`); assert.equal(one.heard.length, 1, one.heard.join()); assert(one.level.findIndex(l => l >= BORED_FROM) >= 4, 'not in the morning')
  assert(two.level.at(-1)! > one.level.at(-1)! + 0.2 && three.level.at(-1)! > 0.85, `${[one, two, three].map(o => o.level.at(-1))}`)
  assert([one, two, three].every(o => o.heard.length <= 3)); assert(two.heard.length + three.heard.length >= 2)
  for (const l of [one, two, three].flatMap(o => o.heard)) assert(mayReachHim(l), l)
})

test('a new place, a find or something that he makes keeps the day from being dull, also when he made one like it before', t => {
  const kinds: [string, number, string][] = [['5,5:lake', JOY.place, 'walk'], ['shell', 20, 'walk'], ['try press clay', JOY.attempt, 'press'], ['build fish trap', JOY.made, 'weave'], ['work b7', JOY.stretch, 'lean']]
  for (const [id, much, kind] of kinds) { const d = realLife(t); for (let n = 0; n < 6; n++) { const day = same(d, T0 + n * DAY, 44, now => d.enjoy(kind === 'walk' || kind === 'press' ? `${id}${n || ''}` : id, much, now, kind)); assert(day.level.every(l => l < BORED_FROM), `${id} ${n}: ${day.level.map(l => l.toFixed(2))}`) } }
  // Some mist, more grass and the spot where he drank are no such thing.
  for (const [id, much, kind] of [['mist', 10, 'walk'], ['gather grass', 4, 'gather'], ['3,3:drank', JOY.place, 'walk']] as const) { const d = realLife(t); same(d, T0, 44, now => d.enjoy(id, much, now, kind)); assert(d.bored(44, T0 + 16 * HOUR) >= BORED_FROM, id) }
})

test('his fun can go up and down all day, and he hears of it at most each eight hours, but at once when something held him', t => {
  const d = realLife(t); let n = 0
  for (let h = 0; h < 64; h++) { d.enjoy('great tree', JOY.place, T0 + h * HOUR, 'walk'); if (h >= 40) for (const fun of [44, 57]) { n += d.tell(fun, T0 + h * HOUR).length; d.told() } }
  assert(n >= 1 && n <= 4, `${n}`)
  d.enjoy('build hut', JOY.made, T0 + 64 * HOUR, 'lean'); const now = d.tell(80, T0 + 64 * HOUR); assert.match(now[0]!, /gone|any more/)
})

test('when something last held him goes along when he could not act, and an older program can open the file', t => {
  const dir = newDir(t), d = new Drives(dir); d.enjoy('a', JOY.place, T0, 'walk'); assert.equal(d.file.held, T0); d.held(DAY); assert.equal(d.file.held, T0 + DAY); d.save()
  const f = JSON.parse(readFileSync(join(dir, 'drive.json'), 'utf8')) as DriveFile; assert.equal(f.v, 1); assert.equal(new Drives(dir).file.held, T0 + DAY)
})
