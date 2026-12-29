/** What he always knows of this moment (src/server/present.ts), and what his body does with "sense": a whole night, a rest that hunger ends, his own bed, the way to a work and the way back from a tree. */
import { at as free, house, LAND, NATURE, settle, shelter, SOURCES, spot, thing } from './home.ts'
import { quiet } from './quick.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { sleepsHere } from '../src/server/acts.ts'
import { Purse } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind } from '../src/server/mind.ts'
import { MOST_LINES, presentOf } from '../src/server/present.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, hourOf, MINUTE, until } from '../src/shared/clock.ts'
import { fill, form, type Have } from '../src/shared/craft.ts'
import { BANNED, setGrow, type Grow } from '../src/shared/grow.ts'
import { blocked, canReach, waterNear, type Pt } from '../src/shared/land.ts'
import { exposure, homeAt, type Built } from '../src/shared/made.ts'
import { isLight, rainAt } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import { needs } from '../src/shared/state.ts'
import { Virtual } from '../tools/virtual.ts'

const BORN = Date.UTC(2027, 5, 1), day = (n: number, hour: number) => BORN + n * DAY + until(hour, BORN), ON = ['drive', 'needs', 'pace', 'sense'] as const
const ADVICE = /\b(should|could|must|have to|ought|need to|try|better|maybe|perhaps)\b/i
function world(t: TestContext, now: number, grow: readonly (typeof ON)[number][] = ON) {
  setGrow(grow); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now })
  const dir = mkdtempSync(join(tmpdir(), 'ai-sense-')), w = new World(dir); t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  Object.assign(w.state, { born: BORN, items: [], seen: allSeen(), news: [] }); well(w)
  return { w, s: () => w.state, dir }
}
const well = (w: World, more: Partial<World['state']['body']> = {}, awake = 6) => { const now = w.now(); w.state.body = { ...w.state.body, at: now, food: 80, water: 80, warm: 70, health: 90, wet: 0, fear: 0, sick: 0, hurt: 0, ...more }; Object.assign(w.state, { relieved: now, washed: now, woke: now - awake * HOUR, activity: { kind: 'idle' } }) }
const carry = (w: World, has: Have, wet = 0) => { w.state.carry = Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet }])) }
const stand = (w: World, p: Pt | { x: number; z: number }) => { const [x, z] = Array.isArray(p) ? p : [p.x, p.z]; Object.assign(w.state, { x, z, activity: { kind: 'idle' } }) }
const lay = (w: World, id: string, p: { x: number; z: number }, has: Have) => { w.state.heaps = [...w.state.heaps.filter(h => h.id !== id), { id, x: p.x, z: p.z, has: Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) }] }
/** A work with a part of its material in it. */
const half = (w: World, what: 'drying rack' | 'bed of leaves', p: { x: number; z: number }, has: Have, far: number, more: Partial<Built> = {}) => thing(w, what, { ...p, turn: 0 }, { mix: fill(form(what), has).mix, ...more }, far)
const BANK = (() => { for (const p of NATURE) if (['pool', 'lake', 'stream', 'river'].includes(p.name)) for (let r = 0; r < 9; r += 0.5) for (let a = 0; a < 6.28; a += 0.3) { const at: Pt = [p.stand[0] + Math.sin(a) * r, p.stand[1] + Math.cos(a) * r], w = blocked(...at) ? null : waterNear(...at, 1); if (w && !SOURCES.some(o => o.what === 'fish' && Math.hypot(o.at[0] - at[0], o.at[1] - at[1]) < 2)) return { at, water: w } } throw new Error('no bank') })()
const trap = (w: World) => { const b = thing(w, 'fish trap', { x: BANK.water[0], z: BANK.water[1], turn: 0 }, { mix: { weave: { of: 'reed', n: 7, has: 7, need: 7, fit: 0.65, parts: { reed: 7 } } } }); w.changed('Built the fish trap'); return b }
const block = (t: TestContext, w: World, name: string) => {
  w.describe(); const all = presentOf(w); t.diagnostic(`${name}\n${all.join('\n')}`)
  assert(all.length <= MOST_LINES, name); assert.equal(new Set(all).size, all.length)
  for (const l of all) { assert.doesNotMatch(l, /\d|undefined|NaN|~|\s\s/, l); assert.doesNotMatch(l, BANNED); assert.doesNotMatch(l, ADVICE); assert.match(l, /^\p{Lu}.*\.$/u); assert(l.length < 260, l) }
  return all.join('\n')
}

test('hungry at his trap: he knows what is in it, and that nothing is in his paws', t => {
  const { w, s } = world(t, day(5, 11)), h = shelter(w), b = trap(w); half(w, 'bed of leaves', h, { grass: 6 }, 0.8, { name: 'bed of long grass', turn: h.turn })
  s().heaps = [{ id: 'h900', x: b.x, z: b.z, in: b.id, has: { fish: { n: 2, old: 0, wet: 0 } } }]; well(w, { food: 17 }); stand(w, BANK.at)
  const all = block(t, w, 'HUNGRY AT THE TRAP')
  assert.match(all, /^You have nothing in your paws\.$/m); assert.match(all, /^You are very hungry\.$/m); assert.match(all, /^Your fish trap is beside you\. Two fish are in it\.$/m); assert.match(all, /You have no food at home, and none with you\./)
  assert(all.indexOf('fish trap') < all.indexOf('no food at home'))
})
test('one axe is an axe, and two traps have two names, the same ones in each line of one look', t => {
  const { w, s } = world(t, day(5, 11)); shelter(w); carry(w, { 'stone axe': 1, herbs: 1 }, 1); assert.match(presentOf(w)[0]!, / The stone axe is wet\./); carry(w, { 'stone axe': 2 }, 1); assert.match(presentOf(w)[0]!, / The stone axes are wet\./); carry(w, { grass: 1 }, 1); assert.match(presentOf(w)[0]!, / The long grass is wet\./)
  const a = trap(w), b = { ...a, id: 'b900', x: a.x + 40 }, { ties, feels } = w.grown; s().built = [...s().built, b]; w.changed(); well(w, { food: 20 }); stand(w, BANK.at)
  for (const [o, ago] of [[a, 1], [b, 0.5]] as const) { feels!.looked(s(), o, w.now() - ago * DAY); ties!.made(s(), o, w.now() - ago * DAY) }
  const line = () => presentOf(w).find(l => /fish trap/.test(l))!
  assert.match(line(), /^Your fish trap is beside you\. /); ties!.looks(s(), w.now()); const says = ties!.says(s(), w.now(), { key: 'food', step: 3, pulse: 0 }) ?? ''; assert.match(says, /your other fish trap/); assert.doesNotMatch(says, /of yours/)
  stand(w, { x: BANK.at[0] + 5, z: BANK.at[1] }); feels!.looked(s(), a, w.now()); assert.match(line(), /^Your other fish trap lies /, 'the one that he did not look into'); stand(w, { x: b.x, z: b.z }); assert.match(line(), /^Your fish trap is beside you\. /); assert.ok(ties!.forNight(s(), w.now()).join().includes('other fish trap'))
})
test('at the half rack with sticks: what it takes, and that he holds enough', t => {
  const { w, s } = world(t, day(5, 13)); shelter(w); const p = free(14, 0, 1.5); half(w, 'drying rack', p, { stick: 3, vine: 2 }, 0.5); carry(w, { stick: 8, grass: 2 }, 0); s().items = [{ id: 'stone', name: 'smooth stone', x: 0, z: 0 }]; s().holding = 'stone'; stand(w, { x: p.x, z: p.z + 0.9 })
  const all = block(t, w, 'AT THE HALF RACK')
  assert.match(all, /^In your paws you have eight sticks, two bunches of long grass and the smooth stone\./m); assert.match(all, /^The drying rack that you began is beside you, and it is .*It still takes .*\. You have sticks here, enough for that\.$/m)
  carry(w, {}); s().holding = null; w.changed(); assert.match(block(t, w, 'the same without sticks'), /and you have no .* here\.$/m)
  carry(w, { stick: 8 }); const [x, z] = spot(-14, 0); stand(w, [x, z]); assert.match(block(t, w, 'the same from far'), /^The drying rack .* You have sticks with you, enough for that\.$/m)
  carry(w, { herbs: 1 }); w.changed(); assert.doesNotMatch(presentOf(w).join('\n'), /drying rack/, 'far away and with nothing for it, he does not think of it')
})
test('far from home at dusk: where home is, that it will be dark, and what he left outside', t => {
  const now = day(5, 19.5), { w } = world(t, now); shelter(w); trap(w); const p = free(30, 6), herbs = free(-24, -10); stand(w, herbs); lay(w, 'h901', { x: herbs.x + 1, z: herbs.z }, { herbs: 4 }); w.describe(); stand(w, p); well(w, { food: 41 }, 12); w.grown.needs!.goesOn(w.state, w.now())
  assert(isLight(now, w.state)); const all = block(t, w, 'FAR FROM HOME AT DUSK')
  assert.match(all, /Your shelter is (some way off|far from here), .*\. Soon it will be dark\.$/m); assert.match(all, /a little hungry/); assert.match(all, /^Four bunches of herbs lie .*, where you last saw them\.$/m)
})
test('ill in bed: why, and then that it is over', t => {
  const { w, s } = world(t, day(5, 15)), h = shelter(w); half(w, 'bed of leaves', h, { grass: 6 }, 0.8, { name: 'bed of long grass', turn: h.turn }); stand(w, h); lay(w, 'h902', { x: h.x + 0.3, z: h.z }, { roots: 2 }); carry(w, { grass: 2 })
  w.changed('Became ill from the fish'); well(w, { sick: w.now() + 9 * HOUR, food: 50 })
  const all = block(t, w, 'ILL IN BED'); assert.match(all, /^You are ill from the raw fish that you ate\. You are a little hungry\.$/m); assert.match(all, /^You are in your shelter, at your bed\.$/m); assert.match(all, /^Here at home you have two roots to eat\. It is only a few bites\.$/m)
  s().body.sick = 0; w.changed('Was well again'); assert.match(block(t, w, 'and well again'), /^The fever is gone, and you are well again\./m)
})
test('all is well at noon: few lines, and that all is well is said too', t => {
  const { w } = world(t, day(5, 12)), h = shelter(w); thing(w, 'bed of leaves', h, { mix: fill(form('bed of leaves'), { grass: 12 }).mix, name: 'bed of long grass' }); const b = trap(w); w.grown.feels!.looked(w.state, b, w.now()); stand(w, h); lay(w, 'h903', { x: h.x + 0.3, z: h.z }, { 'dried fish': 4 })
  const all = block(t, w, 'ALL IS WELL AT NOON'); assert.match(all, /^You are well, and you are not hungry, thirsty or cold\.$/m); assert.doesNotMatch(all, /trap|began/); assert(all.split('\n').length <= 4)
})
test('the first day with nothing', t => {
  const { w } = world(t, day(0, 9)); stand(w, LAND.at); const all = block(t, w, 'FIRST DAY WITH NOTHING')
  assert.match(all, /^You have nothing in your paws\.$/m); assert.match(all, /You have no roof and no bed\.$/m); assert.match(all, /^You have no food\.$/m)
})
test('the soup in the pot that he carries is food', t => {
  const { w, s } = world(t, day(5, 12)), h = shelter(w); stand(w, h); carry(w, { pot: 1 }); s().pot = { key: 'roots', name: 'root soup', plain: 'root soup', taste: '', good: 0.5, bowls: 3, food: 20, at: w.now() }
  const all = block(t, w, 'THE POT IN HIS PAWS'); assert.match(all, /^You have no food at home, and root soup is in the pot that you carry\.$/m); assert.doesNotMatch(all, /none with you/)
  s().pot = null; w.changed(); assert.match(block(t, w, 'the pot is empty'), /^You have no food at home, and none with you\.$/m)
})
test('one thing with many parts is one: "the cover on the sticks is"', t => {
  const { w } = world(t, day(5, 12)), h = shelter(w, 0.5); stand(w, h)
  const all = block(t, w, 'HALF COVER'); assert.match(all, /^The cover on the sticks of your shelter is beside you, and it is half done\./m); assert.doesNotMatch(all, /are beside you|they are/)
  thing(w, 'beams', { ...free(-10, 0), turn: 0 }, { site: 's99' }, 0.5); const b = w.state.built.at(-1)!; stand(w, b); assert.match(block(t, w, 'beams'), /^The beams on the posts .* are beside you, and they are half done\./m)
})
test('two homes: the food in the other one is at home, and a mat in it does not lie outside', t => {
  const { w } = world(t, day(5, 12)), b = house(w), first = shelter(w), to = free(-24, 0), a = { x: first.x + to.x - LAND.at[0], z: first.z + to.z - LAND.at[1] }
  w.state.built = w.state.built.map(o => (o.site === first.id ? { ...o, ...a } : o)); assert(Math.hypot(a.x - b.x, a.z - b.z) > 15)
  stand(w, b); lay(w, 'h910', b, { roots: 9 }); thing(w, 'bed of leaves', { x: b.x, z: b.z, turn: 0 }, { name: 'mat of long grass' }); w.describe(); stand(w, a)
  const all = block(t, w, 'TWO HOMES, FOOD IN THE OTHER'); assert.match(all, /^There is no food in your shelter\. In your house, .*, you left nine roots to eat\. It is enough for /m); assert.doesNotMatch(all, /no food at home|outside|last saw/)
  lay(w, 'h911', a, { nuts: 2 }); w.changed(); assert.match(block(t, w, 'food in both'), /^Here at home you have two handfuls of nuts to eat\. .* There is more to eat in your house\.$/m)
  stand(w, b); w.state.heaps = []; w.describe(true); stand(w, a); w.describe(true); assert.match(block(t, w, 'food in none'), /^You have no food at home, and none with you\.$/m)
})
test('what burned was there once: no "yet"', t => {
  const { w, s } = world(t, day(5, 12)), h = shelter(w); stand(w, h); s().built = s().built.filter(b => b.what !== 'cover')
  const all = block(t, w, 'THE COVER BURNED'); assert.match(all, /^Your shelter has no cover, and rain comes in\./m); assert.doesNotMatch(all, /\byet\b/)
  s().built = []; const none = block(t, w, 'THE HOME BURNED'); assert.match(none, /You have no roof and no bed\.$/m); assert.doesNotMatch(none, /\byet\b/)
})
test('two half racks at the same distance give one sentence, and the next work has its place', t => {
  const { w } = world(t, day(5, 12)), p = free(3, 3), rack = () => thing(w, 'drying rack', { ...p, turn: 0 }, {}, 0.5); rack(); rack(); half(w, 'bed of leaves', { x: p.x + 2, z: p.z }, { grass: 6 }, 0.2); stand(w, p)
  const all = block(t, w, 'TWO SAME RACKS'); assert.equal(all.match(/drying rack/g)?.length, 1); assert.match(all, /^The bed of leaves is beside you, and it is only begun\./m)
})
test('one bed has one distance, and it is named one time', t => {
  const { w } = world(t, day(5, 12)), p = free(3, 3), bed = half(w, 'bed of leaves', p, { grass: 6 }, 0.2); stand(w, { x: p.x - 2, z: p.z })
  const all = block(t, w, 'A HALF BED, NO HOME'); assert.match(all, /You have no roof\.$/m); assert.match(all, /^The bed of leaves is beside you, and it is only begun\./m); assert.equal(all.match(/bed of leaves/g)?.length, 1)
  w.state.built = [{ ...bed, left: 0 }]; assert.match(block(t, w, 'the bed is done'), /You have no roof\. Your bed of leaves lies beside you\.$/m)
  w.state.built = [bed]; well(w, { food: 2 }); assert.match(block(t, w, 'too hungry to think of work'), /You have no roof\. Your bed of leaves lies beside you\.$/m)
})
test('it changes nothing, it is quick, the same moment gives the same words, and without the switch it is empty', t => {
  const { w } = world(t, day(5, 13)), h = shelter(w); trap(w); half(w, 'drying rack', free(12, 3, 1.5), { stick: 3 }, 0.2); lay(w, 'h904', free(-20, 0), { herbs: 3 }); carry(w, { stick: 5 }); stand(w, h); w.describe()
  let heard = 0; w.on('change', () => heard++)
  const keep = () => JSON.stringify([w.state, w.grown.needs!.all, w.grown.needs!.stores, w.grown.feels!.looks, w.grown.ties!.all]), was = keep(), first = presentOf(w), ms = quiet(() => { for (let i = 0; i < 1000; i++) assert.deepEqual(presentOf(w), first) }, 2)
  assert.equal(keep(), was); assert.equal(heard, 0); assert(ms < 1500, `${ms} ms`); t.diagnostic(`1000 times: ${Math.round(ms)} ms`)
  setGrow(['drive', 'needs', 'pace']); assert.deepEqual(presentOf(w), [])
})
test('hunger has a word for each grade, and his body does not say the same word once more', t => {
  const { w } = world(t, day(5, 13)); stand(w, LAND.at); const seen = new Set<string>()
  for (const food of [80, 45, 30, 15, 6]) { well(w, { food }); w.describe(true); seen.add(presentOf(w)[1]!) }
  assert.equal(seen.size, 5, [...seen].join('\n'))
  for (let d = 0; d < 8; d++) { well(w, { food: 30, water: 35 }); const says = w.describe(); assert.doesNotMatch(says, /^You are (hungry|thirsty)\b(?!, and the thought)/m); t.mock.timers.tick(DAY / 4) }
})
test('the line of the weather does not speak of his paws, and without the switch it does', t => {
  const { w } = world(t, day(5, 13)); assert.doesNotMatch(w.describe(), /You hold/); setGrow(['drive', 'needs', 'pace']); assert.match(w.describe(), /You hold nothing\./)
})
test('who goes to bed in the evening sleeps until the first light, one time, and is rested', t => {
  const { w, s } = world(t, day(5, 18.3)), h = shelter(w); thing(w, 'bed of leaves', h, { name: 'mat' }); stand(w, h); well(w, {}, 12)
  w.sleep(); const a = s().activity; assert(a.kind === 'sleep'); assert(isLight(a.until + MINUTE, s()) && !isLight(a.until - HOUR / 4, s()), `${hourOf(a.until)}`); assert(a.until - a.start > 10 * HOUR)
  while (s().activity.kind === 'sleep') t.mock.timers.tick(HOUR / 4)
  assert.equal(s().events.filter(e => /^Woke up/.test(e.text)).length, 1); const n = needs(s(), w.now()); assert(n.sleep > 95 && n.food > 55 && n.water > 45 && n.toilet > 20, JSON.stringify(n))
})
test('a nap at noon stays short, and who is woken after his rest has lost none of it', t => {
  const { w, s } = world(t, day(5, 12)); stand(w, LAND.at); well(w, {}, 9); w.sleep(); const a = s().activity; assert(a.kind === 'sleep' && Math.abs(a.until - a.start - 3 * HOUR) < MINUTE)
  t.mock.timers.setTime(day(6, 19)); s().activity = { kind: 'idle' }; well(w, {}, 12); w.sleep(); t.mock.timers.tick(7 * HOUR); assert.equal(s().activity.kind, 'sleep'); w.wake(); assert(needs(s(), w.now()).sleep > 88, 'only what the bare ground costs')
})
test('hunger that begins to hurt ends a long rest one time, and not the next one', t => {
  const { w, s } = world(t, day(5, 22)), h = shelter(w); stand(w, h); well(w, { food: 21 }, 3); w.describe()
  w.rest(300); const from = w.now(); settle(t, w); assert(w.now() - from < 2 * HOUR, `${(w.now() - from) / HOUR}`); assert.match(w.describe(true), /The hunger did not let you rest any longer\./); assert.equal(needs(s(), w.now()).food < 20, true)
  w.rest(180); const again = w.now(); settle(t, w); assert(w.now() - again > 2.9 * HOUR, 'he knows it, and he rests')
})
test('after a stop he wakes in the bed in his home, also when it is not done, and not on a mat elsewhere', t => {
  const { w, s } = world(t, day(5, 13)), h = shelter(w), mat = thing(w, 'bed of leaves', { ...free(24, 4), turn: 0 }, { name: 'mat' }), bed = half(w, 'bed of leaves', h, { grass: 6 }, 0.8, { name: 'bed of long grass', turn: h.turn })
  stand(w, { x: mat.x, z: mat.z }); w.pauses = true; t.mock.timers.setTime(w.now() + 5 * HOUR); w.canAct(); w.describe()
  assert(Math.hypot(s().x - bed.x, s().z - bed.z) < 1.5 && homeAt(s().built, s().x, s().z)?.id === h.id); assert(s().events.some(e => e.text === 'Went to sleep in the bed of long grass'), s().events.map(e => e.text).join('\n'))
})
test('he goes to the work that he names, and not to one that is done, far away or not his', t => {
  const { w, s } = world(t, day(5, 13)), p = free(10, 0, 1.5), rack = half(w, 'drying rack', p, { stick: 3 }, 0.2); stand(w, spot(0, 0))
  assert.match(w.goNear('go_on', 'the drying rack')!, /^You walked to the drying rack\.$/); settle(t, w); assert(Math.hypot(s().x - rack.x, s().z - rack.z) < 2); assert.equal(w.goNear('go_on', 'drying rack'), undefined, 'he is there'); assert.equal(w.goNear('go_on', 'boat'), undefined)
  stand(w, spot(0, 0)); Object.assign(w.making.tries, { workAt: (name: string) => (name === 'my rack' ? rack : undefined) }); assert.match(w.goNear('go_on', 'my rack')!, /^You walked/)
  setGrow(['drive', 'needs', 'pace']); stand(w, spot(0, 0)); assert.equal(w.goNear('go_on', 'drying rack'), undefined)
})
test('behind the tree and back to his work, without a word of it, and from an open place he does not come back', async t => {
  const { w, s } = world(t, day(5, 13)), h = shelter(w); stand(w, h); s().heading = 1; const was = [s().x, s().z]
  const says = w.relieve(); let free_ = false; void w.settled().then(() => { free_ = true }); settle(t, w); await Promise.resolve(); await Promise.resolve()
  assert(free_); assert(Math.hypot(s().x - was[0]!, s().z - was[1]!) < 0.3, says); assert.equal(s().heading, 1); assert.doesNotMatch(says, /you are there now/); assert(s().events.some(e => e.text === 'Went behind a tree')); assert(!s().events.some(e => /^Walked/.test(e.text)))
  s().built = []; const [x, z] = spot(6, 0); stand(w, [x, z]); w.relieve(); settle(t, w); assert(Math.hypot(s().x - x, s().z - z) > 0.5)
})
/** Lets him sleep until his body is awake, and gives how many hours that was. */
const slept = (t: TestContext, w: World) => { const from = w.now(); while (w.state.activity.kind === 'sleep') t.mock.timers.tick(HOUR / 12); return (w.now() - from) / HOUR }
const wokeBy = (w: World) => w.state.events.filter(e => e.text === 'Woke up from the hunger').length
test('a short sleep early in the evening stays short, and who was awake all day sleeps the night', t => {
  const { w, s } = world(t, day(5, 18.1)), h = shelter(w); thing(w, 'bed of leaves', h, { name: 'mat' }); stand(w, h); well(w, {}, 5.2)
  w.sleep(); assert(slept(t, w) < 2.2); t.mock.timers.setTime(day(6, 18.1)); s().activity = { kind: 'idle' }; well(w, {}, 11); w.sleep(); assert(slept(t, w) > 10); assert(isLight(w.now() + HOUR / 4, s()))
  t.mock.timers.setTime(day(7, 21)); s().activity = { kind: 'idle' }; well(w, {}, 6); w.sleep(); assert(slept(t, w) > 6, 'late in the evening the night begins for each one'); assert.equal(wokeBy(w), 0)
})
test('hunger wakes him one time in a night, and after it he can sleep until the first light', t => {
  for (const food of [27, 15, 9]) {
    const { w, s } = world(t, day(5, 19)), h = shelter(w); thing(w, 'bed of leaves', h, { name: 'mat' }); stand(w, h); well(w, { food }, 12)
    w.sleep(); const first = slept(t, w); assert(first >= 1.5 && first < 9, `${food}: ${first}`); assert(s().body.food > 6, `${food}: ${s().body.food}`); assert.equal(wokeBy(w), 1); assert.match(w.describe(true), /The hunger woke you\./)
    w.sleep(); assert.equal(s().activity.kind, 'sleep', 'he can sleep again'); slept(t, w); assert.equal(wokeBy(w), 1, `${food}`); assert(isLight(w.now() + HOUR / 4, s()), `${hourOf(w.now())}`)
    w.stop(); t.mock.timers.reset()
  }
  const { w } = world(t, day(5, 19)); stand(w, LAND.at); well(w, { food: 70 }, 12); w.sleep(); slept(t, w); assert.equal(wokeBy(w), 0)
  t.mock.timers.reset(); const old = world(t, day(5, 21), ['drive', 'needs', 'pace']); stand(old.w, LAND.at); well(old.w, { food: 15 }, 14); old.w.sleep(); slept(t, old.w); assert.equal(wokeBy(old.w), 0)
})
test('a new start of the program on the way to the tree, at the tree or on the way back: he comes back, and no walk of it stands in what happened', t => {
  for (const when of ['to the tree', 'at the tree', 'on the way back'] as const) for (const off of [MINUTE, 3 * HOUR]) {
    const { w, s, dir } = world(t, day(5, 13)), p = free(3, 3); half(w, 'drying rack', { x: p.x + 1, z: p.z }, { stick: 3 }, 0.2); stand(w, p); s().heading = 1; const x = s().x, z = s().z, name = `${when}, ${off / MINUTE}`
    assert.match(w.relieve(), /and you went back after it\./)
    const at = () => { const a = s().activity; return a.kind === 'toilet' ? 'at the tree' : a.kind === 'walk' ? (a.relief ? 'to the tree' : 'on the way back') : 'over' }
    while (at() !== when) { assert.notEqual(at(), 'over'); t.mock.timers.tick(500) }
    w.save(); w.stop(); t.mock.timers.setTime(w.now() + off)
    const again = new World(dir); t.after(() => again.stop()); assert(again.state.activity.kind !== 'idle' || off > HOUR, name); settle(t, again)
    assert(Math.hypot(again.state.x - x, again.state.z - z) < 0.3, name); if (off < HOUR) assert.equal(again.state.heading, 1, name)
    const all = again.state.events.map(e => e.text); assert(!all.some(e => /^Walked/.test(e)), `${name}: ${all.join()}`); assert.equal(all.filter(e => e === 'Went behind a tree').length, 1, name)
    again.stop(); t.mock.timers.reset()
  }
})

test('he goes to his bed when he wants to sleep, and hears where it is when it is far', async t => {
  const T = Date.UTC(2027, 5, 9), RAINS = (() => { for (let k = T + until(20, T); ; k += HOUR / 4) if ((hourOf(k) >= 20 || hourOf(k) < 3) && [0, 0.05, 0.1].every(h => rainAt(k + h * HOUR, { born: T - 5 * 24 * HOUR }) > 0.15)) return k })()
  const dir = mkdtempSync(join(tmpdir(), 'ai-bed-')), sub = (n: string) => mkdtempSync(join(dir, n)); t.after(() => setGrow([]))
  const bed = (x: number, z: number, more = {}) => ({ id: 'b1', what: 'bed of leaves', name: 'bed of long grass', x, z, turn: 0, craft: 0.8, at: 0, mix: fill(form('bed of leaves'), { grass: 8 }).mix, work: 1, left: 0, wear: 0, ...more }) as Built
  type O = { grow?: Grow[]; now?: number; set?: (w: World, x: number, z: number) => void; then?: (w: World) => void; head?: string; times?: number }
  const life = async ({ grow = [...ON], now = T + until(21, T), set, then, head, times = 1 }: O) => {
    setGrow(grow); const clock = new Virtual(now), w = new World(sub('w-'), clock.now, clock), journal = new Journal(sub('j-')); w.mortal = false; t.after(() => w.stop())
    const [x, z] = spot(12, 1, 2.2); Object.assign(w.state, { x, z, heading: 0, born: T - 5 * 24 * HOUR, woke: now - 15 * HOUR, relieved: now, washed: now, built: [bed(x + 5, z)], items: [], taken: {}, carry: {}, heaps: [], events: [{ at: now - 15 * HOUR, text: 'Woke up' }] }); w.state.body = { ...w.state.body, at: now, food: 80, water: 80, warm: 80, health: 90, calm: 80, sick: 0, fear: 0, wet: 0 }; w.wild.stop(); set?.(w, x, z)
    const create = async () => ({ content: [{ type: 'tool_use', id: 'a', name: 'sleep', input: head ? { in_your_head: head } : {} }], stop_reason: 'tool_use', usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null } }) as unknown as Anthropic.Message, says: string[] = []
    const mind = new Mind({ world: w, client: { messages: { create } }, purse: new Purse(sub('p-'), 1, clock.now), memory: new Memory(sub('m-')), journal, see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 0 }), from = [w.state.x, w.state.z] as const
    let slept: { bed: boolean; on?: string } | undefined
    for (let k = 0; k < times && !slept; k++) {
      const thought = mind.think(); await clock.run(clock.now() + 1500); then?.(w); for (let i = 0; i < 40 && !slept; i++) { await clock.run(clock.now() + 1000); const a = w.state.activity; if (a.kind === 'sleep') slept = { bed: a.bed, ...(a.on && { on: a.on }) } }
      if (slept) { says.push(journal.steps.findLast(s => s.kind === 'thought')!.did![0]!.result!); void thought.catch(() => {}); break }
      await thought; says.push(journal.steps.findLast(s => s.kind === 'thought')!.did![0]!.result!)
    }
    return { w, says, slept, went: Math.hypot(w.state.x - from[0], w.state.z - from[1]) }
  }
  const IN = { bed: true, on: 'b1' }, goes = (r: Awaited<ReturnType<typeof life>>, what: string) => { assert.deepEqual(r.slept, IN, `${what}: ${r.says}`); assert.match(r.says[0]!, /^You walked to the bed of long grass\. You slept(?! on the bare)/, what); assert(r.went > 3, what) }
  goes(await life({}), 'well'); goes(await life({ set: w => { w.state.body.sick = w.now() + 24 * HOUR } }), 'ill')
  const broken = (w: World) => { w.state.woke = w.now() - 2 * HOUR; w.state.events = [{ at: w.now() - 3 * HOUR, text: 'Fell asleep on the ground' }, { at: w.now() - 2 * HOUR, text: 'Woke up from the rain' }] }
  goes(await life({ set: broken }), 'after a broken sleep'); goes(await life({ now: RAINS }), 'in rain'); goes(await life({ set: w => { w.state.body.food = 0 } }), 'hungry')
  goes(await life({ head: 'I lie down here on my bed of long grass. So tired.' }), 'he believes that he is at it')
  // He means this spot, or his legs do not carry him.
  for (const o of [{ head: 'I am so tired. I sleep right here.' }, { set: (w: World) => { w.state.body.fade = 0.1 } }]) { const r = await life(o); assert.deepEqual(r.slept, { bed: false }, r.says.join()); assert.match(r.says[0]!, /^You slept on the bare ground/); assert(r.went < 0.5) }
  // Without the switch he sleeps where he is.
  for (const grow of [['drive', 'needs', 'pace'], ['drive', 'needs', 'sense']] as Grow[][]) { const off = await life({ grow, set: broken }); assert.deepEqual(off.slept, { bed: false }); assert(off.went < 0.5) }
  // A voice on the way: he is at his bed, and awake.
  const voice = await life({ then: w => { w.hear('Stop! Do not sleep yet.', 'Ann') } }); assert.equal(voice.slept, undefined); assert.equal(voice.says[0], 'You walked to the bed of long grass.')
  // Two beds: the one under a whole roof, also when it is further away. In it he lies under the roof.
  const roofs = (w: World) => {
    w.state.built = []; const h = shelter(w), at = Array.from({ length: 48 }, (_, i): Pt => [h.x + 8 * Math.sin(i * 0.131), h.z + 8 * Math.cos(i * 0.131)]).find(p => !blocked(...p) && canReach(p)([h.x, h.z]) && !blocked(p[0] + 2, p[1]) && !waterNear(...p, 3))!
    Object.assign(w.state, { x: at[0], z: at[1], built: [...w.state.built.map(b => ({ ...b, craft: 1, mix: Object.fromEntries(Object.entries(b.mix).map(([k, m]) => [k, { ...m, fit: 1 }])) })), bed(at[0] + 2, at[1], { id: 'b2', name: 'mat of reeds' }), bed(h.x, h.z, { turn: h.turn })] })
  }
  const two = await life({ set: roofs }); goes(two, 'two beds'); assert(exposure(two.w.state.built, two.w.state.x, two.w.state.z).rain < 0.5)
  // Far away, or over the river: he hears it one time, also when he is ill or something broke his sleep. Then he sleeps where he is.
  const banks: Pt[] = []; for (let x = -150; x < 150 && !banks.length; x += 2) for (let z = -150; z < 150; z += 2) if (!blocked(x, z) && !blocked(x + 9, z) && blocked(x + 4.5, z) && waterNear(x + 4.5, z, 0.3) && !waterNear(x, z, 1.6) && !waterNear(x + 9, z, 1)) { banks.push([x, z]); break }
  const over = (w: World) => { Object.assign(w.state, { x: banks[0]![0], z: banks[0]![1], built: [bed(banks[0]![0] + 9, banks[0]![1])] }) }, away = (w: World, x: number, z: number) => { w.state.built = [bed(x + 30, z)] }
  for (const set of [over, away, (w: World, x: number, z: number) => { away(w, x, z); w.state.body.sick = w.now() + 24 * HOUR }, (w: World, x: number, z: number) => { away(w, x, z); broken(w) }]) {
    const r = await life({ set, times: 3 }); assert.equal(r.says.length, 2, r.says.join('\n')); assert.match(r.says[0]!, /^You lay down on the bare ground\. It is hard.* and you are still awake\. Your bed of long grass is (not far|some way off), /); assert.match(r.says[1]!, /^You slept on the bare ground/); assert.deepEqual(r.slept, { bed: false }); assert(r.went < 0.5)
  }
})

test('only who says that he sleeps on this spot sleeps there, and not who is cold out here', () => {
  for (const t of ['I am so tired. I sleep right here.', 'I will lie down here for the night.', 'Sleep here, now.', "I can go no further, so I'll sleep where I am.", 'I do not want to walk any more, so I stay here.']) assert(sleepsHere(t), t)
  for (const t of ['It is cold out here, and the rain falls. I want my bed.', 'My bed is a few steps from where I stand.', 'I cannot sleep here in the rain.', "I won't lie here on the wet ground.", 'The roots lie here beside me. Now I sleep.', 'I lie down here on my bed of long grass.', '', undefined]) assert(!sleepsHere(t), t)
})
