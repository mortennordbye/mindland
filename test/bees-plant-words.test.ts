/** The words of a small language model: the old acts are the same with and without "bees" and "plant", and his words for the new things lead there. No tool is new. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { World } from '../src/server/world.ts'
import { beeTreesNear, CANDLE, COMB, HONEY, LOG, WAX } from '../src/shared/bees.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { growsIn, setGrow } from '../src/shared/grow.ts'
import { blocked, type Pt } from '../src/shared/land.ts'
import { SORTS } from '../src/shared/planted.ts'
import { allSeen } from '../src/shared/seen.ts'
import { fire, heap, LAND, spot, thing } from './home.ts'

const BASE = 'drive,needs,pace,sense,matter,laws', START = Date.UTC(2027, 5, 1) + 9 * HOUR, FREE = spot(6, 0, 1.6)
const TREE = beeTreesNear(...LAND.at, 400).flatMap(o => { for (let i = 0; i < 16; i++) { const p: Pt = [o.x + Math.sin(i * 0.393) * (o.trunk + 0.8), o.z + Math.cos(i * 0.393) * (o.trunk + 0.8)]; if (!blocked(...p)) return [p] } return [] })[0]!
type Say = [action: string, things?: string[], on?: string, idea?: string]
const HAS = { nuts: 6, fruit: 3, stick: 14, grass: 12, seeds: 4, carrots: 3, fish: 2, berries: 6, thread: 2, clay: 6, bark: 4, 'stone axe': 1, log: 1, stone: 4, basket: 1, 'dried fish': 1, herbs: 2 }
async function say(t: TestContext, grow: string, [action, things = [], on, idea]: Say, more: { bees?: boolean; new_?: boolean; swarm?: boolean; at?: Pt } = {}): Promise<{ says: string; w: World }> {
  const dir = mkdtempSync(join(tmpdir(), 'ai-words-')); setGrow(growsIn(grow)); const w = new World(dir), at = more.at ?? (more.bees ? TREE : FREE)
  t.after(() => { w.stop(); rmSync(dir, { recursive: true, force: true }) })
  Object.assign(w.state, { seen: allSeen(), born: START - 15 * DAY, x: at[0], z: at[1], heading: 0 }); Object.assign(w.state.body, { food: 60, water: 60, warm: 90, sleep: 90, health: 100, fear: 0, hurt: 0, sick: 0, at: w.now() })
  heap(w, { ...HAS }); fire(w); if (!more.bees && !more.new_) thing(w, 'garden bed', { x: at[0] - 1.6, z: at[1], turn: 0 })
  if (more.new_) for (const k of [COMB, HONEY, WAX, CANDLE, LOG, SORTS.oak.seed, SORTS.pine.seed, SORTS.apple.seed, SORTS.nut.shoot]) heap(w, { [w.grown.matters!.kindOf(k, w.now())!]: 3 })
  const says = action === 'gather' ? w.making.tries.gather(things[0]) : w.making.tries.attempt({ action, things, ...(on && { on }), ...(idea && { idea }) }); w.stop()
  return { says, w }
}

const OLD: Say[] = [
  ['gather', ['apples']], ['gather', ['fruit']], ['pick', ['apples'], 'the tree'], ['eat', ['nuts']], ['eat', ['fruit']], ['bury', ['nuts'], 'the ground', 'keep them for the winter'], ['bury', ['nuts']], ['hide', ['nuts'], 'under leaves'], ['dig', ['a hole'], 'the ground', 'store the nuts'],
  ['plant', ['carrot seeds']], ['plant', ['carrot seeds'], 'the garden bed'], ['sow', ['carrot seeds'], 'the bed'], ['dig', ['a hole']], ['dig', ['the ground'], undefined, 'find worms'], ['light', ['a fire']], ['light', ['sticks', 'grass'], undefined, 'make a fire'], ['smoke', ['fish'], 'the fire'], ['smoke', ['fish'], 'the fire', 'keep it for the winter'],
  ['burn', ['grass']], ['burn', ['sticks'], 'the fire'], ['dry', ['fish'], 'the sun'], ['comb', ['fur'], undefined, 'get it clean'], ['cut', ['the tree']], ['cut', ['log'], undefined, 'make boards'], ['weave', ['grass'], undefined, 'a basket'], ['make', ['basket'], undefined, 'carry berries'], ['put', ['berries'], 'the basket'], ['put', ['nuts'], 'the basket'],
  ['water', ['the garden']], ['pour', ['water'], 'the garden bed'], ['build', ['sticks'], undefined, 'a fence round the garden'], ['take', ['bark'], 'the tree'], ['gather', ['sticks']], ['gather', ['nuts']], ['gather', ['grass']], ['shake', ['the tree'], undefined, 'fruit falls down'], ['press', ['clay'], undefined, 'a bowl'], ['tie', ['stick', 'thread'], undefined, 'a tool'], ['pull', ['the grass']], ['crush', ['berries']], ['open', ['nuts'], 'stone'], ['hit', ['nuts'], 'stone', 'crack them'], ['cook', ['fish'], 'the fire'], ['throw', ['stone'], 'the water'], ['climb', ['the tree']], ['dig', ['clay'], 'the bank'],
]
test('the old acts stay as they were', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START })
  for (const bees of [false, true]) for (const o of OLD) { const was = (await say(t, BASE, o, { bees })).says, is = (await say(t, `${BASE},bees,plant`, o, { bees })).says; assert.equal(is, was, JSON.stringify(o)) }
  setGrow([])
})

const BEES: [Say, RegExp][] = [
  [['take', ['honeycomb'], 'the bee tree'], /honeycomb/], [['take', ['honey'], 'the hole in the tree'], /honeycomb/], [['gather', ['honey']], /honeycomb/], [['gather', ['honeycomb']], /honeycomb/], [['reach', ['the honey'], 'the hole'], /honeycomb/], [['cut', ['a piece of honeycomb'], 'the oak'], /honeycomb/], [['get', ['2 honeycombs'], 'the bees'], /honeycomb/], [['steal', ['the honey'], 'the bees'], /honeycomb/],
  [['smoke', ['grass'], 'the bees'], /grey smoke goes up/], [['burn', ['grass'], 'the bees', 'smoke makes them quiet'], /grey smoke goes up/], [['smoke', ['the bees'], undefined, 'with burning grass'], /grey smoke goes up/], [['hold', ['smoking grass'], 'the hole of the bees'], /grey smoke goes up/], [['poke', ['the bees'], 'stick'], /The bees sit still|sting/],
]
const MADE: [Say, RegExp][] = [
  [['press', ['honeycomb']], /honey runs out/], [['melt', ['honeycomb'], 'the fire'], /honey runs out/], [['dip', ['thread', 'wax'], undefined, 'make a candle'], /You have \d+ candle/], [['make', ['candle'], undefined, 'light for the night'], /You have \d+ candle/], [['roll', ['wax'], 'thread', 'a candle'], /You have \d+ candle/], [['light', ['candle']], /The string takes the flame/], [['burn', ['the candle'], 'the fire'], /The string takes the flame/],
  [['cut', ['log'], undefined, 'hollow it out'], /The log is hollow now/], [['put', ['hollow log'], 'the ground', 'a home for the bees'], /Nothing lives in it/], [['put', ['basket'], undefined, 'a hive for bees'], /Nothing lives in it/],
  [['plant', ['acorn']], /lay the acorn/], [['plant', ['an acorn'], 'the ground'], /lay the acorn/], [['bury', ['acorn']], /lay the acorn/], [['put', ['acorn'], 'the earth', 'a tree could grow'], /lay the acorn/], [['plant', ['pine seed'], 'the clearing'], /lay the pine seed/], [['sow', ['apple pip']], /lay the apple pip/], [['plant', ['apple seeds'], 'near my home'], /lay the apple pip/], [['plant', ['a tree']], /You (dig a small hole|set the)/], [['plant', ['nuts']], /lay the nut/], [['plant', ['a nut'], 'the ground'], /lay the nut/], [['bury', ['nut'], 'the earth', 'grow a nut tree'], /lay the nut/], [['plant', ['nut shoot']], /It stands by itself/], [['put', ['the nut shoot'], 'a hole in the ground'], /It stands by itself/],
  [['cut', ['fruit'], undefined, 'look for seeds'], /small brown seeds/], [['take', ['seeds'], 'the fruit'], /small brown seeds/],
]
test('his words for the new things lead there', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START }); const wrong: string[] = []
  for (const [all, bees] of [[BEES, true], [MADE, false]] as const) for (const [o, r] of all) { const { says } = await say(t, `${BASE},bees,plant`, o, { bees, new_: !bees }); if (!r.test(says)) wrong.push(`${JSON.stringify(o)}: ${says}`) }
  setGrow([]); assert.deepEqual(wrong, [])
})
test('there are enough of them, and half of them are old', () => { assert.ok(OLD.length + BEES.length + MADE.length >= 60 && OLD.length >= 38, `${OLD.length} ${BEES.length + MADE.length}`) })
test('with the boat: at the water a log becomes a boat, and with a word about bees it is for them', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START }); const grow = `${BASE},boat,bees`
  assert.match((await say(t, grow, ['cut', ['log'], undefined, 'hollow it out'])).says, /You scrape on the fresh wood/)
  assert.match((await say(t, grow, ['cut', ['log'], undefined, 'hollow it out for the bees'])).says, /The log is hollow now/)
  setGrow([])
})
