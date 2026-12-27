/** Round wood, wheels, a cart and a sled of "cart": each step from a log that rolls to a load at home, what the ground does to it, and that nothing on it is ever lost. */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { fire, heap, house, LAND, settle, shelter, spot } from './home.ts'
import type { Carts } from '../src/server/cart.ts'
import { toolsFor } from '../src/server/mind-tools.ts'
import type { Being, Pets } from '../src/server/pets.ts'
import { isFact } from '../src/server/said.ts'
import type { Try } from '../src/server/trying.ts'
import { World } from '../src/server/world.ts'
import { HAULS, HIS_PULL, HORSE_AT, onWhat, pullOf, trailing, tripAt } from '../src/shared/cart.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import type { Have } from '../src/shared/craft.ts'
import { setGrow, type Grow } from '../src/shared/grow.ts'
import { height as ground, land, WATER, wideGrid, type Pt } from '../src/shared/land.ts'
import { homesOf, walkable, type Built } from '../src/shared/made.ts'
import { partsIn } from '../src/shared/own.ts'
import { rainAt } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import { poseAt } from '../src/shared/state.ts'
import * as THREE from 'three'
import { readAnimal } from '../src/web/animals.ts'
import { ringOn } from '../src/web/cart.ts'
import { Gait } from '../src/web/gait.ts'

const DRY = (() => { let t = Date.UTC(2027, 3, 1) + 9 * HOUR; while ([0, 1, 2, 3, 4, 5, 6].some(h => rainAt(t + h * HOUR, { born: t }))) t += DAY; return t })()
const AT = spot(12, 1, 2.2), ON: Grow[] = ['drive', 'needs', 'pace', 'sense', 'pets', 'trails', 'cart']
const dirNew = () => mkdtempSync(join(tmpdir(), 'ai-cart-'))
function world(t: TestContext, grow = ON, dir = dirNew()) {
  t.mock.method(process, 'threadCpuUsage', () => ({ user: 0, system: 0 })) // a way is found at once, also when this computer is busy
  setGrow(grow); t.mock.timers.reset(); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: DRY })
  const w = new World(dir); t.after(() => { w.stop(); setGrow([]) })
  Object.assign(w.state, { seen: allSeen(), born: DRY, woke: DRY, x: AT[0], z: AT[1], heading: 0.3 }); well(w)
  return w
}
const well = (w: World) => { w.state.body = { ...w.state.body, food: 80, water: 90, warm: 90, health: 95, wet: 0 } }
/** The world goes on to this moment. */
const live = (w: World) => w.watch(!w.state.watched)
const part = (w: World) => w.grown.part<Carts>('cart')!, own = (w: World, haul: Built['haul']) => w.state.built.find(b => b.haul === haul)!
/** What reaches him: no software word, no advice, and numbers only where he counts things. */
const fact = (says: string) => { assert.doesNotMatch(says, /undefined|NaN|~|\b(you could|you should|try to|need to|must|unknown|object|item|metres?|wheelbase)\b/i, says); return says }
function does(t: TestContext, w: World, action: string, things: string[], more: Partial<Try> = {}) { well(w); const says = fact(w.making.tries.attempt({ action, things, ...more } as Try)); settle(t, w); return says }
/** All stuff that there is, in his paws, on the ground, on things and in them. */
function all(w: World): Have { const out: Have = {}; for (const g of [w.state.carry, ...w.state.heaps.map(h => h.has)]) for (const [k, b] of Object.entries(g)) out[k] = (out[k] ?? 0) + b.n; for (const b of w.state.built) if (b.what === 'own') for (const [k, n] of Object.entries(partsIn(b))) out[k] = (out[k] ?? 0) + n; return out }
const off = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)
/** A cart, a sled or an axle that stands there, with him before it. */
function put(w: World, haul: 'cart' | 'sled' | 'axle' = 'cart', load: Have = {}, name: string = haul): Built {
  const id = part(w) ? w.grown.matters!.kindOf({ is: 'round slice of a log', one: 'round wood slice', many: 'round wood slices', kg: 1.6, stiff: 0.9, shape: 'ring', depth: 1, of: ['log'] } as never, w.now())! : '', s = w.state
  const parts: Have = haul === 'sled' ? { pole: 4, stick: 3, vine: 2 } : haul === 'axle' ? { [id]: 2, pole: 1 } : { [id]: 2, pole: 5, vine: 2 }, h = HAULS[haul].him
  const b: Built = { id: `b${++s.made}`, what: 'own', name, x: s.x - Math.sin(s.heading) * h, z: s.z - Math.cos(s.heading) * h, turn: s.heading, craft: 0.7, at: w.now(), left: 0, wear: 0, work: 1, how: 'tie', haul, mix: { body: { of: 'pole', n: 9, has: 9, need: 9, fit: 0.75, parts } } }
  s.built = [...s.built, b]
  if (Object.keys(load).length) s.heaps = [...s.heaps, { id: `h${++s.made}`, x: b.x, z: b.z, in: b.id, has: Object.fromEntries(Object.entries(load).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) }]
  w.changed()
  return b
}
const facts = (w: World) => part(w).tell(w.state, w.now()).map(f => f.text)

test('the whole way, from a log that rolls to a cart with logs at home, and each next step is there to see', t => {
  const w = world(t); shelter(w); heap(w, { log: 6 })
  assert.deepEqual(facts(w), ['The log is round. It moves a little under your foot.'])
  assert.match(does(t, w, 'push', ['log']), /^The log turns over|rolls/); assert.match(facts(w).join(), /One log lies across the others/)
  assert.match(does(t, w, 'push', ['3 logs'], { on: 'the other logs', idea: 'to see if they move' }), /The logs turn, and all of it goes forwards/); assert.equal(all(w).log, 6)
  assert.match(facts(w).join(), /cut end of the log is flat and round/)
  assert.match(does(t, w, 'cut', ['1 log'], { idea: 'a round slice of it' }), /Nothing that you hold goes into the log/)
  heap(w, { 'stone axe': 1, pole: 6, vine: 4 })
  assert.match(does(t, w, 'cut', ['1 log', 'stone axe'], { idea: 'a round slice from its end' }), /two round slices/)
  assert.match(facts(w).join(), /rolls a little way on its edge when you touch it/)
  assert.match(does(t, w, 'push', ['1 pole', '2 slices'], { idea: 'the pole through the middle of both' }), /stand up by themselves/); assert(own(w, 'axle')); assert.match(facts(w).join(), /two (wheels|round slices) stand up/)
  const { id } = own(w, 'axle')
  assert.match(does(t, w, 'tie', ['4 poles', '2 vines'], { on: 'the axle', idea: 'a frame over the wheels to carry logs' }), /all of it rolls after you/); assert.equal(own(w, 'cart').id, id); assert(!own(w, 'axle'))
  assert.match(facts(w).join(), /stands empty beside the logs/)
  assert.match(does(t, w, 'load', ['5 logs'], { on: 'the cart' }), /On it lie 5 logs now/)
  assert.match(does(t, w, 'pull', ['cart'], { on: 'home' }), /^You lay 3 sticks from your paws on the frame on wheels. You walked to the .*(The frame on wheels rolls behind you|You hold the shafts)/)
  assert(off(own(w, 'cart'), w.state) < 1.6); assert.equal(w.state.heaps.find(h => h.in === id)!.has.log!.n, 5); assert(off(w.state, { x: AT[0], z: AT[1] }) > 3)
  const h = w.state.heaps.find(h => h.in === id)!; assert.deepEqual([h.x, h.z], [own(w, 'cart').x, own(w, 'cart').z])
  assert.match(does(t, w, 'unload', ['cart']), /You take 5 logs.* off the frame on wheels/); assert(!w.state.heaps.some(h => h.in === id && h.has.log)); assert.equal(all(w).log, 5)
})
test('the words of a small model reach each step', t => {
  const w = world(t), id = (() => { put(w, 'axle'); return w.grown.matters!.matter.byIs('round slice of a log')!.id })(), [X, Z] = [w.state.x, w.state.z], axle = own(w, 'axle')
  const each = (has: Have, built: Built[], tries: [RegExp, string, string[], Partial<Try>?][]) => { for (const [ok, action, things, more = {}] of tries) { part(w).let(); Object.assign(w.state, { x: X, z: Z, heading: 0.3, activity: { kind: 'idle' }, carry: {}, heaps: [], built: built.map(b => ({ ...b })) }); if (Object.keys(has).length) heap(w, has); w.changed(); assert.match(does(t, w, action, things, more), ok, `${action} ${things} ${JSON.stringify(more)}`) } }
  const slices = /two round slices/, rolls = /You make a hole in the middle/, cart = /all of it rolls after you/
  each({ log: 2, 'stone axe': 1 }, [], [[slices, 'cut', ['log'], { idea: 'make a wheel' }], [slices, 'use', ['stone axe', 'log'], { idea: 'a round disc that rolls' }], [slices, 'cut', ['1 log', 'stone axe'], { idea: 'cut the log into round slices like the wheel of the old cart' }], [slices, 'make', ['log'], { idea: 'two wheels' }], [slices, 'chop', ['log'], { idea: 'a slice off the end' }], [slices, 'saw', ['log', 'axe'], { idea: 'wheels' }]])
  each({ [id]: 2, pole: 6, vine: 4, 'sharp stone': 1 }, [], [[rolls, 'tie', ['2 wheels', '1 pole'], { idea: 'an axle' }], [rolls, 'use', ['2 round slices of wood', '1 pole'], { idea: 'join the wheels so that they roll together' }], [cart, 'tie', ['2 wheels', '5 poles', '2 vines'], { idea: 'a cart to carry logs' }], [/one end of the pole/, 'tie', ['1 wheel', '1 pole'], { idea: 'a wheel on a stick' }], [/rolls some steps by itself/, 'roll', ['1 wheel']]])
  each({ pole: 6, vine: 3, stick: 6 }, [axle], [[cart, 'tie', ['4 poles', '2 vines'], { on: 'axle', idea: 'a frame on top of the wheels' }], [cart, 'stack', ['3 poles', '4 sticks'], { on: 'axle', idea: 'a floor for the cart' }], [/rolls behind you/, 'push', ['axle']], [/tips over/, 'tie', ['sticks', 'vine'], { on: 'axle', idea: 'a cart' }]])
  each({ pole: 6 }, [axle], [[/slide down, because nothing binds/, 'stack', ['4 poles'], { on: 'axle', idea: 'a cart' }]])
  w.state.built = []; Object.assign(w.state, { x: X, z: Z }); put(w); const c = own(w, 'cart'), on = /on the cart/, goes = /The cart rolls behind you/
  each({ log: 5, stone: 2 }, [c], [[on, 'load', ['logs']], [on, 'load', ['cart'], { idea: 'with logs' }], [on, 'stack', ['3 logs'], { on: 'the cart' }], [on, 'put', ['logs', 'stones'], { on: 'cart' }], [on, 'tie', ['3 logs'], { on: 'cart', idea: 'load them' }], [goes, 'pull', ['cart']], [goes, 'push', ['cart'], { on: 'the lake' }], [goes, 'drag', ['the wagon'], { idea: 'to the lake' }], [goes, 'use', ['cart'], { idea: 'bring the wood to the lake' }], [/You lay 3 logs on the cart. .*rolls behind you/, 'pull', ['cart', '3 logs']], [/Nothing lies on/, 'unload', ['cart']]])
})
/** Acts of before, some with a word that "cart" has too. */
const BEFORE: [string, string[], Partial<Try>?][] = [
  ['push', ['stick'], { on: 'ground' }], ['push', ['2 sticks'], { on: 'fire' }], ['push', ['pole'], { on: 'earth', idea: 'to make a hole' }], ['push', ['stone'], { idea: 'to the fire' }], ['push', ['stone'], {}], ['push', ['clay'], { idea: 'a bowl' }], ['push', ['sticks'], { on: 'shelter' }],
  ['pull', ['vine'], {}], ['pull', ['vines'], { idea: 'to make a rope' }], ['pull', ['bark'], { on: 'log' }], ['pull', ['grass'], {}], ['pull', ['roots'], { idea: 'eat' }], ['pull', ['branch'], { on: 'tree' }],
  ['roll', ['stone'], {}], ['roll', ['clay'], { idea: 'a ball' }], ['roll', ['log'], {}], ['roll', ['log'], { on: 'fire' }], ['roll', ['log'], { idea: 'to the fire to burn it' }], ['roll', ['grass'], { idea: 'a rope' }], ['roll', ['leaves', 'grass'], { idea: 'a bed' }], ['roll', ['log'], { idea: 'a seat by the fire' }], ['roll', ['stick'], { idea: 'a fire' }],
  ['drag', ['log'], {}], ['drag', ['log'], { on: 'fire' }], ['drag', ['stick'], { on: 'ground', idea: 'draw a line' }], ['drag', ['log'], { on: 'shelter' }],
  ['load', ['fire'], {}], ['load', ['sticks'], { on: 'fire' }], ['load', ['fish'], { on: 'fire', idea: 'cook' }],
  ['stack', ['logs'], { idea: 'a pile' }], ['stack', ['3 logs'], { idea: 'a wall' }], ['stack', ['2 logs'], { idea: 'a bench' }], ['tie', ['2 logs', '1 vine'], { idea: 'a bench' }], ['tie', ['4 logs', '3 vines'], { idea: 'a raft' }], ['tie', ['3 poles', '2 vines'], { idea: 'a frame for a shelter' }], ['tie', ['5 poles', '5 ferns', '2 vines'], { idea: 'a bed' }], ['lean', ['10 sticks', '1 pole'], { idea: 'a shelter' }],
  ['cut', ['log', 'stone axe'], { idea: 'boards' }], ['cut', ['log', 'stone axe'], { idea: 'a round bowl' }], ['cut', ['log', 'stone axe'], { idea: 'flat pieces' }], ['cut', ['log'], { idea: 'pieces for the fire' }], ['cut', ['log', 'stone axe'], { idea: 'a round table' }], ['cut', ['stick', 'stone axe'], { idea: 'a round peg' }], ['cut', ['fish', 'sharp stone'], { idea: 'slices' }], ['cut', ['roots', 'sharp stone'], { idea: 'thin slices to dry' }], ['cut', ['bark', 'sharp stone'], { idea: 'a round piece' }], ['cut', ['pole', 'stone axe'], { idea: 'two pieces' }],
  ['burn', ['log'], { on: 'fire' }], ['hit', ['nuts', 'stone'], { idea: 'crack them' }], ['hit', ['log', 'stone'], {}], ['hit', ['nuts', 'stone'], { on: 'log', idea: 'crack the nuts open' }], ['put', ['fish'], { on: 'log' }], ['rub', ['stick'], { on: 'log', idea: 'a fire' }], ['use', ['log'], { idea: 'sit on it' }], ['move', ['stones'], { on: 'fire' }], ['push', ['logs'], { on: 'fire', idea: 'keep it burning' }], ['press', ['berries'], { on: 'log' }], ['spread', ['fish'], { on: 'log', idea: 'dry it' }], ['lay', ['stones'], { idea: 'a ring round the fire' }], ['put', ['sticks'], { on: 'fire' }], ['tie', ['vine', 'stick', 'sharp stone'], { idea: 'a stone axe' }], ['tie', ['1 vine', '2 sticks'], { idea: 'a wheel of sticks' }], ['weave', ['8 reeds'], { idea: 'a basket' }], ['weave', ['6 vines'], { idea: 'a round mat' }], ['clear', ['ground'], {}], ['drop', ['stones'], {}], ['set', ['stone'], { idea: 'a marker' }], ['move', ['log'], { idea: 'sit on it' }], ['take', ['log'], { on: 'fire' }], ['throw', ['stone'], { on: 'log' }], ['turn', ['stone'], {}], ['kick', ['stone'], {}], ['shake', ['pole'], {}], ['make', ['sticks'], { idea: 'a fire' }], ['build', ['3 logs', '2 vines'], { idea: 'a raft' }], ['repair', ['shelter'], { }], ['fix', ['stone axe'], {}], ['bind', ['2 sticks', '1 vine'], {}], ['hang', ['fish'], { on: 'pole' }], ['dig', ['pole'], { idea: 'a hole' }], ['bring', ['stone'], { on: 'shelter' }], ['take', ['sticks'], {}], ['empty', ['basket'], {}], ['hold', ['stone'], {}], ['lift', ['log'], {}], ['draw', ['charcoal'], { on: 'bark', idea: 'a cart' }], ['use', ['stone axe'], { on: 'log', idea: 'cut it' }],
  // on logs, on a tray and a net of his, and round pieces that are no wheels
  ['push', ['log'], { idea: 'into the fire' }], ['roll', ['stone'], { idea: 'roll it away' }], ['lay', ['pole'], { on: 'the logs', idea: 'a bridge to move over' }], ['push', ['grass'], { on: 'logs', idea: 'fill the holes' }], ['push', ['clay'], { on: 'the logs', idea: 'close the gaps, push it in' }], ['roll', ['log'], { on: 'the other logs', idea: 'a pile' }], ['put', ['log'], { on: 'logs', idea: 'to move them out of the rain' }],
  ['cut', ['log', 'stone axe'], { idea: 'round pieces for the fire' }], ['cut', ['log', 'stone axe'], { idea: 'rounds to sit on' }], ['cut', ['meat'], { on: 'log', idea: 'slice' }], ['pull', ['net'], { on: 'water' }], ['push', ['stick'], { on: 'tray' }], ['empty', ['tray'], {}], ['push', ['berries'], { on: 'tray', idea: 'to one side' }], ['roll', ['clay'], { on: 'tray', idea: 'a ball' }], ['move', ['stones'], { on: 'tray' }], ['roll', ['leaves'], { on: 'net' }], ['put', ['fish'], { on: 'the net' }], ['pull', ['tray'], { idea: 'to the fire' }], ['take', ['fish'], { where: 'out of the net' }],
  ['throw', ['stone'], { on: 'the magpie on the cart', idea: 'chase it off the cart' }], ['pull', ['roots'], { on: 'ground beside the cart' }], ['load', ['basket'], { idea: 'with nuts' }], ['put', ['stones'], { on: 'the ground beside the cart' }],
]
for (const cart of [false, true]) test(`what he did before beside a log${cart ? ' and a cart' : ''} has the answer of before`, t => {
  const out = [false, true].map(on => BEFORE.map(([action, things, more = {}]) => {
    const w = world(t, ['drive', 'needs', 'pace', 'sense', 'matter', 'laws', 'trails', ...(on ? ['cart' as const] : [])]), s = w.state; s.made = 100; s.body = { ...s.body, food: 60 }
    const id = w.grown.matters!.kindOf({ is: 'round slice of a log', one: 'round wood slice', many: 'round wood slices', kg: 1.6, stiff: 0.9, shape: 'ring', depth: 1, of: ['log'] } as never, DRY)!
    heap(w, { log: 5, stone: 8, 'stone axe': 1, 'sharp stone': 1, pole: 5, stick: 14, vine: 6, fern: 6, grass: 6, clay: 4, bark: 3, fish: 2, roots: 4, nuts: 5, berries: 5, reed: 8, leaves: 6, charcoal: 1, basket: 1 }); fire(w)
    const mine = (id: string, name: string, parts: Have): Built => ({ id, what: 'own', name, x: s.x + 1, z: s.z + 0.4, turn: 0, craft: 0.7, at: DRY, left: 0, wear: 0, work: 1, how: 'tie', mix: { body: { of: 'vine', n: 8, has: 8, need: 8, fit: 0.75, parts } } }), own_ = [mine('b97', 'net', { vine: 6, rope: 2 }), mine('b98', 'tray', { stick: 5, vine: 2, grass: 1 })]; s.built = own_
    if (cart) s.built = [...own_, { id: 'b99', what: 'own', name: 'cart', x: s.x - 1.6, z: s.z - 1, turn: 0, craft: 0.7, at: DRY, left: 0, wear: 0.2, work: 1, how: 'tie', haul: 'cart', mix: { body: { of: 'pole', n: 9, has: 9, need: 9, fit: 0.7, parts: { [id]: 2, pole: 5, vine: 2 } } } }]
    const says = w.making.tries.attempt({ action, things, ...more } as Try); w.stop(); return says
  }))
  // His paws know "pull" and "load" now, so there the old answer that they do not is the one that must be gone.
  const denies = /^Your paws do not know how to "(pull|drag|haul|load|unload)"/, drags = (b: Try['action'], things: string[]) => /^(pull|drag|haul)$/.test(b) && /^(\d+ )?logs?$/.test(things.join()), known = (says: string) => says.replace(/, (?=press, rub)/, ', ').replace(/( and|,) plant(, stroke)?, push, pull and load\.$/, ' and plant.')
  BEFORE.forEach((b, i) => (denies.test(out[0]![i]!) ? assert.doesNotMatch(out[1]![i]!, /do not know/, JSON.stringify(b)) : drags(b[0], b[1]) ? assert.match(out[1]![i]!, /digs into the ground/) : assert.equal(known(out[1]![i]!), out[0]![i], JSON.stringify(b))))
})

test('natural words lead on from what he sees, and nobody says wheel to him before he does', t => {
  const w = world(t), id = (() => { put(w, 'axle', {}, 'pole with two round slices'); return w.grown.matters!.matter.byIs('round slice of a log')!.id })(), [X, Z] = [w.state.x, w.state.z], axle = own(w, 'axle'), said: string[] = []
  const each = (has: Have, built: Built[], tries: [RegExp, string, string[], Partial<Try>?][]) => { for (const [ok, action, things, more = {}] of tries) { part(w).let(); Object.assign(w.state, { x: X, z: Z, heading: 0.3, activity: { kind: 'idle' }, carry: {}, heaps: [], built: built.map(b => ({ ...b })) }); heap(w, has); w.changed(); said.push(...facts(w)); const says = does(t, w, action, things, more); assert.match(says, ok, `${action} ${things} ${JSON.stringify(more)}`); said.push(says) } }
  each({ log: 6 }, [], [[/The log turns over|rolls/, 'push', ['log'], { on: 'the other log' }], [/One end of the log comes up/, 'pull', ['log'], { on: 'home' }], [/The logs turn, and all of it goes/, 'put', ['2 logs'], { idea: 'under the other logs to roll them' }], [/The logs turn, and all of it goes/, 'roll', ['log'], { on: 'the other logs', idea: 'see how far it goes' }]])
  each({ log: 3, 'stone axe': 1 }, [], [[/two round slices/, 'cut', ['log'], { idea: 'cut the end off' }], [/two round slices/, 'cut', ['log', 'stone axe'], { idea: 'something that rolls' }], [/two round slices/, 'cut', ['log', 'stone axe'], { on: 'across', idea: 'cut it across, not along' }], [/boards/, 'cut', ['log', 'stone axe'], { idea: 'a board across the stream' }]])
  each({ [id]: 2, pole: 6, vine: 4, 'sharp stone': 1 }, [], [[/until light comes through/, 'cut', ['slice', 'sharp stone'], { idea: 'a hole in the middle' }], [/stand up by themselves/, 'press', ['1 pole'], { on: '2 slices', idea: 'push the pole through both' }], [/stand up by themselves/, 'put', ['round wood slices'], { on: 'the ends of the pole' }]])
  each({ pole: 6, vine: 3, log: 2 }, [axle], [[/slides down on one side/, 'put', ['log'], { on: 'the pole with two round slices' }], [/slide down, because nothing binds/, 'lay', ['4 poles'], { on: 'the pole with two round slices' }], [/too little to lie still/, 'tie', ['3 poles', '2 vines'], { on: 'the pole with two round slices' }], [/all of it rolls after you.*"frame on round slices"/, 'tie', ['4 poles', '2 vines'], { on: 'the pole with two round slices' }]])
  assert(said.length > 12); for (const o of said) assert.doesNotMatch(o, /wheel|axle|\bcart\b/i, o)
  Object.assign(w.state, { x: X, z: Z, heaps: [], built: [{ ...axle }] }); heap(w, { pole: 3, vine: 2 }); assert.match(does(t, w, 'tie', ['3 poles', '2 vines'], { on: 'the pole with two round slices', idea: 'a frame over the wheels' }), /lie still on two wheels/, 'it is his word now')
})
test('what he holds goes on the cart only when it stands beside him, and he hears it', t => {
  const w = world(t); put(w); w.state.carry = { berries: { n: 3, old: 0, wet: 0 } }; assert.match(does(t, w, 'pull', ['cart'], { on: 'the lake' }), /^You lay 3 handfuls of berries from your paws on the cart\. You walked/); assert.match(does(t, w, 'take', ['berries'], { on: 'the cart' }), /You have 3 handfuls of berries/)
  part(w).let(); const c = own(w, 'cart'); w.state.built = w.state.built.map(b => (b.id === c.id ? { ...b, x: b.x + 9 } : b)); w.changed(); does(t, w, 'pull', ['cart']); assert.equal(w.state.heaps.some(h => h.in === c.id), false, 'not over nine metres'); assert.equal(all(w).berries, 3)
})

// ---- what the ground does

const G = { path: 0, wood: false, soft: false, snow: 0, wet: 0 }
test('weight, slope and ground say how hard it is: wheels love a worn path and hate snow, and a sled the other way round', () => {
  const kg = 36, at = (as: 'cart' | 'sled' | 'bare', more: Partial<typeof G> = {}, slope = 0, w = kg) => pullOf(as, w, { ...G, ...more }, slope)
  assert(at('cart', { path: 0.7 }) < at('cart', { path: 0.4 }) && at('cart', { path: 0.4 }) < at('cart') && at('cart') < at('cart', { wood: true }) && at('cart', { wood: true }) < at('cart', { soft: true }))
  assert(at('sled') > 2 * at('cart') && at('sled', { snow: 1 }) < at('cart', { snow: 1 }) / 3)
  assert(at('cart', {}, 0.1) > at('cart') && at('cart', {}, -0.1) < at('cart') && at('cart', {}, 0, 60) > at('cart'))
  assert(at('cart', { path: 0.7 }) < HIS_PULL && at('cart', { snow: 1 }, 0.03) > HIS_PULL && at('cart', {}, 0.5) > HIS_PULL && at('bare') > HIS_PULL)
  assert.equal(onWhat({ ...G, wood: true, wet: 0.8 }), 'mud'); assert.equal(onWhat({ ...G, wet: 0.8 }), 'grass'); assert.equal(onWhat({ ...G, path: 0.5, wet: 0.8 }), 'mud')
})
test('it follows on a stiff shaft: always so far behind him, and turned to him', () => {
  const path: Pt[] = [[0, 1.46], [0, 4], [3, 6], [3, 9]]
  for (const w of [0, 0.5, 2, 4, 6, 8]) { const p = trailing(path, w, { x: 0, z: 0, turn: 0 }, 1.46), q = trailing(path, w, { x: 0, z: 0, turn: 0 }, 1.46); assert.deepEqual(p, q); assert(p.roll <= w + 0.01) }
  const end = trailing(path, 99, { x: 0, z: 0, turn: 0 }, 1.46); assert(Math.abs(Math.hypot(end.x - 3, end.z - 9) - 1.46) < 0.02); assert(Math.abs(end.turn) < 0.2); assert(end.roll > 6)
})
test('a wide thing needs a wide way, also at the sides of the pieces of the land', () => {
  const g = land(), wide = wideGrid(g, 2); assert.equal(wideGrid(g, 2), wide)
  let free = 0, no = 0
  for (let x = LAND.at[0] - 30; x < LAND.at[0] + 30; x += 0.5) for (let z = LAND.at[1] - 30; z < LAND.at[1] + 30; z += 0.5) { if (wide.blocked(x, z)) { if (!g.blocked(x, z)) no++; continue } free++; for (const [a, b] of [[0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]] as const) assert(!g.blocked(x + a * 0.55, z + b * 0.55), `${x} ${z}`) }
  assert(free > 3000 && no > 100, `${free} ${no}`)
})
test('in snow the wheels stop and the sled goes, and he hears why', t => {
  const w = world(t), c = put(w, 'cart', { log: 6 })
  // 41 days of his year later: winter
  w.state.born = DRY - 43 * DAY; w.state.away = 0
  const cart = does(t, w, 'pull', ['cart']); assert.match(cart, /The round slices go deep into the snow. The cart (does not move|stands still)/); assert.equal(all(w).log, 6)
  part(w).let(); w.state.built = w.state.built.filter(b => b !== own(w, 'cart') && b.id !== c.id); Object.assign(w.state, { x: AT[0], z: AT[1], heading: 0.3, heaps: [] })
  put(w, 'sled', { log: 3 }); assert.match(does(t, w, 'pull', ['sled']), /The sled slides behind you, and on the snow it goes easily/)
})
test('too narrow: the cart stands outside, he learns why, and no part of it is in a wall', t => {
  for (const build of [shelter, house]) {
    const w = world(t); build(w); put(w, 'cart', { log: 2 })
    const says = does(t, w, 'pull', ['cart'], { on: 'home' }), s = w.state, c = own(w, 'cart'), others = walkable(s.built.filter(b => !b.haul))
    const home = homesOf(s.built)[0]!; if (home.kind === 'house') assert.match(`${says} ${s.news.join(' ')}`, /The opening of the house is too narrow for the cart. It stands outside/)
    assert(!others.blocked(c.x, c.z) && !others.blocked(s.x, s.z)); w.stop()
  }
})
test('too heavy and too deep: it does not move, it says why, and the load is as it was', t => {
  const w = world(t); put(w, 'cart', { stone: 60, log: 20 }); const had = all(w), at = { ...own(w, 'cart') }
  assert.match(does(t, w, 'pull', ['cart']), /too heavy for you there|against the roots/); assert.deepEqual([own(w, 'cart').x, own(w, 'cart').z], [at.x, at.z]); assert.deepEqual(all(w), had)
  part(w).let(); const b = own(w, 'cart'), x = b.x, z = b.z; Object.assign(w.state, { heaps: [], activity: { kind: 'idle' } })
  const path: Pt[] = [[w.state.x, w.state.z]]; let deep: Pt | undefined; for (let r = 5; r < 60 && !deep; r += 1) for (let k = 0; k < 24 && !deep; k++) { const p: Pt = [x + Math.sin(k / 4) * r, z + Math.cos(k / 4) * r]; if (ground(...p) < WATER - 0.5) deep = p }
  part(w).lift('cart'); part(w).sets(); const way = part(w).draws([path[0]!, deep!], deep!, w.now(), 1, false)!; assert.match(way.says, /The water is too deep there/); assert(ground(...way.path.at(-1)!) > WATER - 0.6)
})

// ---- nothing is lost

test('the window finds the cart where the world puts it, at each moment of the way', t => {
  const w = world(t); put(w, 'cart', { log: 2 }); assert.match(w.making.tries.attempt({ action: 'pull', things: ['cart'], on: 'the lake' }), /rolls behind you/)
  const a = w.state.activity; assert(a.kind === 'walk'); const from = own(w, 'cart'), pull = part(w).shows().pull!, trip = pull.trip!; assert.deepEqual([pull.id, trip.start], [from.id, a.start])
  let last: { x: number; z: number } = from, wheel = 0
  for (let ms = 0; ms < 900_000; ms += 500) { const at = tripAt({ ...trip, path: a.path, from }, poseAt(w.state, a.start + ms).walked); assert(off(at, last) < 0.8 && at.roll >= wheel - 1e-9, 'no jump, and the wheels do not turn back'); last = at; wheel = at.roll }
  settle(t, w); assert(wheel > 3 && off(own(w, 'cart'), last) < 0.05, `${off(own(w, 'cart'), last)} ${wheel}`)
})

test('a computer that is busy: he looks round for the way first, and then the cart comes along', t => {
  const w = world(t), c = put(w, 'cart', { log: 2 }), from = { ...own(w, 'cart') }; let user = 0; t.mock.method(process, 'threadCpuUsage', () => ({ user: (user += 35_000), system: 0 }))
  assert.match(w.making.tries.attempt({ action: 'pull', things: ['cart'], on: 'the lake' }), /You hold the shafts of the cart/); settle(t, w)
  assert.equal(own(w, 'cart').id, c.id); assert(off(own(w, 'cart'), from) > 3 && off(own(w, 'cart'), w.state) < 1.6)
})

test('in the middle of a walk the program stops: everything is there once, and he goes on with it', t => {
  const dir = dirNew(), w = world(t, ON, dir); put(w, 'cart', { log: 5, nuts: 7 }); const had = all(w), from = { ...own(w, 'cart') }
  assert.match(w.making.tries.attempt({ action: 'pull', things: ['cart'], on: 'the lake' }), /rolls behind you/); assert.equal(w.state.activity.kind, 'walk')
  t.mock.timers.tick(9000); live(w); assert(poseAt(w.state, w.now()).walked > 2); w.save(); w.stop()
  const again = new World(dir); t.after(() => again.stop()); assert.deepEqual(all(again), had); assert.equal(own(again, 'cart').x, from.x)
  settle(t, again); assert(off(own(again, 'cart'), again.state) < 1.6, 'it came along'); assert(off(own(again, 'cart'), from) > 3); assert.deepEqual(all(again), had); assert.match(part(again).holds!, /shafts of the cart/)
})
test('the switch goes off in the middle and comes on again: the cart stands there with its load, he can take from it, and it is a cart again', t => {
  const dir = dirNew(), w = world(t, ON, dir); put(w, 'cart', { log: 5 }); const had = all(w), id = own(w, 'cart').id
  w.making.tries.attempt({ action: 'pull', things: ['cart'], on: 'the lake' }); t.mock.timers.tick(6000); live(w); w.save(); w.stop()
  setGrow(ON.filter(g => g !== 'cart')); const no = new World(dir); settle(t, no); assert.deepEqual(all(no), had)
  const b = no.state.built.find(b => b.id === id)!; Object.assign(no.state, { x: b.x + 1.2, z: b.z, activity: { kind: 'idle' } }); assert.match(no.making.tries.gather('log', 1), /1 log/); settle(t, no); assert.equal(all(no).log, 5); no.save(); no.stop()
  setGrow(ON); const on = new World(dir); t.after(() => on.stop()); live(on); assert.equal(own(on, 'cart').id, id); Object.assign(on.state, { carry: {} }); assert.match(does(t, on, 'pull', ['cart']), /rolls behind you/)
})
test('a broken file of this part changes nothing of his things', t => {
  const dir = dirNew(), w = world(t, ON, dir); put(w, 'cart', { log: 2 }); const had = all(w); does(t, w, 'pull', ['cart']); w.save(); w.stop()
  for (const text of ['{', '[]', '{"pull":5,"trip":{"path":3},"tied":7}', '{"pull":"b1","trip":{"id":"b1","path":[]},"tied":{"b1":4}}', '{"trip":{"id":"b1","path":[[0,0],[1,1]],"start":1}}', '{"trip":{"id":"b1","path":[[0,null]],"start":1,"lag":0,"long":1,"from":{}}}', '{"pull":"b9999","trip":{"id":"b9999","path":[[0,0],[1,1]],"start":1,"lag":0,"long":1,"from":{"x":0,"z":0,"turn":0}}}']) { writeFileSync(join(dir, 'cart.json'), text); const o = new World(dir); live(o); assert.deepEqual(all(o), had, text); assert.match(does(t, o, 'pull', ['cart']), /rolls|stands/); o.stop() }
})
test('it falls to pieces on the way: the load lies on the ground there', t => {
  const w = world(t), b = put(w, 'cart', { log: 4 }); w.state.built = w.state.built.map(o => (o.id === b.id ? { ...o, wear: 0.89996 } : o)); w.changed()
  does(t, w, 'pull', ['cart'], { on: 'the lake' }); assert(!own(w, 'cart')); assert(w.state.heaps.some(h => !h.in && h.has.log?.n === 4 && off(h, w.state) < 3)); assert.match(w.state.news.join(' '), /comes to pieces/); assert.equal(part(w).holds, undefined)
})
test('it wears with the way, a wheel moves from side to side, and he binds it again', t => {
  const w = world(t), b = put(w, 'cart', { log: 5 }); does(t, w, 'pull', ['cart'], { on: 'the lake' }); const worn = own(w, 'cart').wear; assert(worn > 0 && worn < 0.05)
  w.state.built = w.state.built.map(o => (o.id === b.id ? { ...o, wear: 0.7 } : o)); w.changed(); assert.match(facts(w).join(), /One of the round slices of the cart moves from side to side/)
  assert.match(does(t, w, 'repair', ['cart']), /nothing beside you goes round it/); heap(w, { vine: 2 }); assert.match(does(t, w, 'repair', ['cart'], { idea: 'bind the wheel again' }), /bind them again with the vine/); assert(own(w, 'cart').wear < 0.3)
})
test('he dies on the way: the cart and its load are where he came to', t => {
  const w = world(t); put(w, 'cart', { log: 5 }); const had = all(w); w.making.tries.attempt({ action: 'pull', things: ['cart'], on: 'the lake' }); t.mock.timers.tick(9000)
  live(w); w.state.body = { ...w.state.body, fade: 1, food: 0, water: 0, warm: 0 }; t.mock.timers.tick(3000); live(w); assert(w.state.died); assert.deepEqual(all(w), had); assert(off(own(w, 'cart'), w.state) < 2, `${off(own(w, 'cart'), w.state)}`)
})
test('what he does next takes his paws off it, and it stands there', t => {
  const w = world(t); put(w); assert.match(fact(part(w).lift('cart')!), /^You hold the shafts of the cart/); assert(part(w).pulls); heap(w, { stick: 3 }); w.making.tries.gather('sticks'); settle(t, w); assert(!part(w).pulls)
  part(w).lift('the cart'); const [x, z] = [own(w, 'cart').x, own(w, 'cart').z]; assert.match(fact(part(w).let()!), /You let go. The cart stands beside you/); w.walkTo('lake'); settle(t, w); assert.deepEqual([own(w, 'cart').x, own(w, 'cart').z], [x, z])
  assert.match(does(t, w, 'pull', ['cart']), /The cart rolls behind you/); assert(off(own(w, 'cart'), w.state) < 1.6, 'he went back to it')
})

// ---- what he called so before, the horse, and the tools

test('a thing that he called cart before lies still; he can drag it, and on wheels it is a cart with its old name and place in his life', t => {
  const w = world(t, ON.filter(g => g !== 'cart')); heap(w, { pole: 4, stick: 3, vine: 3 }); does(t, w, 'tie', ['4 poles', '3 sticks', '2 vines'], { idea: 'a cart' })
  const old = w.state.built.find(b => b.name === 'cart')!; assert(old && !old.haul)
  const w2 = world(t); w2.state.built = [{ ...old, x: w2.state.x, z: w2.state.z + 1.4 }]; w2.state.made = 50; w2.changed(); assert.equal(w2.state.built[0]!.haul, undefined)
  assert.match(does(t, w2, 'pull', ['cart']), /You drag the cart behind you. It scrapes|too heavy for you/)
  const id = w2.grown.matters!.kindOf({ is: 'round slice of a log', one: 'round wood slice', many: 'round wood slices', kg: 1.6, stiff: 0.9, shape: 'ring', depth: 1, of: ['log'] } as never, DRY)!
  part(w2).let(); heap(w2, { [id]: 2, pole: 1, 'sharp stone': 1 }); does(t, w2, 'tie', ['2 wheels', '1 pole'], { idea: 'an axle' }); heap(w2, { vine: 1 }); assert.match(does(t, w2, 'tie', ['cart', '1 vine'], { on: 'the axle', idea: 'put the cart on the wheels' }), /rolls after you/)
  assert.equal(own(w2, 'cart').id, old.id); assert.equal(own(w2, 'cart').name, 'cart'); assert.match(does(t, w2, 'pull', ['cart']), /rolls behind you/)
})
test('a horse that is his pulls more than he can, stands with the cart, and leaves the rope there when it is hungry', t => {
  const w = world(t); put(w, 'cart', { stone: 30, rope: 1 }); const pets = w.grown.part<Pets>('pets')!, s = w.state, at: Pt = [s.x + 1.2, s.z]
  const horse = { id: 'horse.7', kind: 'horse', look: 0, path: [at, [at[0] + 0.001, at[1]]], start: DRY - 1000, pace: 0.7, then: 'look', until: DRY + HOUR, job: 'by him', home: at, nature: 'bold', born: DRY - 60 * DAY, span: 400 * DAY, trust: 90, gained: 0, day: 0, days: 9, good: 9, bad: 0, name: null, met: true, his: DRY - DAY, at: DRY, food: 80, warm: 90, fear: 0, poor: 0, seen: DRY } as unknown as Being
  pets.pulse(s, w.now()); pets.file.all = [horse]
  assert.match(does(t, w, 'tie', ['rope'], { on: 'the horse', idea: 'hitch the horse to the cart' }), /slides off|round the shoulders/)
  assert.match(does(t, w, 'put', ['rope'], { on: 'the horse', idea: 'so that it pulls the cart' }), /round the shoulders of/); does(t, w, 'untie', ['horse'], { on: 'the cart' }); assert.equal(part(w).shows()!.tied, undefined)
  assert.match(does(t, w, 'tie', ['horse', 'rope'], { on: 'the cart' }), /round the shoulders of/); assert.equal(all(w).rope, 1)
  const says = does(t, w, 'pull', ['cart'], { on: 'the lake' }); assert.match(says, /The horse walks behind you and pulls/)
  const c = own(w, 'cart'), p = part(w).shows()!; assert.deepEqual(p.tied, { [c.id]: 'horse.7' }); const h = pets.led('horse.7')!; assert(Math.hypot(h.x - c.x, h.z - c.z) < 2.2 && off(c, w.state) < 4)
  pets.file.all.find(b => b.id === 'horse.7')!.food = 10; w.changed(); assert.equal(part(w).shows()!.tied, undefined); assert.equal(all(w).rope, 1); assert.match(w.state.news.join(' '), /pulled its head out of the rope/)
})
test('the tools: four words more with "cart", none without, and no new tool', t => {
  const words = (g: Grow[]) => { const w = world(t, g), a = toolsFor(w), e = (a.find(t => t.name === 'try')!.input_schema.properties as { action: { enum: string[] } }).action.enum; w.stop(); return { n: a.length, e, long: JSON.stringify(a).length } }
  const off_ = words(ON.filter(g => g !== 'cart')), on = words(ON); assert.equal(on.n, off_.n); assert.deepEqual(on.e.filter(e => !off_.e.includes(e)), ['push', 'pull', 'load', 'unload']); assert(on.long - off_.long < 40)
})
test('all that he sees is a fact that may be said', t => {
  const w = world(t), seen = new Set<string>(), look = () => { for (const f of facts(w)) seen.add(f) }
  heap(w, { log: 5, pole: 2 }); look(); w.grown.pulse(w.state, w.now(), 'Rolled a log'); look(); w.state.born = DRY - 43 * DAY; look(); put(w); look(); w.state.built = w.state.built.map(b => ({ ...b, wear: 0.7 })); look()
  assert(seen.size >= 5, [...seen].join()); for (const f of seen) assert(isFact(f), f)
})

test('the rope lies on the back of the horse: a young one, a thin one, and on ground that slopes', () => {
  const b = readFileSync(join(import.meta.dirname, '../assets/animals/horse.bin')), { head, levels: [l] } = readAnimal(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer), out = new Float32Array(12 * 40)
  for (const size of [0.8, 0.9, 1]) for (const thin of [0, 1]) for (const [up, across] of [[0, 0], [0.45, 0], [-0.3, 0.1], [0, 0.25], [0.2, -0.2]] as const) {
    const g = new Gait(head, 3); for (let i = 0; i < 20; i++) g.update({ does: 'stand', x: 0, y: 0, z: HORSE_AT, heading: 0, walked: 0, size: size * 0.92, grown: size, slope: [Math.atan(up), Math.atan(across)] }, 0.1, i / 10, out, 0)
    const skin = Array.from({ length: l!.n }, (_, i) => { const o = [0, 0, 0]; for (let k = 0; k < 4; k++) { const much = l!.much[i * 4 + k]! / 255, B = l!.bone[i * 4 + k]! * 12; if (much) for (let r = 0; r < 3; r++) o[r]! += much * (out[B + r * 4]! * l!.pos[i * 3]! + out[B + r * 4 + 1]! * l!.pos[i * 3 + 1]! + out[B + r * 4 + 2]! * l!.pos[i * 3 + 2]! + out[B + r * 4 + 3]!) } return new THREE.Vector3(...o) })
    const ring = ringOn({ size, thin }, (u, v) => up * (v - HORSE_AT) + across * u), mid = ring[0]!.clone().add(ring.at(-1)!).add(ring[5]!).divideScalar(3)
    for (const [i, p] of ring.entries()) {
      const near = skin.reduce((a, q) => (q.distanceToSquared(p) < a.distanceToSquared(p) ? q : a)), text = `size ${size}, thin ${thin}, ground ${up} ${across}, place ${i}: ${near.distanceTo(p).toFixed(3)}`
      if (i > 0 && i < 10) assert.ok(near.distanceTo(p) < 0.13, `it does not hang in the air: ${text}`)
      if (i > 0 && i < 10) assert.ok(near.distanceTo(mid) < p.distanceTo(mid) + 0.01, `it is not in the horse: ${text}`)
    }
  }
})
