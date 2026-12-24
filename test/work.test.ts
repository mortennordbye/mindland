import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import * as THREE from 'three'
import { at, fire, heap, house, LAND, settle, shelter, spot, thing } from './home.ts'
import { outside } from '../src/server/window.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import type { Action, FormName } from '../src/shared/craft.ts'
import { ground, land } from '../src/shared/land.ts'
import { distanceTo, walkable, type Built } from '../src/shared/made.ts'
import { tidy } from '../src/shared/past.ts'
import { allSeen } from '../src/shared/seen.ts'
import { poseAt, type Activity, type State, type View } from '../src/shared/state.ts'
import { rain } from '../src/shared/weather.ts'
import { atWork, frameParts, leaning, FRAME } from '../src/shared/work.ts'
import { Raccoon } from '../src/web/raccoon.ts'

let NOON = Date.UTC(2026, 11, 25, 6) + 10 * HOUR // a dry morning
while (rain(NOON) || rain(NOON + HOUR) || rain(NOON + 2 * HOUR)) NOON += DAY
function world(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOON })
  const w = new World(mkdtempSync(join(tmpdir(), 'ai-work-')))
  w.state.seen = allSeen(); w.state.wild.told.wake = Infinity
  t.after(() => w.stop())
  return w
}
const file = readFileSync(new URL('../assets/raccoon.bin', import.meta.url)), F = 1000 / 60
const his = () => new Raccoon(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer, 1)
const HALF_AN_HOUR = HOUR / 2
type Case = { name: string; s: State; b?: Built }

/** Every kind of work, each on things that are at different steps. */
function cases(w: World): Case[] {
  const out: Case[] = [], s = w.state, stand = (x: number, z: number) => ({ x, z, heading: 0 })
  const add = (name: string, s0: State, activity: object, b?: Built) => out.push({ name, s: { ...s0, activity: { start: NOON, until: NOON + HALF_AN_HOUR, ...activity } as Activity }, ...(b && { b }) })
  const works = (b: Built, act: Action, name: string = b.what, more: object = {}) => {
    const near = (() => { for (let r = 1.4; r < 5; r += 0.3) for (let a = 0; a < 6.28; a += 0.4) { const x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r; if (!land().blocked(x, z) && !walkable(s.built).blocked(x, z)) return stand(x, z) } return stand(b.x, b.z) })()
    for (const far of [0.05, 0.45, 0.9]) { const now: Built = { ...b, left: b.work * (1 - far) }; add(`${name} ${far}`, { ...s, ...near, ...more, built: s.built.map(o => (o === b ? now : o)) }, { kind: 'work', id: b.id, act, rate: b.work * 0.1 }, now) }
    add(`${name} mend`, { ...s, ...near, ...more }, { kind: 'work', id: b.id, act, rate: 1, mend: true }, b)
    add(`${name} apart`, { ...s, ...near, ...more }, { kind: 'apart', id: b.id }, b)
  }
  const h = house(w)
  for (const p of h.parts) works(p, 'stack', `${p.what} ${p.side ?? ''}`, p.side === 'front left' ? { carry: { 'digging stick': { n: 1, old: 0, wet: 0 } } } : {})
  const low = shelter(w)
  for (const p of low.parts) works(p, 'lean')
  const spots: [number, number][] = [[-9, -4], [-9, 6], [6, -8], [0, -11], [-14, -3], [12, 9], [9, 14], [-9, 14], [15, 2], [-15, 8], [2, 18]]
  const kinds: [FormName, Action][] = [['bench', 'tie'], ['chair', 'hit'], ['shelf', 'hit'], ['box', 'cut'], ['swing', 'tie'], ['fence', 'tie'], ['stone basin', 'stack'], ['fish trap', 'weave'], ['bridge', 'stack'], ['bed of leaves', 'spread'], ['garden bed', 'dig']]
  kinds.forEach(([k, act], i) => works(thing(w, k, { ...at(...spots[i]!), turn: 0.4 }), act))
  works(s.built.find(b => b.what === 'table')!, 'press')
  const bed = s.built.find(b => b.what === 'garden bed')!, [x, z] = spot(3, 3), open = { ...s, ...stand(x, z) }
  add('water', { ...s, ...stand(bed.x + 1.5, bed.z) }, { kind: 'water' })
  for (const what of ['stick', 'leaves', 'stone']) add(`gather ${what}`, open, { kind: 'gather', what, many: 6 })
  for (const act of ['tie', 'weave', 'press', 'spread', 'stack', 'lean', 'hang', 'dry', 'hit', 'cut', 'rub', 'dig', 'plant', 'burn'] as Action[]) add(`try ${act}`, open, { kind: 'try', act, then: { event: 'Made it' } })
  return out
}

test('while he works his paws are on the work, and no joint jumps', t => {
  const w = world(t), all = cases(w), v = new THREE.Vector3(), log: string[] = [], none: string[] = []
  for (const { name, s } of all) {
    const rac = his(), bones: THREE.Object3D[] = [], eye = new THREE.Vector3(s.x + 3, ground(s.x, s.z) + 2, s.z + 3)
    rac.root.traverse(o => { if (o instanceof THREE.Bone) bones.push(o) })
    let i0 = 0
    while (!atWork(s, NOON + i0 * 100) && i0 < 200) i0++
    if (i0 >= 200) { none.push(name); continue }
    rac.update(s, NOON + i0 * 100 - 100, 1, eye)
    let far = 0, when = 0, fast = 0, where = '', last: THREE.Quaternion[] | undefined
    for (let i = 0; i < 10.5 * 60; i++) {
      const now = NOON + i0 * 100 + i * F, d = atWork(s, now)
      rac.update(s, now, F / 1000, eye); rac.root.updateMatrixWorld(true)
      const q = bones.map(b => b.quaternion.clone())
      if (last && i > 60) q.forEach((x, j) => { const k = (x.angleTo(last![j]!) * 1000) / F; if (k > fast) { fast = k; where = `${bones[j]!.name} at ${(i / 60).toFixed(1)}` } })
      last = q
      if (d && i > 90) for (const side of ['L', 'R'] as const) if (d[side].k > 0.99) { const m = rac.palms[side].distanceTo(v.set(...d[side].at)); if (m > far) { far = m; when = i / 60 } }
    }
    if (far > 0.1) log.push(`${name}: ${(far * 100).toFixed(0)} cm away at ${when.toFixed(1)} s`)
    if (fast > 30) log.push(`${name}: ${fast.toFixed(0)} rad/s, ${where}`)
  }
  assert.deepEqual(none, [], 'each kind of work has a movement')
  assert.deepEqual(log, [])
})

test('his place is on free ground beside the work, he walks there, and each window has him at the same place', t => {
  const w = world(t), all = cases(w), v = new THREE.Vector3(); let placed = 0
  for (const { name, s, b } of all) {
    const first = poseAt(s, NOON), end = poseAt(s, NOON + 30_000), copy = JSON.parse(JSON.stringify(s)) as State
    for (const at of [NOON, NOON + 700, NOON + 9100, NOON + 61_300]) { assert.deepEqual(poseAt(copy, at), poseAt(s, at), name); assert.deepEqual(atWork(copy, at), atWork(s, at), name) }
    // In the window and in the past the state has lost what nobody may see, and the last digits.
    const seen = tidy(JSON.parse(JSON.stringify(outside({ now: NOON, name: 'x', state: s, page: null, cost: null } as unknown as View)))) as View
    for (const at of [NOON + 700, NOON + 9100, NOON + 61_300]) {
      const p = poseAt(seen.state, at), q = poseAt(s, at), a = atWork(seen.state, at), c = atWork(s, at)
      assert(Math.hypot(p.x - q.x, p.z - q.z) < 0.02 && a?.kind === c?.kind, `${name}: in the window he is at another place`)
      if (a && c) assert(Math.hypot(...a.R.at.map((n, i) => n - c.R.at[i]!)) < 0.05, `${name}: in the window his paw is at another place`)
    }
    assert(Math.hypot(first.x - s.x, first.z - s.z) < 1e-6, `${name}: he begins where he stands`)
    for (let i = 1, p = first; i < 600; i++) { const q = poseAt(s, NOON + i * 50), d = Math.hypot(q.x - p.x, q.z - p.z); assert(d < 0.05, `${name}: ${d.toFixed(2)} m in one step`); p = q }
    if (!b || end.walked === 0) continue
    placed++
    assert(!land().blocked(end.x, end.z) && !walkable(s.built.filter(o => o !== b)).blocked(end.x, end.z), `${name}: something stands there`)
    // What he has in his paws, or his paws, come to the thing.
    let near = Infinity
    for (let i = 0; i < 260; i++) { const d = atWork(s, NOON + 30_000 + i * 50)!; for (const side of ['L', 'R'] as const) { v.set(...d[side].at); near = Math.min(near, distanceTo(b, v.x, v.z)) } }
    assert(near < 0.3, `${name}: ${near.toFixed(2)} m from the thing`)
  }
  assert(placed > 100, `${placed}`)
})

test('at the end of the work and when a voice ends it he stands where he was, and the work takes as long as before', t => {
  for (const voice of [false, true]) {
    const w = world(t), b = thing(w, 'table', { ...at(3, 3), turn: 0.4 }, {}, 0.2), [x, z] = spot(4.5, 4.2)
    Object.assign(w.state, { x, z, heading: 1 })
    const left = b.left
    w.acts({ kind: 'work', id: b.id, act: 'tie', rate: 1, start: NOON, until: NOON + 60_000 })
    const start = { x: w.state.x, z: w.state.z }
    t.mock.timers.tick(20_000)
    assert.deepEqual({ x: w.state.x, z: w.state.z }, start, 'the state says where he began')
    let was = poseAt(w.state, w.now()); assert(was.walked > 0.3 && !was.moving)
    if (voice) w.hear('Hello!')
    for (let i = 0; i < 900 && w.state.activity.kind === 'work'; i++) { was = poseAt(w.state, w.now()); t.mock.timers.tick(50) }
    const now = poseAt(w.state, w.now()), took = w.now() - NOON
    assert(w.state.activity.kind !== 'work')
    if (!now.moving) assert(Math.hypot(now.x - was.x, now.z - was.z) < 0.05, 'no jump')
    if (!voice) assert(took >= 60_000 && took < 60_200, `${took}`)
    assert(Math.abs(left - w.state.built[0]!.left - took / HOUR) < 0.01)
    t.mock.timers.reset(); w.stop()
  }
})

test('the sticks of the shelter are as many as he has put there', () => {
  const frame = (n: number, has: number) => ({ mix: { lean: { of: 'stick', n, has, need: 10, fit: 1 } } }) as unknown as Built
  const sticks = (b: Built, far: number) => Math.max(0, frameParts(b, far) - FRAME.posts)
  assert.equal(leaning(frame(10, 10)), 10); assert.equal(leaning(frame(5, 5)), 10); assert.equal(leaning(frame(5, 10)), 5, 'a pole does the work of two')
  for (let n = 0; n <= 10; n++) assert.equal(sticks(frame(10, 10), n / 10), n)
  assert.equal(frameParts(frame(10, 10), 0), 0)
  for (let k = 0, was = 0; k <= 1; k += 0.001) { const n = frameParts(frame(10, 10), k); assert(n - was <= 1 && n >= was, 'one after the other'); was = n }
})

test('no joint jumps when he begins, when he is done, and when he is called away in the middle', t => {
  const w = world(t), all = cases(w).filter(c => /^(post front left|wall back|roof left|floor|door|frame|cover|table|chair|swing|garden bed) .*0\.45|^water|^gather stick|^try (weave|tie|hang|stack)/.test(c.name)), log: string[] = []
  assert(all.length > 14)
  for (const { name, s } of all) for (const ends of [6.4, 9.3]) {
    const rac = his(), bones: THREE.Object3D[] = [], eye = new THREE.Vector3(s.x + 3, ground(s.x, s.z) + 2, s.z + 3)
    // The legs are not in this: at the edge of a floor each walk has one quick step.
    rac.root.traverse(o => { if (o instanceof THREE.Bone && !/^(thigh|shin|foot|toe)/.test(o.name)) bones.push(o) })
    const stop = NOON + ends * 1000, p = poseAt(s, stop), before: State = { ...s, activity: { kind: 'idle', start: NOON - 60_000 } }, after: State = { ...s, ...(s.activity.kind === 'work' || s.activity.kind === 'water' ? { x: p.x, z: p.z, heading: p.heading } : {}), activity: { kind: 'idle', start: stop } }
    let last: THREE.Quaternion[] | undefined, fast = 0, where = ''
    for (let i = -120; i < (ends + 3) * 60; i++) {
      const now = NOON + i * F
      rac.update(i < 0 ? before : now < stop ? s : after, now, F / 1000, eye)
      const q = bones.map(b => b.quaternion.clone())
      if (last && i > -60) q.forEach((x, j) => { const k = (x.angleTo(last![j]!) * 1000) / F; if (k > fast) { fast = k; where = `${bones[j]!.name} at ${(i / 60).toFixed(2)}` } })
      last = q
    }
    if (fast > 40) log.push(`${name}, ends ${ends}: ${fast.toFixed(0)} rad/s, ${where}`)
  }
  assert.deepEqual(log, [])
})
