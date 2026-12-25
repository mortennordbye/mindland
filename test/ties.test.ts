/** What he depends on: how a tie begins and fades, what he learns from his looks, and that no sentence says more than what he saw or did. */
import { house, LAND, NATURE, shelter, spot, thing } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { save } from '../src/server/keep.ts'
import { Ties } from '../src/server/ties.ts'
import { World } from '../src/server/world.ts'
import type { Round } from '../src/shared/body.ts'
import { DAY, HOUR, hourOf, MINUTE, until } from '../src/shared/clock.ts'
import { mayReachHim, setGrow } from '../src/shared/grow.ts'
import type { Built } from '../src/shared/made.ts'
import { sourcesNear } from '../src/shared/nature.ts'
import { rainAt } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import type { State } from '../src/shared/state.ts'
import { changeSays, compared, credited, FACTS_AGAIN, foundIn, keyOf, LEAST_WORTH, MADE, MOST_TIES, NAMED, nightSays, runFacts, say, SAYS, seenNow, TURNS, TURNS_LEAST, TURNS_MOST, unsureOf, unsureSays, whenWords, worthNow, yours, type Run, type Say, type Tended, type Tie } from '../src/shared/ties.ts'

const BORN = Date.UTC(2027, 5, 1), MORNING = BORN + 5 * DAY + until(6, BORN)
const ADVICE = /\b(should|could|must|maybe|perhaps|need|better|try|go)\b/i
const fair = (t: string) => { assert(mayReachHim(t), t); assert.doesNotMatch(t, ADVICE); return t }
const tie = (more: Partial<Tie> = {}): Tie => ({ id: 'b1', name: 'fish trap', x: 0, z: 0, since: MORNING - 3 * DAY, worth: 0.5, at: MORNING, gave: {}, seen: MORNING, look: 'd:4|k:1|w:3', n: 0, runs: [], ...more })
/** A life on its fifth day, and what he depends on, apart from the world. */
function life(t: TestContext, now = MORNING) {
  setGrow(['drive']); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now })
  const dir = mkdtempSync(join(tmpdir(), 'ai-ties-')), w = new World(dir); t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  Object.assign(w.state, { born: BORN, woke: now, items: [], seen: allSeen(), activity: { kind: 'idle' } })
  return { w, s: w.state, dir, ties: new Ties(dir, now), now }
}
const [HX, HZ] = LAND.at, AWAY = spot(-25, 0)
const to = (s: State, x: number, z: number) => { Object.assign(s, { x, z }); return s }
const goes = (o: Ties, s: State, at: { x: number; z: number }, now: number, long = 20) => { to(s, at.x + 0.5, at.z); o.walked(s, now, long); return looks(o, s, now) }
const looks = (o: Ties, s: State, now: number) => { o.looks(s, now); const says = o.says(s, now); o.told(); return says }
const trapAt = (w: World, dx = 3, dz = 0) => thing(w, 'fish trap', { x: HX + dx, z: HZ + dz, turn: 0 })
const fish = (s: State, b: Built, n: number, old = 0) => { s.heaps = [...s.heaps.filter(h => h.in !== b.id), ...(n ? [{ id: `h${b.id}`, x: b.x, z: b.z, in: b.id, has: { fish: { n, old, wet: 0 } } }] : [])] }
const paws = (s: State, n: number, what = 'fish') => { s.carry = n ? { [what]: { n, old: 0, wet: 0 } } : {} }
const ground = (s: State, n: number, id = 'h77') => { s.heaps = [...s.heaps.filter(h => h.id !== id), ...(n ? [{ id, x: s.x + 0.4, z: s.z, has: { fish: { n, old: 0, wet: 0 } } }] : [])] }
/** He takes one fish out of the trap into his paws. */
const takes = (o: Ties, s: State, b: Built, now: number) => { const n = s.heaps.find(h => h.in === b.id)?.has.fish?.n ?? 0; o.took(s, 'fish', now, { of: b, caught: true }); fish(s, b, n - 1); paws(s, (s.carry.fish?.n ?? 0) + 1) }

test('each sentence can reach him, in each way to say it: no number, no advice, for one thing and for more', () => {
  for (const [name, id] of [['fish trap', 'b1'], ['posts', 's1'], ['fire', 'f1'], ['Old Rock', 'b2'], ['stream', '0,0:stream'], ['trap 2', 'b3']] as const) for (const many of [false, true]) {
    const it = yours({ id, name }, undefined, many), fill = { it, them: 'it', 'they were': 'it was', is: 'is', was: 'was', in: 'in', when: 'yesterday, in the evening', n: 'five', parts: 'mornings', m: 'two times', k: 'three times' }
    for (const key of Object.keys(SAYS) as Say[]) { assert(SAYS[key].length >= 3 || key.startsWith('night'), key); for (let n = 0; n < SAYS[key].length; n++) { const says = fair(say(key, n, fill)); assert.doesNotMatch(says, /[{}]/) } }
  }
  assert.equal(yours({ id: 'b3', name: 'trap 2' }), 'a thing of yours'); assert.equal(yours({ id: 'b1', name: 'the fish trap' }), 'your fish trap'); assert.equal(yours({ id: 'b1', name: 'fish trap' }, undefined, true), 'a fish trap of yours'); assert.equal(yours({ id: '1,2:stream', name: 'stream' }), 'the stream')
})

test('worth fades: half in ten days, in three for a thing that gave nothing yet, and what it gives makes it more', () => {
  const t = tie({ worth: 0.8 }); assert(Math.abs(worthNow(t, MORNING + 10 * DAY) - 0.4) < 1e-9)
  const made = tie({ worth: MADE, made: true }); assert(Math.abs(worthNow(made, MORNING + 3 * DAY) - MADE / 2) < 1e-9)
  const fed = credited(made, 0.5, MORNING, 'food'); assert(!fed.made); assert.equal(fed.worth, 1 - (1 - MADE) / 2); assert.equal(fed.gave.food?.n, 1)
  assert.equal(credited(fed, 0.5, MORNING + MINUTE, 'food').gave.food?.n, 1, 'two bites are one meal'); assert.equal(credited(fed, 0.5, MORNING + 5 * HOUR, 'food').gave.food?.n, 2)
})

test('he learns how soon a thing is another one: a fire in hours, a roof in days', () => {
  let fire = tie({ id: 'f1', look: 'b:0' }), roof = tie({ look: 'd:4|w:3' })
  for (let i = 0, now = MORNING; i < 12; i++, now += 10 * HOUR) { fire = seenNow(fire, 'b:2', now, true); fire = seenNow(fire, 'b:0', now + 4 * HOUR) }
  for (const d of [1, 3, 6, 10, 15, 22]) roof = seenNow(roof, 'd:4|w:3', MORNING + d * DAY)
  assert(fire.turns! >= TURNS_LEAST && fire.turns! < 5 * HOUR, `${fire.turns! / HOUR}`); assert(roof.turns! > 3 * DAY && roof.turns! <= TURNS_MOST, `${roof.turns! / DAY}`)
  assert.equal(seenNow(tie(), 'd:4|h fish:1|k:1|w:3', MORNING + 12 * HOUR).turns, TURNS)
  assert.equal(seenNow(tie({ look: 'h fish:2' }), '', MORNING + HOUR, true).turns, undefined, 'what he took himself teaches nothing')
  assert.equal(unsureOf(tie(), MORNING + 12 * HOUR), 1); assert.equal(unsureOf(tie({ look: 'b:0' }), MORNING + 9 * DAY), 0); assert.equal(unsureOf(tie({ look: '' }), MORNING + 9 * DAY), 0)
  assert.deepEqual([foundIn('k:1', 'h fish:1|k:1'), foundIn('h fish:2', 'h fish:1'), foundIn('h fish:1', 'h fish~:1'), foundIn('b:2', undefined), foundIn('w:3', 'w:3')], ['more', 'less', 'bad', 'gone', 'same'])
})

test('the words follow what he saw at his last look, and nothing is another day only because of midnight', () => {
  const later = (t: Partial<Tie>, now = MORNING + DAY) => fair(unsureSays(tie(t), undefined, now))
  assert.equal(later({}), 'You do not know how it stands with your fish trap. You last looked into it yesterday, early in the morning.')
  assert.equal(later({ look: 'b:2', id: 'f1', name: 'fire' }, MORNING + 9 * HOUR), 'You do not know if your fire still burns. You last saw it early in the morning.')
  assert.equal(later({ look: 'd:4|h nuts:2|k:2|w:3', name: 'drying rack' }), 'You do not know what is left on your drying rack. You last saw it yesterday, early in the morning.')
  assert.equal(later({ made: true, since: MORNING }), 'You made your fish trap yesterday, early in the morning, and you have not looked at it since then.')
  assert.equal(later({ guess: true }), 'You do not know how it stands with your fish trap.')
  const evening = MORNING - 6 * HOUR - 10 * MINUTE; assert.equal(whenWords(evening, MORNING - 5 * HOUR), 'in the night'); assert.equal(whenWords(evening, MORNING + 10 * HOUR), 'last night'); assert.equal(whenWords(evening - 5 * HOUR, MORNING - 5 * HOUR), 'in the evening')
  assert.equal(whenWords(MORNING - 3 * HOUR, MORNING + 12 * HOUR), 'last night'); assert.equal(whenWords(MORNING, MORNING + 2 * DAY), 'two days ago, early in the morning'); assert.equal(whenWords(MORNING, MORNING + 9 * DAY), 'many days ago')
})

test('the trap of his fifth day: he made it, he saw it empty, and half a day later he does not know', t => {
  const { w, s, ties, now } = life(t), b = trapAt(w), told: string[] = []; ties.onTended((o, how) => told.push(`${o.name} ${how}`))
  to(s, HX + 3.5, HZ); ties.made(s, b, now - 11 * HOUR); assert.equal(ties.byId(b.id)?.worth, MADE); assert.equal(looks(ties, s, now - 11 * HOUR), undefined)
  to(s, ...AWAY); assert.equal(goes(ties, s, b, now), undefined); ties.sees(s, now, b); assert.deepEqual(told, ['fish trap came', 'fish trap seen'])
  to(s, ...AWAY); ties.walked(s, now + HOUR, 20); fish(s, b, 2); for (let h = 1; h < 11; h++) assert.equal(looks(ties, s, now + h * HOUR), undefined)
  ties.looks(s, now + 12.5 * HOUR); const says = ties.says(s, now + 12.5 * HOUR, { key: 'food', step: 3, pulse: 0 })!; assert.match(fair(says), /^You do not know how it stands with your fish trap\. You last looked into it early in the morning\.$/)
  assert.equal(ties.says(s, now + 12.6 * HOUR), says, 'without told() nothing is kept'); ties.told(); assert.equal(looks(ties, s, now + 15 * HOUR), undefined)
  assert.equal(goes(ties, s, b, now + 16 * HOUR), undefined); takes(ties, s, b, now + 16 * HOUR); assert.deepEqual(told.slice(2), ['fish trap came', 'fish trap seen', 'fish trap gave'])
  paws(s, 0); const from = ties.fed(s, 'fish', 16, 12, now + 16.2 * HOUR); assert.equal(from?.id, b.id); assert(worthNow(from!, now + 16.2 * HOUR) > 0.5); assert(from!.runs.at(-1)!.got > 0); assert.equal(from!.made, undefined)
})

test('food has a place only when it is surely from there: not from the hand of the owner, a gift or an animal', t => {
  const { w, s, ties } = life(t), b = trapAt(w); let now = MORNING
  const taken = () => { now += 5 * HOUR; to(s, HX + 3.5, HZ); s.heaps = []; paws(s, 0); fish(s, b, 2); takes(ties, s, b, now); looks(ties, s, now) }
  const eats = (left: number, on = 0) => { paws(s, left); ground(s, on); return ties.fed(s, 'fish', 16, 20, now)?.id }
  taken(); assert.equal(eats(0), b.id)
  assert.equal(eats(0), undefined, 'he had none left, so this one is from somebody else')
  taken(); ground(s, 1); looks(ties, s, now); assert.equal(eats(1), undefined, 'a fish lies beside him, and he did not lay it there')
  taken(); assert.equal(eats(1), undefined, 'one came and he ate one, and nobody saw which')
  taken(); paws(s, 0); looks(ties, s, now); ground(s, 1); looks(ties, s, now); assert.equal(eats(0), undefined, 'his own went away, and a new one came')
  now += HOUR; s.heaps = []; to(s, ...AWAY); ground(s, 2); ties.took(s, 'fish', now); assert.equal(eats(0, 1), undefined, 'it lay on the ground, and is not from the nearest place')
  taken(); s.activity = { kind: 'try', act: 'burn', start: now, until: now + HOUR, then: { event: '' } } as never; paws(s, 0); looks(ties, s, now); s.activity = { kind: 'idle' }; paws(s, 1, 'cooked fish'); looks(ties, s, now); paws(s, 0); assert.equal(ties.fed(s, 'cooked fish', 20, 20, now)?.id, b.id, 'over the fire it stays the same fish')
  const other = trapAt(w, -6, 6); taken(); fish(s, other, 1); ties.took(s, 'fish', now, { of: other, caught: true }); paws(s, 2); looks(ties, s, now); assert.equal(eats(1), undefined, 'of two traps nobody can say which')
})

test('over random days the place that he is told is always the one that the food came from', t => {
  const { w, s, ties } = life(t), a = trapAt(w), b = trapAt(w, 14, 0); let seed = 3, now = MORNING, sure = 0, not = 0
  const dice = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n }
  let mine: string[] = [], lies: string[] = [] // where each fish in his paws and on the ground is truly from
  const show = () => { paws(s, mine.length); ground(s, lies.length) }
  to(s, HX + 7, HZ); s.heaps = []
  for (let i = 0; i < 6000; i++) {
    now += 7 * MINUTE; const what = dice(12)
    if (what < 3) { const trap = dice(2) ? a : b; fish(s, trap, 1); ties.took(s, 'fish', now, { of: trap, caught: true }); fish(s, trap, 0); mine.push(trap.id) }
    else if (what === 3 && !dice(4)) lies.push('gift')
    else if (what === 4) mine.pop() // it went bad
    else if (what === 5 && mine.length) lies.push(mine.pop()!)
    else if (what > 5 && mine.length + lies.length) {
      const from = [mine, lies].filter(o => o.length)[dice(2)] ?? (mine.length ? mine : lies), one = from.splice(dice(from.length), 1)[0]!; show()
      const is = ties.fed(s, 'fish', 16, 40, now)?.id; if (is) { sure++; assert.equal(is, one, `${i}`) } else not++
    }
    show(); if (dice(3)) looks(ties, s, now)
  }
  t.diagnostic(`${sure} meals with a place, ${not} without`); assert(sure > 300)
})

test('from the land it is the place beside him, when that food grows there; a store that kept it counts too', t => {
  const { w, s, ties, now } = life(t), place = NATURE.map(p => ({ p, src: sourcesNear(p.stand, 6).find(o => ['roots', 'berries', 'herbs', 'nuts'].includes(o.what) && Object.values(s.seen.places).filter(k => Math.min(...[k.spot, k.stand].map(q => Math.hypot(q[0] - o.at[0], q[1] - o.at[1]))) < 9).length === 1) })).find(o => o.src)!
  assert(place, 'a place with food'); const what = place.src!.what; to(s, ...place.src!.at); ties.took(s, what, now); paws(s, 0); assert.equal(ties.byId(ties.fed(s, what, 7, 40, now)!.id)?.name, place.p.name)
  const b = trapAt(w), box = thing(w, 'box', { x: HX + 6, z: HZ, turn: 0 }), put = (n: number) => { s.heaps = n ? [{ id: 'h9', x: box.x, z: box.z, in: box.id, has: { fish: { n, old: 0, wet: 0 } } }] : [] }
  to(s, HX + 3.5, HZ); fish(s, b, 2); takes(ties, s, b, now); looks(ties, s, now); paws(s, 0); put(1); looks(ties, s, now + HOUR); ties.took(s, 'fish', now + 9 * HOUR, { of: box }); put(0); assert.equal(ties.fed(s, 'fish', 16, 20, now + 9 * HOUR)?.id, b.id); assert.equal(ties.byId(box.id)?.gave.keeps?.n, 1); assert(!ties.byId(box.id)?.gave.food)
})

test('the weather, the fire and the bed make ties, and only when they do something for him', t => {
  const { w, s, ties } = life(t), h = shelter(w), round: Round = { air: 4, rain: 0, wind: 0, fire: 0, roof: 1, walls: 0.7, bed: 0, asleep: false, still: true, dirty: false, tired: false }
  let now = MORNING; while (rainAt(now, s) < 0.3) now += HOUR
  to(s, h.x, h.z); ties.sheltered(s, { ...round, air: 20 }, 2, now); assert.equal(ties.byId(h.id)?.gave.dry?.n, 1); assert.equal(ties.byId(h.id)?.gave.warm, undefined)
  ties.sheltered(s, round, 2, now + HOUR); assert(ties.byId(h.id)?.gave.warm); assert.equal(ties.byId(h.id)?.gave.dry?.n, 1, 'one rain')
  s.fires = [{ id: 'f9', x: h.x + 1, z: h.z, until: now + 9 * HOUR }]; ties.sheltered(s, { ...round, air: 15, fire: 1 }, 1, now); assert.equal(ties.byId('f9'), undefined, 'it was warm without it')
  ties.sheltered(s, { ...round, air: -5, fire: 1 }, 1, now); assert.equal(ties.byId('f9')?.gave.warm?.n, 1); const all = ties.all; s.waits = { why: 'off', since: now }; ties.sheltered(s, round, 5, now); assert.equal(ties.all, all)
})

test('water: the place where he drank', t => {
  const { s, ties, now } = life(t), p = NATURE.find(p => ['lake', 'pool', 'stream', 'river'].includes(p.name))!
  to(s, ...p.stand); ties.drank(s, now); assert(ties.all[0]?.gave.water); assert.equal(ties.all[0]!.look, ''); to(s, ...AWAY); assert.equal(looks(ties, s, now + 9 * DAY), undefined, 'a stream stays as it is')
})

test('his words name a thing, each word only one, and a thing without a tie gets one', t => {
  const { w, s, ties, now } = life(t), b = trapAt(w), bed = thing(w, 'bed', { x: HX + 8, z: HZ, turn: 0 }), garden = thing(w, 'garden bed', { x: HX + 14, z: HZ, turn: 0 }), names = (t: string) => ties.named(s, t, now).map(o => o.id)
  to(s, ...AWAY); assert.deepEqual(names('Look into the fish trap each morning'), [b.id]); assert.equal(ties.byId(b.id)?.worth, NAMED); assert(ties.byId(b.id)?.guess); assert.deepEqual(names('Mend the trap'), [b.id]); assert.deepEqual(names('Water the garden bed'), [garden.id]); assert.deepEqual(names('Sleep in my bed'), [bed.id]); assert.deepEqual(names('Catch a fish in the lake'), [])
  assert.equal(ties.byName(s, 'my fish trap')?.id, b.id); assert.equal(ties.byName(s, 'trap')?.id, b.id); assert.equal(ties.byName(s, 'boat'), undefined)
  for (let i = 0; i < 20; i++) ties.made(s, thing(w, 'table', { x: HX + i, z: HZ + 20, turn: 0 }), now + i); assert.equal(ties.all.length, MOST_TIES); assert(ties.byId(b.id), 'the ones of the least worth go')
})

test('after a start of the program he keeps what he saw, also when the start itself adds to what happened; only another program makes it unsure', t => {
  const { w, s, dir, ties, now } = life(t), b = trapAt(w); ties.made(s, b, now - 2 * HOUR); goes(ties, s, b, now); ties.sheltered(s, { fire: 0 } as Round, 0, now + HOUR); to(s, ...AWAY); save(join(dir, 'other.json'), {})
  t.mock.timers.setTime(now + 13 * HOUR); s.events = [{ at: now + HOUR / 2, text: 'Ate fish' }, { at: now + 7 * HOUR, text: 'Bo said: "Ate fish"' }, { at: now + 13 * HOUR, text: 'Woke up' }, { at: now + 13 * HOUR + 5, text: 'Walked to the lake' }]
  assert.match(looks(new Ties(dir, w.now()), s, now + 13 * HOUR + 10)!, /You last looked into it early in the morning/)
  s.events = [{ at: now + 6 * HOUR, text: 'Walked to the fish trap' }]; const other = new Ties(dir, w.now()); assert.equal(looks(other, s, now + 13 * HOUR), undefined); assert(other.byId(b.id)?.guess); assert.equal(other.byId(b.id)?.runs.length, 0)
  assert.equal(looks(other, s, now + 26 * HOUR), 'You do not know how it stands with your fish trap.'); assert.equal(JSON.parse(readFileSync(join(dir, 'ties.json'), 'utf8')).v, 1)
})

test('a life from before: what nobody wrote down is not told as a fact', t => {
  const { w, s, ties, now } = life(t), a = trapAt(w), b = trapAt(w, 9, 9), c = trapAt(w, -9, 9), h = house(w); b.name = 'Lake Trap'; c.name = 'old trap'; to(s, ...AWAY)
  ties.before(s, { [a.id]: { at: now - DAY }, [b.id]: { at: now - DAY, is: 'made' }, [c.id]: { at: now - HOUR, is: 'unknown' } }, now); assert(ties.byId(h.id)); assert(ties.all.length <= MOST_TIES)
  assert.match(unsureSays(ties.byId(a.id)!, s, now), /You last looked into it yesterday, early in the morning/); assert.match(unsureSays(ties.byId(b.id)!, s, now), /^You made Lake Trap yesterday/); assert.equal(unsureSays(ties.byId(c.id)!, s, now), 'You do not know how it stands with your old trap.')
  for (const o of ties.forNight(s, now)) fair(o); assert.doesNotMatch(nightSays(ties.byId(h.id)!, now), /made|last/); const all = ties.all; ties.before(s, {}, now); assert.equal(ties.all, all, 'only once')
  // He sees them again: then he knows how they stand, and still not when he made them.
  for (const o of [a, h, c]) { to(s, o.x + 0.5, o.z); looks(ties, s, now + HOUR); assert(!ties.byId(o.id)!.guess); assert.doesNotMatch(nightSays(ties.byId(o.id)!, now + HOUR), /You made/) }
  assert.match(nightSays(ties.byId(b.id)!, now), /You made it yesterday/)
})

test('a life from before: how often he went there and ate from it is only said when each time was counted', t => {
  const { w, s, ties, now } = life(t), a = trapAt(w); a.at = now - 4 * DAY; to(s, ...AWAY); ties.before(s, {}, now)
  const eats = (b: Built, at: number) => { fish(s, b, 1); goes(ties, s, b, at); takes(ties, s, b, at); paws(s, 0); ties.fed(s, 'fish', 16, 30, at); to(s, ...AWAY); ties.walked(s, at + HOUR, 20) }
  eats(a, now + HOUR); eats(a, now + 5 * HOUR); assert.equal(ties.byId(a.id)!.runs.length, 2)
  const first = nightSays(ties.byId(a.id)!, now + 12 * HOUR); assert.match(first, /You ate what came from there\. .*last looked/); assert.doesNotMatch(first, /times?\b/)
  for (const h of [25, 29, 49, 53]) eats(a, now + h * HOUR)
  assert.match(fair(nightSays(ties.byId(a.id)!, now + 60 * HOUR)), /You ate what came from there\. .*You went there six times in the last days/); assert.match(runFacts(ties.byId(a.id)!, s, now + 60 * HOUR).join(' '), /six times/i)
  // What he makes from now on is counted from its first day.
  const b = trapAt(w, 12); b.at = now + 61 * HOUR; ties.made(s, b, b.at); eats(b, now + 73 * HOUR); assert.match(nightSays(ties.byId(b.id)!, now + 84 * HOUR), /You ate one time what came from there/)
})

test('of more visits than are kept only those days count of which each one is there', () => {
  const at = (h: number) => MORNING + h * HOUR, all = (each: number) => Array.from({ length: 12 }, (_, i) => run(at(-i * each), 1)).reverse(), gave = { food: { at: MORNING, n: 30 } }
  assert.doesNotMatch(nightSays(tie({ runs: all(2), gave }), at(1)), /You went/); assert.deepEqual(runFacts(tie({ runs: all(2), gave }), undefined, at(1)), [])
  assert.match(nightSays(tie({ runs: all(6), gave }), at(1)), /You went there twelve times in the last days/)
})

test('what he made while another program ran is his too, and what has gone for want of room does not come back at each start', t => {
  const { w, s, ties, dir, now } = life(t), a = trapAt(w); to(s, ...AWAY); ties.made(s, a, now); save(join(dir, 'other.json'), {}); const start = (at: number) => { const o = new Ties(dir, at); o.before(s, {}, at); save(join(dir, 'other.json'), {}); return o }
  const b = thing(w, 'drying rack', { x: HX + 12, z: HZ, turn: 0 }); assert.equal(start(now + 10 * MINUTE).byId(b.id), undefined, 'nothing says that another program ran')
  s.events = [{ at: now + 5 * HOUR, text: 'Built a drying rack' }]; const o = start(now + 6 * HOUR), it = o.byId(b.id)!; assert(it.guess && it.old && it.made); assert(o.byId(a.id)); assert.doesNotMatch(nightSays(it, now + 6 * HOUR), /You made/); assert.equal(unsureSays(it, s, now + DAY), 'You do not know how it stands with your drying rack.')
  o.ended(b.id); save(join(dir, 'other.json'), {}); assert.equal(start(now + 6 * HOUR + MINUTE).byId(b.id), undefined)
})

test('to stand beside a thing or to sleep in it is no act on it, and to put something into it is one', t => {
  const { w, s, ties, now } = life(t), b = thing(w, 'bed', { x: HX + 3, z: HZ, turn: 0 }), c = thing(w, 'box', { x: HX + 12, z: HZ, turn: 0 }), told: string[] = []; ties.made(s, b, now); ties.made(s, c, now); ties.onTended((o, how) => told.push(`${o.name} ${how}`))
  to(s, ...AWAY); ties.walked(s, now, 20); goes(ties, s, b, now + HOUR); s.activity = { kind: 'sleep', start: now + HOUR, until: now + 9 * HOUR, bed: true, on: b.id } as State['activity']; ties.sheltered(s, { fire: 0 } as Round, 1, now + 2 * HOUR); assert.deepEqual(told.filter(x => /seen|used/.test(x)), [])
  s.activity = { kind: 'idle' }; goes(ties, s, c, now + 12 * HOUR); ties.did({ name: 'put_down', input: { what: 'nuts', on: 'box' } }, true, now + 12 * HOUR + MINUTE, s); assert.equal(told.at(-1), 'box used'); ties.did({ name: 'put_down', input: { what: 'nuts' } }, true, now + 12 * HOUR + 2 * MINUTE, s); assert.equal(told.filter(x => x === 'box used').length, 1)
})

test('a mend is a look, and so is a stand beside it in the dark', t => {
  const { w, s, ties, now } = life(t), b = trapAt(w); ties.made(s, b, now - DAY); to(s, ...AWAY); ties.sees(s, now, b); assert.equal(looks(ties, s, now + 9 * HOUR), undefined); assert.equal(ties.byId(b.id)?.seen, now)
  const night = now + 19 * HOUR; assert(hourOf(night) < 2); to(s, b.x + 2, b.z); looks(ties, s, night); assert.equal(ties.byId(b.id)?.seen, night)
  const part = shelter(w).parts[1]!; ties.made(s, part, now); ties.sees(s, night, part); assert.equal(ties.byId(part.site!)?.seen, night)
})

test('a thing that is gone: one word when he is there, none about what he took apart himself', t => {
  const { w, s, ties, now } = life(t), a = trapAt(w), b = thing(w, 'table', { x: HX + 12, z: HZ, turn: 0 }), told: string[] = []; ties.made(s, a, now); ties.made(s, b, now); ties.onTended((o, how) => told.push(`${o.name} ${how}`))
  s.built = []; to(s, ...AWAY); assert.match(looks(ties, s, now + 13 * HOUR)!, /^You made your/, 'from far away he cannot know'); to(s, a.x + 1, a.z); assert.equal(looks(ties, s, now + 14 * HOUR), 'You do not find your fish trap where it was before.'); assert.deepEqual(told, ['fish trap gone']); assert.equal(ties.byId(a.id), undefined)
  ties.ended(b.id); to(s, b.x, b.z); assert.equal(looks(ties, s, now + 15 * HOUR), undefined); assert.deepEqual(told, ['fish trap gone', 'table gone'])
})

test('it does not nag: once in a day, more often when a need presses, seldom after six times', t => {
  const heard = (step: 0 | 2, days = 10) => { const { w, s, ties, now } = life(t), b = trapAt(w); ties.named(s, 'fish trap', now); to(s, b.x, b.z); looks(ties, s, now); to(s, ...AWAY); let n = 0; for (let h = 0; h < 24 * days; h++) { const at = now + h * HOUR, hour = hourOf(at); if (hour < 5.5 || hour > 21) continue; ties.named(s, 'fish trap', at); ties.looks(s, at); if (ties.says(s, at, step ? { key: 'food', step, pulse: h } : undefined)) n++; ties.told() } t.mock.timers.reset(); return n }
  const calm = heard(0), pressed = heard(2); assert(calm >= 5 && calm <= 9, `${calm}`); assert(pressed >= 5 && pressed <= 12, `${pressed}`)
  const { w, s, ties, now } = life(t), b = trapAt(w), c = thing(w, 'table', { x: HX + 12, z: HZ, turn: 0 }); ties.made(s, b, now); ties.named(s, 'table', now); fish(s, b, 1); to(s, b.x, b.z); takes(ties, s, b, now); paws(s, 0); ties.fed(s, 'fish', 16, 10, now); to(s, ...AWAY); void c
  let n = 0; for (let p = 0; p < 6; p++) { const at = now + 15 * HOUR + p * 20 * MINUTE; ties.looks(s, at); const says = ties.says(s, at, { key: 'food', step: 4, pulse: p }); if (says && /fish trap/.test(says)) n++; ties.told() } assert.equal(n, 3, 'each second pulse')
})

const run = (at: number, got: number, way = 20, found: Run['found'] = 'same'): Run => ({ at, way, took: 3, got, found })
test('facts about his way with it are true for his runs, and come after some of them', t => {
  const days = (all: number[], way = 20) => all.map((got, i) => run(MORNING - (all.length - 1 - i) * DAY, got, way)), gave = { food: { at: MORNING, n: 3 } }, now = MORNING + 12 * HOUR
  assert.deepEqual(runFacts(tie({ runs: days([1, 0, 1, 0]), gave }), undefined, now), [])
  const n = (all: string[]) => all.map(fair).join(' '), five = n(runFacts(tie({ runs: days([12, 0, 12, 0, 12], 90), gave }), undefined, now)); assert.match(five, /five mornings/); assert.match(five, /three times/); assert.match(five, /two times/); assert.match(five, /long|far/)
  assert.doesNotMatch(n(runFacts(tie({ runs: days([0, 0, 0, 0, 0]) }), undefined, now)), /food/, 'a thing that never fed him is not empty')
  assert.match(n(runFacts(tie({ runs: days([0, 0, 0, 0, 0]), gave }), undefined, now)), /no food|None|without food/); assert.match(n(runFacts(tie({ runs: [...days([1, 1, 1, 1, 1]), run(now - HOUR, 1, 20, 'bad')], gave }), undefined, now)), /six times.*[Oo]ne time/)
  const { w, s, ties } = life(t), b = trapAt(w); ties.made(s, b, MORNING - 6 * DAY); for (let d = 5; d >= 0; d--) { fish(s, b, 1); goes(ties, s, b, MORNING - d * DAY, 90); takes(ties, s, b, MORNING - d * DAY); looks(ties, s, MORNING - d * DAY); paws(s, 0); ties.fed(s, 'fish', 16, 30, MORNING - d * DAY); to(s, ...AWAY); ties.walked(s, MORNING - d * DAY + HOUR, 90) }
  const asked = ties.asks(s, now)!; assert.equal(asked.id, b.id); fair(asked.says); assert.match(asked.says, /six/); assert.deepEqual(ties.asks(s, now), asked); ties.asked(b.id, now); assert.equal(ties.asks(s, now + DAY), undefined); assert(ties.facts(s, now).length); assert(FACTS_AGAIN > DAY); for (const o of ties.forNight(s, now)) fair(o)
})

test('before and after a change: he hears once that the way is shorter, and if it feeds him as often', () => {
  let t: Tie = tie({ gave: { food: { at: MORNING, n: 3 } } }); const goes = (n: number, way: number, got: (i: number) => number) => { for (let i = 0; i < n; i++) t = compared({ ...t, runs: [...t.runs, run(MORNING + t.runs.length * DAY, got(i), way)] }, MORNING + t.runs.length * DAY) }
  goes(5, 80, () => 16); assert(!t.before); goes(3, 20, i => i % 2); assert.equal(t.before!.way, 80); assert.equal(changeSays(t), undefined, 'too early'); goes(3, 20, () => 0); assert.equal(fair(changeSays(t)!), 'The way to your fish trap was shorter the last times than before. You took food from there less often than before.')
  t = tie(); goes(8, 40, () => 1); assert.equal(t.before, undefined, 'no change, no word'); goes(3, 90, () => 1); assert(t.before); goes(5, 40, () => 1); assert.notEqual(changeSays(t), '', 'it is as before again, and then nothing is told')
})

test('one more trap is a change too, and a usual way is forgotten after two times that did not work', t => {
  const { w, s, ties, now } = life(t), a = trapAt(w); ties.made(s, a, now); for (let d = 1; d < 4; d++) { goes(ties, s, a, now + d * DAY); to(s, ...AWAY); ties.walked(s, now + d * DAY + HOUR, 20) }
  ties.made(s, trapAt(w, 14, 0), now + 4 * DAY); assert.equal(ties.byId(a.id)?.before?.by, 'more')
  ties.ran(a.id, false); assert.equal(ties.byId(a.id)?.broke, 1); ties.ran(a.id, true); assert.equal(ties.byId(a.id)?.broke, undefined); ties.ran(a.id, false); ties.ran(a.id, false); assert.equal(ties.byId(a.id)?.usual, undefined); assert.equal(ties.byId(a.id)?.broke, undefined)
})

test('the clock was wrong and goes back: no time of his lies in what is to come', t => {
  const { w, s, ties, now } = life(t), b = trapAt(w); ties.made(s, b, now); goes(ties, s, b, now + DAY); ties.wentBack(now, DAY); const o = ties.byId(b.id)!; for (const at of [o.seen, o.at, o.since, ...o.runs.map(r => r.at)]) assert(at <= now)
})

test('over random lives no sentence says something that he did not see', t => {
  const { w, s, now: start } = life(t); let seed = 7, heard = 0, gone = 0
  const dice = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n }
  for (let one = 0; one < 40; one++) {
    const dir = mkdtempSync(join(tmpdir(), 'ai-ties-')); t.after(() => rmSync(dir, { recursive: true, force: true }))
    s.built = []; s.heaps = []; s.fires = []; s.events = []; s.carry = {}; let now = start + dice(24) * HOUR, ties = new Ties(dir, now), spots: { x: number; z: number; id: string }[] = []
    /** What he truly knows: when he last saw each thing, and when he made it. */
    const seen = new Map<string, number>(), name = new Map<string, string>()
    const near = (id: string) => { const b = s.built.find(b => b.id === id); return !!b && Math.hypot(b.x - s.x, b.z - s.z) < 3 }
    const hidden = (o: State): State => { const c = structuredClone(o); c.built = c.built.filter(b => near(b.id) || dice(3)).map(b => (near(b.id) ? b : { ...b, wear: dice(9) / 10 })); c.heaps = [...c.heaps.filter(h => near(h.in ?? '')), ...c.built.filter(b => !near(b.id) && dice(2)).map(b => ({ id: `x${b.id}`, x: b.x, z: b.z, in: b.id, has: { [['fish', 'nuts', 'roots'][dice(3)]!]: { n: 1 + dice(3), old: dice(2) * 0.9, wet: 0 } } }))]; return c }
    for (const [i, what] of (['fish trap', 'box', 'drying rack', 'table'] as const).entries()) { const b = thing(w, what, { x: HX + i * 12, z: HZ, turn: 0 }); spots.push({ x: b.x, z: b.z, id: b.id }); to(s, b.x + 1, b.z); ties.made(s, b, now); seen.set(b.id, now); name.set(b.id, what) }
    for (let i = 0; i < 120; i++) {
      now += dice(5) * HOUR + dice(60) * MINUTE; const at = spots[dice(6)] ?? { x: AWAY[0], z: AWAY[1], id: '' }, b = s.built[dice(9)]
      if (b && !near(b.id)) dice(6) ? fish(s, b, dice(3), dice(2) * 0.9) : dice(3) || (s.built = s.built.filter(o => o !== b)) // what comes and goes without him
      if (!dice(8)) { save(join(dir, 'other.json'), {}); ties = new Ties(dir, now) }
      if (dice(2)) { to(s, at.x + 1, at.z); ties.walked(s, now, 12) }
      ties.named(s, dice(2) ? 'the fish trap and the box' : 'the drying rack and the table', now); for (const o of ties.all) if (!name.has(o.id)) name.set(o.id, o.name)
      let ended = ''; const hurts = dice(3) ? undefined : { key: 'food' as const, step: 4 as const, pulse: i }; ties.looks(s, now); const says = ties.says(s, now, hurts)
      // The same life, with other things in his traps and stores where he is not: he hears the same words.
      const other = hidden(s); ties.looks(other, now); assert.equal(ties.says(other, now, hurts), says); ties.looks(s, now); assert.equal(ties.says(s, now, hurts), says)
      for (const p of spots) if (near(p.id)) seen.set(p.id, now)
      if (says) {
        heard++; fair(says); assert.doesNotMatch(says, /\b(roots|nuts|empty|is in it)\b|\bfish\b(?! trap)/)
        const of = spots.find(p => says.includes(name.get(p.id)!))!; assert(of, says)
        if (/is not where|do not find|not at the old spot/.test(says)) { gone++; ended = of.id; assert(!s.built.some(o => o.id === of.id) && Math.hypot(s.x - of.x, s.z - of.z) < 5, says) }
        else { assert(!near(of.id), says); if (/last|not since|made/.test(says)) assert(says.includes(whenWords(seen.get(of.id)!, now)) || says.includes(`${whenWords(seen.get(of.id)!, now)[0]!.toUpperCase()}${whenWords(seen.get(of.id)!, now).slice(1)}`), `${says} / ${whenWords(seen.get(of.id)!, now)}`) }
      }
      if (dice(5)) { ties.told(); spots = spots.filter(p => p.id !== ended) } else for (const p of spots) if (near(p.id)) { ties.sees(s, now, { id: p.id }) } // the thought came to nothing, but he looked at it
      for (const f of ties.facts(s, now)) fair(f); for (const f of ties.forNight(s, now)) { fair(f); assert.doesNotMatch(f, /\b(roots|nuts)\b/) }
    }
  }
  t.diagnostic(`${heard} lines, ${gone} of them about a thing that was gone`); assert(heard > 200 && gone > 10); assert(LEAST_WORTH < MADE); assert.equal(keyOf(s, 'b0', start), undefined)
})
