import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { heap, spot, TREES } from './home.ts'
import { World } from '../src/server/world.ts'
import type { Have } from '../src/shared/craft.ts'
import { behindTree, canReach } from '../src/shared/land.ts'
import { firstSourcesNear, KINDS, sourceOf, sourcesNear } from '../src/shared/nature.ts'
import { isFlint } from '../src/shared/flints.ts'
import { homeland, openedLand, openLand } from '../src/shared/terrain.ts'
import { materials, newLife, steps } from '../tools/first-steps.ts'

const DAY = 24 * 3600_000, START = Date.UTC(2026, 5, 4, 9, 20)
/** The world as it is in a test: no thought comes, and the clock is ours. */
function world(t: { mock: { timers: { enable(o: { apis: ('Date' | 'setInterval' | 'setTimeout')[]; now: number }): void } }; after(f: () => void): void }) {
  t.mock.timers.enable({ apis: ['Date', 'setInterval', 'setTimeout'], now: START })
  const w = new World(mkdtempSync(join(tmpdir(), 'wood-')))
  t.after(() => w.stop())
  return w
}
const TREE = TREES.find(o => o.model === 'olive' && behindTree([o.x, o.z]))!
/** He tries something: what he hears, and what comes of it. */
function tries(w: World, has: Have, action: string, things: string[], more: { idea?: string; on?: string } = {}, tree = false) {
  const [x, z] = tree ? [TREE.x + TREE.trunk + 0.4, TREE.z] : spot(12, 1, 2.2)
  Object.assign(w.state, { x, z, heading: 0, built: [], heaps: [], fires: [], carry: {}, activity: { kind: 'idle' } })
  heap(w, has)
  const says = w.making.tries.attempt({ action, things, ...more }), a = w.state.activity
  return { says, good: a.kind === 'try' ? a.then.good : undefined }
}

test('the dark stones at the water came later: every place of the first land is where it was, in the land of his life too', () => {
  const was = openedLand()
  try {
    openLand(homeland(33))
    const at = openedLand().at, old = firstSourcesNear(at, 150), all = sourcesNear(at, 150)
    // Written with the code before the dark stones came.
    assert.equal(old.length, 759)
    assert.equal(createHash('sha256').update(old.map(s => `${s.id} ${s.what} ${s.at.join()}`).join('\n')).digest('hex').slice(0, 16), '2e83d6294e167e49')
    assert.deepEqual(all.filter(s => !isFlint(s.id)), old)
    const more = all.filter(s => isFlint(s.id)), can = canReach(at)
    assert(more.length > 8 && more.every(s => s.what === 'flint' && !old.some(o => o.id === s.id)))
    assert(more.some(s => can(s.at) && Math.hypot(s.at[0] - at[0], s.at[1] - at[1]) < 25), 'none is near his home')
    for (const s of more) assert.deepEqual(sourceOf(s.id), s)
    assert.equal(KINDS.flint.far, KINDS.stone.far) // he sees one from as far as any other stone
  } finally { openLand(was) }
})

test('in a new life nothing but the season and rare things is in the way of what he can make', () => {
  const was = openedLand()
  try {
    const { s, now, at } = newLife(33), missing = steps(s, now, at).flatMap(o => o.missing.map(m => ({ form: o.form, ...m })))
    assert.equal(materials(s, now, at).get('flint')!.why, 'seen')
    assert.deepEqual(missing.filter(m => m.why.why !== 'out of season').map(m => m.form), ['lantern']) // resin is rare
  } finally { openLand(was) }
})

test('his paws break thin dead branches off a tree, and a tree has only few of them', t => {
  const w = world(t), go = () => tries(w, {}, 'break', ['dead branch'], { on: 'the tree', idea: 'break off a dead branch by hand' }, true)
  const first = go()
  assert.match(first.says, /^You pull at a thin dead branch/); assert.deepEqual(first.good, { stick: 3 }) // no poles
  assert.deepEqual(tries(w, {}, 'snap', ['thin branches'], { on: 'tree' }, true).good, { stick: 3 })
  const last = go(); assert.match(last.says, /gone from this tree/); assert.equal(last.good, undefined)
  assert.equal(w.making.tries.branches(TREE), 4) // the living ones are all there still
  w.state.trees = Object.fromEntries(Object.entries(w.state.trees).map(([k, o]) => [k, { ...o, at: o.at - 40 * DAY }]))
  assert.deepEqual(go().good, { stick: 3 })
  assert.match(tries(w, {}, 'peel', ['bark'], { on: 'tree' }, true).says, /^The bark sits tight/)
})

test('plain words about wood get a true answer', t => {
  const w = world(t), says = (...a: Parameters<typeof tries> extends [unknown, ...infer R] ? R : never) => tries(w, ...a)
  assert.match(says({ stick: 2 }, 'snap', ['stick'], { idea: 'firewood for the fire' }).says, /^The stick bends and cracks/)
  assert.match(says({ pole: 2 }, 'break', ['pole']).says, /too thick for your paws/)
  for (const [act, idea] of [['carve', 'a hook'], ['make', 'a hook to catch fish'], ['chop', 'firewood']] as const) assert.match(says({ stick: 4, stone: 2 }, act, ['stick'], { idea }).says, /^The wood only gets a dent. Nothing here cuts it./)
  // It becomes no stick for digging and no boards when he wants something else.
  for (const [k, idea] of [['stick', 'a hook'], ['stick', 'a small bear'], ['log', 'a bowl']] as const) { const o = says({ 'sharp stone': 1, [k]: 1 }, 'carve', [k], { idea }); assert.equal(o.good, undefined); assert.match(o.says, new RegExp(`does not look like ${idea}\\.$`)) }
  assert.deepEqual(says({ 'sharp stone': 1, stick: 1 }, 'carve', ['stick'], { idea: 'a digging stick' }).good, { 'digging stick': 1 })
  assert.deepEqual(says({ 'stone axe': 1, log: 1 }, 'split', ['log'], { idea: 'boards' }).good, { board: 3 })
  // All of the poles lay in the upper side, so "there are no poles in it" would be a lie.
  const shelf = says({ pole: 6, vine: 2 }, 'build', ['pole', 'vine'], { idea: 'a shelf' }).says
  assert.match(shelf, /Nothing holds it up\. All the poles went into other parts of it\./)
  assert.doesNotMatch(says({ grass: 6 }, 'make', ['grass'], { idea: 'a hat' }).says, /do not know how/)
})

test('a boat of four logs or a star of sticks on the ground is no carving, and a hook of one stick is', t => {
  const w = world(t)
  for (const edge of [{}, { 'sharp stone': 1 }] as Have[]) {
    const says = (action: string, things: string[], idea: string) => { w.state.heaps = []; w.state.built = []; w.state.activity = { kind: 'idle' }; heap(w, { pole: 8, log: 4, stick: 12, board: 6, ...edge }); return w.making.tries.attempt({ action, things, idea }) }, cuts = /^(The wood only gets a dent|Chips fall on your feet)/
    for (const [a, th, idea] of [['build', '4 logs', 'a boat'], ['build', 'log', 'a raft'], ['make', '3 sticks', 'a star on the ground'], ['make', '4 sticks', 'a pattern'], ['make', 'sticks', 'a hook'], ['build', '2 logs', 'a bowl'], ['build', 'log', 'a boat']] as const) assert.doesNotMatch(says(a, [th], idea), cuts, `${a} ${th} ${idea}`)
    for (const [a, th, idea] of [['make', 'stick', 'a hook'], ['make', '1 log', 'a bowl'], ['carve', 'stick', 'a hook'], ['cut', '1 log', 'a boat'], ['build', 'a pole', 'a flute']] as const) assert.match(says(a, [th], idea), cuts, `${a} ${th} ${idea}`)
  }
})
