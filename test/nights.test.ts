/** What a night on the ground costs, and its words: src/shared/nights.ts, and how src/server/needs.ts keeps it. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { NeedKeeper } from '../src/server/needs.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { mayReachHim } from '../src/shared/grow.ts'
import { bedSays, eveningSays, isSore, loses, NIGHT_WORDS, slept, soreSays, underAt, type Night } from '../src/shared/nights.ts'
import { freshSeen } from '../src/shared/seen.ts'
import type { State } from '../src/shared/state.ts'
import { setGrow } from '../src/shared/grow.ts'
import { shelter, spot, thing } from './home.ts'
import { World } from '../src/server/world.ts'

/** The world of a new life, for its state. */
const fresh = (now: number): State => { const dir = mkdtempSync(join(tmpdir(), 'ai-nights-')), w = new World(dir), s = structuredClone(w.state); w.stop(); rmSync(dir, { recursive: true, force: true }); return { ...s, born: now, heaps: [], built: [], activity: { kind: 'idle' }, body: { ...s.body, at: now } } }
const BORN = Date.UTC(2027, 5, 1), at = (day: number, hour: number) => BORN + day * DAY + until(hour, BORN) - (until(hour, BORN) < 0 ? -DAY : 0), GROUND = { on: 'ground', lack: 1 } as const, SOFT = { on: 'layer', lack: 0 } as const
const night = (n: Night | undefined, day: number, on: { on: 'ground' | 'floor' | 'layer'; lack: number } = GROUND, hours = 8) => slept(n, at(day, 22), at(day, 22) + hours * HOUR, on, false)!
const ADVICE = /\b(should|could|must|maybe|perhaps|better|have to|ought|try)\b|\d|[{}]/i

test('each night in a row costs more, up to an end, and a good one makes all of it good', () => {
  const one = night(undefined, 0), two = night(one, 1), three = night(two, 2), many = night(night(three, 3), 4)
  assert.deepEqual([one, two, three, many].map(loses), [2, 2.5, 3, 3]); assert.deepEqual([one, two, three, many].map(n => n.n), [1, 2, 3, 5])
  const good = night(many, 5, SOFT); assert.equal(loses(good), 0); assert.equal(good.was, 5); assert.equal(isSore(good, good.at + 1), false); assert.equal(night(good, 6).n, 1); assert.equal(night(one, 3).n, 1, 'a night between them was another one')
  assert(loses(night(undefined, 0, { on: 'floor', lack: 0.7 })) < loses(one)); assert(isSore(one, one.at + 2 * HOUR) && !isSore(one, one.at + 4 * HOUR))
})

test('a nap costs nothing, and two parts of a night are one night', () => {
  assert.equal(slept(undefined, at(1, 12), at(1, 12) + 4 * HOUR, GROUND, false), undefined); assert.equal(slept(undefined, at(1, 22), at(1, 22) + 2 * HOUR, GROUND, false), undefined)
  const first = night(undefined, 0, GROUND, 3), both = slept(first, first.at + HOUR, first.at + 5 * HOUR, GROUND, false)!; assert.equal(both.n, 1); assert.equal(both.hours, 7); assert(loses(first) < loses(both))
  const moved = slept(night(undefined, 0, GROUND, 2.5), at(0, 22) + 3 * HOUR, at(0, 22) + 9 * HOUR, SOFT, false)!; assert(moved.lack < 0.4 && moved.lack > 0)
})

test('its words are true, no advice, and other ones each time', () => {
  const s = { ...fresh(BORN), seen: { ...freshSeen(), places: { a: { at: BORN, what: 'stream' as const, spot: [50, 0] as [number, number], stand: [50, 0] as [number, number] } } } }
  const bed = { name: 'mat of long grass', x: 52, z: 0, d: 52, sure: true }, all: string[] = []
  for (const on of ['ground', 'floor', 'layer'] as const) for (const same of [1, 2, 3]) for (let d = 0; d < 4; d++) { const n: Night = { at: at(d, 7), hours: 8, lack: 1, n: same, same, on, ...(d % 2 && { cold: true }) }; all.push(soreSays(n)); if (on !== 'layer') all.push(eveningSays(s, at(d, 19), on, bed, n), eveningSays(s, at(d, 19), on, undefined, n), eveningSays(s, at(d, 19), on, bed, undefined)) }
  all.push(...NIGHT_WORDS.eases, ...NIGHT_WORDS.good, bedSays(s, bed), bedSays(s, { ...bed, sure: false }), bedSays(s, { ...bed, x: 900 }))
  for (const o of all) { assert.doesNotMatch(o, ADVICE); for (const line of o.split(/(?<=\.) /)) assert(mayReachHim(line), line); assert(o.split(/\s+/).length <= 45, o) }
  assert.equal(bedSays(s, bed), 'Your mat of long grass lies at the stream, where you left it.'); assert.equal(bedSays(s, { ...bed, sure: false }), 'You last saw your mat of long grass at the stream.')
})

test('a layer of leaves under him is no bare ground', () => {
  const s = fresh(BORN); s.heaps = []; assert.deepEqual(underAt(s, BORN).on, 'ground'); s.heaps = [{ id: 'h1', x: s.x, z: s.z, has: { leaves: { n: 8, old: 0, wet: 0 } } }]; const { on, lack } = underAt(s, BORN); assert.equal(on, 'layer'); assert(lack > 0 && lack < 1)
})

test('he knows his bed as he last saw it, and one voice says where it is', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: at(3, 19) }); setGrow(['drive', 'needs']); const dir = mkdtempSync(join(tmpdir(), 'ai-nights-')), w = new World(dir), s = () => w.state
  t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  Object.assign(s(), { born: BORN, woke: w.now() - 13 * HOUR, relieved: w.now(), washed: w.now(), activity: { kind: 'idle' }, items: [], news: [] }); Object.assign(s().body, { at: w.now(), food: 80, water: 90, warm: 80, health: 90, wet: 0 })
  const h = shelter(w), [x, z] = spot(0, 40), mat = thing(w, 'bed of leaves', { x, z, turn: 0 }, { name: 'mat' }), ties = w.grown.ties!; ties.made(s(), mat, w.now()); Object.assign(s(), { x: h.x, z: h.z })
  const says = w.describe().split('\n').filter(l => /\bmat\b/.test(l) && !/^(What stands|Around|Places)/.test(l)); assert.equal(says.length, 1, says.join('\n')); assert.match(says[0]!, /[Yy]our mat lies .*, where you left it\.$/)
  assert.doesNotMatch(w.sleep(true), /Your mat/, 'he heard it in this evening'); assert.equal(s().activity.kind, 'sleep')
  s().built = s().built.map(b => (b.id === mat.id ? { ...b, x: b.x + 9 } : b)); assert.equal(ties.bed(s())!.sure, false, 'somebody moved it, and he has not seen that'); assert(Math.abs(ties.bed(s())!.x - x) < 0.1)
  s().built = s().built.map(b => (b.id === mat.id ? { ...b, held: true as const } : b)); assert.equal(ties.bed(s()), undefined, 'he carries it')
})

test('his last night stays after a new start of the program', t => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-nights-')); t.after(() => rmSync(dir, { recursive: true, force: true }))
  const k = new NeedKeeper(dir), s = fresh(BORN); s.woke = at(0, 7); k.goesOn(s, at(0, 21)); assert.equal(k.woke(at(0, 22), at(0, 22) + 8 * HOUR, GROUND, false).hours, 2); assert(k.woke(at(1, 22), at(1, 22) + 8 * HOUR, GROUND, false).mood < 0); assert(k.sore(at(1, 22) + 9 * HOUR))
  k.held(DAY); assert(k.sore(at(2, 22) + 9 * HOUR), 'the time in which he waits does not heal him')
})

test('nothing hurts only when nothing hurts: ill, weak or with a wound he hears no word of a good night', t => {
  const says = (body: object, was: boolean) => {
    const dir = mkdtempSync(join(tmpdir(), 'ai-nights-')), k = new NeedKeeper(dir), s = fresh(BORN); t.after(() => rmSync(dir, { recursive: true, force: true }))
    Object.assign(s.body, { food: 80, water: 90, warm: 80, health: 90 }); s.woke = at(0, 7); let now = at(0, 22) + 8 * HOUR, seen = at(0, 21); const lives = () => { for (; seen <= now; seen += HOUR / 4) k.goesOn(s, seen) } // as his world does it
    lives(); if (was) k.woke(at(0, 22), now, GROUND, false)
    const hears = () => { s.woke = now; s.relieved = s.washed = now; s.body.at = now; Object.assign(s.body, body); lives(); k.goesOn(s, now); const { lines } = k.tell(s, now); k.told(); return lines.join(' ') }
    if (was) { assert.match(hears(), /back|side|hip|legs/i); now += 4 * HOUR } else k.woke(at(0, 22), now, SOFT, false)
    return hears()
  }, light = new RegExp([...NIGHT_WORDS.good, ...NIGHT_WORDS.eases].map(w => w.replaceAll('.', '\\.')).join('|'))
  for (const was of [false, true]) { assert.match(says({}, was), light); for (const body of [{ sick: BORN + 9 * DAY }, { hurt: 0.4 }, { health: 30 }]) assert.doesNotMatch(says(body, was), light, JSON.stringify(body)) }
})
