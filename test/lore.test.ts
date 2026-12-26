/** What he knows of places: only what he saw or took himself, in words that stay true, and a season that agrees with the land on each day of the year. */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, test, type TestContext } from 'node:test'
import { LAND, NATURE, SOURCES } from './home.ts'
import { blocked } from '../src/shared/land.ts'
import { quiet } from './quick.ts'
import { live } from '../tools/grow-lives.ts'
import { save, waits } from '../src/server/keep.ts'
import { Lore } from '../src/server/lore.ts'
import type { Body } from '../src/server/making.ts'
import { isFact, MOST_WORDS, Said } from '../src/server/said.ts'
import type { Learns } from '../src/server/learns.ts'
import type { Sprout } from '../src/server/sprout.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { plainOf } from '../src/shared/craft.ts'
import { setGrow } from '../src/shared/grow.ts'
import { allNotNow, keepSpot, MOST_KINDS, MOST_SPOTS, notNow, ONE_SPOT, seasonSays, spotSays, wasThere, whereWords, type Spot } from '../src/shared/lore.ts'
import { amountAt, inSeason, KINDS, MATERIALS, sourcesNear, take, type Material, type Source } from '../src/shared/nature.ts'
import { seasonOf, YEAR } from '../src/shared/seasons.ts'
import { allSeen, type Known, type Seen } from '../src/shared/seen.ts'
import type { State } from '../src/shared/state.ts'
import { markWaits, Wishes } from '../src/server/wishes.ts'

const YEAR_0 = Date.UTC(2026, 10, 2, 1), MIDNIGHT = YEAR_0 + until(0, YEAR_0), T0 = MIDNIGHT + 10 * HOUR, [X, Z] = LAND.at
const newDir = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-lore-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
afterEach(() => setGrow([]))
const nobody: Seen = { places: {}, things: {}, own: [], news: [] }
/** Only what the part reads. day: the day of the year at T0. */
const state = (more: Partial<State> = {}, day = 20) => ({ x: X, z: Z, born: MIDNIGHT - day * DAY, carry: {}, heaps: [], taken: {}, seen: nobody, ...more }) as unknown as State
const lore = (dir: string) => new Lore({ dir, body: {} as Body })
const of = (what: Material) => SOURCES.filter(o => o.what === what)
/** The first one, and the next one that is another spot. */
const two = (what: Material): [Source, Source] => { const [a, ...more] = of(what), b = more.find(o => Math.hypot(o.at[0] - a!.at[0], o.at[1] - a!.at[1]) > 2 * ONE_SPOT); assert(a && b, what); return [a, b] }
/** He sees it, and takes so many of it. */
const takes = (s: State, o: Source, many: number, now: number) => { s.taken = take(o.id, many, s.taken, now, s).taken; s.seen = { ...s.seen, things: { ...s.seen.things, [o.id]: amountAt(o, s.taken, now, s) } } }
const known = (what: Known['what'], [x, z]: readonly [number, number], name?: string): Known => ({ at: 0, what, spot: [x, z], stand: [x, z], ...(name && { name }) })
const place = (name: string) => { const p = NATURE.find(p => p.name === name); assert(p, name); return p }

test('for each day of the year: what the season does not give is just what the land does not give', () => {
  const text = `Find ${MATERIALS.map(k => KINDS[k].many).join(' and ')}`, never = new Set<Material>(), round = sourcesNear(LAND.at, 200)
  for (let day = 0.02; day < YEAR; day += 0.25) {
    const s = state({}, 0), now = MIDNIGHT + day * DAY, all = allNotNow(text, s, now)
    assert.deepEqual([...all].sort(), MATERIALS.filter(k => inSeason(k, now, s) === 0).sort(), `day ${day}`)
    for (const k of all) {
      never.add(k)
      assert.equal(round.filter(o => o.what === k).reduce((n, o) => n + amountAt(o, {}, now, s), 0), 0, `${k} on day ${day}`)
      const says = seasonSays([k], s, now), later = Array.from({ length: Math.ceil(YEAR - day) }, (_, i) => Math.min(day + i, YEAR - 0.01)).some(d => inSeason(k, MIDNIGHT + d * DAY, s) > 0.6)
      assert(isFact(says), says); assert(says.startsWith(`It is ${seasonOf(now, s)}, and `), says)
      if (/ yet/.test(says)) assert(later, `${says} Day ${day}`)
      else assert.equal(seasonOf(now, s) === 'winter' || k === 'berries', true, `${says} Day ${day}`)
    }
    for (const k of MATERIALS) assert.equal(notNow(`Gather ${KINDS[k].many}.`, s, now), inSeason(k, now, s) ? undefined : k, `${k} on day ${day}`)
  }
  assert.deepEqual([...never].sort(), ['berries', 'fruit', 'herbs', 'mushrooms', 'nuts', 'roots', 'seeds'])
})

test('a step names a stuff only when it means the stuff', () => {
  const spring = state({}, 2), winter = state({}, 41), first = (t: string, s = spring) => notNow(t, s, T0)
  assert.equal(first('Look for nuts and berries under the trees'), 'nuts'); assert.equal(first('Pick a berry, then a nut'), 'berries'); assert.equal(first('Take one root', winter), 'roots')
  for (const t of ['Walk to the berry bushes', 'Eat the dried berries', 'Bind the poles', 'Go to the great tree']) assert.equal(first(t), undefined, t)
  for (const t of ['Sit on the tree roots', 'Sleep by the root of the great tree']) assert.equal(first(t, winter), undefined, t)
})

test('the step fact: both kinds in one, none for what he has, and one key for one step', t => {
  const l = lore(newDir(t)), s = state({}, 2), f = l.step('Gather nuts and berries', s, T0)!
  assert.equal(f.text, 'It is spring, and no nuts hang on the trees yet. No berries hang on the bushes yet.'); assert(isFact(f.text)); assert.equal(f.again, undefined)
  assert.equal(l.step('Gather nuts and berries', s, T0 + HOUR)!.key, f.key); assert.notEqual(l.step('Dry the nuts', s, T0)!.key, f.key)
  assert.equal(l.step('Dry the nuts', state({ carry: { nuts: { n: 2, old: 0, wet: 0 } } } as never, 2), T0), undefined)
  assert.equal(l.step('Gather reeds', s, T0), undefined); assert.equal(l.step('Gather nuts', state({}, 28), T0), undefined)
})

test('where a spot is: only places that he knows, how they lie to it, and no number', () => {
  const s = (all: Known[]) => state({ seen: { ...nobody, places: Object.fromEntries(all.map((k, i) => [`${i}`, k])) } } as never), p = { x: X, z: Z }, at = (d: number): [number, number] => [X + d, Z]
  assert.equal(whereWords(p, s([])), '')
  assert.deepEqual([2, 15, 40, 200].map(d => whereWords(p, s([known('great tree', at(d))]))), ['at the great tree', 'near the great tree', 'some way from the great tree', 'far from the great tree'])
  assert.equal(whereWords(p, s([known('pool', at(9)), known('pool', at(300))])), 'near a pool'); assert.equal(whereWords(p, s([known('berry bushes', at(9)), known('berry bushes', at(300))])), 'near some berry bushes')
  assert.equal(whereWords(p, s([known('pool', at(9), 'Quiet Bend')])), 'near Quiet Bend'); assert.equal(whereWords(p, s([known('long grass', at(1)), known('cave', at(9))]), 'grass'), 'near the cave')
  const real = state({ seen: allSeen(LAND.at, 90) }), names = new Set(Object.values(real.seen.places).map(k => k.what as string))
  for (const o of SOURCES) {
    const says = whereWords({ x: o.at[0], z: o.at[1] }, real); assert.match(says, /^[a-z ,]+$/, says)
    for (const name of [...says.matchAll(/(?:at|near|from) (?:the|an?|some) ([a-z ]+)/g)].map(m => m[1]!)) assert(names.has(name), `${says}: ${name}`)
  }
})

test('up and down the stream agree with the way that the water goes, and go from a ford or a place with a name', async () => {
  const { across } = await import('../src/shared/play.ts'), { waterNear } = await import('../src/shared/land.ts'), { waterAlong } = await import('../src/shared/bank.ts')
  let seen = 0
  for (let dx = -90; dx <= 90 && seen < 6; dx += 6) for (let dz = -90; dz <= 90 && seen < 6; dz += 6) {
    const near = waterNear(X + dx, Z + dz, 3), m = near && across(...near); if (!m) continue
    const a: [number, number] = [m.x, m.z], down = waterAlong({ at: a, stand: a, way: m.way }, 1); if (down.length < 10) continue
    const b = down[9]!, s = (k: [number, number], what: Known['what'] = 'ford', name?: string) => state({ seen: { ...nobody, places: { a: known(what, k, name) } } } as never)
    assert.match(whereWords({ x: b[0], z: b[1] }, s(a)), /, down the stream from it$/); assert.match(whereWords({ x: a[0], z: a[1] }, s([b[0], b[1]])), /, up the stream from it$/); seen++
    assert.doesNotMatch(whereWords({ x: b[0], z: b[1] }, s(a, 'stream')), /down/, 'a stream is no point'); assert.match(whereWords({ x: b[0], z: b[1] }, s(a, 'stream', 'Quiet Bend')), /Quiet Bend, down the stream from it$/)
  }
  assert(seen > 0, 'this land has running water')
})

test('every sentence about every kind is a fact, and speaks of the time when he saw it', () => {
  const s = state({ seen: allSeen(LAND.at, 90) })
  for (const k of MATERIALS) for (const more of [{ by: 'took' }, { by: 'saw' }, { by: 'took', none: true }] as Partial<Spot>[]) for (const where of [true, false]) {
    const says = spotSays(k, { x: X, z: Z, at: T0, n: 1, by: more.by ?? 'took', ...(more.none && { none: true as const }) }, s, where)
    if (!says) { assert(!where && more.by === 'saw'); continue }
    assert(isFact(says), says); assert(says.split(' ').length < MOST_WORDS); assert.match(says, new RegExp(plainOf(k))); assert.match(says, /when you last were there|When you last looked|^You saw/, says); assert.doesNotMatch(says, / (is|are|grows?|lies?|hangs?) /, says)
  }
})

test('the lists have an end: what he took stays, and what he only saw goes first', () => {
  const p = (i: number, by: Spot['by'] = 'took'): Spot => ({ x: 20 * i, z: 0, at: T0 + i, n: 1, by })
  let all: Record<string, Spot[]> = {}
  for (let i = 0; i < 9; i++) all = keepSpot(all, 'reed', p(i, i < 2 ? 'took' : 'saw'))
  assert.equal(all.reed!.length, MOST_SPOTS); assert.deepEqual(all.reed!.map(o => o.x), [20, 0, 160, 140])
  assert.equal(keepSpot(all, 'reed', { ...p(0), at: T0 }), all, 'the same time counts once'); assert.equal(keepSpot(all, 'reed', { ...p(0), x: 3, at: T0 + 99 }).reed!.find(o => o.x === 0)!.n, 2)
  for (let i = 0; i < 80; i++) all = keepSpot(all, `kind ${i}`, p(i))
  assert.equal(Object.keys(all).length, MOST_KINDS)
})

test('the first start: he knows at once where he took reeds days ago, and the file is the same after a second start', t => {
  const dir = newDir(t), [a, b] = two('reed'), s = state({ seen: { ...nobody, places: { p: known('pool', [a.at[0] + 8, a.at[1]]) } } } as never)
  takes(s, a, 2, T0 - 5 * DAY); takes(s, b, 99, T0 - 4 * DAY)
  const l = lore(dir); assert.deepEqual(l.tell(s, T0), []); assert(!existsSync(join(dir, 'lore.json')) && !waits(join(dir, 'lore.json')))
  l.pulse(s, T0); const { spots } = l.file
  assert.deepEqual(spots.reed!.map(o => [o.at, o.n, o.by, !!o.none]), [[T0 - 4 * DAY, 1, 'took', true], [T0 - 5 * DAY, 1, 'took', false]])
  const [f] = l.tell(s, T0); assert.match(f!.text, /^You know where reeds grew when you last were there, near the pool/)
  l.pulse(s, T0 + HOUR); assert.equal(l.file.spots, spots, 'nothing new changes nothing')
  l.told([f!.key], T0); assert.deepEqual(l.tell(s, T0 + HOUR), [], 'once a day'); assert.equal(l.tell(s, T0 + DAY).length, 1); assert.deepEqual(l.tell(s, MIDNIGHT + DAY + HOUR), [], 'and in the light')
  const saved = JSON.parse(JSON.stringify(l.file)); l.close()
  save(join(dir, 'other.json'), {}); const again = lore(dir); again.pulse(s, T0 + HOUR); assert.deepEqual(again.file, saved)
})

test('what is gone since then does not change what he knows, and a look that finds nothing does', t => {
  const l = lore(newDir(t)), [a] = two('reed'), s = state(); takes(s, a, 2, T0 - DAY); l.pulse(s, T0)
  const text = l.tell(s, T0)[0]!.text
  s.taken = take(a.id, 99, s.taken, T0 - HOUR, s).taken // an other one took the rest, and he did not see it
  const other = lore(newDir(t)); s.taken = { ...s.taken, [a.id]: { ...s.taken[a.id]!, at: T0 - DAY } }; other.pulse(s, T0)
  assert.equal(other.tell(s, T0)[0]!.text, text); assert(other.find('reeds', s, T0), 'he goes there, and sees it then')
  s.seen = { ...s.seen, things: { ...s.seen.things, [a.id]: 0 } }; other.pulse(s, T0 + 1)
  assert.match(other.tell(s, T0 + 1)[0]!.text, /When you last looked, no reeds were left there\.$/); assert.equal(other.find('reeds', s, T0 + 1), undefined); assert(other.knows('reeds', s))
  assert(other.find('reeds', s, T0 + 4 * DAY), 'after some days he can go and look')
})

test('an empty place: the days count from the look that found it empty, and he is not sent to where he stands', t => {
  const l = lore(newDir(t)), [a] = two('reed'), s = state(); takes(s, a, 1, T0 - 5 * DAY); l.pulse(s, T0 - 5 * DAY)
  s.seen = { ...s.seen, things: { ...s.seen.things, [a.id]: 0 } }; l.pulse(s, T0)
  assert.equal(l.find('reeds', s, T0 + HOUR), undefined, 'he saw it an hour ago')
  assert(l.find('reeds', s, T0 + 4 * DAY)); [s.x, s.z] = a.at; assert.equal(l.find('reeds', s, T0 + 4 * DAY), undefined, 'he stands there')
})

test('out of season he hears that he knows a place, and why he does not go', t => {
  const l = lore(newDir(t)), [n] = of('berries'), s = state(); takes(s, n!, 1, T0); l.pulse(s, T0)
  assert.match(l.knows('berries', state({}, 41), T0)!, /^You know where berries grew .*\. It is winter, and no berries hang on the bushes\.$/); assert.doesNotMatch(l.knows('berries', s, T0)!, /It is/)
  assert.equal(wasThere('reed'), 'the place where the reeds were'); assert.equal(wasThere('grass'), 'the place where the long grass was')
})

test('a broken file does not stop the start of his life, and a kind that this world does not have is no fault', t => {
  const [a] = two('reed'), s = state(); takes(s, a, 1, T0 - DAY)
  for (const text of ['', '{"v":1,"spo', 'null', '[]', '{"spots":null}', '{"spots":{"reed":7,"nuts":[null],"clay":[{"x":"a"}]}}', `{"v":1,"spots":{"~gone":[{"x":1,"z":1,"at":${T0 - DAY},"n":9,"by":"took"}]}}`]) {
    const dir = newDir(t); writeFileSync(join(dir, 'lore.json'), text)
    const l = lore(dir); l.pulse(s, T0); assert.deepEqual(l.tell(s, T0).map(f => f.key), ['where reed'], text); assert(l.find('reeds', s, T0), text)
  }
})

test('he finds the nearer one of two that had some, and no place for other things with the same word', t => {
  const l = lore(newDir(t)), [a, b] = two('reed'), s = state(); takes(s, a, 1, T0 - DAY); takes(s, b, 1, T0 - DAY); l.pulse(s, T0)
  for (const [me, o] of [[a, a], [b, b]] as const) { [s.x, s.z] = me.at; assert.deepEqual(l.find('the reeds', s, T0), { x: o.at[0], z: o.at[1] }) }
  ;[s.x, s.z] = a.at; takes(s, a, 99, T0); l.pulse(s, T0); assert.deepEqual(l.find('reeds', s, T0 + HOUR), { x: b.at[0], z: b.at[1] }, 'he saw that nothing is left at the first')
  assert.deepEqual(l.tell(s, T0), [], 'he stands there')
  const [n] = of('berries'); assert(n); takes(s, n, 1, T0); l.pulse(s, T0)
  assert(l.find('berries', s, T0)); assert.equal(l.find('berry bushes', s, T0), undefined); assert.equal(l.find('fish trap', s, T0), undefined); assert.equal(l.find('moon', s, T0), undefined)
  assert.equal(l.find('berries', state({}, 41), T0), undefined); assert.match(l.knows('berries', s)!, /^You know where berries grew/)
})

test('fish: his trap takes some while he is away, so they count only as seen. A bad name of a place is left out', t => {
  const l = lore(newDir(t)), f = sourcesNear(LAND.at, 200).find(o => o.what === 'fish')!, [a] = two('reed'), s = state({ seen: { ...nobody, places: { p: known('pool', a.at, 'Pool 7') } } } as never)
  s.taken = { [f.id]: { at: T0 - DAY, left: 0, what: 'fish' } }; takes(s, a, 1, T0 - DAY); l.pulse(s, T0)
  assert(!('fish' in l.file.spots)); assert.equal(l.tell(s, T0)[0]!.text, 'You know where reeds grew when you last were there.')
  s.seen = { ...s.seen, things: { ...s.seen.things, [f.id]: 1 } }; l.pulse(s, T0 + 1); assert.equal(l.file.spots.fish![0]!.by, 'saw')
})

test('what the squirrel took he did not take: the place counts only when he saw the thing there', t => {
  const l = lore(newDir(t)), [a, b] = two('nuts'), s = state({}, 28)
  const ate = new Set<string>(), eats = (o: Source, at: number) => { ate.add(`${o.id} ${at}`); s.taken = { ...s.taken, [o.id]: { at, left: 0, what: 'nuts' } } }
  l.mine = (id, at) => !ate.has(`${id} ${at}`)
  eats(a, T0 - DAY); l.pulse(s, T0); eats(b, T0 + 1); l.pulse(s, T0 + 1)
  assert(!('nuts' in l.file.spots)); assert.equal(l.find('nuts', s, T0 + 1), undefined); assert.deepEqual(l.tell(s, T0 + 1), [])
  s.seen = { ...s.seen, things: { [a.id]: 3 } }; l.pulse(s, T0 + 2); assert.deepEqual(l.file.spots.nuts!.map(o => [o.by, o.x]), [['saw', a.at[0]]])
  s.taken = take(b.id, 1, {}, T0 + 3, s).taken; l.pulse(s, T0 + 3); assert(l.file.spots.nuts!.some(o => o.by === 'took' && o.x === b.at[0]), 'then he takes some himself')
})

test('a clock that went back, and time that was none for him', t => {
  const l = lore(newDir(t)), [a] = two('reed'), s = state(); takes(s, a, 1, T0); l.pulse(s, T0)
  l.wentBack(T0 - DAY, 2 * DAY); assert.equal(l.file.spots.reed![0]!.at, T0 - 2 * DAY); l.held(); assert.equal(l.file.spots.reed![0]!.at, T0 - 2 * DAY)
})

test('it is quick, also with all that he can remember', t => {
  const l = lore(newDir(t)), s = state({ seen: allSeen(LAND.at, 200) }); for (const o of SOURCES.slice(0, 60)) takes(s, o, 1, T0 - DAY)
  let most = 0; for (let i = 0; i < 20; i++) most = Math.max(most, quiet(() => l.pulse(s, T0 + i), 1))
  assert(most < 20, `one pulse took ${most} ms`); assert(Object.keys(l.file.spots).length > 10)
  const each = quiet(() => { for (let i = 0; i < 50; i++) { s.seen = { ...s.seen, things: { ...s.seen.things, [SOURCES[i]!.id]: i % 3 } }; l.pulse(s, T0 + 100 + i) } }) / 50
  assert(each < 2, `a pulse took ${each} ms`)
  const first = quiet(() => { l.tell(s, T0) }, 1); assert(first < 20, `the first words took ${first} ms`); assert(quiet(() => { l.tell(s, T0) }) < 1)
})

test('one life: he takes reeds at two places, hears of them the next day, and walks to them by the word from far away', t => {
  setGrow(['drive', 'lore']); const clock = { now: T0 }, dir = newDir(t), w = new World(dir, () => clock.now, { now: () => clock.now, after: () => () => {}, wait: () => Promise.resolve() }); t.after(() => w.stop())
  w.state.born = T0 - 20 * DAY; w.state.woke = T0; w.state.seen = allSeen(LAND.at, 60)
  const l = w.grown.part<Lore>('lore')!, both = two('reed')
  for (const o of both) { Object.assign(w.state, { x: o.at[0], z: o.at[1], activity: { kind: 'idle' }, carry: {} }); assert.doesNotMatch(w.making.tries.gather('reeds', 2), /no reeds/); w.changed('Gathered 2 reeds'); clock.now += HOUR }
  w.state.carry = {}; w.state.activity = { kind: 'idle' }
  assert.equal(l.file.spots.reed!.filter(o => o.by === 'took').length, 2)
  Object.assign(w.state, { x: X, z: Z }); clock.now = T0 + DAY
  const near = both.map(o => Math.hypot(o.at[0] - X, o.at[1] - Z)), found = l.find('reeds', w.state, clock.now)!
  assert(Math.abs(Math.hypot(found.x - X, found.z - Z) - Math.min(...near)) < ONE_SPOT)
  const heard = l.tell(w.state, clock.now); assert(heard.some(f => /^You know where reeds grew when you last were there, /.test(f.text)), JSON.stringify(heard))
  // So far away that wayTo() knows no place any more.
  const off = Array.from({ length: 48 }, (_, i): [number, number] => [X + (130 + 10 * (i % 6)) * Math.cos(i), Z + (130 + 10 * (i % 6)) * Math.sin(i)]).filter(p => !blocked(...p) && both.every(o => Math.hypot(o.at[0] - p[0], o.at[1] - p[1]) > 115))
  const says = off.map(p => { [w.state.x, w.state.z] = p; w.state.activity = { kind: 'idle' }; return { says: w.walkTo('reeds'), does: w.state.activity.kind as string } })
  assert(says.length); assert(says.every(o => !/do not know|know where/.test(o.says)), JSON.stringify(says)); assert(says.some(o => o.does === 'walk'), JSON.stringify(says))
  w.save(); assert.equal(JSON.parse(readFileSync(join(dir, 'lore.json'), 'utf8')).v, 1)
})

test('off is nothing: no file and no word', t => {
  const clock = { now: T0 }, dir = newDir(t), w = new World(dir, () => clock.now, { now: () => clock.now, after: () => () => {}, wait: () => Promise.resolve() }); t.after(() => w.stop())
  w.state.woke = T0; w.changed('Gathered 2 reeds'); w.save(); assert.equal(w.grown.part('lore'), undefined); assert.equal(w.grown.step('Gather nuts', w.state, T0), undefined); assert(!existsSync(join(dir, 'lore.json')))
})

test('a scripted life with the switch: his file has spots, and no fault', async t => {
  const dir = join(newDir(t), 'life'), { POLICIES } = await import('../tools/minds.ts')
  await live({ dir, policy: POLICIES.keeper(), days: 0.6, seed: 420, life: 1, grow: ['drive', 'needs', 'lore'] })
  const f = JSON.parse(readFileSync(join(dir, 'lore.json'), 'utf8')) as { spots: Record<string, Spot[]>; day?: number }
  assert(Object.values(f.spots).flat().some(o => o.by === 'took')); assert(f.day !== undefined, 'he heard one of them')
})

test('the same of the same place comes after three days, then after nine, and then only when it is another one', t => {
  const l = lore(newDir(t)), [a, b] = two('reed'), s = state(), said = new Said(newDir(t)), days: number[] = []
  takes(s, a, 1, T0 - DAY); l.pulse(s, T0)
  for (let d = 0; d < 40; d++) { const now = T0 + d * DAY; if (d === 30) { takes(s, b, 1, now); [s.x, s.z] = [b.at[0] + 20, b.at[1]]; l.pulse(s, now) } s.born = now - 20 * DAY; if (said.lines([l], s, now).length) { days.push(d); said.told(now) } }
  assert.deepEqual(days.slice(0, 3), [0, 3, 12]); assert.deepEqual(days.filter(d => d > 12 && d < 30), []); assert(days.some(d => d >= 30), `${days}`)
})

test('with the other parts: what the squirrel ate he neither took nor knows, and a take whose time moves counts once', t => {
  setGrow(['learns', 'sprout', 'lore']); const clock = { now: T0 }, dir = newDir(t), open = () => { const w = new World(dir, () => clock.now, { now: () => clock.now, after: () => () => {}, wait: () => Promise.resolve() }); t.after(() => w.stop()); return w }
  let w = open(); Object.assign(w.state, { born: T0 - 20 * DAY, woke: T0, x: X, z: Z }); w.changed(); const { grown } = w, learns = grown.part<Learns>('learns')!, own = () => w.grown.part<Lore>('lore')!.file.spots
  const [m] = of('mushrooms'), [r] = of('reed'); assert(m && r); w.state.seen = { ...w.state.seen, things: {} }
  const goes = (h: number) => { clock.now += h; w.state.body.at = clock.now; Object.assign(w.state.body, { food: 95, water: 95, warm: 95, health: 100 }) }
  goes(HOUR); learns.took(m.id, clock.now); w.state.taken = take(m.id, 1, w.state.taken, clock.now, w.state).taken; w.changed()
  assert(w.state.taken[m.id]); assert(!own().mushrooms?.some(o => o.by === 'took')); assert.equal(grown.part<Sprout>('sprout')!.when(m.id), undefined)
  assert(!w.grown.part<Lore>('lore')!.tell(w.state, clock.now).some(f => /mushrooms/.test(f.text)))
  for (let i = 0; i < 3; i++) { goes(DAY); w.state.taken = { ...w.state.taken, [r.id]: { at: clock.now, left: 0, what: 'reed' } }; w.changed(); w.changed() }
  const his = () => own().reed!.find(o => o.by === 'took')!
  assert(w.state.taken[r.id]!.at > clock.now, 'the time of the take was moved'); assert.equal(his().n, 3); assert.equal(his().at, clock.now)
  w.save(); w.stop(); w = open(); w.changed(); w.changed(); assert.equal(his().n, 3, 'and not once more after a new start'); assert(!own().mushrooms?.some(o => o.by === 'took'))
})

test('a step that waits for another season does not hold him: he hears of the next one', t => {
  const l = lore(newDir(t)), s = state({}, 2), why = (text: string) => l.waits(text, s, T0)
  assert.equal(why('Follow the squirrel with my eyes to see where it gets nuts, keeping watch for the fox'), 'It is spring, and no nuts hang on the trees yet.')
  for (const text of ['Look under other trees, farther off, for nuts and berries', 'Sit by the great tree early and follow the squirrel to its nuts, watching for the fox', 'Find berries', 'Gather nuts under the great tree before winter']) assert(why(text), text)
  for (const text of ['Fetch the mat', 'Look for nuts and roots', 'Weave a basket for the nuts', 'Move the fish trap to where I see fish move', 'Catch a fish and eat it with berries', 'Eat fish, not nuts', 'Gather sticks for the fire to cook nuts', 'Find a stone to crack nuts', 'Look for food, first berries, then grubs', 'Clear the ground for the seeds', 'Water the seeds that I planted', 'Prepare a dry place for the nuts and berries', 'Building a drying place for berries', 'Clean the pot after the berries', 'Find a dry hole to keep nuts in', 'Walk to the nut tree and sit under it', 'Climb the big nut tree', 'Ask Anna about the nuts', 'Draw the nuts on the rock', 'Remember where the berries grew', 'Watch what the squirrel eats beside nuts', 'Look for a small hole with nuts']) assert.equal(why(text), undefined, text)
  assert.equal(l.waits('Crack the nuts', state({ carry: { nuts: { n: 2, old: 0, wet: 0 } } } as never, 2), T0), undefined)
  const all = new Wishes(newDir(t)), w = all.add('To have food for many days', '', T0, T0)!
  all.plan(w, [{ text: 'Hang the herbs up' }, { text: 'Follow the squirrel to its nuts' }, { text: 'Carry them home' }, { text: 'Look for berries' }, { text: 'Fetch the mat' }], true, 0); all.stepsDone(w, [1], { lived: 1 })
  markWaits(w, why)
  assert.match(all.sayShort(w, 1)!, /The step that is open: Fetch the mat\.$/)
  assert.match(all.sayPlan(w), /2\. Follow the squirrel to its nuts \(waits: It is spring, and no nuts hang on the trees yet\)\n/); assert.match(all.sayPlan(w), /\nThe first step that does not wait: Fetch the mat$/)
  all.stepsDone(w, [5], { lived: 1 }); markWaits(w, why)
  assert.match(all.sayShort(w, 1)!, /What is left of your plan waits\. It is spring, and no nuts hang on the trees yet\.$/)
  markWaits(w, () => undefined); assert.match(all.sayShort(w, 1)!, /The step that is open: Follow the squirrel to its nuts\.$/); assert.doesNotMatch(all.sayPlan(w), /waits/)
})
