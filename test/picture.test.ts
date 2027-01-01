/** How he wants his place to be: the pieces of his dream stay until the world sees that they are so, and by day he hears of them only in a quiet moment at home. */
import { house, shelter, thing } from './home.ts'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { DayList } from '../src/server/daylist.ts'
import { LASTS, MOST_OPEN, Picture } from '../src/server/picture.ts'
import { whereAt } from '../src/server/place.ts'
import { isFact } from '../src/server/said.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { mayReachHim, NEEDS, setGrow, type Grow } from '../src/shared/grow.ts'
import { homesOf, outOf, type Home } from '../src/shared/made.ts'

const NOON = Date.UTC(2027, 3, 1), START = NOON + until(9, NOON), all = (g: Grow): Grow[] => [...new Set([...(NEEDS[g] ?? []).flatMap(all), g])], ORDER = all('order')
function life(t: TestContext, grow: Grow[] = ORDER, dir = mkdtempSync(join(tmpdir(), 'ai-picture-')), from = START) {
  setGrow(grow); let now = from; const w = new World(dir, () => now, { now: () => now, after: () => () => {}, wait: () => Promise.resolve() }), fresh = !existsSync(join(dir, 'world.json')); w.mortal = false; t.after(() => { w.stop(); setGrow([]) })
  const s = () => w.state, well = () => { Object.assign(s().body, { at: now, food: 90, water: 90, warm: 80, health: 100, calm: 80, company: 80, purpose: 80, sick: 0, hurt: 0, fear: 0, wet: 0 }); Object.assign(s(), { drank: now, relieved: now, washed: now, ate: now, activity: { kind: 'idle' } }) }
  if (fresh) Object.assign(w.state, { born: from - 3 * DAY, woke: from - HOUR, events: [], heaps: [], items: [], fires: [], carry: {} })
  const h = homesOf(w.state.built).find(o => o.kind === 'house') ?? house(w)
  const a = {
    w, s, h, dir, well, get p() { return w.grown.part<Picture>('order')! }, now: () => now, go: (hours: number) => { now += hours * HOUR; well() }, at: (hour: number) => { now += until(hour, now); well() },
    stand: (u = 0.3, v = 0.3, of: Home = h) => { [s().x, s().z] = outOf(of, u, v) },
    lay: (u: number, v: number, what: string, n = 4, of: Home = h) => { const [x, z] = outOf(of, u, v); s().heaps = [...s().heaps, { id: `h${900 + s().heaps.length}`, x, z, has: { [what]: { n, old: 0, wet: 0 } } }] },
    clear: () => { s().heaps = [] }, pulse: () => a.p.pulse(s(), now), takes: (...l: [string, string][]) => a.p.takes(l.map(([what, where]) => ({ what, where })), s(), now),
    /** What he hears now, and it reaches him. */
    hears: () => { const f = a.p.tell(s(), now); a.p.told(f.map(o => o.key), now); for (const o of f) assert(isFact(o.text) && mayReachHim(o.text) && !/\d/.test(o.text), o.text); return f.map(o => o.text)[0] },
  }
  well(); a.stand(); return a
}
const LEFT: [string, string] = ['sticks', 'inside by the left wall'], text = (a: ReturnType<typeof life>) => a.p.forOwner().map(o => `${o.text}${o.done ? ' (done)' : ''}`)

test('only the world says that a piece is done: more than half of the stuff must lie there', t => {
  const a = life(t); a.lay(1.5, 0.3, 'stick', 6); assert.deepEqual(a.takes(LEFT), ['Sticks inside by the left wall'])
  assert.equal(a.hears(), 'You want the sticks inside by the left wall. They lie inside by the right wall.')
  a.lay(-1.5, 0, 'stick', 2); a.pulse(); assert.deepEqual(text(a), ['Sticks inside by the left wall']); a.lay(-1.5, 0.2, 'stick', 5); a.pulse(); assert.deepEqual(text(a), ['Sticks inside by the left wall (done)'])
  a.go(5); assert.equal(a.hears(), 'Most of the sticks are inside by the left wall, as you wanted.'); a.at(9); assert.equal(a.hears(), undefined, 'once')
  a.clear(); a.pulse(); assert.deepEqual(text(a), ['Sticks inside by the left wall (done)'], 'what came later does not undo it')
})
test('what is so already, what nobody knows and a wall that is not there are no pieces', t => {
  const a = life(t); a.lay(-1.5, 0, 'stick'); assert.deepEqual(a.takes(LEFT, ['peace', 'by the fire'], ['the roof', 'gone']), [])
  a.s().built = a.s().built.filter(b => !(b.what === 'wall' && b.side === 'right')); assert(!whereAt(homesOf(a.s().built).find(h => h.kind === 'house')!).some(o => /right/.test(o))); assert.deepEqual(a.takes(['sticks', 'inside by the right wall']), [])
  for (const bad of [null, 'x', 7, [null, 3, {}, { what: 4, where: 'gone' }], [{ what: 'sticks', where: 'on the moon' }]]) assert.deepEqual(a.p.takes(bad, a.s(), a.now()), [])
})
test('an empty night keeps all, the same piece changes nothing, and another place takes the place of the old one', t => {
  const a = life(t); a.lay(1.5, 0, 'stick'); a.takes(LEFT); const was = a.p.open()[0]!; a.go(20)
  assert.deepEqual(a.takes(), []); assert.deepEqual(a.takes(LEFT), []); assert.deepEqual(a.p.open(), [was]); assert.deepEqual(a.takes(['my sticks', 'behind the house']), ['Sticks behind the house']); assert.deepEqual(text(a), ['Sticks behind the house'])
})
test('never more than six: a full picture takes no new piece, only another place for an old one', t => {
  const a = life(t), W = 'behind the house', six = ['stick', 'pole', 'stone', 'reed', 'fern', 'clay']; for (const k of [...six, 'log']) a.lay(1.5, 0, k)
  a.takes(['sticks', W], ['poles', W], ['stones', W]); a.takes(['reeds', W], ['ferns', W], ['clay', W]); assert.equal(a.p.open().length, MOST_OPEN)
  assert.deepEqual(a.takes(['logs', W], ['sticks', 'by the fire']), ['Sticks by the fire']); assert.equal(a.p.open().length, MOST_OPEN); assert(!a.p.open().some(p => p.of === 'log')); assert(a.p.open().some(p => p.of === 'pole'))
})
test('gone is when none of it is there, and a thing that he has not made is only what he wants', t => {
  const a = life(t); a.lay(0, 0.2, 'stone'); a.takes(['stones', 'gone'], ['a bench', 'outside by the left wall']); assert.equal(a.hears(), 'You want the stones gone from your place. They lie in the middle of the house.')
  a.go(5); assert.equal(a.hears(), 'You want a bench outside by the left wall.')
  a.at(9); a.clear(); a.pulse(); assert.equal(a.hears(), 'No stones lie at your place any more, as you wanted.')
  const [x, z] = outOf(a.h, -2.3, 0); thing(a.w, 'bench', { x, z, turn: a.h.turn }, {}, 0.4); a.pulse(); assert.equal(a.p.open().length, 1, 'only begun'); a.s().built = a.s().built.map(b => (b.what === 'bench' ? { ...b, left: 0 } : b)); a.pulse(); a.go(5); assert.equal(a.hears(), 'The bench is outside by the left wall, as you wanted.')
})
test('by day at most two times, hours apart, and not the same piece both times', t => {
  const a = life(t); a.at(7); a.lay(1.5, 0, 'stick'); a.lay(1.5, 0.2, 'stone'); a.lay(1.5, 0.3, 'reed'); a.takes(LEFT); const one = () => { const x: string[] = []; for (let i = 0; i < 20; i++) { a.go(0.5); const h = a.hears(); if (h) x.push(h) } return x }
  assert.equal(one().length, 1, 'one piece, one time'); a.takes(['stones', 'behind the house'], ['reeds', 'behind the house']); a.at(6.5)
  const day = one(); assert.equal(day.length, 2); assert.notEqual(day[0], day[1])
})
test('not in the evening, not away from home, not when he is hungry, and not while he builds', t => {
  const a = life(t); a.lay(1.5, 0, 'stick'); a.takes(LEFT); const quiet = (why: string) => assert.deepEqual(a.p.tell(a.s(), a.now()), [], why)
  a.at(18); quiet('evening'); a.at(2); quiet('night'); a.at(10); a.stand(30, 0); quiet('away'); a.stand(); a.s().body.food = 20; quiet('hungry'); a.well(); a.s().activity = { kind: 'sleep', start: a.now(), until: a.now() + HOUR, bed: false }; quiet('asleep'); a.well()
  a.s().events.push({ at: a.now() - 60_000, text: 'Worked on the floor' }); quiet('builds'); a.s().events = []; const [x, z] = outOf(a.h, 4, 0); thing(a.w, 'bench', { x, z, turn: 0 }, {}, 0.1); a.s().built = a.s().built.map(b => (b.what === 'bench' ? { ...b, mix: {} } : b)); a.s().carry = { log: { n: 1, old: 0, wet: 0 } }; quiet('he carries what goes into it')
  a.s().carry = {}; assert(a.hears())
})
test('it ends after three weeks, and when his house is gone. Another house has its own', t => {
  const a = life(t); a.lay(1.5, 0, 'stick'); a.takes(LEFT); a.go(LASTS / HOUR - 1); a.pulse(); assert.equal(a.p.open().length, 1); a.go(2); a.pulse(); assert.equal(a.p.open().length, 0); assert.deepEqual(text(a), [])
  a.takes(LEFT); const two = house(a.w); a.stand(0.3, 0.3, two); a.pulse(); assert.deepEqual(a.p.forNight(a.s()), []); assert.equal(a.p.open().length, 1)
  a.s().built = a.s().built.filter(b => b.site !== a.h.id); a.pulse(); assert.equal(a.p.open().length, 0)
})
test('the next night reads what he wanted and what came to be', t => {
  const a = life(t); a.lay(1.5, 0, 'stick'); a.lay(1.5, 0.2, 'stone'); a.takes(LEFT, ['stones', 'behind the house']); a.go(5); a.s().heaps[0]!.x = outOf(a.h, -1.5, 0)[0]; a.s().heaps[0]!.z = outOf(a.h, -1.5, 0)[1]; a.pulse()
  assert.deepEqual(a.p.forNight(a.s()), ['The sticks are inside by the left wall, as you wanted.', 'You want the stones behind the house. They lie inside by the right wall.'])
  a.takes(); a.go(20); assert.deepEqual(a.p.forNight(a.s()), ['You want the stones behind the house. They lie inside by the right wall.'])
})
test('a job can be a piece when he names the thing and the place, and it ends with it. It leads no wish', t => {
  const a = life(t), d = new DayList(a.dir); a.lay(1.5, 0, 'stick'); a.takes(LEFT); const id = a.p.open()[0]!.id, names = (x: string) => d.names(x, undefined, a.s(), a.now(), 0, [], undefined, o => a.p.named(o))
  assert.equal(names('Gather sticks')?.piece, undefined); const j = names('Carry the sticks inside to the left wall'); assert.equal(j?.piece, id); assert.equal(j?.wish, undefined)
  const looks = () => d.looks(a.s(), a.now(), 0, () => undefined, o => a.p.over(o)); assert(looks()); a.clear(); a.lay(-1.5, 0, 'stick'); a.pulse(); assert.equal(looks(), undefined)
})
test('it stays over a new start, a broken file is an empty one, and without the switch there is none', t => {
  const a = life(t), file = join(a.dir, 'place.json'); a.lay(1.5, 0, 'stick'); a.takes(LEFT); a.w.save(); assert.match(readFileSync(file, 'utf8'), /"v":1/); a.w.stop()
  const b = life(t, ORDER, a.dir, a.now()); assert.deepEqual(text(b), ['Sticks inside by the left wall']); b.w.stop()
  const off = life(t, ORDER.filter(g => g !== 'order'), a.dir, a.now()); assert.equal(off.w.grown.part('order'), undefined); off.w.save(); off.w.stop(); assert.match(readFileSync(file, 'utf8'), /"v":1/)
  for (const bad of ['{"v":1,"all":[{"id":1},null', '{"v":1,"all":[{"id":1},null,7]}', '[]', 'null', '{"v":9}']) { writeFileSync(file, bad); const c = life(t, ORDER, a.dir, a.now()); assert.deepEqual(c.p.open(), []); c.w.stop() }
})
test('time that is not his does not count, and after a death he starts anew', t => {
  const a = life(t); a.lay(1.5, 0, 'stick'); a.takes(LEFT); const { at } = a.p.open()[0]!; a.p.held(HOUR); assert.equal(a.p.open()[0]!.at, at + HOUR); a.p.wentBack(at, 2 * HOUR); assert.equal(a.p.open()[0]!.at, at - HOUR)
  a.s().back = [{ at: a.now() + 1, of: 'cold' }]; assert.deepEqual(a.p.open(), [])
})
test('the old shelter can go, and the window shows what is open first', t => {
  const a = life(t); shelter(a.w); const o = homesOf(a.s().built).find(h => h.kind === 'shelter')!, [x, z] = outOf(a.h, 0, 3.4); a.s().built = a.s().built.map(b => (b.site === o.id ? { ...b, x, z } : b)); a.lay(-1.5, 0, 'stone')
  assert.deepEqual(a.takes(['the old shelter', 'gone']), ['No shelter']); assert.match(a.hears()!, /^You want your shelter gone from your place\. It is /); a.s().built = a.s().built.filter(b => b.site !== o.id); a.pulse(); a.go(5); assert.equal(a.hears(), 'Your shelter is not at your place any more, as you wanted.')
  a.takes(['stones', 'behind the house']); assert.deepEqual(text(a), ['Stones behind the house', 'No shelter (done)'])
})

// ---- what a reviewer broke

const put = (a: ReturnType<typeof life>, what: 'bench' | 'table', u: number, v: number, name: string = what) => { const [x, z] = outOf(a.h, u, v); return thing(a.w, what, { x, z, turn: a.h.turn }, { name }) }
const hold = (a: ReturnType<typeof life>, id: string, held = true) => { a.s().built = a.s().built.map(b => (b.id === id ? { ...b, held: held || undefined } as typeof b : b)); a.s().holding = held ? id : null }
test('a thing in his paws is not gone, and the work of the day goes on', t => {
  const a = life(t), b = put(a, 'bench', 0, 0.5); a.takes(['the bench', 'gone']); const id = a.p.open()[0]!.id; hold(a, b.id); a.pulse(); assert(!a.p.over(id)); a.stand(40, 0); a.pulse(); assert(!a.p.over(id), 'also far away')
  a.stand(); assert.equal(a.hears(), 'You want your bench gone from your place. You have it in your paws.')
  const [x, z] = outOf(a.h, 40, 0); hold(a, b.id, false); a.s().built = a.s().built.map(o => (o.id === b.id ? { ...o, x, z } : o)); a.pulse(); assert(a.p.over(id))
})
test('what he carries counts also when he is far away', t => {
  const a = life(t); a.lay(-1.5, 0, 'stick', 1); a.lay(1.5, 0, 'stone'); a.takes(['stones', 'gone']); a.s().carry = { stone: { n: 4, old: 0, wet: 0 }, stick: { n: 9, old: 0, wet: 0 } }; a.clear(); a.lay(-1.5, 0, 'stick', 1); a.takes(LEFT); assert.equal(a.p.open().length, 2)
  a.stand(40, 0); a.pulse(); assert.equal(a.p.open().length, 2); a.s().carry = {}; a.pulse(); assert.equal(a.p.open().length, 0)
})
test('what he wanted and then made is done, also when it lies in a heap', t => {
  for (const [said, k, text, so] of [['a basket', 'basket', 'a basket', 'The basket'], ['a clay pot', 'pot', 'a clay pot', 'The clay pot'], ['a clay pot', 'dry pot', 'a clay pot', 'The clay pot'], ['a blanket', 'woven blanket', 'a blanket', 'The blanket'], ['a cloak', 'cloth cloak', 'a cloak', 'The cloak'], ['a stone axe', 'stone axe', 'a stone axe', 'The stone axe'], ['some rope', 'rope', 'a rope', 'The rope']] as const) {
    const a = life(t); a.takes([said, LEFT[1]]); assert.equal(a.hears(), `You want ${text} inside by the left wall.`); a.lay(1.5, 0, k, 1); a.pulse(); assert.equal(a.p.open().length, 1)
    a.takes([said, LEFT[1]]); assert.equal(a.p.open().length, 1, 'it is the same piece when it is there'); a.clear(); a.lay(-1.5, 0, k, 1); a.pulse(); a.go(5); assert.equal(a.hears(), `${so} is inside by the left wall, as you wanted.`)
  }
  const a = life(t); assert.deepEqual(a.takes(['the roof', 'behind the house'], ['a shelter', 'behind the house'], ['steps', 'beside the door']), [])
})
test('that it is done he hears only in such a moment too, and it counts for the day', t => {
  const a = life(t); a.lay(1.5, 0, 'stick'); a.lay(1.5, 0.2, 'stone'); a.lay(1.5, 0.3, 'reed'); a.takes(LEFT, ['stones', 'behind the house'], ['reeds', 'behind the house']); a.at(18); a.s().heaps = a.s().heaps.filter(h => !h.has.stick); a.lay(-1.5, 0, 'stick'); a.pulse(); const quiet = (why: string) => assert.deepEqual(a.p.tell(a.s(), a.now()), [], why)
  a.at(20); quiet('evening'); a.at(2); quiet('night'); a.at(9); a.s().activity = { kind: 'sleep', start: a.now(), until: a.now() + HOUR, bed: false }; quiet('asleep'); a.well(); a.s().body.sick = 1; quiet('ill'); a.well()
  assert.equal(a.hears(), 'The sticks are inside by the left wall, as you wanted.'); a.go(1); quiet('too soon'); a.go(4); assert(a.hears()); a.go(3.5); quiet('two times')
})
test('the same words come after longer and longer waits, and at once when something changed', t => {
  const a = life(t), days: number[] = []; a.lay(1.5, 0, 'stick'); a.takes(LEFT); a.at(9); for (let d = 0; d < 20; d++) { if (a.hears()) days.push(d); a.go(24) }
  assert.deepEqual(days, [0, 1, 3, 7, 14]); a.clear(); a.lay(0, 0, 'stick'); assert.match(a.hears()!, /in the middle of the house/)
})
test('half of them is not enough, and most of them is not all', t => {
  const a = life(t); a.lay(1.5, 0, 'stick', 5); a.takes(LEFT); a.lay(-1.5, 0, 'stick', 5); a.pulse(); assert.equal(a.p.open().length, 1); a.lay(-1.5, 0.2, 'stick', 1); a.pulse(); assert.equal(a.hears(), 'Most of the sticks are inside by the left wall, as you wanted.')
  const b = life(t); b.lay(1.5, 0, 'stick', 1); b.takes(LEFT); b.clear(); b.lay(-1.5, 0, 'stick', 1); b.pulse(); assert.equal(b.hears(), 'The stick is inside by the left wall, as you wanted.')
})
test('a second table is another one than the one that he has', t => {
  const a = life(t), W = 'outside by the left wall'; a.takes(['a second table', W]); assert.equal(a.hears(), 'You want another table outside by the left wall.'); const old = a.s().built.find(b => b.what === 'table')!, [x, z] = outOf(a.h, -2.3, 0)
  a.s().built = a.s().built.map(b => (b === old ? { ...b, x, z } : b)); a.pulse(); assert.equal(a.p.open().length, 1, 'the old one is no second one'); a.s().built = a.s().built.map(b => (b.id === old.id ? old : b)); put(a, 'table', -2.3, 0); a.pulse(); a.go(5); assert.equal(a.hears(), 'Another table is outside by the left wall, as you wanted.')
  const b = life(t); put(b, 'bench', 0, 0.5, 'the second bench'); b.takes(['my second bench', W]); assert.match(b.hears()!, /^You want your second bench outside/)
})
test('after a broken file a new piece has no number of an old one', t => {
  const a = life(t); a.lay(1.5, 0, 'stick'); a.takes(LEFT); const was = a.p.open()[0]!.id; a.w.save(); a.w.stop(); writeFileSync(join(a.dir, 'place.json'), '{'); const b = life(t, ORDER, a.dir, a.now() + HOUR); b.takes(LEFT); assert.notEqual(b.p.open()[0]!.id, was)
})
