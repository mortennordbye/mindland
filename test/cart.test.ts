/** Round wood, wheels, a cart and a sled of "cart": each step from a log that rolls to a load at home, what the ground does to it, and that nothing on it is ever lost. */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { fire, heap, LAND, settle, shelter, spot } from './home.ts'
import type { Carts } from '../src/server/cart.ts'
import { ALL_TOOLS } from '../src/server/mind.ts'
import { toolsFor } from '../src/server/mind-tools.ts'
import type { Being, Pets } from '../src/server/pets.ts'
import { isFact } from '../src/server/said.ts'
import type { Try } from '../src/server/trying.ts'
import { World } from '../src/server/world.ts'
import { HAULS, HIS_PULL, onWhat, pullOf, trailing } from '../src/shared/cart.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { list, stuff, type Have } from '../src/shared/craft.ts'
import { setGrow, type Grow } from '../src/shared/grow.ts'
import { land, wideGrid, type Pt } from '../src/shared/land.ts'
import { walkable, type Built } from '../src/shared/made.ts'
import { partsIn } from '../src/shared/own.ts'
import { rainAt } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import { poseAt } from '../src/shared/state.ts'

const DRY = (() => { let t = Date.UTC(2027, 3, 1) + 9 * HOUR; while ([0, 1, 2, 3, 4, 5, 6].some(h => rainAt(t + h * HOUR, { born: t }))) t += DAY; return t })()
const AT = spot(12, 1, 2.2), ON: Grow[] = ['drive', 'needs', 'pace', 'sense', 'pets', 'trails', 'cart']
const dirNew = () => mkdtempSync(join(tmpdir(), 'ai-cart-'))
function world(t: TestContext, grow = ON, dir = dirNew()) {
  setGrow(grow); t.mock.timers.reset(); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: DRY })
  const w = new World(dir); t.after(() => { w.stop(); setGrow([]) })
  Object.assign(w.state, { seen: allSeen(), born: DRY, woke: DRY, x: AT[0], z: AT[1], heading: 0.3 }); well(w)
  return w
}
const well = (w: World) => { w.state.body = { ...w.state.body, food: 80, water: 90, warm: 90, health: 95, wet: 0 } }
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
  assert.match(facts(w).join(), /rolls on its edge. Then it falls/)
  assert.match(does(t, w, 'push', ['1 pole', '2 slices'], { idea: 'the pole through the middle of both' }), /stand up by themselves/); assert(own(w, 'axle')); assert.match(facts(w).join(), /two wheels stand up/)
  const { id } = own(w, 'axle')
  assert.match(does(t, w, 'tie', ['4 poles', '2 vines'], { on: 'the axle', idea: 'a frame over the wheels to carry logs' }), /all of it rolls after you/); assert.equal(own(w, 'cart').id, id); assert(!own(w, 'axle'))
  assert.match(facts(w).join(), /stands empty beside the logs/)
  assert.match(does(t, w, 'load', ['5 logs'], { on: 'the cart' }), /On it lie 5 logs now/)
  assert.match(does(t, w, 'pull', ['cart'], { on: 'home' }), /^You walked to the .*The cart rolls behind you/)
  assert(off(own(w, 'cart'), w.state) < 1.6); assert.equal(w.state.heaps.find(h => h.in === id)!.has.log!.n, 5); assert(off(w.state, AT ? { x: AT[0], z: AT[1] } : w.state) > 3)
  const h = w.state.heaps.find(h => h.in === id)!; assert.deepEqual([h.x, h.z], [own(w, 'cart').x, own(w, 'cart').z])
  assert.match(does(t, w, 'unload', ['cart']), /You take 5 logs.* off the cart/); assert(!w.state.heaps.some(h => h.in === id && h.has.log)); assert.equal(all(w).log, 5)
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
]
for (const cart of [false, true]) test(`what he did before beside a log${cart ? ' and a cart' : ''} has the answer of before`, t => {
  const out = [false, true].map(on => BEFORE.map(([action, things, more = {}]) => {
    const w = world(t, ['drive', 'needs', 'pace', 'sense', 'matter', 'laws', 'trails', ...(on ? ['cart' as const] : [])]), s = w.state; s.made = 100; s.body = { ...s.body, food: 60 }
    const id = w.grown.matters!.kindOf({ is: 'round slice of a log', one: 'round wood slice', many: 'round wood slices', kg: 1.6, stiff: 0.9, shape: 'ring', depth: 1, of: ['log'] } as never, DRY)!
    heap(w, { log: 5, stone: 8, 'stone axe': 1, 'sharp stone': 1, pole: 5, stick: 14, vine: 6, fern: 6, grass: 6, clay: 4, bark: 3, fish: 2, roots: 4, nuts: 5, berries: 5, reed: 8, leaves: 6, charcoal: 1 }); fire(w)
    if (cart) s.built = [{ id: 'b99', what: 'own', name: 'cart', x: s.x - 1.6, z: s.z - 1, turn: 0, craft: 0.7, at: DRY, left: 0, wear: 0.2, work: 1, how: 'tie', haul: 'cart', mix: { body: { of: 'pole', n: 9, has: 9, need: 9, fit: 0.7, parts: { [id]: 2, pole: 5, vine: 2 } } } }]
    const says = w.making.tries.attempt({ action, things, ...more } as Try); w.stop(); return says
  }))
  BEFORE.forEach((b, i) => assert.equal(out[1]![i], out[0]![i], JSON.stringify(b)))
})
