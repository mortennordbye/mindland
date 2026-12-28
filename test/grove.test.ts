/** The trees and bushes that came later than the land: where they stand, how they grow, and that nothing of the first land moves for them. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, test, type TestContext } from 'node:test'
import { heap, LAND } from './home.ts'
import { bushAt, bushLook, bushOf, Groves, namedBush, namedTree, treeLook, treeName } from '../src/server/grove.ts'
import { isFact } from '../src/server/said.ts'
import { sight, wayTo } from '../src/server/sights.ts'
import { World } from '../src/server/world.ts'
import { DAY, until } from '../src/shared/clock.ts'
import type { Have } from '../src/shared/craft.ts'
import { offIt, depositsIn } from '../src/shared/deposits.ts'
import { setGrow, type Grow } from '../src/shared/grow.ts'
import { BUSH_STEPS, BUSHES, bushShare, groveAt, groveNow, growing, KNOWN, plantsOf, STANDS, TREE_STEPS, treeShare, type Bush, type Grove, type NewTree } from '../src/shared/grove.ts'
import { blocked, bushesNear, connected, findPath, land, putFelled, putGrove, rocksNear, treeAt, treesNear, type Pt } from '../src/shared/land.ts'
import { landmarksOf } from '../src/shared/landmarks.ts'
import { sourcesNear } from '../src/shared/nature.ts'
import { yearAt } from '../src/shared/seasons.ts'
import type { State } from '../src/shared/state.ts'
import { openLand, PIECE, terrain } from '../src/shared/terrain.ts'
import { Virtual } from '../tools/virtual.ts'

const far = (a: { x: number; z: number }, x: number, z: number) => Math.hypot(a.x - x, a.z - z)
/** Lands of some numbers, and in each one some areas. */
const LANDS = [{ seed: 33, from: [240, 240] as const, at: [100.9, -56] as const }, { seed: 7, from: [0, 0] as const, at: [5, 5] as const }, { seed: 4242, from: [-480, 720] as const, at: [20, 30] as const }]
const AREAS = [[100, -56], [-300, 200], [900, 700], [160, -30]] as const
const ALL: Grove = { at: 0, up: 0, home: [], gone: [] } // nothing is known: all are grown
const open = (l: (typeof LANDS)[number]) => openLand({ version: 1, seed: l.seed, from: l.from, at: l.at } as Parameters<typeof openLand>[0])
afterEach(() => { putGrove(); putFelled(); setGrow([]); openLand(LAND) })

test('no rock, source, landmark or old tree is gone, moved or has another size with the later plants', () => {
  for (const l of LANDS) {
    open(l)
    const list = () => JSON.stringify(AREAS.map(([x, z]) => [rocksNear(x, z, 70), sourcesNear([x, z], 70), terrain().treesNear(x, z, 70), treesNear(x, z, 70).filter(t => !('id' in t)), landmarksOf(Math.floor(x / PIECE), Math.floor(z / PIECE))]))
    setGrow([]); putGrove(); const off = list()
    // The plants are made first in this second look, so that a land that would know them could not hide it.
    open(l); setGrow(['birch']); putGrove(ALL)
    for (const [x, z] of AREAS) for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) plantsOf(Math.floor(x / PIECE) + p, Math.floor(z / PIECE) + q)
    assert(AREAS.some(([x, z]) => treesNear(x, z, 70).some(t => 'id' in t)), 'there are later trees')
    assert.equal(list(), off)
    putGrove(); setGrow([]); assert.equal(list(), off)
  }
})

test('a plant gives way to each rock, source, old tree and raw place', () => {
  let n = 0
  for (const l of LANDS) {
    const t = open(l)
    for (const [x, z] of AREAS) {
      const i = Math.floor(x / PIECE), j = Math.floor(z / PIECE), { trees, bushes } = plantsOf(i, j)
      for (const o of [...trees.map(o => ({ ...o, r: o.trunk })), ...bushes]) {
        n++
        for (const r of t.rocksNear(o.x, o.z, 8)) assert(far(r, o.x, o.z) > r.r + o.r + 1, `${o.id} and a rock`)
        for (const r of t.treesNear(o.x, o.z, 8)) assert(far(r, o.x, o.z) > r.trunk + o.r + 1, `${o.id} and an old tree`)
        for (const s of sourcesNear([o.x, o.z], 4)) assert(Math.hypot(s.at[0] - o.x, s.at[1] - o.z) > o.r + 0.9, `${o.id} and ${s.id}`)
        for (const d of depositsIn(i, j)) assert(offIt(d, o.x, o.z) >= o.r + 0.5, `${o.id} and ${d.id}`)
      }
    }
  }
  assert(n > 100, `${n} plants`)
})

test('a way between two places that was open stays open, and no plant stands on another', () => {
  for (const l of LANDS) {
    const t = open(l); setGrow(['birch']); putGrove()
    const ends: Pt[] = []
    for (let a = 0; a < 12; a++) for (const r of [18, 40, 62]) { const p: Pt = [l.at[0] + Math.sin(a * 0.524) * r, l.at[1] + Math.cos(a * 0.524) * r]; if (!blocked(...p) && connected(l.at as Pt, p)) ends.push(p) }
    assert(ends.length > 8)
    putGrove(ALL)
    const all = [...treesNear(...(l.at as Pt), 90).map(o => ({ ...o, r: o.trunk })), ...bushesNear(...(l.at as Pt), 90)] as { x: number; z: number; r: number }[]
    for (const o of all) for (const q of all) if (o !== q && ('id' in o || 'id' in q)) assert(far(o, q.x, q.z) > o.r + q.r + 1, 'room between two')
    for (const p of ends) if (!all.some(o => far(o, ...p) < o.r + 0.6)) assert(connected(l.at as Pt, p) && findPath(l.at as Pt, p).length, `the way to ${p} is closed`)
    assert(t === terrain())
  }
})

test('near the places that he knows they begin as shoots that he walks over, and they grow', () => {
  open(LANDS[0]!); setGrow(['birch'])
  const home: number[] = []; for (let i = -2; i < 10; i++) for (let j = -8; j < 4; j++) home.push(i, j)
  const g = (up: number, gone: string[] = []): Grove => ({ at: 0, up, home, gone }), seen = (up: number) => { putGrove(g(up)); return { trees: treesNear(100, -56, 60).filter(t => 'id' in t) as NewTree[], bushes: bushesNear(100, -56, 60) } }
  assert.deepEqual(seen(0), { trees: [], bushes: [] }); assert(growing(2, -2).bushes.length > 0, 'they are there, and small')
  let last = 0
  for (let up = 1; up <= TREE_STEPS; up++) { const now = seen(up), n = now.trees.reduce((a, t) => a + t.size, 0) + now.bushes.reduce((a, b) => a + b.size, 0); assert(n >= last, 'they only grow'); last = n; assert.equal(now.trees.length > 0, treeShare(up) >= STANDS); assert.equal(now.bushes.length > 0, bushShare(up) >= STANDS) }
  const full = seen(TREE_STEPS), one = full.bushes[0]!, tree = full.trees[0]!
  assert.equal(bushShare(BUSH_STEPS), 1); assert.equal(treeShare(TREE_STEPS), 1)
  assert(blocked(one.x, one.z) && blocked(tree.x, tree.z), 'he walks round them'); assert.deepEqual(treeAt(tree.x, tree.z), tree)
  putGrove(g(TREE_STEPS, [one.id, tree.id])); assert(!bushesNear(one.x, one.z, 0.1).length && !treeAt(tree.x, tree.z)); assert(!blocked(one.x, one.z), 'what is gone is in nobody\'s way')
  assert.equal(KNOWN, 24)
})

test('all that he hears of them is a fact, in every season', () => {
  setGrow(['birch'])
  const tree = (model: NewTree['model'], size: number, trunk: number): NewTree => ({ id: '', model, x: 0, z: 0, size, turn: 0, trunk }), s = { born: 0 } as unknown as State
  for (let day = 0; day < 48; day += 3) {
    const now = T0 + day * DAY
    for (const t of [tree('birch', 9, 0.28), tree('birch', 2.5, 0.14), tree('rowan', 4, 0.24), tree('dead', 6, 0.24), tree('pine', 2, 0.16)]) { const text = treeLook(t, now, s)!; assert(text.split(/(?<=\.) /).every(isFact), text) }
    for (const kind of BUSHES) { const text = bushLook({ kind } as Bush, now, s); assert(text.split(/(?<=\.) /).every(isFact), text) }
  }
  assert.equal(treeLook(tree('far', 1, 0.5), T0, s), undefined)
})

test('he has words for each kind, and without the switch they mean nothing new', () => {
  const words = { birch: ['birch', 'the birch tree', 'nearest birch', 'white birches'], rowan: ['rowan', 'rowan tree'], dead: ['dead tree'] }, bushes = { hazel: ['hazel', 'hazel bush'], rose: ['wild rose', 'rose bush'], willow: ['willow'] }
  for (const on of [true, false]) {
    setGrow(on ? ['birch'] : [])
    for (const [k, all] of Object.entries(words)) for (const w of all) assert.equal(namedTree(w.replace('the ', '')), on ? k : undefined, w)
    for (const [k, all] of Object.entries(bushes)) for (const w of all) assert.equal(namedBush(w), on ? k : undefined, w)
  }
  setGrow(['birch']); assert.equal(namedTree('birch bark'), undefined); assert.equal(namedBush('dead tree'), undefined); assert.equal(treeName({ model: 'far' }), 'tree')
})

// ---- in a real life

const T0 = Date.UTC(2027, 5, 1) + until(10, Date.UTC(2027, 5, 1))
const newDir = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'grove-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
const keeps = (dir: string, g: Grove) => { writeFileSync(join(dir, 'grove.json'), JSON.stringify({ v: 1, steps: [g.at], ...g })); return dir }
const life = (t: TestContext, grow: Grow[], dir = newDir(t), from = T0) => { setGrow(grow); const clock = new Virtual(from), w = new World(dir, clock.now, clock); t.after(() => w.stop()); return { w, s: w.state, clock, dir } }
const part = (w: World) => w.grown!.part<Groves>('birch')!
/** All of them grown, and he stands beside this one with these things. */
function beside(w: World, o: { x: number; z: number; r: number }, has: Have = {}) {
  for (let i = 0; i < 24; i++) { const a = i * 0.2618, x = o.x + Math.sin(a) * (o.r + 0.5), z = o.z + Math.cos(a) * (o.r + 0.5); if (!blocked(x, z)) { Object.assign(w.state, { x, z, heading: 0, built: [], heaps: [], fires: [], carry: {}, activity: { kind: 'idle' } }); heap(w, has); return true } }
  return false
}
const tries = (w: World, action: string, things: string[], on?: string) => { const says = w.making.tries.attempt({ action, things, ...(on && { on }) }), a = w.state.activity; return { says, good: a.kind === 'try' ? a.then.good : undefined, event: a.kind === 'try' ? a.then.event : undefined } }

test('they come one time, small round all that he knows and never on it, and each second day they grow, but not in the snow', t => {
  const { w, s, dir } = life(t, ['birch']), p = part(w)
  p.pulse(s, T0); const g = p.grove!; assert(g.home.length > 40 && g.up === 0 && Math.abs(g.at - T0) < DAY); assert.equal(groveNow(), g)
  for (let q = -2; q <= 2; q++) for (let k = -2; k <= 2; k++) { const i = Math.floor(s.x / PIECE) + k, j = Math.floor(s.z / PIECE) + q; for (const o of [...growing(i, j).trees, ...growing(i, j).bushes]) for (const b of s.items) assert(far(o, b.x, b.z) > 1.2, 'on his thing') }
  assert(!treesNear(s.x, s.z, 38).some(o => 'id' in o) && !bushesNear(s.x, s.z, 38).length, 'nothing grown stands where he knows each tree')
  p.pulse(s, g.at + DAY); assert.equal(p.grove!.up, 0); p.pulse(s, g.at + 2 * DAY); assert.equal(p.grove!.up, 1)
  let now = g.at + 2 * DAY, frost = 0; for (let d = 0; d < 96; d++) { const up: number = p.grove!.up; p.pulse(s, now += DAY); if (yearAt(now, s).snow > 0.2) { frost++; assert.equal(p.grove!.up, up, 'nothing grows in the snow') } }
  assert(frost > 5); assert.equal(p.grove!.up, TREE_STEPS); assert.deepEqual(p.grove!.home, g.home)
  // A look back shows them as they were then.
  const steps = p.grove!.steps!; assert.equal(steps.length, TREE_STEPS + 1); assert.equal(groveAt(p.grove, steps[0]! - 1), undefined); assert.equal(groveAt(p.grove, steps[4]! + 1)!.up, 4); assert.equal(groveAt(p.grove, now), p.grove)
  w.save(); assert(!('grove' in JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8'))), 'the form of his save stays as it is')
})

for (const on of [['birch'], ['birch', 'home']] as Grow[][]) test(`he sees them, walks to them, and his paws get twigs off a bush and bark off a birch, with ${on.join(' and ')}`, t => {
  const { w, s } = life(t, on, keeps(newDir(t), ALL)); assert(groveNow())
  const [x, z] = [s.x, s.z], bushes = bushesNear(x, z, 120), trees = treesNear(x, z, 120).filter(o => 'id' in o) as NewTree[]
  for (const kind of BUSHES) {
    const o = bushes.find(b => b.kind === kind && !treesNear(b.x, b.z, 3).length && !bushesNear(b.x, b.z, 3.5).some(q => q !== b) && beside(w, b)); if (!o) continue
    const word = kind === 'rose' ? 'wild rose' : kind
    assert.equal(bushAt(s)!.id, o.id); assert.match(sight(s, T0, word).text, new RegExp(word)); const way = wayTo(s, word, T0); assert(typeof way !== 'string' || /already|here|beside/i.test(way), String(way))
    const a = tries(w, 'break', ['twigs'], word); assert.deepEqual(a.good, { stick: a.good!.stick }); assert.equal(a.event, `Broke dry twigs off a ${word}`); assert.match(a.says, /dry/)
    for (let n = 0; n < 6; n++) { s.activity = { kind: 'idle' }; tries(w, 'break', ['twigs'], word) } s.activity = { kind: 'idle' }; assert.match(tries(w, 'break', ['twigs'], word).says, /gone from this/)
  }
  const birch = trees.find(o => o.model === 'birch' && o.size > 6 && !treesNear(o.x, o.z, 3.4).some(q => q !== o as unknown) && beside(w, { ...o, r: o.trunk }))!
  assert.match(sight(s, T0, 'birch').text, /white/)
  if (on.includes('home')) { assert.match(sight(s, T0, 'birch', undefined, o => w.making.tries.firewood.on(o)).text, /Thin dead branches stick out low on it\./); assert.match(w.making.tries.look('dead branches')!.text, /low on the birch beside you\./) }
  const b = tries(w, 'peel', ['bark'], 'birch'); assert(b.good!.bark! > 0); assert.equal(b.event, 'Peeled bark off a birch')
  s.activity = { kind: 'idle' }; for (let n = 0; n < 4; n++) { tries(w, 'peel', ['bark'], 'birch'); s.activity = { kind: 'idle' } } assert.match(tries(w, 'peel', ['bark'], 'birch').says, /bark is gone/)
  assert(birch); setGrow([]); putGrove(); assert.equal(bushOf(s), undefined)
})

test('a shoot gives way to what he puts down, and a bush that stands stays where it is', t => {
  const home: number[] = []; for (let i = -12; i < 13; i++) for (let j = -12; j < 13; j++) home.push(Math.floor(LAND.at[0] / KNOWN) + i, Math.floor(LAND.at[1] / KNOWN) + j)
  for (const up of [BUSH_STEPS, 0]) {
    const { w, s } = life(t, ['birch'], keeps(newDir(t), { at: T0, up, home, gone: [] })), o = plantsOf(Math.floor(s.x / PIECE), Math.floor(s.z / PIECE)).bushes[0]!
    s.heaps = [{ id: 'h', x: o.x + o.r + 0.4, z: o.z, has: {} }]; part(w).pulse(s, T0 + 1); assert.equal(part(w).grove!.gone.includes(o.id), !up); w.stop()
  }
})

test('he fells a birch as any tree and it grows again, and no tree comes out of the stump of a dead one', t => {
  const { w, s, clock } = life(t, ['birch'], keeps(newDir(t), ALL)), trees: NewTree[] = []
  for (let i = -6; i < 7; i++) for (let j = -6; j < 7; j++) trees.push(...growing(i, j).trees)
  const birch = trees.find(o => o.model === 'birch' && o.size > 6 && !treesNear(o.x, o.z, 4.4).some(q => q.x !== o.x) && beside(w, { ...o, r: o.trunk }, { 'stone axe': 1 }))!, dead = trees.find(o => o.model === 'dead')!
  assert.match(w.making.tries.attempt({ action: 'chop', things: ['stone axe'], on: 'the birch', idea: 'cut down the whole tree' }), /^You hit the trunk low down/); assert.equal(s.activity.kind === 'try' && !!s.activity.then.tree, true)
  const now = clock.now(), down = (o: NewTree) => ({ x: o.x, z: o.z, cut: 1, at: now - 9 * DAY, way: 0, down: now - 9 * DAY, up: 0 })
  s.activity = { kind: 'idle' }; Object.assign(s, { x: LAND.at[0], z: LAND.at[1] }); s.woods = [down(birch), down(dead)]; putFelled(s.woods); assert(!treesNear(birch.x, birch.z, 0.1).length && !treesNear(dead.x, dead.z, 0.1).length)
  w.making.tries.traps(); assert.deepEqual(s.woods!.map(f => [f.x, f.up]), [[birch.x, 1]]); assert.deepEqual(part(w).grove!.gone, [dead.id]); assert(!treeAt(dead.x, dead.z))
})

test('with the switch off his file waits, nobody sees them, and it goes on as it was', t => {
  const a = life(t, ['birch']); part(a.w).pulse(a.s, T0); part(a.w).pulse(a.s, part(a.w).grove!.at + 2 * DAY); a.w.save(); a.w.stop()
  const saved = () => JSON.parse(readFileSync(join(a.dir, 'grove.json'), 'utf8')), was = saved(); assert.equal(was.up, 1)
  const b = life(t, [], a.dir, T0 + 3 * DAY); assert.equal(b.w.grown.part('birch'), undefined); assert.equal(b.w.next.next?.grove, undefined); assert(!treesNear(b.s.x, b.s.z, 150).some(o => 'id' in o) && !bushesNear(b.s.x, b.s.z, 150).length); b.w.save(); b.w.stop(); assert.deepEqual(saved(), was)
  const c = life(t, ['birch'], a.dir, T0 + 3 * DAY), { v: _, ...g } = was; assert.deepEqual({ ...part(c.w).grove, at: 0 }, { ...g, at: 0 }); assert(treesNear(c.s.x, c.s.z, 150).some(o => 'id' in o)); assert(c.w.next.next?.grove); c.w.stop()
  writeFileSync(join(a.dir, 'grove.json'), '{"v":1,"home":'); const d = life(t, ['birch'], a.dir, T0 + 3 * DAY); assert(!d.s.died, 'a broken file stops nothing')
  const none = life(t, []); none.w.save(); assert(!existsSync(join(none.dir, 'grove.json')))
})

test('each plant of his land stands where it stood, for ever: a change of the land or of the rules moves none', () => {
  // He knows them, and what is gone and what grows is kept by their ids. When this fails, a change of terrain.ts, nature.ts, stories.ts, deposits.ts or of the rules here moved a tree that he can touch: change that, and not these numbers.
  const all = () => [-3, -2, -1, 0, 1].flatMap(j => [0, 1, 2, 3, 4].flatMap(i => { const p = plantsOf(i, j); return [...p.trees.map(t => `${t.id} ${t.model} ${t.x} ${t.z} ${t.size} ${t.turn} ${t.trunk}`), ...p.bushes.map(b => `${b.id} ${b.kind} ${b.x} ${b.z} ${b.size} ${b.turn} ${b.r}`)] }))
  const print = (list: string[]) => createHash('sha1').update(list.join('\n')).digest('hex').slice(0, 16)
  for (const [k, places] of [[0, 'f5b60d4694491ead'], [1, '2919a260058656a8'], [2, '6c0d6ac4dfe1b100']] as const) for (const grow of [[], ['matter', 'laws', 'drive', 'needs', 'pace', 'sense', 'stone', 'pets', 'birch']] as Grow[][]) {
    setGrow(grow); open(LANDS[k]!); plantsOf(4, 1) // also when another piece is made first
    const list = all(); assert.equal(print(list), places, `${LANDS[k]!.seed}: ${list.length} plants, the first ones are ${list.slice(0, 3).join('; ')}`)
  }
  open(LANDS[0]!); assert.deepEqual(plantsOf(2, -1).bushes.slice(0, 3).map(b => [b.id, b.kind, b.x, b.z, b.size]), [['2,-1:g5005', 'hazel', 118.34, -45.06, 2.2], ['2,-1:g5012', 'hazel', 99.48, -42.94, 2.43], ['2,-1:g5014', 'hazel', 106.88, -41.44, 2.35]])
})

const round = () => { const home: number[] = []; for (let i = -12; i < 13; i++) for (let j = -12; j < 13; j++) home.push(Math.floor(LAND.at[0] / KNOWN) + i, Math.floor(LAND.at[1] / KNOWN) + j); return home }

test('he clears a bush with an edge and shoots with his paws, in many words, and what he clears stays away', t => {
  const { w, s, dir } = life(t, ['birch'], keeps(newDir(t), ALL)), all = bushesNear(s.x, s.z, 120), axe = { 'stone axe': 1 }, stone = { 'sharp stone': 1 }
  const now = (): State['activity'] => s.activity
  const says = (action: string, things: string[], on?: string, idea?: string) => { s.activity = { kind: 'idle' }; const text = w.making.tries.attempt({ action, things, ...(on && { on }), ...(idea && { idea }) }), a = now(); return { text, event: a.kind === 'try' ? a.then.event : undefined, good: a.kind === 'try' ? a.then.good : undefined } }
  const words: [string, string[], string?, string?][] = [['cut down', ['the hazel']], ['cut', ['the bush'], undefined, 'clear the place for a hut'], ['cut', ['the hazel'], undefined, 'cut it down'], ['clear', ['the bushes']], ['remove', ['the bush']], ['use', ['stone axe'], 'the hazel', 'cut it down'], ['chop', ['stone axe'], 'the bush', 'get rid of it'], ['dig', ['the hazel'], undefined, 'pull it up with its roots']]
  const hazels = all.filter(o => o.kind === 'hazel' && !treesNear(o.x, o.z, 3).length && !bushesNear(o.x, o.z, 3.5).some(q => q !== o)); assert(hazels.length > words.length)
  for (const [action, things, on, idea] of words) {
    const o = hazels.find(o => !part(w).grove!.gone.includes(o.id) && beside(w, o))!, line = `${action} ${things} ${on} ${idea}`
    const bare = says(action, things, on, idea); assert.match(bare.text, /bend and spring back/, line); assert(!part(w).grove!.gone.includes(o.id), line)
    heap(w, action === 'cut' ? stone : axe); const cut = says(action, things, on, idea); assert.equal(cut.event, 'Cut down a hazel', line); assert(cut.good!.stick! >= 3 && cut.good!.stick! <= 6)
    assert(part(w).grove!.gone.includes(o.id) && !bushesNear(o.x, o.z, 0.1).length && !blocked(o.x, o.z), line); assert(cut.text.split(/(?<=\.) /).filter(o => !/^You have \d/.test(o)).every(isFact), cut.text)
  }
  // Only a part of it, or something beside it: the bush stays.
  const o = hazels.find(o => !part(w).grove!.gone.includes(o.id) && beside(w, o, axe))!
  for (const [action, things, on, idea] of [['cut', ['a stick'], 'the hazel', ''], ['cut', ['hazel stems'], 'hazel', 'a long straight stick'], ['break', ['twigs'], 'hazel', 'to clear my head'], ['dig', ['roots'], 'the hazel', 'dig up roots to eat'], ['gather', ['nuts'], 'hazel', '']] as const) { says(action, [...things], on, idea); assert(!part(w).grove!.gone.includes(o.id), `${action} ${things}`) }
  w.save(); assert(JSON.parse(readFileSync(join(dir, 'grove.json'), 'utf8')).gone.length >= words.length); w.stop()

  const b = life(t, ['birch'], keeps(newDir(t), { at: T0, up: 1, home: round(), gone: [] }))
  for (const [action, things, idea] of [['pull up', ['the shoots']], ['dig', ['the shoots'], 'pull them out'], ['cut', ['the bushes'], 'clear the ground'], ['cut', ['the young trees'], 'clear the place for a hut'], ['clear', ['young plants']]] as const) {
    const g = part(b.w).grove!, o = plantsOf(Math.floor(b.s.x / PIECE), Math.floor(b.s.z / PIECE)).bushes.concat(plantsOf(Math.floor(b.s.x / PIECE) + 1, Math.floor(b.s.z / PIECE)).bushes).find(o => !g.gone.includes(o.id))!
    Object.assign(b.s, { x: o.x, z: o.z, built: [], heaps: [], fires: [], carry: {}, activity: { kind: 'idle' } }); assert.match(sight(b.s, T0, 'the young plants').text, /thin/)
    const says = b.w.making.tries.attempt({ action, things: [...things], ...(idea && { idea }) }); assert.match(says, /with (its|their) roots/, `${action} ${things}: ${says}`); assert(part(b.w).grove!.gone.includes(o.id)); assert(says.split(/(?<=\.) /).every(isFact), says)
  }
})

test('a path that his feet make later keeps the shoots away, and where he built while the switch was off no bush stands in his thing', t => {
  const { w, s } = life(t, ['birch', 'trails'], keeps(newDir(t), { at: T0, up: 1, home: round(), gone: [] })), p = part(w), [i, j] = [Math.floor(s.x / PIECE), Math.floor(s.z / PIECE)], [a, b] = plantsOf(i, j).bushes as [Bush, Bush]
  p.pulse(s, T0 + 1); assert(!p.grove!.gone.includes(a.id) || !p.grove!.gone.includes(b.id)); const o = p.grove!.gone.includes(a.id) ? b : a
  const f = w.grown!.part<{ file: { wear: Record<string, number> } } & Groves>('trails')!; f.pulse(s, T0 + 1); f.file.wear[`${Math.floor(o.x)},${Math.floor(o.z)}`] = 0.4
  p.pulse(s, T0 + 2 * DAY); assert.equal(p.grove!.up, 2); assert(p.grove!.gone.includes(o.id), 'on his path'); w.stop()
  const c = life(t, ['birch'], keeps(newDir(t), { at: T0, up: TREE_STEPS, home: round(), gone: [] })), q = plantsOf(i, j).bushes[0]!, next = { ...c.s.built[0] }
  Object.assign(c.s, { built: [{ ...next, id: 'late', what: 'table', x: q.x, z: q.z, turn: 0, left: 0, wear: 0, mix: {} }] }); part(c.w).pulse(c.s, T0 + 1); assert(part(c.w).grove!.gone.includes(q.id))
})

test('while his mind waits nothing of the land is made again', t => {
  const { w, s } = life(t, ['birch']), p = part(w); p.pulse(s, T0); const at = p.grove!.at, was = land(); let news = 0; w.on('change', () => news++)
  p.held(DAY); p.pulse(s, T0 + DAY); assert.equal(p.grove!.at, at + DAY); assert.equal(land(), was, 'the same ways'); assert.equal(news, 0)
})

test('he looks at a bush, at the young plants and at the birch by many names', t => {
  const { w, s } = life(t, ['birch'], keeps(newDir(t), ALL)), o = bushesNear(s.x, s.z, 120).find(o => o.kind === 'hazel' && !bushesNear(o.x, o.z, 5).some(q => q !== o) && beside(w, o))!
  for (const word of ['hazel', 'the bush', 'the bushes', 'large bush', 'hazel bush']) { assert.match(sight(s, T0, word).text, /hazel/, word); const way = wayTo(s, word, T0); assert(typeof way !== 'string' && way.name === 'the nearest hazel', word) }
  assert.match(w.making.tries.attempt({ action: 'hit', things: ['the hazel'] }), /bend and spring back/); s.activity = { kind: 'idle' }; assert.match(w.making.tries.attempt({ action: 'pick', things: ['nuts'], on: 'hazel' }), /nothing to eat/); s.activity = { kind: 'idle' }
  assert(o); const birch = treesNear(s.x, s.z, 120).find(o => o.model === 'birch' && o.size > 6 && !treesNear(o.x, o.z, 3.4).some(q => q.x !== o.x) && beside(w, { ...o, r: o.trunk })); assert(birch)
  for (const [action, things, on, idea] of [['peel', ['the birch']], ['use', ['paws'], 'birch', 'peel off the bark'], ['cut', ['bark'], 'the birch', 'sheets']] as const) { s.trees = {} as typeof s.trees; s.activity = { kind: 'idle' }; assert.match(w.making.tries.attempt({ action, things: [...things], ...(on && { on }), ...(idea && { idea }) }), /claw under the white bark/, action) }
  s.activity = { kind: 'idle' }; assert.match(w.making.tries.attempt({ action: 'hit', things: ['the birch'] }), /^The tree does not move/)
})
