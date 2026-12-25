/** His changes to the land: digging, filling, laying and colouring, over the edges of the areas, and their files. */
import assert from 'node:assert/strict'
import { chmodSync, cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import './tmp.ts'
import { Areas, MOST } from '../src/server/areas.ts'
import { forLife, unsaved } from '../src/server/keep.ts'
import { heal, keep } from '../src/server/revisions.ts'
import { parts } from '../src/server/upgrade.ts'
import { numbers } from '../src/shared/land.ts'
import { AREA, areaOf, changed, colour, COVERS, DEEPEST, dig, emptyArea, even, fileOf, fill, HIGHEST, highAt, isEmpty, lay, LOAD, N, reachOf, STEEPEST, type AreaFile } from '../src/shared/ground.ts'
import { STEP } from '../src/shared/terrain.ts'
import { eachCut } from './cut.ts'

const folder = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-ground-')); t.after(() => { chmodSync(d, 0o755); rmSync(d, { recursive: true, force: true }) }); return d }
const cm = (h: number | undefined) => Math.round((h ?? 0) * 100)
/** All loads that are missing (below 0) or too many (above 0) in these areas. */
const loads = (...all: AreaFile[]) => all.reduce((n, a) => n + Object.values(a.high).reduce((m, h) => m + cm(h), 0), 0)
/** Every height by its point in the whole land, and what is wrong with it. */
function look(all: AreaFile[]) {
  const h = new Map<string, number>(), at = (x: number, z: number) => h.get(`${x},${z}`) ?? 0
  for (const a of all) for (const [k, v] of Object.entries(a.high)) {
    const [x, z] = k.split(',').map(Number) as [number, number]
    assert(x >= 0 && z >= 0 && x < N && z < N, `${k} is not in its area`); assert(v !== 0 && v * 100 - cm(v) < 1e-9, `${v}`)
    h.set(`${a.i * N + x},${a.j * N + z}`, cm(v))
  }
  let low = 0, top = 0, steep = 0
  for (const [k, v] of h) { const [x, z] = k.split(',').map(Number) as [number, number]; low = Math.min(low, v); top = Math.max(top, v); for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) steep = Math.max(steep, Math.abs(v - at(x + p, z + q))) }
  return { low, top, steep, at, size: h.size }
}
const filesIn = (dir: string) => readdirSync(dir).filter(f => f.startsWith('area.')).map(f => JSON.parse(readFileSync(join(dir, f), 'utf8')) as AreaFile)
const digIn = (w: Areas, x: number, z: number, r: number, deep: number) => { let n = 0; w.change(x, z, r, a => { const o = dig(a, x, z, r, deep); n += o.earth; return o.area }); return n }
/** As a caller does it that knows nothing of areas: what is left goes on to the next call. */
const fillIn = (w: Areas, x: number, z: number, r: number, most: number) => { let left = most; w.change(x, z, r, a => { const o = fill(a, x, z, r, left); left -= o.used; return o.area }); return most - left }

test('a dig gives earth, and the same loads give back the same land', () => {
  const empty = emptyArea(0, 0), hole = dig(empty, 50, 60, 1.5, 0.4)
  assert(isEmpty(empty)); assert.equal(hole.earth, -loads(hole.area)); assert(Math.abs(highAt(hole.area, 50, 60) + 0.4) < 1e-9)
  assert(hole.earth * LOAD > 0.8 && hole.earth * LOAD < 1.8, `${hole.earth * LOAD} cubic metres`) // half of a round block of 0.4 m, more or less
  assert.deepEqual(fill(hole.area, 50, 60, 1.5, hole.earth), { area: empty, used: hole.earth })
  // On rough land too, as long as no limit was in the way.
  const { rr } = numbers(7)
  let rough = empty, same = 0
  for (let i = 0; i < 300; i++) rough = i % 2 ? dig(rough, rr(40, 60), rr(40, 60), rr(0.5, 3), rr(0.02, 0.3)).area : fill(rough, rr(40, 60), rr(40, 60), rr(0.5, 3), Math.round(rr(1, 400))).area
  for (let i = 0; i < 300; i++) {
    const x = rr(38, 62), z = rr(38, 62), r = rr(0.2, 3), deep = rr(0.05, 0.5), flat = dig(empty, x, z, r, deep), d = dig(rough, x, z, r, deep), back = fill(d.area, x, z, r, d.earth)
    if (d.earth !== flat.earth) { assert(d.earth < flat.earth); continue } // a limit
    same++; assert.deepEqual(back, { area: rough, used: d.earth })
  }
  assert(same > 200, `${same} without a limit`)
})

test('what cannot be done changes nothing, and gives back the same area', () => {
  const a = dig(emptyArea(0, 0), 9, 9, 1, 0.3).area
  for (const n of [0, -1, NaN]) { assert.equal(dig(a, 9, 9, 1, n).area, a); assert.equal(fill(a, 9, 9, 1, n).area, a); assert.equal(lay(a, 9, 9, 'stone', n).area, a) }
  assert.equal(dig(a, NaN, 9, 1, 1).area, a); assert.equal(dig(a, 500, 9, 1, 1).area, a); assert.equal(colour(a, 9, 9, 1, 'clear'), a); assert.equal(lay(a, 9, 9, '', 3).area, a)
  let deep = a, n = 0
  for (let i = 0; i < 50; i++) { const d = dig(deep, 9, 9, 4, 3); n += d.earth; deep = d.area }
  assert.equal(look([deep]).low, DEEPEST * 100); assert.deepEqual(dig(deep, 9, 9, 4, 3), { area: deep, earth: 0 }); assert(n > 0)
  let high = emptyArea(0, 0), put = 0; const o = fill(high, 9, 9, 2, 1e9); high = o.area; put = o.used
  assert.equal(put, loads(high)); assert.equal(look([high]).top, HIGHEST * 100); assert.equal(fill(high, 9, 9, 2, 5).area, high)
  for (const tiny of [0, 0.01]) assert.equal(dig(emptyArea(0, 0), 9.24, 9.24, tiny, 0.1).earth > 0, true) // however small, it finds a point
})

test('10 000 changes: the heights and the steepness stay inside the limits, and no earth is lost', t => {
  const w = new Areas(folder(t)), { rnd, rr } = numbers(11)
  let paws = 0, taken = 0
  // Around the corner of four areas, so that many of them go over an edge.
  for (let i = 0; i < 10_000; i++) {
    const x = rr(-8, 8), z = rr(-8, 8), r = rr(0.2, 2)
    if (rnd() < 0.5) { const n = digIn(w, x, z, r, rr(0.05, 1.5)); paws += n; taken += n } else paws -= fillIn(w, x, z, r, Math.round(rnd() * Math.min(paws, 3000)))
    if (i % 500 === 499) { const all = w.near(0, 0, 50), is = look(all); assert.equal(all.length, 4); assert.equal(paws, -loads(...all)); assert(is.low >= DEEPEST * 100 && is.top <= HIGHEST * 100 && is.steep <= STEEPEST * 100, JSON.stringify(is)) }
  }
  const is = look(w.near(0, 0, 50)); assert(taken > 1e5 && paws >= 0)
  assert.deepEqual([is.low, is.top, is.steep], [DEEPEST * 100, HIGHEST * 100, STEEPEST * 100], 'the limits were met')
})

test('the height is 0 outside, goes evenly between points, and has no jump at an edge or a corner, also beside an area without a file', t => {
  const a = dig(emptyArea(-1, 2), -100, 480, 2, 0.8).area, p = highAt(a, -100, 480), q = highAt(a, -99.5, 480)
  assert.equal(highAt(undefined, 1, 1), 0); assert.equal(highAt(a, -104, 480), 0); assert.equal(highAt(a, 100, 480), 0)
  assert(p < 0 && Math.abs(highAt(a, -99.875, 480) - (p * 0.75 + q * 0.25)) < 1e-12)
  for (const [x, z, mode] of [[0, 90, 'edge'], [AREA, -90, 'edge'], [0, 0, 'corner'], [-AREA, AREA, 'corner'], [0.5, 90, 'one side'], [0.3, 0.3, 'one side']] as const) {
    const w = new Areas(folder(t)), r = mode === 'one side' ? 0.4 : 2
    assert(digIn(w, x, z, r, 1) > 0); w.save()
    assert.equal(w.list().length, mode === 'edge' ? 2 : mode === 'corner' ? 4 : 1, `${mode} ${x},${z}`)
    const e = 1e-7
    let most = 0, deep = 0
    for (let s = -3; s < 3; s += 0.0625) for (const [u, v, du, dv] of [[Math.round(x), z + s, 1, 0], [x + s, Math.round(z), 0, 1]] as const) {
      for (const k of [0, -STEP]) { const at = [u + du * k, v + dv * k] as const; most = Math.max(most, Math.abs(w.high(at[0] - du * e, at[1] - dv * e) - w.high(at[0] + du * e, at[1] + dv * e))) }
      deep = Math.min(deep, w.high(u, v))
    }
    assert(deep < -0.2, `${mode}: ${deep}`); assert(most < 1e-5, `${mode}: a jump of ${most} m`) // 2.4 m for each metre at the most
    assert.equal(w.high(-1e-20, 90), w.high(0, 90)); assert.equal(new Areas(folder(t)).high(x, z), 0)
  }
})

test('a change over an edge is the same as one inside an area, for each kind of change', t => {
  const { rr } = numbers(5)
  for (const [ex, ez] of [[0, 77], [-AREA, 77], [77, AREA], [0, 0], [AREA, -AREA]] as const) {
    const w = new Areas(folder(t)), dx = ex - 96, dz = ez - 96; let one = emptyArea(0, 0), n = 0, laid = 0 // the same work, moved to the middle of one area
    for (let i = 0; i < 40; i++) {
      const x = Math.round(rr(92, 100) * 64) / 64, z = Math.round(rr(92, 100) * 64) / 64, r = rr(0.5, 3), deep = rr(0.1, 1.5)
      const d = dig(one, x, z, r, deep), f = fill(d.area, x + 1, z, r, d.earth >> 1); one = f.area
      const got = digIn(w, x + dx, z + dz, r, deep); assert.equal(got, d.earth); assert.equal(fillIn(w, x + dx + 1, z + dz, r, got >> 1), f.used); n += f.used - got
      const l = lay(one, x, z, 'stone', 5); one = l.area; w.change(x + dx, z + dz, reachOf(5), a => { const o = lay(a, x + dx, z + dz, 'stone', 5); assert.equal(o.used, l.used); laid += o.used; return o.area })
      one = colour(one, x, z, r, i % 2 ? 'red' : 'white'); w.change(x + dx, z + dz, r, a => colour(a, x + dx, z + dz, r, i % 2 ? 'red' : 'white'))
    }
    const all = w.near(ex, ez, 20), sum = (l: 'high' | 'laid' | 'hue') => all.reduce((s, a) => s + Object.keys(a[l]).length, 0)
    assert.equal(all.length, ex % AREA || ez % AREA ? 2 : 4); assert.equal(loads(...all), n); assert.equal(loads(one), n); assert.equal(sum('laid'), laid)
    for (const l of ['high', 'laid', 'hue'] as const) for (const a of all) for (const [k, v] of Object.entries(a[l])) { const [cx, cz] = k.split(',').map(Number) as [number, number]; assert.equal(one[l][`${cx + (a.i * AREA - dx) / STEP},${cz + (a.j * AREA - dz) / STEP}`], v) }
    for (const l of ['high', 'laid', 'hue'] as const) assert.equal(sum(l), Object.keys(one[l]).length)
    assert.equal(all.reduce((s, a) => s + changed(a), 0), changed(one)); assert(all.every(a => !('box' in a)))
  }
})

test('he lays pieces from the middle out, on free ground only, and all of them find a place on bare ground', () => {
  const { rr } = numbers(3)
  for (let n = 1; n < 200; n++) { const o = lay(emptyArea(0, 0), rr(20, 30), rr(20, 30), 'stone', n); assert.equal(o.used, n); assert.equal(changed(o.area), n * COVERS) }
  // Beside what lies there already, and when the reach of so many pieces is full, the rest stays in his paws.
  const count = (a: AreaFile, kind: string) => Object.values(a.laid).filter(k => k === kind).length
  const a = lay(emptyArea(0, 0), 20, 20, 'stone', 9).area, b = lay(a, 20, 20, 'bark', 9), c = lay(b.area, 20, 20, 'sand', 9)
  assert.deepEqual([b.used, count(b.area, 'stone'), count(b.area, 'bark')], [9, 9, 9]); assert(c.used < 9); assert.deepEqual([count(c.area, 'stone'), count(c.area, 'bark'), count(c.area, 'sand')], [9, 9, c.used])
  assert.deepEqual(lay(c.area, 20, 20, 'sand', 9), { area: c.area, used: 0 })
  // A point that was changed in three ways counts once.
  assert.equal(changed(colour(dig(lay(emptyArea(0, 0), 20, 20, 'stone', 1).area, 20, 20, 0.5, 0.2).area, 20, 20, 0.5, 'red')), COVERS)
})

test('no work that he does in the ground makes a side that he cannot walk on, however steep it shall be', () => {
  let some = 0
  for (const want of [(x: number, z: number) => (x > 20 && z > 20 ? -1.2 : 1.2), (x: number, z: number) => (x + z > 40 ? -1.2 : 1.2), (x: number, z: number) => (Math.hypot(x - 20, z - 20) < 2 ? -1.4 : 0.6)]) {
    const { area, moved } = even(emptyArea(0, 0), 20, 20, 4, want, 1e5, () => 5), at = (x: number, z: number) => highAt(area, x, z); assert(moved > 500)
    for (let x = 15; x < 25; x += 0.1) for (let z = 15; z < 25; z += 0.1) { const s = Math.hypot(at(x + 0.3, z) - at(x - 0.3, z), at(x, z + 0.3) - at(x, z - 0.3)) / 0.6; if (s > 0.9) some++; assert(s <= 1.05, `${s} at ${x}, ${z}`) } // 1.05 stops him, see blocked() in land.ts
  }
  assert(some > 50, 'it is as steep as it can be')
})

test('10 000 changes over 400 areas: few in memory, one file for each, and the same heights when it is opened again', t => {
  const dir = folder(t), w = new Areas(dir), { rr } = numbers(21), touched = new Set<string>(), spots: [number, number][] = []
  assert.equal(w.high(5, 5), 0); assert.equal(w.at(5, 5), undefined); w.save(); w.change(5, 5, 1, a => a); w.save(); assert.deepEqual(readdirSync(dir), [])
  let n = 0, most = 0
  // Five at one place, then the next one, and five times round all of them.
  for (let i = 0; i < 10_000; i++) {
    const p = Math.floor(i / 5) % 400, x = ((p % 20) - 10) * AREA + rr(4, 188), z = (Math.floor(p / 20) - 10) * AREA + rr(4, 188), r = rr(0.5, 1.5)
    n += digIn(w, x, z, r, 0.2); touched.add(fileOf(...areaOf(x, z))); most = Math.max(most, w.open)
    if (i % 7 === 0) spots.push([x, z])
  }
  w.save()
  assert.equal(touched.size, 400); assert.equal(most, MOST); assert.deepEqual(w.list(), [...touched].sort()); assert.deepEqual(readdirSync(dir).sort(), [...touched].sort()); assert.deepEqual(parts(dir).sort(), [...touched].sort())
  assert.equal(loads(...filesIn(dir)), -n)
  const again = new Areas(dir); assert.equal(again.open, 0)
  for (const [x, z] of spots) { const h = w.high(x, z); assert(h < 0); assert.equal(again.high(x, z), h) }
  assert(again.open <= MOST); assert.equal(again.at(1e5, 0), undefined); assert.equal(readdirSync(dir).length, 400)
  assert.equal(again.near(0, 0, 10).length, 4); assert.equal(again.near(96, 96, 10).length, 1); assert.equal(again.near(191.7, 96, 0).length, 2)
})

test('the power goes at each write of a save: every area is the one from before or the new one', t => {
  const dir = folder(t), start = new Areas(dir); digIn(start, 0, 0, 2, 0.5); start.save()
  const before = new Map(readdirSync(dir).map(f => [f, readFileSync(join(dir, f), 'utf8')])); assert.equal(before.size, 4)
  let old = 0, fresh = 0
  const cuts = eachCut(cutHere => {
    for (const f of readdirSync(dir)) rmSync(join(dir, f)); for (const [f, text] of before) writeFileSync(join(dir, f), text)
    const w = new Areas(dir, 1), n = -loads(...filesIn(dir)); let more = 0
    const was = cutHere(() => { more = digIn(w, 0, 0, 3, 0.5); digIn(w, 600, 600, 1, 0.2); w.save() })
    const again = new Areas(dir); assert(again.list().length >= 4)
    for (const f of again.list()) { const text = readFileSync(join(dir, f), 'utf8'); JSON.parse(text); if (before.get(f) === text) old++; else fresh++ }
    again.high(0, 0); again.high(600, 600)
    // The program lives on after a failed write: nothing is lost in memory, and the next save writes all of it.
    if (more) { w.save(); const now = filesIn(dir).filter(a => a.i < 2); assert.equal(-loads(...now), n + more) }
    return was
  })
  assert(cuts >= 10 && old && fresh, `${cuts} cuts`)
})

test('while the disk takes nothing, a change stays in memory and is never read back as the old one', t => {
  const dir = folder(t), w = new Areas(dir, 2); t.mock.method(console, 'error', () => {})
  forLife({ mine: () => {} }); t.after(() => forLife(undefined))
  digIn(w, 50, 50, 1, 0.2); w.save(); chmodSync(dir, 0o555)
  for (let i = 0; i < 6; i++) digIn(w, i * AREA + 50, 50, 1, 0.3)
  assert(unsaved()); for (let i = 0; i < 6; i++) assert(w.high(i * AREA + 50, 50) < -0.2)
  assert(w.open > 2); chmodSync(dir, 0o755); w.save(); assert.equal(unsaved(), undefined); assert.equal(w.list().length, 6)
  w.high(50, 50); w.high(AREA + 50, 50); w.high(2 * AREA + 50, 50); assert.equal(w.open, 2)
  const again = new Areas(dir); for (let i = 0; i < 6; i++) assert.equal(again.high(i * AREA + 50, 50), w.high(i * AREA + 50, 50))
})

test('an area that is as before again counts as unchanged, and its empty file keeps his life from going back to an old copy', t => {
  const dir = folder(t); cpSync(join(import.meta.dirname, 'saves/v5'), dir, { recursive: true })
  const at = (JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8')) as { body: { at: number } }).body.at, w = new Areas(dir), n = digIn(w, 50, 50, 1, 0.3)
  w.save(); keep(dir, 'hour', at)
  assert.equal(fillIn(w, 50, 50, 1, n), n); w.save()
  assert.equal(w.at(50, 50), undefined); assert.equal(new Areas(dir).at(50, 50), undefined); assert.deepEqual(new Areas(dir).near(50, 50, 9), [])
  const world = readFileSync(join(dir, 'world.json'), 'utf8')
  assert.equal(heal(dir, at), undefined); assert.equal(readFileSync(join(dir, 'world.json'), 'utf8'), world)
  rmSync(join(dir, fileOf(0, 0))); assert.match(heal(dir, at) ?? '', /lost/) // why the file must stay
})

test('a file that is not an area of this program is not used and not written over', t => {
  const dir = folder(t), file = join(dir, fileOf(0, 0))
  for (const text of ['{"v":2,"i":0,"j":0,"high":{},"laid":{},"hue":{}}', '{"v":1,"i":3,"j":0,"high":{},"laid":{},"hue":{}}', '{"v":1,"i":0,"j":0}', '[]', 'null', '{"v":1,']) {
    writeFileSync(file, text); const w = new Areas(dir)
    assert.throws(() => w.high(5, 5)); assert.throws(() => digIn(w, 5, 5, 1, 1)); w.save(); assert.equal(readFileSync(file, 'utf8'), text)
  }
  // A file that goes away while the program runs is an error, and never flat land. A file that comes back is good again.
  const gone = folder(t), full = new Areas(gone, 1), away = join(gone, fileOf(0, 0)); digIn(full, 5, 5, 1, 1); digIn(full, 600, 600, 1, 1); full.save()
  const was = readFileSync(away); rmSync(away)
  for (const f of [() => full.high(5, 5), () => full.at(5, 5), () => full.near(5, 5, 1), () => digIn(full, 5, 5, 1, 1), () => digIn(full, -0.5, 5, 2, 1)]) assert.throws(f, /is gone/)
  full.save(); assert(!readdirSync(gone).includes(fileOf(0, 0))); assert.equal(full.high(900, 5), 0); writeFileSync(away, was); assert(full.high(5, 5) < 0)
  for (const f of ['area.1_2.json.tmp', 'area.-0_1.json', 'area.01_1.json', 'area.1.5_2.json', '._area.1_1.json']) writeFileSync(join(dir, f), '{}')
  assert.deepEqual(new Areas(dir).list(), [fileOf(0, 0)]); assert(!existsSync(join(dir, fileOf(1, 2))))
  // A change that leaves its circle changes nothing at all.
  const w = new Areas(folder(t)); assert.throws(() => w.change(0, 0, 1, a => ({ ...a, high: { '0,0': 1, '-50,0': 1 } })), /out of its circle/); assert.equal(w.open, 0)
})

test('the height is quick, because walking, water and drawing ask for it all the time', t => {
  const w = new Areas(folder(t)), { rr } = numbers(9)
  for (let i = 0; i < 400; i++) digIn(w, rr(-20, 20), rr(-20, 20), 2, 0.3)
  const spots = Float64Array.from({ length: 200_000 }, () => rr(-20, 20)), took = (what: string, f: (x: number, z: number) => number) => {
    let best = Infinity, sum = 0
    for (let k = 0; k < 5; k++) { const from = performance.now(); for (let i = 0; i < spots.length; i += 2) sum += f(spots[i]!, spots[i + 1]!); best = Math.min(best, performance.now() - from) }
    const ns = best * 1e6 / (spots.length / 2); t.diagnostic(`${what}: ${ns.toFixed(0)} ns`); assert(Number.isFinite(sum)); return ns
  }
  const a = w.at(5, 5)!
  took('highAt', (x, z) => highAt(a, x, z)); const ns = took('Areas.high on changed land', (x, z) => w.high(x, z)); took('Areas.high along an edge', (x, z) => w.high(-0.2, z)); took('Areas.high where nothing was changed', (x, z) => w.high(x + 5000, z))
  const all = Array.from({ length: 200 }, () => { const x = rr(-20, 20), z = rr(-20, 20), from = performance.now(); digIn(w, x, z, 2, 0.1); return performance.now() - from }).sort((p, q) => p - q), from = performance.now(); w.save()
  t.diagnostic(`a change: ${all[100]!.toFixed(2)} ms, a save of 4 areas with ${w.near(0, 0, 30).reduce((n, o) => n + changed(o), 0)} square metres: ${(performance.now() - from).toFixed(1)} ms`)
  assert(ns < 2000, `${ns} ns`) // loose, for a busy computer
})
