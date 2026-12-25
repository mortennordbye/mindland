import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import * as THREE from 'three'
import { ground } from '../src/shared/land.ts'
import { at, heap, house, LAND, SOURCES, spot, thing } from './home.ts'
import { lateSaves } from './late.ts'
import { A_DAY } from '../src/server/habits.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind, type Client } from '../src/server/mind.ts'
import { Purse } from '../src/server/cost.ts'
import { World } from '../src/server/world.ts'
import { BIRDS, landing, stayOf } from '../src/shared/animals.ts'
import { DAY, dayOf, HOUR, hourOf, MINUTE, until } from '../src/shared/clock.ts'
import { moves, sits, sitsAt, type Act } from '../src/shared/gestures.ts'
import { strengthOf } from '../src/shared/habits.ts'
import { allSeen } from '../src/shared/seen.ts'
import { KINDS } from '../src/shared/nature.ts'
import { needs, poseAt, type State } from '../src/shared/state.ts'
import { rain } from '../src/shared/weather.ts'
import { felt, type Round } from '../src/shared/body.ts'
import { Raccoon } from '../src/web/raccoon.ts'

const dir = () => mkdtempSync(join(tmpdir(), 'ai-body-'))
let NOON = Date.UTC(2026, 11, 25, 6) + 10 * HOUR // a dry morning
while (rain(NOON) || rain(NOON + HOUR) || rain(NOON + 2 * HOUR)) NOON += DAY
function world(t: TestContext, d = dir(), at = NOON) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: at })
  const w = new World(d); lateSaves(w)
  w.state.seen = allSeen()
  t.after(() => w.stop())
  return w
}
const pass = (t: TestContext, ms: number, step = MINUTE / 2) => { for (let k = 0; k < ms; k += step) t.mock.timers.tick(Math.min(step, ms - k)) }
const ADVICE = /\b(should|must|need to|have to|try to|habit|simulation|percent)\b|\d/i

// ---- the small things the body does

const HERE = spot(1, 2, 2)
/** A state of standing or sitting at one moment. The body itself does not change in it. */
function state(w: World, o: Partial<State> = {}, body: Partial<State['body']> = {}, mood = 65): State {
  const s = structuredClone(w.state)
  return { ...s, x: HERE[0], z: HERE[1], heading: 0.3, born: NOON - DAY, woke: NOON - 3 * HOUR, ate: NOON - 2 * HOUR, drank: NOON, relieved: NOON, washed: NOON, activity: { kind: 'idle', start: NOON - 9000 }, ...o, body: { ...s.body, at: NOON, warm: 80, calm: 80, ...body }, mood: { at: NOON, level: mood } }
}
const REST: Partial<State> = { activity: { kind: 'rest', start: NOON - 60_000, until: NOON + DAY } }
const seen = (s: State, long = 40 * 60_000) => { const out = new Map<Act, number>(); let last = 0; for (let t = NOON; t < NOON + long; t += 250) { const p = moves(s, t).pose; if (p.act && p.key !== last) { last = p.key; out.set(p.act, (out.get(p.act) ?? 0) + 1) } } return out }

test('two windows show the same body at the same moment', t => {
  const w = world(t), s = state(w, { heard: [NOON + 60_000], said: { at: NOON + 65_000, text: 'Hello there, who are you?' } }), copy = JSON.parse(JSON.stringify(s)) as State
  for (let q = 0; q < 10 * 60_000; q += 137) assert.deepEqual(moves(copy, NOON + q), moves(s, NOON + q))
})

test('what the body does follows how he is, the weather and the place, and it is not a loop', t => {
  const w = world(t), fires = [{ id: 'f', x: HERE[0] + 0.3, z: HERE[1] + 1, until: NOON + DAY }]
  const calm = seen(state(w, REST)), tired = seen(state(w, { ...REST, woke: NOON - 20 * HOUR })), cold = seen(state(w, REST, { warm: 10 })), sad = seen(state(w, REST, {}, 12)), glad = seen(state(w, REST, {}, 92))
  const warm = seen(state(w, { ...REST, fires })), n = (m: Map<Act, number>, a: Act) => m.get(a) ?? 0
  assert(n(tired, 'yawn') > 3 * n(calm, 'yawn') && n(tired, 'eyes') > 0 && !n(calm, 'eyes'))
  assert(n(cold, 'shiver') > 8 && !n(calm, 'shiver') && !n(calm, 'shake') && !n(calm, 'warm') && !n(calm, 'rain'))
  assert(n(warm, 'warm') > 8 && !n(warm, 'shiver'))
  assert(n(sad, 'sigh') > 5 && !n(sad, 'hum') && n(glad, 'hum') > 5 && !n(calm, 'hum'))
  const all = (m: Map<Act, number>) => [...m.values()].reduce((a, b) => a + b, 0)
  assert(all(sad) < all(glad) && calm.size >= 7, 'he is slower when he is sad')
  // Standing and wet: he shakes. With a thing in his paw he never uses that paw.
  let k = NOON, shakes = 0
  const wet = state(w, {}, { wet: 0.9 })
  for (; k < NOON + 20 * 60_000; k += 500) { wet.activity = { kind: 'idle', start: k - 20_000 }; if (moves(wet, k).pose.act === 'shake') shakes++ }
  assert(shakes > 10)
  const holds = state(w, { ...REST, holding: 'cap', woke: NOON - 20 * HOUR })
  for (let t = NOON; t < NOON + 30 * 60_000; t += 200) assert(!Object.keys(moves(holds, t).pose.to).some(b => b.endsWith('hand.R')))
  // The times between two acts are all different.
  const starts: number[] = []; let last = 0
  for (let t = NOON; t < NOON + 30 * 60_000; t += 100) { const p = moves(state(w, REST), t).pose; if (p.act && p.key !== last) { last = p.key; starts.push(t) } }
  const gaps = starts.slice(1).map((v, i) => Math.round((v - starts[i]!) / 500))
  assert(new Set(gaps).size > gaps.length * 0.4 && Math.max(...gaps) > 3 * Math.min(...gaps), gaps.join())
})

test('after a sleep he stretches, and when he stands for long he sits down, but not in the rain or with a thing that he carries', t => {
  const w = world(t), s = state(w, { woke: NOON, activity: { kind: 'idle', start: NOON } })
  assert.equal(moves(s, NOON + 6000).pose.act, 'stretch')
  let sat = 0
  for (let i = 0; i < 40; i++) {
    const a = state(w, { activity: { kind: 'idle', start: NOON + i * 1000 } }), at = sitsAt(a, NOON + 60_000)
    if (at === Infinity) continue
    sat++
    assert(at - NOON - i * 1000 >= 25_000 && !sits(a, at - 1) && sits(a, at))
    assert(!sits({ ...a, activity: { kind: 'walk', path: [[1, -8.6], [2, -8]], start: at, to: 'x' } }, at + 1))
  }
  assert(sat > 20 && sat < 40)
  let wet = NOON; while (rain(wet) < 0.5) wet += 60_000
  const r = state(w, { activity: { kind: 'idle', start: wet - 200_000 } })
  assert.equal(sitsAt(r, wet), Infinity)
})

test('he gets up before he walks, and the walk ends later by that time', t => {
  const w = world(t)
  w.walkTo('great tree'); pass(t, 60_000)
  const a = w.state.activity
  assert(a.kind === 'idle' && a.start)
  while (sitsAt(w.state, Date.now()) === Infinity) a.start! -= 1000
  a.start = Date.now() - 200_000; while (!sits(w.state, Date.now())) a.start -= 1000
  w.walkTo('lake')
  const b = w.state.activity
  assert(b.kind === 'walk' && b.start === Date.now() + 900)
  assert(!poseAt(w.state, Date.now() + 500).moving && poseAt(w.state, Date.now() + 1500).moving)
  pass(t, 60_000)
  assert.equal((w.state.activity as State['activity']).kind, 'idle')
})

test('he turns to what is near: a bird, a voice, a fruit that falls, but not in his sleep and not to what is far away', t => {
  const w = world(t), s = state(w), out = { near: 0, far: 0 }
  for (let i = 0; i < BIRDS.length; i++) for (let q = NOON; q < NOON + HOUR; q += 60_000) {
    const l = landing(s, i, q)
    if (!l || stayOf(i, l) !== stayOf(i, q)) continue
    const m = moves(s, l + 900), away = moves({ ...s, x: HERE[0] + 40, z: HERE[1] + 30 }, l + 900)
    if (m.look.k > 0.9) out.near++
    if (away.look.k > 0.5) out.far++
    assert.equal(moves({ ...s, activity: { kind: 'sleep', start: NOON, until: NOON + DAY, bed: true } }, l + 900).look.k, 0)
  }
  assert(out.near > 3 && out.far < out.near, JSON.stringify(out))
  const tree = SOURCES.find(o => o.what === 'fruit')!, drop = state(w, { x: tree.at[0] + 1, z: tree.at[1] - 0.8, heading: 0, taken: { [tree.id]: { at: NOON - (KINDS.fruit.back * DAY) / KINDS.fruit.most, left: 0 } } }), hears = moves(drop, NOON + 200), looks = moves(drop, NOON + 1200)
  assert(hears.jolt > 0.4 && looks.look.k > 0.95 && looks.jolt < 0.2 && moves(drop, NOON + 8000).look.k < 1)
  const voice = moves(state(w, { heard: [NOON] }), NOON + 2000), again = moves(state(w, { heard: [NOON - 20_000, NOON] }), NOON + 250)
  assert(voice.window > 0.95 && again.jolt === 0, 'only the first word out of the quiet is a surprise')
  assert(moves(state(w, { heard: [NOON - 60_000], said: { at: NOON, text: 'Good morning, how are you today?' } }), NOON + 1000).window > 0.9, 'he looks at the one he speaks to')
  assert(moves(state(w, { ...REST, heard: [NOON] }), NOON + 2000).pose.act !== 'yawn')
})

test('no joint jumps: not in an act, not when it is broken off, and not when he turns to something', t => {
  const w = world(t), file = readFileSync(new URL('../assets/raccoon.bin', import.meta.url)), rac = new Raccoon(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer, 1)
  const bones: THREE.Object3D[] = [], eye = new THREE.Vector3(HERE[0] + 8, ground(...HERE) + 2, HERE[1] + 5.6), F = 1000 / 60
  rac.root.traverse(o => { if (o instanceof THREE.Bone) bones.push(o) })
  let worst = 0, where = ''
  const run = (name: string, at: (t: number) => State, seconds: number) => {
    let last: THREE.Quaternion[] | undefined
    for (let i = 0; i < seconds * 60; i++) {
      rac.update(at(NOON + i * F), NOON + i * F, F / 1000, eye)
      const now = bones.map(b => b.quaternion.clone())
      // The first seconds bring him from the state before into this one.
      if (last && i > 240) now.forEach((q, j) => { const v = (q.angleTo(last![j]!) * 1000) / F; if (v > worst) { worst = v; where = `${bones[j]!.name} in ${name} at ${(i / 60).toFixed(2)} s, ${moves(at(NOON + i * F), NOON + i * F).pose.act}` } })
      last = now
    }
  }
  for (const [name, s] of Object.entries({ tired: state(w, { ...REST, woke: NOON - 20 * HOUR }), cold: state(w, {}, { warm: 10, wet: 0.9 }), sad: state(w, {}, {}, 10), glad: state(w, REST, {}, 92) })) run(name, () => s, 150)
  // He is called away in the middle of everything, again and again, and voices come at any time.
  const idle = state(w), walk = (q: number): State => ({ ...idle, activity: { kind: 'walk', path: [HERE, [HERE[0] + 3, HERE[1]]], start: q, to: 'x' } }), LONG = 7300
  run('coming and going', q => { const n = Math.floor((q - NOON) / LONG), from = NOON + n * LONG; return { ...(n % 2 ? walk(from) : { ...idle, x: HERE[0] + (n % 4 ? 3 : 0), activity: { kind: 'idle', start: from - 60_000 } as const }), heard: [NOON + Math.floor((q - NOON) / 23_000) * 23_000] } }, 150)
  assert(worst < 20, `${worst.toFixed(1)} radians a second: ${where}`)
})

test('asleep he is curled up on the ground and breathes, dead he lies long and still, and the way down and up is soft', t => {
  const w = world(t), file = readFileSync(new URL('../assets/raccoon.bin', import.meta.url)), eye = new THREE.Vector3(HERE[0] + 8, ground(...HERE) + 2, HERE[1] + 5.6), F = 1000 / 60
  const his = () => new Raccoon(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer, 1)
  const sleep = { activity: { kind: 'sleep', start: NOON, until: NOON + 8 * HOUR, bed: false } } as const, lies = state(w, sleep), dead = state(w, { ...sleep, died: { at: NOON, of: 'hunger' } as unknown as NonNullable<State['died']> })
  const run = (rac: Raccoon, s: State, from: number, seconds: number, each?: () => void) => { for (let i = 0; i < seconds * 60; i++) { rac.update(s, from + i * F, F / 1000, eye); rac.root.updateMatrixWorld(true); each?.() } }
  const at = (rac: Raccoon, n: string) => rac.root.getObjectByName(n)!.getWorldPosition(new THREE.Vector3()), JOINTS = ['hips', 'chest', 'head', 'hand.L', 'hand.R', 'foot.L', 'foot.R', 'tail1', 'tail4', 'tail6']
  const long = (rac: Raccoon) => Math.max(...JOINTS.flatMap(a => JOINTS.map(b => at(rac, a).distanceTo(at(rac, b))))), high = (rac: Raccoon) => JOINTS.map(n => { const p = at(rac, n); return p.y - ground(p.x, p.z) })
  const one = his(), other = his(); let last: THREE.Vector3[] | undefined, fast = 0
  const soft = () => { const now = JOINTS.map(n => at(one, n)); if (last) now.forEach((p, i) => { fast = Math.max(fast, p.distanceTo(last![i]!) * 60) }); last = now }
  run(one, state(w), NOON - 5000, 5); run(one, lies, NOON, 6, soft)
  assert(long(one) < 0.85, `${long(one)} m long`); assert(at(one, 'tail6').distanceTo(at(one, 'head')) < 0.65, 'the tail goes round him')
  assert(high(one).every(h => h > 0 && h < 0.5), high(one).join(' '))
  const sides: number[] = []; run(one, lies, NOON + 6000, 6, () => { sides.push(at(one, 'chest').y) }); assert(Math.max(...sides) - Math.min(...sides) > 0.001, 'he breathes')
  run(other, state(w), NOON - 5000, 5); run(other, dead, NOON, 6)
  assert(long(other) > 1.2, `${long(other)} m long`); assert(high(other).every(h => h > -0.02 && h < 0.45), high(other).join(' '))
  const still = at(other, 'chest'); run(other, dead, NOON + 6000, 2); assert(at(other, 'chest').distanceTo(still) < 1e-4)
  run(one, state(w), NOON + 12_000, 5, soft); assert(at(one, 'head').y - at(one, 'foot.L').y > 0.7, 'he stands again')
  assert(fast < 3, `${fast.toFixed(1)} m a second`)
})

test('his arms bend at the elbow, the wrists are straight, and both paws hold what he carries', t => {
  const w = world(t), file = readFileSync(new URL('../assets/raccoon.bin', import.meta.url)), eye = new THREE.Vector3(HERE[0] + 8, ground(...HERE) + 2, HERE[1] + 5.6), F = 1000 / 60
  const run = (o: Partial<State>, span: number) => {
    const rac = new Raccoon(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer, 1), at = (n: string) => rac.root.getObjectByName(n)!.getWorldPosition(new THREE.Vector3())
    rac.span = span; for (let i = 0; i < 180; i++) rac.update(state(w, o), NOON + i * F, F / 1000, eye)
    const angle = (a: string, b: string, c: string) => at(b).sub(at(a)).angleTo(at(c).sub(at(b)))
    for (const side of ['L', 'R']) { const elbow = angle(`upperarm.${side}`, `forearm.${side}`, `hand.${side}`), wrist = angle(`forearm.${side}`, `hand.${side}`, `fingers.${side}`); assert(elbow > 0.15 && elbow < 2.4, `elbow ${elbow}`); assert(wrist < 0.35, `wrist ${wrist}`) }
    const chest = at('chest'), front = new THREE.Vector3(Math.sin(rac.root.rotation.y), 0, Math.cos(rac.root.rotation.y))
    return { apart: at('hand.L').distanceTo(at('hand.R')), out: ['L', 'R'].map(k => at(`hand.${k}`).sub(chest).dot(front)), off: rac.between.distanceTo(at('fingers.L').add(at('fingers.R')).multiplyScalar(0.5)) }
  }
  const herbs = { carry: { herbs: { n: 2, old: 0, wet: 0 } } } as Partial<State>, none = run({ carry: {} }, 0.1), small = run(herbs, 0.1), wide = run(herbs, 0.4)
  assert(none.out.every(z => z < 0.15), 'the arms hang when he carries nothing'); assert(small.out.every(z => z > 0.18) && wide.out.every(z => z > 0.18), 'the paws are in front of him')
  assert(small.apart < wide.apart && wide.apart < none.apart); assert(small.off < 0.08 && wide.off < 0.08, 'the load is between his palms')
})

// ---- habits

/** One of his days as he chooses it: after waking he drinks at the pool, in the evening he sits by the fire. */
function day(t: TestContext, w: World, own: { drink?: boolean; fire?: boolean } = { drink: true, fire: true }) {
  const now = () => Date.now(), go = (place: string) => { w.mine(); w.walkTo(place); pass(t, 90_000) }
  const meal = () => { go('table'); if (!(w.making.tries.have().fruit! > 6)) heap(w, { fruit: 12 }); w.eat(); pass(t, 60_000); go('latrine'); w.relieve(); pass(t, 50_000) }
  if (w.state.activity.kind === 'sleep') pass(t, w.state.activity.until - now() + 1000); else pass(t, until(7, now()))
  if (own.drink) { go('lake'); w.drink(); pass(t, 15_000); go('great tree') }
  pass(t, until(9.6, now())); meal()
  pass(t, until(14, now())); meal()
  if (own.fire) { pass(t, until(18.5, now())); w.state.fires = [{ ...FIRE, until: now() + 3 * HOUR }]; go('fire'); w.rest(15); pass(t, 16 * MINUTE) }
  pass(t, until(20.5, now())); meal(); go('lake'); w.drink(); pass(t, 15_000)
  pass(t, until(21.5, now())); go('bed'); w.sleep(); pass(t, HOUR)
}
const FIRE = { id: 'f1', ...at(7, 14) }
/** A world where he has a home, a latrine and a place for the fire. */
function homely(t: TestContext) {
  const w = world(t)
  house(w); thing(w, 'latrine', { ...at(12, 6), turn: 0 }); w.state.fires = [{ ...FIRE, until: 0 }]
  return w
}
const find = (w: World, act: string, place: string, when: string) => w.state.habits.all.find(h => h.act === act && h.place === place && h.when === when)

test('a habit grows from what he does himself, begins alone, is told as a fact, and fades without him', t => {
  const w = homely(t), kept: string[] = []
  w.on('habit', (x: string) => kept.push(x))
  day(t, w); day(t, w)
  assert(strengthOf(find(w, 'drink', 'lake', 'after wake')!, Date.now()) < 0.6 && !w.state.habits.facts.length)
  for (let i = 0; i < 8; i++) day(t, w)
  const drink = find(w, 'drink', 'lake', 'after wake')!, fire = find(w, 'rest', 'fire', 'in evening')!
  assert(drink.strength > 0.6 && fire.strength > 0.6, `${drink.strength} ${fire.strength}`)
  assert(kept.some(k => /you (often )?drink at the lake/.test(k)) && kept.some(k => /sit by the fire/.test(k)), kept.join('|'))
  assert.equal(new Set(kept).size, kept.length, 'he learns each thing once')
  for (const k of kept) assert(!ADVICE.test(k), k)
  // Now he only wakes up, and does nothing. On some mornings his legs go alone.
  const before = drink.strength, ran: string[] = []
  let alone = 0
  for (let i = 0; i < 8; i++) {
    pass(t, until(7, Date.now())); w.state.body.water = Math.max(60, w.state.body.water)
    for (let q = 0; q < 4 * HOUR; q += 10_000) { t.mock.timers.tick(10_000); if (w.alone && !ran[i]) { ran[i] = w.state.habits.doing!.act; alone++ } }
    const text = w.describe()
    if (ran[i] === 'drink') assert.match(text, /Your legs took you to the lake and you drank, as (on most mornings|you often do)/)
    assert(!w.state.habits.all.some(h => ADVICE.test(h.act)))
    w.mine(); w.walkTo('table'); pass(t, 60_000); heap(w, { fruit: 6 }); w.eat(); pass(t, 60_000); w.walkTo('latrine'); pass(t, 60_000); w.relieve(); pass(t, 50_000)
    pass(t, until(21, Date.now())); w.mine(); w.walkTo('bed'); pass(t, 60_000); w.sleep(); pass(t, HOUR)
  }
  assert(alone >= 1, 'it never began alone')
  assert(drink.strength === before && strengthOf(drink, Date.now()) < before * 0.75, 'what the body does alone does not count')
})

/** A world where he has a strong habit now: after eating he goes to the pool and washes. */
function ready(t: TestContext) {
  const w = homely(t), s = w.state, today = dayOf(NOON), [x, z] = w.standAt('table')!
  Object.assign(s, { x, z, washed: NOON - 20 * HOUR })
  s.habits.all = [{ when: 'after eat', act: 'wash', place: 'lake', strength: 0.95, at: NOON - DAY, days: [5, 4, 3, 2, 1].map(d => today - d), hour: 10, noticed: true, ran: today - 1 }]
  s.activity = { kind: 'idle', start: NOON }
  const start = () => { for (let i = 0; i < 40 && !w.alone; i++) { s.habits.last = { act: 'eat', at: Date.now() }; const a = w.state.activity; if (a.kind === 'idle') a.start = Date.now() - 60_000; if (!w.habits.consider()) { t.mock.timers.tick(DAY); w.state.habits.last = { act: 'eat', at: Date.now() }; Object.assign(w.state.habits.all[0]!, { at: Date.now() - DAY, days: [5, 4, 3, 2, 1].map(d => dayOf(Date.now()) - d) }); w.state.woke = Date.now() - 3 * HOUR; w.state.washed = Date.now() - 20 * HOUR; w.state.relieved = Date.now() } } assert(w.alone, 'the habit did not begin') }
  return { w, start }
}

test('his own thought always wins at once, from where he is on the way', async t => {
  const { w, start } = ready(t)
  start()
  assert.equal((w.state.activity as State['activity']).kind, 'walk')
  t.mock.timers.tick(5000)
  const p = poseAt(w.state, Date.now())
  let free = false
  void w.settled().then(() => { free = true })
  await Promise.resolve(); await Promise.resolve()
  assert(free, 'he does not wait for his legs')
  w.here()
  const q = poseAt(w.state, Date.now())
  assert(Math.hypot(q.x - p.x, q.z - p.z) < 1e-6 && Math.abs(q.walked - p.walked) < 1e-6 && Math.abs(w.state.x - p.x) < 1e-6)
  assert.match(w.describe(), /Your legs are taking you to the lake, as you often do after you eat\./)
  w.mine()
  assert(!w.alone && w.state.activity.kind === 'idle' && Math.hypot(w.state.x - p.x, w.state.z - p.z) < 1e-6)
  w.rest(5)
  assert.equal(w.state.activity.kind, 'rest')
  assert(!/legs/.test(w.describe()), 'it is told once')
})

test('the mind thinks while the body does something alone, and stops it only when it wants something else from the body', async t => {
  const { w, start } = ready(t), d = dir(), answers = [[{ type: 'tool_use', id: 'a', name: 'feel', input: { feeling: 'calm', why: 'the water' } }], [{ type: 'tool_use', id: 'b', name: 'turn', input: { degrees: 90 } }]]
  start()
  const client = { messages: { create: async () => ({ content: answers.shift(), stop_reason: 'tool_use', usage: { input_tokens: 10, output_tokens: 10 } }) } } as unknown as Client
  const mind = new Mind({ world: w, client, purse: new Purse(d, 1), see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 120_000, memory: new Memory(d), journal: new Journal(d) })
  t.mock.timers.tick(3000)
  await mind.think()
  assert(w.alone && w.state.feeling?.word === 'calm', 'a feeling does not stop his legs')
  t.mock.timers.tick(1000)
  await mind.think()
  assert(!w.alone && w.state.activity.kind === 'idle')
})

test('no habit in his sleep, in a talk, in an act, while he thinks, or when he carries what he built, and a voice ends it', t => {
  const { w, start } = ready(t)
  start()
  t.mock.timers.tick(4000)
  w.hear('Hello!', 'Ann')
  assert(!w.alone && w.state.activity.kind === 'idle', 'he stops and listens')
  assert.match(w.describe(), /Your legs were taking you to the lake/)
  // From here on everything fits, but for one thing.
  const now = Date.now(), base = structuredClone(w.state), fits = () => { w.state = structuredClone(base); w.state.habits.ran = 0; w.state.habits.today = 0; w.state.habits.last = { act: 'eat', at: now }; delete w.state.habits.all[0]!.ran; w.state.heard = []; w.state.said = null; w.state.activity = { kind: 'idle', start: now - 60_000 } }
  fits(); assert(w.habits.consider()); w.mine()
  const no: Record<string, () => void> = {
    'a talk': () => { w.state.heard = [now - 60_000] }, 'an answer': () => { w.state.said = { at: now - 30_000, text: 'Hi' } }, 'a word he has not heard yet': () => { w.state.unheard = [{ at: now, name: '', text: 'x' }] },
    sleep: () => { w.state.activity = { kind: 'sleep', start: now, until: now + HOUR, bed: true } }, 'an act': () => { w.state.activity = { kind: 'drink', start: now, until: now + 9000 } },
    'just free': () => { w.state.activity = { kind: 'idle', start: now - 5000 } }, 'a full day': () => { w.state.habits.day = dayOf(now); w.state.habits.today = A_DAY }, 'just now': () => { w.state.habits.ran = now - HOUR },
    'done already': () => { w.state.habits.all[0]!.days.push(dayOf(now)) }, 'a weak one': () => { w.state.habits.all[0]!.strength = 0.5 }, 'something large': () => { w.state.habits.all[0]!.act = 'build' }, 'words': () => { w.state.habits.all[0]!.act = 'write' },
    'the last fruit': () => { Object.assign(w.state.habits.all[0]!, { act: 'eat', place: 'table', when: 'after draw' }); w.state.habits.last = { act: 'draw', at: now }; w.state.body.food = 40; heap(w, { fruit: 3 }) },
  }
  for (const [why, set] of Object.entries(no)) { fits(); set(); assert(!w.habits.consider(), why) }
  fits(); w.busy = true; assert(!w.habits.consider(), 'while he thinks'); w.busy = false
})

test('two weeks: a few times a day at most, his body stays well, and an old world gets habits', t => {
  const w = homely(t)
  const per = new Map<number, number>()
  let on = false
  for (let i = 0; i < 14; i++) {
    const tick = t.mock.timers.tick.bind(t.mock.timers)
    t.mock.timers.tick = (ms = 0) => { tick(ms); if (w.alone && !on) per.set(dayOf(Date.now()), (per.get(dayOf(Date.now())) ?? 0) + 1); on = w.alone; if (w.alone) assert.notEqual(w.state.activity.kind, 'sleep') }
    day(t, w, { drink: i < 6 || i % 2 === 0, fire: i < 6 || i % 2 === 1 })
    t.mock.timers.tick = tick
    const n = needs(w.state, Date.now())
    assert(n.food > 10 && n.water > 10 && n.health > 50, JSON.stringify(n))
  }
  assert(per.size >= 2 && [...per.values()].every(n => n <= A_DAY), JSON.stringify([...per]))
  assert(w.state.habits.all.length <= 60)
  const d = dir(), old = JSON.parse(JSON.stringify(w.state)) as Partial<State>
  delete old.habits; old.activity = { kind: 'idle' }
  writeFileSync(join(d, 'world.json'), JSON.stringify(old))
  const again = new World(d)
  t.after(() => again.stop())
  assert.deepEqual(again.state.habits.all, []); assert.equal(again.state.born, old.born); assert(again.describe())
  assert(hourOf(Date.now()) >= 0)
})

// ---- cold, and what sitting still does for it

test('who shivers does not sit still for long, and he feels what the rest did for him', t => {
  const at = NOON, w = world(t, dir(), at), cold = () => { Object.assign(w.state.body, { food: 80, water: 80, warm: 23, health: 90, wet: 0, sick: 0, at: Date.now() }); w.state.activity = { kind: 'idle' } }
  Object.assign(w.state, { x: LAND.at[0], z: LAND.at[1], born: at - 3 * DAY, woke: at - 2 * HOUR, relieved: at, washed: at, ate: at, drank: at, fires: [] })
  const sits = (long: number) => { const from = Date.now(); w.rest(long); while (w.state.activity.kind === 'rest' && Date.now() - from < 2 * HOUR) t.mock.timers.tick(MINUTE); return (Date.now() - from) / MINUTE }
  let says = ''
  for (let i = 0; i < 12 && !/You shivered, and/.test(says); i++) { cold(); assert(sits(60) < 25, 'the cold ends it'); says = w.describe() } // sometimes an animal is there before
  assert.match(says, /You shivered, and you could not sit still any longer\. You are (as cold as|colder than|warmer than) when you sat down/); assert.doesNotMatch(says.match(/You shivered.*/)![0], ADVICE)
  assert.doesNotMatch(w.describe(), /You shivered, and/, 'he hears it one time')
  cold(); w.state.fires = [{ ...FIRE, x: w.state.x + 1, z: w.state.z, until: Date.now() + 5 * HOUR }]
  sits(60); assert.doesNotMatch(w.describe(), /You shivered, and/, 'at a fire he can stay, because it warms him') // an animal can still make him get up
})

test('a fire that warms him slowly keeps him, also over a new start and when he only lies awake, and what he feels is true', t => {
  const d = dir(), w = world(t, d), cold = (x: World) => { Object.assign(x.state, { x: LAND.at[0], z: LAND.at[1], born: NOON - 3 * DAY, woke: Date.now() - HOUR, relieved: Date.now(), washed: Date.now(), ate: Date.now(), drank: Date.now(), items: [], fires: [{ ...FIRE, x: LAND.at[0] + 1, z: LAND.at[1], until: Date.now() + 9 * HOUR }], activity: { kind: 'idle' } }); Object.assign(x.state.body, { food: 80, water: 80, warm: 8, health: 90, wet: 0, sick: 0, at: Date.now() }) }
  const heard = (x: World) => { const says = x.describe(); assert.doesNotMatch(says, /You shivered, and|as cold as|colder than/); return says }
  cold(w); w.rest(60); pass(t, 8 * MINUTE); w.save(); w.stop()
  const again = new World(d); t.after(() => again.stop()); pass(t, 30 * MINUTE); heard(again)
  cold(again); again.state.woke = Date.now(); again.sleep(); assert.equal(again.state.activity.kind, 'rest', 'he has slept enough, so he lies awake')
  if (again.state.activity.kind === 'rest') { pass(t, 30 * MINUTE); heard(again) }
})

test('walking and working warm him, and sitting on a mat is warmer than sitting on the ground', () => {
  const r: Round = { air: 9, rain: 0, wind: 0, fire: 0, roof: 0, walls: 0, bed: 0, asleep: false, still: false, dirty: false, tired: false }
  assert(felt({ ...r, busy: true }) > felt({ ...r, still: true }) + 3); assert(felt({ ...r, still: true, bed: 6 }) > felt({ ...r, still: true }) + 2)
})
