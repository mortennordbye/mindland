/** What he can know and see about making and building: every sentence must be true in the world, and lead somewhere. */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { begun, coverSays } from '../src/server/begun.ts'
import { KNOWS_MAKING, MAKING } from '../src/server/knows.ts'
import { FACTS } from '../src/server/mind.ts'
import type { Try } from '../src/server/trying.ts'
import { World } from '../src/server/world.ts'
import { HOUR } from '../src/shared/clock.ts'
import { form, FORM_NAMES, type Have, spark, stuff, stuffIn, takes, type FormName, type Side } from '../src/shared/craft.ts'
import { GROWS, growsIn, setGrow } from '../src/shared/grow.ts'
import { COMFORT, felt } from '../src/shared/body.ts'
import { exposure, homesOf, partOf, siteFor } from '../src/shared/made.ts'
import { roundAt } from '../src/shared/state.ts'
import { dried, dryness, placeAt, reaches } from '../src/shared/store.ts'
import { behindTree, waterNear, type Pt } from '../src/shared/land.ts'
import { fire, heap, settle, shelter, SOURCES, spot, thing, TREES } from './home.ts'
import { ELSE, HIS, WAYS, type Stands } from './ways.ts'

const START = Date.UTC(2026, 11, 23, 9, 20) // late in his morning, in the light
function world(t: TestContext): World {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START })
  const w = new World(mkdtempSync(join(tmpdir(), 'ai-hands-')))
  t.after(() => w.stop())
  const [x, z] = spot(12, 1, 2.2)
  Object.assign(w.state, { x, z, heading: 0, items: [] })
  return w
}
/** Text of the world has no digits, no words of software, and does not tell him what to do. */
const plain = (text: string) => assert.doesNotMatch(text, /\d|undefined|NaN|\b(you (should|must|could|can|need)|try to|percent|item|material|object|inventory|craft)\b/i, text)

test('each thing that the words for a part name really fits into that part', () => {
  for (const what of FORM_NAMES) for (const [role, r] of Object.entries(form(what).roles)) {
    const words = takes(what, role), kinds = words.replace(/^an? /, '').split(/, | or (?:an? )?/).map(w => (/wood/.test(w) ? 'stick' : stuffIn(w)))
    for (const [i, k] of kinds.entries()) if (!/^long$|^a long$/.test(words.split(/, | or /)[i]!)) assert(k && r.is(stuff(k)) > 0, `${what}, ${role}: "${words}" has ${k}`)
  }
})

test('what he began is told with what stands, what is open and what he does not have here', t => {
  const w = world(t), s = w.state, now = w.now()
  assert.deepEqual(begun(s, now), [])
  const at = { x: s.x, z: s.z + 1, turn: 0 }, site = 's1'
  thing(w, 'frame', at, { site })
  const was = structuredClone(s), [open] = begun(s, now)
  assert.equal(open, 'Your shelter is a row of leaning sticks, and rain and wind come through. No cover lies on them. It takes reeds, long grass, ferns or bark. You have no reeds, long grass, ferns or bark here.')
  assert.deepEqual(s, was, 'it changes nothing')
  assert.match(w.describe(), /No cover lies on them/)
  heap(w, { reed: 4 }); assert.match(begun(s, now)[0]!, /What you have here is a part of that\.$/)
  heap(w, { fern: 12 }); assert.match(begun(s, now)[0]!, /What you have here is enough for that\.$/)
  thing(w, 'cover', at, { site }); assert.deepEqual(begun(s, now), [], 'a whole shelter of ferns is done')
  s.built = s.built.map(b => (b.what === 'cover' ? { ...b, mix: { cover: { of: 'leaves', n: 12, has: 12, need: 12, fit: 0.3 } } } : b))
  assert.match(begun(s, now)[0]!, /whole, but it is loose, and rain and wind come through it\. Reeds/)
})

test('a house on posts is told part by part until it is whole', t => {
  const w = world(t), s = w.state, now = w.now(), at = { x: s.x, z: s.z + 1, turn: 0 }, site = 's1', part = (what: FormName, side: Side = '') => thing(w, what, at, { site, side }), say = () => { const [line, ...more] = begun(s, now); assert.equal(more.length, 0); if (line) plain(line); return line }
  part('post', 'front left')
  assert.equal(say(), 'What you build on posts is not a whole house yet. There is a post at the front left corner. Still missing: posts at the other corners, beams, a roof, walls, a floor and a door. Rain and wind come in. Each post stands in a hole in the earth. It takes poles or logs. You have no poles or logs here.')
  for (const c of ['front right', 'back right', 'back left'] as const) part('post', c)
  heap(w, { pole: 4 })
  assert.match(say()!, /a post at each corner\. Still missing: beams, a roof.*nothing carries a roof without them\. It takes poles or logs, and vines or rope\. You have no vines or rope here\.$/)
  part('beams'); assert.match(say()!, /The roof lies on the beams\. It takes sticks or poles, and reeds/)
  part('roof', 'left'); assert.match(say()!, /the left half of the roof\. Still missing: the other half of the roof, walls/)
  part('roof', 'right'); assert.match(say()!, /Wind comes in\. The walls/)
  for (const c of ['back', 'left', 'right'] as const) part('wall', c)
  thing(w, 'wall', at, { site, side: 'front' }, 0.5); assert.match(say()!, /The front wall is half done/)
  s.built = s.built.map(b => ({ ...b, left: 0 })); part('floor'); assert.match(say()!, /Still missing: a door/)
  part('door'); assert.equal(say(), undefined)
})

test('other works that are not done are told too, from far away as well, and in the world only when he is near', t => {
  const w = world(t)
  heap(w, { fern: 4 })
  w.making.tries.attempt({ action: 'spread', things: ['4 ferns'], idea: 'a bed' }); settle(t, w)
  for (let i = 0; i < 9 && w.state.built[0]!.left > 0.2 * w.state.built[0]!.work + 0.054; i++) { w.making.tries.goOn(); settle(t, w) } // an animal can stop the work
  const s = w.state, x = s.x // the state is a new one after each work
  assert.equal(begun(s, w.now())[0], 'The bed of ferns is more than half done. A good part is missing: long grass, ferns or leaves. You have no long grass, ferns or leaves here.')
  assert.match(w.describe(), /The bed of ferns is more than half done\./)
  s.x = x + 30; assert.equal(begun(s, w.now()).length, 1); assert.doesNotMatch(w.describe(), /A good part is missing/)
  const h = shelter(w, 0.4); assert.equal(homesOf(s.built).length, 1)
  for (const line of begun(s, w.now())) plain(line)
  assert.match(begun(s, w.now())[0]!, /^Your shelter is not done.*the cover on it is less than half done/); assert(h)
})

/** Puts something there that stands already. */
function stands(w: World, what: Stands = 'nothing') {
  const s = w.state, at = { x: s.x, z: s.z + 1, turn: 0 }, part = (what: FormName, side: Side = '', far = 1) => thing(w, what, at, { site: 's1', side }, far), n = (['posts', 'beams', 'roof', 'walls'] as Stands[]).indexOf(what), corners = ['front left', 'front right', 'back right', 'back left'] as const
  if (what === 'sticks begun') { part('frame', '', 0.2); s.built = s.built.map(b => ({ ...b, mix: { ...b.mix, lean: { ...b.mix.lean!, n: 2, has: 2, parts: { stick: 2 } } } })); assert.match(w.describe(), /at the top is there, and only a few sticks lean on it/) }
  if (what === 'sticks' || what === 'cover begun') part('frame')
  if (what === 'cover begun') { part('cover', '', 0.4); s.built = s.built.map(b => (b.what === 'cover' ? { ...b, mix: { cover: { ...b.mix.cover!, n: 5, has: 5, parts: { fern: 5 } } } } : b)) }
  if (what === 'one post') part('post', 'front left')
  if (n >= 0) for (const c of corners) part('post', c)
  if (n >= 1) part('beams')
  if (n >= 2) for (const c of ['left', 'right'] as const) part('roof', c)
  if (n >= 3) for (const c of ['back', 'left', 'right', 'front'] as const) part('wall', c)
}
/** Does it, again when only bad luck stopped it, and tells what came of it. */
function attempt(t: TestContext, w: World, go: Try, times = 14): { got: string; says: string } {
  let says = '', got = 'nothing'
  const { heaps } = w.state
  for (let i = 0; i < times && got === 'nothing'; i++) {
    const had = new Map(w.state.built.map(b => [b.id, JSON.stringify(b.mix)]))
    says = w.making.tries.attempt(go)
    const a = w.state.activity, made = w.state.built.find(b => had.get(b.id) !== JSON.stringify(b.mix))
    got = made?.what ?? (a.kind === 'try' && a.then.fire ? 'fire' : a.kind === 'try' && a.then.good ? Object.keys(a.then.good)[0]! : 'nothing')
    if (got === 'nothing' && !/wrong place|goes out|glows|sticks there|blows it out/.test(says)) break
    if (got === 'nothing') { settle(t, w); w.state.heaps = heaps } // a stone that broke in the wrong place is gone
  }
  return { got, says }
}

/** The switches of his real life, and all that there are. */
const SETS: [string, string][] = [['no switch', ''], ['his switches', HIS], ['all switches', GROWS.join(',')]]
for (const [name, on] of SETS) test(`natural words for making and building lead to what he means, and what cannot work says why, with ${name}`, t => {
  setGrow(growsIn(on)); t.after(() => setGrow([]))
  const w = world(t), { x, z } = w.state
  assert(WAYS.length >= 90)
  for (const o of WAYS) {
    Object.assign(w.state, { x, z, heading: 0, built: [], heaps: [], fires: [], carry: {}, ways: [], used: {}, activity: { kind: 'idle' } })
    stands(w, o.stands); heap(w, o.has)
    const { got, says } = attempt(t, w, o), as = `${o.action} [${o.things.join(', ')}] on ${o.on ?? '-'}: "${o.idea ?? ''}" => ${got}: ${says}`
    plain(says.replace(/\d+ /g, ''))
    if (on && got === 'nothing' && ELSE[o.idea ?? '']?.test(says)) continue
    if (o.gives instanceof RegExp) { assert.equal(got, 'nothing', as); assert.match(says, o.gives, as) } else assert.equal(got, o.gives, as)
  }
})

/** For each sentence of what a grown one knows: a way to do what it says, in the real world. The key is a part of the sentence. */
const TRUE: Record<string, (t: TestContext, w: World) => void> = {
  'can break to a sharp edge': (t, w) => { for (const other of ['stone', 'flat stone', 'flint']) gives(t, w, 'sharp stone', { flint: 1, [other]: other === 'flint' ? 2 : 1 }, 'hit', 'a sharp edge') },
  'Vines and rope bind well': (t, w) => { for (const k of ['vine', 'rope', 'grass', 'reed', 'bark']) { gives(t, w, 'stone axe', { 'sharp stone': 1, stick: 1, [k]: 1 }, 'tie', 'an axe'); assert.equal((stuff(k).bend ?? 0) >= 1, k === 'vine' || k === 'rope') } },
  'is an axe, and on a long pole': (t, w) => { gives(t, w, 'stone axe', { 'sharp stone': 1, stick: 1, vine: 1 }, 'tie'); gives(t, w, 'spear', { 'sharp stone': 1, pole: 1, vine: 1 }, 'tie') },
  'takes branches and bark from a tree': (t, w) => {
    const tree = TREES.find(o => behindTree([o.x, o.z]) && w.making.tries.branches(o) > 0)!, a = 0.4 + tree.trunk
    for (const tool of ['sharp stone', 'stone axe']) for (const what of ['branches', 'bark']) { fresh(w, { [tool]: 1 }); Object.assign(w.state, { x: tree.x + a, z: tree.z }); w.state.heaps = []; w.state.carry = { [tool]: { n: 1, old: 0, wet: 0 } }; assert.match(w.making.tries.attempt({ action: 'cut', things: [tool], on: 'the tree', idea: what }), what === 'bark' ? /The bark comes off/ : /(comes down|breaks)\./) }
  },
  'cut to a point opens the earth': (t, w) => { gives(t, w, 'digging stick', { stick: 1, 'sharp stone': 1 }, 'cut', 'a point'); gives(t, w, 'garden bed', { 'digging stick': 1 }, 'dig', 'open earth for seeds') },
  'become a basket': (t, w) => { gives(t, w, 'basket', { vine: 8 }, 'weave'); gives(t, w, 'basket', { reed: 8 }, 'weave'); fresh(w, {}); const had = w.making.tries.room; w.state.carry = { basket: { n: 1, old: 0, wet: 0 } }; assert(w.making.tries.room > 2 * had) },
  'woven to a cage in shallow water': (t, w) => { const at = SOURCES.find(o => o.what === 'fish' && waterNear(...o.at, 1.4))!.at; for (const k of ['reed', 'vine', 'stick']) { const n = k === 'stick' ? 14 : 8; fresh(w, { [k]: n }, at); assert.equal(attempt(t, w, { action: 'weave', things: [`${n} ${k}`], idea: 'a cage in the water that catches fish' }).got, 'fish trap', k) } },
  'twist to thread': (t, w) => { for (const k of ['bark', 'vine', 'grass']) gives(t, w, 'thread', { [k]: 4 }, 'weave', 'thread'); gives(t, w, 'cloth', { thread: 4 }, 'weave', 'cloth') },
  'over a sleeper or a walker': (_, w) => {
    const feels = () => felt({ ...roundAt(w.state, w.now(), w.state), fire: 0 })
    for (const what of ['cloth', 'woven']) for (const does of ['sleep', 'idle'] as const) { fresh(w, {}); w.state.wears = undefined; if (does === 'sleep') w.state.activity = { kind: 'sleep', start: w.now(), until: w.now() + HOUR, bed: false }; const bare = feels(), on = (wet: number) => { if (does === 'sleep') w.state.carry = { [`${what} blanket`]: { n: 1, old: 0, wet } }; else w.state.wears = { what: `${what} cloak`, old: 0, wet }; return feels() - bare }; assert(on(0) > 0.7 && on(1) < 0.75 * on(0), `${what} ${does}`) }
    w.state.wears = undefined
  },
  'Sticks that lean need': (t, w) => { gives(t, w, 'frame', { stick: 10, pole: 1 }, 'lean'); gives(t, w, 'frame', { stick: 10, log: 1 }, 'lean'); fresh(w, { stick: 11 }); const { got, says } = attempt(t, w, { action: 'lean', things: ['11 sticks'] }); assert.equal(got, 'nothing'); assert.match(says, /slide apart/) },
  'Loose leaves on them let the rain through': (t, w) => { for (const k of ['leaves', 'reed', 'grass', 'fern', 'bark']) { fresh(w, { [k]: 12 }); stands(w, 'sticks'); assert.equal(attempt(t, w, { action: 'spread', things: [`12 ${k}`], on: 'the leaning sticks' }).got, 'cover'); done(w); const h = homesOf(w.state.built)[0]!, { rain } = exposure(w.state.built, h.x, h.z); assert.equal(rain < 0.5, k !== 'leaves', `${k}: ${rain}`) } },
  'stands on posts in dug holes': (t, w) => { fresh(w, { pole: 4 }); for (let i = 0; i < 4; i++) { assert.equal(attempt(t, w, { action: 'dig', things: ['1 pole'], idea: 'a post in a hole, at a corner of a house' }).got, 'post'); done(w) } assert.equal(new Set(w.state.built.map(b => b.side)).size, 4) },
  'Beams bound across the posts': (t, w) => {
    fresh(w, { pole: 4, vine: 4 }); stands(w, 'posts'); assert.equal(attempt(t, w, { action: 'tie', things: ['4 poles', '4 vines'], idea: 'beams across the posts' }).got, 'beams')
    for (const wood of ['stick', 'pole']) for (const k of ['bark', 'reed', 'fern', 'grass']) { fresh(w, { [wood]: 8, [k]: 12 }); stands(w, 'beams'); assert.equal(attempt(t, w, { action: 'spread', things: [`8 ${wood}`, `12 ${k}`], idea: 'a roof over the beams' }).got, 'roof') }
    fresh(w, { stick: 8, reed: 12 }); stands(w, 'posts'); assert.match(attempt(t, w, { action: 'spread', things: ['8 sticks', '12 reeds'], idea: 'a roof' }).says, /no beams lie from post to post/)
  },
  'Walls and a door keep the wind out': (_, w) => { fresh(w, {}); stands(w, 'roof'); const h = homesOf(w.state.built)[0]!, was = exposure(w.state.built, h.x, h.z); fresh(w, {}); stands(w, 'walls'); const walls = exposure(w.state.built, h.x, h.z); thing(w, 'door', h, { site: h.id }); thing(w, 'floor', h, { site: h.id }); const all = exposure(w.state.built, h.x, h.z); assert(walls.wind < was.wind && all.wind < walls.wind && all.floor && !was.floor) },
  'Fire begins with a spark': (t, w) => { for (const other of ['stone', 'flat stone', 'flint']) gives(t, w, 'fire', { flint: other === 'flint' ? 2 : 1, ...(other !== 'flint' && { [other]: 1 }), shavings: 3, stick: 5 }, 'hit', 'a fire'); gives(t, w, 'fire', { stick: 6, shavings: 3 }, 'rub', 'a fire') },
  'Who walks and works stays warmer': (_t, w) => {
    const s = w.state, at = { x: s.x, z: s.z }, was = s.activity, now = w.now(), as = (a: typeof was) => { s.activity = a; return felt({ ...roundAt(s, now, at), air: 5 }) }
    const sits = as({ kind: 'rest', start: now, until: now + HOUR }), works = as({ kind: 'gather', what: 'stick', many: 1, start: now, until: now + HOUR }), walks = as({ kind: 'walk', path: [[s.x, s.z], [s.x + 5, s.z]], start: now, to: 'x' }); s.activity = was
    assert(works > sits && walks > sits)
  },
  'A fire warms the one who': (t, w) => {
    const s = w.state, at = { x: s.x, z: s.z }, cold = roundAt(s, w.now(), at), fires = s.fires
    s.fires = [{ id: 'f', x: s.x + 1, z: s.z, until: w.now() + 5 * HOUR }]
    const near = roundAt(s, w.now(), at); s.fires = fires
    assert(felt({ ...near, air: -5 }) > COMFORT && felt({ ...cold, air: -5 }) < COMFORT, 'near a fire he gets warmer, also in frost')
  },
  'It needs something dry and fine': () => { const way = { flint: 2, stick: 5 }; assert.equal(spark(way, 'hit', 1, 1, 0, 0).luck, 0); const { luck } = spark({ ...way, grass: 1 }, 'hit', 1, 0, 0, 0); assert(luck > 0.1 && luck < 0.5, `${luck}`); assert.match(spark({ flint: 2, grass: 1 }, 'hit', 1, 0, 0, 0).says, /nothing left for it/) },
  'In rain, or with damp things': () => { const way = { flint: 2, stick: 5, grass: 1 }; assert.equal(spark(way, 'hit', 1, 1, 0.5, 0).luck, 0); assert.equal(spark(way, 'hit', 0.3, 1, 0, 0).luck, 0) },
  'dries by itself in sun and wind': (t, w) => {
    gives(t, w, 'drying rack', { stick: 6, vine: 2 }, 'tie', 'a rack of sticks'); done(w)
    for (const what of ['drying rack', 'line'] as const) {
      fresh(w, {}); const at = { x: w.state.x, z: w.state.z, turn: 0 }; if (what === 'line') stands(w, 'roof'); const h = homesOf(w.state.built)[0], b = thing(w, what, h ?? at), p = placeAt(w.state.built, { x: b.x, z: b.z, in: b.id }), sun = { wet: 0, sun: true, fire: 0, air: 15, wind: 0.4 }
      assert(dryness(p, sun) > 0.4 && !reaches('mouse', p), what); assert.deepEqual(Object.keys(dried({ fish: { n: 1, old: 0, wet: 0 } }, 24, dryness(p, sun), [])), ['dried fish'])
    }
  },
  'makes roots and fish better food': (t, w) => { for (const k of ['roots', 'fish']) { fresh(w, { [k]: 1 }); fire(w); w.state.fires[0]!.x = w.state.x + 1; assert.equal(attempt(t, w, { action: 'cook', things: [`1 ${k}`], on: 'the fire' }).got, `cooked ${k}`); assert(stuff(`cooked ${k}`).food! > stuff(k).food!) } },
  'dried in sun or smoke': (t, w) => { for (const smoke of [false, true]) for (const k of ['fruit', 'berries', 'mushrooms', 'fish']) { fresh(w, { [k]: 1 }); if (smoke) fire(w); assert.equal(attempt(t, w, { action: 'dry', things: [`1 ${k}`], idea: 'dry it so that it keeps' }).got, `dried ${k}`); assert(stuff(`dried ${k}`).keeps! > 5 * stuff(k).keeps!) } assert(stuff('nuts').keeps! > 900) },
}
const HERE = spot(12, 1, 2.2)
function fresh(w: World, has: Have, [x, z]: Pt = HERE) { Object.assign(w.state, { x, z, heading: 0, built: [], heaps: [], fires: [], carry: {}, used: {}, activity: { kind: 'idle' } }); w.state.body = { ...w.state.body, food: 80, water: 80, warm: 80, health: 90, wet: 0 }; if (Object.keys(has).length) heap(w, has) }
const done = (w: World) => { w.state.activity = { kind: 'idle' }; w.state.built = w.state.built.map(b => ({ ...b, left: 0 })) }
function gives(t: TestContext, w: World, what: string, has: Have, action: string, idea?: string) { fresh(w, has); const { got, says } = attempt(t, w, { action, things: Object.entries(has).map(([k, n]) => `${n} ${k}`), ...(idea && { idea }) }); assert.equal(got, what, `${action} ${JSON.stringify(has)}: ${says}`) }

test('what a grown one knows is short, has no advice, and each sentence is true when he does it', t => {
  assert(FACTS.endsWith(KNOWS_MAKING)); const n = KNOWS_MAKING.trim().split(/\s+/).length; assert(n <= 320, `${n} words`)
  plain(KNOWS_MAKING)
  const w = world(t), keys = Object.keys(TRUE)
  for (const line of MAKING) { const of = keys.filter(k => line.includes(k)); assert.equal(of.length, 1, `no proof, or more than one, for: ${line}`); TRUE[of[0]!]!(t, w) }
  assert.equal(keys.length, MAKING.length)
})

/** What he notices in the text of the world: that things could become something. */
const noticed = (w: World) => w.describe().split('\n').filter(l => /\b(could|would)\b/.test(l) && !/^You could not/.test(l))

test('he notices what his things could become, one at a time, a new one first, and not again and again', t => {
  const w = world(t), later = (hours: number) => { t.mock.timers.tick(hours * HOUR); w.state.body = { ...w.state.body, food: 80, water: 80, warm: 80, health: 90, fear: 0 }; w.state.activity = { kind: 'idle' } }
  fresh(w, { 'sharp stone': 1, stick: 1, vine: 1 })
  w.describe(true); assert.deepEqual(noticed(w), ['The sharp stone, the stick and the vine could hold together. It would have an edge on a handle.'], 'a look that did not reach him counts for nothing')
  assert.deepEqual(noticed(w), []); later(1); assert.deepEqual(noticed(w), [])
  later(1.2); assert.deepEqual(noticed(w), ['The sharp stone could take the end of the stick down to a point. It would go deep into the earth.'])
  later(2.2); assert.deepEqual(noticed(w), [], 'nothing new, and the first ones not so soon')
  later(20); assert.match(noticed(w)[0]!, /edge on a handle/, 'after a day it can come again')
  assert.equal(attempt(t, w, { action: 'tie', things: ['1 sharp stone', '1 stick', '1 vine'], idea: 'an edge on a handle' }).got, 'stone axe'); settle(t, w)
  heap(w, { 'sharp stone': 1, stick: 1, vine: 1 }); later(24); assert.doesNotMatch(noticed(w).join(), /edge on a handle/, 'he knows it now')
})

test('he notices nothing in the dark, in danger, or when it is not possible with what is here', t => {
  const w = world(t), axe = { 'sharp stone': 1, stick: 1, vine: 1 }, none = (why: string) => assert.deepEqual(noticed(w), [], why)
  fresh(w, axe); w.state.body.health = 10; none('danger')
  fresh(w, axe); w.state.body.fear = 40; none('fear')
  fresh(w, { stick: 1, vine: 1 }); none('no edge'); fresh(w, { stick: 9 }); none('no long one'); fresh(w, { log: 1 }); none('no tool for the log'); fresh(w, { reed: 12 }); stands(w, 'cover begun'); assert.doesNotMatch(noticed(w).join(), /leaning sticks, one layer/)
  fresh(w, axe); t.mock.timers.tick(13 * HOUR); w.state.body.fear = 0; w.state.activity = { kind: 'idle' }; none('dark'); assert.match(w.describe(), /It is dark/)
})

test('each thing that he notices really comes when he does it', t => {
  const w = world(t), dry = { shavings: 3, stick: 5 }
  const all: [string, Have, Try['action'], string, Stands?][] = [
    ['sharp stone', { flint: 1, stone: 1 }, 'hit', 'a sharp edge'], ['stone axe', { 'sharp stone': 1, stick: 1, vine: 1 }, 'tie', 'an edge on a handle'], ['digging stick', { 'stone axe': 1, stick: 1 }, 'cut', 'a point that goes into the earth'],
    ['fire', { flint: 1, stone: 1, ...dry }, 'hit', 'a fire'], ['fire', dry, 'rub', 'a fire'], ['frame', { stick: 5, pole: 1 }, 'lean', 'something to lie under'], ['cover', { reed: 12 }, 'spread', 'one layer over the other on the leaning sticks', 'sticks'],
    ['basket', { vine: 8 }, 'weave', 'it holds more than my paws'], ['spear', { 'sharp stone': 1, pole: 1, vine: 1 }, 'tie', 'a sharp point far from my paw'], ['beams', { pole: 4, vine: 4 }, 'tie', 'poles from post to post', 'posts'], ['roof', { stick: 8, bark: 12 }, 'spread', 'over the beams so the rain runs off', 'beams'],
    ['wall', { stick: 14, clay: 5 }, 'weave', 'between the posts', 'roof'], ['floor', { board: 8 }, 'spread', 'a floor between the posts', 'roof'], ['door', { bark: 3, vine: 2 }, 'hang', 'in the opening of the front wall', 'walls'], ['bed of leaves', { fern: 6 }, 'spread', 'a thick soft layer'], ['rope', { grass: 3 }, 'weave', 'one strong line'],
    ['board', { 'stone axe': 1, log: 1 }, 'cut', 'flat pieces'], ['soft pot', { clay: 3 }, 'press', 'round and hollow'], ['dried berries', { berries: 3 }, 'dry', 'it keeps for long'],
  ]
  fresh(w, { flint: 1, stone: 1 }); assert.match(noticed(w)[0]!, /^The dark smooth stone and the stone are hard\. Where one hits the other/); w.state.known = {}
  for (const [what, has, action, idea, there] of all) {
    fresh(w, has); w.state.ways = []; w.state.known = {}; stands(w, there)
    const seen: string[] = []
    for (let i = 0; i < 12; i++) { const { says } = (w.describe(true), w.making.tries.notices ?? { says: '' }); if (!says) break; seen.push(says); plain(says.replace(/could|would/g, '')); w.told(); for (const k of Object.keys(w.state.known)) w.state.known[k]! -= 3 * HOUR }
    const key = what === 'dried berries' ? 'dried' : what
    assert(`saw ${key}` in w.state.known, `${what}: he noticed only ${JSON.stringify(seen)}`)
    const { got, says } = attempt(t, w, { action, things: Object.entries(has).map(([k, n]) => `${n} ${k}`), idea })
    assert.equal(got, what, `${action} "${idea}": ${says}`)
  }
})

/**
 * A builder that only reads. He knows the text of knows.ts and what the world tells him, and nothing of the rules. Which part comes, what it takes and when he has enough of it: all of it he reads.
 * What he reads that he needs is laid beside him, because the way to it is tested in other places.
 */
test('one who only reads what he knows and what the world says gets to a house with a roof', t => {
  const w = world(t), tries: string[] = []
  fresh(w, {})
  const knows = (r: RegExp) => { const m = r.exec(KNOWS_MAKING); assert(m, `${r} is not in what he knows`); return m }
  const well = () => { w.state.body = { ...w.state.body, food: 80, water: 80, warm: 80, health: 90, fear: 0, sick: 0 }; w.state.woke = w.now(); w.state.relieved = w.now() }
  const bring = (words: string, n = 1) => { const what = stuffIn(words); assert(what, `"${words}" is nothing that he can find`); for (let i = 0; i < n; i++) heap(w, { [what]: 1 }); return what }
  const act = (go: Try) => { well(); const o = attempt(t, w, go); tries.push(`${go.action} ${go.things.join(', ')} "${go.idea}": ${o.says}`); settle(t, w); well(); assert.notEqual(o.got, 'nothing', `${tries.at(-1)}\n${w.describe()}`); return o.got }
  const here = () => Object.entries(w.making.tries.have()).filter(([k]) => !stuff(k).tool).map(([k, n]) => `${n} ${k}`)
  const start = w.now()

  let [, stone, edge] = knows(/A (dark smooth stone), hit with another hard stone, can break to a (sharp edge)/); bring(stone!); bring('stone')
  assert.equal(act({ action: 'hit', things: [`1 ${stone}`, '1 stone'], idea: `a ${edge}` }), 'sharp stone')
  const [, vines] = knows(/(Vines) and rope bind well/), [, sharp, stick, axe] = knows(/A (sharp stone) bound to a short (stick) is an (axe)/); bring(vines!); bring(stick!)
  assert.equal(act({ action: 'bind', things: [sharp!, stick!, vines!], idea: `an ${axe}` }), 'stone axe')
  const [, , point] = knows(/A (stick) cut to (a point) opens the earth/); w.state.heaps = []; bring(stick!)
  assert.equal(act({ action: 'cut', things: ['1 stick'], idea: point! }), 'digging stick')

  /** Reads what the world says of his work, brings what is named until it says "enough", and does it. */
  const told = (line: string) => w.describe().split('\n').find(l => l.startsWith(line) && /is not (done|a whole)|No cover lies/.test(l)) ?? ''
  const goOn = (line: string, action: string, idea: string) => {
    for (let i = 0; i < 40; i++) {
      const says = told(line)
      if (!/You have no|a part of that/.test(says)) break
      const none = /You have no ([^.]+) here/.exec(says)?.[1], all = /(?:It takes|is missing:) ([^.]+)\./.exec(says)![1]!
      for (const kind of (none ?? all).split(/, and (?:no )?/)) bring(kind.split(/ or /)[0]!.split(', ')[0] === 'long' ? 'pole' : kind.split(/, | or /)[0]!)
    }
    if (/only the work is not done/.test(told(line))) { well(); tries.push(`go on: ${w.making.tries.goOn()}`); settle(t, w); well(); return 'work' }
    return act({ action, things: here(), idea })
  }
  knows(/Sticks that lean need a long, strong pole or log at the top/); bring('pole'); bring('stick', 3)
  assert.equal(act({ action: 'lean', things: here(), idea: 'sticks that lean on a strong pole' }), 'frame')
  for (let i = 0; i < 6 && /The row of leaning sticks is/.test(w.describe()); i++) goOn('Your shelter', 'lean', 'more leaning sticks')
  for (let i = 0; i < 6 && /Your shelter is (not done|a row)/.test(w.describe()); i++) goOn('Your shelter', 'spread', 'a thick cover on the sticks')
  const home = homesOf(w.state.built)[0]!; assert(partOf(home, 'cover')?.left === 0, w.describe()); const roofAt = (w.now() - start) / HOUR
  w.state.heaps = []

  // A house on another flat place. What it is made of comes from what he knows, and the rest from what the world says.
  knows(/A house stands on posts in dug holes, one at each corner/); knows(/Beams bound across the posts carry the roof/)
  const [x, z] = spot(-14, 4, 3); Object.assign(w.state, { x, z, heading: 0 }); bring('pole')
  assert.equal(act({ action: 'dig', things: ['1 pole'], idea: 'a post in a hole, for a house' }), 'post')
  const line = 'What you build on posts', how: [RegExp, string, string][] = [[/^posts/, 'dig', 'a post in a hole at the next corner'], [/^beams/, 'bind', 'beams across the posts'], [/^(a|the other half of the) roof/, 'lay', 'the roof on the beams']]
  for (let i = 0; i < 40; i++) {
    const missing = /Still missing: ([^.]+)\./.exec(w.describe())?.[1]; assert(missing, w.describe())
    const next = how.find(([r]) => r.test(missing))
    if (!next) break
    goOn(line, next[1], next[2]); if (!/is (only|less|half|more|almost)/.test(told(line))) w.state.heaps = []
  }
  const house = homesOf(w.state.built).find(h => h.kind === 'house')!
  assert(['left', 'right'].every(d => partOf(house, 'roof', d as Side)?.left === 0), w.describe())
  assert(exposure(w.state.built, house.x, house.z).rain < 0.5)
  t.diagnostic(`${tries.length} tries. A shelter with a cover after ${roofAt.toFixed(0)} of his hours of work, a house with a roof after ${((w.now() - start) / HOUR).toFixed(0)}`)
  assert(tries.length < 60, tries.join('\n'))
})

test('away from his begun house he hears where it stands, and no second house begins by mistake', t => {
  const w = world(t), { x, z } = w.state; fresh(w, { pole: 1 }); stands(w, 'one post'); done(w); const was = w.state.built.length
  const free = Array.from({ length: 24 }, (_, i): [number, number] => [x + 18 * Math.sin(i), z + 18 * Math.cos(i)]).find(p => typeof siteFor('house', w.state.built, { x: p[0], z: p[1], heading: 0 }, []) !== 'string')!
  Object.assign(w.state, { x: free[0], z: free[1], heading: 0, activity: { kind: 'idle' } }); w.state.heaps = []; w.state.carry = { pole: { n: 1, old: 0, wet: 0 }, stick: { n: 1, old: 0, wet: 0 } }
  const dig = (idea: string) => { w.state.activity = { kind: 'idle' }; return w.making.tries.attempt({ action: 'dig', things: ['1 pole'], on: 'ground', idea }) }
  const says = dig('a post hole for the back left corner of my house'); assert.match(says, /This is not where your house stands\. The post that you set stands .+\./); assert.equal(w.state.built.length, was); plain(says)
  w.state.activity = { kind: 'idle' }; assert.match(w.making.tries.goOn('left half of the roof'), /beside you\. The post that you set stands/)
  assert.match(dig('a post for a new house'), /^You began the post/); assert.equal(w.state.built.length, was + 1)
})

test('sticks lie across the beams before the reeds come, and nothing of it is lost', t => {
  const w = world(t); fresh(w, { stick: 7 }); stands(w, 'beams')
  const { got, says } = attempt(t, w, { action: 'lean', things: ['7 sticks'], idea: 'sticks across the beams for the left half of the roof' })
  assert.equal(got, 'roof'); assert.match(says, /lie across the beams now, and they stay there\. You see the sky between the wood, .+ There are no reeds/); plain(says); settle(t, w)
  const roof = () => w.state.built.find(b => b.what === 'roof')!; assert.equal(roof().side, 'left'); assert.equal(roof().left, roof().work)
  heap(w, { reed: 11 }); assert.match(attempt(t, w, { action: 'spread', things: ['11 reeds'], on: 'the beams', idea: 'reeds over the left half of the roof' }).says, /^You began the left half of the roof/); done(w); assert.equal(roof().left, 0)
})

test('fire on dry grass that still grows: he sees that he has not taken it', t => {
  const w = world(t), at = SOURCES.find(o => o.what === 'grass')!.at; w.state.x = at[0] + 0.6; w.state.z = at[1]
  heap(w, { stick: 2 })
  const says = w.making.tries.attempt({ action: 'rub', things: ['2 sticks'], on: 'dry long grass', idea: 'a spark to start a fire' })
  assert.match(says, /There is nothing fine that catches it\. .* within reach, and you have not taken/)
})

test('wood on a fire under his cover: he hears how close the flames are before they take it, and then that no cover is there', t => {
  const w = world(t), s = w.state, h = shelter(w), f = fire(w); Object.assign(s, { x: h.x, z: h.z, heading: 0 }); s.fires = [{ ...f, x: h.x, z: h.z + 0.3 }]; heap(w, { stick: 6 })
  const feed = (what = '2 sticks') => w.making.tries.attempt({ action: 'burn', things: [what], on: 'fire' }), cover = () => w.state.built.some(b => b.what === 'cover'), CLOSE = /went into the fire\. It grows\. The flames are close under the leaves of your roof\./
  assert.match(feed(), CLOSE); assert(cover(), 'he hears it while the cover is whole'); assert.equal(s.activity.kind, 'try')
  settle(t, w); assert(!cover()); assert.match(w.state.news.join(' '), /The whole cover burned in a moment/)
  const [says] = begun(w.state, w.now()); plain(says!); assert.match(says!, /^Your shelter is a row of leaning sticks, and rain and wind come through\. No cover lies on them\./); assert.doesNotMatch(says!, /yet|not done/); assert.match(coverSays(homesOf(w.state.built)[0]!), /^No cover lies on the sticks, and/)
  const again = feed(); assert.match(again, /went into the fire/); assert.doesNotMatch(again, /your roof/, 'no roof is over it any more')
})

test('a small thing that flares up under the cover gives the same sight first', t => {
  const w = world(t), h = shelter(w), f = fire(w); Object.assign(w.state, { x: h.x, z: h.z, heading: 0 }); w.state.fires = [{ ...f, x: h.x, z: h.z + 0.3 }]; heap(w, { grass: 1 })
  assert.match(w.making.tries.attempt({ action: 'burn', things: ['1 long grass'], on: 'fire' }), /as before\. The flames are close under the leaves of your roof\.$/)
  settle(t, w); assert(!w.state.built.some(b => b.what === 'cover'))
})
