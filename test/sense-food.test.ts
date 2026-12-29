/** Food that he left somewhere gets old in his memory too, and food that never dries: what he hears of both, when, and how often. Only with "sense". */
import { at as free, shelter, SOURCES, thing } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { save } from '../src/server/keep.ts'
import { NeedKeeper, type Kept, type NeedsFile } from '../src/server/needs.ts'
import { Notices } from '../src/server/notices.ts'
import { presentAt, presentOf } from '../src/server/present.ts'
import { isFact } from '../src/server/said.ts'
import { firmOf, goodOf } from '../src/server/stores.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, MINUTE, until } from '../src/shared/clock.ts'
import { stuffIn, type Have } from '../src/shared/craft.ts'
import { setGrow, type Grow } from '../src/shared/grow.ts'
import { allSeen } from '../src/shared/seen.ts'
import { needs } from '../src/shared/state.ts'
import { live } from '../tools/grow-lives.ts'
import { POLICIES, type Policy } from '../tools/minds.ts'

const BORN = Date.UTC(2027, 5, 1), NOON = BORN + 5 * DAY + until(11, BORN), ON: Grow[] = ['drive', 'needs', 'pace', 'hangs', 'sense']
type Pt = { x: number; z: number }
function world(t: TestContext, grow = ON) {
  setGrow(grow); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOON })
  const dir = mkdtempSync(join(tmpdir(), 'ai-food-')), w = new World(dir); t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  Object.assign(w.state, { born: BORN, items: [], news: [], heaps: [], carry: {}, sky: [] }); well(w)
  return { w, dir }
}
const well = (w: World, food = 90) => { const now = w.now(); Object.assign(w.state.body, { at: now, food, water: 90, warm: 80, health: 95, wet: 0, fear: 0, sick: 0, hurt: 0 }); Object.assign(w.state, { relieved: now, washed: now, drank: now, woke: now - HOUR, waits: null, activity: { kind: 'idle', start: now } }) }
const stand = (w: World, p: Pt) => Object.assign(w.state, { x: p.x, z: p.z, activity: { kind: 'idle' } })
const lay = (w: World, id: string, p: Pt, has: Have, old = 0) => { w.state.heaps = [...w.state.heaps, { id, x: p.x, z: p.z, has: Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old, wet: 0 }])) }] }
/** One thought: all that he reads, and it reached him. */
const thinks = (w: World, food = 90, first = false): string => { well(w, food); const says = w.describe(true), { lines, left } = presentAt(w, first); w.told(); if (left) w.grown.needs!.heardOf(left, w.now()); return [...lines, says].join('\n') }
/** Hours go by, and he is well. */
const goes = (t: TestContext, w: World, hours: number) => { for (let i = 0; i < hours; i++) { well(w); t.mock.timers.tick(HOUR); w.state.waits = null; w.describe(true) } }
const FAR = free(-24, -10), HERE = free(30, 6), HERBS = /bunches of herbs/, LINE = /^You left four bunches of herbs .*$/m
const old = (all: string) => /You left .* behind .*/.exec(all)?.[0]

test('herbs that he left: when he last saw them, that they do not keep so long, and at the spot that they are gone', t => {
  const { w } = world(t); shelter(w); stand(w, FAR); lay(w, 'h901', { x: FAR.x + 1, z: FAR.z }, { herbs: 4 }); lay(w, 'h902', { x: HERE.x + 8, z: HERE.z }, { herbs: 3 }); thinks(w); stand(w, HERE)
  assert.match(thinks(w), /^Four bunches of herbs lie .*, where you last saw them\.$/m)
  goes(t, w, 24); const next = thinks(w, 90, true); t.diagnostic(LINE.exec(next)![0]); assert.match(next, /^You left four bunches of herbs .*, and you last saw them yesterday\.$/m)
  let said = 0; for (let i = 0; i < 72; i++) { goes(t, w, 1); const line = old(thinks(w)); if (line) { said++; t.diagnostic(line); assert.match(line, /^You left four bunches of herbs behind (yesterday|some days ago), and herbs do not stay good so long\.$/); assert(!w.state.heaps.some(h => h.id === 'h901'), 'it is true') } }
  assert.equal(said, 1); assert.doesNotMatch(presentOf(w).join('\n'), HERBS); assert.deepEqual(w.grown.needs!.goneBad(w.state, w.now()).length, 1)
  assert.equal(w.walkTo('the herbs that you left'), 'You walked to the place where the herbs were.')
  for (let i = 0; i < 20 && w.state.activity.kind !== 'idle'; i++) t.mock.timers.tick(MINUTE)
  assert(Math.hypot(w.state.x - FAR.x - 1, w.state.z - FAR.z) < 3, 'to that spot, and not to the other herbs')
  assert.match(thinks(w), /^The herbs that you left here are gone\.$/m); assert.doesNotMatch(thinks(w), /that you left here/); goes(t, w, 1); assert.deepEqual(w.grown.needs!.goneBad(w.state, w.now()), [])
})
test('the same line does not come in each thought, but in the hunger and near the spot it comes again', t => {
  const { w } = world(t); stand(w, FAR); lay(w, 'h901', { x: FAR.x + 1, z: FAR.z }, { nuts: 4 }); thinks(w); stand(w, HERE)
  const n = (food: number, times: number) => { let n = 0; for (let i = 0; i < times; i++) { t.mock.timers.tick(10 * MINUTE); n += Number(/handfuls of nuts .*last saw/.test(thinks(w, food))) } return n }
  assert.equal(n(90, 36), 1); assert.equal(n(45, 36), 6); assert(presentOf(w).some(l => /handfuls of nuts/.test(l)), 'the dream reads it always'); assert(presentAt(w, true).left)
  goes(t, w, 24 * 9); const all = thinks(w); assert.match(all, /^You left four handfuls of nuts .*, and you last saw them many days ago\.$/m, 'nuts keep')
  stand(w, { x: FAR.x + 12, z: FAR.z }); assert.equal(n(90, 18), 3)
})
test('the words of the line lead there, and other words do what they did', t => {
  const { w } = world(t); const h = shelter(w); stand(w, FAR); lay(w, 'h901', { x: FAR.x + 1, z: FAR.z }, { herbs: 4 }); thinks(w); stand(w, h); lay(w, 'h903', { x: h.x + 0.3, z: h.z }, { herbs: 2 }); thinks(w)
  const to = (words: string) => { const x = w.grown.needs!.leftAt(words, w.state); return typeof x === 'object' ? x.x === FAR.x + 1 : x }
  for (const words of ['the herbs that you left', 'four bunches of herbs', 'herbs where you last saw them', 'the herbs I left', 'the four bunches of herbs', 'the place where the herbs were']) assert.equal(to(words), true, words)
  for (const words of ['herbs', 'bunch of herbs', 'two bunches of herbs', 'the sticks that you left', 'stream', 'the fish that I left in the trap']) assert.equal(to(words), undefined, words)
  assert.equal(to('the nuts that you left'), 'You do not know of nuts that you left somewhere.')
})
test('a file of an older program: what is gone and must be bad is over, what still lies there has its time, and what an animal can have taken is no word', t => {
  const { dir, w } = world(t), kept = (id: string, k: string, o = 0.3): Kept => ({ id, x: FAR.x, z: FAR.z, has: { [k]: { n: 4, old: o, wet: 0 } } }); stand(w, HERE)
  const read = (stores: Kept[]) => { const file: NeedsFile = { v: 1, now: {}, open: {}, past: [], by: w.now(), stores }; save(join(dir, 'needs.json'), file); const n = new NeedKeeper(dir); n.goesOn(w.state, w.now()); return n }
  w.state.heaps = [{ id: 'h2', x: FAR.x, z: FAR.z, has: { nuts: { n: 4, old: 0.35, wet: 0 } } }]
  const n = read([kept('h1', 'herbs'), kept('h2', 'nuts'), kept('h3', 'berries')])
  assert.deepEqual(n.goneBad(w.state, w.now()), ['You left four bunches of herbs behind some days ago, and herbs do not stay good so long.'])
  assert.deepEqual(n.stores!.map(h => [h.id, Math.round((w.now() - h.at!) / HOUR)]), [['h2', 55]])
  setGrow(['drive', 'needs']); const before = [kept('h1', 'herbs')], plain = read(before); assert.deepEqual(plain.stores, before, 'without "sense" nothing is another'); assert.deepEqual(plain.goneBad(w.state, w.now()), [])
})
test('roots do not dry: he sees it when he tries, and when they have lain there, but seldom', t => {
  const { w } = world(t); const p = free(3, 3); stand(w, p); thing(w, 'drying rack', { x: p.x, z: p.z + 1, turn: 0 }); const FIRM = /The roots( here)? are as firm and heavy as before\. They did not dry\./
  const hang = (n: number) => { w.state.carry = { roots: { n: 3, old: n, wet: 0 } }; const says = w.making.tries.layDown('3 roots', 'drying rack'); w.state.carry = {}; return says }
  assert.doesNotMatch(hang(0), FIRM, 'they are fresh'); const says = hang(0.1); t.diagnostic(says); assert.match(says, FIRM); assert.doesNotMatch(hang(0.1), FIRM, 'he has just heard it')
  goes(t, w, 24); w.state.carry = { roots: { n: 3, old: 0.1, wet: 0 } }; const dry = w.making.tries.attempt({ action: 'spread', things: ['3 roots'], idea: 'to dry in the sun' }); t.diagnostic(dry); assert.match(dry, FIRM); w.state.carry = {}
  lay(w, 'h905', { x: p.x + 1, z: p.z }, { roots: 3 }); const heard = { firm: 0, good: 0 }
  for (let i = 0; i < 24 * 6; i++) { goes(t, w, 1); const all = thinks(w); heard.firm += Number(FIRM.test(all)); heard.good += Number(/^The roots here are some days old, and they are still good\.$/m.test(all)) }
  t.diagnostic(JSON.stringify(heard)); assert(heard.firm >= 1 && heard.firm <= 2); assert.equal(heard.good, 1)
})
test('only food that lasts and does not dry, and only while it is true', () => {
  const b = (old: number, wet = 0, n = 2) => ({ n, old, wet })
  for (const k of ['herbs', 'fish', 'berries', 'dried fish', 'cooked roots', 'stick', 'grubs']) assert.equal(firmOf(k, b(0.4)) ?? goodOf(k, b(0.4)), undefined, k)
  for (const k of ['roots', 'carrots', 'nuts', 'beans', 'pumpkins']) for (const n of [1, 2]) for (const f of [firmOf(k, b(0.4, 0, n), ' here')!, goodOf(k, b(0.4, 0, n), ' here')!]) assert(isFact(f.text), f.text)
  assert.equal(firmOf('roots', b(0.01)), undefined); assert.equal(firmOf('roots', b(0.2, 0.8)), undefined); assert.equal(firmOf('roots', b(0.6)), undefined); assert.equal(goodOf('roots', b(0.8)), undefined)
  assert.equal(firmOf('roots', b(0.1, 0, 1))!.text, 'The root is as firm and heavy as before. It did not dry.')
})
test('without "sense" nothing of it is said, and his file is as before', t => {
  const { w, dir } = world(t, ['drive', 'needs', 'pace', 'hangs']); stand(w, FAR); lay(w, 'h901', { x: FAR.x + 1, z: FAR.z }, { herbs: 4, roots: 2 }, 0.1); let all = thinks(w); stand(w, HERE); goes(t, w, 60); all += thinks(w); stand(w, FAR); all += thinks(w)
  assert.doesNotMatch(all, /that you left|behind|as firm|still good/); w.save(); w.stop(); assert.doesNotMatch(readFileSync(join(dir, 'needs.json'), 'utf8'), /"at":\d+,"has"|"left"|"told":\d/)
})
test('what he only saw grow, his home, and the rack on which he left food are not a heap that he left outside, and good food comes before bad', t => {
  const { w } = world(t), h = shelter(w); stand(w, FAR); lay(w, 'h901', { x: FAR.x + 1, z: FAR.z }, { roots: 3, herbs: 4 }); thinks(w); stand(w, h); lay(w, 'h902', { x: h.x + 0.3, z: h.z }, { roots: 5 }); thinks(w)
  const to = (words: string) => { const x = w.grown.needs!.leftAt(words, w.state); return typeof x === 'object' ? x.x : x }
  for (const words of ['the berries that I saw', 'the mushrooms you saw yesterday', 'berries where you last saw them', 'the roots I saw by the stream', 'the drying rack where I left the herbs', 'my home where I left the roots']) assert.equal(to(words), undefined, words)
  assert.equal(to('the roots I left at home'), h.x + 0.3); assert.equal(to('the roots that you left'), FAR.x + 1)
  goes(t, w, 84); assert.equal(w.grown.needs!.goneBad(w.state, w.now()).length, 1); assert.equal(to('the herbs that you left'), FAR.x + 1)
  stand(w, HERE); lay(w, 'h903', { x: HERE.x + 0.5, z: HERE.z }, { herbs: 2 }); thinks(w); stand(w, FAR); assert.equal(to('the herbs that you left'), HERE.x + 0.5, 'the good ones, also when the bad ones are nearer')
})
test('he does not hear that food is gone while more of it lies there, and of two that are gone he hears one after the other', t => {
  const { w } = world(t), p = { x: FAR.x + 0.5, z: FAR.z }; stand(w, FAR); lay(w, 'h901', p, { herbs: 4 }); lay(w, 'h902', p, { herbs: 2 }); thinks(w); stand(w, HERE); goes(t, w, 2)
  w.state.heaps = w.state.heaps.filter(h => h.id !== 'h901'); stand(w, FAR); assert.doesNotMatch(thinks(w), /here (are|is) gone/)
  lay(w, 'h903', p, { nuts: 2 }); thinks(w); stand(w, HERE); goes(t, w, 2); w.state.heaps = []; stand(w, FAR)
  const n = () => { well(w); const all = w.describe(true); t.mock.timers.tick(2 * MINUTE); w.told(); return all.match(/that you left here (are|is) gone\./g)?.length ?? 0 } // the thought takes two minutes, and his body goes on
  assert.deepEqual([n(), n(), n()], [1, 1, 0])
})
test('no food is called bad while it is still good in his world', t => {
  const { w } = world(t); stand(w, FAR); lay(w, 'h901', { x: FAR.x + 1, z: FAR.z }, { grubs: 2 }, 0.3); thinks(w); stand(w, HERE)
  for (let i = 0; i < 48; i++) { well(w); t.mock.timers.tick(HOUR / 2); well(w); w.describe(true); if (!w.grown.needs!.stores!.length) { assert.deepEqual(w.state.heaps, []); return } }
  assert.fail('he still counts on it')
})
test('when "sense" goes off, what waited to be said is not said', t => {
  const { w } = world(t); stand(w, FAR); lay(w, 'h901', { x: FAR.x + 1, z: FAR.z }, { herbs: 4 }); thinks(w); stand(w, HERE); goes(t, w, 84); assert.equal(w.grown.needs!.goneBad(w.state, w.now()).length, 1)
  setGrow(ON.filter(g => g !== 'sense')); well(w); assert.equal(old(w.describe(true)), undefined)
})
test('roots in his basket are not in his paws', t => {
  const { w } = world(t); stand(w, FAR); w.state.carry = { basket: { n: 1, old: 0, wet: 0 }, roots: { n: 3, old: 0.1, wet: 0 } }
  assert.match(thinks(w), /^The roots that you carry are as firm and heavy as before\. They did not dry\.$/m)
})
// What becomes of his food is chance: in about half of such lives he never comes back to a spot from which it is gone. So one life after the other is lived until each of the two facts has come, six at most, and in each of them he hears nothing too often.
test('free lives of four days in which he lays food down here and there: how often he hears each of it', async t => {
  const top = mkdtempSync(join(tmpdir(), 'ai-food-life-')), came = { 'does not stay good': 0, 'gone here': 0 }, one = async (seed: number) => {
    const keeper = POLICIES.keeper(), n = { requests: 0, before: 0, 'seen today': 0, 'seen before today': 0, 'does not stay good': 0, 'gone here': 0, firm: 0, 'still good': 0 }; let turn = 0
    const SAYS = { 'seen today': / lies? [^.]*, where you last saw (it|them)\.$/m, 'seen before today': /^You left [^.]*, and you last saw (it|them) (yesterday|some days ago)\.$/m, 'does not stay good': /^You left .* behind .* so long\.$/m, 'gone here': /^The .* that you left here (is|are) gone\.$/m, firm: /^The .* as firm and heavy as before\. /m, 'still good': /^The .* some days old, and (it is|they are) still good\.$/m }
    // Each sixth thought or so he takes some food, goes a bit further and leaves it there, and now and then he goes back to it.
    const policy: Policy = (w, chance, i, heard) => { const k = ['roots', 'herbs'][turn++ % 2]!, go = (name: string, input: object) => ({ name, input: { ...input } }); return turn % 12 < 2 && needs(w.state, w.now()).food > 40 ? [go('walk_to', { target: k }), go('gather', { what: k, how_many: 3 }), go('walk', { turn_degrees: 120, metres: 18 }), go('put_down', { what: k })] : turn % 40 === 5 ? [go('walk_to', { target: 'the herbs that you left' })] : keeper(w, chance, i, heard) }
    await live({ dir: join(top, `${seed}`), days: Number(process.env.FOOD_DAYS ?? 4), seed, life: 1, grow: ON, policy, watch: w => p => {
      if (p.output_config?.format) return
      n.requests++; if (presentOf(w).some(l => /last saw (it|them)/.test(l))) n.before++
      const text = (p.messages.at(-1)!.content as { text?: string }[]).map(b => b.text ?? '').join('\n')
      for (const [k, r] of Object.entries(SAYS)) { const hit = r.exec(text)?.[0]; if (!hit) continue; n[k as keyof typeof SAYS]++; if (k === 'gone here') assert(!w.state.heaps.some(h => h.has[stuffIn(hit)!] && Math.hypot(h.x - w.state.x, h.z - w.state.z) < 1), hit) }
    } })
    t.diagnostic(JSON.stringify(n)); assert(n.requests > 200); assert(2 * (n['seen today'] + n['seen before today']) < n.before, 'much less often than in each thought'); for (const k of ['does not stay good', 'gone here'] as const) came[k] += n[k]; for (const k of ['does not stay good', 'gone here', 'firm', 'still good'] as const) assert(n[k] <= 10, k)
  }
  t.after(() => rmSync(top, { recursive: true, force: true }))
  for (let seed = 423; seed < 429 && !(came['does not stay good'] && came['gone here']); seed++) await one(seed)
  assert(came['does not stay good'] > 0 && came['gone here'] > 0, JSON.stringify(came))
})

test('"herbs" are the ones that grow, and not what hangs on his rack to dry. With words of the rack it is the rack', t => {
  const { w } = world(t), at = SOURCES.find(o => o.what === 'herbs'); stand(w, { x: at!.at[0] + 3, z: at!.at[1] }); const p = { x: at!.at[0] + 3, z: at!.at[1] + 1 }, r = thing(w, 'drying rack', { ...p, turn: 0 }); w.state.seen = allSeen()
  w.state.heaps = [{ id: 'h950', x: p.x, z: p.z, in: r.id, has: { herbs: { n: 3, old: 0, wet: 0 }, 'dried herbs': { n: 1, old: 0, wet: 0 } } }]
  const to = (name: string) => { const q = w.making.tries.lies(name); return q && Math.hypot(q[0] - p.x, q[1] - p.z) < 0.5 }
  for (const name of ['herbs', 'bunches of herbs', 'the herbs that grow']) assert.equal(to(name), false, name)
  for (const name of ['the herbs on the rack', 'herbs that hang there', 'dried herbs']) assert.equal(to(name), true, name)
})
test('he eats herbs until he is full in one act, so many as he said when he says it, and never more than one raw fish', t => {
  const { w } = world(t), eats = (what: string | undefined, has: Have, food = 40) => { well(w, food); w.state.carry = Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: 0 }])); w.eat(what); const a = w.state.activity; return a.kind === 'eat' ? Object.entries(has).map(([k, n]) => n - (w.state.carry[k]?.n ?? 0)).reduce((a, b) => a + b, 0) : 0 }
  assert.equal(eats('herbs', { herbs: 12 }), 12); assert.equal(eats('herbs', { herbs: 12 }, 90), 4, 'until he is full'); assert.equal(eats('2 bunches of herbs', { herbs: 12 }), 2); assert.equal(eats('1 root', { roots: 6 }), 1)
  assert.equal(eats('seeds', { seeds: 9 }), 5); assert.equal(eats('fish', { fish: 4 }), 1); assert(eats('roots', { roots: 20 }) <= 5, 'a raw root has a small risk'); setGrow(ON.filter(g => g !== 'sense')); assert.equal(eats('herbs', { herbs: 12 }), 5)
})
test('out of a store he eats five at most in one act, from a rack, a box, a basket and a heap', t => {
  const { w } = world(t), p = free(3, 3), b = (['drying rack', 'box'] as const).map(k => thing(w, k, { x: p.x, z: p.z + 1, turn: 0 }))
  for (const at of [{ in: b[0]!.id }, { in: b[1]!.id }, { into: 'basket' }, {}]) for (const [name, k] of [['herbs', 'herbs'], ['dried herbs', 'dried herbs'], ['all the herbs', 'herbs'], ['30 dried herbs', 'dried herbs']]) for (const paws of [0, 3]) {
    stand(w, p); well(w, 20); w.state.carry = paws ? { [k!]: { n: paws, old: 0, wet: 0 } } : {}; w.state.heaps = [{ id: 'h960', x: p.x, z: p.z + 0.5, ...at, has: { [k!]: { n: 30, old: 0, wet: 0 }, ...('into' in at && { basket: { n: 1, old: 0, wet: 0 } }) } }]
    w.eat(name); const ate = 30 + paws - (w.state.heaps[0]?.has[k!]?.n ?? 0) - (w.state.carry[k!]?.n ?? 0); assert(ate <= 5 && ate >= (paws || 5), `${name} ${JSON.stringify(at)} ${paws}: ${ate}`) // what is in his paws is enough for one meal, and then the store stays
  }
})
test('to turn roots round, or to go on with them on the rack, tells him that they do not dry', t => {
  const { w } = world(t), p = free(3, 3); stand(w, p); thing(w, 'drying rack', { x: p.x, z: p.z + 1, turn: 0 }); w.state.carry = { roots: { n: 3, old: 0, wet: 0 } }
  const NOT = /The roots do not dry in the air\. They stay as heavy as before, on each side\.$/, tries = (action: string, things: string[]) => w.making.tries.attempt({ action, things, on: 'drying rack', idea: 'so that the other side dries' })
  assert.match(w.making.tries.goOn('the roots on the drying rack'), NOT); assert.match(tries('turn', ['3 roots']), /^You turn the roots round\. The roots do not dry/); assert.equal(w.making.tries.goOn('drying rack'), 'The drying rack is whole.')
  w.state.carry = { herbs: { n: 2, old: 0, wet: 0 } }; assert.equal(tries('turn', ['herbs']), 'You turn the herbs round.'); assert.doesNotMatch(w.making.tries.goOn('the herbs on the drying rack'), NOT)
})
test('in the evening he can notice that he never ate a root from the fire, also when none burns, and not when he did', t => {
  const FACT = 'You have known roots as food for days, and you have never eaten one from the fire. A root could get soft there.', { w } = world(t), n = new Notices({ body: { get state() { return w.state }, now: () => now, heavy: () => undefined } as never, have: () => ({}), batches: () => [], weak: () => false, home: () => undefined, goals: () => [], skill: () => 0, can: () => false })
  let now = NOON
  const LIT = [{ key: 'fire', by: 'hit', of: ['flint'], at: NOON, times: 1 }] as typeof w.state.ways; w.state.ways = LIT; w.state.seen = allSeen()
  const at = (hour: number, known: Record<string, number>) => { now = BORN + 5 * DAY + until(hour, BORN); well(w); w.state.known = known; return n.look() }
  const knows = { 'ate roots': NOON - 4 * DAY }, hours = [12, 15, 18, 19, 20, 21, 22, 23, 23.9].filter(h => at(h, knows) === FACT); t.diagnostic(`${hours}`)
  assert(hours.length >= 1); assert(!hours.includes(12) && !hours.includes(15)); const h = hours[0]!
  assert.equal(at(h, {}), undefined); assert.equal(at(h, { 'ate roots': NOON - DAY }), undefined); assert.equal(at(h, { ...knows, 'ate cooked roots': NOON - DAY }), undefined); assert.equal(at(h, { ...knows, 'saw cooked roots': NOON - 3 * DAY }), undefined, 'not again for some days'); assert.equal(at(h, { ...knows, 'saw cooked roots': NOON - 5 * DAY }), FACT)
  w.state.ways = []; assert.equal(at(h, knows), undefined, 'he does not know how to make a fire'); w.state.ways = LIT; w.state.seen = { ...allSeen(), things: {} }; assert.equal(at(h, knows), undefined, 'he knows of no roots'); w.state.seen = allSeen()
  w.state.ways = [...LIT, { key: 'cooked', by: 'cook', of: ['roots'], at: NOON, times: 1 }] as typeof w.state.ways; assert.equal(at(h, knows), undefined)
})
test('less than a meal that lies far away comes to him only near it or in a real hunger, and it hides no meal that lies behind it', t => {
  const { w } = world(t); stand(w, FAR); lay(w, 'h901', { x: FAR.x + 1, z: FAR.z }, { herbs: 2 }); thinks(w); stand(w, HERE)
  const hears = (food: number) => { t.mock.timers.tick(HOUR); return /bunches of herbs .*last saw/.test(thinks(w, food)) }
  assert.equal(hears(90), false); assert.equal(hears(50), false, 'a little hungry'); assert.equal(hears(30), true); stand(w, { x: FAR.x + 11, z: FAR.z }); assert.equal(hears(90), true)
  stand(w, { x: FAR.x - 9, z: FAR.z }); lay(w, 'h902', { x: FAR.x - 10, z: FAR.z }, { nuts: 4 }); thinks(w); stand(w, HERE); t.mock.timers.tick(DAY); assert.match(thinks(w), /handfuls of nuts .*last saw/)
})
