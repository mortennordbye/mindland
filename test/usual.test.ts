/** The usual way with a thing of his: how he learns it, what it does in the real world, and that it stops at each surprise. */
import { fire, LAND, settle, shelter, SOURCES, spot, thing } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { FARM_KINDS } from '../src/server/farm-stuff.ts'
import { make } from '../src/server/making-tools.ts'
import { Matters } from '../src/server/matters.ts'
import { Ties } from '../src/server/ties.ts'
import { BROKE_TWICE, learn, LOOK_AFTER, lookAfter, NO_USUAL, SAYS, tending } from '../src/server/usual.ts'
import { World } from '../src/server/world.ts'
import { DAY, dayOf, HOUR, hourOf, MINUTE, until } from '../src/shared/clock.ts'
import { BANNED, setGrow } from '../src/shared/grow.ts'
import type { Habit } from '../src/shared/habits.ts'
import { stuff } from '../src/shared/craft.ts'
import { blocked, connected, waterNear, type Pt } from '../src/shared/land.ts'
import { standOf, type Built } from '../src/shared/made.ts'
import { sourcesNear } from '../src/shared/nature.ts'
import type { Worst } from '../src/shared/need.ts'
import { rainAt } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import { live } from '../src/shared/state.ts'
import { MOST_MOVES, type Move, type Tie } from '../src/shared/ties.ts'

const BORN = Date.UTC(2027, 5, 1)
let DAWN = BORN + 5 * DAY + until(8, BORN)
while ([0, 1, 2, 3, 4, 5].some(h => rainAt(DAWN + h * HOUR, { born: BORN }) > 0)) DAWN += DAY
const ADVICE = /\b(should|could|must|maybe|perhaps|need|better|try|habit)\b/i
const fair = (t: string) => { assert.doesNotMatch(t, BANNED, t); assert.doesNotMatch(t, ADVICE, t); assert.doesNotMatch(t, /[{}~]|undefined|\b[bfhs]\d/, t); return t }

const look: Move = { name: 'look_at', input: { target: 'fish trap' } }, take = (what?: string, how_many?: number): Move => ({ name: 'gather', input: { ...(what && { what }), ...(how_many && { how_many }) } }), eat = (what?: string): Move => ({ name: 'eat', input: what ? { what } : {} })
const lay = (what: string, on: string): Move => ({ name: 'put_down', input: { what, on } }), wood = (things: string[], action = 'burn', on = 'fire'): Move => ({ name: 'try', input: { action, things, on } }), WATER: Move = { name: 'water_plants', input: {} }

/** Shallow water where no fish live within his reach, so what he takes is from the trap. */
const POOLS: Pt[] = (() => {
  const out: Pt[] = []
  for (let r = 6; r < 60 && out.length < 2; r += 1) for (let a = 0; a < 6.28 && out.length < 2; a += 0.15) {
    const p = waterNear(LAND.at[0] + Math.cos(a) * r, LAND.at[1] + Math.sin(a) * r, 1)
    if (!p || out.some(o => Math.hypot(o[0] - p[0], o[1] - p[1]) < 8)) continue
    const b = { what: 'fish trap', x: p[0], z: p[1], turn: 0 } as Built, at = standOf(b)
    if (Math.hypot(at[0] - p[0], at[1] - p[1]) < 1.4 && !blocked(...at) && connected(LAND.at, at) && !sourcesNear(at, 3).length) out.push(p)
  }
  return out
})()

/** A life with the ties of his world. */
function life(t: TestContext) {
  setGrow(['drive', 'needs']); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: DAWN })
  const dir = mkdtempSync(join(tmpdir(), 'ai-usual-')), w = new World(dir), s = w.state, ties = w.grown.ties!, set = { worst: undefined as Worst | undefined }
  t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  Object.assign(s, { born: BORN, woke: DAWN, items: [], seen: allSeen(), activity: { kind: 'idle' } }); s.body = { ...s.body, food: 40, water: 90, warm: 80 }
  w.wild.stop(); s.wild.hog = { ...s.wild.hog, then: 'den', until: DAWN + 90 * DAY }; if (s.wild.beasts) s.wild.beasts.all = {} as never
  Object.assign(w, { worst: () => set.worst })
  const away = () => { w.goTo(spot(-8, 0)); settle(t, w); ties.looks(w.state, w.now()); ties.told() }
  /** One act of his own, as his mind does it. */
  const act = ({ name, input: i }: Move) => {
    const what = i.what as string | undefined, says = name === 'look_at' ? w.lookAt(i.target as string) : name === 'eat' ? w.eat(what) : name === 'put_down' ? w.making.tries.layDown(what, i.on as string) : name === 'water_plants' ? w.water() : name === 'drink' ? w.drink() : make(w, name, i)!
    ties.did({ name, input: i }, true, w.now(), w.state); settle(t, w); return says
  }
  /** One visit of his own, and he goes away again. */
  const visit = (b: { id: string }, acts: Move[]) => { const o = w.state.built.find(o => o.id === b.id), f = w.state.fires.find(o => o.id === b.id); w.goTo(o ? w.making.stand(o) : [f!.x, f!.z + 0.95]); settle(t, w); ties.sees(w.state, w.now(), b); const says = acts.map(act); ties.looks(w.state, w.now()); ties.told(); away(); return says }
  const tie = (b: { id: string }) => ties.byId(b.id)!, has = (b: { id: string }, what: string) => w.state.heaps.find(h => h.in === b.id)?.has[what]?.n ?? 0, paws = (what: string) => w.state.carry[what]?.n ?? 0
  const put = (b: Built, what: string, n: number, old = 0) => { const s = w.state; s.heaps = [...s.heaps.filter(h => h.in !== b.id), ...(n ? [{ id: `h${b.id}`, x: b.x, z: b.z, in: b.id, has: { [what]: { n, old, wet: 0 } } }] : [])] }
  const carry = (all: Record<string, number>) => { w.state.carry = Object.fromEntries(Object.entries(all).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) }
  /** He knows this way: two visits as they were, written down. */
  const knows = (b: Built | { id: string }, usual: Move[], more: Partial<Tie> = {}) => { ties.made(w.state, b as Built, w.now()); const o = tie(b), is = { ...o, usual, last: usual, ...more }; Object.assign(o, is); return is }
  const after = async (name: string) => { let r: Awaited<ReturnType<typeof lookAfter>> | undefined; const p = lookAfter(w, ties, name).then(o => { r = o }); for (let i = 0; i < 2000 && !r; i++) { await null; await null; await null; if (!r && w.state.activity.kind !== 'idle') t.mock.timers.tick(1000) } assert(r, 'it never ended'); await p; fair(r.says); return r }
  /** The body alone, step by step, without the habits. between: before each act after the walk. */
  const alone = (b: { id: string }, between = (_i: number) => {}) => { const r = tending(w, ties, b.id, true); if (!r) return; let i = 0; while (r.next()) { settle(t, w); between(i++) } fair(r.says); return r }
  return { w, s: () => w.state, dir, ties, set, away, act, visit, tie, has, paws, put, carry, knows, after, alone }
}
type Life = ReturnType<typeof life>
const trap = (l: Life, n = 0, i = 0, old = 0) => { const [x, z] = POOLS[i]!, b = thing(l.w, 'fish trap', { x, z, turn: 0 }, { mix: {} }); l.put(b, 'fish', n, old); return b }
const box = (l: Life, what: string, n: number) => { const [x, z] = spot(6, 6), b = thing(l.w, 'box', { x, z, turn: 0 }); l.put(b, what, n); return b }
const WAY = [take('fish'), eat('fish')]

// ---- what he learns

const bare = (more: Partial<Tie> = {}): Tie => ({ id: 'b1', name: 'fish trap', x: 0, z: 0, since: DAWN, worth: 0.5, at: DAWN, gave: {}, seen: DAWN, look: '', n: 0, runs: [{ at: DAWN, way: 20, took: 5, got: 16, found: 'more' }], ...more })
const visits = (...all: Move[][]) => all.reduce(learn, bare()), names = (t: Tie) => t.usual?.map(m => m.name)

test('two visits that were the same make a usual way, and the words need not be the same', () => {
  assert.equal(visits([look, ...WAY]).usual, undefined); assert.deepEqual(names(visits([look, ...WAY], [take('2 fish'), eat()])), ['gather', 'eat'])
  assert.deepEqual(visits([take('fish'), eat('fish')], [take(), eat()]).usual, WAY, 'the one in which he named it stays'); assert.equal(visits(WAY, [take('fish')]).usual, undefined); assert.equal(visits([take('fish')], [take('nuts')]).usual, undefined)
  assert.deepEqual(names(visits([look], [look, look])), ['look_at']); assert.equal(visits([]).last, undefined)
  const many = Array.from({ length: 6 }, (_, i) => lay(['fish', 'nuts', 'roots', 'berries', 'herbs', 'stick'][i]!, 'box')); assert.equal(visits(many, many).usual!.length, MOST_MOVES)
  assert.deepEqual(visits(WAY, WAY, WAY).usual, WAY); assert.equal(learn({ ...visits(WAY), broke: 1 }, WAY).broke, undefined)
})

test('an empty trap is no other way, and what belongs to no usual way ends it', () => {
  const none = (t: Tie) => ({ ...t, runs: [{ ...t.runs[0]!, got: 0 }] })
  let t = visits(WAY); t = learn(none(t), [look]); assert.deepEqual(t.last, WAY); t = learn({ ...t, runs: bare().runs }, WAY); assert.deepEqual(t.usual, WAY)
  t = learn(learn(none(t), [look]), [look]); assert.deepEqual(t.usual, WAY); const only = [take('fish')]; t = learn(learn({ ...t, runs: bare().runs }, only), only); assert.deepEqual(t.usual, only, 'he does not eat there any more')
  const cook: Move = { name: 'try', input: { action: 'cook', things: ['fish'], on: 'fire' } }; assert.deepEqual(visits([take('fish'), cook, eat('cooked fish')], [take('fish'), cook, eat('cooked fish')]).usual, only)
  for (const [m, is] of [[wood(['2 sticks']), true], [wood(['2 sticks'], 'stack'), true], [wood(['fish']), false], [wood(['fish'], 'hang', 'drying rack'), true], [wood(['fish'], 'hang', 'over the fire'), false], [wood(['reeds'], 'weave', ''), false], [lay('stick', 'fire'), true], [{ name: 'go_on', input: {} }, true]] as [Move, boolean][]) assert.equal(!!visits([m], [m]).usual, is, JSON.stringify(m))
})

test('the words can reach him, and the tool gives no advice', () => { for (const t of [...Object.values(SAYS), NO_USUAL, LOOK_AFTER.description!]) fair(t.replace('{it}', 'your fish trap').replace('{who}', 'The fox')) })

// ---- the trap

test('he learns it from what he truly does at his trap, and then one act does all of it', async t => {
  const l = life(t), b = trap(l, 1); assert.equal(POOLS.length, 2); l.ties.made(l.s(), b, l.w.now()); l.away()
  assert.deepEqual(await l.after('fish trap'), { says: NO_USUAL, worked: false }); assert.deepEqual(await l.after('boat'), { says: NO_USUAL, worked: false })
  for (let i = 0; i < 2; i++) { l.s().body.food = 40; l.put(b, 'fish', 1); l.visit(b, [look, ...WAY]); l.w.goTo(spot(-8, 6)); settle(t, l.w) }
  assert.deepEqual(names(l.tie(b)), ['gather', 'eat']); l.put(b, 'fish', 1); l.s().body.food = 40
  const r = await l.after('my fish trap'); assert(r.worked); assert.match(r.says, /^You went to your fish trap\. A fish trap\. A fish is in it\. You have 1 fish now\. You ate 1 fish\./)
  assert.deepEqual([l.has(b, 'fish'), l.paws('fish')], [0, 0]); assert(l.s().events.some(e => e.at > l.w.now() - HOUR && e.text === 'Ate fish')); assert.equal(l.tie(b).usual?.length, 2, 'a run teaches nothing new')
})

test('no fish: he looks, and that is all', async t => {
  const l = life(t), b = trap(l); l.knows(b, WAY); l.away(); const food = l.s().body.food
  const r = await l.after('fish trap'); assert(r.worked); assert.equal(r.says, 'You went to your fish trap. A fish trap. No fish is in it now.'); assert(l.s().body.food <= food); assert.equal(l.tie(b).broke, undefined)
  l.away(); const a = l.alone(b)!; assert.equal(a.says, 'A fish trap. No fish is in it now.'); assert(!a.stopped); assert(l.tie(b).usual)
})

test('a bad fish stops him, and he touches nothing', async t => {
  const l = life(t), b = box(l, '', 0); l.knows(b, WAY); l.away(); l.put(b, 'fish', 1, 0.9)
  const r = await l.after('box'); assert(!r.worked); assert.match(r.says, /smells? old.*\. You did nothing more there\.$/); assert.deepEqual([l.has(b, 'fish'), l.paws('fish')], [1, 0]); assert.equal(l.tie(b).broke, undefined, 'it is no fault of the way')
  l.away(); assert(l.alone(b)!.stopped); assert.equal(l.has(b, 'fish'), 1, 'also when he has seen it once')
})

test('two fish when he is full: he takes them as always, and eats nothing', async t => {
  const l = life(t), b = trap(l); l.knows(b, WAY); l.away(); l.put(b, 'fish', 2); l.s().body.food = 100
  const r = await l.after('fish trap'); assert(r.worked); assert.doesNotMatch(r.says, /\bate\b|full/); assert.deepEqual([l.has(b, 'fish'), l.paws('fish')], [0, 2])
})

test('his body alone eats raw fish only out of his trap, fresh, when he is hungry and he chose it there before', t => {
  const l = life(t), b = trap(l), run = (food: number, way = WAY, old = 0) => { l.knows(b, way); l.away(); l.s().carry = {}; l.put(b, 'fish', 2, old); l.s().body.food = food; const r = l.alone(b)!; return [r.stopped, /\bate\b/.test(r.says), l.has(b, 'fish'), l.paws('fish')] }
  assert.deepEqual(run(15), [false, true, 0, 0]); l.s().body.sick = 0; delete l.s().known['ill fish']
  assert.deepEqual(run(45), [false, false, 0, 2], 'he is not hungry enough for it'); assert.deepEqual(run(15, [take('fish')]), [false, false, 0, 2], 'he never ate it there')
  l.s().known['ate fish'] = l.w.now() - HOUR; l.s().known['ill fish'] = l.w.now(); assert.deepEqual(run(15), [false, false, 0, 2], 'the last one made him ill')
  // Full: no more than he took the last times, and the rest stays in the water.
  assert.deepEqual(run(90), [false, false, 1, 1]); assert.deepEqual(run(90, [{ ...take('fish'), n: 2 }]), [false, false, 0, 2])
})

test('a fish that swims in the trap does not get old: one that is long in it makes no other fish bad', async t => {
  const l = life(t), b = trap(l, 2, 0, 0.9), fish = () => l.s().heaps.find(h => h.in === b.id)!.has.fish!
  t.mock.timers.tick(HOUR); l.w.describe(true); assert.equal(fish().n, 2); assert(fish().old < 0.15); const later = live(l.s(), l.w.now() + 5 * DAY), those = later.heaps.find(h => h.in === b.id)!.has.fish!; assert.equal(those.n, 2); assert(those.old < 0.15); assert.doesNotMatch(later.news.join(), /smells bad/); l.put(b, 'fish', 2)
  l.knows(b, WAY); l.away(); const r = await l.after('fish trap'); assert(r.worked); assert.doesNotMatch(r.says, /smells old/)
  const [x, z] = spot(6, 6); l.s().heaps.push({ id: 'hout', x, z, has: { fish: { n: 1, old: 0, wet: 0 } } }); t.mock.timers.tick(2 * HOUR); l.w.describe(true); assert(l.s().heaps.find(h => h.id === 'hout')!.has.fish!.old > 0, 'on land it gets old')
})

// ---- the round: where he brings what he took

const hang: Move = { name: 'try', input: { action: 'hang', things: ['fish'], on: 'drying rack' } }, cookIt: Move = { name: 'try', input: { action: 'cook', things: ['1 fish'], on: 'fire' } }, pick: Move = { name: 'pick_up', input: { thing: 'fish' } }
const rack = (l: Life) => { const [x, z] = spot(6, 6); return thing(l.w, 'drying rack', { x, z, turn: 0 }) }
/** He takes the fish with pick_up, as he does in his life, and brings it there. */
const round = (t: TestContext, l: Life, b: Built, to: { id: string }, does: Move) => {
  l.s().carry = {}; l.s().body.food = 80; l.put(b, 'fish', 1); const at = l.w.state.built.find(o => o.id === b.id)!; l.w.goTo(l.w.making.stand(at)); settle(t, l.w); l.ties.sees(l.s(), l.w.now(), b)
  l.w.pickUp('fish'); l.ties.did({ ...pick, n: 1 }, true, l.w.now(), l.s()); settle(t, l.w); assert.equal(l.paws('fish'), 1)
  l.ties.looks(l.s(), l.w.now()); l.ties.told(); l.visit(to, [does])
}

test('two times he brought the fish to his rack: then one act goes all the way, and it learns it only from what he did himself', async t => {
  const l = life(t), b = trap(l), r = rack(l); for (const o of [b, r]) l.ties.made(l.s(), o, l.w.now()); l.away()
  round(t, l, b, r, hang); assert.equal(l.tie(b).then, undefined); round(t, l, b, r, hang)
  assert.deepEqual(names(l.tie(b)), ['gather'], 'to pick a fish up out of it is to take it'); assert.equal(l.tie(b).then?.to, r.id)
  l.put(b, 'fish', 1); l.s().carry = {}; const n = l.has(r, 'fish') + l.has(r, 'dried fish'), one = await l.after('fish trap'); t.diagnostic(one.says)
  assert(one.worked); assert.match(one.says, /^You went to your fish trap\. .*You have 1 fish now\. You went to your drying rack\. .*hangs on the drying rack now\./); assert.equal(l.paws('fish'), 0); assert.equal(l.has(r, 'fish') + l.has(r, 'dried fish'), n + 1)
  assert.equal(l.tie(b).then?.broke, undefined)
  // The rack is gone: he keeps the fish, he hears it, and after two times it is no part of the way any more.
  l.away(); l.s().built = l.s().built.filter(o => o.id !== r.id); l.s().heaps = l.s().heaps.filter(h => h.in !== r.id); l.put(b, 'fish', 1); const gone = await l.after('fish trap'); t.diagnostic(gone.says); assert.match(gone.says, /Your drying rack is not where it was\./); assert.equal(l.paws('fish'), 1)
})

test('the same with his fire: he cooks it there when it burns, and hears when it does not. His body alone cooks nothing', async t => {
  const l = life(t), b = trap(l), [x, z] = spot(6, 6), f = (l.w.goTo([x, z]), settle(t, l.w), fire(l.w, 30)), { id } = f; l.ties.made(l.s(), b, l.w.now()); l.away()
  round(t, l, b, { id }, cookIt); round(t, l, b, { id }, cookIt); assert.equal(l.tie(b).then?.to, 'fire')
  l.put(b, 'fish', 1); l.s().carry = {}; const one = await l.after('fish trap'); t.diagnostic(one.says); assert(one.worked); assert.equal(l.paws('fish'), 0); assert.equal(l.paws('cooked fish'), 1)
  l.away(); l.s().carry = {}; l.put(b, 'fish', 1); l.alone(b); assert.deepEqual([l.paws('fish'), l.paws('cooked fish')], [1, 0], 'alone he only takes it')
  l.s().fires = l.s().fires.map(o => ({ ...o, until: l.w.now() - 1 })); l.away(); l.s().carry = {}; l.put(b, 'fish', 1); const out = await l.after('fish trap'); t.diagnostic(out.says); assert.match(out.says, /The fire is out\./); assert.equal(l.paws('fish'), 1)
})

test('a drink beside the trap is no other visit and no other way', () => {
  const drink: Move = { name: 'drink', input: {} }
  assert.deepEqual(names(visits([pick2, drink], [pick2])), ['gather']); assert.deepEqual(names(visits([pick2], [pick2, drink])), ['gather', 'drink']); assert.deepEqual(names(visits([drink], [drink])), ['drink'])
})
const pick2: Move = { name: 'gather', input: { what: 'fish', how_many: 1 }, n: 1 }

test('something that he never saw there stops him', async t => {
  const l = life(t), b = trap(l); l.knows(b, WAY); l.away(); l.put(b, 'bone', 1)
  assert(!(await l.after('fish trap')).worked); assert.equal(l.has(b, 'bone'), 1); l.put(b, '', 0); l.away(); assert(!(await l.after('fish trap')).worked, 'it is gone again, and it was not he'); l.away(); assert((await l.after('fish trap')).worked)
  l.away(); l.s().built = l.s().built.map(o => (o.id === b.id ? { ...o, wear: 0.6 } : o)); assert.match((await l.after('fish trap')).says, /torn large holes in it.* You did nothing more there\.$/)
})

test('somebody took the trap apart on his way: he sees it only when he is there', async t => {
  const l = life(t), b = trap(l, 1); l.knows(b, WAY); l.away(); const r = tending(l.w, l.ties, b.id, false)!; assert(r.next()); t.mock.timers.tick(1000); l.s().built = []; l.s().heaps = []; assert.equal(r.says, '')
  settle(t, l.w); assert(!r.next()); assert(r.stopped); assert.equal(fair(r.says), 'You went to your fish trap. Your fish trap is not where it was.'); assert.equal(l.tie(b), undefined); assert(!r.next()); assert.equal(tending(l.w, l.ties, b.id, false), undefined)
  // It was gone before he went: the way there does not tell it.
  const c = trap(l, 1); l.knows(c, WAY); l.away(); l.s().built = []; l.s().heaps = []; const q = tending(l.w, l.ties, c.id, true)!; assert(q.next()); const a = l.s().activity; assert(a.kind === 'walk' && !/trap/.test(a.to)); settle(t, l.w); assert(!q.next()); assert.match(q.says, /^Your fish trap is not where/)
})

test('two traps: he goes to the one that is meant, and takes nothing out of the other one', async t => {
  const l = life(t), a = trap(l, 1), b = trap(l, 1, 1); l.knows(a, WAY); l.knows(b, WAY)
  for (const [one, other] of [[a, b], [b, a]] as const) { l.away(); l.carry({}); l.put(a, 'fish', 1); l.put(b, 'fish', 1); const r = l.alone(one)!; assert(!r.stopped); assert.deepEqual([l.has(one, 'fish'), l.has(other, 'fish'), l.paws('fish')], [0, 1, 1]) }
  l.away(); delete l.tie(a).usual; l.put(b, 'fish', 1); assert.match((await l.after('fish trap')).says, /^You went to a fish trap of yours\./); assert.equal(l.has(b, 'fish'), 0, 'only with this one he has a usual way')
})

// ---- what stops him

test('an animal, a voice, another need and a sleep stop it between two acts', t => {
  const l = life(t), b = trap(l), fresh = () => { l.away(); l.carry({}); l.put(b, 'fish', 1); l.s().body.food = 40; l.set.worst = undefined; l.s().unheard = []; l.s().wild.hog = { ...l.s().wild.hog, then: 'den' }; l.s().woke = l.w.now() - HOUR }
  l.knows(b, WAY); const run = (what: () => void, at = 0) => { fresh(); const r = tending(l.w, l.ties, b.id, false)!; for (let i = 0; r.next(); i++) { settle(t, l.w); if (i === at) what() } assert(r.stopped); return fair(r.says) }
  const hog = () => { const s = l.s(); s.wild.hog = { ...s.wild.hog, path: [[s.x + 3, s.z]], start: l.w.now() - HOUR, then: 'sniff', until: l.w.now() + DAY } }
  assert.match(run(hog), /is near you, and you stopped\.$/); assert.equal(l.has(b, 'fish'), 1)
  assert.match(run(hog, 1), /You have 1 fish now\. .* is near you, and you stopped\.$/); assert.equal(l.paws('fish'), 1, 'what he took he has')
  assert.match(run(() => { l.s().unheard = [{ at: l.w.now(), text: 'Hello' }] as never }), /Something came between, and you stopped\.$/); assert.equal(l.has(b, 'fish'), 1)
  assert.match(run(() => { l.set.worst = { key: 'water', step: 4, pulse: 0 } }), /You did nothing more there\.$/); assert.equal(l.has(b, 'fish'), 1)
  run(() => { l.s().woke = l.w.now() }); assert.equal(l.has(b, 'fish'), 1); assert.equal(l.tie(b).broke, undefined)
  // The need for which he came stops nothing, and neither does one that was so before.
  l.tie(b).gave = { food: { at: 1, n: 1 } }; fresh(); let r = tending(l.w, l.ties, b.id, false)!; r.next(); settle(t, l.w); l.set.worst = { key: 'food', step: 4, pulse: 0 }; while (r.next()) settle(t, l.w); assert(!r.stopped)
  fresh(); l.set.worst = { key: 'water', step: 4, pulse: 0 }; r = tending(l.w, l.ties, b.id, false)!; while (r.next()) settle(t, l.w); assert(!r.stopped)
})

test('an act that fails stops it, and after two times the way is forgotten', async t => {
  const l = life(t), b = box(l, 'nuts', 2); l.knows(b, [lay('stone', 'the old chest'), take('nuts')]); assert.equal(BROKE_TWICE, 2)
  for (let i = 0; i < 2; i++) { l.away(); l.carry({ stone: 1 }); const r = await l.after('box'); assert(!r.worked); assert.match(r.says, /There is no "the old chest" within reach\. You did nothing more there\.$/); assert.equal(l.has(b, 'nuts'), 2); assert.equal(l.tie(b).broke, i ? undefined : 1) }
  assert.equal(l.tie(b).usual, undefined); assert.equal((await l.after('box')).says, NO_USUAL)
})

// ---- a fire, a store, a garden

test('a fire: he puts wood on it with his mind, and his body alone only looks', async t => {
  const l = life(t); Object.assign(l.s(), { x: spot(6, 6)[0], z: spot(6, 6)[1] }); const f = fire(l.w, 3), feed = [wood(['2 sticks'])], hours = () => (l.s().fires[0]!.until - l.w.now()) / HOUR
  l.carry({ stick: 9 }); l.ties.sheltered(l.s(), { air: 0, fire: 30, wind: 0, rain: 0, roof: 0, walls: 0, sun: 0 } as never, 1, l.w.now())
  assert(l.ties.byId(f.id), 'it keeps him warm')
  l.away(); l.visit(f, feed); l.visit(f, feed); assert.deepEqual(names(l.tie(f)), ['try']); const was = hours(), n = l.paws('stick')
  const r = await l.after('fire'); assert(r.worked); assert.match(r.says, /^You went to your fire\. The fire burns\. 2 sticks went into the fire\. It grows\./); assert(hours() > was); assert.equal(l.paws('stick'), n - 2)
  l.away(); const a = l.alone(f)!; assert(a.stopped); assert.match(a.says, /^The fire burns\./); assert.equal(l.paws('stick'), n - 2)
  l.away(); l.carry({}); assert.match((await l.after('fire')).says, /You have nothing with you that the fire can eat\.$/); assert.equal(l.tie(f).broke, undefined)
  l.away(); l.carry({ stick: 9 }); l.s().fires[0]!.until = l.w.now(); assert.match((await l.after('fire')).says, /The fire is out\. You did nothing more there\.$/); assert.equal(l.paws('stick'), 9, 'a new fire is no usual thing')
})

test('a store: his mind takes what it took before, his body only what he needs, and it leaves some for the winter', async t => {
  const l = life(t), b = box(l, 'nuts', 12); l.knows(b, [take('nuts', 3), eat('nuts')]); l.s().body.food = 50; l.away()
  const r = l.alone(b)!; assert(!r.stopped); assert.match(r.says, /You ate \d handfuls of nuts/); assert(l.has(b, 'nuts') >= 5 && l.has(b, 'nuts') < 12); assert.equal(l.paws('nuts'), 0)
  for (const [n, food] of [[5, 20], [12, 80]] as const) { l.away(); l.put(b, 'nuts', n); l.s().body.food = food; l.alone(b); assert.equal(l.has(b, 'nuts'), n, `${n} nuts, ${food}`) }
  l.away(); l.put(b, 'nuts', 4); l.s().body.food = 50; assert((await l.after('box')).worked); assert(l.has(b, 'nuts') < 4, 'his own will takes from the last ones too')
  // He brings something there each time.
  const c = thing(l.w, 'shelf', { x: spot(10, 2)[0], z: spot(10, 2)[1], turn: 0 }); l.knows(c, [lay('nuts', 'shelf')]); l.away(); l.carry({ nuts: 3 }); assert(!l.alone(c)!.stopped); assert.deepEqual([l.has(c, 'nuts'), l.paws('nuts')], [3, 0])
  l.away(); l.put(c, '', 0); const s = l.alone(c)!; assert(s.stopped, 'his nuts are gone, and it was not he'); assert.equal(l.tie(c).broke, undefined)
})

test('his body eats only what he ate there before, and only when he named it', t => {
  const l = life(t), b = box(l, 'nuts', 12); l.knows(b, [take('nuts')]); l.s().body.food = 20; l.away(); const food = l.s().body.food; assert.doesNotMatch(l.alone(b)!.says, /\bate\b/); assert(l.s().body.food <= food); assert(l.has(b, 'nuts') >= 5)
  l.carry({}); l.put(b, 'nuts', 12); l.tie(b).usual = [eat()]; l.away(); assert.doesNotMatch(l.alone(b)!.says, /\bate\b/); assert.equal(l.has(b, 'nuts'), 12)
})

test('his body alone eats and takes a new kind of matter by its words, because its key is no word', t => {
  const l = life(t), m = new Matters(l.dir); m.matter.open(); t.after(() => m.matter.close())
  for (const is of ['potato', 'onion', 'cooked potato', 'grain', 'flour', 'flat bread', 'dry beans'] as const) {
    const id = m.kindOf(FARM_KINDS[is], DAWN)!, b = box(l, id, 40), name = stuff(id).many; if (stuff(id).risk) continue
    l.knows(b, [take(name, 3), eat(name)]); l.s().body.food = 50; l.away(); const r = l.alone(b)!; assert(!r.stopped, `${is}: ${r.says}`); assert.match(r.says, /You ate \d/, is); assert(l.has(b, id) < 40)
    l.away(); l.tie(b).usual = [take(name, 3)]; l.s().body.food = 50; const q = l.alone(b)!; assert(!q.stopped, `${is}: ${q.says}`); assert(l.paws(id) > 0, is); l.carry({}); l.s().built = l.s().built.filter(o => o !== b); l.s().heaps = []
  }
})

test('a garden: he waters it, takes what is ripe when he did so before, and else he stops before it', async t => {
  const l = life(t), [x, z] = spot(6, 6), b = thing(l.w, 'garden bed', { x, z, turn: 0 }), row = (grown: number) => ({ planted: DAWN - 9 * DAY, grown, wet: 0.2, old: 0, what: 'carrots' as const })
  l.s().rows = [row(0.5), null, null]; l.knows(b, [WATER]); l.away(); assert(!l.alone(b)!.stopped); assert(l.s().rows[0]!.wet > 0.9)
  l.away(); l.s().rows = [row(1), null, null]; const r = await l.after('garden bed'); assert(!r.worked); assert.match(r.says, /Something in it is ripe\. You did nothing more there\.$/); assert(l.s().rows[0]!.wet < 0.5)
  l.tie(b).usual = [take('carrots'), WATER]; l.s().rows = [row(1), row(0.4), null]; l.away(); assert((await l.after('garden bed')).worked); assert(l.paws('carrots') > 0); assert.equal(l.s().rows[0], null); assert(l.s().rows[1]!.wet > 0.9)
  l.away(); l.s().rows = [null, null, null]; assert(!l.alone(b)!.stopped, 'he took the last one himself, as he does there')
})

test('a roof that the weather has worn: he mends it, and his body alone only sees it', async t => {
  const l = life(t), h = shelter(l.w), mend: Move = { name: 'go_on', input: { thing: 'cover' } }; l.ties.made(l.s(), h.parts[0]!, l.w.now()); l.tie(h).usual = [mend]
  l.away(); assert((await l.after('shelter')).worked, 'it is whole'); l.s().built = l.s().built.map(b => (b.what === 'cover' ? { ...b, wear: 0.5 } : b)); const wear = () => l.s().built.find(b => b.what === 'cover')!.wear
  l.away(); l.carry({ fern: 12 }); assert(l.alone(h)!.stopped); assert(wear() >= 0.5); l.away(); const r = await l.after('shelter'); assert(r.worked, r.says); assert(wear() < 0.1)
})

// ---- the body alone, through his habits

const strong = (tie: Tie, now: number): Habit => ({ when: 'in morning', act: 'tend', place: 'fish trap', tie: tie.id, strength: 1, at: now - DAY, days: [5, 4, 3, 2, 1].map(d => dayOf(now) - d), hour: hourOf(now), noticed: true })
function starts(l: Life, b: Built) { l.tie(b).gave = { food: { at: 1, n: 2 } }; l.set.worst = { key: 'food', step: 3, pulse: 0 }; const s = l.s(), now = l.w.now(); s.activity = { kind: 'idle', start: now - HOUR }; s.woke = now - HOUR; Object.assign(s.habits, { all: [strong(l.tie(b), now)], ran: 0, today: 0, doing: null, facts: [], last: null }); assert(l.w.habits.consider(), 'it did not begin') }

test('a strong habit does it without a thought, and he hears what was there', t => {
  const l = life(t), b = trap(l); l.knows(b, WAY); l.away(); l.put(b, 'fish', 2); starts(l, b)
  for (let i = 0; i < 900 && l.w.alone; i++) t.mock.timers.tick(1000)
  assert(!l.w.alone); assert.deepEqual([l.has(b, 'fish'), l.paws('fish')], [0, 2]); assert.equal(fair(l.w.habits.tell()), 'Your legs took you to your fish trap, as on most mornings. A fish trap. Some fish are in it. You have 2 fish now.')
})

test('a voice or his own act comes while his body takes the fish: they are in his paws, and not lost', t => {
  for (const by of ['voice', 'act']) {
    const l = life(t), b = trap(l); l.knows(b, WAY); l.away(); l.put(b, 'fish', 3); l.carry({}); starts(l, b)
    for (let i = 0; i < 900 && l.s().activity.kind !== 'gather'; i++) t.mock.timers.tick(200)
    assert.equal(l.has(b, 'fish'), 0); if (by === 'voice') l.w.hear('Hello?', 'Bo'); else l.w.mine()
    assert(!l.w.alone); assert.equal(l.s().activity.kind, 'idle'); assert.equal(l.paws('fish'), 3, by); assert.match(l.w.habits.tell(), /You have 3 fish now/); assert(l.s().events.some(e => e.text === 'Gathered 3 fish'))
    l.w.stop(); t.mock.timers.reset()
  }
})

test('the program stops in the middle: each fish is there once, and after the start nothing goes on by itself', t => {
  const l = life(t), b = trap(l); l.knows(b, WAY); l.away(); l.put(b, 'fish', 2); starts(l, b)
  for (let i = 0; i < 900 && l.s().activity.kind !== 'gather'; i++) t.mock.timers.tick(200)
  assert.equal(l.s().activity.kind, 'gather'); l.w.save(); l.w.stop(); const again = new World(l.dir), ties = again.grown.ties!; t.after(() => again.stop()); again.wild.stop()
  for (let i = 0; i < 60; i++) t.mock.timers.tick(1000)
  const s = again.state; assert(!again.alone); assert.equal(s.carry.fish?.n, 2); assert.equal(s.heaps.find(h => h.in === b.id), undefined); assert(ties.byId(b.id)?.usual, 'the way itself he still knows'); assert.match(again.habits.tell(), /^Your legs took you to your fish trap/)
  // The act of his mind is over in the same way: nothing waits for it.
  assert.equal(tending(again, ties, b.id, false)!.says, '')
})

test('a program from before the needs can read his world at each moment of a run, and with this one nothing of his habits is lost', t => {
  const l = life(t), b = trap(l); l.knows(b, WAY); l.away(); l.put(b, 'fish', 2); starts(l, b)
  const { habits } = l.s(), file = (f: string) => JSON.parse(readFileSync(join(l.dir, f), 'utf8')), kinds = new Set<string>()
  habits.all.push({ when: 'after tend', act: 'eat', place: '', strength: 0.5, at: DAWN, days: [1], hour: 8 }, { when: 'in morning', act: 'drink', place: 'lake', strength: 0.5, at: DAWN, days: [1], hour: 8 })
  for (let i = 0; i < 900 && l.w.alone; i++) {
    l.w.save(); kinds.add(l.s().activity.kind); const w = file('world.json').habits
    assert.doesNotMatch(JSON.stringify(w.all), /tend/); assert.notEqual(w.last?.act, 'tend'); assert.equal(w.doing, null); assert.match(w.facts.join(' '), /^Your legs (were taking|took) you to your fish trap/); assert.equal(w.all.length, 1); assert.equal(file('ties.json').habits.all.length, 2)
    t.mock.timers.tick(1000)
  }
  assert(kinds.has('walk') && kinds.has('gather'), [...kinds].join()); l.w.save(); assert.equal(habits.last?.act, 'tend'); l.w.stop()
  const again = new World(l.dir); t.after(() => again.stop()); again.wild.stop(); const h = again.state.habits, text = (all: Habit[]) => all.map(o => JSON.stringify(o)).sort()
  assert.deepEqual(text(h.all), text(habits.all)); assert.deepEqual(h.last, habits.last); assert(h.all.some(o => o.act === 'tend' && o.ran === dayOf(l.w.now())))
  // The switch goes off for some days, and he washes in that time. Then it is on again.
  again.stop(); setGrow(['drive']); const off = new World(l.dir); off.wild.stop(); assert(!off.state.habits.all.some(o => o.act === 'tend')); off.state.habits.last = { act: 'wash', at: off.now() + 1 }; off.save(); off.stop(); assert.equal(file('ties.json').habits.all.length, 2)
  setGrow(['drive', 'needs']); const on = new World(l.dir); t.after(() => on.stop()); on.wild.stop(); assert.equal(on.state.habits.all.length, 3); assert.equal(on.state.habits.last!.act, 'wash')
})

test('fish swim within his reach beside the trap: what his paws do there is told as it is, and no fish comes twice', async t => {
  const src = SOURCES.find(o => o.what === 'fish' && waterNear(...o.at, 1.4))!, l = life(t), [x, z] = waterNear(...src.at, 1.4)!, b = thing(l.w, 'fish trap', { x, z, turn: 0 }, { mix: {} }); l.knows(b, WAY)
  for (let i = 0; i < 4; i++) { // gather() looks into the stream first, and then into the trap
    l.away(); l.carry({}); l.put(b, 'fish', 1); const r = l.alone(b)!, trapped = l.has(b, 'fish')
    if (trapped) { assert.match(r.says, /You put your paws into the water|You touch one|cold and strong/); assert.doesNotMatch(r.says, /\bate\b/) } else assert.equal(l.paws('fish'), 1)
    assert(l.tie(b).usual)
  }
})

test('an act belongs to the thing that it names or changes, and only without one to the nearest thing', t => {
  const l = life(t), b = box(l, '', 0), [x, z] = spot(7, 6), r = thing(l.w, 'drying rack', { x, z, turn: 0 }), last = (o: { id: string }) => l.tie(o).last?.map(m => [m.name, m.input.what, m.input.on].join(' '))
  for (const o of [b, r]) l.ties.made(l.s(), o, l.w.now())
  const acts = (...all: Move[]) => { l.w.goTo(l.w.making.stand(l.s().built.find(o => o.id === b.id)!)); settle(t, l.w); l.ties.sees(l.s(), l.w.now(), b); for (const m of all) l.ties.did(m, true, l.w.now(), l.s()); l.ties.looks(l.s(), l.w.now()); l.ties.told(); l.away() }
  l.away(); acts(lay('3 armfuls of leaves', 'basket')); assert.equal(last(b), undefined, 'the basket is no part of the box'); acts(wood(['2 sticks'])); assert.equal(last(b), undefined, 'and the fire is none')
  acts(lay('fish', 'drying rack')); assert.deepEqual([last(b), last(r)], [undefined, ['put_down fish drying rack']], 'he named the rack')
  acts(lay('fish', 'the box')); assert.deepEqual(last(b), ['put_down fish the box']); acts({ name: 'put_down', input: { what: 'stick' } }); assert.deepEqual(last(b), ['put_down stick '], 'without a name it is the nearest')
})

test('what he gathers from the land beside his trap is no act on the trap', t => {
  const l = life(t), b = trap(l, 1); l.ties.made(l.s(), b, l.w.now()); l.away(); l.visit(b, [take('fish')]); assert.deepEqual(names({ ...l.tie(b), usual: l.tie(b).last! }), ['gather'])
  l.ties.sees(l.s(), l.w.now(), b); const was = l.tie(b).last; l.w.goTo(l.w.making.stand(b)); settle(t, l.w); l.ties.sees(l.s(), l.w.now(), b); l.ties.took(l.s(), 'leaves', l.w.now()); l.ties.did(take('leaves'), true, l.w.now(), l.s()); l.away(); assert.deepEqual(l.tie(b).last, was)
})

test('he ate the fish of the trap, or took another one elsewhere: what he hangs up later is no way of the trap', t => {
  const l = life(t), b = trap(l), r = rack(l); for (const o of [b, r]) l.ties.made(l.s(), o, l.w.now()); l.away()
  const takes = () => { l.s().carry = {}; l.put(b, 'fish', 1); l.visit(b, [take('fish')]) }
  for (let i = 0; i < 2; i++) { takes(); l.s().body.food = 40; l.act(eat('fish')); l.s().body.sick = 0; l.away(); l.carry({ fish: 1 }); l.visit(r, [hang]) }
  assert.deepEqual([l.tie(b).next, l.tie(b).then], [undefined, undefined], 'eaten')
  for (let i = 0; i < 2; i++) { takes(); l.ties.took(l.s(), 'fish', l.w.now()); l.visit(r, [hang]) }
  assert.deepEqual([l.tie(b).next, l.tie(b).then], [undefined, undefined], 'from the land')
  for (let i = 0; i < 2; i++) { takes(); l.visit(r, [hang]) }
  assert.equal(l.tie(b).then?.to, r.id)
})

test('food that he had with him and eats beside a thing is no act on it, and food out of it is', t => {
  const l = life(t), b = box(l, 'nuts', 9), last = () => l.tie(b).last?.map(m => m.name); l.ties.made(l.s(), b, l.w.now()); l.s().body.food = 40; l.away()
  l.carry({ roots: 2 }); l.visit(b, [eat('1 root')]); assert.equal(last(), undefined); l.visit(b, [take('nuts', 1), eat('1 root')]); assert.deepEqual(last(), ['gather'])
  l.carry({}); l.s().body.food = 40; l.visit(b, [eat('2 nuts')]); assert.deepEqual(last(), ['eat'], 'right out of the box'); l.s().body.food = 40; l.visit(b, [take('nuts', 2), eat('nuts')]); assert.deepEqual(last(), ['gather', 'eat'])
})
