/**
 * The parts that are still off, in the words that he would really use, with his switches of today. Each row: what he has, what he did before, what he says, and what is true after it.
 * test/words.test.ts does the same for the parts that are on.
 */
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { fire, heap, LAND, spot, thing } from './home.ts'
import { DRY, his } from './his.ts'
import { type Have } from '../src/shared/craft.ts'
import { blocked, connected, rocksNear, type Pt } from '../src/shared/land.ts'
import { beeTreesNear } from '../src/shared/bees.ts'
import { landing, Sea } from '../src/shared/boat.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import type { Boat } from '../src/server/boat.ts'
import type { Farm } from '../src/server/farm.ts'
import { FARM_KINDS, type FarmStuff } from '../src/server/farm-stuff.ts'
import type { Being, Pets } from '../src/server/pets.ts'
import type { Plants } from '../src/server/planted.ts'
import type { Rides } from '../src/server/ride.ts'
import { SLICE } from '../src/server/cart.ts'
import { BLOCK, hasCrack, SQUARED, tooLarge, tooSmall } from '../src/shared/stone.ts'
import type { Raw } from '../src/shared/stone.ts'
import type { State } from '../src/shared/state.ts'

type Phrase = [action: string, things: string[], on?: string, idea?: string] | { do: string; [k: string]: unknown }
/** at: where he stands. more: what else is there. first: what he did before it, and a number is so many hours. */
type Start = { paws?: Have; by?: Have; fire?: true; at?: Pt; more?: (h: Life) => void; first?: (Phrase | number)[] }
/** paws, by: so many of these are there after it. built: a thing with this name. so: anything else that must be true. */
type Want = { paws?: Have; by?: Have; says?: RegExp; no?: RegExp; built?: RegExp; none?: true; so?: (h: Life) => unknown; most?: number }
type Life = ReturnType<typeof his>
const SPOT = spot(3, 3, 2.2)

/** Kinds that only such a world has. */
function bench(t: TestContext, also: string, raws: Raw[] = []) {
  const h = his(t, DRY, also), { w, s } = h, key = (k: string) => { const r = raws.find(r => r.is === k), m = w.grown.matters!.matter; return r ? m.add(r, w.now())!.id : m.byIs(k)?.id ?? k }
  const keys = (has: Have = {}) => Object.fromEntries(Object.entries(has).map(([k, n]) => [key(k), n]))
  const say = (p: Phrase) => { h.well(); if (!Array.isArray(p)) { const { do: name, ...input } = p; return h.act(name, input) } const [action, things, on, idea] = p; return h.act('try', { action, things, ...(on && { on }), ...(idea && { idea }) }) }
  const count = (g: State['carry'][], k: string) => g.reduce((n, o) => n + (o[key(k)]?.n ?? 0), 0)
  const run = async (has: Start, p: Phrase, want: Want) => {
    Object.assign(s, { built: [], heaps: [], fires: [], items: [], taken: {}, holding: null, pot: null, news: [] }); h.stand(has.at ?? SPOT); h.holds(keys(has.paws))
    if (has.by) heap(w, keys(has.by)); if (has.fire) fire(w, 12)
    has.more?.(h); w.changed(); await h.clock.run(h.clock.now() + 1000)
    const [x, z] = [s.x, s.z]
    for (const f of has.first ?? []) if (typeof f === 'number') { for (let i = 0; i < f; i++) { h.well(); await h.clock.run(h.clock.now() + HOUR) } h.stand([x, z]) } else await say(f)
    const had = s.built.length, { says, minutes } = await say(p), all = `${says} ${s.news.join(' ')}`, wrong: string[] = []
    for (const [where, wants, g] of [['paws', want.paws, [s.carry] as State['carry'][]], ['ground', want.by, s.heaps.filter(o => !o.in).map(o => o.has)]] as const) for (const [k, n] of Object.entries(wants ?? {})) if (count(g, k) !== n) wrong.push(`${where}: ${count(g, k)} ${k}, and not ${n}`)
    if (want.says && !want.says.test(all)) wrong.push('he does not hear it'); if (want.no?.test(all)) wrong.push('he hears what is not true')
    if (want.built && !s.built.some(b => want.built!.test(b.name))) wrong.push(`built: ${s.built.map(b => b.name)}`); if (want.none && s.built.length > had) wrong.push(`built: ${s.built.map(b => b.name)}`)
    if (want.so && !want.so(h)) wrong.push('it is not so'); if (minutes > (want.most ?? 300)) wrong.push(`${Math.round(minutes)} minutes`)
    return wrong.length ? `${JSON.stringify(p)}: ${wrong.join('; ')}. "${all}"` : ''
  }
  /** Each of these phrases leads to the same. */
  return { ...h, all: async (rows: [Start, Phrase[], Want][]) => { const bad: string[] = []; for (const [has, phrases, want] of rows) for (const p of phrases) { const o = await run(has, p, want); if (o) bad.push(o) } assert.deepEqual(bad, []) } }
}

// ---- stone

const NEW_ROCK = rocksNear(...LAND.at, 140).filter(r => hasCrack(r) && !tooSmall(r) && !tooLarge(r)).flatMap(r => { for (let i = 0; i < 16; i++) { const a = i * 0.393, p: Pt = [r.x + Math.sin(a) * (r.r + 0.9), r.z + Math.cos(a) * (r.r + 0.9)], q: Pt = [r.x + Math.sin(a) * (r.r + 6), r.z + Math.cos(a) * (r.r + 6)]; if (!blocked(...p) && !blocked(...q) && connected(LAND.at, p) && connected(LAND.at, q)) return [{ r, p, q }] } return [] })[0]!
const rocks = (h: Life) => h.w.grown.part('stone')! as unknown as import('../src/server/stone.ts').Stone
test('stone: the crack, the wedge and the blow, in his words', async t => {
  const drives = { so: (h: Life) => rocks(h).shows().rocks.some(r => r.open > 0 || r.split), says: /deeper/ }, wedge: Phrase = ['press', ['1 stick'], 'crack in the rock', 'a wedge'], { p: at, q: far } = NEW_ROCK
  // a world of its own for each phrase, because a rock that he opened stays open
  const each = async (has: Omit<Start, 'at'>, phrases: Phrase[], want: Want, stand = at) => { for (const p of phrases) { const h = bench(t, 'stone'); await h.all([[{ ...has, at: stand }, [p], want]]); h.w.stop() } }
  const goods = { paws: { stone: 1 }, by: { stick: 4, 'digging stick': 1 } }
  await each(goods, [['hit', ['1 stick', '1 stone'], 'crack in the rock', 'split it'], ['hit', ['2 sticks', 'stone'], 'large rock with a crack', 'drive wedges into it'], ['use', ['stick', 'stone'], 'rock', 'split the rock'], ['hit', ['stone'], 'stick', 'drive it into the crack']], drives)
  await each(goods, [['hit', ['digging stick', 'stone'], 'crack', 'a pointed wedge'], ['dig', ['digging stick'], 'crack', 'open the rock']], { ...drives, by: { 'digging stick': 0, stick: 4 } })
  await each(goods, [wedge, ['press', ['stick'], 'crack'], ['lean', ['stick'], 'rock', 'wedge']], { by: { stick: 3 }, paws: { stone: 1 }, none: true, says: /stands there and holds/ })
  await each({ paws: { stick: 2 } }, [{ do: 'put_down', what: 'stick', on: 'crack' }, { do: 'put_down', what: '1 stick', on: 'crack in the rock' }], { paws: { stick: 1 }, says: /into the crack/ })
  await each({ paws: { stone: 2 } }, [{ do: 'put_down', what: 'stones', on: 'rock' }], { paws: { stone: 0 }, by: { stone: 2 }, no: /There is no/ })
  const begun = { ...goods, first: [wedge] }
  await each(begun, [['hit', ['stone', 'wedge']], ['hit', ['wedge'], undefined, 'drive it deeper'], ['hit', ['stone'], 'stick', 'drive it deeper'], ['hit', ['stick'], 'rock', 'deeper'], ['hit', ['stone'], 'wedge', 'a heavy blow'], { do: 'go_on', thing: 'hitting the wedge' }, { do: 'go_on', thing: 'splitting the rock' }, { do: 'go_on' }], { ...drives, by: { stick: 3 } })
  await each(begun, [{ do: 'gather', what: 'wedge' }, { do: 'gather', what: 'stick from the crack' }, { do: 'pick_up', thing: 'wedge' }, { do: 'take_apart', thing: 'the wedge' }], { paws: { stick: 1 }, by: { stick: 3 }, says: /comes out of the crack/ })
  await each({ paws: { stone: 1 }, by: { stick: 9 }, first: Array.from({ length: 6 }, (): Phrase => ['hit', ['stick', 'stone'], 'crack', 'a wedge']) }, [{ do: 'go_on', thing: 'the rock' }], { says: /two halves/, no: /There is no/ })
  await each({ paws: { stone: 1 } }, ['crack', 'rock with the crack', 'the large rock', 'cracked rock'].map(target => ({ do: 'walk_to', target })), { so: h => rocksNear(h.s.x, h.s.z, 3).some(r => hasCrack(r) && Math.hypot(r.x - h.s.x, r.z - h.s.z) - r.r < 1.8), no: /You know no/ }, far)
})
test('stone: blocks, squared stones and stones round the fire, in his words', async t => {
  const h = bench(t, 'stone', [BLOCK, SQUARED]), blocks = { by: { 'stone block': 4, stone: 2 } }, square = { by: { 'squared stone': 3, stone: 3 } }, ring = { built: /^ring of stones$/ }
  await h.all([
    [blocks, [{ do: 'gather', what: 'a block' }, { do: 'gather', what: 'blocks of stone' }, { do: 'pick_up', thing: 'block' }], { paws: { 'stone block': 1 }, by: { 'stone block': 3 } }],
    [square, [{ do: 'gather', what: 'square stone' }, { do: 'pick_up', thing: 'the square stone' }], { paws: { 'squared stone': 1, stone: 0 } }],
    [{ paws: { 'squared stone': 1 }, by: { stone: 2 } }, [{ do: 'put_down', what: 'square stone' }], { paws: { 'squared stone': 0 }, by: { 'squared stone': 1 } }],
    [blocks, [['hit', ['block', 'stone'], undefined, 'make it square'], ['cut', ['1 block'], undefined, 'flat sides'], ['hit', ['stone'], 'block', 'a square stone for a wall']], { says: /gets flat/, by: { stone: 2 } }],
    [blocks, [['hit', ['stone block'], undefined, 'break it into smaller pieces'], ['hit', ['block', 'stone'], undefined, 'split it in half']], { by: { 'stone block': 3, stone: 6 } }],
    [blocks, [['hit', ['stone block', 'stone'], undefined, 'a sharp edge']], { paws: { 'sharp stone': 1 }, by: { 'stone block': 3, stone: 5 } }],
    [{ ...blocks, fire: true }, [['stack', ['4 blocks'], 'around the fire'], ['stack', ['blocks'], 'fire', 'so that the fire gets hotter']], { ...ring, by: { 'stone block': 0 } }],
    [{ paws: { stone: 4 }, by: { stone: 5 }, fire: true }, [{ do: 'put_down', what: 'stones', on: 'around the fire' }, { do: 'put_down', what: '4 stones', on: 'ring round the fire' }], { ...ring, paws: { stone: 0 }, by: { stone: 5 } }],
    [{ paws: { stone: 4 }, fire: true }, [{ do: 'put_down', what: 'stones', on: 'beside the fire' }], { none: true, paws: { stone: 0 }, by: { stone: 4 } }],
    [{ by: { stone: 9, stick: 9 }, fire: true, first: [['stack', ['stones'], 'fire']] }, ['hearth', 'fireplace', 'ring of stones'].flatMap(o => [{ do: 'walk_to', target: o }, { do: 'look_at', target: o }]), { no: /You know no|do not see more/ }],
    [{ by: { stone: 9, stick: 9 }, fire: true }, [['blow', ['fire'], undefined, 'hotter'], ['blow', [], 'coals']], { by: { stick: 9 }, says: /You blow/ }],
  ])
  const one = bench(t, 'stone', [BLOCK, SQUARED])
  await one.all([[{ ...blocks, first: [['hit', ['stone block'], undefined, 'make it square']] }, [{ do: 'go_on', thing: 'the block' }], { paws: { 'squared stone': 1 }, by: { 'stone block': 3 } }]])
})

// ---- a sled and a cart

/** On the cart or the sled lies this. */
const load = (has: Have) => (h: Life) => { const b = h.s.built.find(b => b.haul === 'sled' || b.haul === 'cart'), on = h.s.heaps.find(o => o.in === b?.id)?.has ?? {}; return !!b && Object.entries(has).every(([k, n]) => (on[k]?.n ?? 0) === n) }, haul = (...sorts: string[]) => (h: Life) => sorts.every(o => h.s.built.some(b => b.haul === o))
test('cart: a sled of what he has, its load, and the wheels, in his words', async t => {
  const h = bench(t, 'cart', [SLICE as unknown as Raw]), wood = { by: { log: 5, pole: 6, vine: 6, stick: 8 }, paws: { 'stone axe': 1 } }, tie: Phrase = ['tie', ['3 poles', '2 vines'], undefined, 'a sled'], sled = { ...wood, first: [tie] }, one = { ...sled, paws: { log: 1 } }
  const wheels = { by: { log: 1, pole: 7, vine: 6, stick: 8, [SLICE.is]: 4 }, paws: { 'stone axe': 1 } }, axle = { ...wheels, first: [['tie', ['2 round slices', '1 pole'], undefined, 'wheels on a pole'] as Phrase] }
  await h.all([
    [wood, [tie, ['tie', ['2 poles', '2 sticks', '2 vines'], undefined, 'a sled'], ['build', ['4 poles', '2 vines'], undefined, 'something to drag heavy logs home']], { so: haul('sled') }],
    [wood, [['tie', ['3 poles', '2 vines'], undefined, 'a rack to dry fish']], { so: h => h.s.built.some(b => b.what === 'drying rack') }],
    [sled, [{ do: 'put_down', what: '3 logs', on: 'sled' }, ['stack', ['3 logs'], 'sled'], ['load', ['3 logs'], 'the sled'], ['spread', ['3 logs'], 'on the sled']], { so: load({ log: 3 }), by: { log: 2 } }],
    [sled, [['stack', ['2 sticks and 1 log'], 'sled'], { do: 'put_down', what: '2 sticks and 1 log', on: 'my sled' }], { so: load({ log: 1, stick: 2 }) }],
    [one, [{ do: 'put_down', what: 'log', on: 'sled' }], { so: load({ log: 1 }), paws: { log: 0 }, by: { log: 5 } }],
    [one, [{ do: 'put_down', what: 'log', on: 'beside the sled' }], { paws: { log: 0 }, by: { log: 6 } }],
    [{ ...sled, first: [tie, ['stack', ['3 logs'], 'sled']] }, [['use', ['sled'], undefined, 'pull the logs home'], ['pull', ['sled'], 'north'], ['press', ['sled'], undefined, 'push it']], { so: load({ log: 3 }), says: /slides behind you/ }],
    [wood, [['lean', ['log'], 'pole', 'roll the log on the poles'], ['tie', ['1 vine'], 'log', 'pull the log home'], ['stack', ['1 log'], '3 logs', 'roll it on them']], { none: true, by: { log: 5, vine: 6, pole: 6 } }],
    [axle, [{ do: 'look_at', target: 'axle' }, { do: 'look_at', target: 'the wheels' }, { do: 'walk_to', target: 'axle' }], { no: /do not see more|You know no/ }],
    [axle, [{ do: 'take_apart', thing: 'axle' }], { by: { [SLICE.is]: 4 } }],
    [axle, [['tie', ['2 round slices', '1 pole'], undefined, 'another pair of wheels']], { by: { [SLICE.is]: 0, pole: 5 } }],
    [{ ...axle, first: [...axle.first, tie] }, [['tie', ['sled', '2 vines'], 'axle', 'a cart']], { so: h => haul('cart')(h) && !haul('sled')(h) && !haul('axle')(h), by: { [SLICE.is]: 2, log: 1 } }],
  ])
})

// ---- the field

test('farm: to sow, to water, to harvest and to bake, in his words', async t => {
  const h = bench(t, 'farm'), bed = (has: Have = {}) => ({ paws: has, more: (h: Life) => { h.s.rows = []; thing(h.w, 'garden bed', { x: h.s.x, z: h.s.z + 1.3, turn: 0 }) } }), key = (h: Life, is: string) => ['beans', 'carrots'].includes(is) ? is : h.w.grown.matters!.matter.byIs(is)!.id
  for (const is of Object.keys(FARM_KINDS) as FarmStuff[]) h.w.grown.part<Farm>('farm')!.stuff.key(is, true)
  const grows = (grown: number, wet = 1, has: Have = {}) => ({ paws: has, more: (h: Life) => { thing(h.w, 'garden bed', { x: h.s.x, z: h.s.z + 1.3, turn: 0 }); h.s.rows = ['potato', 'beans', 'grain ears'].map(o => ({ planted: h.w.now(), grown, wet, old: 0, size: 0.5, what: key(h, o) as 'beans' })) } })
  await h.all([
    [grows(1), [{ do: 'gather', what: 'the ripe plants' }, { do: 'gather', what: 'vegetables' }, { do: 'gather', what: 'food from the garden' }, ['use', ['garden bed'], undefined, 'harvest']], { says: /potatoes, .*beans and .*grain ears/ }],
    [grows(1), [{ do: 'gather', what: 'potatoes and beans' }], { says: /potatoes and .*beans\./ }],
    [grows(1), [{ do: 'look_at', target: 'the potatoes' }, { do: 'look_at', target: 'grain' }, { do: 'look_at', target: 'the plants' }], { says: /ripe potatoes, ripe beans/ }],
    [grows(0.3, 0, { pot: 1 }), [['spread', ['water'], 'garden bed'], ['throw', ['water'], 'plants'], ['use', ['pot'], 'garden bed', 'water the plants'], ['pour', ['water'], 'the potatoes']], { says: /You watered the plants/, built: /^garden bed$/, so: h => h.s.rows.every(r => r!.wet > 0) }],
    [bed({ potato: 4 }), [['plant', ['1 potato'], 'garden bed']], { says: /You take one potato/ }],
    [bed({ potato: 1 }), [['plant', ['potatoes'], 'garden bed']], { says: /You have only one potato/ }],
    [bed({ potato: 4, grain: 4 }), [{ do: 'put_down', what: 'potatoes', on: 'garden bed' }, { do: 'put_down', what: 'grain', on: 'garden bed' }], { says: /no earth is over it/, no: /does not stay/ }],
    [bed({ grain: 4 }), [['plant', ['grain seeds'], 'garden bed'], ['spread', ['grains'], 'row', 'so that grain grows']], { says: /The earth is over it/ }],
    [{ paws: { grain: 4 } }, [['spread', ['grain'], 'ground', 'so that grain grows']], { says: /no earth is open/ }],
    [{ paws: { 'dry grain ears': 4 } }, [['hit', ['grain'], 'stone'], ['rub', ['grain'], undefined, 'get the grain out']], { says: /ears break open/, paws: { grain: 4 } }],
    [{ paws: { 'grain ears': 4 } }, [['hit', ['grain'], undefined, 'get the grain out']], { says: /soft/, paws: { 'grain ears': 4 } }],
    [{ paws: { grain: 4 }, by: { stone: 1, 'flat stone': 1, stick: 1 } }, [['hit', ['grain'], 'stick', 'thresh'], ['blow', ['grain'], undefined, 'away with the husks']], { says: /loose already/, paws: { grain: 4 } }],
    [{ paws: { grain: 4 } }, [['dry', ['grain'], 'sun']], { says: /dry already/ }],
  ])
})

// ---- a raft and a boat

test('boat: a raft that lies on the water already, in his words, and what he does on it', async t => {
  const h = bench(t, 'boat'), edge = [...new Sea(149, -15.5).all()].map(o => landing(o.at)).find((p): p is Pt => !!p)!, boat = () => h.w.grown.part<Boat>('boat')!, lake = { at: edge, by: { log: 4, vine: 8, pole: 2 } }, tie: Phrase = ['tie', ['4 logs', '4 vines'], undefined, 'a raft']
  const none = { more: () => { for (const c of [...boat().crafts]) boat().drop(c); delete h.w.state.afloat } }, tied = { ...lake, ...none, first: [tie] }, out = { ...tied, first: [tie, ['push', ['raft'], undefined, 'to the middle of the lake'] as Phrase] }
  await h.all([
    [{ ...lake, ...none }, [{ do: 'put_down', what: 'log', on: 'water' }], { says: /It floats/, by: { log: 3 } }],
    [{ ...lake, ...none }, [['tie', ['2 poles', '3 vines'], undefined, 'a raft']], { says: /go under when you put only one paw/, by: { log: 4, pole: 2 } }],
    [tied, [['push', ['raft'], 'water'], ['put', ['raft'], 'water'], ['press', ['raft'], 'the water', 'push it in'], ['roll', ['raft'], 'the lake'], { do: 'put_down', what: 'raft', on: 'water' }], { says: /The raft lies on the water/ }],
    [tied, [{ do: 'pick_up', thing: 'raft' }], { says: /far too heavy/ }],
    [tied, [{ do: 'go_on', thing: 'raft' }], { no: /There is no/ }],
    [tied, [{ do: 'put_down', what: 'pole', on: 'raft' }], { says: /on the raft now/, by: { pole: 0 } }],
    [tied, [['push', ['raft'], 'lake', 'cross the lake'], ['lean', ['me'], 'raft', 'climb on it']], { says: /step on it/ }],
    [out, [['use', ['pole'], undefined, 'go back'], ['paddle', [], 'shore'], ['hit', ['water'], undefined, 'with my paws to the shore']], { says: /towards the shore/, no: /slides to the edge/ }],
    [out, [{ do: 'go_on', thing: 'raft' }], { no: /There is no/ }],
  ])
})

// ---- bees, and trees that he plants

test('bees: honey from the tree, in his words', async t => {
  const h = bench(t, 'bees'), at = beeTreesNear(...LAND.at, 400).flatMap(o => Array.from({ length: 16 }, (_, i): Pt => [o.x + Math.sin(i * 0.393) * (o.trunk + 0.8), o.z + Math.cos(i * 0.393) * (o.trunk + 0.8)])).find(p => !blocked(...p) && connected(LAND.at, p))!, tree = { at, more: (h: Life) => { h.s.body = { ...h.s.body, hurt: 0 } } }
  await h.all([
    [tree, [{ do: 'gather', what: 'honey from the tree' }, { do: 'gather', what: 'honey in the hole' }, { do: 'gather', what: 'honey' }, { do: 'pick_up', thing: 'honey' }, ['take', ['honeycomb'], 'the hole in the tree']], { says: /You (reach into|feel in) the hole/ }],
    [tree, [{ do: 'eat', what: 'honey' }], { says: /The honey hangs in the hole of the tree/ }],
    [tree, [{ do: 'walk_to', target: 'the hole in the tree' }], { no: /You know no/ }],
    [{ ...tree, paws: { stick: 3 }, fire: true }, [['lean', ['burning stick'], 'hole in the tree']], { none: true, paws: { stick: 3 }, says: /hum behind the hole gets louder/ }],
  ])
})
test('plant: a seed, a fruit and a small tree with its roots, in his words', async t => {
  const h = bench(t, 'plant'), at = spot(12, 8, 4), free = { at, paws: { nuts: 4, fruit: 2 } }, planted = () => h.w.grown.part<Plants>('plant')!.shows().all, tree = { ...free, first: [['plant', ['1 nut'], undefined, 'a tree grows here'] as Phrase, 24, { do: 'water_plants' } as Phrase, 48, { do: 'water_plants' } as Phrase, 48, 24] }
  let n = 0
  const more = { more: () => { n = planted().length } }, grew = { so: () => planted().length === n + 1 }
  await h.all([[{ ...free, ...more }, [['plant', ['1 fruit'], 'ground', 'a fruit tree near my shelter']], grew]])
  await h.all([[{ ...free, at: spot(-10, 9, 4), ...more }, [['dig', ['ground'], undefined, 'a hole for a nut']], grew]])
  await h.all([[{ ...free, at: spot(12, -9, 4), ...more }, [['spread', ['nuts'], 'ground', 'so that trees grow']], grew]])
  await h.all([
    [{ at: SPOT, paws: { 'digging stick': 1 } }, [['dig', ['small tree'], undefined, 'carry it home'], ['dig', ['digging stick'], 'small tree', 'take it with me']], { none: true, most: 30, says: /No small tree stands beside you|Its roots go deep/ }],
    [{ at: SPOT }, [['plant', ['small tree']]], { says: /You have no small tree in your paws/ }],
    [{ ...tree, at: spot(-14, 2, 4) }, [['dig', ['small tree'], undefined, 'carry it home']], { says: /You have 1 nut shoot/ }],
  ])
  h.stand(spot(20, 25, 3)) // away from the others
  for (const [say, says] of [[{ do: 'look_at', target: 'the small tree' }, /A nut shoot/], [{ do: 'put_down', what: 'the small tree' }, /1 nut shoot lies/], [{ do: 'pick_up', thing: 'small tree' }, /nut shoot/]] as const) assert.match((await h.act(say.do, Object.fromEntries(Object.entries(say).slice(1)))).says, says)
  assert.match((await h.act('try', { action: 'plant', things: ['the small tree'], on: 'the ground' })).says, /You set the nut shoot into a small hole/)
})

// ---- his horse

/** An animal that stands beside him. */
const beast = (h: Life, kind: Being['kind'], more: Partial<Being> = {}) => { const s = h.s, now = h.w.now(), at: Pt = [s.x + 1.3, s.z]; h.w.grown.part<Pets>('pets')!.file.all = [{ id: `${kind}.7`, kind, look: 0, path: [at, [at[0] + 0.001, at[1]]], start: now - 1000, pace: 0.7, then: 'look', until: now + 3 * HOUR, job: 'by him', home: at, nature: 'bold', born: now - 60 * DAY, span: 400 * DAY, trust: 90, gained: 0, day: 0, days: 9, good: 9, bad: 0, met: true, at: now, food: 80, warm: 90, fear: 0, poor: 0, seen: now, ...more } as Being] }
test('ride: a rope and a way for his horse, in his words', async t => {
  const h = bench(t, 'ride'), by = { more: (h: Life) => { thing(h.w, 'drying rack', { x: h.s.x - 7, z: h.s.z, turn: 0 }); beast(h, 'horse', { name: 'Rask', his: h.w.now() - DAY }); h.w.grown.part<Rides>('ride')!.file.horses = {} } }, rope = { ...by, paws: { rope: 1 } }, up = { ...by, by: { log: 2 }, first: [['lean', ['me'], 'horse'], ['climb', ['horse']]] as Phrase[] }
  await h.all([
    [rope, [['tie', ['rope'], 'horse'], ['tie', ['rope'], 'horse', 'lead it'], ['put', ['rope'], 'horse', 'around its neck'], ['hang', ['rope'], 'Rask'], ['tie', ['rope', 'horse'], undefined, 'to lead it home'], { do: 'put_down', what: 'rope', on: 'horse' }], { paws: { rope: 0 }, says: /behind its ears/, no: /slides off/ }],
    [by, [['tie', ['horse'], 'tree', 'so that it stays']], { says: /Nothing in your paws or beside you goes round the head of Rask/ }],
    [{ ...by, by: { 'cloth blanket': 1 } }, [{ do: 'put_down', what: 'cloth blanket', on: 'horse' }, ['put', ['cloth blanket'], 'horse', 'a soft seat']], { by: { 'cloth blanket': 0 }, says: /on the back of Rask/ }],
    [by, [['ride', [], 'the drying rack']], { says: /over the back of Rask/ }],
    [up, [['go', [], 'drying rack'], ['ride', ['horse'], undefined, 'to the drying rack']], { says: /Rask/, no: /do not know how|get down/ }],
    [{ ...up, first: [...up.first, ['get down', ['horse']]] }, [['climb off', ['horse']]], { says: /You stand on the ground/ }],
  ])
})

// ---- the animals

test('animals: to feed one and to speak to it, in his words', async t => {
  const h = bench(t, ''), food = { paws: { fish: 2, nuts: 2 } }, dog = { ...food, more: (h: Life) => { beast(h, 'dog', { food: 40, trust: 20 }) } }, none = { ...food, more: (h: Life) => { h.w.grown.part<Pets>('pets')!.file.all = [] } }
  await h.all([
    [dog, [{ do: 'offer_food', animal: 'dog' }, ['give', ['fish'], 'dog'], ['feed', ['dog']], ['throw', ['fish'], 'dog'], ['lean', ['fish'], 'dog'], { do: 'put_down', what: '1 fish', on: 'near the dog' }], { paws: { fish: 1, nuts: 2 }, says: /The dog looks at it/ }],
    [dog, [['put', ['fish'], undefined, 'food for the dog'], ['use', ['fish'], undefined, 'feed the dog'], ['press', ['1 fish'], undefined, 'hold it out to the dog on my open paw'], ['throw', ['1 fish'], undefined, 'for the dog']], { paws: { fish: 1, 'dried fish': 0 }, says: /The dog looks at it/, most: 20 }],
    [none, [['put', ['1 nuts'], undefined, 'food for the fox'], { do: 'put_down', what: '1 nuts', on: 'near the fox' }], { paws: { nuts: 1 }, by: { nuts: 1 }, says: /You do not see a fox now\. 1 handful of nuts lies/ }],
    [none, [['hold', ['nuts'], 'fox']], { paws: { nuts: 2 }, says: /You do not see a fox now/ }],
    [none, [['put', ['fish'], undefined, 'dry it, and keep it away from the dog']], { no: /do not see/ }],
  ])
  for (let i = 0; i < 96 && !h.w.wild.find('hedgehog'); i++) { h.well(); await h.clock.run(h.clock.now() + HOUR / 2) }
  const hog = h.w.wild.find('hedgehog')!; h.stand(hog.stand); h.holds({ nuts: 2 })
  assert.match((await h.act('say', { words: 'Hello hedgehog, do not be afraid' })).says, /The hedgehog turns its ears to you/)
  assert.match((await h.act('try', { action: 'put', things: ['1 nuts'], idea: 'food for the hedgehog' })).says, /The hedgehog looks at it/)
})
