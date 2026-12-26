/** The land answers how he lives: thick green where he feeds it, and places that come back sooner or later. */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, test, type TestContext } from 'node:test'
import * as THREE from 'three'
import { LAND, SOURCES, TREES } from './home.ts'
import { quiet } from './quick.ts'
import { isFact } from '../src/server/said.ts'
import type { Sprout as Part } from '../src/server/sprout.ts'
import type { Learns } from '../src/server/learns.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { setGrow, type Grow } from '../src/shared/grow.ts'
import { connected, ground } from '../src/shared/land.ts'
import { amountAt, KINDS, MATERIALS, sourcesNear, type Material, take, type Source, type Taken } from '../src/shared/nature.ts'
import { answer, CUT, feed, fedNear, fresh, greenWords, HALF, left, lushOf, MOST_FED, MOST_TOOK, placeWords, rate, since, takes, THICK, type SproutFile } from '../src/shared/sprout.ts'
import type { State } from '../src/shared/state.ts'
import { MOST, onPath, Sprout as Layer, tufts } from '../src/web/sprout.ts'

const T0 = (() => { const t = Date.UTC(2026, 10, 2); return t + until(10, t) })()
afterEach(() => setGrow([]))
const newDir = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-sprout-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
const life = (t: TestContext, grow: Grow[] = ['sprout'], dir = newDir(t)) => {
  setGrow(grow)
  const clock = { now: T0 }, w = new World(dir, () => clock.now, { now: () => clock.now, after: () => () => {}, wait: () => Promise.resolve() }), s = () => w.state
  t.after(() => w.stop())
  w.state.woke = T0; w.state.born = T0 - 12 * DAY // the warm part of his year
  /** He stands here, well fed, and nothing is in his paws. */
  const stand = (x: number, z: number) => { Object.assign(w.state, { x, z, carry: {}, activity: { kind: 'idle' } }); Object.assign(w.state.body, { food: 95, water: 95, warm: 95, health: 100 }) }
  return { w, clock, dir, s, stand, p: w.grown.part<Part>('sprout')! }
}
const reed = SOURCES.find(o => o.what === 'reed') ?? SOURCES.find(o => CUT.has(o.what))!, herb = SOURCES.find(o => CUT.has(o.what) && !SOURCES.some(p => p !== o && p.what === o.what && Math.hypot(p.at[0] - o.at[0], p.at[1] - o.at[1]) < 5))!
const row = (all: boolean[], id = 'a') => all.reduce((f, a, i) => takes(f, id, a, T0 + i * DAY), fresh())

test('the rate goes from 0.7 to 1.3, a change of habit begins again, and one visit counts once', () => {
  assert.equal(rate(fresh(), 'a'), 1)
  assert.deepEqual([1, 2, 3, 9].map(n => rate(row(Array(n).fill(true)), 'a')), [0.9, 0.8, 0.7, 0.7]); assert.deepEqual([1, 2, 3, 9].map(n => rate(row(Array(n).fill(false)), 'a')), [1.1, 1.2, 1.3, 1.3])
  assert.equal(rate(row([true, true, true, false]), 'a'), 1.1)
  let f = row([false, false]); for (const [i, all] of [false, false, true].entries()) f = takes(f, 'a', all, T0 + 5 * DAY + i * HOUR)
  assert.equal(f.took.a!.bare, 1); assert.equal(f.took.a!.some, 0, 'he took until nothing was left')
})

test('what the ground got: half is gone in 20 of his days, and the lists have an end', () => {
  let f: SproutFile = fresh()
  for (let i = 0; i < 8; i++) f = feed(f, 1.1, 1.2, T0)
  assert.equal(Object.keys(f.fed).length, 1); assert.equal(fedNear(f, 1, 1, 1, T0).n, 8); assert(Math.abs(left(Object.values(f.fed)[0]!, T0 + HALF * DAY) - 4) < 1e-9)
  assert.equal(lushOf(f, T0).lush[0]![2], 1); assert.equal(lushOf(f, T0 + 100 * DAY).lush.length, 0); assert.equal(lushOf(f, T0).key, lushOf(f, T0 + HOUR).key)
  for (let i = 0; i < 400; i++) { f = feed(f, i * 2 + 9, 0, T0 + i); f = takes(f, `k${i}`, true, T0 + i) }
  assert.equal(Object.keys(f.fed).length, MOST_FED); assert(f.fed['0,0'], 'the thickest stays'); assert.equal(Object.keys(f.took).length, MOST_TOOK); assert(!f.took.k0 && f.took.k399)
  const shown = lushOf(f, T0 + 400); assert(shown.lush.length <= 60); assert(JSON.stringify(shown).length < 8000)
})

test('the time of a take moves so that nothing stands there again at once, by 30 parts of 100 at most', () => {
  const s = { born: T0 - 12 * DAY } as State
  for (const what of CUT) {
    const o = SOURCES.find(o => o.what === what), { most, back } = KINDS[what]
    for (const r of [0.7, 1, 1.3]) for (let rest = 0; rest < most; rest++) {
      const at = since({ at: T0, left: rest, what }, what, r, T0)
      assert(Math.abs(at - T0) <= 0.3 * back * DAY + 1, what); if (r === 1) assert.equal(at, T0)
      if (o) assert.equal(amountAt(o, { [o.id]: { at, left: rest, what } }, T0, s) <= rest, true, `${what} ${r} ${rest}`)
    }
  }
})

test('who takes each piece as soon as it is there gets as much as the rate says, and no hungry one gets less', () => {
  for (const what of CUT) for (const keeps of [0, 1]) for (const later of [0, 0.4]) { // later: he comes again so long after the piece came, in parts of the time of one piece
    const { most, back } = KINDS[what], each = (back * DAY) / most, grown = (t: Taken[string], now: number) => t.left + Math.max(0, now - t.at) / each
    let f = fresh(), t: Taken[string] = { at: T0, left: keeps }, now = T0, from = 0, n = 0
    for (let i = 0; i < 60; i++) {
      while (grown(t, now) < keeps + 1) now += each / 200
      now += later * each
      const a = answer(f, 'a', { at: now, left: keeps }, what, t, now); f = a.f; t = { at: a.at, left: keeps }
      if (i === 9) from = now; else if (i > 9) n++
    }
    const usual = 1 / (1 + later), got = n / ((now - from) / each)
    assert(got > 0.69 * usual && got < 1.32 * usual, `${what} ${keeps ? 'leaves some' : 'takes all'}: ${got / usual} of the usual`)
  }
})

test('what he left some of a moment ago does not lose what it had got, and what he then empties waits', () => {
  let f = fresh(); for (let i = 0; i < 4; i++) f = takes(f, 'a', false, T0 + i * 10 * DAY)
  const now = T0 + 40 * DAY, one = answer(f, 'a', { at: now, left: 4 }, 'reed', { at: T0 + 30 * DAY, left: 5 }, now), two = answer(one.f, 'a', { at: now + 60_000, left: 3 }, 'reed', { at: one.at, left: 4 }, now + 60_000)
  assert(one.at < now); assert(Math.abs(now - one.at - (now + 60_000 - two.at)) < 60_000)
  f = row([true, true, true]); const some = answer(f, 'a', { at: now, left: 2 }, 'reed', undefined, now), all = answer(some.f, 'a', { at: now + 60_000, left: 0 }, 'reed', { at: some.at, left: 2 }, now + 60_000)
  assert.equal(all.at, now + 60_000 + 0.3 * KINDS.reed.back * DAY)
})

test('a life that empties a place gets it back later than one that leaves some, and one without the part is between them', t => {
  const full = (grow: Grow[], all: boolean) => {
    const { w, clock, s, stand } = life(t, grow), { most, back } = KINDS[reed.what]
    for (let i = 0; i < 5; i++) { // through his own paws, with so many days between them that it is full again
      stand(...reed.at); w.making.tries.gather(KINDS[reed.what].many, all ? undefined : 2)
      assert.equal(amountAt(reed, s().taken, clock.now, s()), all ? 0 : most - 2, 'as much is left as he left')
      if (i < 4) { clock.now += 2 * back * DAY; w.state.body.at = clock.now; w.state.born = clock.now - 12 * DAY }
    }
    const from = clock.now; let days = 0
    while (amountAt(reed, s().taken, from + days * DAY, { ...s(), born: from + days * DAY - 12 * DAY }) < most) days += 0.05
    w.stop(); return days / (all ? most : 2)
  }
  const bare = full(['sprout'], true), usual = full([], true), some = full(['sprout'], false)
  assert(bare > usual * 1.25 && bare < usual * 1.35, `${bare} ${usual}`); assert(some < usual * 0.8, `${some} ${usual}`)
})

test('he sees it when he stands there: thick green behind his tree, and reeds that are few or many', t => {
  const { w, clock, s, stand, p, dir } = life(t), tree = TREES.find(o => o.model === 'great') ?? TREES[0]!, by = (d: number): [number, number] => [tree.x + tree.trunk + d, tree.z]
  assert(!existsSync(join(dir, 'sprout.json'))); assert.equal(p.shows(), undefined)
  stand(...by(0.4)); assert.deepEqual(p.tell(s(), clock.now), [])
  for (let i = 0; i < 5; i++) w.changed('Went behind a tree')
  assert.deepEqual(p.tell(s(), clock.now), []); const few = p.shows()!; assert.equal(few.lush.length, 1); assert.equal(p.shows(), few)
  w.changed('Relieved himself'); w.changed('Went behind a tree'); assert.equal(THICK, 6)
  const [fact] = p.tell(s(), clock.now); assert.match(fact!.text, /^The grass stands thick and dark behind the /); assert.notEqual(p.shows(), few)
  assert.equal(p.tell(s(), T0 + until(1, T0)).length, 0, 'not in the dark'); assert.equal(p.tell(s(), T0 + 8 * DAY).length, 0, 'he does not go there any more')
  stand(tree.x + 30, tree.z); assert.deepEqual(p.tell(s(), clock.now), [])
  s().built = [{ x: by(0.4)[0], z: by(0.4)[1] } as State['built'][number]]; w.changed('Went behind a tree'); assert(!p.shows()!.lush.some(([x]) => Math.abs(x - by(0.4)[0]) < 1), 'nothing grows through what he built')
  stand(...by(0.4)); assert.deepEqual(p.tell(s(), clock.now), [], 'and he hears of no grass that is not there'); s().built = []; w.changed('Went behind a tree'); assert.equal(p.tell(s(), clock.now).length, 1)
  // A place that he empties each time.
  const visit = (many?: number) => { clock.now += 2 * KINDS[herb.what].back * DAY; s().body.at = clock.now; s().born = clock.now - 12 * DAY; stand(...herb.at); w.making.tries.gather(KINDS[herb.what].many, many) }, says = (now = clock.now) => p.tell(s(), now).filter(f => f.again).map(f => f.text)
  for (let i = 0; i < 3; i++) visit(); assert.deepEqual(says(), [], 'nothing is there, and he hears that elsewhere')
  let at = clock.now; while (!amountAt(herb, s().taken, at, s())) at += DAY / 3; while (says(at).length === 0 && at < clock.now + 20 * DAY) at += HOUR
  assert.deepEqual(says(at), [placeWords(herb.what, true)])
  for (let i = 0; i < 3; i++) visit(1); at = clock.now; while (!says(at).length && at < clock.now + 9 * DAY) at += HOUR
  assert.deepEqual(says(at), [placeWords(herb.what, false)])
  s().born = clock.now - 41 * DAY; assert.deepEqual(says(), [], 'in the winter it is the season')
})

test('"each time" is about all of this kind that stands there together', t => {
  const all = sourcesNear(LAND.at, 150).filter(o => CUT.has(o.what)), near = (o: Source, r: number) => all.filter(p => p !== o && p.what === o.what && Math.hypot(p.at[0] - o.at[0], p.at[1] - o.at[1]) < r), pair = all.filter(o => o.what !== 'vine' && Math.hypot(o.at[0] - LAND.at[0], o.at[1] - LAND.at[1]) < 140 && near(o, 4).length === 1 && near(o, 4.5).length === 1).map(o => [o, near(o, 4)[0]!] as const)[0]!, [a, b] = pair, dir = newDir(t)
  const hears = (took: SproutFile['took'], left: [number, number]) => {
    writeFileSync(join(dir, 'sprout.json'), JSON.stringify({ v: 1, fed: {}, took })); const { p, s, stand, clock, w } = life(t, ['sprout'], dir); stand(...a.at)
    s().taken = Object.fromEntries(pair.map((o, i) => [o.id, { at: clock.now, left: left[i]!, what: o.what }])); const all = p.tell(s(), clock.now).map(f => f.text); w.stop(); return all
  }
  const bare = { bare: 3, some: 0, at: T0 }, some = { bare: 0, some: 3, at: T0 }, { most } = KINDS[a.what]
  assert.deepEqual(hears({ [a.id]: bare, [b.id]: bare }, [1, 0]), [placeWords(a.what, true)]); assert.deepEqual(hears({ [a.id]: bare }, [0, most]), []); assert.deepEqual(hears({ [a.id]: bare }, [0, 1]), [])
  assert.deepEqual(hears({ [a.id]: some }, [most, most]), [placeWords(a.what, false)]); assert.deepEqual(hears({ [a.id]: some, [b.id]: bare }, [most, most]), [])
})

test('what an animal took is no visit of his, and it keeps its time', t => {
  const { w, p, s, clock } = life(t, ['learns', 'sprout']), learns = w.grown.part<Learns>('learns')!; w.changed()
  const gone = (id: string, what: Material) => { clock.now += DAY; s().body.at = clock.now; s().taken = { ...s().taken, [id]: { at: clock.now, left: 0, what } } }
  for (let i = 0; i < 4; i++) { learns.took(herb.id, clock.now + DAY); gone(herb.id, herb.what); w.changed() }
  assert.equal(p.rate(herb.id), 1); assert.equal(s().taken[herb.id]!.at, clock.now); assert.deepEqual(Object.keys(s().taken[herb.id]!), ['at', 'left', 'what'])
  gone(herb.id, herb.what); w.changed(); assert.equal(p.rate(herb.id), 0.9, 'and this one he took himself'); assert(s().taken[herb.id]!.at > clock.now)
})

test('all words are facts', () => {
  const all = [greenWords(true), greenWords(false), ...MATERIALS.flatMap(m => [placeWords(m, true), placeWords(m, false)])].filter(t => t !== undefined)
  assert.equal(all.length, 2 + 2 * CUT.size); for (const t of all) assert(isFact(t), t)
})

test('its file: it stays over a new start, an unknown field too, and a clock that goes back takes its times along', t => {
  const dir = newDir(t), file = join(dir, 'sprout.json'); writeFileSync(file, JSON.stringify({ v: 1, more: 7, took: { a: { bare: 3, some: 0, at: T0 } } }))
  const { w, p, s, stand } = life(t, ['sprout'], dir); assert.equal(p.rate('a'), 0.7); stand(LAND.at[0], LAND.at[1])
  s().taken = { [reed.id]: { at: T0, left: 0, what: reed.what } }; p.wentBack(T0, HOUR); w.changed(); assert.equal(p.rate(reed.id), 1, 'what was there before the start is no new take')
  w.changed('Went behind a tree'); w.save(); const f = JSON.parse(readFileSync(file, 'utf8')) as SproutFile & { more: number }
  assert.equal(f.more, 7); assert.equal(Object.keys(f.fed).length, 1); p.wentBack(T0 - HOUR, HOUR); w.save()
  assert.equal(Object.values((JSON.parse(readFileSync(file, 'utf8')) as SproutFile).fed)[0]!.at, T0 - HOUR)
})

test('off is nothing, and a take keeps its time', t => {
  const { w, dir, s, stand, clock } = life(t, []); stand(...reed.at); w.making.tries.gather(KINDS[reed.what].many); w.changed('Went behind a tree'); w.save()
  assert.equal(s().taken[reed.id]!.at, clock.now); assert(!existsSync(join(dir, 'sprout.json'))); assert.deepEqual(w.next, {})
})

test('a pulse is fast, also with full lists', t => {
  const { p, s, clock } = life(t), taken: Taken = {}
  for (let i = 0; i < 300; i++) { s().x = i * 2; p.pulse(s(), clock.now + i, 'Went behind a tree'); taken[`${i},0:0`] = { at: T0, left: 0, what: 'reed' } }
  s().taken = taken; p.pulse(s(), clock.now + 400)
  let n = 0; const ms = quiet(() => { for (let i = 0; i < 100; i++) p.pulse(s(), clock.now + 500 + ++n * HOUR) }) / 100; assert(ms < 2, `${ms} ms`)
})

test('the layer: one draw call, no plant in a trunk or on a bare path, more of the same when it gets thicker, and nothing far away', () => {
  const tree = TREES.find(o => connected(LAND.at, [o.x + o.trunk + 0.4, o.z]))!, [x, z] = [tree.x + tree.trunk + 0.35, tree.z], a = tufts([x, z, 0.3]), b = tufts([x, z, 1])
  assert(a.length >= 2 && b.length > a.length && b.length <= 8); assert.deepEqual(b.slice(0, a.length).map(o => [o.x, o.z]), a.map(o => [o.x, o.z])); for (const o of b) assert(Math.hypot(o.x - tree.x, o.z - tree.z) > tree.trunk)
  const path = (w: number) => ({ key: `${w}`, lines: [[[x - 5, z, w], [x + 5, z, w]] as [number, number, number][]] })
  assert(onPath(path(0.9), x, z + 0.3)); assert(!onPath(path(0.9), x, z + 0.7)); assert(!onPath(path(0.4), x, z)); assert(tufts([x, z, 1], path(0.9)).every(o => Math.abs(o.z - z) >= 0.5))
  const l = new Layer({}), c = new THREE.PerspectiveCamera(), many = Array.from({ length: 60 }, (_, i): [number, number, number] => [x + (i % 8), z + Math.floor(i / 8), 1])
  l.update(undefined, c, false); assert.equal(l.root.children.length, 0)
  c.position.set(x, 2, z); l.update({ key: 'a', lush: many }, c, false); assert.equal(l.root.children.length, 1)
  const m = l.root.children[0] as THREE.InstancedMesh; assert(m.visible && m.count > 60 && m.count <= MOST); assert(!Array.isArray(m.material))
  const { version } = m.instanceMatrix; l.update({ key: 'a', lush: many }, c, false); assert.equal(m.instanceMatrix.version, version, 'it is only made again when something changes')
  c.position.x += 200; l.update({ key: 'a', lush: many }, c, false); assert(!m.visible)
})

test('on a slope each tuft stands on the ground with all of its foot', () => {
  const lean = (o: { slope: [number, number] }) => Math.hypot(...o.slope), spots = Array.from({ length: 1600 }, (_, i) => [LAND.at[0] + (i % 40) * 3 - 60, LAND.at[1] + Math.floor(i / 40) * 3 - 60] as const).filter(([x, z]) => ground(x, z) > 0.2 && Math.abs(ground(x + 1, z) - ground(x - 1, z)) > 0.6), [x, z] = spots.find(([x, z]) => tufts([x, z, 1]).some(o => lean(o) > 0.3))!
  const l = new Layer({}), c = new THREE.PerspectiveCamera(), M = new THREE.Matrix4(), P = new THREE.Vector3(); c.position.set(x, 2, z); l.update({ key: 'a', lush: [[x, z, 1]] }, c, false)
  const m = l.root.children[0] as THREE.InstancedMesh, p = m.geometry.getAttribute('position'), uv = m.geometry.getAttribute('uv'); let high = -9
  for (let k = 0; k < m.count; k++) { m.getMatrixAt(k, M); for (let i = 0; i < p.count; i++) if (uv.getY(i) === 0) { P.fromBufferAttribute(p, i).applyMatrix4(M); high = Math.max(high, P.y - ground(P.x, P.z)) } }
  assert(high < 0.03, `${high} m over the ground`)
})
