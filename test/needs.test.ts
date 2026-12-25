/** What he hears of his needs over the hours: when, how often, in which order, and what he learns of a bad time. And that nothing is said that he or the world does not know. */
import { LAND } from './home.ts'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { GIFTS, give, heal } from '../src/server/angel.ts'
import { save } from '../src/server/keep.ts'
import { EVENING, NeedKeeper, NEW_WORDS, NIGHT_SAYS, type NeedsFile } from '../src/server/needs.ts'
import { World } from '../src/server/world.ts'
import { DAY, dayOf, HOUR, MINUTE, until } from '../src/shared/clock.ts'
import { mayReachHim, setGrow } from '../src/shared/grow.ts'
import type { Built } from '../src/shared/made.ts'
import type { Heap } from '../src/shared/made.ts'
import { BAD_TIME, eases, FEELS, lessonSays, NEED_KEYS, STEP_NAMES, TOMORROW, type NeedKey, type NeedStep } from '../src/shared/need.ts'
import type { State } from '../src/shared/state.ts'
import type { Tie } from '../src/shared/ties.ts'

const BORN = Date.UTC(2027, 5, 1), MORNING = BORN + 5 * DAY + until(6, BORN), STEP = 5 * MINUTE
const SINCE = /\b(since|for some days|for many days)\b/, FALLS = { food: 100 / 48, water: 100 / 30 }
type Levels = Partial<Record<'food' | 'water' | 'warm', number>>
type Life = ReturnType<typeof life>
/** A life on its fifth day, all is well, and only the hours and the levels that a test sets change it. log: what reached him. */
function life(t: TestContext, levels: Levels = {}, now = MORNING) {
  setGrow(['drive']); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now })
  const dir = mkdtempSync(join(tmpdir(), 'ai-needs-')), w = new World(dir); t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  const s: State = Object.assign(w.state, { born: BORN, woke: now, relieved: now, washed: now, items: [], built: [], news: [], unheard: [], carry: {}, heaps: [], x: LAND.at[0], z: LAND.at[1], activity: { kind: 'idle' as const } })
  Object.assign(s.body, { at: now, food: 90, water: 90, warm: 80, health: 90, ...levels })
  return { dir, s, now, needs: new NeedKeeper(dir), log: [] as { at: number; line: string }[], events: [] as string[], last: new Set<string>() }
}
const NO: NeedKey[] = ['sleep', 'toilet', 'clean']
/** The world goes on. each: what happens at each step. Those of his needs that no test asks for stay well. */
function goes(l: Life, hours: number, o: { fall?: Partial<Record<'food' | 'water', number>>; each?: (now: number) => void; keep?: NeedKey[]; hears?: boolean } = {}) {
  const { s } = l, keep = o.keep ?? NO
  for (const end = l.now + hours * HOUR; l.now < end - 1;) {
    l.now += STEP; s.body.at = l.now
    for (const k of ['food', 'water'] as const) s.body[k] = Math.max(0, s.body[k] - (o.fall?.[k] ?? 0) * STEP / HOUR)
    if (keep.includes('sleep') && s.activity.kind !== 'sleep') s.woke = l.now
    if (keep.includes('toilet')) s.relieved = l.now
    if (keep.includes('clean')) s.washed = l.now
    o.each?.(l.now)
    const e = l.needs.goesOn(s, l.now); if (e) l.events.push(e)
    if (o.hears !== false && s.activity.kind !== 'sleep') hears(l)
  }
}
/** One thought: the lines that are new to his mind. */
function hears(l: Life, plan?: string): string[] {
  const felt = l.needs.tell(l.s, l.now, plan), fresh = felt.lines.filter(t => !l.last.has(t))
  for (const t of felt.lines) assert(mayReachHim(t), t)
  l.last = new Set(felt.lines); l.needs.told()
  l.log.push(...fresh.map(line => ({ at: l.now, line })))
  return fresh
}
const lines = (l: Life) => l.log.splice(0).map(o => o.line)
const isOf = (t: string, key: NeedKey, step: NeedStep) => { const name = STEP_NAMES[step] as 'presses', w = FEELS[key]; return [...w.steps[name] ?? [], ...w.dull?.[name] ?? []].some(p => t.startsWith(p)) }
const isEase = (t: string) => NEED_KEYS.some(k => FEELS[k].eases.includes(t)), isTomorrow = (t: string) => TOMORROW.some(o => o.says.includes(t))
const falls = (l: Life, hours: number, times = 1) => goes(l, hours, { fall: { food: FALLS.food * times } })
const sleep = (l: Life, hours: number, fall: Partial<Record<'food' | 'water', number>> = {}) => { l.s.activity = { kind: 'sleep', start: l.now, until: l.now + hours * HOUR, bed: true }; goes(l, hours - 0.1, { fall }); l.now += 0.1 * HOUR; l.s.activity = { kind: 'idle' }; l.s.woke = l.now; l.last.clear(); const e = l.needs.goesOn(l.s, l.now); if (e) l.events.push(e); return hears(l) }
const trap = (l: Life, more: Partial<Tie> = {}): Tie => ({ id: 'b1', name: 'fish trap', x: 0, z: 0, since: BORN, worth: 0.5, at: l.now, gave: {}, seen: l.now, look: 'd:4', n: 0, runs: [], ...more })
const eats = (l: Life, what: string, points: number, tie?: Tie) => { l.s.body.food = Math.min(100, l.s.body.food + points); l.needs.helped('food', what, points, l.now, tie) }
const file = (l: Life): NeedsFile => { save(join(l.dir, 'other.json'), {}); return JSON.parse(readFileSync(join(l.dir, 'needs.json'), 'utf8')) as NeedsFile }

test('a day without food: once when he notices it, each three hours when it presses, each hour when it hurts', t => {
  const l = life(t, { food: 58 }); goes(l, 0.1); assert.deepEqual(lines(l), []); assert.equal(l.needs.step, 0); assert.equal(l.needs.worst, undefined)
  falls(l, 11); const notices = lines(l); assert.equal(notices.length, 1); assert(isOf(notices[0]!, 'food', 1)); assert.equal(l.needs.quiet, false)
  while (l.s.body.food > 20) falls(l, 1 / 12)
  const first = lines(l).filter(o => !isTomorrow(o)), presses = first.slice(0, -1); assert(isOf(first.at(-1)!, 'food', 3)); assert.equal(presses.length, 3, presses.join('\n')); assert(presses.every(p => isOf(p, 'food', 2))); assert.match(presses[1]!, SINCE)
  while (l.s.body.food > 10) falls(l, 1 / 12)
  const hurts = lines(l); assert(hurts.length >= 4 && hurts.length <= 6, hurts.join('\n')); assert(hurts.slice(0, -1).every(p => isOf(p, 'food', 3))); assert(l.needs.quiet); assert.equal(l.needs.all[0]?.key, 'food')
  falls(l, 1.9); const critical = lines(l); assert(critical.length >= 5 && critical.length <= 6); assert.equal(l.needs.step, 4)
})

test('what harms him first comes first, never more than two needs, and dirt after them', t => {
  const l = life(t); goes(l, 0.2); Object.assign(l.s.body, { food: 9, water: 11, warm: 20 }); l.s.washed = l.now - 58 * HOUR
  goes(l, 0.1, { keep: ['sleep', 'toilet'] }); const all = lines(l)
  assert(isOf(all[0]!, 'water', 4) && isOf(all[1]!, 'food', 4), all.join('\n')); assert(!all.some(o => isOf(o, 'clean', 3) || isOf(o, 'warm', 2)))
  assert.deepEqual(l.needs.all.map(o => o.key), ['water', 'food', 'clean', 'warm']); assert(all.length <= 3)
})

test('what he only notices waits until nothing hurts', t => {
  const l = life(t, { food: 15, water: 50 }); goes(l, 1); assert(!lines(l).some(o => isOf(o, 'water', 1))); l.s.body.food = 80; goes(l, 0.2); assert.equal(lines(l).filter(o => isOf(o, 'water', 1)).length, 1); goes(l, 3); assert.deepEqual(lines(l), [])
})

test('no thought holds more new lines and words than there is room for, and a line stays free for what he depends on', t => {
  const l = life(t, { food: 60, water: 60 }); l.s.built = [{ id: 'b1', what: 'table', name: 'table', left: 3, work: 4, at: l.now, x: 0, z: 0 } as Built]; let most = 0
  goes(l, 70, { keep: [], fall: FALLS, hears: false, each: now => {
    if ((now - MORNING) % (17 * HOUR) < STEP) { l.s.body.food = 70; l.needs.helped('food', 'roots', 50, now) } if ((now - MORNING) % (11 * HOUR) < STEP) l.s.body.water = 80
    const f = l.needs.tell(l.s, now), fresh = f.lines.filter(o => !l.last.has(o)), four = (f.worst?.step ?? 0) >= 4; l.last = new Set(f.lines); l.needs.told()
    assert(fresh.length <= (four ? 3 : 2), fresh.join('\n')); assert(fresh.join(' ').split(' ').length <= NEW_WORDS[Number(four)]!); assert(f.room.lines >= 1); most = Math.max(most, fresh.length)
  } }); assert(most >= 2)
})

test('the same line comes out until it reached him, and only told() keeps it', t => {
  const l = life(t, { food: 33 }); l.needs.goesOn(l.s, l.now); goes(l, 1, { hears: false })
  const a = l.needs.tell(l.s, l.now).lines, b = l.needs.tell(l.s, l.now).lines; assert.deepEqual(a, b); assert.equal(a.length, 1)
  l.needs.told(); assert.deepEqual(l.needs.tell(l.s, l.now).lines, a, 'in the same pulse it is the same line, so his mind does not send it again')
  // The pain came and went, and no thought reached him: then nothing lets go, and no plan comes back.
  const o = life2(l); o.s.body.food = 15; goes(o, 1, { hears: false }); o.needs.tell(o.s, o.now); o.s.body.food = 80; goes(o, 0.1, { hears: false }); assert(!o.needs.tell(o.s, o.now).lines.some(isEase)); assert(!o.needs.relieved)
})
/** The same life goes on with another program. */
function life2(l: Life): Life { file(l); return { ...l, needs: new NeedKeeper(l.dir), log: [], last: new Set() } }

test('a life that is hungry and cold already at the first start: nobody says since when, and no bad time begins there', t => {
  const l = life(t, { food: 8, warm: 20 }); assert(!existsSync(join(l.dir, 'needs.json')))
  goes(l, 9); const all = lines(l); assert(all.length > 15); assert(!all.some(o => SINCE.test(o)), all.join('\n')); assert(isOf(all[0]!, 'food', 4)); assert.equal(l.needs.all[0]!.guess, true)
  assert(new Set(all.map(o => o.split('.')[0])).size > 5, 'other words each time')
  eats(l, 'fish', 60); goes(l, 0.2); assert(lines(l).some(isEase), 'but he feels that it lets go'); assert.deepEqual(l.events, []); assert.equal(l.needs.episodes.length, 0)
  while (l.s.body.food > 19) falls(l, 0.5); falls(l, 4); assert(lines(l).some(o => SINCE.test(o)), 'the next time he knows it')
})

test('his fur knows since when it is so dirty', t => {
  const l = life(t); l.s.washed = l.now - 4 * DAY; l.s.slept = 0; goes(l, 0.1, { keep: ['sleep', 'toilet'] }); assert.deepEqual(lines(l), [], 'at the end the world says it first'); goes(l, 9, { keep: ['sleep', 'toilet'] }); const all = lines(l)
  assert(all.length >= 2 && all.every(o => FEELS.clean.dull!.hurts.some(d => o.startsWith(d))), all.join('\n')); assert(all.some(o => SINCE.test(o)))
  l.needs.helped('clean', 'water', 100, l.now); l.s.washed = l.now; goes(l, 0.1); assert.match(l.events[0]!, /^Was dirty until it hurt, .*\. Water ended it$/)
  const o = life2(l); rmSync(join(o.dir, 'needs.json')); o.needs = new NeedKeeper(o.dir); o.s.washed = o.now - 4 * DAY; o.s.slept = o.now - DAY; goes(o, 8, { keep: ['sleep', 'toilet'] }); assert(!lines(o).some(x => SINCE.test(x)), 'nobody was there for him in between')
})

test('a bad time: what ended it, from where, how long he had not looked there, and what did not fill him', t => {
  const l = life(t, { food: 22 }, MORNING + 5 * HOUR), seen = l.now - 30 * HOUR; goes(l, 0.1); falls(l, 1.5); assert(l.needs.quiet)
  const from = file(l).open.food!.from; eats(l, 'herbs', 1); falls(l, 4); eats(l, 'roots', 3); falls(l, 1)
  eats(l, 'fish', 16, trap(l, { prev: seen })); eats(l, 'fish', 16, trap(l, { prev: seen })); goes(l, 0.1)
  assert.deepEqual(l.events, ['Was hungry until it hurt, from the middle of the day until the evening. Fish from the fish trap ended it']); assert.match(l.events[0]!, BAD_TIME)
  const e = l.needs.episodes[0]!; assert.deepEqual([e.helped, e.tie?.name, e.small, e.stale], ['fish', 'fish trap', ['herbs', 'roots'], from - seen])
  assert.deepEqual(Object.keys(e).sort(), ['from', 'helped', 'need', 'small', 'stale', 'tie', 'to', 'worst'])
  // The next time it presses he remembers it, once. Not in the same thought as somebody who speaks.
  lines(l); l.s.unheard = [{ at: l.now, name: '', text: 'hi' }]; while (l.s.body.food >= 35) falls(l, 0.5, 4); falls(l, 0.5); assert(!lines(l).includes(lessonSays(e))); l.s.unheard = []
  falls(l, 0.2); assert.deepEqual(lines(l).filter(o => !isTomorrow(o)), [lessonSays(e)]); falls(l, 2); assert(!lines(l).includes(lessonSays(e)))
})

test('he looked at the thing after the pain began, or nobody knows when: then no time is said', t => {
  for (const more of [{ seen: MORNING + 90 * HOUR }, { seen: MORNING - DAY, guess: true as const }]) { const l = life(t, { food: 21 }); goes(l, 0.1); falls(l, 3); eats(l, 'fish', 40, trap(l, more)); goes(l, 0.1); assert.equal(l.needs.episodes[0]!.stale, undefined); assert(!/looked/.test(lessonSays(l.needs.episodes[0]!))); t.mock.timers.reset() }
})

test('one root is no end: the pain lets go, comes back, and it is one bad time', t => {
  const l = life(t, { food: 21 }); goes(l, 0.1); falls(l, 3); assert(l.needs.quiet); lines(l)
  eats(l, 'roots', 12); goes(l, 0.1); const eased = lines(l); assert.equal(eased.length, 1); assert(isEase(eased[0]!)); assert(!l.needs.quiet); assert.deepEqual(l.events, [])
  falls(l, 7); assert(l.needs.quiet); assert.deepEqual(l.events, []); eats(l, 'fish', 40); goes(l, 0.1); assert.equal(l.events.length, 1); assert.equal(l.needs.episodes[0]!.helped, 'fish'); assert.deepEqual(l.needs.episodes[0]!.small, ['roots'])
  // A short pain without fear is no bad time.
  const o = life2(l); o.events = []; o.s.body.food = 19; goes(o, 0.3); eats(o, 'fish', 40); goes(o, 0.1); assert.deepEqual(o.events, []); assert.equal(o.needs.episodes.length, 1)
})

test('to and fro at an edge he does not hear the same again and again', t => {
  const l = life(t, { warm: 60 }); let up = false
  goes(l, 6, { each: () => { const b = l.s.body; b.warm += up ? 4 : -4; if (b.warm > 37) up = false; if (b.warm < 24) up = true } }); const all = lines(l)
  assert(all.length <= 4, all.join('\n')); assert(all.some(o => isOf(o, 'warm', 2)))
  goes(l, 6, { each: () => { const b = l.s.body; b.warm += up ? 4 : -4; if (b.warm > 25) up = false; if (b.warm < 15.5) b.warm = 14, up = true } }); const cold = lines(l).filter(o => !isEase(o)); assert(cold.length <= 14, cold.join('\n'))
})

test('when it hurts, his thoughts turn away from his work one time, and only a plan about the need stays', t => {
  const l = life(t, { food: 21 }); l.s.built = [{ id: 'b1', what: 'table', name: 'table', left: 3, work: 4, at: l.now, x: 0, z: 0 } as Built]
  goes(l, 0.1); assert(l.needs.stays('Paint the wall')); lines(l); falls(l, 6, 0.4); const all = lines(l), away = all.filter(o => /\btable\b/.test(o)); assert.equal(away.length, 1, all.join('\n')); assert(isOf(all[0]!, 'food', 3)); assert.equal(all[1], away[0])
  assert(!l.needs.stays('Paint the wall')); assert(l.needs.stays('Look into the trap for fish')); assert(!l.needs.stays('Drink at the stream'))
  assert.equal(l.needs.plans(l.now), false); falls(l, 8, 0.1); assert(l.needs.plans(l.now), 'the pain is dull'); l.needs.planCame(l.now); assert.equal(l.needs.plans(l.now), false); falls(l, 6.1, 0.1); assert(l.needs.plans(l.now))
  assert(!l.needs.relieved); l.s.body.food = 70; goes(l, 0.1, { hears: false }); assert(l.needs.relieved); assert(hears(l).some(isEase)); assert(!l.needs.relieved); assert(l.needs.plans(l.now))
  const o = life2(l); o.s.built = []; goes(o, 4); o.s.body.food = 19; goes(o, 4, { hears: false }); assert(!o.needs.tell(o.s, o.now).lines.some(x => /thought/.test(x))); assert(!o.needs.tell(o.s, o.now, 'Get food for the winter').lines.some(x => /thought/.test(x))); assert(o.needs.tell(o.s, o.now, 'Paint the wall').lines.some(x => /your work/.test(x)))
})

test('he sleeps: he hears nothing, and in the morning what is worse begins for him now', t => {
  const l = life(t, { food: 26 }, MORNING + 16 * HOUR); goes(l, 0.2); lines(l)
  const all = sleep(l, 8, { food: 1.25 }); assert(l.needs.quiet); assert(isOf(all[0]!, 'food', 3), all.join('\n')); assert(!SINCE.test(all[0]!)); assert.equal(l.log.length, all.length)
  assert.equal(file(l).open.food!.from, l.now); falls(l, 1.2); assert.match(lines(l).slice(all.length).join(' '), /^((?!yesterday|night|evening).)*$/)
  // The same step as before he slept: he knows since when.
  const o = life2(l); o.s.body.food = 34; o.now += 20 * MINUTE; goes(o, 1.5); const before = o.now; const again = sleep(o, 8, { food: 0.5 }); assert.equal(o.needs.all[0]!.step, 2); assert(o.needs.all[0]!.since < before); assert.equal(again.length, 1)
  // It came and went while he slept: nothing of it was his.
  const p = life2(o); p.s.body.food = 90; goes(p, 7); lines(p); p.events = []; const had = p.needs.episodes.length
  p.s.activity = { kind: 'sleep', start: p.now, until: p.now + 9 * HOUR, bed: true }; p.s.body.warm = 3; goes(p, 3); p.s.body.warm = 80; goes(p, 3); p.s.activity = { kind: 'idle' }; goes(p, 0.1); assert.deepEqual(lines(p), []); assert.deepEqual(p.events, []); assert.equal(p.needs.episodes.length, had)
})

test('sleep ends his tiredness, and he feels it when he wakes up', t => {
  const l = life(t); goes(l, 0.1); l.s.woke = l.now - 18 * HOUR; goes(l, 6.5, { keep: ['toilet', 'clean'] }); assert.equal(l.needs.worst?.key, 'sleep'); assert(l.needs.quiet); lines(l)
  const woke = sleep(l, 8); assert(woke.some(o => FEELS.sleep.eases.includes(o)), woke.join('\n')); assert.match(l.events[0]!, /Sleep ended it$/)
})

test('a gift ends the pain, and nothing that he ate gets the honour', t => {
  const l = life(t, { food: 21 }); goes(l, 0.1); falls(l, 5); eats(l, 'herbs', 1); l.s = give(l.s, 'food', l.now); l.events = []; lines(l); goes(l, 0.1)
  assert(l.s.news.includes(GIFTS.food)); assert(!lines(l).some(isEase), 'the world says it already'); assert.equal(l.events.length, 1); assert.doesNotMatch(l.events[0]!, /ended/); assert.equal(l.needs.episodes[0]!.helped, '')
  const o = life2(l); Object.assign(o.s.body, { food: 4, warm: 9, water: 20 }); o.s.news = []; goes(o, 2); o.s.body.health = 5; o.s = heal(o.s, o.now); goes(o, 0.1); assert(!o.needs.quiet); assert(!lines(o).slice(-3).some(isEase))
})

test('two needs end at the same time: both events come, and the pains let go one after the other', t => {
  const l = life(t, { food: 21, water: 26 }); goes(l, 0.1); goes(l, 3, { fall: FALLS }); lines(l)
  l.s.body.food = l.s.body.water = 90; goes(l, 0.3); assert.deepEqual(l.events.map(e => e.split(' until')[0]).sort(), ['Was hungry', 'Was thirsty'])
  const all = lines(l); assert.equal(all.filter(isEase).length, 2); assert.deepEqual(all, all.filter(isEase)); assert.equal(l.needs.goesOn(l.s, l.now), undefined)
})

test('at the end of his strength the world says it once in its own words, and then his body goes on', t => {
  const l = life(t, { food: 3 }); goes(l, 1); lines(l); l.s.body.food = 0; goes(l, 0.1); assert(!lines(l).some(o => isOf(o, 'food', 4)), 'the world says it now')
  goes(l, 3); const all = lines(l); assert(all.length >= 7, String(all.length)); assert(all.every(o => isOf(o, 'food', 4)))
  goes(l, 24); const day = lines(l); assert(day.length > 20 && day.length < 60, String(day.length)) // dull: once in an hour
})

test('a new start in the middle of a pain changes nothing, a day with another program does', t => {
  const l = life(t, { food: 21 }); goes(l, 0.1); falls(l, 4); const was = l.needs.all, since = was[0]!.since
  const o = life2(l); assert.deepEqual(o.needs.all, was); falls(o, 0.5); assert.equal(o.needs.all[0]!.since, since); assert(o.needs.quiet)
  const p = life2(o); p.now += DAY; goes(p, 8); assert(!lines(p).some(x => SINCE.test(x))); assert.equal(p.needs.all[0]!.guess, true); eats(p, 'fish', 60); goes(p, 0.1); assert.equal(p.events.length, 0)
})

test('the time in which he waits is no pain, and after a long one no line says since when', t => {
  const l = life(t, { food: 21 }); goes(l, 0.1); falls(l, 3); const { pulse, since } = l.needs.all[0]!; lines(l)
  l.now += 20 * MINUTE; l.needs.held(20 * MINUTE); goes(l, 0.1); assert.equal(l.needs.all[0]!.pulse, pulse); assert.equal(l.needs.all[0]!.since, since + 20 * MINUTE); assert(!l.needs.all[0]!.guess)
  l.s.waits = { why: 'money', since: l.now }; for (let i = 0; i < 100; i++) { l.now += STEP; l.needs.held(STEP); assert.equal(l.needs.goesOn(l.s, l.now), undefined) } l.s.waits = null; lines(l)
  goes(l, 5); const all = lines(l); assert(all.length >= 4 && all.length <= 6, String(all.length)); assert(!all.some(o => SINCE.test(o)), all.join('\n')); eats(l, 'fish', 60); goes(l, 0.1); assert.equal(l.events.length, 1)
})

test('the clock was three days ahead and goes back: he is not silent for three days', t => {
  const l = life(t, { food: 9 }); goes(l, 1); const right = l.now; l.now += 3 * DAY; l.needs.held(3 * DAY - 30 * HOUR); goes(l, 2); lines(l)
  l.needs.wentBack(right, l.now - right); l.now = right; goes(l, 2); const all = lines(l); assert(all.length >= 3, String(all.length)); assert(l.needs.all[0]!.at <= l.now && l.needs.all[0]!.since <= l.now)
})

test('he came back from death: his last day and its pain are not in him', t => {
  const l = life(t, { food: 21 }); goes(l, 0.1); falls(l, 3); eats(l, 'fish', 60); goes(l, 0.1); assert.equal(l.needs.episodes.length, 1); l.s.body.food = 5; goes(l, 5)
  l.s.died = { at: l.now, why: 'hunger', grave: [0, 0] }; assert.equal(l.needs.goesOn(l.s, l.now + HOUR), undefined); assert.deepEqual(l.needs.tell(l.s, l.now).lines, [])
  l.now += 2 * HOUR; const o = life2(l); o.s.died = null; o.s.back = [{ at: o.now, of: 'hunger' }]; o.s.body.food = 34; goes(o, 1); assert.equal(o.needs.episodes.length, 0); assert.equal(o.needs.quiet, false); assert(!lines(o).some(x => SINCE.test(x) || /last time|remember|before|forgotten/.test(x))); assert(!o.needs.relieved)
})

test('in the evening he hears one time what he has for tomorrow, but not in pain', t => {
  const l = life(t, {}, MORNING + (EVENING - 7) * HOUR); goes(l, 0.9); assert.deepEqual(lines(l), []); goes(l, 4); assert.deepEqual(lines(l).map(isTomorrow), [true]); goes(l, 24); assert.equal(lines(l).filter(isTomorrow).length, 1)
  l.s.carry = { nuts: { n: 40, old: 0, wet: 0 } }; goes(l, 24); assert(!lines(l).some(isTomorrow)); l.s.carry = {}; l.s.body.food = 15; goes(l, 24); assert(!lines(l).some(isTomorrow))
})

test('in the evening he knows only the food that he last saw, and nothing untrue is said', t => {
  const heap = (n: number, old = 0): Heap => ({ id: 'h5', x: 30, z: 0, has: { nuts: { n, old, wet: 0 } } }), evening = (then: (l: Life) => void) => { const l = life(t, {}, MORNING + (EVENING - 7) * HOUR); Object.assign(l.s, { x: 0, z: 0, heaps: [heap(6)] }); goes(l, 0.5); then(l); goes(l, 4); t.mock.timers.reset(); return lines(l).filter(isTomorrow) }
  const had = evening(() => {}); assert.equal(had.length, 1); assert(!TOMORROW[0]!.says.includes(had[0]!), 'he has some nuts')
  assert.deepEqual(evening(l => { l.s.heaps = [] }), [], 'an animal took them while he was away, and he does not know it'); assert.deepEqual(evening(l => { l.s.heaps = [heap(6, 1)] }), [], 'they went bad')
  const saw = evening(l => { l.s.heaps = []; l.s.x = 30; goes(l, 0.1); l.s.x = 0 }); assert.equal(saw.length, 1); assert(TOMORROW[0]!.says.includes(saw[0]!), 'he was there and saw it')
})

test('the dream reads how his body was', t => {
  const l = life(t, { food: 21 }, MORNING + 5 * HOUR), day = l.now; goes(l, 0.1); falls(l, 3); eats(l, 'herbs', 1); eats(l, 'fish', 60, trap(l, { prev: l.now - 40 * HOUR })); goes(l, 0.1)
  const [a, b] = l.needs.forNight(day, l.now); assert.match(a!, /^You were hungry until it hurt, .*\. Fish from the fish trap ended it\.$/); assert.match(b!, /^You had not looked at your fish trap for some days when the pain began\. Herbs did not fill you then\.$/)
  l.s.body.water = 15; goes(l, 2); l.s.body.food = 33; goes(l, 0.1); l.s.activity = { kind: 'sleep', start: l.now, until: l.now + 8 * HOUR, bed: true }; goes(l, 3)
  const all = l.needs.forNight(day, l.now); assert(all.some(o => o.startsWith('You were thirsty') && o.endsWith(NIGHT_SAYS.still))); assert(all.includes('You were hungry when you fell asleep.')); for (const o of all) assert(mayReachHim(o), o)
  // In the fear of death the lesson is long, and still the dream reads what he had not looked at. The pain is away, and nobody knows yet if it stays away.
  const o = life2(l); o.s.activity = { kind: 'idle' }; Object.assign(o.s.body, { food: 80, water: 80 }); goes(o, 7); const next = o.now; o.s.body.food = 12; goes(o, 1); falls(o, 3); eats(o, 'fish', 25, trap(o, { prev: next - DAY })); goes(o, 0.1); assert.equal(o.needs.step, 2)
  const own = o.needs.forNight(next, o.now); assert(own.some(x => /fear of death came, .*Fish from the fish trap ended it\.$/.test(x)), own.join('\n')); assert(own.includes('You had not looked at your fish trap for about a day when the pain began.'), own.join('\n'))
  assert.deepEqual(l.needs.forNight(l.now + DAY, l.now + DAY).filter(o => /ended/.test(o)), [])
})

test('of each need the last three bad times stay, and the relief has other words on other days', t => {
  const l = life(t, { food: 50 }); goes(l, 0.1)
  for (let i = 0; i < 5; i++) { l.s.body.food = 18; goes(l, 2); eats(l, 'fish', 60); goes(l, 22) }
  assert.equal(l.needs.episodes.length, 3); assert(new Set(lines(l).filter(isEase)).size >= 3); assert.equal(eases('food', dayOf(l.now)), eases('food', dayOf(l.now)))
})
