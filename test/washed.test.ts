/** What a stream carries down from a slope of chalk or ochre: it lies only downstream of a real slope, he sees it, takes it and colours with it, the water brings it again, and nothing else in the land moves for it. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import * as THREE from 'three'
import { World } from '../src/server/world.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { plainOf } from '../src/shared/craft.ts'
import { depositOf, depositsNear, findAll, isWash, lies, mostAt, offIt, type Deposit } from '../src/shared/deposits.ts'
import { growsIn, mayReachHim, setGrow } from '../src/shared/grow.ts'
import { blocked, findPath, ground, waterNear, type Pt } from '../src/shared/land.ts'
import { landmarksNear } from '../src/shared/landmarks.ts'
import { sourceOf, sourcesNear } from '../src/shared/nature.ts'
import { across } from '../src/shared/play.ts'
import { isRawPlace, keyOf, knownRaws, rawAt, rawOf } from '../src/shared/raws.ts'
import { rainAt } from '../src/shared/seasons.ts'
import { oldNear } from '../src/shared/stories.ts'
import { homeland, openLand, PIECE, terrain, type Homeland } from '../src/shared/terrain.ts'
import { below, BELOW, CARRIED, washesIn, washesNear } from '../src/shared/washed.ts'
import { Deposits } from '../src/web/deposits.ts'
import { fire, LAND, settle } from './home.ts'
import { quiet, slower, spent } from './quick.ts'

THREE.ImageBitmapLoader.prototype.loadAsync = () => new Promise(() => {}) // here is no window that has the pictures
const far = (a: Readonly<Pt>, b: Readonly<Pt>) => Math.hypot(a[0] - b[0], a[1] - b[1])
const lands = [33, 1, 2].map(seed => ({ ...homeland(seed), clear: [] }) as Homeland)
/** The slope that a spot comes from, by its id. */
const slopeOf = (d: Deposit) => { const [, i, j, a, b, k] = /^(-?\d+),(-?\d+):w(-?\d+)\.(-?\d+)\.\d+:(d\d+)$/.exec(d.id)!; return depositOf(`${Number(i) + Number(a)},${Number(j) + Number(b)}:${k}`) }
/** Metres along the stream from here to a spot in it, by the water itself. way: 1 is down. */
function along(from: Pt, to: Pt, way: 1 | -1, most: number): number {
  let p = across(...from)
  for (let gone = 0; p && gone <= most; gone++) { if (far([p.x, p.z], to) < 1.6) return gone; p = across(p.x + p.way[0] * way, p.z + p.way[1] * way) }
  return Infinity
}

test('each lies at the edge of a stream, downstream of a real slope of its own kind, and the further down, the fewer', t => {
  t.after(() => openLand(LAND))
  for (const h of lands) {
    openLand(h)
    const all = washesNear(h.at, 300), parts = [0, 0, 0], slopes = (['chalk', 'red ochre', 'yellow ochre'] as const).flatMap(k => findAll(k, h.at, 300))
    assert(all.length > 15 && all.length < 110, `seed ${h.seed}: ${all.length}`)
    assert(slopes.some(d => !below(d)), 'a slope without a stream gives none')
    for (const d of all) {
      const say = `seed ${h.seed}: ${d.what} ${d.id}`, from = slopeOf(d); assert(from && from.lie === 'scar', say); assert.equal(from.what, d.what, say)
      const into = below(from); assert(into, say); assert(far(into.at, from.at) <= BELOW && (into.at[0] - from.at[0]) * from.down[0] + (into.at[1] - from.at[1]) * from.down[1] > 0, `${say}: the stream is below the slope`)
      const water = waterNear(...d.at, 1); assert(water && Math.abs(ground(...d.at) - ground(...water)) < 0.6, `${say}: at the edge of the water`)
      const up = along([d.at[0] + d.down[0] * 0.6, d.at[1] + d.down[1] * 0.6], into.at, -1, CARRIED * 1.2); assert(up < CARRIED * 1.2, `${say}: up the stream is the slope`)
      parts[Math.min(2, Math.floor((3 * up) / CARRIED))]! += mostAt(d)
      assert(mostAt(d) >= 1 && mostAt(d) <= 3); assert(!blocked(...d.stand) && far(d.stand, d.at) <= 1.3, `${say}: he can stand there`)
      assert.equal(sourceOf(d.id), undefined); assert.deepEqual(rawOf(d.id), d); assert(isRawPlace(d.id) && isWash(d.id)); assert.equal(rawAt(d.id), d.what)
      for (const s of sourcesNear(d.at, 3)) assert(far(s.at, d.at) >= 0.8, `${say}: on ${s.what}`)
      for (const q of depositsNear(d.at, 9)) assert(offIt(q, ...d.at) > 0.5, `${say}: in ${q.id}`)
      for (const o of oldNear(...d.at, 9)) for (const s of o.solids) assert(far([s.x, s.z], d.at) > s.r, `${say}: in the ${o.name}`)
    }
    assert(parts[0]! > parts[1]! && parts[1]! > parts[2]! && parts[0]! > 3 * parts[2]!, `seed ${h.seed}: ${parts}`)
    // He comes there on foot: nearly all of the nearest ones, in some walks.
    const near = all.sort((a, b) => far(a.at, h.at) - far(b.at, h.at)).slice(0, 6), comes = near.filter(d => { let p = h.at as Pt; for (let k = 0; k < 8; k++) { const e = findPath(p, d.stand).at(-1)!; if (far(e, d.stand) < 0.6) return true; if (far(e, p) < 1) return false; p = e } return false })
    assert(comes.length >= 5, `seed ${h.seed}: ${comes.length} of 6`)
  }
})

test('the same land has the same ones, in any order, and nothing that was there before moves', t => {
  t.after(() => openLand(LAND))
  const fresh = (h: Homeland) => { openLand(LAND); openLand(h) }, [h] = lands as [Homeland], ids = () => Array.from({ length: 25 }, (_, k): [number, number] => [Math.floor(h.at[0] / PIECE) + (k % 5) - 2, Math.floor(h.at[1] / PIECE) + Math.floor(k / 5) - 2])
  fresh(h); const first = ids().map(p => washesIn(...p)); assert(first.flat().length > 5); fresh(h); ids().reverse().forEach(p => washesIn(...p)); assert.deepEqual(ids().map(p => washesIn(...p)), first)
  openLand({ ...h, from: [h.from[0] + 240, h.from[1]], at: [h.at[0] - 240, h.at[1]] }); assert.deepEqual(ids().map(([i, j]) => washesIn(i - 5, j).map(d => [d.what, d.n, d.id.split(':')[1]])), first.map(l => l.map(d => [d.what, d.n, d.id.split(':')[1]])))
  // Made by the program before there were any: all that grows and lies, the raw kinds, the places and the old things.
  for (const [k, was] of ['4e8ff7ab0c6cf9d3', 'a66371c92915d173', '1588b86e3382ec1e'].entries()) { const { at } = lands[k]!; fresh(lands[k]!); washesNear(at, 230); assert.equal(createHash('sha256').update(JSON.stringify([sourcesNear(at, 230), depositsNear(at, 230), landmarksNear(...at, 230), oldNear(...at, 230)])).digest('hex').slice(0, 16), was) }
  // Where something of his life is already, none is.
  fresh(h); const d = washesNear(h.at, 150)[0]!, clear = [{ x: d.at[0], z: d.at[1], r: 2 }]; assert(!washesNear(h.at, 150, clear).some(o => o.id === d.id))
})

test('a look at one piece of the land is quick, also when nothing is made yet', t => {
  t.after(() => openLand(LAND))
  const h = lands[0]!, i = Math.floor(h.at[0] / PIECE), j = Math.floor(h.at[1] / PIECE), own: number[] = []
  openLand(LAND); openLand(h); const land = terrain()
  for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) land.piece(i + a, j + b)
  for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) own.push(spent(() => washesIn(i + a, j + b)))
  const slow = slower(), mean = own.reduce((a, b) => a + b, 0) / own.length / slow; console.log(`one piece of 48 m: ${mean.toFixed(1)} ms, the slowest ${(Math.max(...own) / slow).toFixed(0)} ms`); assert(mean < 25, `${mean} ms`)
  const again = quiet(() => { for (let k = 0; k < 1000; k++) washesNear(h.at, 8) }) / 1000; assert(again < 0.005, `${again} ms`)
})

// ---- his life

const DRY = (() => { let t = Date.UTC(2027, 3, 1) + 9 * HOUR; while ([0, 1, 2, 3, 4, 5].some(h => rainAt(t + h * HOUR, { born: t }))) t += DAY; return t })()
const newDir = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-washed-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
function world(t: TestContext, grow = 'matter,laws', dir = newDir(t)) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: DRY }); setGrow(growsIn(grow)); const w = new World(dir); t.after(() => { w.stop(); setGrow([]) })
  Object.assign(w.state, { born: DRY, woke: DRY }); return w
}
/** He stands some steps from one, with its slope out of sight, and looks to it. */
function by(w: World, what: string, off = 5): Deposit {
  for (const d of washesNear(LAND.at, 400).filter(d => d.what === what && mostAt(d) > 1)) for (let k = 0; k < 24; k++) {
    const p: Pt = [d.at[0] + Math.cos(k * 0.262) * off, d.at[1] + Math.sin(k * 0.262) * off]
    if (blocked(...p) || ground(...p) < 0 || far(findPath(p, d.stand).at(-1)!, d.stand) > 0.5 || depositsNear(p, 34).some(q => q.what === what)) continue
    Object.assign(w.state, { x: p[0], z: p[1], heading: Math.atan2(d.at[0] - p[0], d.at[1] - p[1]), activity: { kind: 'idle' }, seen: { ...w.state.seen, things: {} } }); w.turn(0)
    if (w.state.seen.things[d.id]) return d
  }
  throw new Error(`no ${what} that he can see`)
}
const good = (text: string) => { assert.doesNotMatch(text, /ochre|chalk|~|wash|deposit|should|follow/i); return text }

test('he sees them, reads what is true of them, takes them, and the water brings them again', t => {
  const w = world(t), seen = by(w, 'red ochre'), key = keyOf('red ochre')!, word = plainOf(key)
  assert.equal(w.state.seen.things[seen.id], mostAt(seen)); const says = good(w.describe())
  assert(says.includes(`In small round pieces at the edge of the water you see ${word}. You have not seen this before.`), says); assert.match(says, /\(.*, in small round pieces at the edge of the water\)/)
  assert.doesNotMatch(w.describe(), /not seen this before/)
  w.walkTo(word); settle(t, w); const [d] = washesNear([w.state.x, w.state.z], 1.5); assert(d, 'he stands at the nearest one'); const most = mostAt(d)
  const look = good(w.lookAt(word)); assert.match(look, /It is red\..*small round pieces that the water made smooth/); for (const one of look.match(/[^.]+\./g)!) assert(mayReachHim(one.trim()), one)
  assert.match(good(w.making.tries.gather(word)), /^You have /); settle(t, w)
  const { carry, dug } = w.state; assert.equal(carry[key]!.n, most); assert.equal(w.state.seen.things[d.id], 0); assert.equal(lies(d, dug!, w.now()), 0); assert.match(w.making.tries.gather(word), /within reach/)
  assert.doesNotMatch(w.lookAt(word), /round/, 'in his paws they are what they are') // they fell apart
  const at = w.now(); assert.equal(lies(d, dug!, at + DAY), 0); assert(lies(d, dug!, at + 9 * DAY) >= 1); assert.equal(lies(d, dug!, at + 13 * DAY), most)
})

test('where the slope is beside the water he is told of both, and goes to the slope', t => {
  const w = world(t), near = washesNear(LAND.at, 400).flatMap(d => { const o = slopeOf(d)!; return offIt(o, ...d.stand) < 7 && offIt(o, ...d.stand) > 2 && !blocked(...d.stand) && offIt(o, ...findPath(d.stand, o.stand).at(-1)!) < 1.5 ? [{ d, o }] : [] })[0]!; assert(near, 'there is one')
  const { d, o } = near; Object.assign(w.state, { x: d.stand[0], z: d.stand[1], heading: Math.atan2(o.at[0] - d.stand[0], o.at[1] - d.stand[1]), activity: { kind: 'idle' } }); w.turn(0); const says = w.describe(), word = plainOf(keyOf(d.what)!)
  const line = says.split('\n').find(l => l.startsWith('On the ground'))!; assert.equal(line.split(word.replace(/^handfuls of /, '')).length, 3, line); assert.match(line, /round pieces/)
  w.walkTo(word); settle(t, w); assert(offIt(o, w.state.x, w.state.z) < 1.5)
})

test('it colours as the earth of the slope does', t => {
  const w = world(t); by(w, 'red ochre'); const key = keyOf('red ochre')!, word = plainOf(key)
  w.walkTo(word); settle(t, w); w.making.tries.gather(word); settle(t, w); assert(w.state.carry[key]); w.state.carry = { ...w.state.carry, stone: { n: 1, old: 0, wet: 0 } }
  const says = good(w.making.tries.attempt({ action: 'rub', things: ['1 stone', `1 ${word}`] })); settle(t, w)
  assert([w.state.carry, ...w.state.heaps.map(h => h.has)].flatMap(Object.keys).some(k => w.grown.matters!.matter.byId(k)?.is === 'red stone'), says)
})

test('chalk is a small round lump there', t => { const w = world(t); by(w, 'chalk'); const word = plainOf(keyOf('chalk')!); w.walkTo(word); settle(t, w); assert.match(good(w.lookAt(word)), /It is white\..*It is small and round here, and the water made it smooth\./) })

test('off: he sees none, takes none, and nothing of it is saved', t => {
  const w = world(t, ''), s = w.state, d = washesNear(LAND.at, 400).find(d => !blocked(...d.stand))!; Object.assign(s, { x: d.stand[0], z: d.stand[1], heading: 0, activity: { kind: 'idle' } }); w.turn(0)
  assert(!Object.keys(s.seen.things).some(isRawPlace)); assert.deepEqual(knownRaws(s, 100), []); assert(!('dug' in s)); assert.doesNotMatch(w.describe(), /round pieces/)
})

test('an older saved life loads with all that it had, and what he knows and took of them is there after a new start', t => {
  const dir = newDir(t); cpSync(join(import.meta.dirname, 'saves', 'v7'), dir, { recursive: true }); const read = () => JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8')), was = read()
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: was.body.at }); setGrow(growsIn('matter,laws')); t.after(() => { setGrow([]); openLand(LAND) })
  const w = new World(dir); for (const k of Object.keys(was.seen.things)) assert(k in w.state.seen.things, k); for (const k of ['carry', 'heaps', 'built', 'taken', 'items']) assert.deepEqual(JSON.parse(JSON.stringify((w.state as never)[k])), was[k], k)
  const d = washesNear([w.state.x, w.state.z], 600)[0]!; assert(d); w.state.dug = { [d.id]: { at: w.now(), left: 0 } }; w.state.seen = { ...w.state.seen, things: { ...w.state.seen.things, [d.id]: 0 } }; w.save(); w.stop()
  assert.equal(read().version, was.version); assert.deepEqual(read().dug, { [d.id]: { at: was.body.at, left: 0 } })
  const again = new World(dir); assert.equal(again.state.seen.things[d.id], 0); assert.equal(lies(d, again.state.dug!, again.now()), 0); again.stop()
  writeFileSync(join(dir, 'world.json'), JSON.stringify({ ...read(), dug: { '1,1:w9.9.9:d5': { at: 1, left: 0 } } })); const odd = new World(dir); odd.describe(); odd.stop() // one that this land does not have
})

test('the window draws as many as lie there, only from near, and takes no grass away for them', () => {
  const d = washesNear(LAND.at, 300).find(d => mostAt(d) === 2)!, [i, j] = d.id.split(':')[0]!.split(',').map(Number) as [number, number], l = { key: `${i},${j}`, i, j, x: (i + 0.5) * PIECE, z: (j + 0.5) * PIECE }
  const near = (x: number, z: number, r: number) => (Math.hypot(Math.max(0, Math.abs(x - l.x) - PIECE / 2), Math.max(0, Math.abs(z - l.z) - PIECE / 2)) < r ? [l] : [])
  const points = (left: number, off = 0) => { const camera = new THREE.PerspectiveCamera(); camera.position.set(l.x + off, 0, l.z); const all = new Deposits(); all.update(left < 2 ? { [d.id]: { at: DRY, left } } : {}, DRY, { born: DRY }, camera, { changed: 1, near, all: new Map([[l.key, l]]) } as never, true); const his = { key: '', where: '', near: [], at: () => false }; assert(!all.clear(his as never).at(...d.at)); return all.root.children.reduce((n, m) => n + (m as THREE.Mesh).geometry.attributes.position!.count, 0) }
  const [two, one, none] = [points(2), points(1), points(0)]; assert(two > one && one > none); assert.equal(two - one, one - none, 'one piece less each time'); assert(points(2, 100) < none, 'far away there is no small stone')
})
