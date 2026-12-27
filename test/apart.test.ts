/** A sleeping mat that he carries, and small things that come apart: by his own paws, and by the hand of the owner. */
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { comeBack } from '../src/server/angel.ts'
import { die } from '../src/server/death.ts'
import { Hand, type Ask } from '../src/server/hand.ts'
import { Journal } from '../src/server/journal.ts'
import { Past } from '../src/server/past.ts'
import { list as copies } from '../src/server/revisions.ts'
import { MAKING_TOOLS } from '../src/server/making-tools.ts'
import { World } from '../src/server/world.ts'
import { named, opened, openHeap, weighs } from '../src/shared/apart.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { fill, form, FORM_NAMES, stuff, type Action, type FormName, type Have } from '../src/shared/craft.ts'
import { isStrange } from '../src/shared/hand.ts'
import { ground } from '../src/shared/land.ts'
import { homeAt, homesOf, outOf, type Built } from '../src/shared/made.ts'
import { sourcesNear } from '../src/shared/nature.ts'
import { thingsOf } from '../src/shared/past.ts'
import { rainAt } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import { live } from '../src/shared/state.ts'
import { Virtual } from '../tools/virtual.ts'
import { at, go, heap, house, LAND, settle, shelter, SOURCES, spot, thing } from './home.ts'
import { lateSaves } from './late.ts'

const START = Date.UTC(2026, 11, 23, 6)
function world(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START })
  const w = new World(mkdtempSync(join(tmpdir(), 'ai-apart-'))), [x, z] = spot(12, 1, 2.2); lateSaves(w)
  t.after(() => w.stop())
  Object.assign(w.state, { seen: allSeen(), items: [], x, z, heading: 0 }); fresh(w)
  return w
}
const fresh = (w: World) => { Object.assign(w.state, { woke: Date.now(), relieved: Date.now() }); Object.assign(w.state.body, { health: 90, food: 80, water: 80, warm: 80, sick: 0, fear: 0 }) }
const carry = (w: World, has: Have) => { w.state.carry = Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) }
const grass = (n = 6) => ({ mix: fill(form('bed of leaves'), { grass: n }).mix, name: 'mat of long grass' })
const mat = (w: World, more: Partial<Built> = {}, p = { x: w.state.x, z: w.state.z }) => thing(w, 'bed of leaves', { ...p, turn: 0 }, { ...grass(), ...more })
const lying = (w: World) => { const out: Have = {}; for (const h of w.state.heaps) for (const [k, b] of Object.entries(h.has)) out[k] = (out[k] ?? 0) + b.n; return out }
const all = (w: World) => { const out = lying(w); for (const [k, b] of Object.entries(w.state.carry)) out[k] = (out[k] ?? 0) + b.n; return out }
const kilos = (h: Have) => Object.entries(h).reduce((n, [k, m]) => n + m * stuff(k).kg, 0)
const knows = (w: World, key: FormName, ...of: string[]) => { w.state.ways = [...w.state.ways, { key, by: 'weave', of, at: 1, times: 1 }] }
const apart = (t: TestContext, w: World, name: string) => { const says = w.making.tries.takeApart(name); settle(t, w); return says }

// ---- the mat

test('a small thing keeps its name when he says what it is made of', () => {
  for (const [said, is] of [['rope of vines', 'rope'], ['the rope of long grass', 'rope'], ['basket of reeds', 'basket'], ['rope', 'rope'], ['roof of cloth', undefined], ['swing of rope', undefined], ['pillow of my bed', undefined]] as const) assert.equal(named(said, () => true), is, said)
})

test('a mat is rolled up, carried and laid down, and it weighs what is in it', t => {
  const w = world(t), b = mat(w, { wear: 0.5 }), s = w.state, free = w.making.tries.room
  assert(Math.abs(weighs(b) - b.mix.soft!.n * stuff('grass').kg) < 1e-9)
  assert.equal(w.pickUp('mat'), 'You rolled up the mat of long grass, and you hold it now.')
  assert(s.built[0]!.held); assert.equal(s.holding, b.id); assert(Math.abs(free - w.making.tries.room - weighs(b)) < 1e-9)
  assert.match(w.describe(), /You hold the mat of long grass\./); assert.match(w.making.tries.gather('grass'), /Your paws are full/)
  assert.equal(w.making.beside('bed of leaves'), undefined, 'he cannot sleep on it now')
  const later = live({ ...s, activity: { kind: 'idle' } }, Date.now() + 3 * DAY); assert.equal(later.built[0]!.wear, 0.5, 'in his arms the weather does not wear it')
  const [x, z] = spot(-6, 8, 2); Object.assign(s, { x, z })
  assert(w.making.holdsMat('my sleeping mat') && w.making.holdsMat('bed') && !w.making.holdsMat('mat of reeds') && !w.making.holdsMat('leaves'))
  assert.equal(w.putDown(), 'The mat of long grass lies there now.')
  assert(!s.built[0]!.held && s.holding === null); assert(Math.hypot(s.built[0]!.x - x, s.built[0]!.z - z) < 1.2); assert.equal(s.built[0]!.wear, 0.5)
  assert.equal(w.pickUp('mat of grass'), 'You rolled up the mat of long grass, and you hold it now.', 'he means the mat, and not the grass')
})

test('the mat goes under a frame without a cover, to the same place as a new one, and he sleeps on it there', t => {
  const w = world(t), h = shelter(w); w.state.built = w.state.built.filter(b => b.what !== 'cover')
  const [x, z] = outOf(h, 0, 0.05), b = mat(w, {}, { x: x + 12, z })
  w.state.built = w.state.built.map(o => (o.id === b.id ? { ...o, held: true as const } : o)); Object.assign(w.state, { x, z, holding: b.id })
  assert.equal(w.putDown(), 'The mat of long grass lies in the shelter that you began now.')
  const lies = w.state.built.find(o => o.id === b.id)!, [a, c] = outOf(h, 0, -0.12)
  assert(Math.hypot(lies.x - a, lies.z - c) < 1e-9); assert.equal(lies.turn, h.turn); assert.equal(homeAt(w.state.built, lies.x, lies.z)!.id, h.id); assert.equal(homesOf(w.state.built)[0]!.parts.length, 1)
  assert.equal(w.making.beside('bed of leaves')!.id, b.id)
  w.state.woke = Date.now() - 16 * HOUR; w.sleep(); assert.equal(w.state.activity.kind === 'sleep' && w.state.activity.on, b.id)
  assert.equal(w.making.pickUp(lies), 'You lie on the mat of long grass.')
})

test('in a house it lies in the house', t => {
  const w = world(t), h = house(w); w.state.built = w.state.built.filter(b => !['bed', 'table'].includes(b.what))
  const [x, z] = outOf(h, 0.3, -0.2), b = mat(w, {}, { x: x + 12, z })
  w.state.built = w.state.built.map(o => (o.id === b.id ? { ...o, held: true as const } : o)); Object.assign(w.state, { x, z, heading: h.turn, holding: b.id })
  assert.equal(w.putDown(), 'The mat of long grass lies in your house now.')
})

test('what is not done, what has something on it, and what is too heavy stays', t => {
  const w = world(t), b = mat(w, { left: 0.2 })
  assert.equal(w.pickUp('mat'), 'The mat of long grass is not done. It would fall apart.')
  w.state.built = [{ ...b, left: 0 }]; w.state.heaps = [{ id: 'h909', x: b.x, z: b.z, has: { pillow: { n: 1, old: 0, wet: 0 }, 'woven blanket': { n: 1, old: 0, wet: 0 } } }]
  assert.equal(w.pickUp('mat'), 'The pillow and woven blanket lie on the mat of long grass.')
  w.state.heaps = []; carry(w, { log: 1 }); assert.equal(w.pickUp('mat'), 'Your paws are full. The mat of long grass is too much on top of it.')
  w.state.carry = {}; w.state.built = [{ ...b, left: 0, name: 'bed of leaves', mix: fill(form('bed of leaves'), { leaves: 6 }).mix }]
  assert.equal(w.pickUp('bed of leaves'), 'You took up the bed of leaves, and you hold it in your arms now.')
  assert.match(apart(t, w, 'bed'), /^You took the bed of leaves apart/); assert.equal(w.state.holding, null); assert.equal(w.state.built.length, 0)
})

// ---- where the material is

test('he looks for long grass at his mat of long grass, where all of it is taken: he is told that it is in the mat', t => {
  const w = world(t), src = SOURCES.find(o => o.what === 'grass')!
  Object.assign(w.state, { x: src.at[0], z: src.at[1] })
  w.state.taken = Object.fromEntries(sourcesNear(src.at, 4).map(o => [o.id, { at: Date.now(), left: 0 }]))
  assert.equal(w.making.tries.gather('long grass'), 'There is no long grass here now.')
  mat(w)
  assert.match(w.making.tries.gather('long grass'), /^There is no loose long grass within reach\. The long grass here is in the mat of long grass\./)
  w.state.built = []; knows(w, 'woven blanket', 'grass'); heap(w, { 'woven blanket': 1 })
  assert.match(w.making.tries.gather('long grass'), /^There is no loose long grass within reach\. The long grass here is in the woven blanket\./)

})

// ---- small things

const MAKES: [FormName, Have, Action, string, string?][] = [
  ['rope', { vine: 3 }, 'weave', 'a rope', 'vine'], ['rope', { grass: 5 }, 'weave', 'a rope', 'grass'], ['basket', { vine: 8 }, 'weave', 'a basket', 'vine'], ['basket', { grass: 14 }, 'weave', 'a basket', 'grass'],
  ['stone axe', { 'sharp stone': 1, stick: 1, vine: 1 }, 'tie', 'a stone axe'], ['spear', { 'sharp stone': 1, pole: 1, vine: 1 }, 'tie', 'a spear'],
  ['cloth', { thread: 4 }, 'weave', 'cloth'], ['cloth blanket', { cloth: 3, thread: 1 }, 'tie', 'a blanket'], ['cloth cloak', { cloth: 2, thread: 1 }, 'tie', 'a cloak to wear'], ['pillow', { cloth: 1, leaves: 2, thread: 1 }, 'tie', 'a pillow'],
  ['woven blanket', { grass: 8 }, 'weave', 'a blanket to lie under', 'grass'], ['woven cloak', { reed: 8 }, 'weave', 'a cloak to wear', 'reed'], ['soft pot', { clay: 3 }, 'press', 'a pot'],
]

test('a hundred times made and taken apart, nothing is won: not one kilo and not one piece', t => {
  for (const [what, takes, action, idea] of MAKES) {
    const w = world(t), stock = Object.fromEntries(Object.entries(takes).map(([k, n]) => [k, n * 101]))
    heap(w, stock)
    let was = all(w), done = 0
    for (let i = 0; i < 100; i++) {
      fresh(w)
      w.making.tries.attempt({ action, things: Object.entries(takes).map(([k, n]) => `${n} ${k}`), idea }); settle(t, w)
      if (!all(w)[what]) break
      const says = apart(t, w, what); assert.match(says, /^You took the /, `${what}: ${says}`); done++
      const now = all(w)
      assert.equal(now[what] ?? 0, 0, what); assert(kilos(now) <= kilos(was) + 1e-9, `${what}: more kilos in round ${i}`)
      for (const k of Object.keys(now)) assert(now[k]! <= (was[k] ?? 0) || (what === 'spear' && k === 'stick'), `${what}: more ${k} in round ${i}`)
      was = now
    }
    assert.equal(done, 100, `${what} was made ${done} times`)
    w.stop(); t.mock.timers.reset()
  }
})

test('for each thing that he can make for his paws there is an answer, and it never gives more kilos than the thing has', () => {
  for (const what of FORM_NAMES.filter(k => form(k).good)) for (const from of ['vine', 'grass', 'reed', 'stick', 'bark']) for (const old of [0, 0.3, 0.6, 0.95]) {
    const o = opened(what, [{ key: what, of: [from] }], old)
    assert(o, what)
    if ('gives' in o) assert(kilos(o.gives) <= stuff(what).kg + 1e-9, `${what} of ${from}`); else assert.match(o.no, /\.$/)
  }
  for (const what of ['pot', 'dry pot', 'old knife', 'axe head']) assert('no' in opened(what, [])!)
  assert.equal(opened('stick', []), undefined); assert.equal(opened('carrots', []), undefined); assert.equal(opened('constructor', []), undefined)
})

test('what he reads when a small thing comes apart, and when it does not', t => {
  const w = world(t)
  carry(w, { rope: 1 }); knows(w, 'rope', 'vine')
  assert.equal(apart(t, w, 'the rope'), 'You took the rope apart. 1 vine lies beside you now. The rest of it is in short pieces.')
  assert.deepEqual([lying(w), w.state.carry], [{ vine: 1 }, {}])
  assert(w.state.events.some(e => e.text === 'Took the rope apart'))
  w.state.heaps = []; heap(w, { rope: 1 }); knows(w, 'rope', 'grass')
  assert.equal(apart(t, w, 'rope'), 'The strands of the rope are tight and thin. Nothing shows any more what they were before.'); assert.equal(lying(w).rope, 1, 'and it stays whole')
  w.state.heaps = []; carry(w, { 'stone axe': 1 }); w.state.used = { 'stone axe': 0.3, 'sharp stone': 0.2 }
  assert.equal(apart(t, w, 'axe'), 'You took the stone axe apart. 1 sharp stone and 1 stick lie beside you now. What held the stone on the stick is torn.')
  assert.deepEqual([w.state.used['stone axe'], w.state.used['sharp stone']], [0, 0.5], 'the edge is as blunt as before')
  w.state.heaps = []; carry(w, { spear: 1 }); w.state.used = { spear: 0.8 }
  assert.equal(apart(t, w, 'spear'), 'You took the spear apart. 1 stick lies beside you now. The shaft was cut thin for the spear, and only a stick is left of it. The stone is blunt, and it broke when it came loose.')
  w.state.heaps = []; w.state.carry = { 'cloth blanket': { n: 1, old: 0.4, wet: 0.5 } }
  assert.match(apart(t, w, 'my blanket'), /^You took the blanket of cloth apart\. 1 piece of cloth lies beside you now\./)
  w.state.heaps = []; w.state.carry = { 'cloth cloak': { n: 1, old: 0.7, wet: 0 } }
  assert.equal(apart(t, w, 'cloak'), 'You took the cloak of cloth apart. Nothing of it is good for anything now.'); assert.deepEqual(all(w), {})
  w.state.heaps = []; carry(w, { cloth: 1 }); assert.equal(apart(t, w, 'piece of cloth'), 'You took the piece of cloth apart. 2 balls of thread lie beside you now. The rest of the thread is in short pieces.'); w.state.heaps = []
  carry(w, { pot: 1, board: 1, 'sharp stone': 1 }); const had = structuredClone(w.state.carry)
  assert.equal(w.making.tries.takeApart('pot'), 'The pot is hard from the fire. It would break into sharp pieces, and no soft clay is in it any more.')
  assert.equal(w.making.tries.takeApart('the board'), 'A board is one piece of wood. It would only split into thin pieces.')
  assert.equal(w.making.tries.takeApart('sharp stone'), 'The sharp stone is one piece. Nothing in it comes loose.')
  assert.deepEqual(w.state.carry, had)
  assert.match(w.making.tries.takeApart('basket'), /There is no "basket" beside you/)
  w.state.wears = { what: 'woven cloak', old: 0, wet: 0 }; assert.equal(w.making.tries.takeApart('cloak'), 'You wear the woven cloak now.')
})

test('the basket that he needs for his load stays, and another one comes apart', t => {
  const w = world(t); knows(w, 'basket', 'reed')
  carry(w, { basket: 1, stone: 9 })
  assert.equal(apart(t, w, 'basket'), 'The basket is full of what you carry. Your paws alone do not hold all of it.'); assert.equal(w.state.carry.basket!.n, 1)
  heap(w, { basket: 1 }); assert.match(apart(t, w, 'basket'), /^You took the basket apart\. 1 reed lies beside you now\./); assert.equal(w.state.carry.basket!.n, 1); assert.equal(lying(w).basket, undefined)
  carry(w, { basket: 1, stone: 2 }); assert.match(apart(t, w, 'basket'), /^You took the basket apart/); assert.equal(w.state.carry.stone!.n, 2)
  assert(w.making.tries.load <= w.making.tries.room)
})

// ---- words that mean something else, and a mat in his arms

/** He holds this mat from the start. */
const holding = (w: World) => { const b = mat(w); w.state.built = w.state.built.map(o => (o.id === b.id ? { ...o, held: true as const } : o)); w.state.holding = b.id; return b }

test('only the name of a small thing takes it apart, and not a word that has the name in it', t => {
  const w = world(t); knows(w, 'rope', 'vine'); knows(w, 'basket', 'reed')
  carry(w, { rope: 1, cloth: 1, basket: 1, 'stone axe': 1, 'woven blanket': 1, pillow: 1 }); const had = structuredClone(w.state.carry)
  for (const name of ['rope bridge', 'swing with rope', 'the rope swing', 'cloth roof', 'basket shelf', 'axe rack', 'blanket rack', 'cloth blanket', 'pillow of my bed', 'bed with a pillow']) assert.equal(w.making.tries.takeApart(name), `There is no "${name}" beside you that you made.`)
  assert.deepEqual(w.state.carry, had); assert.deepEqual(lying(w), {})
  w.state.wears = { what: 'woven cloak', old: 0, wet: 0 }; assert.match(w.making.tries.takeApart('cloak hook'), /^There is no/); assert.match(w.making.tries.takeApart('my cloak'), /^You wear/)
  for (const [k, name] of [['rope', 'my rope'], ['rope', '2 ropes'], ['rope', 'a rope'], ['cloth', 'the piece of cloth'], ['basket', 'one basket'], ['stone axe', 'the axe'], ['stone axe', 'stone axe'], ['woven blanket', 'my grass blanket'], ['woven blanket', 'blanket'], ['cloth blanket', 'blanket of cloth'], ['pillow', 'the pillow'], ['soft pot', 'soft pot of clay']] as const) {
    w.state.heaps = []; carry(w, { [k]: 1 }); assert.match(apart(t, w, name), new RegExp(`^(You took the ${stuff(k).one} apart|The strands of the ${stuff(k).one} are)`), name)
  }
})

test('he wants the mat under the cover: at the shelter he goes in with it, and from further off he hears where it is and still has it', t => {
  const w = world(t), h = shelter(w)
  const from = (v: number, on: string | undefined, heading = h.turn) => { w.state.built = w.state.built.filter(b => b.what !== 'bed of leaves'); const [x, z] = outOf(h, 0, v); Object.assign(w.state, { x, z, heading }); const b = holding(w), says = w.putDown(on), o = w.state.built.find(o => o.id === b.id)!; return { says, in: homeAt(w.state.built, o.x, o.z)?.id === h.id } }
  for (const v of [3.7, 1.25]) for (const on of ['under the cover', 'shelter', 'in my shelter', 'under the roof', 'the frame', 'my house']) v > 2 ? (assert.match(from(v, on).says, /^Your shelter is a few steps away, .*\. You still hold the mat of long grass\.$/), assert(w.making.held(), on)) : assert.deepEqual(from(v, on), { says: 'The mat of long grass lies in your shelter now.', in: true }, `${v} ${on}`)
  w.state.built = w.state.built.map((b, i) => (i ? b : { ...b, home: 'Leafy' })); assert.match(from(3.7, 'inside Leafy').says, /You still hold the mat/)
  for (const on of [undefined, 'ground', 'beside the shelter', 'in front of the house']) assert.deepEqual(from(3.7, on), { says: 'The mat of long grass lies there now.', in: false })
  assert.deepEqual(from(0.05, 'under the cover'), { says: 'The mat of long grass lies in your shelter now.', in: true })
  w.state.built = []; Object.assign(w.state, at(12, 1, 2.2)); holding(w); assert.equal(w.putDown('shelter'), 'The mat of long grass lies there now.', 'he has no shelter')
})

test('the mat has more names, and none of them is the loose grass in his paws', t => {
  const w = world(t), b = holding(w), yes = ['woven mat', 'rolled mat', 'rolled-up mat', 'my rolled up mat', 'grass mat', 'the long grass mat', 'woven grass mat', 'rolled sleeping mat', 'Grass bed', 'woven mat of grass']
  for (const n of yes) assert(w.making.holdsMat(n), n)
  for (const n of ['reed mat', 'garden bed', 'flower bed', 'grass', 'woven blanket', 'mat of reeds', 'grass mat of reeds']) assert(!w.making.holdsMat(n), n)
  w.putDown(); for (const n of yes) assert.equal(w.making.find(n)?.id, b.id, n)
})

test('he holds the mat: he is told so when he wants to pick it up, and he can look at it', t => {
  const w = world(t), b = holding(w)
  for (const n of ['mat', 'grass mat', 'mat of long grass']) assert.equal(w.pickUp(n), 'You already hold the mat of long grass.')
  assert.equal(w.lookAt('mat'), 'A mat of long grass. You hold it, rolled up.')
  assert.equal(w.lookAt('the rolled-up mat'), 'A mat of long grass. You hold it, rolled up.')
  w.state.built = w.state.built.map(o => ({ ...o, wear: 0.6 })); assert.equal(w.lookAt('my mat'), 'A mat of long grass. You hold it, rolled up. The weather has torn large holes in it.')
  w.state.built = [{ ...b, held: true, name: 'bed of leaves', mix: fill(form('bed of leaves'), { leaves: 6 }).mix }]; assert.equal(w.lookAt('bed'), 'A bed of leaves. You hold it in your arms.')
  w.putDown(); assert.equal(w.lookAt('bed'), 'A bed of leaves. It is thick and soft.')
})

test('sticks are not in his axe: a search names only what lies here and is no tool', t => {
  const w = world(t); knows(w, 'basket', 'reed'); knows(w, 'woven blanket', 'grass')
  const src = SOURCES.find(o => o.what === 'stick')!; Object.assign(w.state, { x: src.at[0], z: src.at[1] }); w.state.taken = Object.fromEntries(sourcesNear(src.at, 6).map(o => [o.id, { at: Date.now(), left: 0 }]))
  carry(w, { 'stone axe': 1, basket: 1, 'woven blanket': 1 })
  for (const what of ['sticks', 'reeds', 'long grass']) assert.doesNotMatch(w.making.tries.gather(what), / in the /, what)
  w.state.carry = {}; heap(w, { 'stone axe': 1, basket: 1 }); for (const what of ['sticks', 'reeds']) assert.doesNotMatch(w.making.tries.gather(what), / in the /, what)
})

test('a place can be called Nest while a mat is there', t => {
  const w = world(t); mat(w)
  assert.equal(w.namePlace('here', 'Nest'), 'This place is Nest now.')
  assert.match(w.namePlace('here', 'mat of long grass')!, /cannot be the name of a place/)
})

test('what he lays down beside a mat with a pillow lies on the ground, and the mat has only the pillow on it', t => {
  const w = world(t), b = mat(w); carry(w, { pillow: 1, stick: 2 })
  assert.match(w.making.tries.layDown('pillow', 'mat'), /on the mat of long grass now/); assert.match(w.making.tries.layDown('sticks'), /on the ground beside you now/)
  assert.deepEqual(w.state.heaps.map(h => [h.x === b.x && h.z === b.z, Object.keys(h.has)]), [[true, ['pillow']], [false, ['stick']]])
  assert.equal(w.pickUp('mat'), 'The pillow lies on the mat of long grass.')
})

test('weak paws carry less without the basket, also when the load is small', t => {
  const w = world(t); knows(w, 'basket', 'reed'); carry(w, { basket: 1, stone: 3 }); w.state.body.health = 15
  assert(w.making.tries.load < 6 && w.making.tries.load <= w.making.tries.room)
  assert.equal(w.making.tries.takeApart('basket'), 'The basket is full of what you carry. Your paws alone do not hold all of it.'); assert.equal(w.state.carry.basket!.n, 1)
})

test('two mats do not lie on the same spot in the shelter', t => {
  const w = world(t), h = shelter(w), [x, z] = outOf(h, 0, 0.05); Object.assign(w.state, { x, z, heading: h.turn })
  const a = holding(w); assert.match(w.putDown('shelter'), /in your shelter/)
  const b = holding(w), says = w.putDown('shelter'), [p, q] = [a, b].map(m => w.state.built.find(o => o.id === m.id)!) as [Built, Built]
  assert(!q.held); assert(Math.hypot(p.x - q.x, p.z - q.z) >= 0.69, says)
  assert.equal(says, homeAt(w.state.built, q.x, q.z) ? 'The mat of long grass lies in your shelter now.' : 'The mat of long grass lies on the ground outside your shelter now.')
})

test('he dies with the mat in his arms and comes back: it lies beside him, and he can take it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-apart-')), clock = new Virtual(START), w = new World(dir, clock.now, clock), [x, z] = spot(12, 1, 2.2)
  Object.assign(w.state, { seen: allSeen(), items: [], x, z, woke: START, relieved: START }); const b = holding(w)
  w.state = die(dir, w.state, clock.now()); w.save(); w.stop()
  const dead = w.state.built.find(o => o.id === b.id)!; assert(!dead.held && w.state.holding === null && w.state.died)
  const files = Object.fromEntries(readdirSync(dir).filter(f => f.endsWith('.json')).map(f => [f, JSON.parse(readFileSync(join(dir, f), 'utf8'))])), back = comeBack(files, clock.now() + DAY, { at: [x, z], scents: [] })
  const dir2 = mkdtempSync(join(tmpdir(), 'ai-apart-')); for (const [f, v] of Object.entries(back)) writeFileSync(join(dir2, f), JSON.stringify(v))
  const clock2 = new Virtual(START + DAY), again = new World(dir2, clock2.now, clock2)
  try {
    assert(!again.state.died); assert.equal(again.state.holding, null); assert.equal(again.state.built.filter(o => o.id === b.id).length, 1); assert.doesNotMatch(again.describe(), /You hold the mat/)
    again.state.activity = { kind: 'idle' }; assert.equal(again.pickUp('mat'), 'You rolled up the mat of long grass, and you hold it now.'); assert.equal(again.putDown(), 'The mat of long grass lies there now.')
  } finally { again.stop() }
})

test('he goes to the water and washes with the mat in his arms, and lays it on dry land', t => {
  const w = world(t), b = holding(w); go(t, w, 'pool'); settle(t, w); fresh(w)
  assert.equal(w.wash(), 'You washed.'); settle(t, w); assert.equal(w.state.holding, b.id)
  assert.equal(w.putDown('water'), 'The mat of long grass lies there now.')
  const o = w.state.built.find(o => o.id === b.id)!; assert(!o.held && w.state.holding === null); assert(ground(o.x, o.z) > -0.3 && Math.hypot(o.x - w.state.x, o.z - w.state.z) < 1.2)
})

test('a look back at a moment when he held the mat shows it in his arms, and not on the ground', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START })
  const d = mkdtempSync(join(tmpdir(), 'ai-apart-')), w = new World(d), [x, z] = spot(12, 1, 2.2); t.after(() => w.stop())
  const p = new Past(d, () => ({ name: '', state: w.state, page: null }), v => v, w); w.on('change', p.note)
  Object.assign(w.state, { seen: allSeen(), items: [], x, z }); fresh(w); const b = mat(w), view = (at: number) => p.at(at)!.v.state!
  w.pickUp('mat'); const held = Date.now(); t.mock.timers.tick(60_000); w.putDown(); const down = Date.now(); t.mock.timers.tick(60_000); w.changed()
  const was = view(held), then = view(down)
  assert.equal(was.holding, b.id); assert(was.built[0]!.held); assert.equal(thingsOf(was).built, undefined)
  assert.equal(then.holding, null); assert(!then.built[0]!.held); assert.equal(thingsOf(then).built!.length, 1)
})

test('the tool says that it is for what he built and what he made', () => assert.match(MAKING_TOOLS.find(o => o.name === 'take_apart')!.description!, /built or made/))

// ---- the hand

const dry = (() => { let t = Date.UTC(2027, 5, 1) + 10 * HOUR; while ([0, 1, 2, 3].some(h => rainAt(t + h * HOUR, { born: t }) > 0)) t += DAY; return t })()
function owner(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'ai-apart-hand-')), clock = new Virtual(dry), w = new World(dir, clock.now, clock), hand = new Hand({ world: w, journal: new Journal(dir), dir })
  Object.assign(w.state, { born: dry - 3 * DAY, heading: Math.PI, items: [], woke: dry - HOUR, relieved: dry, washed: dry, x: LAND.at[0], z: LAND.at[1] }); Object.assign(w.state.body, { food: 80, water: 80, warm: 80, health: 90 }); w.state.wild.next = dry + 100 * DAY
  t.after(() => { hand.stop(); w.stop() })
  return { dir, clock, w, s: () => w.state, hand, did: (a: Ask) => { const r = hand.act(a); assert('done' in r, JSON.stringify(r)); return r.done } }
}
const far = at(25, 0, 1.6)
const see = async (l: ReturnType<typeof owner>) => { Object.assign(l.s(), { x: far.x + 1.8, z: far.z, heading: -Math.PI / 2, activity: { kind: 'idle' } }); await l.clock.run(l.clock.now() + 25_000); return l.s().events.map(e => e.text).filter(isStrange) }

test('the hand takes a basket apart: it asks, keeps a copy, can be taken back, and he sees the parts', async t => {
  const l = owner(t), lies = { id: 'h900', ...far, has: { basket: { n: 1, old: 0, wet: 0 }, stick: { n: 3, old: 0, wet: 0 } } }, ask: Ask = { act: 'break', of: 'heaps:h900' }, menu = () => l.hand.show('heaps:h900').acts!.find(a => a.act === 'break')
  l.s().heaps = [structuredClone(lies)]
  assert.match(menu()!.no!, /Nothing shows any more/); assert.throws(() => l.hand.act(ask), /Nothing shows any more/)
  l.s().ways = [{ key: 'basket', by: 'weave', of: ['vine'], at: 1, times: 1 }]
  assert.deepEqual(menu(), { act: 'break', label: 'Take apart', no: undefined })
  const r = l.hand.act(ask); assert('ask' in r && /^This takes the basket apart.* Take it apart\?$/.test(r.ask), JSON.stringify(r)); assert.equal(copies(l.dir).length, 0)
  assert.equal(l.did({ ...ask, sure: true }), 'Took the basket apart.'); assert.equal(copies(l.dir).length, 1)
  const n = (h = l.s().heaps[0]!) => Object.fromEntries(Object.entries(h.has).map(([k, b]) => [k, b.n]))
  assert.deepEqual(n(), { stick: 3, vine: 1 }); assert.deepEqual(menu(), undefined, 'nothing made is in it now')
  l.did({ act: 'undo', n: l.s().hand!.log.at(-1)!.id }); assert.deepEqual(l.s().heaps, [lies])
  l.did({ ...ask, sure: true }); assert.deepEqual(await see(l), ['The basket is taken apart. Its parts lie there.'])
})

test('the hand waits while he looks, leaves raw material and what is one piece, and takes the mat apart with its undo', async t => {
  const l = owner(t), one = (k: string) => { l.s().heaps = [{ id: 'h1', ...far, has: { [k]: { n: 1, old: 0, wet: 0 } } }]; return l.hand.show('heaps:h1').acts!.find(a => a.act === 'break') }
  assert.equal(one('stick'), undefined); assert.equal(one('board')!.no, 'A board is one piece of wood. It would only split into thin pieces.')
  l.s().heaps = []; const b = thing(l.w, 'bed of leaves', { ...far, turn: 0 }, { ...grass(), wear: 0.2 }), of = `built:${b.id}`, was = structuredClone(l.s().built)
  l.s().heaps = [{ id: 'h902', x: b.x, z: b.z, has: { pillow: { n: 1, old: 0, wet: 0 } } }]
  l.did({ act: 'move', of, ...at(12, 22, 1.6) }); const m = l.s().built[0]!, h = l.s().heaps[0]!; assert.deepEqual([h.x, h.z], [m.x, m.z], 'the pillow comes with the mat')
  l.did({ act: 'undo', n: l.s().hand!.log.at(-1)!.id }); assert.deepEqual(l.s().built, was)
  Object.assign(l.s(), { x: far.x - 5, z: far.z, heading: Math.PI / 2 }); assert('waits' in l.hand.act({ act: 'break', of, sure: true }))
  l.s().heading = -Math.PI / 2; await l.clock.run(l.clock.now() + 15_000)
  assert.equal(l.s().built.length, 0); assert.equal(lying(l.w).grass, Math.floor(b.mix.soft!.n * 0.7 * 0.8)); assert.equal(lying(l.w).pillow, 1)
  l.did({ act: 'undo', n: l.s().hand!.log.at(-1)!.id }); assert.deepEqual(l.s().built, was); assert.equal(lying(l.w).grass, undefined)
  l.s().x = far.x - 25; l.did({ act: 'break', of, sure: true }); const seen = await see(l); assert(seen.includes('Your mat of long grass is taken apart. Its parts lie on the ground.'), seen.join('|'))
})

test('a heap with more made things in it comes apart in one act, each by its own rule', () => {
  const o = openHeap({ rope: { n: 2, old: 0, wet: 0 }, pillow: { n: 1, old: 0, wet: 0.4 }, pot: { n: 1, old: 0, wet: 0 }, vine: { n: 1, old: 0, wet: 0 } }, [{ key: 'rope', of: ['vine'] }], () => 0)
  assert(o && 'kinds' in o); assert.deepEqual(o.kinds, ['rope', 'pillow']); assert.deepEqual(Object.fromEntries(Object.entries(o.has).map(([k, b]) => [k, b.n])), { pot: 1, vine: 3, cloth: 1 })
})
