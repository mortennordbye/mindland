import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { test, type TestContext } from 'node:test'
import * as THREE from 'three'
import { at, fire, heap, house, LAND, settle, shelter, spot, thing } from './home.ts'
import { Past } from '../src/server/past.ts'
import { openWindow, outside } from '../src/server/window.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import type { Action, FormName } from '../src/shared/craft.ts'
import { ground, land, WATER, waterNear } from '../src/shared/land.ts'
import { boxes, distanceTo, HV, level, local, walkable, type Built } from '../src/shared/made.ts'
import { tidy } from '../src/shared/past.ts'
import { allSeen } from '../src/shared/seen.ts'
import { poseAt, type Activity, type State, type View } from '../src/shared/state.ts'
import { rain } from '../src/shared/weather.ts'
import { atWork, frameParts, leaning, FRAME, keepPlace, placeOf } from '../src/shared/work.ts'
import { Raccoon } from '../src/web/raccoon.ts'

let NOON = Date.UTC(2026, 11, 25, 6) + 10 * HOUR // a dry morning
while (rain(NOON) || rain(NOON + HOUR) || rain(NOON + 2 * HOUR)) NOON += DAY
function world(t: TestContext, dir = mkdtempSync(join(tmpdir(), 'ai-work-'))) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOON })
  const w = new World(dir)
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
    // A part of a house is built when the parts before it stand there, and the ones after it do not.
    const later = new Set(b.site ? s.built.slice(s.built.indexOf(b) + 1).filter(o => o.site === b.site) : [])
    for (const far of [0.05, 0.45, 0.9]) { const now: Built = { ...b, left: b.work * (1 - far) }; add(`${name} ${far}`, { ...s, ...near, ...more, built: s.built.filter(o => !later.has(o)).map(o => (o === b ? now : o)) }, { kind: 'work', id: b.id, act, rate: b.work * 0.1 }, now) }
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
  for (const row of [0, 1, 2]) add(`plant row ${row}`, { ...s, ...stand(bed.x + 1.5, bed.z) }, { kind: 'try', act: 'plant', then: { row: '', key: String(row), event: 'Planted seeds' } }, bed)
  add('small apart', open, { kind: 'try', act: 'tie', then: { event: 'Took the basket apart' } })
  for (const what of ['stick', 'leaves', 'stone']) add(`gather ${what}`, open, { kind: 'gather', what, many: 6 })
  for (const act of ['tie', 'weave', 'press', 'spread', 'stack', 'lean', 'hang', 'dry', 'hit', 'cut', 'rub', 'dig', 'plant', 'burn'] as Action[]) add(`try ${act}`, open, { kind: 'try', act, then: { event: 'Made it' } })
  return out
}

/** The points of his head that lie furthest out, on each side. */
function headOf(rac: Raccoon) {
  const skin = rac.skin, at = skin.geometry.attributes, head = skin.skeleton.bones.findIndex(b => b.name === 'head'), under = new Set<number>(), p = new THREE.Vector3(), middle = new THREE.Vector3(), all: { i: number; p: THREE.Vector3 }[] = []
  skin.skeleton.bones[head]!.traverse(o => { const i = skin.skeleton.bones.indexOf(o as THREE.Bone); if (i >= 0) under.add(i) })
  for (let i = 0; i < at.position!.count; i++) { let k = 0; for (let j = 0; j < 4; j++) if (under.has(at.skinIndex!.getComponent(i, j))) k += at.skinWeight!.getComponent(i, j) / (at.skinWeight!.normalized ? 1 : 255); if (k > 0.9) { p.fromBufferAttribute(at.position!, i); all.push({ i, p: p.clone() }); middle.add(p) } }
  middle.divideScalar(all.length)
  const out = new Set<number>()
  for (let a = 0; a < 90; a++) { const y = 1 - (2 * (a + 0.5)) / 90, r = Math.sqrt(1 - y * y), way = new THREE.Vector3(Math.cos(a * 2.4) * r, y, Math.sin(a * 2.4) * r); out.add(all.reduce((m, o) => (o.p.clone().sub(middle).dot(way) > m.p.clone().sub(middle).dot(way) ? o : m)).i) }
  return () => [...out].map(i => skin.localToWorld(skin.getVertexPosition(i, new THREE.Vector3())))
}
/** What a point is inside of: a wall, a post or the open door. */
function inside(built: Built[], q: THREE.Vector3): string {
  for (const b of built) if ((b.what === 'wall' || b.what === 'post' || b.what === 'door') && b.left < b.work * (b.what === 'post' ? 0.5 : 0.7)) {
    const [u, v] = local(b, q.x, q.z), y = q.y - level(b)
    if (y > 1.75) continue
    if (b.what === 'door') { const x = u + 0.95, z = v - HV - 0.05, a = x * Math.cos(0.5) + z * Math.sin(0.5), c = z * Math.cos(0.5) - x * Math.sin(0.5); if (y < 1.55 && a > 0 && a < 0.88 && Math.abs(c) < 0.03) return 'door' }
    else if (boxes(b).some(([x, z, w, d]) => Math.abs(u - x) < w / 2 && Math.abs(v - z) < d / 2)) return `${b.what} ${b.side}`
  }
  return ''
}

test('his head is never inside a wall, a post or the door', t => {
  const w = world(t), log: string[] = []
  assert.equal(inside([{ what: 'wall', side: 'back', x: 0, z: 0, turn: 0, work: 1, left: 0 } as Built], new THREE.Vector3(0, ground(0, 0) + 0.5, -HV)), 'wall back')
  for (const { name, s } of cases(w)) {
    if (!s.built.some(b => b.what === 'post' && Math.hypot(b.x - s.x, b.z - s.z) < 5)) continue
    const rac = his(), head = headOf(rac), eye = new THREE.Vector3(s.x + 3, ground(s.x, s.z) + 2, s.z + 3)
    let i0 = 0
    while (!atWork(s, NOON + i0 * 100) && i0 < 200) i0++
    rac.update(s, NOON + i0 * 100 - 100, 1, eye)
    const hits = new Map<string, number[]>()
    for (let i = 0; i < 10 * 30; i++) {
      const now = NOON + i0 * 100 + (i * 1000) / 30
      rac.update(s, now, 1 / 30, eye)
      if (i % 5 || i < 30) continue
      rac.root.updateMatrixWorld(true)
      for (const q of head()) { const what = inside(s.built, q); if (what) { hits.set(what, [...(hits.get(what) ?? []), Math.round(i / 3) / 10]); break } }
    }
    for (const [what, at] of hits) log.push(`${name}: in ${what} at ${at.join()} s`)
  }
  assert.deepEqual(log, [])
})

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

const FAR = 0.9

test('during the whole time of the work he is on free ground, and never near a fire', t => {
  const w = world(t), all = cases(w); let hot = 0, r = 7
  const chance = () => (r = (r * 16807) % 2147483647) / 2147483647
  for (const { name, s, b } of all) for (let i = 0; i < 4; i++) {
    // A fire somewhere beside the thing: it burns, or it is only hot still.
    const mid = b ?? s, turn = chance() * 6.28, far = 0.5 + chance() * 1.6, f = { id: 'f1', x: mid.x + Math.sin(turn) * far, z: mid.z + Math.cos(turn) * far, until: NOON + (i % 2 ? HOUR : -HOUR / 3) }, lit: State = { ...s, fires: [f], activity: { ...s.activity } }
    if (!placeOf(lit)) continue
    hot++
    let near = Math.min(FAR, Math.hypot(s.x - f.x, s.z - f.z)), end = 0
    for (let at = 0; at <= HALF_AN_HOUR; at += at < 30_000 ? 50 : 20_000) {
      const p = poseAt(lit, NOON + at), d = Math.hypot(p.x - f.x, p.z - f.z); assert(d > near - 0.03, `${name}: ${d.toFixed(2)} m from the fire`); near = Math.max(near, Math.min(FAR, d)); end = d
      if (at > 30_000) assert(!land().blocked(p.x, p.z) && !walkable(s.built.filter(o => o !== b)).blocked(p.x, p.z), `${name}: something stands there`)
    }
    assert(end >= FAR, `${name}: he works ${end.toFixed(2)} m from the fire`)
  }
  assert(hot > 200, `${hot}`)
})

test('he goes along a frame only as far as the ground is free', t => {
  const w = world(t), low = shelter(w), b = low.parts.find(p => p.what === 'frame')!, log: string[] = []; let r = 11, went = 0, short = 0
  const chance = () => (r = (r * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 500; i++) {
    const x = b.x + (chance() - 0.5) * 60, z = b.z + (chance() - 0.5) * 60, done = chance() * 0.6, frame: Built = { ...b, x, z, turn: chance() * 6.28, left: b.work * (1 - done) }, a = chance() * 6.28
    const box = thing(w, 'box', { x: x + Math.sin(a) * 1.7, z: z + Math.cos(a) * 1.7, turn: a }), s0: State = { ...w.state, x: x + 2.4, z: z + 1, built: [frame, box] }; w.state.built = w.state.built.filter(o => o !== box)
    if (land().blocked(s0.x, s0.z)) continue
    const s = { ...s0, activity: { kind: 'work', id: b.id, act: 'lean', rate: b.work * (1 - done) * 2, start: NOON, until: NOON + HALF_AN_HOUR } } as State, place = placeOf(s)
    if (!place) continue
    went++; if (place.row![1] - place.row![0] < 1.99) short++
    for (let at = 30_000; at <= HALF_AN_HOUR; at += 7_000) { const p = poseAt(s, NOON + at); if (land().blocked(p.x, p.z) || walkable([box]).blocked(p.x, p.z)) { log.push(`${i} at ${at / 1000} s`); break } }
  }
  assert.deepEqual(log, []); assert(went > 200 && short > 20, `${went} ${short}`)
})

test('his place stays when the world changes during the work, each window has the same place, and it is never saved', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-work-')), w = world(t, dir)
  const view = (w: World): View => ({ now: w.now(), name: 'x', state: w.state, page: null, cost: null }), past = (w: World) => { const p = new Past(dir, () => { const { now, cost, ...kept } = view(w); return kept }, v => outside({ ...v, now: 0, cost: null }), w); w.on('change', p.note); return p }
  const dist = mkdtempSync(join(tmpdir(), 'ai-dist-')); mkdirSync(join(dist, 'garden')); for (const f of ['index.html', 'main.js', 'raccoon.bin', 'garden.bin']) writeFileSync(join(dist, f), '<html ')
  /** What a window that opens now gets from the server. */
  const news = async (w: World): Promise<View> => {
    const server = openWindow(w, () => view(w), () => undefined, dist); await new Promise<void>(r => server.listen(0, '127.0.0.1', r))
    const stop = new AbortController(), { port } = server.address() as { port: number }, got = await fetch(`http://127.0.0.1:${port}/news`, { signal: stop.signal }), read = got.body!.getReader(); let text = ''
    while (!/data: \{.*\}\n\n/.test(text)) text += new TextDecoder().decode((await read.read()).value)
    stop.abort(); server.closeAllConnections(); server.close()
    const v = JSON.parse(/data: (\{.*\})\n\n/.exec(text)![1]!) as View; keepPlace(v.state.activity, v.place); return v
  }
  let log = past(w)
  const b = thing(w, 'bench', { ...at(3, 3), turn: 0.4 }, {}, 0.3), [x, z] = spot(4.6, 4.4)
  Object.assign(w.state, { x, z, heading: 1 })
  w.acts({ kind: 'work', id: b.id, act: 'tie', rate: 0.1, start: NOON, until: NOON + HALF_AN_HOUR })
  t.mock.timers.tick(20_000)
  const his = poseAt(w.state, w.now()); assert(his.walked > 0.3)
  const same = async (why: string) => { for (const s of [w.state, (await news(w)).state]) { const p = poseAt(s, w.now()); assert(Math.hypot(p.x - his.x, p.z - his.z) < 1e-6, why); assert(atWork(s, w.now()), why) } }
  await same('at first')
  heap(w, { stick: 4 }); w.changed(); await same('a heap comes where he stood')
  w.state.heaps = [{ ...w.state.heaps[0]!, x: his.x + 0.3, z: his.z }]; w.changed(); await same('and beside him')
  w.state.heaps = []; w.changed(); await same('the heap goes')
  fire(w); w.changed(); await same('a fire comes'); w.state.fires = []
  thing(w, 'box', { x: his.x + 0.8, z: his.z, turn: 0 }); w.changed(); await same('a hand puts a box there')
  w.state.built = w.state.built.filter(o => o.what !== 'box').map(o => ({ ...o })); w.changed(); await same('the hand takes it away')
  // After a restart the world chooses once again, from what is there now, and a window gets that place.
  heap(w, { stick: 4 }); w.save(); w.stop()
  const next = new World(dir); t.after(() => next.stop()); next.state.heaps = []; next.changed()
  assert.equal(next.state.activity.kind, 'work')
  const p = poseAt(next.state, next.now()), q = poseAt((await news(next)).state, next.now())
  assert(p.walked > 0.3 && Math.hypot(p.x - q.x, p.z - q.z) < 1e-6, 'after a restart')
  // Nothing of it is in his files: not in his life, not in the log, not in the past.
  log = past(next)
  const all = cases(next); let went = 0
  for (const { name, s } of all) {
    const { start: _, until: __, ...act } = s.activity as Extract<Activity, { kind: 'work' }>, given = { ...act, start: next.now(), until: next.now() + HALF_AN_HOUR } as Activity, keys = Object.keys(given).sort()
    next.state = { ...s, activity: given, died: null } as State; next.acts(given); if (placeOf(next.state)) went++
    next.save()
    assert.deepEqual(Object.keys((JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8')) as State).activity).sort(), keys, name)
    assert('place' in (await news(next)), name)
  }
  assert(went > 100, `${went}`)
  await new Promise(r => setImmediate(r)); assert(log.at(next.now()))
  const files: string[] = []
  for (const f of readdirSync(dir, { recursive: true, withFileTypes: true })) if (f.isFile()) { files.push(f.name); const raw = readFileSync(join(f.parentPath, f.name)); assert(!/"way":|"place":\{/.test(String(f.name.endsWith('.gz') ? gunzipSync(raw) : raw)), f.name) }
  assert(files.includes('world.json') && files.some(f => /^\d+\.jsonl/.test(f)), files.join())
})

test('he fishes in the water, and the point of the spear goes down', t => {
  const w = world(t), found = (from: number, to: number) => { for (let r = 2; r < 200; r++) for (let a = 0; a < 6.28; a += 0.1) { const x = w.state.x + Math.sin(a) * r, z = w.state.z + Math.cos(a) * r, y = ground(x, z) - WATER; if (y > from && y < to && !land().blocked(x, z) && waterNear(x, z, 1.4)) return [x, z] as const } assert.fail('no such bank') }, low = found(0, 0.18), high = found(0.5, 2)
  // From a high bank only the spear comes to the water.
  for (const [from, spear] of [[low, true], [high, true], [low, false]] as const) for (const event of ['Caught a fish', 'Tried to hit with the spear. It did not work']) {
    const s0: State = { ...w.state, x: from[0], z: from[1], heading: 1, built: [], carry: spear ? { spear: { n: 1, old: 0, wet: 0 } } : {} }, a: Activity = { kind: 'try', act: 'hit', start: NOON, until: NOON + HALF_AN_HOUR, then: { event, ...(event === 'Caught a fish' && { skill: 'fishing' as const }) } }, s = { ...s0, activity: a }, p = poseAt(s, NOON + 20_000)
    assert(!land().blocked(p.x, p.z)); let deep = Infinity, reach = 0
    const rac = his(), eye = new THREE.Vector3(p.x + 3, p.y + 2, p.z + 3)
    for (let i = -120; i < 260; i++) { const now = NOON + 20_000 + i * F * 2, d = atWork(s, now)!; rac.update(s, now, (F * 2) / 1000, eye); rac.root.updateMatrixWorld(true); if (i > 0) for (const k of ['L', 'R'] as const) reach = Math.max(reach, rac.palms[k].distanceTo(new THREE.Vector3(...d[k].at))) }
    assert(reach < 0.12, `his paw is ${reach.toFixed(2)} m away`)
    for (let i = 0; i < 100; i++) {
      const d = atWork(s, NOON + 20_000 + i * 50)!, tool = d.holds.tool
      assert.equal(d.kind, 'dig')
      const at = tool ? tool.at.map((v, j) => v + tool.way[j]! * 1.26) : d.L.at
      if (tool) assert(tool.what === 'spear' && tool.way[1] < -0.8, 'the point is down')
      assert(ground(at[0]!, at[2]!) < WATER, 'over the water'); deep = Math.min(deep, at[1]! - WATER)
    }
    assert(deep < 0.02, `${deep.toFixed(2)} m over the water`)
  }
})

test('at a garden bed the digging stick and his paws go into the loose earth', t => {
  const w = world(t)
  for (const { name, s, b } of cases(w).filter(c => /^(garden bed|plant)/.test(c.name) && !/apart/.test(c.name))) for (const tool of [true, false]) {
    if (tool && /^plant/.test(name)) continue
    const o = { ...s, carry: tool ? { 'digging stick': { n: 1, old: 0, wet: 0 } } : {} } as State, n = Math.ceil((b!.work ? 1 - b!.left / b!.work : 1) * 34)
    let off = 0
    for (let i = 0; i < 80; i++) {
      const d = atWork(o, NOON + 20_000 + i * 90)!, at = d.holds.tool?.at ?? d.L.at, [u, v] = local(b!, at[0], at[2])
      let near = Infinity
      for (let c = 0; c < Math.min(18, n); c++) near = Math.min(near, Math.hypot((u + 0.7 - 0.28 * (c % 6)) / 0.19, (v - (Math.floor(c / 6) - 1) * 0.38) / 0.2))
      off = Math.max(off, near)
    }
    assert(off < 1.45, `${name}: ${off.toFixed(2)} from the earth`)
  }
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
