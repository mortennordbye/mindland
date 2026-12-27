/** The words of a small model for the field of "farm": many ways to say one thing, and no new word takes over an old act. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, test, type TestContext } from 'node:test'
import { fire, heap, LAND, SEED, spot, thing } from './home.ts'
import { Virtual } from '../tools/virtual.ts'
import type { Farm } from '../src/server/farm.ts'
import { slots } from '../src/server/farm-fence.ts'
import { FARM_KINDS, type FarmStuff } from '../src/server/farm-stuff.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { setGrow, type Grow } from '../src/shared/grow.ts'
import { openLand } from '../src/shared/terrain.ts'

type Say = [action: string, things: string[], more?: { on?: string; where?: string; idea?: string }]
const BASE: Grow[] = ['drive', 'needs', 'pace', 'sense', 'matter', 'laws']
afterEach(() => { setGrow([]); openLand(LAND) })
function world(t: TestContext, grow: Grow[]) {
  setGrow(grow); process.env.SEED = String(SEED)
  const dir = mkdtempSync(join(tmpdir(), 'ai-words-')), clock = new Virtual(Date.UTC(2026, 10, 2, 1)), w = new World(dir, clock.now, clock), s = w.state, [x, z] = spot(6, 4), farm = w.grown.part<Farm>('farm')
  t.after(() => { w.stop(); rmSync(dir, { recursive: true, force: true }) })
  s.born = clock.now() - 14 * DAY; s.woke = clock.now() - HOUR; Object.assign(s, { x, z, heading: 0, activity: { kind: 'idle' }, carry: {} })
  const bed = thing(w, 'garden bed', { x, z: z + 1.4, turn: 0 }); w.changed()
  /** Says it, and then all is as it was before. */
  const says = (o: Say | string): [says: string, event: string] => {
    const was = structuredClone({ rows: s.rows, heaps: s.heaps, carry: s.carry, built: s.built, fires: s.fires, ways: s.ways, news: s.news, x: s.x, z: s.z, heading: s.heading, made: s.made, taken: s.taken }), file = farm && structuredClone(farm.file), t = w.making.tries
    const r = typeof o === 'string' ? t.gather(o) : t.attempt({ action: o[0], things: o[1], ...o[2] }), a = s.activity
    Object.assign(s, was, { activity: { kind: 'idle' } }); if (farm) { Object.assign(farm.file, file); if (!file!.doing) delete farm.file.doing }
    return [r, a.kind === 'try' ? a.then.event : a.kind]
  }
  return { w, s, bed, farm: farm!, clock, says, key: (is: FarmStuff) => farm!.stuff.key(is, true)! }
}
const all = (a: ReturnType<typeof world>) => heap(a.w, { ...Object.fromEntries((Object.keys(FARM_KINDS) as FarmStuff[]).filter(k => !k.startsWith('cooked') && k !== 'flat bread' && k !== 'dry beans').map(k => [a.key(k), 6])), beans: 4, 'flat stone': 2, stone: 2, 'sharp stone': 1, 'digging stick': 1, pot: 1, stick: 10, vine: 8, grass: 5 })
const check = (a: ReturnType<typeof world>, of: [Say | string, string][]) => assert.deepEqual(of.map(([o, e]) => [JSON.stringify(o), a.says(o)[1].includes(e) ? e : a.says(o).join(' ')]), of.map(([o, e]) => [JSON.stringify(o), e]))

test('to sow, in many words', t => {
  const a = world(t, [...BASE, 'farm']); all(a)
  check(a, [
    [['plant', ['potatoes'], { idea: 'potatoes in the garden' }], 'Planted potatoes'], [['plant', ['2 potatoes'], { on: 'garden bed' }], 'Planted potatoes'], [['plant', ['handful of beans'], { on: 'the garden bed', idea: 'beans to grow' }], 'Planted beans'], [['plant', ['onions'], { on: 'the soil' }], 'Planted onions'],
    [['plant', ['cabbage seeds']], 'Planted cabbage'], [['plant', ['seeds of cabbage']], 'Planted cabbage'], [['press', ['carrot seeds'], { on: 'garden bed' }], 'Planted carrots'], [['spread', ['grain'], { on: 'the loose earth', idea: 'sow the grain' }], 'Planted grain'], [['use', ['carrot seeds'], { idea: 'sow them in a row' }], 'Planted carrots'],
    [['dig', ['potato'], { on: 'garden bed', idea: 'put it into the earth' }], 'Planted potatoes'], [['use', ['1 handful of grain'], { on: 'garden bed', idea: 'plant grain' }], 'Planted grain'], [['sow', ['onion seeds'], { where: 'left row' }], 'Planted onions'], [['plant', ['beans']], 'Planted beans'],
    [['throw', ['grain'], { on: 'garden bed', idea: 'sow it' }], 'Planted grain'], [['spread', ['seeds of carrots'], { on: 'the open row' }], 'Planted carrots'], [['press', ['beans'], { on: 'the dark earth', idea: 'let them grow' }], 'Planted beans'], [['use', ['dry ears of grain'], { on: 'garden bed', idea: 'sow' }], 'Planted grain'],
    [['use', ['digging stick'], { on: 'garden bed', idea: 'loosen the earth' }], 'Dug a row'],
    [['dig', [], { on: 'garden bed', idea: 'dig a row for seeds' }], 'Dug a row'], [['dig', ['digging stick'], { on: 'garden bed', idea: 'a row in the soil' }], 'Dug a row'],
  ])
})
test('to weed, to harvest, to keep seeds and to feed the earth, in many words', t => {
  const a = world(t, [...BASE, 'farm']); all(a)
  const stands = (grown: number) => { a.s.rows = [a.key('potato'), 'beans', a.key('grain ears')].map(what => ({ planted: a.clock.now(), grown, wet: 1, old: 0, size: 0.5, what: what as 'beans' })); a.w.changed(); a.farm.file.beds[a.bed.id]!.weeds = 0.7 }
  stands(1)
  check(a, [
    [['use', ['weeds'], { idea: 'weed the garden' }], 'Pulled weeds'], [['cut', ['weeds'], { on: 'garden bed' }], 'Pulled weeds'], [['dig', [], { on: 'garden bed', idea: 'pull out the weeds' }], 'Pulled weeds'], [['weed', []], 'Pulled weeds'], ['weeds', 'Pulled weeds'], ['the weeds in the garden', 'Pulled weeds'],
    [['dig', ['potatoes'], { on: 'garden bed' }], 'Harvested'], [['dig', ['digging stick'], { on: 'the potatoes', idea: 'dig up the potatoes' }], 'Harvested'], [['cut', ['grain'], { on: 'garden bed' }], 'Harvested'], [['cut', ['ripe grain'], { idea: 'harvest the grain' }], 'Harvested'], [['use', ['sharp stone'], { on: 'the grain in the garden', idea: 'cut the grain' }], 'Harvested'],
    [['use', ['beans'], { on: 'garden bed', idea: 'harvest the ripe beans' }], 'Harvested'], [['harvest', []], 'Harvested'], ['ripe potatoes', 'Harvested'], ['beans', 'Harvested'], ['ears of grain', 'Harvested'],
    [['use', ['grain'], { on: 'garden bed', idea: 'save the best seeds' }], 'Kept seeds'], [['cut', ['potatoes'], { idea: 'keep the largest for seeds' }], 'Kept seeds'],
    [['spread', ['dung'], { on: 'garden bed' }], 'Scattered dung'], [['spread', ['ash'], { on: 'the garden bed', idea: 'to feed the soil' }], 'Scattered ash'], [['use', ['dung'], { on: 'the soil of the garden' }], 'Scattered dung'], [['dig', ['dung'], { on: 'garden bed' }], 'Scattered dung'],
  ])
  stands(0.7)
  for (const o of [['cut', ['grain'], { on: 'garden bed' }], ['dig', ['potatoes'], { on: 'garden bed' }], ['harvest', ['beans']]] as Say[]) assert.match(a.says(o)[0], /still small|You leave them|nothing hard in them/, JSON.stringify(o))
  assert.equal(a.says(['dig', [], { on: 'garden bed', idea: 'a second garden bed' }])[1], 'work')
})
test('from the ear to the bread, in many words', t => {
  const a = world(t, [...BASE, 'farm']); all(a); fire(a.w)
  const none = 'It did not work'
  check(a, [
    [['hit', ['dry grain ears'], { on: 'flat stone', idea: 'thresh the grain' }], 'Threshed'], [['rub', ['dry ears of grain']], 'Threshed'], [['use', ['ears of grain'], { idea: 'get the grains out' }], none], [['rub', ['grain'], { on: 'flat stone', idea: 'grind it to flour' }], 'Crushed grain'], [['press', ['grain', 'stone', 'flat stone'], { idea: 'flour' }], 'Crushed grain'], [['hit', ['grain', 'stone']], 'Crushed grain'],
    [['press', ['flour'], { idea: 'dough with water' }], none], [['cook', ['flour'], { idea: 'bread' }], none], [['cook', ['dough'], { on: 'flat stone', idea: 'flat bread' }], 'Baked'], [['cook', ['dough'], { on: 'the ash' }], 'Baked'], [['spread', ['dough'], { on: 'hot flat stone', idea: 'bake bread' }], 'Baked'], [['burn', ['dough']], 'Baked'], [['use', ['dough'], { on: 'the fire' }], 'Baked'],
    [['cook', ['potatoes']], 'Cooked potatoes'], [['cook', ['2 onions', 'cabbage']], 'Cooked onions'], [['cook', ['potato', 'pot'], { idea: 'soup' }], 'Cooked potatoes'], [['spread', ['potatoes'], { on: 'the fire' }], 'Cooked potatoes'],
    [['dry', ['grain ears'], { where: 'in the sun' }], 'Dried grain ears'], [['hang', ['grain ears'], { idea: 'dry the grain' }], 'Dried grain ears'], [['spread', ['beans'], { on: 'grass', idea: 'to dry in the sun' }], 'Dried beans'], [['hang', ['beans'], { idea: 'dry them in the wind' }], 'Dried beans'], [['dry', ['beans']], 'Dried beans'],
  ])
  thing(a.w, 'stone basin', { x: a.s.x - 1, z: a.s.z, turn: 0 }, { water: 1 })
  check(a, [[['press', ['flour', 'water']], 'Made dough'], [['press', ['flour'], { idea: 'mix it with water to a dough' }], 'Made dough'], [['use', ['flour', 'water'], { on: 'pot' }], 'Made dough'], [['cook', ['flour', 'water'], { idea: 'bread' }], 'Made dough']])
})
test('the fence, in many words', t => {
  const a = world(t, [...BASE, 'farm']); all(a)
  for (const o of [['tie', ['3 sticks', '4 vines'], { idea: 'a fence round the garden to keep animals out' }], ['weave', ['6 sticks', '4 vines'], { on: 'the ground', idea: 'a fence for the cow, a pen' }], ['tie', ['3 sticks', '4 vines'], { idea: 'fence' }], ['hit', ['3 sticks', '4 vines'], { on: 'the ground beside the garden bed', idea: 'fence in the potatoes' }]] as Say[]) assert.equal(a.says(o)[1], 'work', JSON.stringify(o))
  const r = { id: 'rx', x: a.bed.x, z: a.bed.z, turn: 0, w: 3.2, d: 1.6, bed: a.bed.id }
  for (const p of slots(r)) thing(a.w, 'fence', p)
  a.farm.file.rings.push(r); a.w.changed()
  check(a, [[['use', ['fence'], { idea: 'open the fence' }], 'Opened'], [['lean', ['fence'], { idea: 'swing the gate open' }], 'Opened'], [['use', ['gate'], { on: 'fence', idea: 'open it' }], 'Opened'], [['cut', ['fence'], { idea: 'break it' }], 'It did not work']])
})

const OLD: Say[] = [
['plant',['seeds']],['plant',['seeds'],{on:'garden bed'}],['spread',['seeds'],{on:'garden bed'}],['press',['seeds'],{on:'the soil'}],['dig',['seeds'],{on:'garden bed'}],['plant',['berries']],['plant',['nuts'],{on:'garden bed'}],['plant',['roots'],{on:'garden bed'}],['plant',['stick'],{on:'garden bed'}],['plant',['mushrooms']],
['dig',[]],['dig',[],{idea:'a hole'}],['dig',[],{idea:'a garden bed'}],['dig',[],{idea:'another garden bed'}],['dig',['digging stick'],{idea:'a new garden bed for seeds'}],['dig',[],{on:'the ground',idea:'a deep pit'}],['dig',[],{idea:'roots'}],['dig',[],{on:'the grass',idea:'worms'}],
['cook',['carrots']],['cook',['roots']],['cook',['beans']],['cook',['carrots','beans','pot'],{idea:'soup'}],['cook',['fish']],['cook',['seeds']],['burn',['stick']],['burn',['grass']],['spread',['roots'],{on:'the fire'}],['cook',['berries']],
['dry',['herbs']],['dry',['berries'],{where:'in the sun'}],['hang',['fish']],['hang',['herbs'],{on:'drying rack'}],['dry',['grass']],['dry',['carrots']],['dry',['roots']],['spread',['berries'],{on:'flat stone',idea:'dry them'}],
['rub',['stick','stick'],{idea:'fire'}],['rub',['stone','flat stone']],['rub',['berries']],['rub',['roots'],{on:'flat stone',idea:'flour'}],['rub',['seeds'],{on:'flat stone',idea:'grind them'}],['hit',['nuts','stone']],['hit',['seeds','stone']],['hit',['stone','flint']],['press',['clay']],['press',['clay','sand'],{idea:'mix'}],['press',['berries']],['press',['roots','water'],{idea:'dough'}],['press',['charcoal'],{on:'bark'}],
['tie',['stick','vine']],['tie',['3 sticks','4 vines'],{idea:'a fence'}],['weave',['6 grass']],['weave',['4 vines'],{idea:'basket'}],['stack',['2 stones']],['stack',['5 stones'],{idea:'a figure'}],['lean',['stick'],{on:'tree'}],['spread',['grass'],{idea:'a bed'}],['spread',['fern'],{on:'the ground'}],['throw',['stone']],['throw',['seeds']],['cut',['vine']],['cut',['grass']],['cut',['stick'],{idea:'a spear'}],['cut',['long grass'],{idea:'clear the weeds from my path'}],['cut',['bark']],['press',['fern'],{on:'garden bed',idea:'cover the soil'}],['spread',['charcoal'],{on:'garden bed'}],['use',['grass'],{idea:'a hat'}],['use',['stick'],{on:'garden bed',idea:'mark the row'}],['use',['pot'],{idea:'water the plants'}],['stroke',['the dog']],['use',['stick'],{idea:'open the box'}],['float',['stick']],['roll',['stone']],['use',['vine'],{idea:'close the door'}],['use',['beans'],{idea:'necklace'}],['hang',['beans']],['plant',['beans']],['rub',['stick'],{idea:'smooth along the grain'}],['cut',['stick'],{on:'the grain of the wood'}],['press',['grains of sand']]]
const TAKES = ['roots','seeds','stick','berries','carrots','beans','long grass','','potatoes','grain','sand','weeds','ash','water','vines and grass','flowers']

test('old acts have their old answers, before and after he has the new kinds', t => {
  const real = Math.random; Math.random = () => 0.42; t.after(() => { Math.random = real })
  const OWN = new Set(['["plant",["beans"]]', '"weeds"']), run = (grow: Grow[], kinds: boolean) => {
    const a = world(t, grow)
    if (kinds) for (const k of Object.keys(FARM_KINDS) as FarmStuff[]) a.key(k)
    heap(a.w, { seeds: 5, berries: 5, nuts: 5, roots: 5, mushrooms: 3, stick: 20, vine: 12, grass: 12, fern: 10, herbs: 4, fish: 2, carrots: 4, beans: 4, stone: 6, 'flat stone': 1, flint: 1, clay: 4, charcoal: 2, bark: 3, 'digging stick': 1, 'sharp stone': 1, pot: 1 }); fire(a.w)
    return [...OLD, ...TAKES].filter(o => !OWN.has(JSON.stringify(o))).map(o => `${JSON.stringify(o)} ${a.says(o).join(' ').replace(' within reach that you can take.', ' within reach.')}`)
  }
  const was = run(BASE, false); assert(was.length > 90); assert.deepEqual(run([...BASE, 'farm'], false), was); assert.deepEqual(run([...BASE, 'farm'], true), was)
})
