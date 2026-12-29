/** The routine: he looks after a thing of his. It grows when it gives, fades when not, and he can decide it himself with "each morning". The habits from before stay as they are: see body.test.ts. */
import { at, thing } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { A_DAY, A_DAY_TENDS, BETWEEN, FURTHEST_ALONE, HabitKeeper, MEANT, TIRED_OF } from '../src/server/habits.ts'
import { MOST_EACH, MOST_OPEN, NO_ROOM_EACH, Wishes, aboutNeed, eachOf, nextOf, type Each } from '../src/server/wishes.ts'
import { World } from '../src/server/world.ts'
import { DAY, dayOf, HOUR, hourOf, MINUTE, until } from '../src/shared/clock.ts'
import { BANNED, mayReachHim, setGrow } from '../src/shared/grow.ts'
import { asAlways, gaveNothing, inWords, notices, strengthOf, STRONG, told, type Doing, type Habit } from '../src/shared/habits.ts'
import type { Worst } from '../src/shared/need.ts'
import { rain } from '../src/shared/weather.ts'
import type { Tending, Tie } from '../src/shared/ties.ts'
import { allSeen } from '../src/shared/seen.ts'

let DAWN = Date.UTC(2026, 11, 25, 6) + 6 * HOUR // six in the morning on a dry day
while ([0, 1, 2, 3, 4].some(h => rain(DAWN + h * HOUR))) DAWN += DAY
const ADVICE = /\b(should|must|need to|have to|try to|could|maybe|perhaps|habit|percent)\b|\d/i
const fine = (text: string) => { assert.doesNotMatch(text, ADVICE, text); assert.doesNotMatch(text, BANNED, text); for (const p of text.match(/[^.]+\./g) ?? [text]) assert(mayReachHim(p.trim()), p) }

const TRAP = 'look into the fish trap', HIS = `: ${TRAP}.` // his own words stand after two dots

/** A life with a fish trap, on a morning. The ties, the usual way and his worst need are as the test says. */
function life(t: TestContext, grow = true) {
  setGrow(grow ? ['drive', 'needs'] : [])
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: DAWN })
  const dir = mkdtempSync(join(tmpdir(), 'ai-habits-')), w = new World(dir), s = w.state
  t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  s.seen = allSeen(); s.items = []; Object.assign(s, { woke: DAWN, born: DAWN - 5 * DAY, heard: [], unheard: [], said: null })
  const b = thing(w, 'box', { ...at(6, 6), turn: 0 }, { name: 'fish trap' }), tie = { id: b.id, name: 'fish trap', x: b.x, z: b.z, gave: { food: { at: DAWN, n: 1 } } } as Tie
  const set = { worst: undefined as Worst | undefined, tend: (() => undefined) as (id: string) => Tending | undefined, asked: 0 }
  Object.assign(w, { tieOf: (id: string) => (id === tie.id ? tie : undefined), worst: () => set.worst, tend: (id: string) => { set.asked++; return set.tend(id) } })
  const h = w.habits, find = (when = 'in morning') => w.state.habits.all.find(o => o.act === 'tend' && o.when === when)
  /** One visit of his own at this hour of day i. */
  const visit = (i: number, gave: boolean, hour = 6, of: { id: string; name: string } = tie) => { const at = DAWN + i * DAY + (hour - 6) * HOUR; t.mock.timers.setTime(Math.max(at, Date.now())); w.state.habits.last = null; h.tended(of, 'seen', at); if (gave) h.tended(of, 'gave', at + 5 * MINUTE) }
  return { w, h, tie, set, find, visit, dir }
}
/** The usual way: a walk to it, then a short rest that stands for the taking. */
function way(w: World, says = 'Two fish were in it, and you took them.', acts: (() => void)[] = [() => w.walkTo('fish trap'), () => w.rest(1)], here = () => {}): Tending {
  let i = 0
  return { next: () => { if (i === 1) here(); const a = acts[i++]; a?.(); return !!a }, get says() { return i > 1 ? says : '' }, stopped: false }
}
const strong = (tie: Tie, now: number, more: Partial<Habit> = {}): Habit => ({ when: 'in morning', act: 'tend', place: 'fish trap', tie: tie.id, strength: 1, at: now - DAY, days: [5, 4, 3, 2, 1].map(d => dayOf(now) - d), hour: hourOf(now), noticed: true, ...more })
const near = (a: number, b: number, off = 0.02) => assert(Math.abs(a - b) < off, `${a} is not ${b}`)

test('it grows fast when it gives and slowly when not, once in a day', t => {
  const l = life(t); l.visit(0, true)
  near(l.find()!.strength, 0.33); l.visit(0, true, 7); near(l.find()!.strength, 0.33); assert.equal(l.find()!.days.length, 1)
  l.visit(1, true); assert(strengthOf(l.find()!, DAWN + DAY) < STRONG); l.visit(2, true); assert(strengthOf(l.find()!, DAWN + 2 * DAY) >= STRONG, 'three good mornings')
  const { facts } = l.w.state.habits; assert.deepEqual(facts, ['You often look after your fish trap in the morning.']); facts.forEach(fine)
  assert.deepEqual([l.find()!.empty, l.find()!.tie], [0, l.tie.id])
  const e = l.find('in evening'); assert.equal(e, undefined); l.visit(2, false, 19); near(l.find('in evening')!.strength, 0.11)
})

test('a roof is never empty, so a look at it counts as each habit does', t => {
  const l = life(t); l.tie.gave = { dry: { at: DAWN, n: 3 } }
  for (let i = 0; i < 6; i++) l.visit(i, false)
  assert.equal(l.find()!.empty, undefined); assert(l.find()!.strength > STRONG); assert(!l.w.state.habits.facts.some(f => /nothing/.test(f)))
})

test('a thing that is not there for food is never empty, a trap is, and what he puts something into is not', t => {
  const l = life(t), other = (what: 'table' | 'fish trap') => { const b = thing(l.w, what, { ...at(-6, what === 'table' ? 4 : -4), turn: 0 }, { name: what }); return { id: b.id, name: what === 'table' ? 'table' : 'river trap' } }, table = other('table'), river = other('fish trap'), of = (o: { id: string }) => l.h.of(o.id).find(h => h.when === 'in morning')!
  for (let i = 0; i <= TIRED_OF; i++) for (const o of [table, river]) l.visit(i, false, 6, o)
  t.mock.timers.tick(HOUR + 60_000); l.h.consider(); assert.equal(of(table).empty, undefined); assert(of(river).empty! >= TIRED_OF); assert.deepEqual(l.w.state.habits.facts.filter(f => /nothing/.test(f)), ['On the last four mornings on which you went to your river trap, it gave you nothing.'])
  l.h.tended(river, 'used', Date.now()); assert.deepEqual([of(river).empty, of(river).tired], [0, undefined])
})

test('he only stands beside it: that is no habit, but it counts when he meant to go there', t => {
  const l = life(t), comes = (i: number) => { t.mock.timers.setTime(DAWN + i * DAY); l.h.tended(l.tie, 'came', DAWN + i * DAY) }
  for (let i = 0; i < 5; i++) comes(i)
  assert.deepEqual([l.w.state.habits.all, l.w.state.habits.facts, l.w.state.habits.last], [[], [], null]); l.h.means(1, 'morning', l.tie, DAWN + 5 * DAY); assert.equal(l.h.kept(1, DAWN + 5 * DAY), false); comes(6); assert.equal(l.h.kept(1, DAWN + 6 * DAY), true); assert.equal(l.find()!.days.length, 1)
})

test('four days with nothing: he hears it once, only when the run is over, and the body does not go alone any more', t => {
  const l = life(t); for (let i = 0; i < 3; i++) l.visit(i, true)
  l.w.state.habits.facts = []
  for (let i = 3; i < 3 + TIRED_OF; i++) l.visit(i, false)
  const o = l.find()!; assert.equal(o.empty, TIRED_OF); l.h.consider(); assert.deepEqual(l.w.state.habits.facts, [], 'he stands before it still')
  t.mock.timers.tick(HOUR + 60_000); l.h.consider(); l.h.consider()
  assert.deepEqual(l.w.state.habits.facts, ['On the last four mornings on which you went to your fish trap, it gave you nothing.'])
  Object.assign(o, { strength: 1, at: Date.now(), hour: hourOf(Date.now()) }); l.w.state.activity = { kind: 'idle', start: Date.now() - HOUR }; l.set.asked = 0
  l.set.worst = { key: 'food', step: 3, pulse: 0 }; l.tie.gave = { food: { at: 1, n: 1 } }
  assert(!l.h.consider()); assert.equal(l.set.asked, 0)
  l.visit(8, true); assert.deepEqual([l.find()!.empty, l.find()!.tired], [0, undefined], 'one good day, and it counts again')
})

test('a thing that is gone ends its habits, a new name goes with it, and two traps with one name stay two', t => {
  const l = life(t), other = thing(l.w, 'box', { ...at(-6, 4), turn: 0 }, { name: 'fish trap' })
  l.visit(0, true); l.visit(0, true, 6.5, { id: other.id, name: 'fish trap' })
  assert.equal(l.w.state.habits.all.filter(o => o.act === 'tend' && o.when === 'in morning').length, 2)
  l.h.tended({ id: l.tie.id, name: 'old trap' }, 'seen', DAWN + DAY); assert.deepEqual(l.h.of(l.tie.id).map(o => o.place), ['old trap'])
  l.h.tended(l.tie, 'gone', DAWN + DAY); assert.equal(l.h.of(l.tie.id).length, 0); assert.equal(l.h.of(other.id).length, 1)
})

test('a place of the land has its own habits already. Only when he decided it, going there is one', t => {
  const l = life(t), pool = { id: 'pool@1', name: 'pool' }
  l.visit(0, true, 6, pool); assert.deepEqual(l.w.state.habits.all, [])
  l.h.means(4, 'morning', pool, DAWN); l.visit(1, true, 6, pool); l.visit(2, false, 13, pool)
  const all = l.h.of('pool@1'); assert.equal(all.length, 1); assert.equal(all[0]!.days.length, 1); assert.match(notices(all[0]!, Date.now()), /go to the pool/); assert.equal(l.h.kept(4, DAWN + 2 * DAY), true, 'at another hour too')
})

test('he decides it: it begins higher, two good mornings make it strong, and the same wish again changes nothing', t => {
  const l = life(t); l.h.means(1, 'morning', l.tie, DAWN - HOUR)
  assert.deepEqual([l.find()!.strength, l.find()!.days, l.find()!.meant], [MEANT, [], 1]); assert.match(inWords(l.find()!, DAWN).how, /decided it himself/)
  l.visit(0, true); near(l.find()!.strength, 0.53); l.h.means(1, 'morning', l.tie, DAWN + HOUR); near(l.find()!.strength, 0.53)
  l.visit(1, true); assert(strengthOf(l.find()!, DAWN + DAY) >= STRONG); assert.equal(asAlways(l.find()!, DAWN + DAY), ', as you meant to', 'two days are not often'); assert.deepEqual(l.w.state.habits.facts, [])
  l.h.means(1, 'evening', l.tie, DAWN + DAY); assert.deepEqual([l.find()!.meant, l.find('in evening')!.meant, l.find('in evening')!.strength], [undefined, 1, MEANT])
  l.h.meansNot(1); assert(l.find() && !l.find('in evening'), 'what he never did is gone, what he does stays')
})

test('"each day" takes the time at which he does it, and a wish that is over ends only what he decided', t => {
  const l = life(t); l.h.means(1, 'day', l.tie, DAWN); l.visit(0, true, 15)
  assert.equal(l.h.of(l.tie.id).filter(o => o.when === 'in afternoon' && o.meant === 1).length, 1); assert.equal(l.find(), undefined)
  l.h.means(2, 'day', { id: 'x1', name: 'heap' }, DAWN); l.h.meansOnly([2]); assert.deepEqual(l.w.state.habits.all.map(o => o.meant), [undefined, 2])
  // One that he does already takes the wish on, with its strength.
  for (let i = 1; i < 4; i++) l.visit(i, true, 15)
  const was = l.find('in afternoon')!.strength; l.h.means(3, 'day', l.tie, Date.now()); assert.equal(l.h.of(l.tie.id).length, 1); assert(l.find('in afternoon')!.strength > was - 0.05)
})

test('did he do it: his own visit counts, the one of his body too, and nobody can say it without a habit', t => {
  const l = life(t); assert.equal(l.h.kept(1, DAWN), undefined); l.h.means(1, 'morning', l.tie, DAWN)
  assert.equal(l.h.kept(1, DAWN), false); l.visit(1, false); assert.equal(l.h.kept(1, DAWN + DAY), true); assert.equal(l.h.kept(1, DAWN), true, 'since then'); t.mock.timers.setTime(DAWN + 2 * DAY); assert.equal(l.h.kept(1, DAWN + 2 * DAY), false)
  l.w.state.habits.doing = { when: 'in morning', act: 'tend', place: 'fish trap', tie: l.tie.id, step: 'walk', walked: true, told: 'no' }
  assert.equal(l.h.kept(1, DAWN + 2 * DAY), true, 'his legs are on the way')
  l.h.tended(l.tie, 'seen', DAWN + 2 * DAY); l.w.state.habits.doing = null
  assert.equal(l.h.kept(1, DAWN + 2 * DAY), true); assert.equal(l.find()!.days.length, 1, 'what the body does alone makes nothing stronger')
})

/** All is ready for the body to go alone. */
function ready(t: TestContext, o: Partial<Habit> = {}, says?: string) {
  const l = life(t), set = (at = Date.now()) => { const s = l.w.state; s.activity = { kind: 'idle', start: at - MINUTE * 5 }; s.woke = at - HOUR; Object.assign(s.habits, { all: [strong(l.tie, at, o)], ran: 0, today: 0, doing: null, facts: [], last: null }); s.body = { ...s.body, at, food: 80, water: 80, warm: 80 } }
  l.set.tend = () => way(l.w, says, undefined, () => { l.h.tended(l.tie, 'seen', Date.now()); l.h.tended(l.tie, 'gave', Date.now()) })
  /** The dice say yes on about three of four days. */
  const start = () => { for (let i = 0; i < 30; i++) { set(); if (l.h.consider()) return; t.mock.timers.setTime(Date.now() + DAY) } assert.fail('it never began') }
  return { ...l, set0: set, start, end: () => { for (let i = 0; i < 400 && l.w.alone; i++) t.mock.timers.tick(1000); assert(!l.w.alone) } }
}

test('the body goes alone, he hears of it on the way and what was there at the end, and it makes nothing stronger', t => {
  const l = ready(t), kept: string[] = []; l.w.on('habit', (x: string) => kept.push(x)); l.start()
  const o = l.w.state.habits.all[0]!, was = [o.strength, o.days.length]; assert.equal(l.w.state.activity.kind, 'walk')
  assert.equal(l.h.tell(), 'Your legs are taking you to your fish trap, as on most mornings.'); l.h.told(); assert.equal(l.h.tell(), ''); l.end()
  assert.equal(l.h.tell(), 'You looked after your fish trap. Two fish were in it, and you took them.')
  assert.deepEqual(kept, ['Your legs took you to your fish trap, as on most mornings. Two fish were in it, and you took them.']); [...kept, l.h.tell()].forEach(fine)
  assert.deepEqual([o.strength, o.days.length, o.empty, o.ran], [...was, 0, dayOf(Date.now())]); assert.equal(l.w.state.habits.last?.act, 'tend')
  assert(!l.h.consider(), 'once in a day')
})

test('his own will ends it on the way and there, and what his body did until then is a fact', t => {
  const l = ready(t); l.start(); t.mock.timers.tick(1000); l.w.mine(); assert(!l.w.alone)
  assert.equal(l.h.tell(), 'Your legs were taking you to your fish trap, as on most mornings.')
  l.h.told(); l.start(); for (let i = 0; i < 300 && l.w.state.habits.doing?.step !== 'act'; i++) t.mock.timers.tick(1000)
  assert.equal(l.h.tell(), 'Your legs took you to your fish trap, as on most mornings.', 'he is there, and it is not over'); l.h.told(); l.w.mine(); assert(!l.w.alone); assert.match(l.h.tell(), /Two fish were in it/)
  // A bite in his mouth has its own end. After it the usual way does not go on.
  l.h.told(); l.start(); l.h.ends(); l.w.state.activity = { kind: 'idle', start: Date.now() }; assert.equal(l.h.next(), false); assert(!l.w.alone)
})

test('after a stop of the program nobody knows how the way goes on: he is there, and that is all', t => {
  const l = ready(t); l.start(); const again = new HabitKeeper(l.w); t.after(() => again.stop())
  l.w.state.activity = { kind: 'idle', start: Date.now() }; assert.equal(again.next(), false)
  assert.equal(again.tell(), 'Your legs took you to your fish trap, as on most mornings.'); assert.equal(l.w.state.habits.doing, null)
})

test('the body does not go alone in the dark, too far, to what is gone, without a usual way, or when something else hurts', t => {
  const l = ready(t); l.start(); l.w.mine(); const now = Date.now(), o = () => l.w.state.habits.all[0]!, { tend } = l.set, tie = { ...l.tie }
  const no: Record<string, () => void> = {
    'too far': () => { l.tie.x += FURTHEST_ALONE + 40 },
    'no usual way': () => { l.set.tend = () => undefined }, pain: () => { l.set.worst = { key: 'water', step: 3, pulse: 0 } }, weak: () => { o().strength = 0.5 }, 'a full day': () => { Object.assign(l.w.state.habits, { day: dayOf(now), today: A_DAY_TENDS }) },
    'just now': () => { l.w.state.habits.ran = now - BETWEEN / 2 }, 'done today': () => { o().days.push(dayOf(now)) }, off: () => setGrow([]),
  }
  for (const [why, f] of Object.entries(no)) { t.mock.timers.setTime(now); l.set0(); f(); assert(!l.h.consider(), why); Object.assign(l.tie, tie); l.set.tend = tend; l.set.worst = undefined; setGrow(['drive', 'needs']) }
  t.mock.timers.setTime(now); l.set0(); Object.assign(l.w.state.habits, { day: dayOf(now), today: A_DAY }); assert(l.h.consider(), 'more often than without')
  // A way that breaks at once is not tried again and again.
  l.w.mine(); l.set0(); let runs = 0; l.set.tend = () => ({ next: () => { runs++; return false }, says: '', stopped: true }); assert(!l.h.consider()); assert(!l.h.consider()); assert.equal(runs, 1); assert.equal(l.w.state.habits.doing, null)
  // The clock of the world never goes back, so the night is the last.
  l.set.tend = tend; l.set.worst = { key: 'food', step: 3, pulse: 0 }; l.tie.gave = { food: { at: 1, n: 1 } }; const night = (h: number) => { t.mock.timers.setTime(Date.now() + until(h, Date.now())); l.set0(); if (h < 5.6) o().when = 'in night'; return l.h.consider() }
  assert(!night(5.2), 'dark'); l.w.mine(); assert(night(9), 'light')
})

test('when it hurts, the body goes to what helps, first and on each day, and to nothing else', t => {
  const l = ready(t); l.set.worst = { key: 'food', step: 3, pulse: 0 }; l.tie.gave = { food: { at: 1, n: 1 } }
  let went = 0; for (let i = 0; i < 8; i++) { t.mock.timers.setTime(DAWN + i * DAY); if (rain(Date.now())) { went++; continue } l.set0(); if (l.h.consider()) went++; l.w.mine() }
  assert.equal(went, 8, 'without the dice')
})

test('the round of a morning: he wakes, looks after the trap, eats and washes, and each follows the one before', t => {
  const l = life(t), { w, h } = l
  for (let i = 0; i < 6; i++) { t.mock.timers.setTime(DAWN + i * DAY); for (const e of ['Woke up', '', 'Ate fish', 'Washed']) { t.mock.timers.tick(5 * MINUTE); if (e) h.saw(e); else { h.tended(l.tie, 'seen', Date.now()); h.tended(l.tie, 'gave', Date.now()) } } }
  const of = (when: string, act: string) => w.state.habits.all.find(o => o.when === when && o.act === act)
  for (const [when, act] of [['after wake', 'tend'], ['after tend', 'eat'], ['after eat', 'wash']] as const) assert(strengthOf(of(when, act)!, Date.now()) >= STRONG, `${when} ${act}`)
  assert.equal(notices(of('after tend', 'eat')!, Date.now()), 'After you look after your things, you often eat.'); assert.match(inWords(of('after tend', 'eat')!, Date.now()).text, /after he looks after his things/)
  // On a day on which his body did the trap alone, his own meal still follows it.
  t.mock.timers.setTime(DAWN + 6 * DAY); h.saw('Woke up'); w.state.habits.doing = { when: 'after wake', act: 'tend', place: 'fish trap', tie: l.tie.id, step: 'act', walked: true, told: 'yes' }; h.tended(l.tie, 'seen', Date.now()); w.state.habits.doing = null
  h.saw('Ate fish'); assert.equal(of('after tend', 'eat')!.days.at(-1), dayOf(Date.now())); assert(!w.state.habits.all.some(o => o.act === 'visit'))
})

test('each sentence is a fact: no digit, no advice, no word of ours', t => {
  const now = DAWN, tie = { id: 'b1' } as Tie, all: string[] = [NO_ROOM_EACH]
  for (const when of ['in morning', 'in midday', 'in afternoon', 'in evening', 'in night', 'after wake', 'after eat']) for (const more of [{}, { land: true as const, place: 'pool' }, { place: 'Old Nick' }, { meant: 1, days: [dayOf(now)] }]) {
    const h = strong(tie, now, { when, ...more }), d: Doing = { when, act: 'tend', place: h.place, tie: 'b1', ...('land' in more && { land: true }), step: 'walk', walked: true, told: 'no', saw: 'It was empty.' }, as = asAlways(h, now)
    all.push(notices(h, now), ...(when.startsWith('in') ? [gaveNothing(h)] : []), told(d, as, 'going'), told(d, as, 'went'), told(d, as, 'done'), told({ ...d, told: 'on the way' }, as, 'done'), told({ ...d, walked: false }, as, 'done')); assert.doesNotMatch(inWords(h, now).text, /your/)
  }
  all.forEach(fine); assert(all.includes('Most mornings you go to the pool.') && all.includes('Your legs took you to Old Nick, as on most mornings. It was empty.'), all.join('\n'))
  const w = { text: 'look into the fish trap.', each: 'morning' } as Parameters<Wishes['sayEach']>[0], f = files(t)
  for (const each of ['morning', 'midday', 'afternoon', 'evening', 'night', 'day'] as Each[]) for (let h = 0; h < 24; h++) fine(f.sayEach({ ...w, each }, now + h * HOUR).replace(HIS, '.'))
  assert.equal(f.sayEach(w, now), 'It is morning. You meant this for each morning: look into the fish trap.'); assert.match(f.sayEach(w, now + 7 * HOUR), /^The morning is over\. You meant/)
})

// ---- the wish that comes each day

function files(t: TestContext, grow = true) { setGrow(grow ? ['drive', 'needs'] : []); const dir = mkdtempSync(join(tmpdir(), 'ai-each-')); t.after(() => { setGrow([]); rmSync(dir, { recursive: true, force: true }) }); return Object.assign(new Wishes(dir), { dir }) }

test('which words name a time for each day', () => {
  const is: Record<string, Each | undefined> = {
    'each morning': 'morning', 'Every single morning': 'morning', 'every morning when I wake up': 'morning', 'every evening': 'evening', 'each night': 'night', 'each day': 'day', daily: 'day', 'every day at noon': 'midday', 'each day in the afternoon': 'afternoon', 'every day at 7:00': 'morning', 'every day at 17:30': 'evening', 'each day at dawn': 'morning', 'each day before I sleep': 'evening', mornings: 'morning', 'in the evenings': 'evening',
    '': undefined, 'tomorrow morning': undefined, 'each time it rains': undefined, 'when each root is dry': undefined, 'every other day': undefined, 'every third morning': undefined, 'not every day': undefined, 'when everyone sleeps': undefined, 'each day when Ingrid comes': undefined, 'every winter': undefined, 'in the evening': undefined, 'when I reach the pool': undefined,
  }
  for (const [w, each] of Object.entries(is)) assert.equal(eachOf(w), each, w)
  assert(aboutNeed(TRAP, 'food') && !aboutNeed(TRAP, 'water') && aboutNeed('Wash in the lake', 'clean') && !aboutNeed('Draw the hill', 'food'))
  for (const each of ['morning', 'night', 'day'] as Each[]) for (let h = 0; h < 48; h += 0.7) { const now = DAWN + h * HOUR, n = nextOf(each, now); assert(n > now && n - now <= DAY + 1); near(nextOf(each, now, 3) - n, 2 * DAY, 1) }
})

test('it comes once on each day, in the morning or later when he woke late, and is on the disk', t => {
  const f = files(t), w = f.add(TRAP, 'each morning', DAWN - 8 * HOUR, 0)!, days: number[] = []
  for (let q = 0; q < 5 * DAY; q += 10 * MINUTE) { const now = DAWN - 8 * HOUR + q, h = hourOf(now), day = Math.floor((now - DAWN + 6 * HOUR) / DAY); if (h < (day === 2 ? 13 : 5.2) || h > 22 || day === 3) continue; const due = new Wishes(f.dir).now(now, [], ''); if (due.length) { f.came(f.now(now, [], ''), now); days.push(day) } } // on one day he sleeps long, and on one nobody was there
  assert.deepEqual(days, [0, 1, 2, 4]); assert.deepEqual([w.when, w.each, w.missed], ['each morning', 'morning', undefined]); assert.equal(f.passing(DAWN + 9 * DAY), undefined, 'it has its own time')
  assert.match(f.say(w, 0), /for: each morning/)
})

test('after days without him it comes once, and not in the middle of the night', t => {
  const f = files(t); f.add(TRAP, 'each morning', DAWN - 8 * HOUR, 0); f.add('see the fire', 'each night', DAWN - 8 * HOUR, 0)
  const back = DAWN + 6 * DAY - 3 * HOUR; assert.deepEqual(f.now(back, [], '').map(w => w.each), ['night']); assert.deepEqual(f.now(back + 2 * HOUR, [], ''), []); const now = back + 3 * HOUR; assert.equal(f.now(now, [], '').length, 1); f.came(f.now(now, [], ''), now); assert.deepEqual(f.now(now + HOUR, [], ''), [])
})

test('what he did already today does not come, and a day with it takes the missed ones away', t => {
  const f = files(t), w = f.add(TRAP, 'each morning', DAWN - 8 * HOUR, 0)!; assert.deepEqual(f.now(DAWN, [], '', undefined, () => true), []); assert.equal(f.now(DAWN, [], '', undefined, () => false).length, 1)
  for (let i = 0; i < 3; i++) f.came([w], DAWN + i * DAY, [], () => false); assert.equal(w.missed, 2, 'the first time counts for nobody')
  f.came([w], DAWN + 3 * DAY, [], () => undefined); assert.equal(w.missed, 2); f.came([w], DAWN + 4 * DAY, [], () => true); assert.equal(w.missed, undefined)
})

test('five times for nothing and it comes each third day. After ten days he hears it once, and it is a plain wish', t => {
  const f = files(t), w = f.add(TRAP, 'each morning', DAWN - 8 * HOUR, 0)!, days: number[] = []; let let_go = -1
  for (let i = 0; i < 20 && let_go < 0; i++) { const now = DAWN + i * DAY, due = f.now(now, [], ''); if (due.length) { days.push(i); f.came(due, now, [], () => false) } const g = f.letGo(now); if (g) { let_go = i; assert.equal(g.says, 'You meant this for each morning: look into the fish trap. You have not done it for many days.'); fine(g.says.replace(HIS, '.')); assert.equal(f.letGo(now, () => true), undefined); f.plainAgain(g.wish) } }
  assert.deepEqual(days, [0, 1, 2, 3, 4, 5, 8, 11]); assert.equal(let_go, 11); assert.deepEqual([w.each, w.due, w.when, w.is, f.letGo(DAWN + 30 * DAY)], [undefined, null, '', 'open', undefined])
})

test('what he does each day has its own room, and never makes room for another wish', t => {
  const f = files(t); for (let i = 0; i < MOST_OPEN; i++) assert(f.add(`wish ${'abcdefg'[i]}`, '', i, 0))
  assert(f.full() && !f.full('each morning')); assert.equal(f.add('one more', '', 9, 0), undefined)
  for (let i = 0; i < MOST_EACH; i++) assert(f.add(`round ${i}`, 'each evening', DAWN, 0)); assert.equal(f.add('round x', 'each evening', DAWN, 0), undefined); assert(f.full('each day'))
  assert.equal(f.gives('find food', { food: 5 } as Parameters<Wishes['gives']>[1])?.text, 'wish a'); f.end(f.same('wish a')!, 'done', DAWN); assert(!f.full(), 'they do not count here')
})

test('he changes it: another time, no more each day, and two that become one keep the time', t => {
  const f = files(t), w = f.add(TRAP, 'each morning', DAWN, 0)!; f.change(w, undefined, 'each evening', DAWN, 0); assert.deepEqual([w.each, hourOf(w.due!)].map(v => (typeof v === 'number' ? Math.round(v) : v)), ['evening', 18])
  f.change(w, 'look into the trap', undefined, DAWN, 0); assert.equal(w.each, 'evening')
  const o = f.add('something', '', DAWN, 0)!; f.change(o, 'look into the trap', undefined, DAWN, 0); assert.deepEqual([o.each, w.is], ['evening', 'dropped'])
  f.change(o, undefined, 'tomorrow', DAWN, 0); assert.deepEqual(['each' in o, 'missed' in o], [false, false])
})

test('without "needs" such words are what they were: they come one time', t => {
  const f = files(t, false), w = f.add(TRAP, 'each morning', DAWN - 8 * HOUR, 0)!; assert.deepEqual(Object.keys(w), ['id', 'at', 'text', 'when', 'due', 'is', 'ended', 'met'])
  const now = DAWN + 2 * HOUR; f.came(f.now(now, [], ''), now); assert.deepEqual([w.due, w.when], [null, '']); for (let i = 1; i < MOST_OPEN; i++) f.add(`w${i}`, 'each day', now, 0); assert(f.full('each day'))
  const l = life(t, false); l.h.saw('Ate fish'); assert.deepEqual(Object.keys(l.w.state.habits.all[0]!), ['when', 'act', 'place', 'strength', 'at', 'days', 'hour'])
})
test('no habit has an empty end in its words, whatever he did before it', () => {
  const acts = ['drink', 'wash', 'rest', 'visit', 'toilet', 'eat', 'wake', 'draw', 'build', 'gather', 'cook', 'write', 'sing', 'plant', 'water', 'light', 'craft', 'tend']
  for (const a of acts) {
    const h: Habit = { when: `after ${a}`, act: 'gather', place: '', strength: 0.7, at: DAWN, days: [dayOf(DAWN)], hour: 7 }
    for (const t of [asAlways(h, DAWN), notices(h, DAWN), inWords(h, DAWN).text]) assert.doesNotMatch(t, /\b[Aa]fter *(?:,|$)|  |\bhe \w*(?:sh|ch)s\b/, `${a}: ${t}`)
    fine(notices(h, DAWN))
  }
  const h: Habit = { when: 'after visit', act: 'gather', place: '', strength: 0.7, at: DAWN, days: [dayOf(DAWN)], hour: 7 }
  assert.deepEqual([asAlways(h, DAWN), notices(h, DAWN), inWords(h, DAWN).text], [', as you often do after you stand for a while', 'After you stand for a while, you often gather things.', 'Gathers things after he stands for a while'])
})
