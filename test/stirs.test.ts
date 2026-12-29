/** What happens gets to him: his mood is how his needs stand, and a limited part from what really happened. */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { DAY, HOUR, hourOf, MINUTE } from '../src/shared/clock.ts'
import { growsIn, setGrow } from '../src/shared/grow.ts'
import { didFail, needs } from '../src/shared/state.ts'
import { words } from '../src/server/alike.ts'
import { comeBack, LOST } from '../src/server/angel.ts'
import { Memory, type Moment } from '../src/server/memory.ts'
import { weigh, type Know } from '../src/server/night.ts'
import { isFact } from '../src/server/said.ts'
import { left, meant, moodOf, MOST, whenWas, type Stir } from '../src/server/stirs.ts'
import type { Came } from '../src/server/interests.ts'
import { scenesOf } from '../src/server/scenes.ts'
import { outside } from '../src/server/window.ts'
import { World } from '../src/server/world.ts'
import type { View } from '../src/shared/state.ts'
import { reclines } from '../src/web/stance.ts'
import { doing } from '../src/web/words.ts'
import { Virtual } from '../tools/virtual.ts'

const ON = 'drive,matter,laws,needs,pace,sense,restless,voice', NOON = Date.UTC(2027, 5, 1) + 18 * HOUR
function life(t: TestContext, on = `${ON},stirs`, dir = mkdtempSync(join(tmpdir(), 'ai-stirs-')), at = NOON) {
  const fresh = !existsSync(join(dir, 'state.json'))
  setGrow(growsIn(on))
  const clock = new Virtual(at), w = new World(dir, clock.now, clock)
  t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  const s = () => w.state, p = () => w.grown.part('stirs') as unknown as { all: Stir[]; came(c: Came): number; tell: never }
  if (fresh) Object.assign(s(), { woke: at - 4 * HOUR, born: at - 10 * DAY, relieved: at, washed: at, ate: at, drank: at, activity: { kind: 'idle', start: at } })
  w.mortal = false
  const fed = (much = 75, company = 60) => { Object.assign(s().body, { food: much, water: much, warm: much, calm: much, health: 100, purpose: much, company, sick: 0, fear: 0, wet: 0 }); Object.assign(s(), { relieved: clock.now(), washed: clock.now(), fun: { at: clock.now(), level: much } }) }
  const go = async (hours: number) => { await clock.run(clock.now() + hours * HOUR) }
  const look = () => { const text = w.describe(true); w.told(); return text }
  return { w, clock, s, p, fed, go, look, dir }
}
const act = (name: string, input: Record<string, unknown>, result: string, news: string[] = []): Came => ({ name, input, result, news, failed: news.some(didFail) })
const FULL = act('pick_up', { thing: 'log' }, 'Your paws are full. You hold 1 stone. 1 log is too much on top of it.'), GOT = act('pick_up', { thing: 'log' }, 'You have 1 log now.', ['Picked up a log'])

test('small walks and known places no longer push his mood up', async t => {
  for (const [on, up] of [[ON, true], [`${ON},stirs`, false]] as const) {
    const l = life(t, on); l.fed(); l.s().mood = { at: l.clock.now(), level: needs(l.s(), l.clock.now()).happy }; l.w.changed()
    const was = l.s().mood.level
    for (let i = 0; i < 8; i++) { l.w.grown.drives!.enjoy(`other ${i}`, 1, l.clock.now()); (l.w as never as { making: { sat(on: string): void } }).making.sat('none'); l.w.pleases(1); l.w.cameTrue() }
    assert.equal(l.s().mood.level > was + 10, up, `${on}: ${was} to ${l.s().mood.level}`)
  }
})
test('the same thing in vain weighs more each time, and what works at last brings relief', async t => {
  const l = life(t); l.fed(); await l.go(1); l.fed()
  const start = l.s().mood.level, levels: number[] = [], lines: string[] = []
  for (let i = 0; i < 4; i++) { l.p().came(FULL); l.w.changed(); levels.push(l.s().mood.level); await l.go(0.05); l.fed(); lines.push(...l.look().split('\n').filter(o => /time that|At last/.test(o))) }
  const steps = [start, ...levels].map((v, i, all) => (i ? all[i - 1]! - v : 0)).slice(1)
  assert(steps.every(d => d > 0) && levels[3]! < start - 6, `${start}: ${levels}`)
  assert.deepEqual(lines, ['That was the second time that the log did not go into your paws.', 'That was the third time that the log did not go into your paws. Your jaw is tight.', 'That was the fourth time that the log did not go into your paws. Heat goes up into your ears.'])
  assert(lines.every(isFact)); assert.equal(l.p().all.length, 1, 'one cause, once')
  l.p().came(GOT); l.w.changed(); assert(l.s().mood.level > start); assert.match(l.look(), /^At last you got logs\. Your shoulders come down\.$/m)
})
test('a failure that comes from the world not understanding him is none of his', () => {
  setGrow(growsIn(ON))
  for (const c of [act('put_down', { what: 'marble', on: 'tray' }, 'You cannot put things on "tray".'), act('put_down', { what: 'roots' }, 'You have no roots in your paws. 3 roots are here beside you already.'), act('put_down', { what: 'roots', on: 'basket' }, 'The basket is too far away to reach.'), act('go_on', { thing: 'house' }, 'There is no "house" beside you.'), act('gather', { what: 'sticks' }, 'There are no loose sticks within reach. The sticks here are in the row of leaning sticks.'), act('gather', { what: 'herbs' }, 'There are no herbs within reach. You once laid 2 bunches of herbs down far away, behind you.'),
    act('try', { action: 'tie', things: ['1 pole'] }, 'It was not clear which thing you meant.', ['Tried to tie the pole. It did not work']), act('try', { action: 'tie', things: ['1 pole'] }, 'You have no poles in your paws or beside you.', ['Tried to tie the pole. It did not work']), act('try', { action: 'tie', things: ['spool'] }, 'The spool stays as it is, and nothing comes of it.', ['Tried to tie the spool. It did not work']), act('try', { action: 'dig', things: ['stick'] }, 'The sticks of the shelter stand as before, and they do not move.', ['Tried to dig the stick. It did not work']), act('sleep', {}, 'You lie still with closed eyes, but no sleep comes.')]) assert.equal(meant(c), undefined, c.result)
  for (const [c, bad] of [[FULL, 'the log did not go into your paws'], [act('try', { action: 'dig', things: ['digging stick'], on: 'bank' }, 'You open the ground a little and feel in it. There are no roots in it here.', ['Tried to dig for roots. It did not work']), 'the earth had no roots in it'], [act('try', { action: 'hit', things: ['2 stones'] }, 'A red point glows, and goes out again.', ['Tried to make a fire']), 'the fire did not come'], [act('put_down', { what: 'sticks', on: 'rack' }, 'It slides down from the rack. 3 sticks lie on the ground beside you now.'), 'what you laid on the rack did not stay there']] as const) { const m = meant(c); assert.equal(m?.bad, bad); assert.equal(m!.ok, false) }
  setGrow([])
})
test('a loss lasts for hours, comes back a few times as a fact, and is told once each time', async t => {
  const l = life(t, undefined, undefined, NOON - 4 * HOUR); l.fed(); await l.go(1); const before = l.s().mood.level
  l.w.changed('The cover of the shelter burned'); assert(l.s().mood.level < before - 12)
  let told: string[] = []
  for (let i = 0; i < 30; i++) { l.fed(75); await l.go(0.5); const now = l.look().split('\n').filter(o => /cover of your shelter/.test(o)); told.push(...now); if (i === 7) assert(l.s().mood.level < before - 4, 'after four hours it is still there') }
  assert(told.length >= 2 && told.length <= 3, told.join('|')); assert(told.every(isFact)); assert.match(told[0]!, /^(A while ago|This morning) the cover of your shelter burned\.$/)
})
test('something large of the day keeps him awake one time, and never one who needs his sleep or anything else', async t => {
  const night = (l: ReturnType<typeof life>) => { l.fed(); l.s().woke = l.clock.now() - 13 * HOUR }
  const evening = NOON + 2 * HOUR + ((19 - hourOf(NOON) + 24) % 24 - 2) * HOUR
  const l = life(t, undefined, undefined, evening); night(l); l.w.changed(); l.w.changed('The cover of the shelter burned')
  assert.match(l.w.sleep(true, true), /^You lie still with closed eyes, but no sleep comes\. A while ago the cover of your shelter burned\.$/); assert.equal((l.s().activity as { awake?: true }).awake, true)
  assert.equal(doing(l.s()), 'Lying awake'); assert.equal(reclines(l.s(), l.clock.now()), true)
  const v = { now: l.clock.now(), name: 'Test', state: l.s(), cost: null, page: null, ...l.w.next } as View, told = (o: View) => JSON.stringify(scenesOf([{ t: l.clock.now(), v: o }], [], l.clock.now() - HOUR, l.clock.now() + HOUR, []))
  assert.equal(v.next?.stirs?.why[0], 'The cover of your shelter burned.'); assert.deepEqual(outside(v).next?.stirs, { why: [] }, 'what he feels is only for the admin page')
  assert.match(told(v), /He lay awake for a while\. The cover of his shelter burned\./); assert.match(told(outside(v)), /He lay awake for a while\./); assert.doesNotMatch(told(outside(v)), /while\. The cover/)
  await l.go(0.6); assert.equal(l.s().activity.kind, 'idle'); assert.match(l.w.sleep(true, true), /^You slept/); assert.equal(l.s().activity.kind, 'sleep')
  for (const [why, how] of Object.entries({ tired: s => { s.woke = evening - 20 * HOUR }, hungry: s => { s.body.food = 20 }, thirsty: s => { s.body.water = 20 }, cold: s => { s.body.warm = 25 }, ill: s => { s.body.sick = evening + HOUR } } satisfies Record<string, (s: World['state']) => void> as Record<string, (s: World['state']) => void>)) {
    const o = life(t, undefined, undefined, evening); night(o); o.w.changed(); o.w.changed('The cover of the shelter burned'); how(o.s()); o.w.sleep(true, true); assert.equal(o.s().activity.kind, 'sleep', why)
  }
  const small = life(t, undefined, undefined, evening); night(small); small.w.changed(); small.w.changed('Made a rope'); small.w.sleep(true, true); assert.equal(small.s().activity.kind, 'sleep')
})
test('ten days of a bad life and of a good one: his mood moves in both, and stays neither at the floor nor at the top', async t => {
  const out: Record<string, number[]> = {}
  for (const bad of [true, false]) {
    const l = life(t), all: number[] = out[bad ? 'bad' : 'good'] = []
    for (let h = 0; h < 240; h++) {
      const of = hourOf(l.clock.now()), day = Math.floor(h / 24), meal = Math.floor(of) % (bad ? 9 : 5) === 0
      const b = l.s().body, now = l.clock.now()
      Object.assign(b, bad ? { food: meal ? 55 : Math.max(12, b.food - 6), water: meal ? 70 : Math.max(20, b.water - 5), warm: of < 7 ? 35 : 55, calm: 45, health: 70, company: 8, purpose: 35 } : { food: meal ? 95 : Math.max(55, b.food - 6), water: meal ? 95 : Math.max(60, b.water - 5), warm: 90, calm: 90, health: 100, company: 70, purpose: 85 })
      Object.assign(l.s(), { washed: now, woke: now - ((of + 18) % 24) * HOUR, fun: { at: now, level: bad ? 30 : 80 } }); if (meal) l.s().relieved = now
      if (bad) { if (Math.floor(of) % 3 === 1) l.p().came(FULL); if (Math.floor(of) === 10) l.w.changed(['The cover of the shelter burned', 'Saw that the marble is gone', 'A pot broke in the fire', 'Became ill from the fish'][day % 4]); if (Math.floor(of) === 15) l.w.changed('Ate roots') } else { if (Math.floor(of) === 11) l.w.changed(['Built the beams', 'Found out how to make an axe: stone, tied', 'Saw that the dog came to meet him', 'Read a letter'][day % 4]); if (Math.floor(of) === 16 && day % 3 === 1) l.p().came(FULL) }
      if (Math.floor(of) === 6) l.w.changed('Woke up')
      await l.go(1); all.push(l.s().mood.level)
    }
  }
  const at = (v: number[], p: number) => [...v].sort((a, b) => a - b)[Math.floor(p * (v.length - 1))]!, run = (v: number[], is: (n: number) => boolean) => v.reduce((o, n) => { const now = is(n) ? o.now + 1 : 0; return { now, most: Math.max(o.most, now) } }, { now: 0, most: 0 }).most
  for (const [k, v] of Object.entries(out)) t.diagnostic(`${k}: 10 % ${at(v, 0.1).toFixed(0)}, half ${at(v, 0.5).toFixed(0)}, 90 % ${at(v, 0.9).toFixed(0)}, lowest ${at(v, 0).toFixed(0)}, highest ${at(v, 1).toFixed(0)}, hours in a row under 30: ${run(v, n => n < 30)}, over 95: ${run(v, n => n > 95)}`)
  assert(at(out.bad!, 0.9) - at(out.bad!, 0.1) > 5 && at(out.good!, 0.9) - at(out.good!, 0.1) > 5, 'it moves in both'); assert(run(out.bad!, n => n < 30) < 24); assert.equal(run(out.good!, n => n > 95), 0); assert(at(out.good!, 0.1) > at(out.bad!, 0.9), 'and the good life is the better one')
})
test('what happened takes him never under the floor, and never to the top', () => {
  for (let b = 0; b <= 100; b += 5) for (const sum of [-200, -MOST, 0, MOST, 200]) { const m = moodOf(b, sum); assert(m >= Math.min(b, 30) && m <= 100 && (b > 95 || m < 100), `${b} ${sum} ${m}`) }
  assert.equal(left({ v: -20, at: 0, half: 4 }, 4 * HOUR), -10)
  assert.equal(whenWas(NOON - 2 * DAY - 6 * HOUR, NOON), 'Some days ago')
})
test('a friend who comes back lifts him, and nobody for days is a cause that ends with the first voice', async t => {
  const l = life(t); l.fed(75, 5); l.w.changed(); assert(l.p().all.some(o => o.key === 'alone' && o.v < 0))
  l.w.hear('hello', 'Ola'); assert(!l.p().all.some(o => o.key === 'alone')); const [first] = l.p().all; assert.match(first!.cause, /^Ola talked with you$/)
  for (let i = 0; i < 6; i++) { l.fed(); await l.go(6) }
  l.w.hear('I am here again', 'Ola'); assert(l.p().all.some(o => o.cause === 'Ola came back and talked with you' && o.v > first!.v))
})
test('one half of the roof is no finished roof, and the half that is whole has its name', async t => {
  const l = life(t); l.fed(); l.w.changed('Found out how to make a roof: from poles and reeds, tied'); await l.go(0.05); assert(!l.p().all.some(o => o.key.startsWith('made:roof')), JSON.stringify(l.p().all))
  l.w.changed('Built the left half of the roof'); await l.go(0.05); assert(l.p().all.some(o => /you finished the left half of the roof/.test(JSON.stringify(o))), JSON.stringify(l.p().all))
})
test('it is the second time only when it was the same failure', async t => {
  const l = life(t), says = async (...all: Came[]) => { const out: string[] = []; for (const c of all) { l.p().came(c); await l.go(0.05); l.fed(); out.push(...l.look().split('\n').filter(o => /time that|At last/.test(o))) } return out }
  l.fed(); l.w.changed()
  const none = act('gather', { what: 'logs' }, 'There are no logs within reach. The nearest that you have seen are far away, to your left.'), dig = (says_: string) => act('try', { action: 'dig', things: ['1 stick'] }, `You open the ground a little and feel in it. ${says_}`, ['Tried to dig the stick. It did not work'])
  assert.deepEqual(await says(none, FULL), []); assert.deepEqual(await says(dig('It is wet and cold, and nothing in it moves.'), dig('There are no roots in it here.')), [])
  assert.deepEqual(await says(FULL, dig('There are no roots in it here.')), ['That was the second time that the log did not go into your paws.', 'That was the second time that the earth had no roots in it.'])
  l.p().came(GOT); assert(!l.p().all.some(o => o.key.startsWith('vain:have:log')), 'all of it is over when he has it')
})
test('what the stuff itself did counts also when the answer then says what is missing, and a work that did not take it does not', () => {
  setGrow(growsIn(ON))
  const tie = (says: string) => meant(act('try', { action: 'tie', things: ['1 sharp stone', '1 stick'] }, says, ['Tried to tie the sharp stone and the stick. It did not work']))
  assert.equal(tie('The stone slides off the stick at the first blow. Nothing holds it there. There are no vines, rope or long grass in it. 1 stick broke. You still hold the sharp stone and stick.')?.ok, false)
  assert.equal(tie('The stones do not stay on the shelter. They slide down, and the shelter is as before.'), undefined); assert.equal(tie('There is no pole here to go through the two slices. They fall down.'), undefined)
  for (const on of ['beams on the posts', 'left half of the roof', 'posts']) assert.equal(meant(act('put_down', { what: '2 poles', on }, `It does not stay on the ${on}. 2 poles lie on the ground beside you now.`)), undefined, on)
  setGrow([])
})
test('a loss that is put right is over', async t => {
  const start = NOON - 4 * HOUR
  for (const [bad, good, other] of [['The cover of the shelter burned', 'Built the cover on the sticks', 'Built the bench'], ['Saw that the spoon is gone', 'Found the spoon again that the water took', 'Saw a fox run away with a spoon'], ['Saw that the spoon is gone', 'Picked up the spoon', 'Walked to the spoon'], ['Saw that the dog is gone', 'Saw that the dog came to meet him', 'Ola said: "I saw the dog"'], ['The hat fell to pieces', 'Mended the hat', 'Mended the cloak']] as const) {
    const l = life(t, undefined, undefined, start); l.fed(); await l.go(0.5); l.w.changed(bad); const is = () => l.p().all.filter(o => o.v < -9 && o.key !== 'stolen').length; assert.equal(is(), 1, bad)
    await l.go(1); l.w.changed(other); assert(is() >= 1, other); l.w.changed(good); assert.equal(is(), 0, good)
    for (let i = 0; i < 8; i++) { l.fed(); await l.go(1); assert.doesNotMatch(l.look(), /cover of your shelter burned|spoon was gone|not there any more|hat fell/, good) }
  }
})
test('who comes back from death knows nothing of his last day from this', () => {
  const at = NOON, one = (key: string, when: number): Stir => ({ key, cause: 'you were in danger from hunger', v: -20, at: when, half: 14, told: 0 })
  const dir = mkdtempSync(join(tmpdir(), 'ai-stirs-')); setGrow(growsIn(`${ON},stirs`)); const w = new World(dir, () => at); w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true })
  const f = comeBack({ 'world.json': { ...w.state, died: { at, why: 'hunger', grave: [0, 0] } }, 'stirs.json': { v: 1, stirs: [one('danger', at - HOUR), one('old', at - LOST - HOUR)], rows: { fire: { n: 2, at: at - HOUR } }, met: { Ola: at - HOUR, Bo: at - 2 * LOST }, eased: at - HOUR } }, at + 2 * HOUR, { at: [0, 0] })['stirs.json'] as { stirs: Stir[]; rows: object; met: object }
  assert.deepEqual([f.stirs.map(o => o.key), f.rows, f.met], [['old'], {}, { Bo: at - 2 * LOST }])
})
test('the night keeps a moment because it got to him, and not because he felt very good', t => {
  const l = life(t), m = new Memory(l.dir), base = { at: NOON, kind: 'happened' as const, place: '', feeling: 'very good', mood: 98, strength: 0.3, held: true as const }
  const plain = m.keep({ ...base, text: 'Looked at a grey stone', got: 0 }), hit = m.keep({ ...base, text: 'The cover of the shelter burned', got: 1 }); assert(hit.strength > plain.strength + 0.2); assert.equal(plain.strength, 0.3)
  const know = { words, wishes: [], names: [] } as unknown as Know, of = (o: Moment) => weigh(o, [], { ...know, words: x => words(x.text) } as Know)
  assert(!of(plain).why.some(o => /felt|got to him/.test(o))); assert(of(hit).why.includes('It got to him.')); assert(of(hit).weight > of(plain).weight + 0.2)
})
test('he goes on after a new start, a broken file is an empty one, and without the word all is as before', async t => {
  const l = life(t); l.fed(); await l.go(1); l.w.changed('The cover of the shelter burned'); const level = l.s().mood.level; l.w.save(); l.w.stop()
  const kept = JSON.parse(readFileSync(join(l.dir, 'stirs.json'), 'utf8')) as { stirs: Stir[] }; assert.equal(kept.stirs[0]!.key, 'burned')
  const again = life(t, undefined, l.dir, l.clock.now() + MINUTE); again.w.changed(); assert(Math.abs(again.s().mood.level - level) < 2, `${again.s().mood.level} ${level}`); again.w.save(); again.w.stop()
  const off = life(t, ON, l.dir, again.clock.now() + MINUTE); assert.equal(off.w.grown.part('stirs'), undefined); assert(off.s().mood.level > 0); assert.doesNotMatch(off.look(), /burned/); off.w.save(); off.w.stop()
  writeFileSync(join(l.dir, 'stirs.json'), '{"v":1,"stirs":[{"key":4},null],"rows":7'); const broken = life(t, undefined, l.dir, off.clock.now() + MINUTE); broken.w.changed(); assert.deepEqual(broken.p().all, [])
})
