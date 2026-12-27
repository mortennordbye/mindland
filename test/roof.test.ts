import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import * as THREE from 'three'
import { house, shelter, spot, thing } from './home.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, MINUTE } from '../src/shared/clock.ts'
import { ground, treesNear, type Pt } from '../src/shared/land.ts'
import { level, local, outOf, standing, walkable, type Built, type Home } from '../src/shared/made.ts'
import type { Activity, State } from '../src/shared/state.ts'
import { rain } from '../src/shared/weather.ts'
import { housePart, shelterPart } from '../src/web/home.ts'
import { ownThing } from '../src/web/own.ts'
import { Parts } from '../src/web/parts.ts'
import { Raccoon } from '../src/web/raccoon.ts'
import { berth, reclines, roomOver, SITS, stanceOf, STANDS } from '../src/web/stance.ts'

let NOON = Date.UTC(2026, 5, 25, 6) + 10 * HOUR // a dry morning in summer
while (rain(NOON) || rain(NOON + HOUR) || rain(NOON + 3 * HOUR)) NOON += DAY
function world(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOON })
  const w = new World(mkdtempSync(join(tmpdir(), 'ai-roof-')))
  t.after(() => w.stop())
  return w
}
const file = readFileSync(new URL('../assets/raccoon.bin', import.meta.url)), F = 1000 / 60
const his = () => new Raccoon(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer, 1)
const at = (s: State, [x, z]: Pt, heading: number, activity: object, more: Partial<State> = {}): State => ({ ...s, x, z, heading, activity: { start: NOON, until: NOON + 8 * HOUR, ...activity } as Activity, ...more })
/** The lowest part of what is drawn over a point, from the ground there or the floor. */
function drawn(make: (o: Parts) => void, base: THREE.Matrix4) {
  const o = new Parts(1), g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), ray = new THREE.Raycaster()
  make(o); o.into(g, new Proxy({}, { get: () => m }) as never); g.applyMatrix4(base); g.updateMatrixWorld(true)
  return (x: number, y: number, z: number) => { let best = Infinity; for (const [a, b] of [[0, 0], [0.03, 0], [-0.03, 0], [0, 0.03], [0, -0.03]] as const) { ray.set(new THREE.Vector3(x + a, y + 0.25, z + b), new THREE.Vector3(0, 1, 0)); best = Math.min(best, (ray.intersectObject(g)[0]?.distance ?? Infinity) + 0.25) } return best }
}
const placed = (h: { x: number; z: number; turn: number }, y: number) => new THREE.Matrix4().compose(new THREE.Vector3(h.x, y, h.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h.turn), new THREE.Vector3(1, 1, 1))

test('the free height over a point is that of the thing as it is drawn: a shelter, a house and an own thing with a roof', t => {
  const w = world(t), low = shelter(w), built = w.state.built, up = drawn(o => { for (const p of low.parts) { o.begin(p, new THREE.Matrix4()); shelterPart(o, p, low) } }, placed(low, ground(low.x, low.z)))
  let last = 0
  for (const v of [-0.6, -0.4, -0.2, 0, 0.15]) {
    const some = [-0.7, -0.35, 0, 0.35, 0.7].map(u => { const [x, z] = outOf(low, u, v), y = standing(built, x, z); return { says: roomOver(built, x, z), is: up(x, y, z) } }), says = Math.min(...some.map(o => o.says)), is = Math.min(...some.map(o => o.is))
    assert(says <= is + 0.03 && says > is - 0.14, `${v}: ${says.toFixed(2)} and drawn ${is.toFixed(2)}`); assert(says > last, 'higher to the front'); last = says
  }
  assert(roomOver(built, ...outOf(low, 0, 0.05)) < SITS && roomOver(built, ...outOf(low, 0, 1)) === Infinity && roomOver(built, ...outOf(low, 1.6, 0)) === Infinity)
  const bare = built.map((b): Built => (b.what === 'frame' ? { ...b, left: b.work * 0.99 } : b)); assert.equal(roomOver(bare, ...outOf(low, 0, 0.05)), Infinity, 'no stick leans there yet')

  const h = house(w), all = w.state.built, top = drawn(o => { for (const p of h.parts) { o.begin(p, new THREE.Matrix4()); housePart(o, p, h) } }, placed(h, level(h)))
  for (const u of [-1.5, -0.8, 0.5, 1.3]) { const [x, z] = outOf(h, u, 0.3), says = roomOver(all, x, z), is = top(x, standing(all, x, z), z); assert(says > STANDS && says <= is + 0.05 && says > is - 0.2, `${u}: ${says} and drawn ${is}`) }

  const [x, z] = spot(-6, 9), own = (stick: 'pole' | 'log') => { const b = thing(w, 'own', { x, z, turn: 0.4 }, { how: 'tie', mix: { body: { of: stick, need: 1, n: 1, has: 1, fit: 0.7, parts: { [stick]: 4, fern: 6, vine: 2 } } } } as Partial<Built>); const y = standing(w.state.built, x, z), up = drawn(o => { o.begin(b, new THREE.Matrix4()); ownThing(o, b) }, placed(b, y)); return { b, is: Math.min(...[0, 1, 2, 3, 4, 5, 6, 7].map(i => up(x + 0.3 * Math.cos(i * 0.785), y, z + 0.3 * Math.sin(i * 0.785)))) } }
  for (const k of ['pole', 'log'] as const) { const { b, is } = own(k), says = roomOver([b], x, z); assert(says < STANDS && Math.abs(says - is) < 0.12, `${k}: ${says} and drawn ${is}`) }
})

test('what he does under a low roof he does sitting, he rests and sleeps lying, and he goes in and out on four paws', t => {
  const w = world(t), low = shelter(w), s = w.state, inn = outOf(low, 0, 0.05), into = low.turn + Math.PI, how = (activity: object, now = NOON + 1000) => stanceOf(at(s, inn, into, activity), now)
  for (const kind of ['idle', 'eat', 'write', 'draw', 'sing', 'try'] as const) { const st = how({ kind, act: 'tie', then: { event: '' } }); assert.equal(st.how, 'sit', kind); assert(st.low && Math.cos(st.at!.turn - low.turn) > 0.99, 'he looks out') }
  const rest = how({ kind: 'rest' }), sleep = how({ kind: 'sleep' })
  assert.equal(rest.how, 'flat'); assert.equal(sleep.how, 'curled'); assert(Math.abs(Math.sin(rest.at!.turn - low.turn)) > 0.9, 'along it')
  const out = outOf(low, 0, 3), path = [out, inn], walk = at(s, out, into, { kind: 'walk', path, to: 'shelter' })
  assert.equal(stanceOf(walk, NOON).how, 'stand'); assert.equal(stanceOf(walk, NOON + 4500).how, 'four'); assert.equal(stanceOf(at(s, inn, low.turn, { kind: 'walk', path: [...path].reverse(), to: 'grass' }), NOON + 200).how, 'four')
  const h = house(w), [x, z] = outOf(h, -0.5, 0.4), home = (activity: object) => stanceOf(at(w.state, [x, z], h.turn, activity), NOON + 1000)
  for (const kind of ['idle', 'eat', 'write']) assert.deepEqual(home({ kind }), { how: 'stand', low: false }, kind)
  assert.equal(home({ kind: 'rest' }).how, 'sit'); assert.equal(stanceOf(at(w.state, outOf(h, -0.5, 3), into, { kind: 'walk', path: [outOf(h, -0.5, 3), [x, z]], to: 'house' }), NOON + 2000).how, 'stand')
})

test('in a long rest he lies down after some minutes, and now and then he sits up. Not in the rain, and not on a seat', t => {
  const w = world(t), here = spot(1, 2, 2), s = at(w.state, here, 0.3, { kind: 'rest' }), lies = (q: number, o = s) => reclines(o, NOON + q)
  assert(!lies(0) && !lies(2.5 * MINUTE) && lies(8 * MINUTE) && lies(15 * MINUTE))
  const some = Array.from({ length: 30 }, (_, i) => reclines({ ...s, activity: { kind: 'rest', start: NOON - 40 * DAY - i * HOUR, until: NOON + DAY } }, NOON)); assert(some.includes(true) && some.includes(false))
  assert(!lies(15 * MINUTE, { ...s, activity: { ...s.activity, on: 'b1' } as Activity })); assert(!lies(15 * MINUTE, { ...s, body: { ...s.body, wet: 0.9 } }))
})

test('where he sits or lies no part of him is in a wall, a trunk or a stone, and in the open he keeps his direction', t => {
  const w = world(t), h = house(w), b = w.state.built, g = walkable(b), free = [[1, 2], [16, 12], [-14, 9], [9, -16]].map(([x, z]) => spot(x!, z!, 2)).find(p => Math.hypot(p[0] - h.x, p[1] - h.z) > 5)!
  assert.deepEqual(berth(b, { x: free[0], z: free[1], heading: 1.1 }, 'flat'), { x: free[0], z: free[1], turn: 1.1 })
  let turned = 0, all = 0
  const tries = [...treesNear(...free, 30).slice(0, 25).map(t => [t.x, t.z, t.trunk + 0.25] as const), [...outOf(h, 0, -1.4), 0] as const, [...outOf(h, 1.5, 0), 0] as const]
  for (const [x, z, r] of tries) for (const a of [0.4, 2.5, 4.6]) for (const how of ['flat', 'curled', 'sit'] as const) {
    const me = { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r, heading: a + Math.PI }
    if (g.blocked(me.x, me.z)) continue
    const o = berth(b, me, how), ends: Pt[] = how === 'curled' ? [[-0.42, 0], [0.42, 0]] : [[0, 0.5], [0, how === 'sit' ? -0.2 : -0.4]]
    all++; if (ends.some(e => g.blocked(...outOf({ ...me, turn: me.heading }, ...e)))) turned++
    assert(ends.filter(e => g.blocked(...outOf(o, ...e))).length === 0 && Math.hypot(o.x - me.x, o.z - me.z) < 0.31, `${how} at ${me.x}, ${me.z}`)
  }
  assert(all > 30 && turned > 10, `${turned} of ${all}`)
})

/** How far his joints, with the thickness of him round each one, come through the sticks of the shelter. */
const EARS: [string, number][] = [['head', 0.16], ['ear.L', 0.04], ['ear.R', 0.04], ['neck', 0.12], ['chest', 0.13], ['spine', 0.12], ['hips', 0.12], ['hand.L', 0.03], ['hand.R', 0.03]]
function through(rac: Raccoon, h: Home, built: Built[]) {
  let most = -Infinity, which = ''; const v = new THREE.Vector3()
  rac.root.updateMatrixWorld(true)
  for (const [n, r] of EARS) { rac.root.getObjectByName(n)!.getWorldPosition(v); const [, d] = local(h, v.x, v.z), over = v.y + r - standing(built, v.x, v.z) - roomOver(built, v.x, v.z); if (d < 0.43 && over > most) { most = over; which = n } }
  return { most, which }
}
test('nothing of him comes through the roof, whatever he does there, and on the way in and out no joint jumps', t => {
  const w = world(t), low = shelter(w), s = { ...w.state, woke: NOON - 3 * HOUR }, inn = outOf(low, 0, 0.05), out = outOf(low, 0.3, 2.6), into = low.turn + Math.PI, eye = new THREE.Vector3(...[out[0], 2 + ground(...out), out[1]] as const)
  for (const activity of [{ kind: 'idle' }, { kind: 'rest' }, { kind: 'eat', what: 'fruit' }, { kind: 'write' }, { kind: 'sing' }, { kind: 'try', act: 'tie', then: { event: '' } }, { kind: 'try', act: 'hit', then: { event: '' } }, { kind: 'sleep' }, { kind: 'try', act: 'hang', then: { event: '' } }]) {
    const rac = his(), here = at(s, inn, into, activity)
    for (let q = 0; q < 90_000; q += 700) { rac.update(here, NOON + 3000 + q, 100, eye); const { most, which } = through(rac, low, s.built); assert(most < 0.06, `${activity.kind}: ${which} ${most.toFixed(2)} at ${q}`) }
  }
  // In, a thought, a rest, his sleep, awake again, and out. Each one goes softly into the next.
  const rac = his(), bones: THREE.Object3D[] = [], steps: [number, object][] = [[8000, { kind: 'walk', path: [out, inn], to: 'shelter' }], [8000, { kind: 'idle' }], [8000, { kind: 'rest' }], [8000, { kind: 'sleep' }], [8000, { kind: 'idle' }], [8000, { kind: 'walk', path: [inn, out], to: 'grass' }]]
  rac.root.traverse(o => { if (o instanceof THREE.Bone && !/finger|tips|teeth/.test(o.name)) bones.push(o) })
  let now = NOON + 2 * MINUTE, last: THREE.Vector3[] | undefined, fast = 0, where = '', deep = -Infinity, at_ = ''
  rac.update(at(s, out, into, { kind: 'idle' }), now, 100, eye)
  for (const [long, activity] of steps) {
    const from = now, walks = (activity as { kind: string }).kind === 'walk', here = at(s, walks && (activity as { path: Pt[] }).path[0] === out ? out : inn, into, { ...activity, start: from, until: from + HOUR })
    for (; now < from + long; now += F) {
      rac.update(here, now, F / 1000, eye); rac.root.updateMatrixWorld(true)
      const is = bones.map(b => b.getWorldPosition(new THREE.Vector3()))
      if (last) is.forEach((p, i) => { const v = (p.distanceTo(last![i]!) * 1000) / F; if (v > fast) { fast = v; where = `${bones[i]!.name} in ${JSON.stringify(activity).slice(0, 20)} at ${((now - from) / 1000).toFixed(2)}` } })
      last = is
      const { most, which } = through(rac, low, s.built); if (most > deep) { deep = most; at_ = `${which} in ${JSON.stringify(activity).slice(0, 20)} at ${((now - from) / 1000).toFixed(2)}` }
    }
  }
  assert(fast < 5, `${fast.toFixed(1)} m a second: ${where}`); assert(deep < 0.12, `${deep.toFixed(2)} m through the roof: ${at_}`)
})

test('an animal that he carries lies on his paws, when he stands, eats, rests and is low under a roof', t => {
  const w = world(t), low = shelter(w), r = his(); r.holds = true; const EYE = new THREE.Vector3(0, 2, 0)
  const away = spot(0, 6)
  for (const [name, [x, z]] of [['open', away], ['low', [low.x, low.z]]] as const) for (const activity of [{ kind: 'idle' }, { kind: 'rest' }, { kind: 'eat', what: 'berries' }]) {
    const s = at(w.state, [x, z], low.turn, activity); for (let i = 0; i < 240; i++) r.update(s, NOON + 60_000 + i * F, F / 1000, EYE)
    const a = r.lies(), b = r.between, floor = ground(a.x, a.z), what = `${name} ${activity.kind}`
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.05 && Math.abs(a.y - b.y) < 0.12, `${what}: it is not on his paws`); assert.ok(a.y > floor - 0.06, `${what}: ${(a.y - floor).toFixed(2)} under the ground`)
    if (name === 'low' && activity.kind === 'rest') assert.ok(a.y - floor < 0.3, `${what}: it hangs ${(a.y - floor).toFixed(2)} over the ground`)
  }
})
