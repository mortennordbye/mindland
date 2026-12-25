/** Death, fear and age: he dies only from his own life, never from ours, and it is final. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { Purse } from '../src/server/cost.ts'
import { ageWords, KNOWS, NO_STRENGTH, tells } from '../src/server/death.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { byAge, inDanger } from '../src/server/metrics.ts'
import { Mind } from '../src/server/mind.ts'
import { deathOf, heal, keep, list, prepare, read, setDeath } from '../src/server/revisions.ts'
import { openWindow, outside } from '../src/server/window.ts'
import { World } from '../src/server/world.ts'
import { graveOf, mostHealth, oldness, spanOf, stepOf, yearsOf } from '../src/shared/age.ts'
import { DAY, HOUR, MINUTE } from '../src/shared/clock.ts'
import { rainAt, yearAt } from '../src/shared/seasons.ts'
import { live, needs, pace, type State } from '../src/shared/state.ts'
import { howHeIs } from '../src/web/life.ts'
import { Virtual } from '../tools/virtual.ts'
import { fire } from './home.ts'
import { lateSaves } from './late.ts'

const T0 = Date.UTC(2027, 0, 1) + 9 * HOUR, YEAR = 48 * DAY
const NEVER = /\b(should|must|need to|have to|try to|you could|it would help|simulation|game|system|server|user|prompt|token|percent|health)\b|\d/i
function life(t: TestContext, at = T0, dir = mkdtempSync(join(tmpdir(), 'ai-death-'))) {
  const clock = new Virtual(at), w = new World(dir, clock.now, clock)
  t.after(() => w.stop())
  /** Hour by hour. He is awake, and he does not sleep. each: what happens in each hour. */
  const go = async (hours: number, each = () => {}) => { for (let h = 0; h < hours && !w.state.died; h++) { w.state.woke = w.state.relieved = w.state.washed = clock.now(); each(); await clock.run(clock.now() + HOUR) } }
  return { dir, clock, w, go }
}
const usage = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null }
function mindOf(l: ReturnType<typeof life>, create: () => Promise<Anthropic.Message>, limit = 1) {
  const log = console.error; console.error = () => {}
  const purse = new Purse(l.dir, limit, l.clock.now), memory = new Memory(l.dir), journal = new Journal(l.dir)
  const mind = new Mind({ world: l.w, purse, memory, journal, client: { messages: { create } }, see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 120_000 })
  return { purse, memory, journal, mind, quiet: () => { console.error = log } }
}
const fine = async () => ({ content: [{ type: 'text', text: 'Hm.' }], stop_reason: 'end_turn', usage }) as unknown as Anthropic.Message
/** A dry winter midnight: the cold is the danger. */
const WINTER = (() => { let t = T0; while (yearAt(t, { born: T0 }).warm > -7 || rainAt(t, { born: T0 }) > 0) t += DAY / 4; return t })()

test('by hunger: weak, in danger, dying, dead, each step for hours, with words that are facts, and at the end nothing more', async t => {
  const { w, dir, clock, go } = life(t), s = () => w.state, since: Record<string, number> = {}, said: string[] = []
  let deaths = 0; w.on('died', () => deaths++)
  await go(400, () => { Object.assign(s().body, { water: 90, warm: 80 }); since[stepOf(s())] ??= clock.now(); said.push(...tells(s(), clock.now()), howHeIs(s(), clock.now())) })
  assert.equal(s().died?.why, 'hunger'); assert.equal(deaths, 1)
  const d = s().died!.at, h = (a: number, b: number) => (b - a) / HOUR
  assert(h(since.weak!, since.danger!) > 10 && h(since.danger!, since.dying!) > 8 && h(since.dying!, d) > 12, JSON.stringify(since))
  assert(h(T0, d) > 5 * 24 && h(T0, d) < 9 * 24, `${h(T0, d) / 24} days`)
  for (const text of new Set(said)) assert.doesNotMatch(text, NEVER)
  assert(said.some(x => /afraid to die/.test(x)) && said.some(x => /You are dying/.test(x)))
  assert.deepEqual(s().events.map(e => e.text).filter(e => /danger|dead|Died/.test(e)), ['Was in danger from hunger', 'Was almost dead from hunger', 'Died of hunger'])
  assert.deepEqual(deathOf(dir), { at: d, why: 'hunger' })
  // He is quiet for ever, and the land goes on.
  const { x, z, body } = s()
  w.hear('are you there?', 'Ingrid'); await clock.run(d + 3 * DAY)
  assert.deepEqual([s().x, s().z, s().unheard, s().events.filter(e => e.at > d).length], [x, z, [], 0]); assert.deepEqual({ ...s().body, at: 0 }, { ...body, at: 0 })
  assert(graveOf(s(), clock.now()) && !graveOf(s(), d + HOUR)); assert.equal(deaths, 1)
  assert(s().wild.hog.until > d + 2 * DAY, 'the animals go on')
})

test('by cold: one winter night with nothing takes him, but it takes hours', async t => {
  const { w, clock } = life(t, WINTER)
  Object.assign(w.state, { born: T0, woke: WINTER }); w.state.body.warm = 40
  let danger = 0
  for (let i = 0; i < 72 * 6 && !w.state.died; i++) { w.state.born = T0; w.state.woke = clock.now(); Object.assign(w.state.body, { food: 80, water: 80, warm: Math.min(w.state.body.warm, 8) }); if (stepOf(w.state) === 'danger') danger ||= clock.now(); await clock.run(clock.now() + 10 * MINUTE) }
  assert.equal(w.state.died?.why, 'cold')
  const all = (w.state.died!.at - WINTER) / HOUR, last = (w.state.died!.at - danger) / HOUR
  assert(all > 14 && all < 36, `${all} hours`); assert(last > 6, `${last} hours from danger to death`)
})

test('until the end he can come back: water ends the dying, but it takes longer than the fall, and the fear goes', async t => {
  const { w, clock, go } = life(t), s = () => w.state, memory = mindOf({ w, clock, dir: w.making ? mkdtempSync(join(tmpdir(), 'ai-death-')) : '', go } as never, fine)
  t.after(memory.quiet)
  Object.assign(s().body, { water: 0, health: 25 })
  await go(100, () => { Object.assign(s().body, { food: 60, warm: 80, water: 0 }); if (s().body.fade > 0.85) throw 'stop' }).catch(e => assert.equal(e, 'stop'))
  assert.equal(stepOf(s()), 'dying'); assert(inDanger(s())); assert(s().body.fear > 80, String(s().body.fear))
  const fell = clock.now() - T0, at = clock.now()
  // A dying body goes only some steps, and cannot build.
  w.state.x = 5; w.state.z = -8
  assert.match(w.walkTo('mountain hut'), /know/); assert.match(w.walk(0, 20), /Then your legs gave way/)
  await clock.run(clock.now() + 10 * MINUTE)
  w.state.carry = { stick: { n: 4, old: 0, wet: 0 } }; assert.equal(w.making.tries.attempt({ action: 'lean', things: ['sticks'] }), NO_STRENGTH)
  const good = () => Object.assign(s().body, { food: 90, warm: 90, water: 100 })
  good(); assert.match(tells(s(), clock.now()).join(' '), /You were almost dead/)
  await go(200, () => { good(); if (stepOf(s()) === 'well') throw 'stop' }).catch(e => assert.equal(e, 'stop'))
  assert.equal(s().died, null); assert(clock.now() - at > 1.5 * fell, 'slower than the fall'); assert(s().body.fear < 25, String(s().body.fear))
  assert(s().events.some(e => /^Was alive and out of danger/.test(e.text))); assert.equal(s().brink, 0)
  // It stays with him, and comes back when he is afraid.
  const m = memory.memory.moments.find(m => /^Was almost dead from thirst/.test(m.text))!
  assert(m.deep && memory.memory.strength(m, clock.now() + 40 * DAY) > 0.55)
})

test('a new danger wakes him, so that he can save himself', async t => {
  const { w, clock } = life(t)
  Object.assign(w.state.body, { water: 0, health: 24, warm: 90 }); w.state.woke = clock.now() - 14 * HOUR
  w.sleep(); const until = (w.state.activity as { until: number }).until
  for (let i = 0; i < 60 && w.state.activity.kind === 'sleep'; i++) { w.state.body.water = 0; await clock.run(clock.now() + 5 * MINUTE) }
  assert(clock.now() < until - HOUR, 'he woke before the end'); assert.match(w.describe(), /Your body woke you\./)
})

test('never from our technology: no money, no contact, faults, and a computer that was off for a week', async t => {
  const near = { food: 0, water: 0, warm: 3, health: 1, fade: 0.97 }
  for (const [how, limit] of [[async () => { throw Object.assign(new Error('529'), { status: 529 }) }, 1], [async () => { throw new Error('strange') }, 1], [fine, 0]] as const) {
    const l = life(t), m = mindOf(l, how)
    Object.assign(l.w.state.body, near); if (!limit) Object.defineProperty(m.purse, 'empty', { get: () => true }) // the money of each day is used up
    l.w.pauses = true
    void m.mind.live(); await l.clock.run(T0 + 8 * DAY); m.quiet()
    assert.equal(l.w.state.died, null, String(how)); assert(l.w.state.body.fade < 1 && l.w.state.away > 6.5 * DAY, `${how} ${limit}: ${l.w.state.body.fade} ${l.w.state.away / DAY}`); l.w.stop()
  }
  const a = life(t); Object.assign(a.w.state.body, near); a.w.save(); a.w.stop()
  const b = life(t, T0 + 21 * DAY, a.dir)
  assert.equal(b.w.state.died, null); assert.equal(b.w.state.waits?.why, 'off')
  await b.clock.run(T0 + 30 * DAY); assert.equal(b.w.state.died, null); assert.equal(b.w.state.body.fade < 1, true)
  assert(b.w.state.away > 20 * DAY, 'and he got no older')
  // The moving body without a mind cannot die either.
  const c = life(t); c.w.mortal = false; Object.assign(c.w.state.body, near); await c.clock.run(T0 + 5 * DAY); assert.equal(c.w.state.died, null)
  // The same life dies when it is his own time.
  const d = life(t); Object.assign(d.w.state.body, near); await d.clock.run(T0 + 5 * DAY); assert(d.w.state.died)
})

test('after his death no thought, no dream and no cost, and a new start keeps him dead', async t => {
  const l = life(t); let asked = 0
  const m = mindOf(l, async () => { asked++; return fine() })
  t.after(m.quiet)
  void m.mind.live(); await l.clock.run(T0 + 10 * MINUTE); assert(asked > 0)
  Object.assign(l.w.state.body, { food: 0, water: 0, health: 1, fade: 0.99 }); await l.clock.run(T0 + 2 * HOUR)
  assert(l.w.state.died); const then = asked
  await m.mind.think(); await m.mind.dream(); await l.clock.run(T0 + 4 * DAY)
  assert.equal(asked, then)
  l.w.stop()
  keep(l.dir, 'death', Date.now())
  for (const crash of [false, true]) { // also when the world on the disk does not know it yet
    if (crash) { const s = JSON.parse(readFileSync(join(l.dir, 'world.json'), 'utf8')) as State; writeFileSync(join(l.dir, 'world.json'), JSON.stringify({ ...s, died: null, activity: { kind: 'idle' }, body: { ...s.body, at: T0 + 2 * HOUR, fade: 0.5 } })) }
    assert.equal(heal(l.dir), undefined)
    const again = life(t, T0 + 5 * DAY, l.dir), n = mindOf(again, async () => { asked++; return fine() })
    assert.match(again.w.state.died!.why, /thirst/); void n.mind.live(); again.w.cannotAct('money'); again.w.canAct(); await again.clock.run(T0 + 6 * DAY); n.quiet()
    assert.equal(asked, then); assert.equal(again.w.state.waits, null); again.w.stop()
  }
})

test('nobody can speak to a dead one, and the window says it plainly', async t => {
  const l = life(t)
  l.w.takeName('Bo'); Object.assign(l.w.state.body, { water: 0, health: 1, fade: 0.99 }); await l.clock.run(T0 + 2 * HOUR); assert(l.w.state.died)
  const v = { now: l.clock.now(), name: 'Bo', state: l.w.state, cost: null }
  assert.match(howHeIs(outside(v).state, v.now, 'Bo'), /^Bo died on day 1 at \d\d:\d\d, of thirst\. He lived 1 day\.$/)
  const dist = join(import.meta.dirname, '../dist')
  if (!existsSync(dist)) return
  const server = openWindow(l.w, () => v, () => undefined, dist).listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r)); t.after(() => { server.close(); server.closeAllConnections() })
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  for (const p of ['say', 'letter']) assert.equal((await fetch(`${url}/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: url }, body: '{"text":"hi"}' })).status, 410)
})

test('age: slowly, with words, slower steps and more sleep, and the end is seen long before', async t => {
  const s = { born: T0, away: 0 }, at = (y: number) => T0 + y * YEAR
  assert(spanOf(s) >= 76 && spanOf(s) <= 84); assert((spanOf(s) * YEAR) / (365 * 86_400_000) > 3.2 && (spanOf(s) * YEAR) / (365 * 86_400_000) < 3.8)
  assert.equal(mostHealth(s, at(40)), 100); assert.equal(oldness(s, at(40)), 0); assert(oldness(s, at(75)) > 0.9)
  const weeks = Array.from({ length: 90 }, (_, i) => mostHealth(s, at(i))); for (let i = 1; i < 90; i++) assert(weeks[i]! <= weeks[i - 1]!)
  assert.equal(mostHealth({ born: T0, away: 5 * YEAR }, at(81)), mostHealth(s, at(76)), 'time that he waited makes him no older')
  const words = [1, 30, 62, 72].map(y => ageWords({ ...s, body: {} } as unknown as State, at(y))); assert.equal(new Set(words).size, 4); for (const x of words) assert.doesNotMatch(x, NEVER)
  const old = (y: number) => { const l = life(t, at(y)); l.w.state.born = T0; return l }, young = old(30), grey = old(75)
  for (const l of [young, grey]) { l.w.state.woke = l.clock.now() - 12 * HOUR; l.w.walk(0, 5) }
  const speed = (l: typeof young) => pace(l.w.state.activity as never)
  assert(speed(grey) < 0.7 * speed(young)); assert(needs(grey.w.state, grey.clock.now()).sleep < needs(young.w.state, young.clock.now()).sleep - 5); assert(grey.w.making.tries.room < young.w.making.tries.room)
})

test('old age ends a life that has all it needs, after weeks of getting weaker', async t => {
  const end = T0 + spanOf({ born: T0 }) * YEAR, { w, clock } = life(t, end - 24 * DAY), s = () => w.state, seen: Record<string, number> = {}
  s().born = T0; lateSaves(w)
  while (!s().died && clock.now() < end + 10 * DAY) { s().woke = s().relieved = s().washed = clock.now(); Object.assign(s().body, { food: 90, water: 90, warm: 90 }); seen[stepOf(s())] ??= clock.now(); await clock.run(clock.now() + HOUR) }
  assert.equal(s().died?.why, 'old age'); assert(seen.dying! - seen.danger! > 6 * DAY); assert(s().died!.at - seen.weak! > 20 * DAY); assert(s().died!.at > end - DAY)
  fire(w, 1); assert(live(s(), clock.now() + DAY).body.food === s().body.food)
})

test('fear comes only from danger and goes away, and a normal night gives none', async t => {
  const { w, clock, go } = life(t), good = () => Object.assign(w.state.body, { food: 80, water: 80, warm: 80 })
  let most = 0; await go(48, () => { good(); most = Math.max(most, w.state.body.fear) }); assert(most < 25, String(most))
  assert.doesNotMatch(w.describe(), /afraid|uneasy/)
  await go(10, () => { good(); w.state.body.food = 0 }); assert(w.state.body.fear > 38); assert.match(w.describe(), /You are afraid\.|You feel afraid\./)
  let least = 99; await go(40, () => { good(); least = Math.min(least, w.state.body.fear) }); assert(least < 15, String(least)) // a storm in between frightens him for a while
  assert.doesNotMatch(KNOWS, /\b(should|must|need to)\b|\d/); assert(clock.now() > T0)
})

test('a new life begins only by hand, never while he lives, and the old one is kept', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-death-')), backup = mkdtempSync(join(tmpdir(), 'ai-death-')), run = () => { const r = spawnSync(process.execPath, [join(import.meta.dirname, '../tools/new-life.ts')], { env: { ...process.env, DATA_DIR: dir, BACKUP_DIR: backup }, encoding: 'utf8' }); return { code: r.status, says: r.stdout + r.stderr } }
  prepare(backup); // the second copy has its mark, as on the home server
  const w = new World(dir); w.takeName('Bo'); w.stop(); keep(dir, 'hours'); writeFileSync(join(dir, 'cost.json'), '{"spent":0.4}')
  const alive = run(); assert.equal(alive.code, 1); assert.match(alive.says, /He lives\. Nothing was changed\./); assert(existsSync(join(dir, 'world.json')))
  setDeath(dir, { at: Date.now(), why: 'cold' }); const r = run(); assert.equal(r.code, 0, r.says)
  const [old] = readdirSync(join(dir, 'archive')), kept = join(dir, 'archive', old!)
  assert.match(old!, /_Bo$/); assert.equal(deathOf(kept)!.why, 'cold'); assert(list(kept).length >= 2); assert('died.json' in read(kept, list(kept).at(-1)!.name).files)
  assert.deepEqual(readdirSync(dir).sort(), ['archive', 'cost.json'])
  assert.equal(heal(dir, Date.now(), backup), undefined); const next = new World(dir); next.stop()
  assert.equal(next.state.died, null); assert.equal(next.state.name, ''); rmSync(dir, { recursive: true })
})

test('many empty, refused or cut answers in a row: his body waits, and he does not die', async t => {
  for (const [stop_reason, content] of [['refusal', []], ['max_tokens', [{ type: 'text', text: 'Hm' }]], ['end_turn', []], ['end_turn', [{ type: 'thinking', thinking: 'Hm', signature: 's' }]]] as const) {
    const l = life(t), m = mindOf(l, async () => ({ content, stop_reason, usage }) as unknown as Anthropic.Message, 1000)
    Object.assign(l.w.state.body, { water: 0, health: 1, fade: 0.5 })
    void m.mind.live(); await l.clock.run(T0 + 3 * DAY); m.quiet()
    assert.equal(l.w.state.died, null, stop_reason); assert.equal(l.w.state.waits?.why, 'errors'); assert(l.w.state.body.fade < 0.6, `${stop_reason} ${l.w.state.body.fade}`); assert(m.mind.failed > 20); l.w.stop()
  }
})

test('time without a mind brings him no nearer to death and makes him no older, also over a restart', async t => {
  const a = life(t), s = () => a.w.state
  a.w.mortal = false; Object.assign(s().body, { food: 0, water: 0, warm: 3, health: 30, fade: 0, chill: 0.9 })
  const years = yearsOf(s(), T0)
  await a.clock.run(T0 + 9 * DAY)
  assert.equal(stepOf(s()), 'weak'); assert(s().body.health >= 30 && s().body.fade === 0 && !s().body.sick, JSON.stringify(s().body)); assert(Math.abs(yearsOf(s(), a.clock.now()) - years) < 0.001)
  // From a good day he only gets hungry, never in need.
  const c = life(t); c.w.mortal = false; await c.clock.run(T0 + 9 * DAY)
  const b = c.w.state.body; assert(b.health >= 90 && b.food >= 29 && b.water >= 29, JSON.stringify(b))
  // One who was dying is no nearer to it when his mind comes back, and has his own time to save himself.
  const d = life(t); d.w.mortal = false; Object.assign(d.w.state.body, { water: 0, health: 1, fade: 0.4 }); await d.clock.run(T0 + 5 * DAY); assert(d.w.state.body.fade <= 0.4); d.w.save(); d.w.stop()
  const on = life(t, d.clock.now() + MINUTE, d.dir); await on.clock.run(on.clock.now() + 3 * HOUR)
  assert.equal(on.w.state.died, null); assert(on.w.state.body.fade < 0.8)
})

test('he never sleeps or rests into death: his body wakes him, but not from a sleep that heals him', async t => {
  const start = (more: object) => { const l = life(t); Object.assign(l.w.state.body, { food: 60, warm: 90, water: 0, health: 1, fade: 0.05, ...more }); l.w.state.brink = 2; l.w.state.woke = T0 - 16 * HOUR; l.w.wild.stop(); return l } // an animal that comes near ends a rest too
  for (const fade of [0.05, 0.6, 0.93]) for (const how of ['sleep', 'rest'] as const) {
    const l = start({ fade, sick: T0 + 60 * HOUR, food: 0 }), { w, clock } = l
    if (how === 'sleep') w.sleep(); else w.rest(12 * 60)
    while (w.state.activity.kind === how && !w.state.died) await clock.run(clock.now() + 2 * MINUTE)
    assert.equal(w.state.died, null, `${how} ${fade}`); assert(clock.now() - T0 < 2 * HOUR, `${how} ${fade}`)
    assert.match(w.describe(), how === 'sleep' ? /Your body woke you\./ : /Your body did not let you rest any longer\./); assert(!w.state.events.some(e => /cold/.test(e.text)))
  }
  const good = start({ water: 100, food: 90 }), until = (good.w.sleep(), good.w.state.activity as { until: number }).until
  await good.clock.run(until - 10 * MINUTE); assert.equal(good.w.state.activity.kind, 'sleep')
})

test('a second fall is told again, and at the end he knows that he was almost dead', async t => {
  const { w, go } = life(t), s = () => w.state, many = (r: RegExp) => s().events.filter(e => r.test(e.text)).length, till = async (ok: () => boolean, water: number) => { await go(300, () => { Object.assign(s().body, { food: 90, warm: 90, water }); if (ok()) throw 'stop' }).catch(e => assert.equal(e, 'stop')); assert(ok()) }
  Object.assign(s().body, { health: 5 })
  await till(() => stepOf(s()) === 'dying', 0); await till(() => s().body.health > 12, 100); await till(() => stepOf(s()) === 'dying', 0)
  assert.equal(many(/^Was almost dead from thirst/), 2)
  await till(() => s().brink === 0, 100); assert.equal(many(/^Was alive and out of danger, after he was almost dead/), 1)
})

test('in the last weeks of a long life all that he and the window are told is true, he is not afraid for days, and age gets the blame', async t => {
  const end = T0 + spanOf({ born: T0 }) * YEAR, { w, clock } = life(t, end - 24 * DAY), s = () => w.state, said = new Set<string>(), seen = new Set<string>(); let afraid = 0
  s().born = T0; lateSaves(w); s().body.health = mostHealth(s(), clock.now())
  while (!s().died) {
    s().woke = s().relieved = s().washed = clock.now(); Object.assign(s().body, { food: 90, water: 90, warm: 90, hurt: 0.15 })
    await clock.run(clock.now() + HOUR)
    if (s().died) break
    for (const x of tells(s(), clock.now())) said.add(x)
    seen.add(howHeIs(s(), clock.now())); if (stepOf(s()) === 'danger') { assert(byAge(s(), clock.now())); if (s().body.fear >= 38) afraid++ }
  }
  assert.doesNotMatch([...said].join(' '), /comes back|not get worse|deeper than before/); assert.doesNotMatch([...seen].join(' '), /better|come back|comes back/); assert([...seen].some(x => /^He is dying\. He is very old/.test(x)), [...seen].join('|'))
  assert(afraid < 12, `${afraid} hours of fear`); assert(s().events.some(e => e.text === 'Was in danger from old age')); assert(!s().events.some(e => /wound/.test(e.text)))
  // A real thirst in that age is not hidden behind the age, and water still helps.
  const o = life(t, end - 14 * DAY); o.w.state.born = T0; Object.assign(o.w.state.body, { health: 10, water: 0 }); assert(!byAge(o.w.state, o.clock.now())); assert.match(howHeIs(o.w.state, o.clock.now()), /no water/)
  Object.assign(o.w.state.body, { food: 90, water: 90, warm: 90 }); assert.match(howHeIs(o.w.state, o.clock.now()), /gets better/)
})

test('when he dies in the look or while the answer is on its way, nothing more is asked and nobody has the thought', async t => {
  const end = { water: 0, health: 1, fade: 0.9999 }, thoughts = (m: ReturnType<typeof mindOf>) => m.journal.steps.filter(s => s.kind === 'thought' || s.kind === 'dream').length
  const a = life(t); let asked = 0
  const m = mindOf(a, async () => { asked++; return fine() }); t.after(m.quiet)
  a.w.stop(); Object.assign(a.w.state.body, { ...end, at: a.clock.now() - 5 * MINUTE }); await m.mind.think()
  assert(a.w.state.died); assert.equal(asked, 0); assert.equal(thoughts(m), 0)
  for (const what of ['think', 'dream'] as const) {
    const b = life(t), n = mindOf(b, async () => { Object.assign(b.w.state.body, end); await b.clock.run(b.clock.now() + HOUR); return { content: [{ type: 'text', text: what === 'think' ? 'Hm.' : '{"dream":"x","stays":["y"],"i_am":"z"}' }], stop_reason: 'end_turn', usage: { ...usage, output_tokens: 1000 } } as unknown as Anthropic.Message })
    if (what === 'dream') { b.w.state.woke = T0 - 16 * HOUR; b.w.sleep() }
    const kept = () => n.memory.moments.filter(x => x.kind === 'dream' || x.kind === 'night').length
    await n.mind[what](); for (let i = 0; i < 1000 && !n.purse.today; i++) await new Promise(r => setImmediate(r)) // a sleep begins its dream by itself
    await new Promise(r => setImmediate(r)); n.quiet()
    assert(b.w.state.died, `${what} ${JSON.stringify([b.w.state.body, b.w.state.activity, n.journal.steps, b.clock.now() - T0])}`); assert(n.purse.today > 0, 'it is paid'); assert.equal(thoughts(n), 0); assert.equal(kept(), 0); assert.equal(b.w.state.lastThought, null)
  }
})

test('a clock that goes back for a short time changes nothing for him, and one that stays there takes his times along', async t => {
  let off = 0
  const run = (from = T0) => { off = 0; const clock = new Virtual(from), w = new World(mkdtempSync(join(tmpdir(), 'ai-death-')), () => clock.now() + off, clock); w.pauses = true; w.wild.stop(); t.after(() => w.stop()); return { w, clock } }
  const hour = 3 * HOUR, times = (w: World) => ({ born: w.state.born, woke: w.state.woke, relieved: w.state.relieved, washed: w.state.washed, away: w.state.away, events: w.state.events.map(e => e.at) })
  const YEARS = 365 * 86_400_000
  for (const back of [10 * 60_000, hour, YEARS]) { // for us 10 minutes, an hour, a year
    const { w, clock } = run(); await clock.run(T0 + 9 * HOUR); w.changed('Something')
    const was = times(w), food = w.state.body.food
    off = -back; await clock.run(clock.now() + HOUR); w.changed('Later'); const later = clock.now(); off = 0; await clock.run(clock.now() + HOUR)
    const is = times(w), last = is.events.pop()!; assert.deepEqual(is, was, String(back)); assert(Math.abs(last - later) < 10 * MINUTE); assert.equal(w.state.waits, null); assert(w.state.body.food < food - 3, 'his time went on')
  }
  // It stays: his times go with it, and he is as old as before.
  const { w, clock } = run(); await clock.run(T0 + 9 * HOUR); const { woke } = w.state, years = yearsOf(w.state, w.now()); w.state.born = T0 - 10 * DAY
  const old = yearsOf(w.state, w.now()); assert(years < old)
  off = -5 * HOUR; await clock.run(clock.now() + 6 * HOUR)
  assert.equal(w.now(), clock.now() + off); assert(Math.abs(w.state.body.at - w.now()) < HOUR); assert(Math.abs(yearsOf(w.state, w.now()) - old - 6 / 24 / 48) < 0.001, `${yearsOf(w.state, w.now())} ${old} ${w.state.away / HOUR} ${(w.state.body.at - w.now()) / HOUR} ${w.state.waits?.why}`); assert(w.state.woke <= woke)
  // A year ahead for ten minutes: his life is not longer by a year.
  const y = run(); await y.clock.run(T0 + 2 * HOUR); y.w.state.born = T0 - 10 * DAY; const age = yearsOf(y.w.state, y.w.now())
  off = YEARS; await y.clock.run(y.clock.now() + HOUR / 2); off = 0; await y.clock.run(y.clock.now() + 5 * HOUR)
  assert.equal(y.w.now(), y.clock.now()); assert(Math.abs(yearsOf(y.w.state, y.w.now()) - age) < 0.01, `${yearsOf(y.w.state, y.w.now())} ${age}`); assert(y.w.state.away < 10 * HOUR, 'only the time that his body waited')
  const { food } = y.w.state.body; y.w.canAct(); await y.clock.run(y.clock.now() + 5 * HOUR); assert(y.w.state.body.food < food - 5)
})
