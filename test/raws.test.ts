/** The raw kinds in his real life: he sees them, reads what they look like, walks to them and takes of them, and the large stones of a vein stop him. Without the flag none of it is there. */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import * as THREE from 'three'
import { World } from '../src/server/world.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { plainOf, type Have } from '../src/shared/craft.ts'
import { findAll, lies, mostAt, offIt, type Deposit, type RawName } from '../src/shared/deposits.ts'
import { growsIn, setGrow } from '../src/shared/grow.ts'
import { blocked, blockedByLand, findPath, ground, type Pt } from '../src/shared/land.ts'
import type { Kind } from '../src/shared/matter.ts'
import { standing } from '../src/shared/made.ts'
import { bedAt, stonesOf } from '../src/shared/outcrops.ts'
import { isRawPlace, keyOf } from '../src/shared/raws.ts'
import { rainAt } from '../src/shared/seasons.ts'
import { poseAt } from '../src/shared/state.ts'
import { PIECE } from '../src/shared/terrain.ts'
import { Deposits } from '../src/web/deposits.ts'
import { CANON_KINDS } from '../src/shared/canon.ts'
import { fire, heap, LAND, settle } from './home.ts'

THREE.ImageBitmapLoader.prototype.loadAsync = () => new Promise(() => {}) // here is no window that has the pictures: only the shape is measured
const DRY = (() => { let t = Date.UTC(2027, 3, 1) + 9 * HOUR; while ([0, 1, 2, 3, 4, 5].some(h => rainAt(t + h * HOUR, { born: t }))) t += DAY; return t })()
const dirs = new WeakMap<World, string>()
const newDir = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-raws-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
function world(t: TestContext, grow = 'matter,laws', dir = newDir(t)) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: DRY }); setGrow(growsIn(grow))
  const w = new World(dir); dirs.set(w, dir); t.after(() => { w.stop(); setGrow([]) })
  Object.assign(w.state, { born: DRY, woke: DRY }); return w
}
/** He stands beside a place of this kind, turned to it, and looks. */
function by(w: World, raw: RawName, off = 6): Deposit {
  const d = findAll(raw, LAND.at, 1200)[0]!, s = w.state
  const at = [off, off - 1, off - 2, off + 1, off + 2].flatMap(r => Array.from({ length: 24 }, (_, i): Pt => [d.at[0] + Math.cos(i * 0.262) * r, d.at[1] + Math.sin(i * 0.262) * r])).find(p => { if (blocked(...p) || ground(...p) < 0) return false; const e = findPath(p, d.stand).at(-1)!; return offIt(d, ...e) < 1 })!
  assert(at, raw); Object.assign(s, { x: at[0], z: at[1], heading: Math.atan2(d.at[0] - at[0], d.at[1] - at[1]), activity: { kind: 'idle' } })
  w.turn(0); return d
}
const words = (raw: RawName) => plainOf(keyOf(raw)!)
const held = (w: World): Have => Object.fromEntries(Object.entries(w.state.carry).map(([k, b]) => [k, b.n]))

test('off: no place with a raw kind is in what he sees, no stone of a vein stops him, and nothing is saved', t => {
  const w = world(t, ''), d = by(w, 'chalk'); w.turn(0)
  assert(!Object.keys(w.state.seen.things).some(isRawPlace)); assert.doesNotMatch(w.describe(), /white lumps/); assert(!('dug' in w.state))
  const vein = findAll('magnetite', LAND.at, 1200)[0]!, free = stonesOf(vein).filter(o => !blocked(o.x, o.z)).length
  assert(free >= 3, `${free}`); assert(d)
})

test('he sees it, reads what it looks like, walks there, takes some of it, and there is less', t => {
  const w = world(t), d = by(w, 'chalk', 8), key = keyOf('chalk')
  assert(key?.startsWith('~')); assert.equal(w.state.seen.things[d.id], mostAt(d))
  const says = w.describe(); assert(says.includes(`you see ${words('chalk')}. You have not seen this before.`), says); assert(says.includes(`${mostAt(d)} ${words('chalk')} (`), says); assert.doesNotMatch(says, /chalk|~/)
  assert.doesNotMatch(w.describe(), /You have not seen this before/) // once
  assert.match(w.lookAt(words('chalk')), /too far away/)
  w.walkTo(words('chalk')); settle(t, w); assert(offIt(d, w.state.x, w.state.z) < 1.5)
  assert.match(w.lookAt(words('chalk')), /white/i)
  const took = w.making.tries.gather(words('chalk'), 9); assert.match(took, /^You have 3 /); settle(t, w) // with bare paws only a little at a time
  assert.equal(held(w)[key!], 3); assert.equal(lies(d, w.state.dug!, w.now()), mostAt(d) - 3); assert.equal(w.state.seen.things[d.id], mostAt(d) - 3)
  assert.doesNotMatch(took + w.describe() + w.state.events.map(e => e.text).join(), /chalk|~/)
  w.save(); const kinds = (JSON.parse(readFileSync(join(dirs.get(w)!, 'matter.json'), 'utf8')) as { kinds: Kind[] }).kinds; assert(kinds.some(k => k.is === 'chalk' && k.depth === 0))
})

test('a digging stick gets more, "dig" takes of what lies open there, and an empty place says so', t => {
  const w = world(t), d = by(w, 'red ochre', 5), key = keyOf('red ochre')!; assert(d)
  w.walkTo(words('red ochre')); settle(t, w)
  w.state.carry = { 'digging stick': { n: 1, old: 0, wet: 0 } }
  const says = w.making.tries.attempt({ action: 'dig', things: ['digging stick'] }); assert.match(says, /^You have /); settle(t, w)
  assert(held(w)[key]! > 3, says); assert(w.state.used['digging stick']! > 0)
  w.state.dug = { [d.id]: { at: w.now(), left: 0 } }; assert.match(w.making.tries.gather(words('red ochre')), /^There are no .* within reach/)
})

test('what he took goes through the laws like anything else: yellow earth gets red in the fire', t => {
  const w = world(t), s = w.state; by(w, 'yellow ochre', 5); const key = keyOf('yellow ochre')!
  s.carry = { [key]: { n: 4, old: 0, wet: 0 } }; s.fires = [{ x: s.x + 0.8, z: s.z, until: w.now() + 9 * HOUR }] as never
  const kinds = () => w.grown.matters!.matter.file.kinds, had = kinds().length, says = w.making.tries.attempt({ action: 'burn', things: [`4 ${words('yellow ochre')}`], on: 'fire' }); settle(t, w)
  assert.doesNotMatch(says, /ochre|~/); assert(kinds().length > had || byRed(w), says)
})
const byRed = (w: World) => Object.keys({ ...w.state.carry, ...w.state.heaps[0]?.has }).some(k => w.grown.matters!.matter.byId(k)?.is === 'red ochre')

// ---- the large stones

/** The drawn mesh of a place. */
function patchOf(d: Deposit): THREE.Mesh {
  const [i, j] = d.id.split(':')[0]!.split(',').map(Number) as [number, number], l = { key: `${i},${j}`, i, j, x: (i + 0.5) * PIECE, z: (j + 0.5) * PIECE }, camera = new THREE.PerspectiveCamera(); camera.position.set(l.x, 0, l.z)
  const all = new Deposits(); all.update({}, DRY, { born: DRY }, camera, { changed: 1, near: () => [l], all: new Map([[l.key, l]]) } as never, true)
  const mesh = all.root.children[0] as THREE.Mesh; mesh.updateMatrixWorld(true); (mesh.material as THREE.Material).side = THREE.DoubleSide
  return mesh
}
/** All its points, in the land. */
function drawn(d: Deposit): THREE.Vector3[] {
  const mesh = patchOf(d), p = mesh.geometry.attributes.position!
  return Array.from({ length: p.count }, (_, k) => new THREE.Vector3(p.getX(k) + mesh.position.x, p.getY(k), p.getZ(k) + mesh.position.z))
}

test('the stones that stop him are the ones that the window draws, and only with the flag', () => {
  for (const raw of ['magnetite', 'malachite'] as const) for (const d of findAll(raw, LAND.at, 1500).slice(0, 3)) {
    const points = drawn(d), stones = stonesOf(d); assert.equal(stones.length, 5)
    for (const o of stones) {
      const top = Math.max(...points.filter(p => Math.hypot(p.x - o.x, p.z - o.z) < o.r * 0.6).map(p => p.y - ground(p.x, p.z))); assert(top > 0.12, `${d.id}: a stone of ${o.r} has a top of ${top}`)
      setGrow(['matter']); assert(blocked(o.x, o.z)); assert(!blockedByLand(o.x, o.z) || ground(o.x, o.z) < 0); setGrow([])
    }
    // Where no circle is, only the low rock itself and small stones are there.
    const high = points.filter(p => Math.hypot(p.x - d.at[0], p.z - d.at[1]) < d.long && p.y - ground(p.x, p.z) > 0.75 && !stones.some(o => Math.hypot(p.x - o.x, p.z - o.z) < o.r * 1.5)); assert.equal(high.length, 0, `${d.id}: ${high.length}`)
  }
})

test('he stands on the low rock that the window draws and not in it, and without the flag the ground is the ground', () => {
  for (const raw of ['malachite', 'magnetite', 'sand', 'bitumen'] as const) {
    const d = findAll(raw, LAND.at, 1500)[0]!, mesh = patchOf(d), ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0); ray.layers.enableAll()
    let near = 0, all = 0, top = 0
    for (let u = -0.8; u <= 0.8; u += 0.1) for (let v = -0.8; v <= 0.8; v += 0.1) {
      const x = d.at[0] + (u * d.long * d.way[0] - v * d.wide * d.way[1]) / 2, z = d.at[1] + (u * d.long * d.way[1] + v * d.wide * d.way[0]) / 2, h = ground(x, z)
      setGrow([]); assert.equal(bedAt(x, z), 0); assert.equal(standing([], x, z), h)
      setGrow(['matter']); const up = bedAt(x, z); assert.equal(standing([], x, z), h + up); setGrow([])
      ray.set(new THREE.Vector3(x, h + 9, z), down); const hits = ray.intersectObject(mesh, true); assert(hits.length, `${d.id}: no rock at ${u} ${v}`)
      all++; top = Math.max(top, up); if (hits.some(o => Math.abs(o.point.y - h - up) < 0.05)) near++
    }
    assert(near > 0.93 * all, `${raw}: ${near} of ${all}`); assert(top > (raw === 'malachite' || raw === 'magnetite' ? 0.2 : 0.05), `${raw}: ${top}`)
  }
})
test('he stands in a stone, or walks through one, at the moment when the flag goes on: then he is beside it, and free', t => {
  const dir = newDir(t), w = world(t, '', dir), d = findAll('malachite', LAND.at, 1500)[0]!, o = stonesOf(d).sort((a, b) => b.r - a.r)[0]!
  Object.assign(w.state, { x: o.x, z: o.z, activity: { kind: 'idle' } }); w.save(); w.stop()
  const same = new World(dir); assert.deepEqual([same.state.x, same.state.z], [o.x, o.z]); same.stop() // off: nothing moves him
  setGrow(growsIn('matter')); const on = new World(dir); t.after(() => on.stop())
  assert(!blocked(on.state.x, on.state.z)); assert(Math.hypot(on.state.x - o.x, on.state.z - o.z) < 2.5); assert.equal(on.state.seen.places, on.state.seen.places)
  // On a way that goes through it.
  const from: Pt = [o.x + d.down[0] * 6, o.z + d.down[1] * 6], to: Pt = [o.x - d.down[0] * 6, o.z - d.down[1] * 6]
  Object.assign(on.state, { x: from[0], z: from[1], activity: { kind: 'walk', path: [from, to], start: on.now(), to: 'x' } }); on.save(); on.stop()
  const later = new World(dir); t.after(() => later.stop()); const p = poseAt(later.state, later.now()); assert.equal(later.state.activity.kind, 'idle'); assert(!blocked(p.x, p.z))
  const end = findPath([p.x, p.z], d.stand).at(-1)!; assert(offIt(d, ...end) < 1.5) // and he still comes to the ore
})


test('where nothing comes of it, the words are true for grains and lumps too, and a fire some steps away is no fire that is not there', t => {
  const w = world(t), m = w.grown.matters!.matter, id = (is: string) => (m.byIs(is) ?? m.add(CANON_KINDS.find(k => k.is === is)!, w.now()) as Kind).id, sand = id('sand'), ash = id('ash')
  const go = (action: string, k: string, on: string, dist: number, idea = '') => {
    settle(t, w); Object.assign(w.state, { carry: {}, heaps: [], fires: [], energy: 90, food: 90, warmth: 90 }); heap(w, { [k]: 3 })
    if (dist) { fire(w, 6); Object.assign(w.state.fires[0]!, { x: w.state.x + dist, z: w.state.z }) }
    const until = w.state.fires[0]?.until, says = w.making.tries.attempt({ action, things: [`3 ${plainOf(k)}`], on, idea }); assert.equal(w.state.fires[0]?.until, until); return says
  }
  for (const k of [sand, ash, 'clay', 'stone']) for (const act of ['burn', 'cook']) {
    assert.match(go(act, k, 'fire', 3), /^The fire burns some steps away from you\./); assert.doesNotMatch(go(act, k, 'fire', 1), /black|no fire/); if (act === 'burn' && k !== 'stone') assert.match(go(act, k, '', 0), /^There is no fire here/)
  }
  assert.match(go('put', ash, 'fire', 1, 'cover the coals so they stay red'), /^It lies at the edge of the fire and gets hot\. The fire burns on as before/)
  for (const act of ['cut', 'hang', 'weave', 'lean', 'hit']) assert.doesNotMatch(go(act, ash, '', 0), /mark on it|breaks|jumps out|slides|to pieces|dull/)
  assert.doesNotMatch(go('spread', sand, 'the ground', 0), /wind|side by side/)
})
