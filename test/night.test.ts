import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import './tmp.ts'
import { RESTED } from '../src/shared/state.ts'
import { Memory, type Moment } from '../src/server/memory.ts'
import { ROUTINE, howWas, PALE_FOR, sleepsIn, UNCLEAR, unslept, type Night } from '../src/server/night.ts'
import { DAY, HOUR, hourOf } from '../src/shared/clock.ts'
import { STEPS, type Files } from '../src/server/upgrade.ts'
import { eachCut } from './cut.ts'

const NOON = Date.UTC(2027, 0, 1), MORNING = NOON - hourOf(NOON) * HOUR + DAY + 7 * HOUR // 7 in the morning
const folder = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-night-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
type Thing = [hour: number, text: string, more?: Partial<Moment>]
/** The day as it comes: hour 0 is 7 in the morning. */
const live = (m: Memory, day: number, things: Thing[]) => { for (const [h, text, more] of things) m.keep({ at: MORNING + day * DAY + h * HOUR, text, kind: 'small', place: '', feeling: '', mood: 55, strength: 0.1, held: true, ...more }) }
/** He goes to sleep at 21:00 and sleeps so many hours. */
const slept = (day: number, hours: number, from = 14) => { const at = MORNING + day * DAY + from * HOUR; return [{ at, text: 'Went to sleep in the bed' }, { at: at + hours * HOUR, text: 'Woke up' }] }
const night = (m: Memory, day: number, hours: number, from = 14): Night | undefined => { let n: Night | undefined; const e = slept(day, hours, from); m.sort(e, 0, e[1]!.at, { has: () => false, put: o => { n = o } }); return n }
const fates = (n: Night | undefined) => Object.fromEntries(n!.lines.map(l => [l.text, l.fate]))
const texts = (m: Memory) => m.moments.filter(o => !o.pale).map(o => o.text)
const mark = { kind: 'happened' as const, strength: 0.45 }

const DAY_ONE: Thing[] = [
  [1, 'Walked to the pool'], [1.1, 'Drank water', { place: 'pool' }], [2, 'Gathered 3 handfuls of berries', { place: 'slope' }], [2.2, 'Walked to the pool'], [3, 'Gathered 1 handful of berries', { place: 'slope' }], [4, 'Gathered 4 handfuls of berries', { place: 'slope' }],
  [5, 'The roof fell on me', { ...mark, mood: 15, feeling: 'afraid' }], [6, 'Ingrid said: "Hello, I came over the hill"', { ...mark, strength: 0.5 }], [7, 'Wet grass does not hold as rope', { kind: 'kept', strength: 0.65 }], [8, 'Built the fence', mark], [9, 'Drew a picture: moon', mark], [10, 'Planted seeds', { ...mark, strength: 0.3 }],
]

test('the same day gives three different mornings: a good night, a broken one and none', t => {
  const good = new Memory(folder(t)), bad = new Memory(folder(t)), none = new Memory(folder(t)), all = [good, bad, none]
  for (const m of all) live(m, 0, DAY_ONE)
  const a = night(good, 0, 9)!, b = night(bad, 0, 3)!, at = (h: number) => MORNING + DAY + h * HOUR
  assert.deepEqual([a.how, b.how], ['whole', 'broken'])
  assert.deepEqual(fates(a), {
    'Walked to the pool': 'gone', 'Drank water': 'gone', 'Gathered 3 handfuls of berries': 'joined', 'Gathered 1 handful of berries': 'joined', 'Gathered 4 handfuls of berries': 'joined', 'The roof fell on me': 'stored', 'Ingrid said: "Hello, I came over the hill"': 'stored',
    'Wet grass does not hold as rope': 'stored', 'Built the fence': 'stored', 'Drew a picture: moon': 'stored', 'Planted seeds': 'gone',
  })
  assert(good.moments.every(m => !m.held && !m.worn) && texts(good).includes('Gathered berries at the slope, more than once.'))
  const stored = b.lines.filter(l => l.fate === 'stored').map(l => l.text)
  assert(stored.length >= 1 && stored.length <= 3 && stored.every(s => fates(a)[s] === 'stored') && b.lines.some(l => l.fate === 'faint'), JSON.stringify(b.lines))
  // The next morning, and after a second evening that no sleep came before.
  const fence = (m: Memory, h: number) => { const o = m.moments.find(o => o.text === 'Built the fence')!; return [m.strength(o, at(h)), m.worn(o, at(h))] as const }
  assert.equal(fence(good, 1)[1], 0); assert(fence(bad, 1)[1] >= UNCLEAR && fence(bad, 1)[0] < 0.7 * fence(good, 1)[0])
  assert.equal(none.worn(none.moments[0]!, MORNING + 14 * HOUR), 0, 'all of the first day is clear')
  const worn = [16, 20, 28, 36, 60].map(h => fence(none, h - 24)[1])
  assert(worn[0] === 0 && worn.every((w, i) => !i || w >= worn[i - 1]!) && worn[2]! > 0 && worn[3]! > worn[2]! && worn[4] === 1, `${worn}`)
  assert.deepEqual(none.recall('the fence', '', 55, at(60), new Set(), 3), [])
  const late = night(none, 2, 9)!; assert(late.lines.filter(l => /too long/.test(l.why)).length > 5 && late.lines.every(l => l.text !== 'Built the fence' || l.fate === 'gone'))
})

test('after a broken night the next good one stores what is left, and it stays unclear. A second bad one loses it', t => {
  const m = new Memory(folder(t)), n = new Memory(folder(t))
  for (const o of [m, n]) { live(o, 0, DAY_ONE); night(o, 0, 3) }
  const left = m.moments.filter(o => o.held).map(o => o.text); assert(left.length >= 2)
  night(m, 1, 9); night(n, 1, 3)
  const faint = m.moments.find(o => left.includes(o.text) && !o.pale)!
  assert(!faint.held && faint.worn! >= UNCLEAR && faint.strength < 0.5); assert(n.moments.filter(o => left.includes(o.text) && o.pale).length >= 1)
})

test('a nap stores the strongest one or two, and the rest is as clear as before', t => {
  const m = new Memory(folder(t)); live(m, 0, DAY_ONE.slice(0, 9))
  const n = night(m, 0, 1.5, 7.5)!
  assert.equal(n.how, 'nap'); assert.deepEqual(n.lines.map(l => l.fate), ['stored', 'stored']); assert.equal(m.moments.length, 11 - 3); assert.equal(m.moments.filter(o => o.held && !o.worn).length, 6)
})

test('what a moment weighs: the feeling, what is new, somebody, a wish, and that he meant to keep it. The log says why', t => {
  const m = new Memory(folder(t)); m.wishes.add('A dry roof', '', MORNING - DAY, MORNING - DAY); m.people.hear('Ingrid', MORNING - DAY)
  m.keep({ at: MORNING - 3 * DAY, text: 'Grey stone by the river', kind: 'kept', place: '', feeling: '', mood: 55, strength: 0.5 })
  live(m, 0, [[1, 'Grey stone by the river', { place: 'x' }], [2, 'Black moss under ferns'], [3, 'Water ran through the roof'], [4, 'Ingrid waved'], [5, 'Loud thunder', { mood: 10, feeling: 'afraid' }], [6, 'A snail', { kind: 'kept', strength: 0.65 }], [7, 'A voice said: "Hi"', { kind: 'happened', strength: 0.5 }]])
  const w = Object.fromEntries(m.day(MORNING + 8 * HOUR).map(o => [o.m.text, o.weight]))
  const plain = w['Grey stone by the river']!, fresh = w['Black moss under ferns']!
  assert(fresh > plain + 0.2 && w['Water ran through the roof']! > fresh + 0.1 && w['Ingrid waved']! > fresh + 0.1 && w['Loud thunder']! > fresh + 0.1 && w['A snail']! > 0.7, JSON.stringify(w))
  const why = Object.fromEntries(night(m, 0, 9)!.lines.map(l => [l.text, l.why]))
  assert.match(why['Water ran through the roof']!, /It belongs to his wish: A dry roof/); assert.match(why['Loud thunder']!, /He felt afraid\. It was new\./); assert.match(why['A snail']!, /He wanted to keep it/); assert.match(why['A voice said: "Hi"']!, /Somebody spoke to him, and he had been alone/); assert.equal(why['Grey stone by the river'], 'It was like each other day.')
})

test('a joined memory says only what is true of all its parts, and no number', t => {
  const m = new Memory(folder(t))
  live(m, 0, [
    [1, 'Gathered 1 stick', { place: 'great tree', mood: 50 }], [2, 'Gathered 5 sticks', { place: 'great tree', mood: 60 }], [3, 'Gathered 2 sticks', { place: 'pool' }], [3.5, 'Gathered 2 reeds'], [4, 'Gathered 3 reeds'], [5, 'Ate nuts'], [6, 'Ate nuts'], [7, 'Tried to make a fire'], [8, 'Tried to make a fire'],
    [9, 'Drank water', { place: 'pool' }], [10, 'Drank water', { place: 'pool' }],
  ])
  const n = night(m, 0, 9)!
  assert.deepEqual(texts(m).sort(), ['Ate nuts more than once, and did not get ill.', 'Drank water at the pool, more than once.', 'Gathered sticks at the great tree, more than once.', 'Tried to make a fire more than once, and it did not burn.'])
  assert.equal(fates(n)['Gathered 2 sticks'], 'gone', 'another place is not a part of it'); assert.equal(n.lines.find(l => l.text === 'Ate nuts')!.into, 'Ate nuts more than once, and did not get ill.')
  const sticks = m.moments.find(o => o.text.startsWith('Gathered sticks'))!; assert.deepEqual([sticks.place, sticks.mood], ['great tree', 55])
  // The next day he knows it already: it gets stronger, and there is no second one.
  live(m, 1, [[1, 'Drank water', { place: 'pool' }], [2, 'Ate nuts'], [3, 'Tried to make a fire'], [3.1, 'Tried to make a fire'], [3.2, 'Made a fire', mark]])
  const two = night(m, 1, 9)!; assert.equal(texts(m).filter(x => x.startsWith('Drank')).length, 1); assert.equal(m.moments.find(o => o.text.startsWith('Drank water at'))!.back, 1); assert.match(two.lines.find(l => l.text === 'Drank water')!.why, /like each other day/)
  assert(!two.lines.some(l => l.into?.includes('did not burn')), 'it did burn on this day')
})

test('food that made him ill stays as one memory, and it is never called good', t => {
  const m = new Memory(folder(t))
  live(m, 0, [[1, 'Ate mushrooms'], [2, 'Ate berries'], [3, 'Became ill from the mushrooms', { ...mark, mood: 20 }], [3, 'Ate mushrooms'], [5, 'Ate berries']])
  night(m, 0, 9); assert.deepEqual(texts(m), ['Got ill from eating mushrooms.'])
})

test('what the dream said in his own words takes the place of the plain words', t => {
  const m = new Memory(folder(t)); live(m, 0, DAY_ONE)
  m.keep({ at: MORNING + 15 * HOUR, text: 'The slope is where I gathered berries, once and once more.', kind: 'night', place: '', feeling: '', mood: 55, strength: 0.6 })
  const n = night(m, 0, 9)!; assert.equal(texts(m).filter(x => /berries/.test(x)).length, 1); assert.equal(n.lines.find(l => l.fate === 'joined')!.into, 'The slope is where I gathered berries, once and once more.')
})

test('a bad feeling loses some of its sting, but not after near death. The fact stays', t => {
  const m = new Memory(folder(t)); live(m, 0, [[1, 'Fell into the river', { ...mark, mood: 10, feeling: 'afraid' }], [2, 'Was almost dead from cold', { ...mark, strength: 1, deep: true, mood: 5 }]])
  for (let d = 0; d < 5; d++) night(m, d, 9)
  const [river, dead] = ['Fell', 'Was'].map(x => m.moments.find(o => o.text.startsWith(x))!); assert(river!.mood > 30 && river!.mood < 45, `${river!.mood}`); assert.equal(dead!.mood, 5)
})

test('what was let go: a smell, a place or a word brings a piece back once, and after some days it is gone', t => {
  const m = new Memory(folder(t)), at = MORNING + DAY + HOUR; m.air = ['smoke']
  live(m, 0, [[1, 'Laid down 3 feathers', { place: 'cave' }]]); m.air = []; live(m, 0, [[2, 'Walked to the pool']]); night(m, 0, 9)
  const find = (about: string, place = '', smell = false, now = at) => m.recall(about, place, 55, now, new Set(), 3, o => (smell && o.with?.includes('smoke') ? 0.4 : 0)).map(o => o.text), one = ['Laid down 3 feathers']
  assert.deepEqual(find('nothing'), []); assert.deepEqual(find('nothing', 'cave'), []); assert.deepEqual(find('feathers'), one); assert.deepEqual(find('nothing', 'cave', true), one)
  assert.deepEqual(find('feathers', '', false, at + PALE_FOR), []); m.came(m.recall('feathers', '', 55, at, new Set(), 3), at); assert.deepEqual(find('feathers', 'cave', true, at + DAY), [])
  for (let d = 1; d < 7; d++) { live(m, d, [[1, `Took the road ${d}`]]); night(m, d, 9) }
  assert(!m.moments.some(o => o.text === one[0]))
})

test('in the day he finds what happened today, and a walk does not push away what matters', t => {
  const m = new Memory(folder(t)); live(m, 0, DAY_ONE); const at = MORNING + 12 * HOUR, find = (about: string) => m.recall(about, '', 55, at, new Set(), 2).map(o => o.text)
  assert.equal(find('Who is Ingrid?')[0], 'Ingrid said: "Hello, I came over the hill"'); assert.equal(find('the picture of the moon')[0], 'Drew a picture: moon'); assert(find('berries').every(x => /berries/.test(x)) && find('berries').length === 2)
  assert.deepEqual(m.recall('nothing', 'pool', 55, at, new Set(), 9).filter(o => o.kind === 'small'), [])
  // The time in which his body only waited makes nothing unclear.
  const o = m.moments[0]!; assert(m.worn(o, at + 2 * DAY) > 0.9); m.away = 2 * DAY; assert.equal(m.worn(o, at + 2 * DAY), 0)
})

test('many visitors on one day do not push out his own life, and who spoke stays', t => {
  const m = new Memory(folder(t)), say = (i: number): Thing => [1 + i / 10, `${i % 2 ? 'Bo' : 'Ann'} said: "word${i} thing${i} place${i}"`, { kind: 'happened', strength: 0.5 }]
  live(m, 0, [...Array.from({ length: 40 }, (_, i) => say(i)), ...DAY_ONE.slice(8)]); const n = night(m, 0, 9)!, kept = texts(m)
  assert.equal(kept.filter(x => / said: /.test(x)).length, 6); assert(kept.includes('Ann spoke to you more than once.') && kept.includes('Built the fence') && kept.includes('Wet grass does not hold as rope')); assert.equal(n.lines.length, 44)
})

test('after years he still has what he needs to live, near death too, and he is not full of walks to the water', t => {
  const m = new Memory(folder(t)), DAYS = 240, needs = ['Found out how to make fire: flint, grass and sticks, hit', 'Got ill from eating mushrooms.', 'Was almost dead from thirst']
  live(m, 0, [[1, needs[0]!, { ...mark, strength: 0.55 }], [2, 'Became ill from the mushrooms', mark], [2, 'Ate mushrooms'], [3, needs[2]!, { ...mark, strength: 1, deep: true, mood: 5 }]])
  let most = 0
  for (let d = 0; d < DAYS; d++) {
    live(m, d, [[4, 'Walked to the pool'], [4.1, 'Drank water', { place: 'pool' }], [5, 'Gathered 3 reeds', { place: 'pool' }], [6, `Gathered ${d} sticks`, { place: 'forest' }], [7, 'Walked to the pool'], [8, 'Drank water', { place: 'pool' }], [9, 'Sat down to rest'], [10, `I thought of ${d}`, { kind: 'kept', strength: 0.65 }], [11, 'Built the wall', mark]])
    if (d % 7 === 3) night(m, d, 2.5); else if (d % 7 !== 5) night(m, d, 9)
    most = Math.max(most, m.moments.length)
  }
  const is = texts(m); for (const n of needs) assert.equal(is.filter(x => x === n).length, 1, n)
  assert(!is.some(x => /^(Walked|Sat|Drank water$)/.test(x)), `${is.filter(x => /^(Walked|Sat|Drank)/.test(x))}`); assert.equal(is.filter(x => /^Drank water at the pool/.test(x)).length, 1)
  assert(most < 2.2 * DAYS, `${most}`); const thoughts = m.moments.filter(o => o.text.startsWith('I thought')), fog = thoughts.filter(o => o.worn).length; assert(thoughts.length > 0.9 * DAYS && fog > 0.1 * DAYS && fog < 0.4 * DAYS, `${fog} of ${thoughts.length}`)
  assert(m.strength(m.moments.find(o => o.deep)!, MORNING + DAYS * DAY) > 0.4)
})

test('the power goes at each point of a night: no moment is lost or there twice, and the log gets the night once', t => {
  const dir = folder(t), first = new Memory(dir); live(first, 0, DAY_ONE); first.keep({ at: MORNING + 13.9 * HOUR, text: 'The end', kind: 'happened', place: '', feeling: '', mood: 55, strength: 0.6, held: true })
  const events = slept(0, 9), now = events[1]!.at, bare = (f: string) => JSON.stringify(JSON.parse(readFileSync(f, 'utf8')).moments), held = bare(join(dir, 'memory.json'))
  const go = (d: string, log: Night[]) => new Memory(d).sort(events, 0, now, { has: n => log.some(o => o.end === n.end), put: n => { log.push(n); writeFileSync(join(d, 'log.txt'), 'x') } })
  const whole = folder(t); cpSync(dir, whole, { recursive: true }); go(whole, []); const after = bare(join(whole, 'memory.json')); assert.notEqual(after, held)
  const cuts = eachCut((cut, at) => {
    const d = folder(t), log: Night[] = []; cpSync(dir, d, { recursive: true })
    if (!cut(() => go(d, log))) return false
    assert([held, after].includes(bare(join(d, 'memory.json'))), `cut ${at}`)
    go(d, log); go(d, log); assert.equal(bare(join(d, 'memory.json')), after, `cut ${at}`); assert.equal(log.length, 1, `cut ${at}`)
    return true
  })
  assert(cuts >= 4, `${cuts}`); assert(!readFileSync(join(whole, 'memory.json'), 'utf8').includes('It was new'), 'the reasons are only in the log')
})

test('how he slept, and a long time without anybody counts as a sleep', () => {
  const at = (h: number) => MORNING + (h - 7) * HOUR, how = (from: number, hours: number) => howWas({ start: at(from), end: at(from + hours) })
  assert.deepEqual([how(21, 9), how(21, 5), how(21, 3), how(3, 3.5), how(21, 0.5), how(13, 3.5), how(13, 8)], ['whole', 'whole', 'broken', 'broken', 'nap', 'nap', 'whole'])
  const e = (h: number, text: string) => ({ at: at(h), text }), all = [e(8, 'Sat down to rest'), e(9, 'Stood up again'), e(21, 'Fell asleep on the ground'), e(23, 'Woke up from the cold'), e(24, 'Went to sleep in the bed'), e(31, 'Woke up'), e(33, 'Sat down to rest'), e(50, 'Stood up again'), e(60, 'Fell asleep on the floor')]
  assert.deepEqual(sleepsIn(all, at(50), 0).map(s => [(s.start - at(0)) / HOUR, (s.end - at(0)) / HOUR]), [[21, 23], [24, 31], [33, 50]]); assert.equal(sleepsIn(all, at(50), at(31)).length, 1); assert.equal(sleepsIn(all, 0, at(31)).length, 0)
})

test('a life from before this counts as stored, and a day before a death was never stored', t => {
  const dir = folder(t); writeFileSync(join(dir, 'memory.json'), JSON.stringify({ next: 2, moments: [{ id: 1, at: MORNING, text: 'Built the wall', kind: 'happened', place: '', feeling: '', mood: 55, strength: 0.5, back: 0, last: MORNING }], selves: [], dreams: [], dreamed: 0 }))
  const was = readFileSync(join(dir, 'memory.json'), 'utf8'), m = new Memory(dir), old = m.moments[0]!
  assert.equal(m.worn(old, MORNING + 3 * DAY), 0); assert.deepEqual(m.moments, JSON.parse(was).moments)
  const files = { 'world.json': { body: { at: MORNING + 5 * HOUR }, away: 7 }, 'memory.json': JSON.parse(was) } as Files; STEPS[2]!(files); assert.deepEqual([files['memory.json'].slept, files['memory.json'].waited, files['memory.json'].moments], [MORNING + 5 * HOUR, 7, JSON.parse(was).moments])
  writeFileSync(join(dir, 'memory.json'), JSON.stringify(files['memory.json'])); const b = new Memory(dir); b.sort(slept(0, 9), 0, MORNING + DAY); assert.deepEqual(b.moments, JSON.parse(was).moments)
  live(m, 1, [[1, 'Drew a picture: sun', mark]]); const { stored, held } = unslept(m.moments); assert.deepEqual([stored.map(o => o.text), held.map(o => o.text)], [['Built the wall'], ['Drew a picture: sun']])
})

test('days without any sleep and a full head take nothing that he needs to live', t => {
  const fire = 'Found out how to make fire: flint and grass, hit', m = new Memory(folder(t)); live(m, 0, [[1, fire, { ...mark, strength: 0.05 }], [2, 'Built the fence', mark]])
  assert(m.worn(m.moments[0]!, MORNING + 5 * DAY) < UNCLEAR); const n = night(m, 4, 9)!, l = n.lines.find(l => l.text === fire)!
  assert.deepEqual([l.fate, l.strong, m.moments.length, m.moments[0]!.worn], ['stored', true, 1, undefined])
  // With 4000 moments one must go for each new one, and never this one.
  const dir = folder(t), old = (id: number, text: string, strength: number): Moment => ({ id, at: MORNING, text, kind: 'happened', place: '', feeling: '', mood: 55, strength, back: 0, last: MORNING })
  writeFileSync(join(dir, 'memory.json'), JSON.stringify({ next: 5000, moments: [old(1, fire, 0.01), ...Array.from({ length: 3999 }, (_, i) => old(i + 2, `thing ${i}`, 0.5))], selves: [], dreams: [], dreamed: 0 }))
  const full = new Memory(dir); full.keep({ ...old(0, 'one more', 0.9), at: MORNING + DAY }); assert.equal(full.moments.length, 4000); assert.equal(full.moments[0]!.text, fire)
})

test('small things and what was let go keep out of his way', t => {
  const m = new Memory(folder(t)); live(m, 0, [...Array.from({ length: 6 }, (_, i): Thing => [1 + i, `The pool had colour ${i}`, mark]), [8, 'Walked to the pool'], [9, 'Tried to make a fire'], [9.1, 'Tried to make a fire'], [9.2, 'Made a fire', mark]])
  assert(m.recall('the pool', '', 55, MORNING + 12 * HOUR, new Set(), 9).length === 6); live(m, 0, [[10, 'Saw a red beetle'], [11, 'Saw a red wasp']])
  assert(night(m, 0, 9)!.lines.every(l => !l.into)); assert.equal(m.recall('red beetle wasp', '', 55, MORNING + DAY, new Set(), 9).length, 1, 'one piece at a time')
  live(m, 1, [[1, 'Sat down to rest']]); assert.deepEqual(m.forNight(MORNING + 3 * DAY, MORNING + 3 * DAY, o => /colour/.test(o.text)).map(o => o.text), ['Made a fire'])
  // The clock was ahead when he slept the last time, and is right again. The next night counts all the same.
  const late = slept(9, 9); m.sort(late, 0, late[1]!.at); live(m, 1, [[5, 'Built the gate', mark]]); assert.equal(night(m, 1, 9)!.lines.find(l => l.text === 'Built the gate')!.fate, 'stored')
})

test('cold wakes him once and he sleeps on: the hours add up, and nothing of the day is lost by it', t => {
  const one = new Memory(folder(t)), two = new Memory(folder(t)), far = new Memory(folder(t)); for (const m of [one, two, far]) live(m, 0, DAY_ONE)
  night(one, 0, 9.5); const a = night(two, 0, 3)!; assert(a.lines.length === 11 && a.lines.every(l => l.fate !== 'gone'), 'what a broken night does not store only gets weak'); const foggy = two.moments.filter(o => o.held && o.worn).length; assert(foggy > 5)
  const b = night(two, 0, 4.5, 18)!; assert.deepEqual([a.how, b.how, b.again], ['broken', 'whole', true])
  assert.deepEqual(texts(two).sort(), texts(one).sort()); assert(two.moments.every(o => !o.held && !o.worn && o.dim === undefined))
  // Awake for half a day between them: these are two nights that were too short.
  night(far, 0, 3); const c = night(far, 0, 3.9, 24)!; assert.equal(c.how, 'nap'); assert(!c.again && far.moments.some(o => o.worn))
  // Three short parts that are no whole night together take from the day only once.
  const m = new Memory(folder(t)); live(m, 0, DAY_ONE); night(m, 0, 1.2); const was = m.moments.filter(o => o.held).length; night(m, 0, 1.2, 16); night(m, 0, 1.2, 18); assert(m.moments.every(o => !o.pale) && was > 5 && m.moments.filter(o => o.held).every(o => o.worn === 0.5))
})

test('what he does each day is called so in the log, also when the last nights let it go', t => {
  const m = new Memory(folder(t)), why = (n: ReturnType<typeof night>) => n!.lines.find(l => l.text === 'Walked to the pool')!.why
  live(m, 0, [[2, 'Walked to the pool', { kind: 'small', strength: 0.1 }]]); assert.equal(why(night(m, 0, 9)), 'It was new, but it was small.')
  live(m, 1, [[2, 'Walked to the pool', { kind: 'small', strength: 0.1 }]]); assert.equal(why(night(m, 1, 9)), 'It was like each other day.')
})

test('a good mood and a wish with a plain word do not make a memory of a walk to the water', t => {
  const m = new Memory(folder(t)); m.wishes.add("See Ingrid's red boat on the water one day", '', MORNING, MORNING)
  const happy = { kind: 'small' as const, strength: 0.1, feeling: 'very good', mood: 95 }
  live(m, 0, [[1, 'Drank water', happy], [2, 'Walked to the river', happy], [3, 'Went behind a tree', { ...happy, kind: 'happened' }], [4, 'A blue tit lands in a tree.', happy], [5, 'A boat goes by, far away', happy], [6, 'I drank from the river until nothing hurt', { ...happy, kind: 'kept', strength: 0.65 }]])
  const n = night(m, 0, 9)!; assert.deepEqual(n.lines.filter(l => l.fate === 'stored').map(l => l.text), ['A boat goes by, far away', 'I drank from the river until nothing hurt'])
})

test('what has nothing left in words is not said, and the night before last does not come as the last one', t => {
  const m = new Memory(folder(t)); live(m, 0, [[2, 'Walked to the pool', { kind: 'small', strength: 0.1 }], [3, 'Built the fence', { kind: 'happened', strength: 0.45 }]]); night(m, 0, 9)
  const pale = m.moments.find(o => o.pale)!; assert.doesNotMatch(m.say(pale, MORNING, MORNING + DAY), /Walked to the pool|day 1/)
  assert.equal(m.yesterday(MORNING + DAY, 8).length, 1); assert.equal(m.yesterday(MORNING + 2.5 * DAY, 8).length, 0)
})

test('a bird that lands is a plain moment, and what somebody says about landing is not', () => {
  for (const t of ['A crow lands in the tree', 'Drank water', 'Walked to the lake']) assert(ROUTINE.test(t), t)
  for (const t of ['A voice (Ingrid) said: "My boat lands on the lake"', 'Found out how the stone lands']) assert(!ROUTINE.test(t), t)
})

test('two short sleeps with the time between in which no sleep can come are one whole night', () => {
  const h = (n: number) => MORNING + (n - 7) * HOUR, first = { start: h(19), end: h(21) }, start = h(21 + RESTED) + 60_000
  assert.equal(howWas(first), 'broken'); assert.equal(howWas({ start, end: start + 3 * HOUR }, { first: first.start, end: first.end, slept: 2 * HOUR }), 'whole')
  assert.equal(howWas({ start: h(28), end: h(31) }, { first: first.start, end: first.end, slept: 2 * HOUR }), 'broken', 'seven hours awake is another night')
})

test('a new thought in the place of an old one is clear, and what the day showed finds its memory also when it is another object now', () => {
  const m = new Memory(mkdtempSync(join(tmpdir(), 'ai-fresh-'))), at = MORNING, base = { kind: 'happened' as const, place: '', feeling: '', mood: 60, strength: 0.35, held: true as const }
  const old = m.thought({ ...base, at, text: 'You thought: the willow basket needs reeds' }); old.worn = 0.5; old.dim = at
  const now = m.thought({ ...base, at: at + HOUR, text: 'You thought: the willow basket needs reeds and a handle' })
  assert.equal(now.id, old.id); assert.equal(now.worn, undefined); assert(!now.dim)
  m.night(at, at + HOUR, '', '', [], [{ m: { ...now }, found: 'It held without a handle.' }]); assert.match(m.moments.find(o => o.id === now.id)!.text, /Later you found: It held without a handle/)
})
