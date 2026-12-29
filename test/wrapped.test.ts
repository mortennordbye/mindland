import assert from 'node:assert/strict'
import { appendFileSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import type { ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { test } from 'node:test'
import { build } from 'esbuild'
import * as THREE from 'three'
import { Past } from '../src/server/past.ts'
import { outside } from '../src/server/window.ts'
import { scenesOf } from '../src/server/scenes.ts'
import { factsOf, ownOf, Wrapped } from '../src/server/wrapped.ts'
import { World } from '../src/server/world.ts'
import { LAND } from './home.ts'
import { DAY, dayOf, HOUR, MINUTE } from '../src/shared/clock.ts'
import { height } from '../src/shared/land.ts'
import { dayStart, type Mark, type Moment } from '../src/shared/past.ts'
import type { State } from '../src/shared/state.ts'
import { AIM, asFar, bestOf, choose, daysFor, MOST, seasonNo, tell, titleOf, type Best, type Big, type Facts, type Scene, type Step, type Story } from '../src/shared/story.ts'
import { awayNow, newest, signOf } from '../src/web/ready.ts'
import { spoken } from '../src/web/cards.ts'
import { listed, timeAt } from '../src/web/wrapped.ts'

const dir = () => mkdtempSync(join(tmpdir(), 'ai-wrapped-')), D0 = 62000, T0 = dayStart(D0) + 8 * HOUR
type Kept = Moment<{ name: string; state: State; page: null }>
/** A state with these events, and what he does at each time. */
function life(t: { after(f: () => void): void }) {
  t.after(() => {})
  const w = new World(dir()), base = structuredClone(w.state)
  w.stop()
  return (list: { t: number; event?: string; does?: State['activity']; more?: Partial<State> }[]): Kept[] => {
    let s: State = { ...base, land: LAND, born: dayStart(D0) + 6 * HOUR, away: 0, x: LAND.at[0], z: LAND.at[1], events: [], activity: { kind: 'idle' } }
    return list.map(({ t, event, does, more }) => { s = { ...s, ...more, activity: does ?? { kind: 'idle' }, events: event ? [...s.events, { at: t, text: event }] : s.events }; return { t, v: { name: 'Kåre', state: s, page: null } } })
  }
}
const day = (n: number, more: Partial<Facts> = {}): Facts => ({
  v: 5, d: D0 + n, from: dayStart(D0 + n), to: dayStart(D0 + n + 1), day: n + 1, age: n + 0.5, hours: { seen: 24, asleep: 8, rain: 0, wet: 0, snow: 0, hog: 0 }, cold: 9, walked: 500, happy: 60, stands: 3, made: 3, voices: 0,
  far: { m: 40, name: 'the pool' }, did: {}, ate: {}, mended: {}, spots: {}, gone: [], firsts: [], hog: null, step: 'young', big: [], said: [], drew: [], view: null, ...more })
const big = (key: string, k: number, at: number, more: Partial<Big> = {}): Big => ({ key, k, at, from: at - 5000, x: 1, z: 2, ...more })
const text = (s: Story) => JSON.stringify(s)
/** The story of one day as the server tells it: its facts, and its scenes from the record. */
const told = (list: Kept[], marks: Mark[] = [], n = 0): Story => { const f = factsOf(list, marks, dayStart(D0 + n), dayStart(D0 + n + 1))!; return tell({ of: 'day', name: 'Kåre', born: dayStart(D0), days: [f], all: true, tale: scenesOf(list, marks, f.from, f.to, f.big) }) }
const step = (k: number, at: number, more: Partial<Step> = {}): Step => ({ line: `Did ${at}`, big: `He did ${at}.`, theme: 'moss', k, shot: { from: at - 5000, at, x: 1, z: 2 }, ...more })
const long = (s: Story) => s.cards.reduce((n, c) => n + c.seconds, 0), cuts = (s: Story) => s.cards.filter(c => c.scene !== undefined)

test('a day is told by what he did: tries that failed, the first time of a thing, a long walk, a visit', t => {
  const at = (m: number) => T0 + m * MINUTE, tries = [0, 10, 20, 30].map(m => ({ t: at(m), event: 'Tried something. It did not work' })), path: [number, number][] = [[LAND.at[0] - 100, LAND.at[1]], [LAND.at[0], LAND.at[1]]]
  const list = life(t)([{ t: T0 - 5 * MINUTE, does: { kind: 'try', act: 'stack', start: T0 - 5 * MINUTE, until: T0, then: { event: '' } } }, ...tries.flatMap(e => [e, { t: e.t + MINUTE, does: { kind: 'try' as const, act: 'stack' as const, start: e.t + MINUTE, until: e.t + 9 * MINUTE, then: { event: '' } } }]),
    { t: at(50), event: 'Made a sharp stone' }, { t: at(60), does: { kind: 'walk', path, start: at(60), to: 'the pool' } }, { t: at(70), event: 'Walked to the pool' }, { t: at(80), more: { heard: [at(80)] } }, { t: at(82), event: 'Said: "Hello, who is there?"' }, { t: at(90), event: 'Ate handfuls of nuts' }])
  const marks: Mark[] = [{ at: at(50), kind: 'first', text: 'Made a sharp stone, for the first time' }], f = factsOf(list, marks, dayStart(D0), dayStart(D0 + 1))!
  const by = (k: string) => f.big.find(b => b.key === k)
  assert.deepEqual([by('fail')?.n, by('fail')?.of, f.did.fail], [4, 'stack', 4])
  assert.equal(by('first')?.of, 'made a sharp stone'); assert.deepEqual(f.firsts, ['Made a sharp stone'])
  assert.deepEqual([by('far')?.n, by('far')?.of], [100, 'the pool'])
  assert.deepEqual([f.voices, by('visit')?.of], [1, 'Hello, who is there?'])
  assert.deepEqual(f.ate, { nuts: 1 }); assert(Math.abs(f.walked - 100) <= 1, `${f.walked}`)
  // A part of the day knows only this part.
  const late = factsOf(list, marks, at(55), dayStart(D0 + 1))!
  assert.deepEqual([late.did.fail, late.firsts.length, late.voices], [undefined, 0, 1])
  const s = told(list, marks)
  assert.match(text(s), /4 times/); assert.match(text(s), /sharp stone/); assert.equal(s.cards.at(-1)!.kind, 'end')
  assert.deepEqual(told(list, marks), s, 'the same each time')
})

test('a visitor gets no thought, no dream, no letter and no word of another visitor in a story, and the owner gets his best line', async t => {
  const d = dir(), w = new World(d); let now = T0; w.stop()
  const world = { now: () => now, empty: () => ({}) }, past = new Past(d, () => ({ name: 'Kåre', state: w.state, page: null }), v => outside({ ...v, now: 0, cost: null }), world)
  const events = ['Anna said: "SECRET one"', 'Kept a thought', 'Made a fire', 'Found out how to make a SECRET two', 'Said: "It is a warm evening by my fire."', 'Drew a picture: SECRET three', 'Sang a song']
  w.state = { ...w.state, born: dayStart(D0), events: [], feeling: { at: T0, word: 'SECRET four', why: 'SECRET five' }, diary: [{ at: T0, text: 'SECRET six' }], heard: [T0 + MINUTE] }
  for (const text of events) { now += 5 * MINUTE; w.state = { ...w.state, events: [...w.state.events, { at: now, text }] }; past.note() }
  w.state = { ...w.state, wild: { ...w.state.wild, mail: [{ at: now, from: 'SECRET seven', text: 'SECRET eight' }] } }
  now = dayStart(D0 + 1) + HOUR; past.note()
  const own = ownOf([{ at: T0 + HOUR, kind: 'thought', self: ['Hm.', 'I wonder why the water never sleeps.'] }], [{ at: T0 + 12 * HOUR, text: 'I flew over the lake.' }], dayStart(D0), dayStart(D0 + 1))
  const ask = (of: string, mine: boolean) => new Promise<Story | null>(done => { const res = { destroyed: false, headersSent: false, writeHead() { return res }, end(b?: Buffer) { done(b ? JSON.parse(gunzipSync(b).toString()) as Story | null : null) } }; past.answer('wrapped', new URLSearchParams({ of }), res as unknown as ServerResponse, mine, () => [], '', () => own) })
  for (let i = 0; i < 100 && !existsSync(join(d, 'past', 'wrapped.jsonl')); i++) await new Promise(r => setTimeout(r, 30))
  for (const kind of ['day', 'away', 'season', 'year']) {
    const s = await ask(kind, false)
    assert(s, kind); assert.doesNotMatch(text(s), /SECRET|wonder why|flew over/); assert(!s.cards.some(c => c.private))
  }
  assert.match(text((await ask('day', false))!), /warm evening by my fire/)
  const mine = (await ask('day', true))!
  assert.match(text(mine), /I wonder why the water never sleeps/); assert.match(text(mine), /I flew over the lake/)
  assert.equal(mine.cards.filter(c => c.private).length, 2, 'these are marked, so a film leaves them out')
  assert.doesNotMatch(text((await ask('day', false))!), /wonder why/, 'also after the owner asked')
  assert.equal(await ask('nonsense', false), null)
  // The facts on the disk have nothing private either, and a line that a crash cut does no harm.
  const file = join(d, 'past', 'wrapped.jsonl')
  assert.doesNotMatch(readFileSync(file, 'utf8'), /SECRET/)
  appendFileSync(file, '{"v":1,"d":620')
  const again = new Past(d, () => ({ name: 'Kåre', state: w.state, page: null }), v => outside({ ...v, now: 0, cost: null }), world)
  await new Promise(r => setTimeout(r, 300)); void again
})

test('each day is read once: a season comes from the short facts and not from the record of its days', async () => {
  const d = dir(), w = new World(d); w.stop()
  const past = new Past(d, () => ({ name: 'Kåre', state: w.state, page: null }), v => v, { now: () => dayStart(D0 + 12) + HOUR, empty: () => ({}) })
  await new Promise(r => setTimeout(r, 100))
  writeFileSync(join(d, 'past', 'wrapped.jsonl'), Array.from({ length: 12 }, (_, n) => JSON.stringify(day(n, { did: { song: 9 }, walked: 1000 }))).join('\n') + '\n')
  const { Wrapped } = await import('../src/server/wrapped.ts')
  let read = 0
  const x = new Wrapped(join(d, 'past'), { days: () => Array.from({ length: 13 }, (_, n) => D0 + n), today: () => D0 + 12, now: () => dayStart(D0 + 12) + HOUR, name: () => 'Kåre', born: () => dayStart(D0), breaks: () => [{ at: dayStart(D0 + 6), to: dayStart(D0 + 5) }], open: () => { read++; return { list: [], marks: [] } } })
  assert.equal(x.work(), false); const s = x.story('season')!
  assert.equal(read, 0); assert.equal(s.id, 'season-0'); assert.match(text(s), /11 km/, 'the day that was taken back is not in it')
  void past
})

test('the title of a season comes from what he did, and is not the one of the season before', () => {
  const wet = Array.from({ length: 12 }, (_, n) => day(n, { mended: { 'the left half of the roof': 1 }, did: { mended: 1 }, hours: { seen: 24, asleep: 8, rain: 3, wet: 1, snow: 0, hog: 0 } }))
  assert.equal(titleOf('summer', wet), 'The summer of the leaking roof')
  assert.notEqual(titleOf('autumn', wet, wet), 'The autumn of the leaking roof')
  assert.equal(titleOf('winter', [day(0, { did: { end: 1 } })]), 'His last winter')
  assert.match(titleOf('spring', [day(0)]), /small things/)
})

test('a season is told when it is over, and before the first one is over what there is of it', () => {
  const all = Array.from({ length: 30 }, (_, n) => day(n))
  const s = daysFor('season', all)
  assert.deepEqual([s.days.length, seasonNo(s.days[0]!), s.before.length, s.all], [12, 1, 12, true])
  const young = daysFor('season', all.slice(0, 5)); assert.deepEqual([young.days.length, young.all], [5, false])
  assert.equal(daysFor('day', all).days[0]!.day, 30); assert.equal(daysFor('year', []).days.length, 0)
  const story = tell({ of: 'season', name: 'Kåre', born: dayStart(D0), ...s }); assert.equal(story.id, 'season-1')
  // The window knows the same name without asking.
  assert.equal(newest(dayStart(D0 + 30) + HOUR, { born: dayStart(D0) + 6 * HOUR }).season, 'season-1'); assert.equal(newest(dayStart(D0 + 30) + HOUR, { born: dayStart(D0) + 6 * HOUR }).day, 'day-30')
  assert.deepEqual(newest(T0, { born: T0 }), {})
})
test('the time away goes on until its story was opened, also after a reload and a short look', () => {
  const left = T0, back = left + 14 * 3_600_000, away = awayNow(undefined, left, back)!
  assert.deepEqual(away, { from: left, to: back }); assert.equal(awayNow(undefined, 0, back), undefined, 'a first visit is no return'); assert.equal(awayNow(undefined, back - 60_000, back), undefined)
  assert.equal(awayNow(away, back + 60_000, back + 90_000), away, 'a reload')
  assert.deepEqual(awayNow(away, back + 120_000, back + 9e6), { from: left, to: back + 9e6 }, 'a short look, and away again: it counts from the first time')
  assert.equal(signOf(away, 'spring', true), 'since you left'); assert.equal(signOf(undefined, 'spring', true), 'his spring'); assert.equal(signOf(undefined, undefined, true), 'new'); assert.equal(signOf(undefined, undefined, false), '')
  assert.equal(signOf({ from: left, to: left + 2 * 3_600_000 }, 'spring', true), 'his spring', 'less than a day of his is no long time')
})

test('a comparison with the time before only comes when both have a record of about the same length', () => {
  const now = Array.from({ length: 12 }, (_, n) => day(n + 12, { did: { song: 5 } })), was = Array.from({ length: 12 }, (_, n) => day(n, { did: { song: 1 } })), say = (before: Facts[]) => text(tell({ of: 'season', name: 'Kåre', born: dayStart(D0), days: now, before, all: true }))
  assert.match(say(was), /60, was 12/); assert.doesNotMatch(say(was.slice(0, 6)), /, was /)
})

test('a quiet day is short and says so, and nothing in it is made up', () => {
  const s = tell({ of: 'day', name: 'Kåre', born: dayStart(D0), days: [day(3, { did: { rest: 4, drank: 2 }, walked: 30 })], all: true })
  assert(s.quiet); assert(s.cards.length <= 4 && s.cards.reduce((n, c) => n + c.seconds, 0) < 30)
  assert.match(text(s), /rest 4 times, drank water twice and walked 30 m/)
  assert.doesNotMatch(text(s), /undefined|NaN|0 times/)
})

test('his last day is told without jokes', t => {
  const f = day(9, { did: { end: 1, rest: 1 }, big: [big('end', 100, dayStart(D0 + 9) + HOUR, { of: 'died of old age' }), big('nofish', 50, dayStart(D0 + 9), { n: 5 })] })
  const s = tell({ of: 'day', name: 'Kåre', born: dayStart(D0), days: [f], all: true, tale: scenesOf(life(t)([{ t: f.from }]), [], f.from, f.to, f.big) })
  assert.equal(s.title, 'His last day'); assert.equal(s.theme, 'night'); assert.match(text(s), /Here his life ended. He died of old age/)
  assert.doesNotMatch(text(s), /Not every day|That is about/)
})

test('the best moments are not all of one kind and not all from the first day', () => {
  const all = [0, 1, 2, 3].map(n => big('first', 70 - n, T0 + n * HOUR)).concat(big('hog', 37, T0 + 5 * HOUR), big('rainbow', 48, T0 + 9 * DAY), big('song', 5, T0 + 8 * DAY)), out = bestOf(all, 3, 24)
  assert.equal(new Set(out.map(b => b.key)).size, 3); assert.deepEqual(out.map(b => b.at), out.map(b => b.at).toSorted((a, b) => a - b))
})

/** What he builds, one part each hour. */
const houseOf = (site: string, from: number, first: boolean) => (['post', 'post', 'post', 'post', 'beams', 'roof', 'roof', 'wall', 'wall', 'wall', 'wall', 'door'] as const).map((what, i, all) => {
  const side = what === 'roof' ? ['left', 'right'][i - 5]! : what === 'wall' ? ['back', 'left', 'right', 'front'][i - 7]! : '', at = from + i * HOUR
  const b = { id: `${site}-${i}`, what, name: what, site, side, x: LAND.at[0] + 4, z: LAND.at[1], turn: 0, craft: 1, at, mix: {}, work: 2, left: 0, wear: 0 } as unknown as State['built'][number]
  const event = `Built the ${what === 'beams' ? 'beams on the posts' : what === 'roof' ? `${side} half of the roof` : what === 'wall' ? `${side} wall` : what}`
  return { t: at, event, b, ...(first && all.indexOf(what) === i && { mark: { at, kind: 'made', text: `${event}, for the first time` } as Mark }) }
})
test('a new house is in the story of the time away, and so is a second one, as long as it stands', t => {
  const one = houseOf('s1', dayStart(D0) + 6 * HOUR, true), two = houseOf('s2', dayStart(D0 + 2) + 6 * HOUR, false)
  let built: State['built'] = []
  const list = life(t)([...one, ...two].map(({ t, event, b }) => ({ t, event, more: { built: built = [...built, b] } }))), marks = one.flatMap(p => p.mark ?? []), loud: Big[] = [0, 1, 2, 3, 4, 5].map(n => big('first', 72, T0 + n * 5 * HOUR, { of: `made a new thing ${n}` }))
  const a = factsOf(list, marks, dayStart(D0), dayStart(D0 + 1))!, b = factsOf(list, [], dayStart(D0 + 2), dayStart(D0 + 3))!, door = one.at(-1)!.t, last = two.at(-1)!.t
  assert.deepEqual([a.big[0]!.of, a.big[0]!.k, a.there], ['built the door of his house', 84, ['s1']], 'a first time gets the points of a home too, and the newest part comes first')
  assert.deepEqual([b.big[0]!.of, b.there], ['the door of his house', ['s1', 's2']])
  const shots = (days: Facts[]) => tell({ of: 'away', since: true, name: 'Kåre', born: dayStart(D0), days, all: true }).cards.flatMap(c => (c.scene !== undefined ? [c.shot!.at] : []))
  const loudly = (f: Facts, n = 0): Facts => ({ ...f, best: [...f.best!, ...loud.map(b => ({ ...step(72, b.at + n * DAY) }))].sort((p, q) => p.shot.at - q.shot.at) })
  assert(shots([a]).includes(door)); assert(shots([loudly(a), day(1)]).includes(door), 'whatever else was new')
  assert(shots([loudly(a), day(1), loudly(b, 2)]).includes(last), 'and the second one')
  assert.match(text(told(list, [], 2)), /door of his house/)
})
test('first times of other kinds do not push each other out, and of two as good the newest is told', () => {
  const at = (n: number) => T0 + n * 5 * HOUR, all = [big('first', 70, at(0), { of: 'built the bench' }), big('first', 70, at(1), { of: 'built the table' }), big('first', 66, at(2), { of: 'made a rope' }), big('first', 48, at(3), { of: 'saw a squirrel' })]
  assert.deepEqual(bestOf(all, 3).map(b => b.of), ['built the table', 'made a rope', 'saw a squirrel']); assert.deepEqual(bestOf(all.slice(0, 2), 1).map(b => b.of), ['built the table'])
  const part = (n: number, of: string) => big('first', 84, at(n), { of: `built the ${of} of his house`, thing: 's1', size: 12 }), door = part(2, 'door')
  assert.deepEqual(bestOf([part(0, 'post'), part(1, 'back wall'), door, big('first', 70, at(5), { of: 'built the fish trap', thing: 'b9', size: 0.4 }), big('rain', 31, at(6))], 3, 24, door).map(b => b.of), ['built the door of his house', 'built the fish trap', undefined], 'one home is not all of the story')
})

test('a comparison of a way is a true one', () => {
  for (const m of [5, 300, 900, 4000, 21_000, 93_000, 400_000]) { const n = /about (\d+) (.*)\.$/.exec(asFar(m)); if (!n) { assert(m < 25); continue } const one = { buses: 12, football: 105, Eiffel: 330, laps: 400, Golden: 2737, Mount: 8849, marathons: 42_195 }[n[2]!.split(' ')[0]!]!; assert(Math.abs(Number(n[1]) * one - m) <= one / 2, `${m}: ${n[0]}`) }
})

test('what took long goes by fast, and its end does not', () => {
  const s = { from: T0, at: T0 + HOUR, x: 0, z: 0 }, a = timeAt(s, 0, 8), b = timeAt(s, 7.9, 8)
  assert.deepEqual([a.now, b.rate], [T0, 1]); assert(a.rate > 50 && b.now > s.at && b.now < s.at + 2000)
  let last = 0; for (let k = 0; k <= 8; k += 0.1) { const { now } = timeAt(s, k, 8); assert(now >= last); last = now }
  assert.equal(timeAt({ ...s, from: s.at - 3000 }, 4, 8).rate, 1)
})

test('the program of Wrapped brings no land of its own, and the list of moments knows nothing of drawing', async () => {
  const files = async (f: string) => Object.keys((await build({ entryPoints: [f], bundle: true, write: false, metafile: true, format: 'esm', platform: 'neutral', logLevel: 'silent' })).metafile.inputs)
  assert.deepEqual((await files('src/web/wrapped.ts')).filter(f => /known\.ts|seen\.ts|pieces\.ts|stage\.ts|three/.test(f)), [])
  assert.deepEqual((await files('src/shared/story.ts')).filter(f => /web|server/.test(f)), [])
  assert.equal(spoken({ kind: 'number', theme: 'dawn', seconds: 1, top: 'He walked', big: '2 km', small: 'Far.', rows: [{ name: 'Roots', n: 'twice' }] }), 'He walked. 2 km. Far. Roots: twice')
  assert.equal(dayOf(dayStart(D0)), D0)
})

test('each day, season and year that is over can be seen again, by its number', async () => {
  const days = [0, 1, 2, 12, 13].map(n => day(n)), nos = (l: Facts[]) => l.map(f => f.day)
  assert.deepEqual(nos(daysFor('day', days, 2).days), [2]); assert.deepEqual(daysFor('day', days, 9).days, [])
  const one = daysFor('season', days, 0), two = daysFor('season', days, 1)
  assert.deepEqual([nos(one.days), one.all, nos(two.days), nos(two.before), two.all], [[1, 2, 3], true, [13, 14], [1, 2, 3], false])
  const folder = dir(); writeFileSync(join(folder, 'wrapped.jsonl'), days.map(d => JSON.stringify(d)).join('\n') + '\n')
  const w = new Wrapped(folder, { days: () => [], today: () => D0 + 14, now: () => dayStart(D0 + 14) + HOUR, open: () => ({ list: [], marks: [] }), name: () => 'Kåre', born: () => dayStart(D0), breaks: () => [] }), ask = (q: string) => w.asked(new URLSearchParams(q))
  assert.deepEqual([ask('of=day')!.which, ask('of=day')!.others, ask('of=day')!.now], [14, [1, 2, 3, 13, 14], undefined], 'nothing of today is written down yet')
  assert.deepEqual([ask('of=day&n=2')!.which, ask('of=day&n=2')!.when, ask('of=season&n=0')!.which], [2, 'Day 2', 0])
  assert.equal(ask('of=day&n=5'), null); assert.equal(ask('of=day&n=x'), null)
})

test('a day tells what he tried in vain, with the things that one could see, and never with his own words', t => {
  const w = new World(dir()); t.after(() => w.stop()); w.state.items = [{ id: 'cone', name: 'pine cone', x: w.state.x, z: w.state.z }]
  const aim = (action: string, things: string[], more = {}) => { w.state.activity = { kind: 'idle' }; w.making.tries.attempt({ action, things, ...more }); const a = w.state.activity as State['activity']; return a.kind === 'try' ? a.then.event : '' }
  w.state.carry = { stone: { n: 1, at: 0 } } as unknown as State['carry']
  assert.equal(aim('hit', ['1 stone'], { on: 'pine cone', idea: 'a secret for Ola' }), 'Tried to hit the pine cone. It did not work')
  assert.equal(aim('hit', ['1 stone'], { on: 'the thing that my friend told me about' }), 'Tried to hit with the stone. It did not work')
  const at = (m: number) => T0 + m * MINUTE, e = 'Tried to hit the pine cone. It did not work', list = life(t)([{ t: T0 }, ...[5, 15, 25].map(m => ({ t: at(m), event: e })), { t: at(35), event: 'Tried something. It did not work' }])
  const f = factsOf(list, [], dayStart(D0), dayStart(D0 + 1))!
  assert.deepEqual([f.did.fail, f.tried], [4, { 'hit the pine cone': 3 }])
  const s = told(list)
  assert.deepEqual(cuts(s).map(c => c.big), ['He tried to hit the pine cone 3 times. It did not work.', 'He tried something. It did not work.'])
  assert.equal(s.things!.length, 4, 'and each one is in the full list')
})

// ---- the whole day in scenes

test('each thing of a day that one could see is in the full list exactly once, and nothing else of him', t => {
  const at = (m: number) => T0 + m * MINUTE, seen = ['Walked to the poles', 'Gathered 3 poles', 'Gathered 3 sticks', 'Put sticks in the basket', 'Gathered 3 sticks', 'Put sticks in the basket', 'Tried to make a fire', 'Made a fire', 'Cooked fish over the fire', 'Ate cooked fish', 'Said: "Hello, dog. The fire is warm."', 'Saw the dog near the fire', 'Drew a picture', 'Washed', 'Juggled three stones', 'Walked to the lake']
  const list = life(t)(seen.map((event, i) => ({ t: at(i * 12), event }))), s = told(list)
  assert.equal(s.things!.length, seen.length); assert.deepEqual(s.things!.map(o => o.at), seen.map((_, i) => at(i * 12)))
  assert(s.things!.every(o => s.scenes![o.scene]), 'each one has a scene')
  const lines = cuts(s).map(c => c.line)
  assert(!lines.some(l => l?.startsWith('Walked')), 'a walk alone is no step'); assert.equal(lines.filter(l => l === 'Fetched sticks twice').length, 1, 'what he did again is one step')
  assert(cuts(s).some(c => c.kind === 'drawing'), 'and what he drew is shown')
  const fire = s.scenes!.findIndex(c => /^Fire/.test(c.name)); assert.deepEqual(cuts(s).filter(c => c.scene === fire && / burn/.test(c.big)).map(c => c.big), ['He tried to make a fire. It did not burn.', 'Then it burned.'])
})
test('a kind of event that nobody knew is told in its own words, without new code', t => {
  const s = told(life(t)([{ t: T0, event: 'Juggled three stones' }, { t: T0 + 5 * HOUR, event: 'The moon stone rang' }]))
  assert.deepEqual(s.scenes!.map(c => c.name), ['Juggled three stones', 'The moon stone rang']); assert.deepEqual(cuts(s).map(c => c.big), ['He juggled three stones.', 'The moon stone rang.'])
})
test('his house is one scene with the words to the dog in it, and only so many posts stand as the state says', t => {
  const posts = [1, 2, 3].map(n => ({ id: `p${n}`, what: 'post', name: 'post', site: 's1', side: ['', 'front left', 'front right', 'back left'][n], x: LAND.at[0] + 4, z: LAND.at[1], turn: 0, craft: 1, at: T0 + n * HOUR, mix: {}, work: 2, left: 0, wear: 0 })) as unknown as State['built']
  const list = life(t)([{ t: T0, event: 'Gathered 3 poles' }, { t: T0 + HOUR, event: 'Built the post', more: { built: posts.slice(0, 1) } }, { t: T0 + 1.5 * HOUR, event: 'Said: "Hello, dog. I am working here."' }, { t: T0 + 2 * HOUR, event: 'Built the post', more: { built: posts.slice(0, 2) } }, { t: T0 + 3 * HOUR, event: 'Built the post', more: { built: posts.slice(1) } }]), s = told(list)
  assert.deepEqual(s.scenes!.map(c => c.name), ['Three posts for his house'])
  assert.deepEqual(cuts(s).filter(c => c.shot?.built).map(c => c.big), ['The first post of his house stands.', 'Now two posts of his house stand.', 'Now two posts of his house stand.'], 'one was gone meanwhile')
})
test('a day is about two minutes and never more than three, and big things and first times come before dull ones', t => {
  const list = life(t)(Array.from({ length: 140 }, (_, i) => ({ t: T0 - 4 * HOUR + i * 6 * MINUTE, event: i % 7 === 0 ? `Made a new thing ${i}` : i % 3 ? `Gathered ${i} odd stones ${i}` : `Said: "I am here for the ${i} time, and I like it."` }))), s = told(list)
  assert.equal(s.things!.filter(o => /^(Made|Fetched|")/.test(o.line)).length, 140); assert(s.scenes!.length <= 13); assert(long(s) <= MOST && long(s) > 100, `${long(s)}`)
  const many: Step[][] = [Array.from({ length: 60 }, (_, i) => step(50 + (i % 9), T0 + i * MINUTE, { sure: true })), [step(3, T0 + DAY / 2)]], on = choose(many, 20)
  assert(on.has(many[1]![0]!), 'each scene has a cut'); assert(20 + 4.5 * on.size <= MOST); assert(20 + 4.5 * on.size > AIM, 'what is big does not stop at two minutes')
  assert(20 + 4.5 * choose([Array.from({ length: 60 }, (_, i) => step(30, T0 + i * MINUTE))], 20).size <= AIM)
})
test('while away: the best scenes of each day in order, each day with its number, in three minutes at most', () => {
  const best = (n: number): Best[] => Array.from({ length: 10 }, (_, i) => step(30 + i, dayStart(D0 + n) + (i + 1) * HOUR, { line: `Scene ${i}` })), say = (n: number) => tell({ of: 'away', since: true, name: 'Kåre', born: dayStart(D0), days: Array.from({ length: n }, (_, i) => day(i, { best: best(i) })), all: true })
  const s = say(3); assert.deepEqual(s.scenes!.map(c => [c.name, c.day]), [['Day 1', 1], ['Day 2', 2], ['Day 3', 3]]); assert.equal(new Set(cuts(s).map(c => c.scene)).size, 3)
  assert.deepEqual(cuts(s).map(c => c.shot!.at), cuts(s).map(c => c.shot!.at).toSorted((a, b) => a - b)); assert(long(s) <= MOST)
  const much = say(48); assert(long(much) <= MOST, `${long(much)}`); assert.equal(much.scenes!.length, 48, 'also a day without a cut has its button')
})
test('today so far can be asked for, is made fresh each time, and is no day that is over', t => {
  const list = life(t)([{ t: dayStart(D0) + 6 * HOUR, event: 'Ate roots' }, { t: dayStart(D0 + 1) + HOUR, event: 'Made a fire' }]), second = dayStart(D0 + 1), later = life(t)([{ t: second + HOUR, event: 'Made a fire' }, { t: second + 3 * HOUR, event: 'Cooked fish over the fire' }])
  let now = second + 2 * HOUR, today = later.slice(0, 1)
  const w = new Wrapped(dir(), { days: () => [D0, D0 + 1], today: () => D0 + 1, now: () => now, open: d => ({ list: d === D0 ? list.slice(0, 1) : today, marks: [] }), name: () => 'Kåre', born: () => dayStart(D0), breaks: () => [] }), ask = (q: string) => w.asked(new URLSearchParams(q))!
  const fires = (s: Story) => s.things!.filter(o => /fire$/.test(o.line)).length
  assert(w.work()); assert(!w.work())
  assert.deepEqual([ask('of=day').which, ask('of=day').id, ask('of=day').others, ask('of=day').now], [1, 'day-1', [1, 2], 2], 'the last whole day comes first')
  const s = ask('of=day&n=2'); assert.deepEqual([s.id, s.which, s.title, fires(s)], ['day-2-part', 2, 'Today so far', 1])
  now += 2 * HOUR; today = later; assert.equal(fires(ask('of=day&n=2')), 2)
  now = second + MINUTE; assert.equal(ask('of=day').now, undefined, 'a day that has just begun has no story yet')
  const f = [day(0)]; assert.equal(tell({ of: 'day', name: 'Kåre', born: dayStart(D0), days: f, all: false }).title, 'Today so far')
})
test('what a visitor said is in no scene, only that somebody spoke and what he answered', t => {
  const s = told(life(t)([{ t: T0, more: { heard: [T0] } }, { t: T0 + MINUTE, event: 'Said: "Hello, Anna. I am well."' }, { t: T0 + 5 * HOUR, more: { heard: [T0, T0 + 5 * HOUR] } }]))
  assert.deepEqual(s.scenes!.map(c => c.name), ['Somebody spoke to him', 'Somebody spoke to him']); assert.deepEqual(cuts(s).map(c => c.big), ['"Hello, Anna. I am well."', 'Somebody spoke to him.'])
})

test('nearly the same greeting is told once a day, and all of them stand in the full list', t => {
  const says = ['Good morning, dog. Stay as near as you like.', 'Hello, dog. Stay near me if you like.', 'I found red berries behind the hill, dog.', 'Hello, dog. You may stay as near as you like.'], s = told(life(t)(says.map((w, i) => ({ t: T0 + 2 * i * HOUR, event: `Said: "${w}"` }))))
  assert.deepEqual(cuts(s).map(c => c.big).filter(b => b.startsWith('"')), [`"${says[0]}"`, `"${says[2]}"`]); assert.deepEqual(s.things!.map(o => o.line).filter(l => l.startsWith('"')), says.map(w => `"${w}"`))
})
test('a scene is named after a thing that it shows: with breakfast he eats, also when a fire did not burn before it', t => {
  const list = life(t)([{ t: T0 - 3 * HOUR, event: 'Cooked fish over the fire' }, { t: T0 - 2.9 * HOUR, event: 'Tried to make a fire' }, { t: T0 - 2.8 * HOUR, event: 'Ate 1 cooked fish' }]), [scene] = scenesOf(list, [], T0 - 2.95 * HOUR, T0 + HOUR, []).scenes
  assert.equal(scene!.name, 'Cooked fish for breakfast'); assert.equal([...scene!.steps].sort((a, b) => b.k - a.k)[0]!.big, 'He ate 1 cooked fish.')
})
test('a card knows the part of his home on which he works', t => {
  const beams = { id: 'b', what: 'beams', name: 'beams', site: 's1', x: LAND.at[0] + 4, z: LAND.at[1], turn: 0, craft: 1, at: T0, mix: {}, work: 20, left: 3, wear: 0 } as unknown as State['built'][0], wall = { ...beams, id: 'w', what: 'wall', name: 'wall', side: 'back', left: 0, at: T0 + 2 * HOUR } as State['built'][0]
  const s = told(life(t)([{ t: T0 - HOUR, does: { kind: 'work', id: 'b', start: T0 - HOUR, until: T0 } as State['activity'], more: { built: [beams] } }, { t: T0, event: 'Worked on the beams' }, { t: T0 + HOUR, does: { kind: 'work', id: 'w', start: T0 + HOUR, until: T0 + 2 * HOUR } as State['activity'], more: { built: [beams, wall] } }, { t: T0 + 2 * HOUR, event: 'Built the wall' }])), shots = cuts(s).map(c => c.shot!), near = (dz: number) => [LAND.at[0] + 4, LAND.at[1] + dz].map(n => Math.round(n * 10) / 10)
  assert.deepEqual(shots.map(o => [o.built, o.see, o.up]), [[true, near(0), 1.75], [true, near(-1.7), 0.8]])
})
test('that he saw an animal of which nothing is there any more is no scene', t => {
  const s = told(life(t)([{ t: T0, event: 'Gathered 3 poles' }, { t: T0 + HOUR, event: 'Saw the magpie near the hill' }]))
  assert(!cuts(s).some(c => /magpie/.test(c.big))); assert(s.things!.some(o => /magpie/.test(o.line)))
})
test('that he changed a thing for the first time is no card of a season', t => {
  const f = factsOf(life(t)([{ t: T0, event: 'Changed the long hook' }, { t: T0 + HOUR, event: 'Made a fire' }]), [{ at: T0, kind: 'first', text: 'Changed the long hook, for the first time' }, { at: T0 + HOUR, kind: 'first', text: 'Made a fire, for the first time' }], dayStart(D0), dayStart(D0 + 1))!
  assert.deepEqual(f.big.filter(b => b.key === 'first').map(b => b.of), ['made a fire'])
})
test('the camera shows an animal also when he sits in his shelter, and says when it cannot be shown', async t => {
  const { openStage } = await import('../src/web/stage.ts'), stage = openStage({ renderer: {}, land: {}, garden: {}, pieces: { ready: () => Promise.resolve() }, reach: 100 } as never), { openSide } = await import('../src/web/fly.ts')
  const v = life(t)([{ t: T0 }])[0]!.v, [x, z] = LAND.at, open = openSide({ x, z, turn: 0 }, [4]).side, home = (what: string) => ({ id: what, what, name: what, site: 's1', x, z, turn: open, craft: 1, at: 0, mix: {}, work: 2, left: 0, wear: 0 })
  v.state = { ...v.state, built: [home('frame'), home('cover')] as unknown as State['built'] }
  const shot = (more: object) => stage.aim({ from: T0, at: T0, x, z, ...more }, v as never, 1.4), to = (d: number) => [x + Math.sin(open + 0.6) * d, z + Math.cos(open + 0.6) * d]
  assert.equal(await shot({ see: to(4), size: 0.25 }), true); assert.equal(await shot({ see: to(4), size: 0.02 }), false); assert.equal(await shot({}), true)
})

test('after a bare greeting other words to an animal are told, and a second bare one is not', t => {
  const says = ['Good morning, dog.', 'I have dug up fat roots by the river, dog.', 'Hello, dog.', 'Hedgehog, the rain comes. Sleep under my roof.'], s = told(life(t)(says.map((w, i) => ({ t: T0 + 2 * i * HOUR, event: `Said: "${w}"` }))))
  assert.deepEqual(cuts(s).map(c => c.big).filter(b => b.startsWith('"')), [0, 1, 3].map(i => `"${says[i]}"`))
})
test('a scene that lost its only card is not in the list, and a day of the time away is', () => {
  const cards = [{ scene: 0, line: 'He ate' }, { scene: 2, line: 'He slept' }, { scene: 1 }]
  assert.deepEqual([{}, {}, {}, { day: 4 }].map((c, i) => listed(c, i, cards)), [true, false, true, true])
})
test('the camera takes the best spot that shows the animal, with both in the picture, and his words never go out', async t => {
  const { openStage } = await import('../src/web/stage.ts'), stage = openStage({ renderer: { setPixelRatio() {}, setSize() {}, shadowMap: {}, render(_: unknown, c: THREE.PerspectiveCamera) { cam = c.clone() } }, land: { ground: { take() {} }, update() {} }, garden: { made: { page() {} } }, pieces: { ready: () => Promise.resolve() }, reach: 100 } as never)
  let cam!: THREE.PerspectiveCamera, seen = 0, gone = 0
  const v = life(t)([{ t: T0 }])[0]!.v, on = (x: number, y: number, z: number) => Math.abs(new THREE.Vector3(x, y, z).project(cam).x)
  for (let i = 0; i < 60; i++) for (const wide of [1.27, 0.46]) {
    const [x, z] = [LAND.at[0] + 9 * Math.sin(i * 1.9) * (i % 5), LAND.at[1] + 9 * Math.cos(i * 1.9) * (i % 5)], d = 2.2 + (i % 4) * 1.5, see = [x + Math.sin(i) * d, z + Math.cos(i) * d] as [number, number], state = { ...v.state, x, z }, shot = { from: T0, at: T0, x, z, see, size: 0.35 }
    const shown = await stage.aim(shot, { ...v, state } as never, wide)
    if (shown) { seen++; stage.draw({ ...v, state } as never, T0, 0.02, 4, { w: 900 * wide, h: 900, sharp: 1 }); assert(on(x, height(x, z) + 0.5, z) < 1 && on(see[0], height(...see) + 0.2, see[1]) < 1, `out of the picture at ${i} ${wide}`) } else gone++
    assert.equal(await stage.aim({ ...shot, said: true }, { ...v, state } as never, wide), true)
  }
  assert(gone < 55, `${gone} of ${seen + gone} go out`) // 68 when only the cheapest spot was asked
})

test('he goes to bed when his night begins, and not at a nap in the evening', t => {
  const at = (h: number) => dayStart(D0) + h * HOUR, sleep = (from: number, to: number, nap = false): State['activity'] => ({ kind: 'sleep', start: at(from), until: at(to), bed: true, ...(nap && { short: 2 }) }), kept = life(t), day = [{ t: at(15), event: 'Built the wall' }, { t: at(18.1), event: 'Ate roots' }]
  const beds = (more: Parameters<typeof kept>[0]) => { const k = kept([...day, ...more]), f = factsOf(k, [], at(0), at(24))!; return (JSON.stringify(scenesOf(k, [], f.from, f.to, f.big)).match(/[^"]*to bed/gi) ?? []).join() }
  assert.match(beds([{ t: at(18.3), event: 'Went to sleep in the bed', does: sleep(18.3, 29) }]), /Roots, and to bed/)
  const nap = [{ t: at(18.3), event: 'Went to sleep in the bed', does: sleep(18.3, 19.1, true) }, { t: at(19.1), event: 'Woke up' }]
  assert.equal(beds(nap), ''); assert.match(beds([...nap, { t: at(20.8), event: 'Ate nuts' }, { t: at(21.1), event: 'Went to sleep in the bed', does: sleep(21.1, 29) }]), /Nuts, and to bed/)
})
