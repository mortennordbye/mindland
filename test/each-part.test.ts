/**
 * Each new part takes only what is about it. The same sentences of his days, with all the new parts off and then with each one on: what is true after each of them stays the same.
 * A sentence that is about a part belongs into test/new-words.test.ts and not into this list.
 */
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { fire, heap, LAND, spot, thing } from './home.ts'
import { DRY, his } from './his.ts'
import { stuff, type Have } from '../src/shared/craft.ts'
import { blocked, connected, rocksNear, treesNear, type Pt } from '../src/shared/land.ts'
import { landing, Sea } from '../src/shared/boat.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { BLOCK, hasCrack, tooLarge, tooSmall } from '../src/shared/stone.ts'
import { beeTreesNear, COMB } from '../src/shared/bees.ts'
import { FARM_KINDS } from '../src/server/farm-stuff.ts'
import type { Being, Pets } from '../src/server/pets.ts'
import type { Plants } from '../src/server/planted.ts'
import type { Raw } from '../src/shared/stone.ts'
import type { State } from '../src/shared/state.ts'

const PARTS = ['stone', 'farm', 'cart', 'boat', 'ride', 'bees', 'plant'] as const
type Say = [action: string, things: string[], on?: string, idea?: string] | { do: string; [k: string]: unknown }
const put = (what: string, on?: string): Say => ({ do: 'put_down', what, ...(on && { on }) }), gather = (what: string): Say => ({ do: 'gather', what })
const RAWS: Raw[] = [FARM_KINDS.flour, FARM_KINDS.grain, FARM_KINDS.potato, BLOCK, COMB]
const PAWS: Have = { nuts: 4, fruit: 3, fish: 3, rope: 1, basket: 1, flour: 4 }, BY: Have = { stick: 14, pole: 6, vine: 10, grass: 8, log: 4, stone: 9, 'flat stone': 3, board: 4, herbs: 4, berries: 4, clay: 3, fern: 6, bark: 3, flint: 2, 'digging stick': 1, pot: 1, grain: 4, potato: 4 }

/** What he says on a day, and where it is about none of the new parts. */
const DAYS: Say[] = [
  // keep, store
  ['put', ['flour'], 'basket', 'keep it for the winter'], ['stack', ['flour'], undefined, 'store it for the winter'], ['store', ['nuts'], 'basket'], ['keep', ['nuts'], 'basket', 'for the winter'],
  ['put', ['nuts'], 'basket', 'food for the winter'], ['put', ['grain'], 'basket', 'keep it for the winter'], ['put', ['potatoes'], 'basket', 'a store for the winter'], ['stack', ['stones'], undefined, 'a wall to keep the wind out'], ['put', ['fruit'], 'basket', 'keep them away from the animals'], ['store', ['herbs'], 'basket', 'for a cold day'],
  ['dig', ['ground'], undefined, 'a hole for my nuts, to keep them for the winter'], ['dig', ['digging stick'], 'ground', 'a hole to store my food'], ['put', ['nuts'], 'ground', 'keep them here for tomorrow'], ['cover', ['nuts'], undefined, 'keep them dry'], ['stack', ['logs'], undefined, 'a pile of wood for the winter'], ['put', ['1 log'], 'logs', 'keep it from rolling'], ['stack', ['1 log'], '3 logs', 'so that it does not roll away'],
  ['stack', ['sticks'], undefined, 'keep them dry for the fire'], ['put', ['rope'], 'basket', 'keep it safe'], put('nuts', 'basket'), put('nuts'), put('fruit', 'ground'), put('fish', 'the drying rack'), put('flour', 'basket'), put('rope', 'basket'), put('basket', 'ground'), put('grain', 'basket'),
  // dry, hang
  ['spread', ['fruit'], undefined, 'dry them in the shade'], ['spread', ['nuts'], undefined, 'dry them in the sun'], ['spread', ['nuts'], 'ground', 'let them dry under the tree'], ['spread', ['fruit'], 'grass', 'dry them so that I have food in the winter'], ['lay', ['fruit'], 'flat stone', 'dry in the sun'], ['hang', ['fish'], 'drying rack'], ['hang', ['fish'], 'drying rack', 'dry it for the winter'], ['dry', ['fish'], 'drying rack'], ['dry', ['fruit']],
  ['dry', ['nuts'], undefined, 'keep them for the winter'], ['dry', ['herbs'], 'drying rack'], ['hang', ['herbs'], undefined, 'dry them'], ['hang', ['rope'], 'tree'], ['hang', ['basket'], 'tree', 'keep it away from the animals'], ['hang', ['herbs'], 'tree', 'dry in the wind'], ['spread', ['grass'], undefined, 'dry it for my bed'], ['dry', ['grass'], undefined, 'for the fire'], ['spread', ['berries'], 'bark', 'dry them in the sun'],
  // give, throw
  ['throw', ['nuts'], 'dog', 'under the tree'], ['throw', ['1 nut'], undefined, 'to the dog under the tree'], ['give', ['fish'], 'dog'], ['give', ['1 fish'], 'horse'], ['feed', ['fruit'], 'horse'], ['give', ['nuts'], undefined, 'to the dog'], ['offer', ['fruit'], 'horse', 'a good one for it'], ['throw', ['stick'], undefined, 'for the dog'], { do: 'offer_food', animal: 'dog' }, { do: 'offer_food', animal: 'horse' }, ['put', ['grass'], undefined, 'food for the horse'], put('fish', 'near the dog'),
  // take, pull, gather
  ['take', ['pole'], 'small tree'], ['take', ['pole', 'small tree']], ['cut', ['small tree'], undefined, 'a pole'], ['take', ['sticks'], 'tree'], ['pull', ['branch'], 'small tree', 'a stick for the fire'], ['pull', ['bark'], 'tree'], ['pull', ['vines'], 'tree', 'to tie poles'], ['take', ['bark'], 'small tree', 'for a rope'], ['take', ['fruit'], 'basket'], ['take', ['rope'], undefined, 'to carry it home'],
  gather('sticks from the small tree'), gather('sticks'), gather('4 sticks'), gather('nuts'), gather('fruit'), gather('stones'), gather('2 stones'), gather('logs'), gather('grass'), gather('ferns'), gather('leaves of the small tree'), gather('bark from the tree'), gather('wood'), gather('poles from the small tree'), gather('berries'), gather('grain'), gather('potatoes'), gather('clay'),
  { do: 'pick_up', thing: 'basket' }, { do: 'pick_up', thing: 'log' }, { do: 'pick_up', thing: 'stick' }, { do: 'pick_up', thing: '2 stones' }, { do: 'eat', what: 'nuts' }, { do: 'eat', what: 'herbs' },
  // tie, build
  ['tie', ['poles', 'vines'], undefined, 'a ladder to move heavy things up'], ['tie', ['3 poles', '2 vines'], undefined, 'a tripod to pull up heavy stones'], ['tie', ['poles', '3 vines'], undefined, 'a crane to pull heavy logs up'], ['tie', ['stick', 'flat stone', 'vine'], undefined, 'a hoe to move much earth'], ['tie', ['5 poles', '4 vines'], undefined, 'a watch tower, to see much more'], ['tie', ['4 poles', '4 vines'], undefined, 'a platform to carry heavy things'],
  ['build', ['4 poles', '4 vines'], undefined, 'a high seat, and I pull the wood up to it'], ['tie', ['3 poles', '3 vines'], undefined, 'a rack for my wood'], ['tie', ['2 poles', 'vine'], undefined, 'a longer pole'], ['tie', ['sticks', 'vine'], undefined, 'a bundle to carry home'], ['tie', ['rope'], 'tree', 'to hang things'], ['tie', ['rope'], 'basket', 'to carry it'], ['tie', ['logs', 'vines'], undefined, 'a bench'], ['weave', ['vines'], undefined, 'a net for fish'],
  ['tie', ['stick', 'vine'], undefined, 'a broom'], ['lean', ['sticks', 'pole'], undefined, 'a shelter'], ['stack', ['stones'], undefined, 'a tower'], ['stack', ['2 logs'], undefined, 'a seat'], ['put', ['stick'], 'tree', 'a mark'], ['tie', ['grass', 'stick'], undefined, 'a figure'],
  // dig, water, stones
  ['dig', ['ground'], undefined, 'a hole for a post'], ['dig', ['ground'], undefined, 'a hole for the fire'], ['dig', ['digging stick', 'ground'], undefined, 'clay'], ['dig', ['ground'], undefined, 'a path to my shelter'], ['spread', ['4 stones'], 'ground', 'a floor'], ['pour', ['water'], 'fire', 'put it out'], ['pour', ['water'], 'ground'], ['water', ['tree']], ['wash', ['fruit'], undefined, 'clean'],
  ['hit', ['nuts'], 'stone', 'open them to eat'], ['hit', ['flint', 'stone'], undefined, 'a sharp edge'], ['hit', ['stick'], 'stone', 'a point'], ['hit', ['log', 'stone'], undefined, 'split it'], ['rub', ['stick'], 'stone', 'a point'], ['press', ['clay'], undefined, 'a bowl'], ['press', ['grass'], 'shelter', 'close the crack'], ['roll', ['log'], undefined, 'to the fire'],
  ['burn', ['2 sticks'], 'fire'], ['cook', ['fish'], 'fire'], ['cook', ['nuts'], 'fire'], ['burn', ['log'], 'fire', 'keep warm'], ['throw', ['stone'], undefined, 'far away'], ['pull', ['fish trap']], ['pull', ['drying rack'], undefined, 'closer to the fire'], ['push', ['stones'], undefined, 'to the side'],
]
const TREE = treesNear(...LAND.at, 60).flatMap(o => Array.from({ length: 16 }, (_, i): Pt => [o.x + Math.sin(i * 0.393) * (o.trunk + 0.8), o.z + Math.cos(i * 0.393) * (o.trunk + 0.8)])).find(p => !blocked(...p) && connected(LAND.at, p) && Math.hypot(p[0] - LAND.at[0], p[1] - LAND.at[1]) > 8)!
const animal = (kind: Being['kind'], at: Pt, now: number): Being => ({ id: `${kind}.7`, kind, look: 0, path: [at, [at[0] + 0.001, at[1]]], start: now - 1000, pace: 0.7, then: 'look', until: now + 3 * HOUR, job: 'by him', home: at, nature: 'bold', born: now - 60 * DAY, span: 400 * DAY, trust: 90, gained: 0, day: 0, days: 9, good: 9, bad: 0, met: true, at: now, food: 40, warm: 90, fear: 0, poor: 0, seen: now, his: now - DAY } as Being)

/** One world for all of them, and each sentence begins in the same state. So all of them take some seconds. */
async function run(t: TestContext, also: string, says: readonly Say[] = DAYS, more: (h: ReturnType<typeof his>) => void = () => {}, at = TREE) {
  t.mock.method(Math, 'random', () => 0.42)
  const out: string[] = [], h = his(t, DRY, also), { w, s } = h, m = w.grown.matters!.matter, key = (k: string) => { const r = RAWS.find(r => r.is === k); return r ? m.add(r, w.now())!.id : k }, keys = (o: Have) => Object.fromEntries(Object.entries(o).map(([k, n]) => [key(k), n]))
  for (const r of RAWS) key(r.is)
  h.stand(at); h.holds(keys(PAWS)); heap(w, keys(BY)); fire(w, 12); thing(w, 'drying rack', { x: s.x - 1.6, z: s.z - 0.6, turn: 0 }); thing(w, 'fish trap', { x: s.x - 1, z: s.z + 1.4, turn: 0 })
  s.wild.next = w.now() + 99 * DAY // nothing new lies in the grass
  const first = structuredClone(w.state)
  for (const say of says) {
    for (const k of Object.keys(w.state)) if (!(k in first)) delete w.state[k as keyof State]
    Object.assign(w.state, structuredClone(first), { fires: first.fires.map(f => ({ ...f, until: w.now() + 12 * HOUR })) }); h.stand(at)
    w.grown.part<Pets>('pets')!.file.all = [animal('dog', [s.x + 1.4, s.z], w.now()), animal('horse', [s.x + 0.4, s.z + 1.9], w.now())]
    more(h); w.changed(); await h.clock.run(h.clock.now() + 1000); h.well()
    let input: Record<string, unknown>, name = 'try'
    if (Array.isArray(say)) { const [action, things, on, idea] = say; input = { action, things, ...(on && { on }), ...(idea && { idea }) } } else ({ do: name, ...input } = say)
    // what the horse lets fall lies there with the field, whatever he does
    const { says: hears } = await h.act(name, input), goods = (g: Record<string, { n: number }>) => Object.entries(g).map(([k, b]) => `${b.n} ${stuff(k).one}`).filter(o => !/dung/.test(o)).sort().join(', ')
    out.push([hears, `paws: ${goods(s.carry)}`, `ground: ${s.heaps.map(o => `${o.in ? 'in ' : ''}${goods(o.has)}`).filter(o => o).sort().join(' / ')}`, `built: ${s.built.map(b => `${b.name} ${b.left.toFixed(1)}`).join(', ')}`, `items: ${s.items.map(i => i.name).join()}`, `news: ${s.news.join(' ')}`].join('\n    '))
  }
  w.stop()
  return out
}
/** A new part has new words for his paws, so its answer can be another one where they knew no such word before. But nothing else is another. */
const NO_WORD = /^Your paws do not know how to [^\n]*/
let old: string[] | undefined
for (const also of [...PARTS, PARTS.join()]) test(`his days are the same with ${also}`, async t => {
  const was = old ??= await run(t, ''), is = await run(t, also), bad = DAYS.flatMap((say, i) => ((NO_WORD.test(was[i]!) ? was[i]!.replace(/^[^\n]*/, '') === is[i]!.replace(/^[^\n]*/, '') : was[i] === is[i]) ? [] : [`${JSON.stringify(say)}\n  off ${was[i]}\n  on  ${is[i]}`]))
  assert.equal(bad.length, 0, `\n${bad.join('\n')}`)
})
/** Only what is true after it, and not what he hears. */
const facts = (o: string) => o.replace(/^[^\n]*/, '').replace(/news:.*$/, '')
const differs = (was: string[], is: string[], says = DAYS) => says.flatMap((say, i) => (facts(was[i]!) === facts(is[i]!) ? [] : [`${JSON.stringify(say)}\n  off ${was[i]}\n  on  ${is[i]}`]))
test('a sled that stands beside him changes none of it', async t => {
  const h = his(t, DRY, 'cart'); h.stand(spot(3, 3, 2.2)); h.holds({}); heap(h.w, { pole: 6, vine: 6 }); await h.act('try', { action: 'tie', things: ['3 poles', '2 vines'], idea: 'a sled' })
  const sled = h.s.built.find(b => b.haul === 'sled')!, by = (o: typeof h) => { o.s.built = [...o.s.built, { ...sled, x: o.s.x + 1.2, z: o.s.z - 1.2, id: 'b999' }] }; h.w.stop()
  const bad = differs(await run(t, '', DAYS, by), await run(t, 'cart', DAYS, by)); assert.equal(bad.length, 0, `\n${bad.join('\n')}`)
})
test('a small tree that he planted stays in the earth, whatever else he does beside it', async t => {
  const trees: string[] = [], says = DAYS.filter(o => !Array.isArray(o) || o[0] !== 'water'), by = (o: ReturnType<typeof his>) => { const p = o.w.grown.part<Plants>('plant'), now = o.w.now(); if (!p) return; trees.push(p.file.all.map(o => o.id).join()); p.file.all = [{ id: 'p1', kind: 'nut', x: o.s.x + 0.9, z: o.s.z - 0.9, turn: 0, size: 1, up: 8, at: now, grew: now, wet: now }] }
  const bad = differs(await run(t, '', says, by), await run(t, 'plant', says, by), says); assert.equal(bad.length, 0, `\n${bad.join('\n')}`); assert(trees.length > 100); assert(trees.every((o, i) => o === (i ? 'p1' : '')), trees.join())
})
/** A free place beside it. */
const round = (all: { x: number; z: number; r: number }[], far: number): Pt => all.flatMap(o => Array.from({ length: 16 }, (_, i): Pt => [o.x + Math.sin(i * 0.393) * (o.r + far), o.z + Math.cos(i * 0.393) * (o.r + far)])).find(p => !blocked(...p) && connected(LAND.at, p))!
const PLACES: [string, string, Pt][] = [
  ['a rock with a crack', 'stone', round(rocksNear(...LAND.at, 140).filter(r => hasCrack(r) && !tooSmall(r) && !tooLarge(r)), 0.9)], ['the lake', 'boat', [...new Sea(149, -15.5).all()].map(o => landing(o.at)).find((p): p is Pt => !!p)!],
  ['the tree of the bees', 'bees', round(beeTreesNear(...LAND.at, 400).map(o => ({ x: o.x, z: o.z, r: o.trunk })), 0.8)],
]
for (const [name, also, at] of PLACES) test(`beside ${name} his days are the same with ${also}`, async t => {
  const bad = differs(await run(t, '', DAYS, undefined, at), await run(t, also, DAYS, undefined, at)); assert.equal(bad.length, 0, `\n${bad.join('\n')}`)
})
