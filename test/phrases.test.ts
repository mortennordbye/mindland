/**
 * Plain words and what they lead to: one line for each. A new form or a new word in craft.ts can take a phrase away from another form, and nobody sees it. Here it is seen.
 * What stands there before (on) is whole, and is beside him. The last word of a line: a form that begins ("shelf"), a thing for his paws ("rope"), "own" for a thing of his own, "work" for a job in the ground, "whole" for "it is whole", and "-" when nothing begins.
 */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { heap, spot, thing } from './home.ts'
import { World } from '../src/server/world.ts'
import type { FormName, Have } from '../src/shared/craft.ts'
import { setGrow } from '../src/shared/grow.ts'

type Line = [action: string, has: Have, on: string, idea: string, leads: string]
const stick = 6, grass = 8, vine = 2, pole = 3, board = 3, stone = 6
const LINES: Line[] = [
  // racks and shelves
  ['tie', { stick, vine }, '', 'a rack of sticks to dry fish on', 'drying rack'], ['tie', { stick, grass: 3 }, '', 'a drying rack', 'drying rack'], ['build', { stick, vine }, '', 'a stand to dry fish on', 'drying rack'], ['weave', { stick, grass: 4 }, '', 'a rack for herbs', 'drying rack'],
  ['tie', { pole, vine }, '', 'a drying rack formed into a tall frame', 'drying rack'], ['tie', { stick, vine }, '', 'somewhere to dry my herbs', 'drying rack'], ['lay', { stick, vine }, '', 'a grid of sticks to dry herbs on', 'drying rack'], ['tie', { stick: 3 }, '', 'a rack of crossed sticks to dry food on', '-'],
  ['tie', { board, pole: 2, vine }, '', 'a rack for my tools', 'shelf'], ['tie', { board, pole: 2, vine }, '', 'a shelf for pots', 'shelf'], ['tie', { board, pole: 2, vine }, '', 'a shelf to keep dried fish on', 'shelf'], ['tie', { board, pole: 2, vine }, '', 'a rack to put stones on', 'shelf'],
  // work on a rack that is whole, one more rack, and what hangs on it
  ['tie', { stick: 4, rope: 1 }, 'drying rack', 'sticks lashed across the drying rack so they hold', 'whole'], ['tie', { stick: 4, grass: 3 }, 'drying rack', 'bind the drying rack so it does not slide apart', 'whole'], ['lean', { pole: 1 }, 'drying rack', 'a pole across the top of the rack', 'whole'], ['weave', { stick: 2, grass: 3 }, 'drying rack', 'a finished drying rack with a woven side', 'whole'],
  ['tie', { stick, vine }, 'drying rack', 'a second drying rack', 'drying rack'], ['tie', { stick, vine }, 'drying rack', 'two more racks to dry fish', 'drying rack'], ['tie', { stick, vine }, 'drying rack', 'another rack for herbs', 'drying rack'], ['spread', { grass: 3 }, 'drying rack', 'across the rack to dry it for my bed', '-'], ['hang', { fish: 2 }, 'drying rack', 'fish that dries in the wind', '-'], ['stack', { stick: 4 }, 'drying rack', '', '-'],
  // tables, benches, boxes
  ['build', { board, pole: 2, vine }, '', 'a low table to eat at', 'table'], ['tie', { board, pole: 2, vine }, 'table', 'a small table for my guests', 'table'], ['tie', { board, pole: 2, vine }, 'table', 'two tables', 'table'], ['tie', { board, vine }, 'table', 'bind the table so that it stands firm', 'whole'], ['stack', { nuts: 3 }, 'table', 'nuts on the table to eat', '-'], ['stack', { stone: 2 }, 'table', 'stones on the table', 'figure'],
  ['tie', { log: 1, pole: 2, vine: 1 }, '', 'a bench by the fire', 'bench'], ['tie', { log: 1, pole: 2, vine: 1 }, 'bench', 'a bench on the other side of the fire', 'bench'], ['tie', { log: 1, vine: 1 }, 'bench', 'finish the bench, bound firmly', 'whole'], ['make', { board: 1, pole: 2, vine: 1 }, '', 'a stool', 'chair'], ['build', { board, pole: 2, vine }, '', 'something to sit on', 'chair'],
  ['tie', { board: 6, vine: 1 }, '', 'a box for my nuts', 'box'], ['tie', { board: 6, vine: 1 }, '', 'a chest to store dry food', 'box'], ['stack', { nuts: 3 }, 'box', 'nuts in the box', '-'], ['build', { pole: 6, stick: 14, board: 6, bark: 8, vine: 4 }, '', 'a small house on legs for my food', 'storehouse'], ['tie', { pole: 6, stick: 14, board: 6, bark: 8, vine: 4 }, '', 'a storehouse for fish and nuts', 'storehouse'],
  // to lie on
  ['spread', { leaves: 8 }, '', 'a nest to sleep in', 'bed of leaves'], ['make', { grass: 6 }, '', 'a soft bed', 'bed of leaves'], ['weave', { grass }, '', 'a mat of long grass woven into one another', 'bed of leaves'], ['weave', { grass }, '', 'a thick mat woven into a round shape', 'bed of leaves'], ['weave', { reed: 8 }, '', 'a sleeping mat', 'bed of leaves'], ['tie', { pole: 5, grass: 6, vine }, '', 'a bed on legs, off the cold ground', 'bed'], ['make', { grass: 3 }, '', 'something warm to lie on', 'bed of leaves'],
  // shelter and roof
  ['lean', { stick: 8, pole: 1 }, '', 'a small roof against the rain', 'frame'], ['lean', { stick: 10, pole: 1 }, '', 'a shelter beside the tree', 'frame'], ['build', { stick: 10, pole: 1 }, '', 'a hut', 'frame'], ['build', { stick: 10, pole: 1 }, '', 'a place to hide from the rain', 'frame'], ['build', { stick: 10, pole: 1 }, '', 'a windbreak', 'frame'], ['lean', { stick: 10, pole: 1 }, '', 'a dry place to sleep', 'frame'], ['tie', { stick: 10, pole: 1, vine }, '', 'a tent of sticks', 'frame'],
  // fences and walls
  ['tie', { stick, vine }, '', 'a fence round my garden', 'fence'], ['weave', { stick: 8, vine: 3 }, '', 'a fence of sticks woven into one another', 'fence'], ['dig', { stick, vine: 1 }, '', 'a fence of sticks', 'fence'], ['stack', { stone: 8 }, '', 'a stone wall to stop the wind', 'wall'],
  // stones
  ['stack', { stone }, '', 'a ring of stones for a fire', 'figure'], ['spread', { stone }, '', 'a fire place', 'figure'], ['lay', { stone }, '', 'a circle of stones to keep the fire in', 'figure'], ['stack', { stone: 3 }, '', 'a tower', 'figure'], ['spread', { 'flat stone': 4 }, '', 'a path to the stream', '-'], ['spread', { board: 8 }, '', 'a dry floor', 'floor'], ['stack', { stone, clay: 3 }, '', 'a basin that holds rain water', 'stone basin'],
  // ropes, thread, baskets
  ['twist', { vine: 3 }, '', 'a long rope for climbing', 'rope'], ['tie', { vine: 3 }, '', 'a strong rope wound into a loop', 'rope'], ['weave', { grass: 4 }, '', 'a line for drying fish', 'rope'], ['tie', { grass: 4 }, '', 'a long string to hang herbs on', 'rope'], ['tie', { grass: 5 }, '', 'long grass twisted into a rope', 'rope'], ['tie', { grass: 5 }, '', 'long grass twisted into a thread', 'thread'],
  ['weave', { reed: 8 }, '', 'a basket to carry nuts', 'basket'], ['weave', { vine: 8 }, '', 'a container for food', 'basket'], ['weave', { grass: 8 }, '', 'a bag for berries', 'basket'], ['weave', { vine: 8 }, '', 'a basket shaped into a bowl', 'basket'], ['make', { vine: 8 }, '', 'something to carry nuts in', 'basket'], ['weave', { reed: 8 }, '', 'vines woven into a basket', 'basket'], ['weave', { vine: 8 }, '', 'a fishing net', 'basket'], ['weave', { vine: 8 }, '', 'a net to catch fish', 'basket'],
  // to wear
  ['weave', { grass: 5 }, '', 'a hat', 'own'], ['weave', { grass: 5 }, '', 'a hat made to my size', 'own'], ['weave', { grass: 5 }, '', 'a hat woven to my head', 'own'], ['make', { grass: 5 }, '', 'a hat', 'own'], ['weave', { grass: 12 }, '', 'a cloak', 'woven cloak'], ['weave', { grass: 12 }, '', 'a cloak woven into a warm layer', 'woven cloak'],
  // things of his own
  ['tie', { stick: 4, vine }, '', 'a ladder to climb the tree', 'own'], ['tie', { stick: 4, vine }, '', 'a ladder made to my height', 'own'], ['tie', { bark: 3, vine }, '', 'a small boat', 'own'], ['weave', { reed: 8 }, '', 'a reed boat', 'own'], ['weave', { reed: 8 }, '', 'a lid for the basket', 'own'], ['make', { stick: 3, vine }, '', 'a kite', 'own'],
  // tools
  ['tie', { 'sharp stone': 1, stick: 1, vine: 1 }, '', 'a tool for cutting wood', 'stone axe'], ['tie', { 'sharp stone': 1, stick: 1, grass: 5 }, '', 'a sharp stone bound to a stick, making an axe', 'stone axe'], ['tie', { 'sharp stone': 1, pole: 1, vine: 1 }, '', 'a fishing spear', 'spear'], ['tie', { 'sharp stone': 1, pole: 1, vine: 1 }, '', 'a spear made to one length', 'spear'], ['tie', { 'stone axe': 1, pole: 1, vine: 1 }, '', 'a spear', '-'],
  ['sharpen', { stick: 1, 'sharp stone': 1 }, '', 'a stick for digging roots', 'digging stick'], ['cut', { stick: 1 }, '', 'a digging stick with a sharp point', '-'], ['rub', { stick: 1, stone: 1 }, 'stone', 'a digging stick with a sharp point', 'digging stick'], ['dig', { stick: 1, 'sharp stone': 1 }, '', 'a digging stick with a pointed end', 'digging stick'], ['dig', { stick: 1 }, '', 'dig up a root', '-'], ['tie', { stone: 1, stick: 1, vine: 1 }, '', 'a hammer', '-'],
  // clay
  ['press', { clay: 3 }, '', 'a bowl for water', 'soft pot'], ['press', { clay: 3 }, '', 'a pot shaped to my paws', 'soft pot'], ['press', { clay: 5 }, '', 'a clay pot to cook soup', 'soft pot'], ['press', { clay: 4 }, '', 'a small bear', 'figure'],
  // what hangs, shines or stands by itself
  ['hang', { stone: 3, stick: 1, vine }, '', 'something that rings in the wind', 'wind chime'], ['stack', { stone: 2 }, 'wind chime', 'more stones on the wind chime', 'figure'], ['tie', { board: 1, vine: 1 }, 'bench', 'a back for the bench', 'own'], ['weave', { reed: 6 }, '', 'a fish trap', '-'], ['tie', { log: 4, vine: 3 }, '', 'a bridge over the stream', '-'], ['tie', { log: 3, vine: 3 }, '', 'a raft to cross the lake', '-'], ['tie', { bark: 3, vine }, '', 'a door for my shelter', '-'], ['tie', { stick, vine }, '', '', '-'],
]
/** The same with the ground that he can dig. */
const GROUND: Line[] = [
  ['spread', { 'flat stone': 4 }, '', 'a path from here to the stream', 'work'], ['spread', { 'flat stone': 4 }, '', 'a path of flat stones across the stream', 'work'], ['dig', {}, '', 'a fire pit', 'work'], ['dig', {}, '', 'a ditch from here over the stream', 'work'], ['dig', {}, '', 'a hole across the stream from my shelter', 'work'], ['dig', { stick: 1 }, '', 'a hole for a post', 'work'], ['dig', { stick: 1 }, '', 'dig for worms', '-'], ['lay', { log: 2 }, '', 'a way over the stream', '-'], ['dig', {}, '', 'a deep hole', 'work'],
]
function run(t: TestContext, lines: Line[]) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.UTC(2026, 11, 23, 9, 20) })
  const dir = mkdtempSync(join(tmpdir(), 'ai-phrases-')), w = new World(dir), [x, z] = spot(12, 1, 2.2), all: string[] = [], body = w.state.body
  t.after(() => { w.stop(); rmSync(dir, { recursive: true, force: true }) })
  for (const [action, has, on, idea, leads] of lines) {
    Object.assign(w.state, { x, z, heading: 0, built: [], heaps: [], fires: [], items: [], carry: {}, ways: [], taken: {}, holding: null, activity: { kind: 'idle' }, body: { ...body, food: 80, water: 80, warm: 90, health: 100 }, ground: undefined })
    if (on && on !== 'stone') thing(w, on as FormName, { x: x + 0.9, z, turn: 0 })
    heap(w, has); const n = w.state.built.length
    const says = w.making.tries.attempt({ action, things: Object.entries(has).map(([k, n]) => `${n} ${k}`), ...(on && { on }), ...(idea && { idea }) }), a = w.state.activity, b = w.state.built[n]
    const got = b ? (b.what === 'own' ? 'own' : b.what) : / is whole\. More /.test(says) ? 'whole' : a.kind === 'try' && a.then.own ? 'own' : a.kind === 'try' && a.then.good ? Object.keys(a.then.good)[0]! : /^You (began the (path|hole|ditch|ground)|dig\.|lay .+ into the ground)/.test(says) ? 'work' : '-'
    if (got !== leads) all.push(`${action} ${JSON.stringify(has)}${on && ` on ${on}`} "${idea}": ${got}, not ${leads}. ${says}`)
  }
  assert.deepEqual(all, [])
}
test('more than a hundred plain phrases lead to what he means', t => { assert(LINES.length >= 100, `${LINES.length}`); run(t, LINES) })
test('and in the ground that he can dig', t => { setGrow(['ground']); t.after(() => setGrow([])); run(t, GROUND) })
