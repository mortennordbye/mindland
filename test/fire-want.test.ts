/** Why he never tried a fire: he heard that his things were wet and never that they were dry again, and the step of his plan about a fire stood behind one that has no end. Only with "sense". */
import { fire, shelter } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { MOST_LINES, presentOf } from '../src/server/present.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind, type Client } from '../src/server/mind.ts'
import { Journal } from '../src/server/journal.ts'
import { Purse } from '../src/server/cost.ts'
import { Wishes } from '../src/server/wishes.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, MINUTE, until } from '../src/shared/clock.ts'
import type { Have } from '../src/shared/craft.ts'
import { BANNED, setGrow } from '../src/shared/grow.ts'
import { rainAt } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'

const BORN = Date.UTC(2027, 5, 1), PLAN = ['Look for more roots along the stream', 'Hang herbs', 'On a dry day, try a fire for the fish']
/** The first day from here with so many dry hours from this hour on. */
const dry = (hour: number, hours: number) => { let t = BORN + 5 * DAY + until(hour, BORN); while (Array.from({ length: hours * 4 }, (_, i) => rainAt(t + (i * HOUR) / 4, { born: BORN })).some(r => r > 0.02)) t += DAY; return t }
const NOON = dry(12, 9), NIGHT = dry(21.5, 4)
function world(t: TestContext, now: number, sense = true) {
  setGrow(['drive', 'needs', 'pace', ...(sense ? ['sense' as const] : [])]); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now })
  const dir = mkdtempSync(join(tmpdir(), 'ai-want-')), w = new World(dir); t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }); t.mock.timers.reset() })
  Object.assign(w.state, { born: BORN, items: [], seen: allSeen(), news: [] }); const h = shelter(w); Object.assign(w.state, { x: h.x, z: h.z }); well(w)
  return { w, dir }
}
const well = (w: World, more: Partial<World['state']['body']> = {}) => { const now = w.now(); w.state.body = { ...w.state.body, at: now, food: 90, water: 90, warm: 90, health: 95, wet: 0, fear: 0, sick: 0, hurt: 0, ...more }; Object.assign(w.state, { relieved: now, washed: now, woke: now - 6 * HOUR, waits: null, activity: { kind: 'idle' } }) }
const carry = (w: World, has: Have, wet: Record<string, number> = {}) => { w.state.carry = Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: wet[k] ?? 0 }])) }
const line = (w: World) => {
  const all = presentOf(w), l = all.filter(l => /\bfire\b/i.test(l)); assert(all.length <= MOST_LINES); assert(l.length <= 1, l.join('\n'))
  if (l[0]) { assert.doesNotMatch(l[0], /\d|undefined|\b(should|could|must|try|better|need)\b/i); assert.doesNotMatch(l[0], BANNED); assert(l[0].length < 260) }
  return l[0] ?? ''
}
const KIT = { stick: 6, grass: 2 }, ALL = /^No fire burns here\. The long grass that you have is dry\. With the sticks, that is all that a fire begins with\./

test('raw fish and dry things: he knows that he has all for a fire, and what fish from a fire is', t => {
  const { w } = world(t, NOON); carry(w, { ...KIT, fish: 2 })
  assert.match(line(w), ALL); assert.match(line(w), / Raw fish can make a belly ill, and fish from a fire does not\.$/)
  carry(w, { ...KIT, flint: 2, fish: 2 }); assert.match(line(w), / With the dark smooth stones and the sticks, that is all /)
})
test('it comes when it matters: in the cold and in the dark, and not on a warm day without fish', t => {
  const { w } = world(t, NOON); carry(w, KIT); assert.equal(line(w), ''); well(w, { warm: 30 }); w.grown.needs!.goesOn(w.state, w.now()); assert.match(line(w), ALL); well(w, { wet: 0.6 }); w.grown.needs!.goesOn(w.state, w.now()); assert.match(line(w), ALL)
  w.stop(); t.mock.timers.reset(); const n = world(t, NIGHT).w; carry(n, KIT); assert.match(line(n), ALL)
})
test('nothing is promised that is not true: damp grass, no wood, no fine stuff', t => {
  const { w } = world(t, NOON), fish = { fish: 1 }
  carry(w, { ...KIT, ...fish }, { grass: 0.7 }); assert.equal(line(w), ''); assert.match(presentOf(w)[0]!, /The long grass is wet\./)
  carry(w, { ...KIT, ...fish }, { grass: 0.35 }); assert.match(line(w), /The long grass that you have is almost dry\./); assert.doesNotMatch(presentOf(w)[0]!, /wet/)
  carry(w, { grass: 2, ...fish }); assert.equal(line(w), ''); carry(w, { stick: 6, ...fish }); assert.equal(line(w), '')
})
test('what is still damp is not called dry when he notices what his things could become', t => {
  const { w } = world(t, NOON), notices = (wet: number) => { w.state.known = {}; carry(w, { ...KIT, fish: 1 }, { grass: wet }); w.describe(true); return w.making.tries.notices?.key }
  assert.equal(notices(0), 'fire'); assert.notEqual(notices(0.5), 'fire')
})
test('after a rain his things dry, he hears it, and out of what he has comes a fire that he feeds, cooks on and finds again', t => {
  const { w } = world(t, NOON), s = () => w.state, does = (action: string, things: string[], on?: string, idea?: string) => { const says = w.making.tries.attempt({ action, things, ...(on && { on }), ...(idea && { idea }) }); for (let i = 0; i < 900 && s().activity.kind !== 'idle'; i++) t.mock.timers.tick(MINUTE); return says }
  carry(w, { ...KIT, fish: 1 }, { grass: 0.8, stick: 0.8 }); w.describe(true); assert.equal(line(w), ''); assert.match(does('burn', ['4 sticks', 'long grass'], undefined, 'a fire'), /all of it is damp/)
  for (let i = 0; i < 40 && !line(w); i++) { t.mock.timers.tick(HOUR / 4); w.describe(true) }
  assert.match(line(w), /is almost dry\. With the sticks, that is all that a fire begins with\./); assert(s().carry.fish, 'the fish is still good')
  let says = ''; t.mock.method(Math, 'random', () => 0.01); says = does('burn', ['4 sticks', 'long grass'], undefined, 'a fire to cook the fish'); assert.match(says, /a flame comes up/)
  assert.match(line(w), /^The fire burns beside you, and it is warm there\. Raw fish can make /)
  assert.match(does('cook', ['fish'], 'fire'), /brown/); assert(s().carry['cooked fish']); assert.doesNotMatch(line(w), /Raw fish/)
  const f = s().fires[0]!; f.until = w.now() + HOUR / 2; well(w); assert.equal(line(w), 'The fire burns beside you, and it is low. You have sticks that it can eat.')
  assert.match(does('burn', ['sticks'], 'fire', 'keep the fire going'), /went into the fire/); assert(s().fires[0]!.until - w.now() > HOUR)
  const at = [s().x, s().z] as const; carry(w, { fish: 1 }); s().x += 20; assert.match(line(w), /^The fire that you left lies some way off, /); [s().x, s().z] = at
  s().fires[0]!.until = w.now() - MINUTE; assert.equal(line(w), 'The fire is out, beside you. Its ash is still warm.')
})
test('the step of his plan about a fire comes to his mind when he has all for one, behind the step that is open', t => {
  const { dir } = world(t, NOON), all = new Wishes(dir), w = all.add('To have food enough', '', NOON, BORN)!; all.plan(w, PLAN.map(text => ({ text })), true, 0)
  assert.doesNotMatch(all.sayShort(w, 0)!, /fire/); assert.match(all.sayShort(w, 0, true)!, /The step that is open: Look for more roots along the stream\. This step of your plan is open too: On a dry day, try a fire for the fish\./)
  all.plan(w, [{ text: 'Look for roots' }, { text: 'Hang the fish without making a fire' }], true, 0); assert.doesNotMatch(all.sayShort(w, 0, true)!, /too:/)
})
for (const sense of [true, false]) test(`in a whole thought ${sense ? 'the fire is told once, with his own step' : 'without "sense" nothing of it is told'}`, async t => {
  const { w, dir } = world(t, NOON, sense), sent: string[] = [], memory = new Memory(dir), client = { messages: { create: async (p: { messages: { content: unknown }[] }) => { sent.push((p.messages.at(-1)!.content as { type: string; text?: string }[]).map(b => b.text ?? '').join('\n')); return { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Hm.' }], usage: { input_tokens: 9, output_tokens: 9, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } } } } as unknown as Client
  const mind = new Mind({ world: w, client, purse: new Purse(dir, 1), see: async () => Buffer.from('x'), name: 'Test', model: 'claude-haiku-5-5', gap: 0, memory, journal: new Journal(dir), long: false }), wish = memory.wishes.add('To have food enough', '', w.now(), BORN)!; memory.wishes.plan(wish, PLAN.map(text => ({ text })), true, w.now())
  carry(w, { ...KIT, fish: 1 }); for (let i = 0; i < 3; i++) { well(w); await mind.think() }
  const last = sent.at(-1)!; assert.equal(sent.length, 3)
  if (!sense) return assert.doesNotMatch(sent.join('\n'), /all that a fire begins with|is open too/)
  assert.match(last, /all that a fire begins with\./); assert.match(last, /This step of your plan is open too: On a dry day/); for (const x of sent) assert.equal(x.split('Raw fish can make a belly ill').length, 2, x)
  fire(w); well(w); await mind.think(); assert.equal(sent.at(-1)!.match(/The fire burns/g)?.length, 1); assert.doesNotMatch(sent.at(-1)!, /is open too/)
})
