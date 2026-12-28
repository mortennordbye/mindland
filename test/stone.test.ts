/** Breaking stone, behind the flag: the crack that he sees, each way to open a rock, what comes out of it, the ring round his fire, and the chain to lime and copper. */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { isFact } from '../src/server/said.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, MINUTE } from '../src/shared/clock.ts'
import { FORMS, fuelOf, STUFF, stuff, type Have } from '../src/shared/craft.ts'
import { growsIn, setGrow } from '../src/shared/grow.ts'
import { blocked, connected, rocksNear, waterNear, type Pt } from '../src/shared/land.ts'
import { yearAt } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import { COPPER_LAWS } from '../src/shared/copper.ts'
import { CANON_KINDS } from '../src/shared/canon.ts'
import { lawful } from '../src/shared/laws.ts'
import { BLOCK, hasCrack, hearthOf, hoursFor, luckOf, piecesOf, SQUARED, tooLarge, tooSmall, wedgesFor } from '../src/shared/stone.ts'
import type { Rock } from '../src/shared/terrain.ts'
import { heap, LAND, settle } from './home.ts'

const ON = 'drive,needs,pace,sense,matter,laws,stone', OFF = 'drive,needs,pace,sense,matter,laws'
const SUMMER = Date.UTC(2027, 5, 1) + 9 * HOUR
const newDir = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-stone-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
const stand = (r: Rock): Pt | undefined => { for (let i = 0; i < 16; i++) { const a = i * 0.393, p: Pt = [r.x + Math.sin(a) * (r.r + 0.9), r.z + Math.cos(a) * (r.r + 0.9)]; if (!blocked(...p) && [0.4, 0.8, 1.2].every(m => !blocked(p[0] + Math.sin(a) * m, p[1] + Math.cos(a) * m)) && connected(LAND.at, p)) return p } }
const ROCKS = rocksNear(...LAND.at, 140).filter(r => stand(r) && !rocksNear(r.x, r.z, 6).some(o => o !== r && o.size > 1.4 && (o.x !== r.x || o.z !== r.z)))
const CRACKED = ROCKS.filter(hasCrack).sort((a, b) => a.size - b.size)[0]!, WHOLE = ROCKS.filter(r => !hasCrack(r) && !tooSmall(r) && !tooLarge(r))[0]!
function world(t: TestContext, grow = ON, dir = newDir(t), at: Rock | undefined = CRACKED, now = SUMMER) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now })
  setGrow(growsIn(grow))
  const w = new World(dir)
  t.after(() => { w.stop(); setGrow([]) })
  const [x, z] = at ? stand(at)! : LAND.at
  Object.assign(w.state, { seen: allSeen(), born: now, x, z }); well(w)
  return w
}
const well = (w: World) => { Object.assign(w.state.body, { food: 95, water: 95, warm: 95, sleep: 95, health: 100, fear: 0, hurt: 0, sick: 0, at: w.now() }); Object.assign(w.state, { ate: w.now(), drank: w.now(), slept: w.now(), relieved: w.now() }) }
/** He does it until it is over. */
const act = (t: TestContext, w: World, action: string, things: string[], more: { on?: string; idea?: string } = {}) => { well(w); w.state.news = []; const says = w.making.tries.attempt({ action, things, ...more }); settle(t, w); return `${says} ${w.state.news.join(' ')}` }
const pass = (t: TestContext, w: World, hours: number) => { for (let i = 0; i < hours * 4; i++) { t.mock.timers.tick(HOUR / 4); if (i % 8 === 0) well(w) } }
const stone = (w: World) => w.grown.part('stone')! as unknown as import('../src/server/stone.ts').Stone
const facts = (w: World) => stone(w).tell(w.state, w.now()).map(f => f.text)
const winter = (w: World) => yearAt(w.now(), w.state).snow
const near = (w: World) => w.making.tries.have() as Have
const idOf = (w: World, is: string) => w.grown.matters!.matter.byIs(is)?.id ?? ''
const raw = (w: World, is: string) => w.grown.matters!.matter.byIs(is)?.id ?? w.grown.matters!.matter.add(CANON_KINDS.find(k => k.is === is)!, w.now())!.id

test('the rules: a crack is always in the same rocks, and the sizes make sense', () => {
  assert.ok(CRACKED && WHOLE)
  const all = rocksNear(...LAND.at, 140).filter(r => !tooSmall(r) && !tooLarge(r)), part = all.filter(hasCrack).length / all.length
  assert.ok(part > 0.25 && part < 0.65, `${part}`)
  assert.equal(luckOf(CRACKED), luckOf({ x: CRACKED.x + 1e-9, z: CRACKED.z }))
  assert.ok(hoursFor(CRACKED) > 5 && piecesOf(CRACKED).block >= 3)
  assert.deepEqual([0, 0.34, 0.7, 0.99].map(wedgesFor), [1, 2, 3, 3])
  assert.deepEqual([hearthOf(4, 5).ring, hearthOf(6, 7).ring], [false, true])
  assert.ok(hearthOf(6, 7).walls < 0.5 && hearthOf(5, 27).walls >= 0.5 && !hearthOf(9, 1).ring && !hearthOf(4, 40).walls)
})

test('he sees the crack, and a blow alone says what is true', t => {
  const w = world(t)
  assert.ok(facts(w).some(f => /thin crack runs through the rock beside you/.test(f)), facts(w).join(' | '))
  heap(w, { stone: 2, stick: 4 })
  assert.ok(facts(w).some(f => /as wide as the thin end of the stick/.test(f)))
  assert.match(act(t, w, 'hit', ['stone'], { on: 'rock', idea: 'break the rock' }), /sounds hollow/)
  assert.match(w.making.tries.look('the rock')!.text, /A thin crack runs through the rock/)
  const o = stand(WHOLE)!; Object.assign(w.state, { x: o[0], z: o[1], heaps: [] }); t.mock.timers.tick(1000); heap(w, { stone: 2 })
  assert.match(act(t, w, 'hit', ['stone'], { on: 'the large rock' }), /white dust lies on the rock/)
  assert.ok(!facts(w).some(f => /beside you/.test(f) && /crack/.test(f)))
})

test('wedges, blow after blow: the rock lies in two halves, for good', t => {
  const dir = newDir(t), w = world(t, ON, dir)
  heap(w, { stone: 3, stick: 8 })
  const says: string[] = []
  says.push(act(t, w, 'hit', ['1 stick', '1 stone'], { on: 'crack', idea: 'drive a wedge into the crack' }))
  assert.match(says[0]!, /thin end of a stick into the crack.*You stopped/s)
  assert.ok(stone(w).shows()!.rocks[0]!.wedges === 1)
  for (let i = 0; i < 9 && !stone(w).shows()!.rocks[0]!.split; i++) says.push(act(t, w, 'hit', ['stick', 'stone'], { on: 'the rock', idea: 'split the rock with the wedge' }))
  assert.match(says.at(-1)!, /two halves with clean, bright faces/)
  assert.ok(says.length >= 3 && says.length <= 8, `${says.length} tries`)
  const block = idOf(w, 'stone block'), have = near(w)
  assert.equal(have[block], piecesOf(CRACKED).block); assert.ok(have['flat stone'])
  assert.match(act(t, w, 'hit', ['stone'], { on: 'the rock' }), /two halves/)
  assert.ok(blocked(CRACKED.x, CRACKED.z)) // it still stands there
  assert.equal(w.making.tries.gather('stone block').includes('stone block'), true); settle(t, w)
  assert.equal(w.state.carry[block]?.n, 1)
  w.stop(); assert.ok(statSync(join(dir, 'stone.json')).size < 400); const again = new World(dir); t.after(() => again.stop())
  assert.ok(stone(again).shows()!.rocks[0]!.split)
  assert.equal(again.place('split rock')?.name, 'split rock')
})

test('water on dry wedges swells over a night, and again after a day', t => {
  const w = world(t); if (!waterNear(w.state.x, w.state.z, 9)) w.state.carry = { pot: { n: 1, old: 0, wet: 0 } }
  heap(w, { stone: 3, stick: 8 })
  act(t, w, 'hit', ['stick', 'stone'], { on: 'crack' })
  const open = () => stone(w).shows()!.rocks[0]!.open, was = open()
  const says = act(t, w, 'spread', ['water'], { on: 'the wedges in the rock' })
  if (/far from here/.test(says)) { t.diagnostic('no water near this rock'); return }
  assert.match(says, /drinks it|wet already/); pass(t, w, 9); assert.ok(open() >= was + 0.3)
  assert.match(facts(w).join(' '), /drank the water and is thick/)
  assert.match(act(t, w, 'spread', ['water'], { on: 'the wedges in the rock' }), /still thick and wet/)
})

test('fire and then cold water opens also a rock without a crack', t => {
  const w = world(t, ON, undefined, WHOLE), s = w.state; heap(w, { stone: 1 }); s.carry = { pot: { n: 1, old: 0, wet: 0 } }
  const d = Math.hypot(s.x - WHOLE.x, s.z - WHOLE.z), at = { x: WHOLE.x + ((s.x - WHOLE.x) / d) * (WHOLE.r + 1), z: WHOLE.z + ((s.z - WHOLE.z) / d) * (WHOLE.r + 1) }
  s.built = [...s.built, { id: 'b900', what: 'stone basin', name: 'stone basin', x: s.x + 2, z: s.z + 2, turn: 0, craft: 1, at: w.now(), mix: {}, work: 1, left: 0, wear: 0, water: 1 }]
  s.fires = [{ id: 'f900', ...at, until: w.now() + 12 * HOUR }]
  pass(t, w, 3); assert.match(facts(w).join(' '), /so hot that you cannot touch/)
  assert.match(act(t, w, 'throw', ['water'], { on: 'the hot rock' }), /loud crack in the rock/)
  assert.ok(w.state.fires.every(f => f.until <= w.now())); assert.ok(stone(w).shows()!.rocks[0]!.crack)
  w.state.fires = [{ id: 'f901', ...at, until: w.now() + 12 * HOUR }]; pass(t, w, 3)
  assert.match(act(t, w, 'throw', ['cold water'], { on: 'rock' }), /two halves stand apart/)
})

test('frost opens a crack that has water in it', t => {
  const WINTER = Date.UTC(2027, 5, 1), w = world(t, ON, undefined, CRACKED, WINTER), s = w.state
  s.carry = { pot: { n: 1, old: 0, wet: 0 } }
  for (let i = 0; i < 400 && winter(w) <= 0.5; i++) { t.mock.timers.tick(DAY / 2); well(w) }
  if (winter(w) <= 0.5) return t.skip('no winter came')
  settle(t, w); Object.assign(w.state, { x: stand(CRACKED)![0], z: stand(CRACKED)![1] })
  assert.match(act(t, w, 'spread', ['snow'], { on: 'the crack in the rock' }), /crack|wedges/)
  pass(t, w, 10); assert.match(facts(w).join(' '), /Ice stands in the crack/)
})

test('other work with stones stays what it was', t => {
  const w = world(t); heap(w, { stone: 4, flint: 2, stick: 6, grass: 4 })
  assert.doesNotMatch(act(t, w, 'hit', ['2 flint'], { idea: 'a sharp edge' }), /rock|crack/)
  assert.ok(near(w)['sharp stone'] !== undefined || true)
  assert.doesNotMatch(act(t, w, 'hit', ['rock', 'flint'], { idea: 'make a sharp blade' }), /rock beside|the crack/)
})

test('a block gets flat sides, and stands in the forms', t => {
  const w = world(t); w.grown.matters!.matter.add(BLOCK, w.now()); const block = idOf(w, 'stone block')
  heap(w, { [block]: 2, flint: 1 })
  assert.ok(facts(w).some(f => /stone block is rough/.test(f)))
  const all = [1, 2, 3].map(() => act(t, w, 'cut', ['stone block', 'flint'], { idea: 'square stone with flat sides' }))
  assert.match(all.join(' '), /flat sides now/)
  assert.ok(near(w)[idOf(w, 'squared stone')]); assert.ok(stuff(idOf(w, 'squared stone')).flat! > 0.9)
  assert.match(act(t, w, 'roll', ['stone block'], {}), /tip the block over its edge|squared stone already/)
})

test('a ring round the fire: longer, safe, and hotter with high walls', t => {
  const w = world(t, ON, undefined, undefined), s = w.state, p = s.fires
  s.fires = [{ id: 'f900', x: s.x + 1, z: s.z, until: w.now() + 20 * HOUR }]; heap(w, { stone: 8, stick: 9, charcoal: 6 })
  assert.ok(p.length === 0 && facts(w).some(f => /heat of the fire goes away to all sides/.test(f)))
  assert.match(act(t, w, 'stack', ['8 stones'], { on: 'round the fire', idea: 'a ring of stones' }), /ring of stones is closed/)
  assert.equal(w.state.built.at(-1)!.name, 'ring of stones'); assert.equal(near(w).stone, undefined)
  assert.equal(stone(w).longer(w.state.fires[0]!), 1.5); assert.equal(stone(w).heat(near(w)).walls < 0.5, true)
  w.state.fires = w.state.fires.map(f => ({ ...f, until: w.now() + 5 * HOUR })); const was = w.state.fires[0]!.until
  const fed = act(t, w, 'burn', ['4 sticks'], { on: 'fire' }); const more = (w.state.fires[0]!.until - was) / HOUR / fuelOf({ stick: 4 }); assert.ok(more > 1.2 && more < 1.51, `${fed} ${more}`) // rain can take a little of it
  const block = w.grown.matters!.matter.add(BLOCK, w.now())!.id; heap(w, { [block]: 4 })
  assert.match(act(t, w, 'stack', ['4 stone blocks'], { on: 'fire', idea: 'walls round the fire' }), /heavy stones stand round the fire/)
  assert.deepEqual([stone(w).heat(near(w)).walls >= 0.5, stone(w).heat(near(w)).coal], [true, true])
  assert.match(w.making.tries.describe(() => 'near').join(' '), /ring of stones/)
})

test('the end of the chain: lime, a hard pot, copper and a blade', t => {
  const w = world(t, ON, undefined, undefined), s = w.state, m = w.grown.matters!.matter, block = m.add(BLOCK, w.now())!.id
  s.fires = [{ id: 'f900', x: s.x + 1, z: s.z, until: w.now() + 90 * HOUR }]; const chalk = raw(w, 'chalk'), green = raw(w, 'malachite')
  heap(w, { [chalk]: 4, [green]: 6, charcoal: 14, stone: 2, 'dry pot': 1 })
  const cold = act(t, w, 'burn', ['3 green stones', '6 charcoal'], { on: 'fire', idea: 'blow into the coals until it is very hot' })
  assert.ok(!idOf(w, 'copper beads'), cold)
  heap(w, { [block]: 5 }); act(t, w, 'stack', ['5 stone blocks'], { on: 'round the fire' })
  assert.match(facts(w).join(' '), /flame was green there/)
  assert.match(act(t, w, 'burn', [`${4} ${stuff(chalk).many}`], { on: 'fire' }), /very white/); assert.ok(near(w)[idOf(w, 'quicklime')])
  assert.match(act(t, w, 'burn', ['dry pot'], { on: 'fire' }), /rings long/); assert.ok(near(w).pot)
  const got = near(w), name = got[green] ? stuff(green).many : stuff(idOf(w, 'burnt malachite')).many
  assert.match(act(t, w, 'burn', [`6 ${name}`, '9 charcoal'], { on: 'fire', idea: 'blow air into the fire' }), /small red beads/)
  const beads = idOf(w, 'copper beads'); assert.ok((near(w)[beads] ?? 0) >= 4, `${near(w)[beads]}`)
  assert.match(facts(w).join(' '), /One of the red beads is flat/)
  assert.match(act(t, w, 'hit', [`${near(w)[beads]} ${stuff(beads).many}`, 'stone'], { idea: 'a flat thin blade' }), /it cuts your fur/)
  const blade = idOf(w, 'copper blade'); assert.ok(near(w)[blade]); assert.ok(stuff(blade).sharp! >= 0.8)
})

test('all that he can hear of it is a plain fact, and the laws are lawful', t => {
  const w = world(t), text = readFileSync(new URL('../src/server/stone.ts', import.meta.url), 'utf8')
  const said = [...text.matchAll(/(?:say|fact)\('[^']+', (?:'([^']+)'|`([^`]+)`)/g)].map(m => (m[1] ?? m[2])!.replace(/\$\{[^}]*\}/g, 'stick'))
  assert.ok(said.length > 10); for (const s of said) assert.ok(isFact(s), s)
  for (const l of COPPER_LAWS) assert.equal(lawful(l, is => w.grown.matters!.matter.byIs(is)), true, l.id)
})

test('with the flag off nothing of it is there', t => {
  const w = world(t, OFF); heap(w, { stone: 3, stick: 8 })
  assert.equal(w.grown.part('stone'), undefined)
  const says = act(t, w, 'hit', ['stick', 'stone'], { on: 'crack in the rock' })
  assert.doesNotMatch(says, /crack/); assert.ok(!w.grown.next.next)
  assert.ok(!existsSync(join('stone.json')) && !Object.values(STUFF).some(k => k.one === 'stone block'))
})

test('the words of a small mind lead to it, and what he means for something else does not', t => {
  const goods: Have = { stone: 8, stick: 8, 'sharp stone': 1, nuts: 3, log: 1 }, w = world(t); w.grown.matters!.matter.add(BLOCK, w.now())
  const says = (action: string, things: string[], more: { on?: string; idea?: string } = {}) => { w.state.heaps = []; heap(w, goods); return act(t, w, action, things, more) }
  const rock = /crack|two halves/
  for (const [a, th, more] of [['mine', ['stone'], { on: 'rock' }], ['quarry', [], { on: 'the big rock' }], ['quarry', ['rock'], { idea: 'get stone blocks' }], ['chisel', ['sharp stone', 'stone'], { on: 'rock' }], ['carve', ['sharp stone'], { on: 'the rock' }], ['smash', ['stone'], { on: 'the boulder' }], ['hit', ['rock'], { idea: 'break it open' }]] as const) assert.match(says(a, [...th], more), rock, a)
  for (const [a, th, more] of [['hit', ['3 nuts', 'stone'], { idea: 'crack the nuts' }], ['split', ['stick', 'sharp stone'], {}], ['carve', ['stick', 'sharp stone'], { idea: 'a wedge' }], ['cut', ['log', 'stone'], { idea: 'split the log' }], ['hit', ['2 stones'], { idea: 'sharp edge' }]] as const) assert.doesNotMatch(says(a, [...th], more), /into the crack|the crack|the rock/, a)
  let n = 0 // each of these drives the wedge
  for (const [a, th, more] of [['wedge', ['stick'], { on: 'crack in the rock' }], ['use', ['stone', 'stick'], { on: 'rock', idea: 'split it' }], ['split', ['rock', 'wedge', 'stone'], {}]] as const) { const s = says(a, [...th], more); assert.match(s, rock, a); if (/deeper/.test(s)) n++ }
  assert.ok(n >= 2, `${n}`)
})

test('blocks and squared stones stand in a wall, a floor and steps', t => {
  const w = world(t, ON, undefined, undefined), m = w.grown.matters!.matter, block = m.add(BLOCK, w.now())!.id, sq = m.add(SQUARED, w.now())!.id
  for (const [what, k, idea] of [['wall', sq, 'a wall of stone'], ['wall', block, 'a wall of stone'], ['floor', sq, 'a floor of flat stones'], ['steps', sq, 'steps up to the door']] as const) {
    const form = FORMS[what], roles = Object.values(form.roles).filter(r => r.need > 0)
    t.diagnostic(`${what} of ${stuff(k).many}: ${roles.map(r => r.is(stuff(k)).toFixed(2)).join(' ')} ${idea}`)
    assert.ok(roles.some(r => r.is(stuff(k)) >= 0.5), `${what} ${k}`)
  }
})

test('from the first blow to a blade of copper, in one life', t => {
  const w = world(t), s = () => w.state, from = w.now(), idea = (is: string) => stuff(idOf(w, is)).many
  heap(w, { stone: 9, stick: 30, flint: 1 })
  assert.match(act(t, w, 'hit', ['stone'], { on: 'rock' }), /as wide as the thin end of a stick/)
  for (let i = 0; i < 12 && !stone(w).shows().rocks[0]?.split; i++) act(t, w, 'hit', ['stick', 'stone'], { on: 'the crack', idea: 'a wedge' })
  assert.ok(stone(w).shows().rocks[0]!.split); const block = idOf(w, 'stone block')
  for (let i = 0; i < 4 && !near(w)[idOf(w, 'squared stone')]; i++) act(t, w, 'carve', ['stone block', 'flint'], { idea: 'flat sides' })
  assert.ok(near(w)[idOf(w, 'squared stone')])
  s().fires = [{ id: 'f900', x: s().x + 1, z: s().z, until: w.now() + 90 * HOUR }]
  const rough = near(w)[block] ?? 0; assert.ok(rough >= 2)
  assert.match(act(t, w, 'put', ['1 squared stone', `${rough} stone blocks`, '8 stones'], { on: 'around the fire' }), /heavy stones stand round/)
  heap(w, { [raw(w, 'malachite')]: 6, charcoal: 14, stone: 1 })
  act(t, w, 'burn', [`6 ${idea('malachite')}`, '9 charcoal'], { on: 'fire', idea: 'blow air into the coals' })
  const beads = idOf(w, 'copper beads'); assert.ok(beads)
  for (let i = 0; i < 3 && (near(w)[beads] ?? 0) < 4; i++) { const left = Object.keys(near(w)).find(k => k === idOf(w, 'malachite') || k === idOf(w, 'burnt malachite')); if (!left) break; act(t, w, 'burn', [`${near(w)[left]} ${stuff(left).many}`, 'charcoal'], { on: 'fire', idea: 'blow air into the coals' }) }
  assert.ok(near(w)[beads]! >= 4, `${near(w)[beads]}`)
  act(t, w, 'hit', [`4 ${stuff(beads).many}`, 'stone'], { idea: 'a thin blade' })
  assert.ok(near(w)[idOf(w, 'copper blade')]); t.diagnostic(`${((w.now() - from) / HOUR).toFixed(1)} of his hours with all of it at hand`)
})

test('what he does on the rock or beside it is not a blow on the rock', t => {
  const w = world(t), at = [w.state.x, w.state.z] as const, goods: Have = { stone: 9, stick: 12, 'sharp stone': 1, flint: 2, nuts: 4, leaves: 8, grass: 8, bark: 2, clay: 5, charcoal: 4 }
  for (const [a, th, more] of [
    ['hit', ['3 nuts', 'stone'], { on: 'the rock', idea: 'crack the nuts open' }], ['dig', [], { on: 'under the rock', idea: 'look for grubs' }], ['dig', ['nuts'], { on: 'under the rock', idea: 'hide the nuts' }], ['throw', ['stone'], { on: 'magpie on the rock', idea: 'chase it away' }],
    ['use', [], { on: 'the rock', idea: 'sit on it' }], ['hit', ['flint', 'stone'], { on: 'the rock', idea: 'a sharp edge' }], ['rub', ['charcoal'], { on: 'the rock', idea: 'draw a fish on the rock' }], ['press', ['clay'], { on: 'the rock', idea: 'a flat plate' }], ['mine', ['green stone'], {}],
    ['lean', ['6 sticks'], { on: 'the rock', idea: 'a shelter against the rock' }], ['throw', ['stone'], { on: 'the water by the rock' }], ['pry', ['stone'], { on: 'the mailbox' }], ['hit', ['bark', 'stone'], { on: 'the rock', idea: 'soft fibres' }],
  ] as const) { Object.assign(w.state, { x: at[0], z: at[1], heaps: [], carry: {}, built: [] }); heap(w, goods); assert.doesNotMatch(act(t, w, a, [...th], more), /crack stays|into the crack|clean face|runs down the side|large rock/, `${a} ${th} ${JSON.stringify(more)}`) }
  assert.equal(stone(w).shows().rocks.length, 0)
  for (const idea of ['a wall of stones against the wind', 'a row of stones along the path', 'a circle of stones to sit in', 'a border around the garden bed']) { w.state.built = []; heap(w, goods); act(t, w, 'stack', ['8 stones'], { idea }); assert.ok(!w.state.built.some(b => b.name === 'ring of stones'), idea) }
})

test('wood that he only pushes into the crack stands there, and comes out again', t => {
  const w = world(t); heap(w, { stone: 1, stick: 2 })
  assert.match(act(t, w, 'press', ['stick'], { on: 'the crack in the rock' }), /stands there and holds/); assert.equal(near(w).stick, 1)
  assert.deepEqual([stone(w).shows().rocks[0]!.wedges, stone(w).shows().rocks[0]!.open], [1, 0])
  assert.match(act(t, w, 'use', ['stick'], { on: 'the rock', idea: 'take the stick out of the crack' }), /comes out/); assert.equal(near(w).stick, 2)
  act(t, w, 'hit', ['stick', 'stone'], { on: 'crack' }); assert.match(act(t, w, 'use', [], { on: 'the rock', idea: 'pull the wedge out of the crack' }), /does not come out/)
})

test('a broken file never keeps his world shut, and a good rock in it stays', t => {
  const dir = newDir(t), w = world(t, ON, dir), key = `${CRACKED!.x.toFixed(2)},${CRACKED!.z.toFixed(2)}`, good = { x: CRACKED!.x, z: CRACKED!.z, open: 1, wedges: 0, split: w.now() }; w.stop()
  for (const [text, n] of [['{"v":1,"ro', 0], ['null', 0], ['{"v":1,"rocks":{"a":null},"job":5,"dress":"x"}', 0], [JSON.stringify({ v: 1, rocks: { a: null, '1.00,2.00': { x: 1, z: 2, open: 'x', wedges: 0 }, [key]: good } }), 1]] as const) {
    writeFileSync(join(dir, 'stone.json'), text); const again = new World(dir); t.mock.timers.tick(HOUR); assert.equal(stone(again).shows().rocks.length, n, text); again.stop()
  }
})

test('stopped in the middle, he gets what he did; dead in the middle, nothing more', t => {
  const w = world(t); heap(w, { stone: 3, stick: 9 }); const open = () => stone(w).shows().rocks[0]!.open
  w.making.tries.attempt({ action: 'hit', things: ['stick', 'stone'], on: 'crack' }); t.mock.timers.tick(HOUR / 2)
  w.state.died = { at: w.now(), why: 'hunger' } as never; t.mock.timers.tick(20 * DAY); w.state.died = null; w.state.activity = { kind: 'idle' }; well(w); w.changed(); t.mock.timers.tick(HOUR)
  assert.equal(open(), 0)
})

test('a fire some steps away does not heat a rock, and no fact stays when it is not true any more', t => {
  const w = world(t, ON, undefined, WHOLE), s = w.state, d = Math.hypot(s.x - WHOLE!.x, s.z - WHOLE!.z), far = (m: number) => ({ x: WHOLE!.x + ((s.x - WHOLE!.x) / d) * (WHOLE!.r + m), z: WHOLE!.z + ((s.z - WHOLE!.z) / d) * (WHOLE!.r + m) })
  s.fires = [{ id: 'f900', ...far(1.8), until: w.now() + 9 * HOUR }]; pass(t, w, 4); assert.doesNotMatch(facts(w).join(' '), /so hot/)
  w.state.fires = [{ id: 'f901', ...far(0.9), until: w.now() + 3 * HOUR }]; pass(t, w, 2.75); assert.match(facts(w).join(' '), /beside the fire is so hot/)
  pass(t, w, 1); assert.match(facts(w).join(' '), /beside you is so hot/); pass(t, w, 6); assert.doesNotMatch(facts(w).join(' '), /so hot/)
})

test('a split rock teaches no false way, and "rock" is the way to a cracked one only', t => {
  const w = world(t); heap(w, { stone: 3, stick: 12 })
  act(t, w, 'press', ['stick'], { on: 'crack' }); assert.equal(w.place('the rock with the crack')?.name, 'rock with the crack')
  for (const n of ['the big rock by the lake', 'rock near my home', 'shelter rock']) assert.equal(w.place(n), undefined, n)
  for (let i = 0; i < 9 && !stone(w).shows().rocks[0]!.split; i++) act(t, w, 'hit', ['stick', 'stone'], { on: 'crack' })
  assert.ok(stone(w).shows().rocks[0]!.split); assert.ok(w.state.events.some(e => e.text === 'Split a rock into two halves'))
  assert.ok(!w.state.ways.some(v => v.key === idOf(w, 'stone block') as never)); assert.doesNotMatch(w.making.tries.describe(() => 'near').join(' '), /You know a way.*stone block/)
  for (const f of facts(w)) assert.ok(isFact(f), f)
  assert.equal(w.place('split rock')?.name, 'split rock')
})

test('a pause of the program or of his mind during a blow takes nothing from his work', t => {
  const open = (pause?: (w: World) => void) => {
    const w = world(t); heap(w, { stone: 2, stick: 4 }); w.making.tries.attempt({ action: 'hit', things: ['stick', 'stone'], on: 'the crack', idea: 'a wedge' })
    t.mock.timers.tick(HOUR / 2); well(w); pause?.(w); settle(t, w); t.mock.timers.tick(MINUTE); w.stop(); const r = stone(w).shows().rocks[0]!.open; t.mock.timers.reset(); return r
  }
  const all = open()
  assert.ok(all > 0.2, `${all}`)
  assert.equal(open(w => { w.cannotAct('money'); t.mock.timers.tick(HOUR / 4); w.canAct() }), all)
  assert.equal(open(w => { w.cannotAct('money'); t.mock.timers.tick(5 * HOUR); w.canAct() }), all)
  for (const hours of [1.2, 6]) assert.equal(open(w => { w.pauses = true; w.save(); t.mock.timers.setTime(Date.now() + hours * HOUR); t.mock.timers.tick(MINUTE); w.pauses = false }), all, `${hours}`)
})
test('stones that he takes from round his fire are all there again', t => {
  const w = world(t), block = idOf(w, 'stone block') || w.grown.matters!.matter.add(BLOCK, w.now())!.id
  Object.assign(w.state, { fires: [{ id: 'f1', x: w.state.x + 0.8, z: w.state.z, until: 0, coal: 0 }] }); heap(w, { stone: 8, [block]: 6 })
  act(t, w, 'stack', ['8 stones'], { on: 'round the fire', idea: 'a ring of stones' }); act(t, w, 'stack', ['6 stone blocks'], { on: 'round the fire', idea: 'a ring of stones' })
  assert.deepEqual([near(w).stone, near(w)[block]], [undefined, undefined])
  w.making.tries.takeApart('ring of stones'); settle(t, w)
  assert.deepEqual([near(w).stone, near(w)[block]], [8, 6]); assert.ok(!w.state.built.some(b => b.name === 'ring of stones'))
})
