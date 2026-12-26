/** What an experienced eye sees: each sign gets its proof. The clock goes on, and what the sign spoke of really comes. When it does not come, there is no sign. */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { isFact } from '../src/server/said.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, hourOf, until } from '../src/shared/clock.ts'
import { spark, stuff } from '../src/shared/craft.ts'
import { waterNear, type Pt } from '../src/shared/land.ts'
import { outOf, type Goods, type Heap } from '../src/shared/made.ts'
import { amountAt, take } from '../src/shared/nature.ts'
import { growsIn } from '../src/shared/grow.ts'
import { FOOD_A_DAY } from '../src/shared/need.ts'
import { degreesAt, frost, rainAt, snowfall, yearAt } from '../src/shared/seasons.ts'
import { SIGNS, signsOf, storeDays, type SignName } from '../src/shared/signs.ts'
import { live, type State } from '../src/shared/state.ts'
import { KEEPS, MARKS, newWise, type Count, type Grade, type Wise } from '../src/shared/wise.ts'
import { chanceOf } from '../tools/grow-lives.ts'
import { wiseLife } from '../tools/wise-lives.ts'
import { Virtual } from '../tools/virtual.ts'
import { LAND, shelter, SOURCES, thing } from './home.ts'

const BORN = Date.UTC(2027, 0, 1) + until(7, Date.UTC(2027, 0, 1)), YEARS = 3
/** One who has lived through n of each kind. */
const wise = (grade: Grade, n = 9): Wise => ({ ...newWise(), grade, counts: Object.fromEntries([...MARKS, 'burned', 'dried', 'frost', 'fed', 'turned'].map(k => [k, n])) as Record<Count, number>, marks: MARKS.flatMap(kind => Array.from({ length: Math.min(n, KEEPS) }, () => ({ kind, at: BORN, text: 'You came through.' }))) })
const OLD = wise(4), FIRST: Record<SignName, number> = { trap: 2, spoils: 1, rain: 2, cold: 2, fox: 2, dry: 2, fire: 2, back: 3, light: 2, store: 3 }
/** This one sign as an old hand reads it, or nothing. */
const sees = (name: SignName, s: State, now: number, w = OLD) => { const sign = SIGNS[name].sees(s, now); if (sign) for (const t of [sign.soft, sign.sure]) assert(isFact(t) && !/\d/.test(t), t); return sign && signsOf(s, now, w, key => key !== sign.key)[0] }

const clock = new Virtual(BORN), world = new World(mkdtempSync(join(tmpdir(), 'signs-')), clock.now, clock)
world.save = () => {}
const home = shelter(world), DOOR = outOf(home, 0, 2.5), BASE: State = structuredClone(world.state)
world.stop()
/** His world at this time, well and at home. */
const at = (now: number, more: Partial<State> = {}): State => ({ ...structuredClone(BASE), born: BORN, x: DOOR[0], z: DOOR[1], woke: now - HOUR, activity: { kind: 'idle' }, heaps: [], fires: [], carry: {}, taken: {}, body: { ...BASE.body, at: now, food: 80, water: 80, warm: 80, health: 90, wet: 0 }, ...more })
const pile = (has: Goods, [x, z]: Pt = DOOR, id = 'h900'): Heap => ({ id, x, z, has })
const INSIDE: Pt = [home.x, home.z]
/** Counts how often a sign was right, and tells it. */
function tally(t: TestContext, name: string) { let right = 0, all = 0; return { add(is: boolean) { all++; right += Number(is) }, end(least = 1, few = 5) { t.diagnostic(`${name}: right ${right} of ${all}`); assert(all >= few, `${name} came only ${all} times`); assert(right / all >= least, `${name}: ${right} of ${all}`) } } }
const times = function* (step: number, years = YEARS, from = 0) { for (let now = BORN + from; now < BORN + years * 48 * DAY; now += step) yield now }

/** The same chances on each computer, and no search that ends sooner on a slow one: see live() in tools/grow-lives.ts. */
function sameEachTime(t: TestContext) { const random = Math.random, cpu = process.threadCpuUsage; process.threadCpuUsage = () => ({ user: 0, system: 0 }); t.after(() => { Math.random = random; process.threadCpuUsage = cpu }) }

test('a beginner sees nothing, and a sign waits for its grade and for what he lived through', () => {
  const now = BORN + 3 * DAY, s = at(now, { heaps: [pile({ fish: { n: 2, old: 0.6, wet: 0 } })] })
  assert(sees('spoils', s, now))
  assert.deepEqual(signsOf(s, now, wise(0)), []); assert.deepEqual(signsOf(s, now, newWise()), [])
  assert.deepEqual(signsOf(s, now, { ...newWise(), grade: 4 }), [], 'without any mark it would speak of a past that he does not have')
  for (const [name, r] of Object.entries(SIGNS)) assert(r.past[1] >= 1 && r.from >= 1 && r.sure.n > r.past[1], name)
  assert.match(signsOf(s, now, wise(1, 1))[0]!.text, /You have kept food/); assert.match(signsOf(s, now, wise(2, 3))[0]!.text, /goes bad before/)
})

test('two signs at most, the same as long as nothing changed, nothing changes by them, and one that he read makes room', () => {
  const now = [...times(HOUR)].find(now => SIGNS.rain.sees(at(now), now) && hourOf(now) > 18.5 && hourOf(now) < 21)!
  const s = at(now, { heaps: [pile({ berries: { n: 3, old: 0.8, wet: 0 } })], fires: [{ id: 'f1', x: DOOR[0] + 1, z: DOOR[1], until: now + 2 * HOUR }] }), was = structuredClone(s), all = signsOf(s, now, OLD)
  assert.equal(all.length, 2); assert.deepEqual(s, was)
  assert.deepEqual(all.map(o => o.key.split('/')[0]), ['spoils', 'rain'])
  assert.deepEqual(signsOf(s, now + 1000, OLD), all)
  assert.deepEqual(signsOf(s, now, OLD, k => k === all[0]!.key).map(o => o.key.split('/')[0]), ['rain', 'fire'])
  assert.deepEqual(signsOf({ ...s, died: { at: now } as never }, now, OLD), [])
})

test('rain: his fur gets wet after it, and no dry hour has it', t => {
  const n = tally(t, 'rain'), keys = new Set<string>()
  for (const now of times(HOUR)) {
    const s = at(now), sign = sees('rain', s, now), rains = [...Array(24).keys()].some(i => rainAt(now + ((i + 1) * HOUR) / 6, s) >= 0.15)
    if (!sign) { assert(!rains || rainAt(now, s) > 0, `silent, and rain came at ${(now - BORN) / DAY}`); continue }
    if (keys.has(sign.key)) continue
    keys.add(sign.key)
    n.add([1, 2, 3, 4, 5].some(h => live(at(now), now + h * HOUR).body.wet > 0.05))
  }
  n.end(1, 60)
})
test('rain: a clear sky that was sent takes the sign away, and what it says stays true when it is sent later', () => {
  const now = [...times(HOUR)].find(now => sees('rain', at(now), now))!, s = at(now, { sky: [{ kind: 'sun', from: now - HOUR, until: now + 12 * HOUR }] })
  assert.equal(sees('rain', s, now), undefined)
  for (const name of ['rain', 'cold'] as const) { const o = SIGNS[name].sees(at(now), now); if (o) for (const text of [o.soft, o.sure]) assert.doesNotMatch(text, /\b(will|comes|tonight|tomorrow|soon)\b/) }
})

test('rain: some ways to say it, the same after a new start, and seldom when it can do no harm', () => {
  const said = new Set<string>(), keys = new Set<string>(), quiet = new Set<string>(), dry = (now: number, more: Partial<State> = {}) => at(now, { x: INSIDE[0], z: INSIDE[1], ...more })
  for (const now of times(HOUR, 1)) { const o = SIGNS.rain.sees(at(now), now); if (!o) continue; assert.deepEqual(SIGNS.rain.sees(at(now), now), o); keys.add(o.key); said.add(o.soft); said.add(o.sure); if (SIGNS.rain.sees(dry(now), now)) quiet.add(o.key) }
  assert.equal(said.size, 8); for (const text of said) { assert(isFact(text), text); assert.doesNotMatch(text, /\b(will|comes|tonight|tomorrow|soon)\b/) }
  assert(quiet.size > 0 && quiet.size < keys.size / 2, `${quiet.size} of ${keys.size}`)
  const now = [...times(HOUR)].find(now => SIGNS.rain.sees(at(now), now) && !SIGNS.rain.sees(dry(now), now))!, lies = (what: string, spot: Pt) => SIGNS.rain.sees(dry(now, { heaps: [pile({ [what]: { n: 2, old: 0, wet: 0 } }, spot)] }), now)
  assert(lies('herbs', DOOR)); assert(lies('grass', DOOR)); assert(!lies('stone', DOOR)); assert(!lies('herbs', INSIDE))
})
test('two traps: the sign says which one', () => {
  const trap = (id: string, x: number) => ({ ...home.parts[0]!, id, what: 'fish trap' as const, name: 'fish trap', site: undefined, x, z: DOOR[1], left: 0 }), now = BORN + 3 * DAY, s = at(now, { built: [trap('b1', DOOR[0] + 1), trap('b2', DOOR[0] + 40)] as never, heaps: [{ ...pile({ fish: { n: 2, old: 0.2, wet: 0 } }, [DOOR[0] + 40, DOOR[1]]), in: 'b2' }] })
  assert.match(sees('trap', s, now)!.text, /^Your other fish trap has lain alone/)
})

test('cold: the night gets cold, and a mild night or one as cold as the last has no sign', t => {
  const n = tally(t, 'cold'); let white = 0
  for (const now of times(DAY, YEARS, 13 * HOUR)) {
    const s = at(now), night = (from: number) => Math.min(...[...Array(28).keys()].map(i => degreesAt(from + (i * HOUR) / 2, s)))
    assert.equal(Math.round(hourOf(now)), 20)
    const sign = sees('cold', s, now)
    if (!sign) { assert(night(now) > 3 || night(now - DAY) < night(now) + 1.5, 'silent before the first cold night'); continue }
    n.add(night(now) < 4 && night(now) < night(now - DAY)); const dawn = now + until(yearAt(now, s).dawn, now); white += Number(frost(dawn, s) > 0 || snowfall(dawn, s) > 0 || yearAt(dawn, s).snow > 0)
  }
  t.diagnostic(`and white ground in ${white} of the mornings`); n.end(1, 10)
})

test('trap: a real trap fills, and each time with the sign there is fish when he comes', async t => {
  sameEachTime(t); Math.random = chanceOf(7)
  const c = new Virtual(BORN), w = new World(mkdtempSync(join(tmpdir(), 'signs-')), c.now, c); w.save = () => {}; t.after(() => w.stop())
  const pool = SOURCES.find(o => o.what === 'fish')!, water = waterNear(...pool.at, 3)!, n = tally(t, 'trap'), id = thing(w, 'fish trap', { x: water[0], z: water[1], turn: 0 }).id
  let empty = 0
  w.state.woke = c.now()
  for (let i = 0; i < 40 * 8; i++) {
    Object.assign(w.state.body, { food: 80, water: 80, warm: 80, health: 90 }); w.state.x = LAND.at[0]; w.state.z = LAND.at[1]; w.state.built = w.state.built.map(b => ({ ...b, wear: 0.05 }))
    await c.run(c.now() + 3 * HOUR)
    const s = w.state, sign = sees('trap', s, c.now()), fish = (s: State) => s.heaps.find(h => h.in === id)?.has.fish?.n ?? 0
    if (!fish(s)) { empty++; assert.equal(sign, undefined) }
    if (!sign) continue
    n.add(fish(live(s, c.now() + 6 * HOUR)) > 0)
    w.state.heaps = s.heaps.filter(h => h.in !== id) // he empties it
    assert.equal(sees('trap', w.state, c.now()), undefined)
  }
  assert(empty > 20); n.end(1, 15)
})

test('spoils: it is still good in an hour and bad a day later, and what keeps has no sign', t => {
  const n = tally(t, 'spoils')
  for (const now of times(3 * DAY + 5 * HOUR, 1)) for (const what of ['fish', 'cooked fish', 'berries', 'fruit', 'mushrooms', 'roots', 'nuts', 'dried fish']) for (const old of [0.05, 0.3, 0.5, 0.7, 0.85, 0.95]) for (const wet of [0, 0.6]) for (const spot of [DOOR, INSIDE, undefined]) {
    const has = { [what]: { n: 4, old, wet } }, s = at(now, spot ? { heaps: [pile(has, spot)] } : { carry: has }), left = (h: number) => { const l = live(s, now + h * HOUR); return !!(spot ? l.heaps[0]?.has[what] : l.carry[what]) }, sign = sees('spoils', s, now)
    if (sign) n.add(left(1) && !left(24)); else if (spot === INSIDE && old >= 0.5 && ![...Array(14).keys()].some(i => rainAt(now + i * HOUR, s) > 0) && stuff(what).keeps! < 100) assert(!left(2.5) || left(13), `silent: ${what} ${old} ${wet}`)
  }
  n.end(0.99, 100)
})

test('dry: a spark goes into the stuff under the roof, and not into the wet stuff outside', t => {
  const n = tally(t, 'dry'), luck = (wet: number, what: string) => spark({ flint: 2, [what]: 2, stick: 3 }, 'hit', 1 - wet, 0.2, 0, 0).luck
  // It lies there for some hours of the real weather.
  for (const what of ['grass', 'bark', 'leaves', 'fern', 'reed']) for (const day of times(DAY + 5 * HOUR, 1)) {
    const now = day + 10 * HOUR, s = live(at(day, { heaps: [pile({ [what]: { n: 6, old: 0, wet: 0.1 } }, INSIDE, 'h1'), pile({ [what]: { n: 6, old: 0, wet: 0.1 } }, [DOOR[0] + 1, DOOR[1] + 2], 'h2')] }), now), wet = (id: string) => s.heaps.find(h => h.id === id)?.has[what]?.wet ?? 0, sign = sees('dry', s, now)
    if (sign) n.add(luck(wet('h1'), what) > 0 && luck(wet('h2'), what) === 0); else assert(luck(wet('h2'), what) > 0 || wet('h1') >= 0.35 || wet('h2') <= 0.57)
  }
  n.end()
})

test('fire: it is ash long before the morning, or it still burns then', t => {
  const n = tally(t, 'fire'); let quiet = 0
  for (const day of times(DAY + 7 * HOUR, 1)) for (const hours of [1, 3, 6, 8, 9.5, 11, 12, 14]) {
    const now = day + until(20, day), s = at(now, { fires: [{ id: 'f1', x: DOOR[0] + 1, z: DOOR[1], until: now + hours * HOUR }] }), sign = sees('fire', s, now), dawn = now + until(yearAt(now, s).dawn, now)
    if (!sign) { quiet++; continue }
    n.add(sign.key.endsWith('holds') === live(s, dawn).fires[0]!.until > dawn && (sign.key.endsWith('holds') || live(s, dawn - 2 * HOUR).fires[0]!.until <= dawn - 2 * HOUR))
    assert.equal(sees('fire', s, day + until(12, day)), undefined, 'nothing at noon')
  }
  assert(quiet > 5); n.end()
})

test('back: he can take food again where he took the last of it, and not before', t => {
  const n = tally(t, 'back'), places = SOURCES.filter(o => ['roots', 'berries', 'fruit'].includes(o.what) && Math.hypot(o.at[0] - home.x, o.at[1] - home.z) < 55 && Math.hypot(o.at[0] - DOOR[0], o.at[1] - DOOR[1]) > 16).slice(0, 12)
  assert(places.length > 2)
  for (const o of places) for (const from of times(4 * DAY, 1)) {
    const s = at(from), had = amountAt(o, {}, from, s)
    if (had < 1) continue
    s.taken = take(o.id, 9, {}, from, s).taken
    assert.equal(sees('back', s, from + HOUR), undefined)
    for (let d = 1; d < 14; d++) {
      const now = from + d * DAY + 3 * HOUR, sign = sees('back', s, now)
      if (!sign) continue
      n.add(take(o.id, 1, s.taken, now + DAY, s).got === 1)
      assert.equal(sees('back', { ...s, seen: { ...s.seen, things: { ...s.seen.things, [o.id]: 2 } } }, now), undefined, 'he has seen it already'); break
    }
  }
  n.end()
})

test('light: the snow comes in the days after it, once in each year', t => {
  const n = tally(t, 'light'), keys = new Set<string>()
  for (const now of times(DAY / 3)) {
    const s = at(now), sign = sees('light', s, now)
    if (!sign) continue
    keys.add(sign.key); n.add([...Array(9 * 24).keys()].some(i => snowfall(now + i * HOUR, s) > 0.3))
  }
  assert.equal(keys.size, YEARS); n.end()
})

test('store: he eats from it as his belly asks, and it lasts so long', t => {
  const n = tally(t, 'store')
  const stores: Goods[] = [{ nuts: { n: 12, old: 0, wet: 0 } }, { roots: { n: 30, old: 0.2, wet: 0 } }, { fruit: { n: 30, old: 0.3, wet: 0 } }, { berries: { n: 40, old: 0.1, wet: 0 } }, { 'dried fish': { n: 10, old: 0, wet: 0 }, fruit: { n: 9, old: 0.5, wet: 0 } }, { 'cooked fish': { n: 20, old: 0, wet: 0 } }, { nuts: { n: 40, old: 0, wet: 0 } }]
  for (const from of times(7 * DAY, 1)) for (const has of stores) {
    let s = at(from, { heaps: [pile(has, INSIDE)] }), hungry = 0, t = from
    const sign = sees('store', s, from), days = storeDays(s, from)
    if (!sign) { assert(days < 3.3); continue }
    for (; t < from + 9 * DAY; t += 3 * HOUR) { // each time he eats what gets bad first
      s = live({ ...s, body: { ...s.body, water: 80, warm: 80 } }, t)
      let gone = (3 * FOOD_A_DAY) / 24
      const h = s.heaps[0]
      if (!h) break
      const has = { ...h.has }
      for (const [k, b] of Object.entries(has).sort((a, b) => (1 - a[1].old) * stuff(a[0]).keeps! - (1 - b[1].old) * stuff(b[0]).keeps!)) { const m = Math.min(b.n, gone / stuff(k).food!); gone -= m * stuff(k).food!; if (b.n - m < 1e-6) delete has[k]; else has[k] = { ...b, n: b.n - m } }
      s = { ...s, heaps: Object.keys(has).length ? [{ ...h, has }] : [] }; if (gone > 0.1) { hungry++; break }
    }
    const really = (t - from) / DAY, [least, most] = sign.text.includes('many') ? [5.5, 99] : sign.text.includes('four') ? [3.5, 6.6] : [2.6, 4.6]
    n.add(really >= least! && really <= most!); assert(hungry < 2)
  }
  n.end(0.97, 10)
})

test('store: it counts what the line about his food counts, and nothing else', () => {
  const now = BORN + 3 * DAY, nuts = { nuts: { n: 40, old: 0, wet: 0 } }, far = pile(nuts, [home.x + 20, home.z], 'h901'), near = pile(nuts, INSIDE)
  assert(storeDays(at(now, { heaps: [near] }), now) >= 6); assert.equal(storeDays(at(now, { heaps: [far] }), now), 0, 'the line says that he has no food at home'); assert.equal(storeDays(at(now, { carry: nuts }), now), 0)
  assert.equal(storeDays(at(now, { heaps: [near] }), now, []), 0, 'he has not seen it'); assert.equal(storeDays(at(now), now, [near]), 0, 'it is gone')
})

test('fox: it takes of what lies open within two days, and what hangs or lies in his home has no sign', async t => {
  sameEachTime(t); const n = tally(t, 'fox')
  for (let i = 0; i < 6; i++) {
    Math.random = chanceOf(i + 1)
    const c = new Virtual(BORN + i * 11 * DAY), w = new World(mkdtempSync(join(tmpdir(), 'signs-')), c.now, c), pass = async (h: number) => { Object.assign(w.state.body, { food: 80, water: 80, warm: 80, health: 90, sick: 0 }); await c.run(c.now() + h * HOUR) }
    w.save = () => {}; w.state.woke = c.now()
    while (!w.state.wild.beasts?.all.fox) await pass(6)
    const lay = (at: { in?: string; x: number; z: number }) => { w.state.heaps = [{ id: 'h9001', ...at, has: { 'dried fish': { n: 8, old: 0, wet: 0 } } }] }, sign = () => sees('fox', w.state, c.now()), left = () => w.state.heaps.find(h => h.id === 'h9001')?.has['dried fish']?.n ?? 0, open = { x: w.state.x + 9, z: w.state.z + 3 }
    w.state.wild.beasts.all.fox!.met = false; lay(open); assert.equal(sign(), undefined, 'he does not know the fox')
    w.state.wild.beasts.all.fox!.met = true; w.state.body.food = 80; w.state.body.health = 90; assert(sign())
    const rack = { ...thing(w, 'drying rack', { ...open, turn: 0 }) }, built = w.state.built; lay({ in: rack.id, ...open }); assert.equal(sign(), undefined); w.state.built = built.filter(b => b.id !== rack.id); lay(open)
    for (let h = 0; h < 48 && left() === 8; h++) await pass(1)
    n.add(left() < 8); w.stop()
  }
  n.end()
})

test('each sign can open with the least that it asks for', () => { for (const [name, r] of Object.entries(SIGNS)) assert.equal(r.past[1], FIRST[name as SignName], name) })

test('a short life of the report: the careful one gets marks, and the idle one gets none', async () => {
  const of = async (way: 'careful' | 'idle') => (await wiseLife({ way, days: [1, 2], seed: 420, life: 1, grow: growsIn('drive,needs,pace,learns,lore,sense,wise'), stub: true }))
  const [first, last] = await of('careful'), idle = (await of('idle')).at(-1)!
  assert.equal(first!.day, 1); assert(last!.marks >= first!.marks && last!.marks > idle.marks, `${last!.marks} and ${idle.marks}`); assert(last!.look > 0 && last!.file > 0)
})
