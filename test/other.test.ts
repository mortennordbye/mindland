/** The other raccoon: a fair place, a day of her own that every window works out the same, what he hears of her, and how she gets used to him. */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, test, type TestContext } from 'node:test'
import { LAND, shelter } from './home.ts'
import { quiet } from './quick.ts'
import { landOf } from '../src/server/newland.ts'
import { Other, type OtherFile } from '../src/server/other.ts'
import type { Lore } from '../src/server/lore.ts'
import { isFact, Said } from '../src/server/said.ts'
import type { Sprout } from '../src/server/sprout.ts'
import type { Trails } from '../src/server/trails.ts'
import { World } from '../src/server/world.ts'
import { DAY, dayOf, HOUR, hourOf, MINUTE } from '../src/shared/clock.ts'
import { setGrow, type Grow } from '../src/shared/grow.ts'
import { blocked, findPath, ground, isWet, waterNear, type Pt } from '../src/shared/land.ts'
import { campAhead, campAt, campFor, fireAt, homeOf, LEAST, MOST, opens, otherAt, printsAt, ROOM, seesSmoke, smokes, unsought, type Found, type OtherShown } from '../src/shared/other.ts'
import { isLight, mist, rainAt } from '../src/shared/seasons.ts'
import { oldNear } from '../src/shared/stories.ts'
import type { State } from '../src/shared/state.ts'
import { openLand, terrain } from '../src/shared/terrain.ts'

const T0 = Date.UTC(2026, 10, 2, 1), off = (a: Readonly<Pt>, b: Readonly<Pt>) => Math.hypot(a[0] - b[0], a[1] - b[1])
const newDir = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-other-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
afterEach(() => { setGrow([]); openLand(LAND) })
const life = (t: TestContext, grow: Grow[] = ['other']) => { setGrow(grow); const clock = { now: T0 }, dir = newDir(t), w = new World(dir, () => clock.now, { now: () => clock.now, after: () => () => {}, wait: () => Promise.resolve() }); t.after(() => w.stop()); w.state.woke = T0; return { w, dir, clock, p: w.grown.part<Other>('other') as Other } }
const search = (s: State): Found | undefined => { const w = campAhead(s); for (;;) { const r = w.next(); if (r.done) return r.value } }
const bare = (land = LAND) => ({ land, built: [], x: land.at[0], z: land.at[1] }) as unknown as State
const place = search(bare())!, SINCE = { born: T0 }, shown = (more: Partial<OtherShown> = {}): OtherShown => ({ camp: place.camp, came: T0, spots: place.spots, ways: place.ways, wary: 1, ...more })
/** The same life, and she is there since the start. */
const with_ = (t: TestContext, more: Partial<OtherFile> = {}) => { const all = life(t); Object.assign(all.p.file, { since: T0 - 3 * DAY, road: place.road, being: { id: 'raccoon', kind: 'raccoon', home: place.camp, came: T0, trust: 0, met: false }, shown: shown(), ...more }); return all }
const stand = (s: State, [x, z]: Pt) => { Object.assign(s, { x, z, heading: 0, activity: { kind: 'idle' } }) }
/** A time from here on when this is so. */
const when = (from: number, is: (t: number) => boolean) => { for (let t = from; t < from + 60 * DAY; t += 5 * MINUTE) if (is(t)) return t; throw new Error('this never comes') }
const FREE = [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]] as const // his own ways go from cell to cell too, and can step over the edge of a slope
const said = new Set<string>(), keep = <T extends string | undefined>(text: T): T => { if (text) said.add(text); return text }

test('her place is dry, free, in the ring, with water and a way on foot, and no story is near', () => { // OTHER_SEEDS=30 looks at more lands
  const seeds = Array.from({ length: Number(process.env.OTHER_SEEDS ?? 2) }, (_, i) => 1 + 13 * i)
  let none = 0
  for (const [land, f] of [[LAND, place] as const, ...seeds.map(n => [landOf(n), undefined] as const)]) {
    openLand(land)
    const its = f ?? search(bare(land))
    if (!its) { none++; continue }
    const { camp, spots, ways, road } = its, d = off(camp, land.at)
    assert(d >= LEAST && d <= MOST, `${d}`); assert(ground(...camp) > 0.1)
    for (let i = 0; i < 16; i++) for (const r of [1, 3, ROOM - 0.5]) { const p: Pt = [camp[0] + Math.sin(i * 0.39) * r, camp[1] + Math.cos(i * 0.39) * r]; assert(!blocked(...p) && !isWet(...p), 'free ground round her fire') }
    assert(off(spots[0]!, camp) < 40 && spots.length >= 2 && spots.length <= 4); assert(waterNear(...ways[0]!.at(-1)!, 1.7)); assert.equal(oldNear(...camp, 30).length, 0)
    assert(off(road[0]!, land.at) < 1 && off(road.at(-1)!, camp) < 1); assert(off(findPath(land.at, road[1]!).at(-1)!, road[1]!) < 1)
    for (const w of [...ways, road]) for (let i = 1; i < w.length; i++) for (let m = 0; m <= 10; m++) { const p: Pt = [w[i - 1]![0] + ((w[i]![0] - w[i - 1]![0]) * m) / 10, w[i - 1]![1] + ((w[i]![1] - w[i - 1]![1]) * m) / 10]; assert(FREE.some(([a, b]) => !blocked(p[0] + a, p[1] + b)), `nothing stands on her way: ${land.seed} at ${p}`) }
    assert(JSON.stringify({ camp, came: T0, spots, ways, wary: 0.97, near: { at: T0, from: camp, till: T0, p: camp } }).length < 3000)
  }
  assert(none <= seeds.length / 10, `${none} lands have no place for her`)
  openLand(LAND); assert.deepEqual(campFor(bare()), place.camp, 'the same land gives the same place')
})

test('a whole year: the same for the same time, never near his home, asleep in the night, never in the water, and no two days alike', () => {
  const o = shown(), copy = JSON.parse(JSON.stringify(o)) as OtherShown, days: string[] = [], does = new Set<string>()
  let asleep = 0, night = 0, day = ''
  for (let t = T0 - hourOf(T0) * HOUR + DAY; t < T0 + 49 * DAY; t += 10 * MINUTE) {
    const a = otherAt(o, t, SINCE), h = hourOf(t), p: Pt = [a.x, a.z]
    if (Math.round(h * 6) % 36 === 0) assert.deepEqual(otherAt(copy, t, { ...SINCE }), a)
    assert(off(p, LAND.at) > 100 && off(p, place.camp) < 80); assert(!isWet(...p) && !blocked(...p), `${a.does} at ${p}`)
    if (h < 4 || h > 23.3) { night++; if (a.does === 'sleep') asleep++ }
    if (h < 0.1) { days.push(day); day = '' }
    day += a.does[0]; does.add(a.does)
  }
  assert.equal(asleep, night, 'she sleeps in the night'); assert.deepEqual([...does].sort(), ['drink', 'forage', 'sit', 'sleep', 'tend', 'walk', 'watch'])
  assert.equal(new Set(days).size, days.length)
  // Food is scarce in winter, so she looks for it longer. In the rain nobody lights a fire.
  for (let d = 0; d < 48; d++) for (let h = 0; h < 24; h += 0.5) { const t = T0 + d * DAY + h * HOUR; if (smokes(o, t, SINCE)) assert(rainAt(t, SINCE) < 0.1 && hourOf(t) > 4) }
  const smoky = Array.from({ length: 48 * 24 }, (_, i) => T0 + i * HOUR).filter(t => smokes(o, t, SINCE)).length / 48
  assert(smoky > 2 && smoky < 8, `smoke for ${smoky} hours of a day`)
})

test('she goes on foot: no step is a jump, also when he comes, stays, runs after her and goes', t => {
  const { w, p, clock } = with_(t), s = w.state, luck = (n: number) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v) }
  for (const trust of [0, 14, 40, 50]) {
    p.file.being!.trust = trust; p.file.shown = { ...shown(), wary: 1 - trust / 100 }; p.file.day = undefined
    let last: Pt | undefined, at: Pt = [place.camp[0] + 40, place.camp[1]]
    for (let i = 0; i < 6000; i++) {
      clock.now = T0 + 5 * DAY + trust * DAY + i * 4000
      if (i % 40 === 0) { const h = otherAt(p.file.shown!, clock.now, s), r = luck(i) < 0.3 ? 60 : 12 * luck(i + 1), a = 6.28 * luck(i + 2); at = luck(i + 3) < 0.3 ? [h.x + Math.sin(a) * 3, h.z + Math.cos(a) * 3] : [place.camp[0] + Math.sin(a) * r, place.camp[1] + Math.cos(a) * r]; stand(s, at); if (luck(i + 4) < 0.3) s.activity = { kind: 'walk', path: [at, [h.x, h.z]], start: clock.now, to: 'x' } }
      if (i % 10 === 0) p.pulse(s, clock.now)
      const h = otherAt(p.file.shown!, clock.now, s)
      if (last) assert(off(last, [h.x, h.z]) < 3.2, `trust ${trust}, step ${i}: ${off(last, [h.x, h.z])} m in four seconds`)
      assert(!isWet(h.x, h.z)); last = [h.x, h.z]
    }
  }
})

test('her camp only grows, by its days', () => {
  const o = shown(); let had = new Map<string, number>()
  for (let t = T0 - DAY; t < T0 + 30 * DAY; t += HOUR) {
    const all = campAt(o, t), is = new Map<string, number>(all.map(c => [c.what, c.done]))
    for (const [k, v] of had) assert((is.get(k) ?? -1) >= v, `${k} gets less`)
    for (const c of all) assert(off([c.x, c.z], o.camp) < ROOM && c.done > 0 && c.done <= 1)
    had = is
  }
  const names = (d: number) => campAt(o, T0 + d * DAY).map(c => c.what)
  assert.deepEqual(campAt(o, T0 - 1), []); assert.deepEqual(names(0), ['fire ring', 'bed of leaves']); assert(!names(2).includes('frame') && names(4).includes('frame') && !names(5).includes('cover') && names(7).includes('cover') && !names(11).includes('drying rack') && names(13).includes('drying rack')); assert.deepEqual(names(20), names(300))
})

test('he sees the smoke only in the light, in clear air, under the open sky and with nothing before it', t => {
  const { w } = with_(t), s = w.state, o = shown()
  const spots = Array.from({ length: 400 }, (_, i): Pt => [LAND.at[0] + ((i % 20) - 10) * 3, LAND.at[1] + (Math.floor(i / 20) - 10) * 3]).filter(p => !blocked(...p)), clear = spots.find(p => opens(p, o.camp))!, shut = spots.find(p => !opens(p, o.camp))!
  assert(clear && shut, 'from some spots, and not from all')
  const day = when(T0 + DAY, t => smokes(o, t, s) && isLight(t, s) && mist(t, s) < 0.1), dark = when(T0 + DAY, t => smokes(o, t, s) && !isLight(t, s))
  stand(s, clear); assert(seesSmoke(o, s, day)); assert(!seesSmoke(o, s, dark)); assert(!seesSmoke(o, s, when(T0 + DAY, t => rainAt(t, s) > 0.2 && isLight(t, s)))); assert(!seesSmoke(o, s, when(T0 + DAY, t => isLight(t, s) && fireAt(o, t, s) !== 'burns')))
  stand(s, shut); assert(!seesSmoke(o, s, day))
  const h = shelter(w); stand(s, clear); s.built = s.built.map(b => ({ ...b, x: b.x + clear[0] - h.x, z: b.z + clear[1] - h.z })); assert(!seesSmoke(o, s, day), 'under his roof')
})

test('off is nothing. On, she comes after one whole day, in his sleep, and there is one file', t => {
  const none = life(t, ['drive']); none.w.describe(); none.w.save(); assert.equal(none.w.grown.part('other'), undefined); assert(!existsSync(join(none.dir, 'other.json')))
  const { w, dir, clock, p } = life(t), s = w.state
  for (let i = 0; i < 3000 && p.file.place === undefined; i++) p.pulse(s, clock.now)
  assert(p.file.place); assert.equal(p.shows(), undefined)
  clock.now += DAY + HOUR; p.pulse(s, clock.now); assert.equal(p.shows(), undefined, 'he is awake')
  s.activity = { kind: 'sleep', start: clock.now, until: clock.now + 5 * HOUR, bed: false }; p.pulse(s, clock.now)
  const is = p.shows(); assert(is && is.came === clock.now); p.pulse(s, clock.now + HOUR); assert.equal(p.shows(), is, 'the same object')
  assert(off(is.camp, homeOf(s)) >= LEAST); w.save(); const file = JSON.parse(readFileSync(join(dir, 'other.json'), 'utf8')) as OtherFile; assert.equal(file.v, 1); assert.deepEqual(new Other({ dir, body: {} as never }).shows(), is)
})

test('the search makes a few pieces of the land in one step, and after a restart it goes on from where it was', t => {
  openLand(landOf(27)); const land = terrain(), piece = land.piece.bind(land), at = { made: 0, most: 0, steps: 0 }
  land.piece = (i, j) => { if (!land.has(i, j)) at.made++; return piece(i, j) }
  t.after(() => { land.piece = piece })
  const s = bare(landOf(27)); let far = unsought(s), work = campAhead(s, far), end: Found | undefined
  for (let n = 1; ; n++) {
    at.made = 0; const r = work.next(); at.most = Math.max(at.most, at.made); at.steps++
    if (r.done) { end = r.value; break }
    if (n % 400 === 0) { const was = far.looked + far.tried; far = JSON.parse(JSON.stringify(far)); work = campAhead(s, far); if (n >= 1200) assert(was > 0, 'it keeps what it has done') }
    assert(n < 20_000, 'it ends')
  }
  assert(at.most <= 5, `${at.most} pieces in one step`)
  openLand(landOf(27)); assert.deepEqual(end, search(bare(landOf(27))), 'the same place as without a stop')
})

test('what the search has done is in his folder at once, and the next start of the program goes on with it', t => {
  const { w, dir, clock, p } = life(t), s = w.state
  for (let i = 0; i < 3000 && !p.file.sought?.looked; i++) p.pulse(s, clock.now)
  assert(p.file.sought!.looked > 0 && p.file.place === undefined); w.save()
  const next = new Other({ dir, body: w.grown.parts.length ? ({ changed() {} } as never) : ({} as never) }), had = next.file.sought!.looked
  assert(had > 0); for (let i = 0; i < 3000 && next.file.place === undefined; i++) next.pulse(s, clock.now)
  assert.deepEqual(next.file.place!.camp, place.camp); assert.equal(next.file.sought, undefined)
})

test('her camp is not she, he does not walk into her, and nothing of his stands in her things', t => {
  const { w, p, clock } = with_(t, { knows: { camp: T0, her: T0 } }), s = w.state
  clock.now = when(T0 + 3 * DAY, t => hourOf(t) > 7 && otherAt(shown(), t, s).does === 'sit' && isLight(t, s)); stand(s, [place.camp[0] + 14, place.camp[1]])
  const her = otherAt(shown(), clock.now, s)
  for (const words of ['her camp', 'the camp of the raccoon', 'the other raccoon camp', 'her fire']) { assert.equal(p.way(words, s, clock.now)!.name, 'the camp', words); assert.match(keep(p.look(words, s, clock.now))!, /ring of stones/, words) }
  const way = p.way('raccoon', s, clock.now)!; assert.equal(way.name, 'the raccoon'); assert(Math.abs(off(way.to, [her.x, her.z]) - 1.6) < 0.01)
  assert(isFact(keep(p.hers({ x: place.camp[0] + 3, z: place.camp[1] }))!)); assert.equal(p.hers({ x: place.camp[0] + 9, z: place.camp[1] }), undefined)
  stand(s, [place.camp[0] + 4, place.camp[1]]); s.carry = { pole: { n: 4, old: 0, wet: 0 }, stick: { n: 12, old: 0, wet: 0 } }
  const says = w.making.tries.attempt({ action: 'lean', things: ['pole', 'stick'], idea: 'a shelter of leaning sticks' }); assert.match(says, /ring of stones and the bed of leaves are here/); assert.equal(s.built.length, 0)
})

test('from far away he does not know if ash is warm, and her smoke is far off', t => {
  const { w, p } = with_(t), s = w.state, now = when(T0 + DAY, t => fireAt(shown(), t, s) === 'warm' && isLight(t, s))
  stand(s, [place.camp[0] + 15, place.camp[1]]); assert.match(keep(p.look('camp', s, now))!, /with ash,/)
  stand(s, [place.camp[0] + 7, place.camp[1]]); assert.match(keep(p.look('camp', s, now))!, /with warm ash,/)
  const smoke = when(T0 + DAY, t => seesSmoke(shown(), s, t)); assert.match(keep(p.look('smoke', s, smoke))!, /^The smoke is thin and grey/, 'he stands beside it')
})

test('the smoke: at most four times, three days apart, and never again when he knows the camp', t => {
  const { w, dir, p } = with_(t), s = w.state, voice = new Said(dir), at: number[] = []
  stand(s, Array.from({ length: 400 }, (_, i): Pt => [LAND.at[0] + ((i % 20) - 10) * 3, LAND.at[1] + (Math.floor(i / 20) - 10) * 3]).find(q => !blocked(...q) && opens(q, place.camp))!)
  for (let now = T0 + DAY; now < T0 + 30 * DAY; now += HOUR / 2) { const [line] = voice.lines([p], s, now); if (line) { keep(line); assert.match(line, /^Far off, (beyond the (stream|water), |behind the tall rocks, )?a thin line of smoke stands over the (trees|land)\.$/); at.push(now) } voice.told(now) }
  assert.equal(at.length, 4); for (let i = 1; i < 4; i++) assert(at[i]! - at[i - 1]! >= 3 * DAY)
  const other = with_(t, { knows: { camp: T0 } }); stand(other.w.state, [s.x, s.z])
  for (let now = T0 + DAY; now < T0 + 9 * DAY; now += HOUR) assert.deepEqual(other.p.tell(other.w.state, now), [])
})

test('a life that follows the smoke sees prints, the camp and her, in this order', t => {
  const { w, clock, p } = with_(t), s = w.state, heard: string[] = [], events: string[] = [], well = () => Object.assign(s.body, { food: 90, water: 90, health: 95, warm: 80 })
  w.on('event', (e: string) => events.push(e))
  stand(s, Array.from({ length: 400 }, (_, i): Pt => [LAND.at[0] + ((i % 20) - 10) * 3, LAND.at[1] + (Math.floor(i / 20) - 10) * 3]).find(q => !blocked(...q) && opens(q, place.camp))!)
  clock.now = when(T0 + 2 * DAY, t => seesSmoke(p.shows()!, s, t) && isLight(t + 3 * HOUR, s)); s.body.at = clock.now
  assert.equal(p.find('camp', s, clock.now), undefined, 'he does not know it yet'); assert.equal(p.look('camp', s, clock.now), undefined); assert.match(keep(p.look('smoke', s, clock.now))!, /^The smoke far off is thin and grey/)
  const told = () => { for (let i = 0; i < 2; i++) { const f = p.tell(s, clock.now).sort((a, b) => b.weight - a.weight)[0]; if (f && !heard.includes(f.text)) { heard.push(keep(f.text)); p.told([f.key], clock.now) } } }
  for (let i = 0; i < 12 && !p.file.knows.her; i++) {
    const way = p.way('smoke', s, clock.now)!; assert(way && off(way.to, [s.x, s.z]) <= 110)
    const end = findPath([s.x, s.z], way.to).at(-1)!; clock.now += 5 * MINUTE; stand(s, end); well(); p.pulse(s, clock.now); told()
    for (let k = 0; k < 20 && i > 2 && !p.file.knows.her && off(end, place.camp) < 9; k++) { clock.now += 15 * MINUTE; p.pulse(s, clock.now); told() } // he waits there
  }
  const order = ['Prints', 'ring of stones', 'raccoon'].map(x => heard.findIndex(h => (x === 'raccoon' ? /^A raccoon/ : new RegExp(x)).test(h)))
  assert(order.every(i => i >= 0) && order[0]! < order[1]! && order[1]! < order[2]!, heard.join(' | '))
  p.pulse(s, clock.now); assert(p.shows()!.known); assert(p.shows()!.near); assert.equal(p.file.times, 1)
  return new Promise<void>(r => setImmediate(() => { for (const e of ['Saw footprints in the ground', 'Saw a camp with a ring of stones', 'Saw a second raccoon']) assert(events.includes(e), e); r() }))
})

test('trust: three for a day with him, four less when he runs at her, and she goes less far away', t => {
  const { w, p, clock } = with_(t, { knows: { camp: T0, her: T0 } }), s = w.state, trust = () => p.file.being!.trust, far = (d: number): Pt => [place.camp[0] + d, place.camp[1]]
  const come = (day: number) => { clock.now = when(T0 + day * DAY, t => hourOf(t) > 7 && otherAt(shown(), t, s).does === 'sit' && isLight(t, s)); stand(s, far(9)); p.pulse(s, clock.now) }
  come(3); assert.equal(trust(), 3); const from = otherAt(shown(), clock.now, s)
  p.pulse(s, clock.now + 30 * MINUTE); p.pulse(s, clock.now + 3 * HOUR); assert.equal(trust(), 3, 'once a day')
  come(4); keep(p.look('raccoon', s, clock.now)); const now = clock.now + 10 * MINUTE, her = otherAt(p.shows()!, now, s)
  assert.equal(her.does, 'watch'); assert(off([her.x, her.z], far(9)) > 10, 'at the far edge'); assert(Math.abs(Math.atan2(Math.sin(her.heading - Math.atan2(far(9)[0] - her.x, far(9)[1] - her.z)), Math.cos(her.heading - Math.atan2(far(9)[0] - her.x, far(9)[1] - her.z)))) < 0.1, 'turned to him'); assert(from)
  come(5); assert.equal(trust(), 9); const h = otherAt(p.shows()!, clock.now, s), run = { kind: 'walk' as const, path: [far(9), [h.x, h.z] as Pt], start: clock.now, to: 'the raccoon' }
  s.activity = { ...run, soft: true }; p.pulse(s, clock.now); assert.equal(trust(), 9); s.activity = run; p.pulse(s, clock.now); p.pulse(s, clock.now); assert.equal(trust(), 5, 'once for one walk')
  assert(p.tell(s, clock.now).some(f => keep(f.text).startsWith('You come near fast')))
  for (const [was, reads] of [[30, /looks up and stays where she is/], [70, /sits|goes on|works|stays/]] as const) { p.file.being!.trust = was; p.file.shown = { ...shown(), wary: 1 - was / 100 }; come(was === 30 ? 9 : 10); const at = otherAt(shown(), clock.now, s), is = otherAt(p.shows()!, clock.now + 2 * MINUTE, s); assert.match(keep(p.look('the other raccoon', s, clock.now))!, reads); if (was === 30) assert(off([at.x, at.z], [is.x, is.z]) < 0.01) }
})

test('all her words are plain facts, at every hour and in every season', t => {
  for (const [knows, wary] of [[{}, 1], [{ camp: 1, her: 1 }, 1], [{ camp: 1, her: 1 }, 0.7], [{ her: 1 }, 0.3]] as const) {
    const { w, p } = with_(t, { knows, stood: [] }), s = w.state
    for (let i = 0; i < 700; i++) {
      const now = T0 + (i * 1.63 + 0.5) * HOUR * 1.7, near = i % 3 ? { at: now - (i % 5) * MINUTE, from: [place.camp[0] + 6, place.camp[1]] as Pt } : undefined
      p.file.shown = { ...shown(), wary, ...(near && { near }) }
      const h = otherAt(p.file.shown, now, s); stand(s, i % 2 ? [h.x + 3, h.z] : i % 7 ? [place.camp[0] + 6, place.camp[1]] : place.ways[0]!.at(-1)!)
      for (const f of p.tell(s, now)) keep(f.text)
      const had = { ...p.file.knows }
      for (const q of ['smoke', 'prints', 'camp', 'raccoon', 'bed of leaves']) keep(p.look(q, s, now))
      p.file.knows = had
    }
  }
  assert(said.size > 30, `${said.size}`)
  for (const text of said) for (const line of text.length > 200 ? text.split(/(?<=\.) /) : [text]) assert(isFact(line), line)
  if (process.env.SHOW) console.log([...said].sort().join('\n'))
})

test('prints are at her water only, his own words come first, and a wrong clock and a stop move nothing wrong', t => {
  const o = shown(); assert.deepEqual(printsAt(o, T0), []); const all = printsAt(o, T0 + DAY); assert(all.length <= 2 && all.every(p => off(p, LAND.at) > 60 && !isWet(...p) && off(p, place.spots[0]!) < 4))
  const { w, p } = with_(t, { knows: { camp: T0, her: T0 } }), s = w.state; stand(s, [place.camp[0] + 5, place.camp[1]])
  assert.equal(p.look('my camp', s, T0 + DAY), undefined); assert.equal(p.find('my camp', s, T0), undefined); assert.equal(p.look('tree', s, T0), undefined)
  p.file.shown = shown({ near: { at: T0 + 5 * DAY, from: [0, 0] } }); p.wentBack(T0 + 2 * DAY, 3 * DAY); assert.equal(p.shows()!.near!.at, T0 + 2 * DAY); assert.equal(p.shows()!.came, T0)
  p.held(DAY); assert.equal(p.shows()!.came, T0, 'she lives on by the clock')
})

test('it is quick', t => {
  const { w, p, clock } = with_(t), s = w.state; stand(s, [place.camp[0] + 9, place.camp[1]])
  const pulse = quiet(() => { for (let i = 0; i < 200; i++) p.pulse(s, clock.now + 2 * DAY + i * 10 * MINUTE) }) / 200, tell = quiet(() => { for (let i = 0; i < 200; i++) { s.x += 0.6 * (i % 2 ? 1 : -1); p.tell(s, clock.now + 2 * DAY + i * MINUTE) } }) / 200, pose = quiet(() => { for (let i = 0; i < 2000; i++) otherAt(p.shows()!, T0 + 3 * DAY + i * 16, s) }) / 2000
  assert(pulse < 0.3, `pulse ${pulse}`); assert(tell < 2, `tell ${tell}`); assert(pose < 0.02, `pose ${pose}`)
  assert.equal(dayOf(T0 + DAY), dayOf(T0) + 1)
})

const ALL: Grow[] = ['hangs', 'learns', 'sprout', 'lore', 'trails', 'other', 'swift']
/** The same life with all parts on. */
const allOn = (t: TestContext, more: Partial<OtherFile> = {}) => { const all = life(t, ALL), from = with_(t, more).p.file; setGrow(ALL); Object.assign(all.p.file, structuredClone(from)); all.w.state.born = T0 - 12 * DAY; return all }
/** Where he lives and can see her smoke. */
const sight = () => Array.from({ length: 400 }, (_, i): Pt => [LAND.at[0] + ((i % 20) - 10) * 3, LAND.at[1] + (Math.floor(i / 20) - 10) * 3]).find(q => !blocked(...q) && opens(q, place.camp))!

test('a broken file costs him no hour: the start goes on, she has the same place again, and what he heard of her he still knows', t => {
  const { w, dir, clock, p } = allOn(t), s = w.state; clock.now = T0 + 9 * DAY; s.body.at = clock.now; Object.assign(p.file, { knows: { smoke: T0 + DAY, camp: T0 + 2 * DAY }, times: 4, being: { ...p.file.being!, trust: 40, met: true } })
  w.grown.said!.heard(p, ['other smoke'], T0 + DAY); w.grown.said!.heard(p, ['other camp'], T0 + 2 * DAY); w.changed('Sat down'); w.save(); w.stop()
  const age = w.state.events.length
  for (const bad of ['{"v":1,"since":17', 'null', '[]', '']) {
    for (const f of ['other.json', ...(bad ? [] : ['learns.json', 'sprout.json', 'lore.json', 'trails.json', 'swift.json'])]) writeFileSync(join(dir, f), bad)
    const next = new World(dir, () => clock.now, { now: () => clock.now, after: () => () => {}, wait: () => Promise.resolve() }), o = next.grown.part<Other>('other')!, n = next.state
    assert(next.state.events.length >= age && n.born === s.born, 'all of his life is there'); n.activity = { kind: 'idle' }
    for (let i = 0; i < 4000 && !o.file.place; i++) o.pulse(n, clock.now)
    assert.deepEqual(o.file.place!.camp, place.camp); assert.deepEqual(o.file.knows, { smoke: T0 + DAY, camp: T0 + 2 * DAY })
    n.activity = { kind: 'sleep', start: clock.now, until: clock.now + HOUR } as State['activity']; o.pulse(n, clock.now)
    const she = o.shows()!; assert.deepEqual(she.camp, place.camp); assert.equal(she.came, T0 + DAY, 'her camp is as old as he knows it'); assert(she.known); assert.equal(she.wary, 1, 'she does not know him any more'); assert(!o.file.back)
    n.activity = { kind: 'idle' }; stand(n, sight()); for (let h = 0; h < 48; h++) assert(!o.tell(n, clock.now + h * HOUR).some(f => f.key === 'other smoke'), 'the smoke is nothing new')
    next.stop()
  }
})

test('with all parts on her smoke comes before the facts of each day, and not when a need hurts', t => {
  const { w, clock, p } = allOn(t), s = w.state; stand(s, sight()); clock.now = when(T0 + 2 * DAY, at => seesSmoke(p.shows()!, s, at) && isLight(at, s))
  const daily = (key: string, text: string, weight: number) => ({ key, text, weight }), lore = w.grown.part('lore')!, trails = w.grown.part('trails')!, hangs = w.grown.part('hangs')!, swift = w.grown.part('swift')!
  for (const [o, f] of [[lore, daily('a', 'You know where reeds grew when you last were there, near a pool.', 0.3)], [trails, daily('b', 'A line of bare earth goes from your shelter to the pool. Your own feet made it.', 0.6)], [hangs, daily('c', 'The herbs under your roof are dry. They are small, hard and light.', 0.6)], [swift, daily('d', 'The stone axe goes through the wood in a few strokes.', 0.5)]] as const) o.tell = () => [f]
  const lines = w.grown.facts(s, clock.now, false); assert.match(lines[0]!, /thin line of smoke/); assert(lines.length <= 3)
  assert.deepEqual(w.grown.facts(s, clock.now, true), []); w.grown.said!.told(clock.now); assert.equal(p.file.smokes, 0, 'it did not reach him, so it comes later'); assert.match(w.grown.facts(s, clock.now, false)[0]!, /smoke/)
})

test('what she does is not his: no path, no place that he knows, no end of a question, and nothing of him in her camp', t => {
  const { w, clock, p } = allOn(t, { knows: { smoke: T0, camp: T0, her: T0 } }), s = w.state, [x, z] = place.camp
  s.taken = {}; stand(s, [x + ROOM + 3, z]); w.changed()
  const day = when(T0 + 3 * DAY, at => isLight(at, s)), wear = () => JSON.stringify(w.grown.part<Trails>('trails')!.file?.wear ?? {}), was = [wear(), JSON.stringify(w.grown.part<Lore>('lore')!.file.spots), JSON.stringify(s.taken)]
  for (let i = 0; i < 40; i++) { clock.now = day + i * 15 * MINUTE; Object.assign(s.body, { at: clock.now, food: 95, water: 95, warm: 95, health: 100 }); for (const o of w.grown.parts) o.pulse?.(s, clock.now) }
  assert.equal(wear(), was[0], 'only his own steps wear the ground'); assert.equal(JSON.stringify(w.grown.part<Lore>('lore')!.file.spots), was[1]); assert.equal(JSON.stringify(s.taken), was[2])
  for (let i = 0; i < 5; i++) { const says = 'The other raccoon digs in the ground.'; assert.equal(w.asks('look', 'raccoon', says), says) }
  // He went behind a tree there for many days, and he wants to hang something up under her leaves.
  const green = w.grown.part<Sprout>('sprout')!; for (let i = 0; i < 9; i++) { Object.assign(s, { x: x + 2, z }); green.pulse(s, clock.now + i, 'Went behind a tree') }
  green.pulse(s, clock.now + 2 * HOUR); assert(!green.shows()?.lush.some(([a, b]) => off([a, b], place.camp) < ROOM)); assert(!green.tell(s, clock.now).some(f => /thick and dark/.test(f.text)))
  s.built = []; s.activity = { kind: 'idle' }; s.carry = { herbs: { n: 3, old: 0, wet: 0 } } as State['carry']; w.making.tries.attempt({ action: 'hang', things: ['3 herbs'], on: 'roof', idea: 'hang the herbs under her roof' }); assert(!s.heaps.some(h => h.in)); assert(p.hers({ x, z }))
})
