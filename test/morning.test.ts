/** The night in his whole life: what the dream gets, what he has in the morning, and what the page behind the scenes shows. */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { admin } from '../src/server/admin.ts'
import { Purse } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind, type Client } from '../src/server/mind.ts'
import { openWindow } from '../src/server/window.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, hourOf } from '../src/shared/clock.ts'
import { allSeen } from '../src/shared/seen.ts'
import { Virtual } from '../tools/virtual.ts'
import './home.ts' // always the same land

const NOON = Date.UTC(2027, 0, 1), MORNING = NOON - hourOf(NOON) * HOUR + DAY + 7 * HOUR
const call = (name: string, input: object) => ({ type: 'tool_use', id: name, name, input })
const DREAM = { content: [{ type: 'text', text: JSON.stringify({ dream: 'The river was made of grass.', stays: ['Grass and water do not hold each other.'], i_am: 'I build.', wishes: [] }) }], stop_reason: 'end_turn' }

/** One of his days. sleeps: when he falls asleep, and after how many hours it gets too cold. */
async function lived(t: TestContext, o: { sleeps: [number, number][]; money?: number; until?: number; dream?: object }) {
  const dir = mkdtempSync(join(tmpdir(), 'ai-morning-')); t.after(() => rmSync(dir, { recursive: true, force: true }))
  const clock = new Virtual(MORNING), sent: string[] = [], replies: object[] = []
  const client: Client = { messages: { async create(p) {
    const dream = !!p.output_config?.format; sent.push(`${dream ? 'DREAM ' : ''}${JSON.stringify(p.messages)}`)
    return { stop_reason: 'end_turn', usage: { input_tokens: 9, output_tokens: 9 }, ...(dream ? (o.dream ?? DREAM) : replies.shift() ?? { content: [{ type: 'text', text: 'Hm.' }] }) } as unknown as Anthropic.Message
  } } }
  const start = () => {
    const world = new World(dir, clock.now, clock), purse = new Purse(dir, 1, clock.now), memory = new Memory(dir), journal = new Journal(dir)
    if (o.money === 0) purse.pay(1)
    if (!world.state.lastThought) Object.assign(world.state, { born: MORNING, woke: MORNING, seen: allSeen() })
    world.mortal = false
    const mind = new Mind({ world, client, purse, see: async () => Buffer.from('x'), name: 'Test', model: 'claude-haiku-5-5', gap: 0, memory, journal })
    return { world, memory, journal, mind, purse }
  }
  const go = (h: number) => clock.run(MORNING + h * HOUR), tick = () => new Promise(r => setImmediate(r))
  let l = start(); t.after(() => l.world.stop())
  await l.mind.think(); await go(1)
  l.world.changed('Walked to the pool'); await go(3); for (const n of [3, 4, 5]) { l.world.changed(`Gathered ${n} reeds`); await go(n + 1) }
  l.world.state.mood.level = 15; l.world.changed('The cover of the shelter burned'); await go(7); l.world.state.mood.level = 55
  l.world.changed('Built the fence'); await go(8); l.world.changed('Planted seeds'); await go(9)
  replies.push({ stop_reason: 'tool_use', content: [call('remember', { memory: 'Wet grass does not hold as rope.' })] }); await l.mind.think(); for (const h of [10, 11, 12]) { await go(h); l.world.changed('Worked on the fence') }
  for (const [from, hours] of o.sleeps) {
    await go(from); l.world.state.body.warm = 80; l.world.sleep(); await tick(); await tick()
    await go(from + hours); l.world.state.body.warm = 3; await clock.run(clock.now() + HOUR, () => l.world.state.activity.kind !== 'sleep'); await tick() // the cold wakes him, if he has not slept to the end
  }
  if (o.until) await go(o.until)
  return { ...l, dir, clock, sent, replies, start, go, tick, morning: async () => { await l.mind.think(); return sent.at(-1)! } }
}

test('three nights, three mornings: his conversation starts again, and of the day before he has only what the night made of it', async t => {
  const good = await lived(t, { sleeps: [[14, 12]] }), bad = await lived(t, { sleeps: [[14, 2.5]] }), none = await lived(t, { sleeps: [], until: 21 })
  const a = await good.morning(), b = await bad.morning(), c = await none.morning()
  assert.match(a, /Before you slept:/); assert.match(a, /\(day 1, in the afternoon\) Built the fence/); assert.match(a, /The cover of the shelter burned/); assert.match(a, /You dreamed: The river/)
  assert.doesNotMatch(a, /Gathered|Walked to the pool|you do not know any more/, 'what was let go is not there, also not in the last events'); assert.doesNotMatch(a, /Hm\./, 'the old conversation is over')
  assert.match(b, /This comes to your mind:.*you do not know any more when or where it was\) (Built the fence|The cover|Wet grass)/)
  assert.doesNotMatch(/Before you slept:(.*?)\\n\\n/.exec(b)?.[1] ?? '', /do not know/, 'when he does not know when it was, no heading says it'); assert.match(a, /This comes to your mind:.*Grass and water do not hold each other/)
  assert.match(c, /Hm\./, 'without a sleep the conversation goes on'); assert.doesNotMatch(c, /Before you slept/)
  for (const x of [a, b]) assert.doesNotMatch(x, /weigh|stored|forg[eo]t|memory works|sleep better/i)
})

test('the dream gets the strongest of the day first, once a night, and no small things among them', async t => {
  const l = await lived(t, { sleeps: [[14, 12]] }), dreams = l.sent.filter(s => s.startsWith('DREAM')); assert.equal(dreams.length, 1)
  const top = /The strongest of your day:\\n(.*?)\\n\\n/.exec(dreams[0]!)![1]!; assert.match(top, /^(The cover of the shelter burned|Wet grass does not hold as rope\.)/); assert.match(top, /Built the fence/); assert.doesNotMatch(top, /Gathered|Walked/)
  assert.match(dreams[0]!, /Your day:\\n.*Gathered 3 reeds/)
  assert.equal(l.memory.moments.filter(m => m.kind === 'night' || m.kind === 'dream').length, 2)
})

test('without a dream and without money the night stores the day all the same', async t => {
  const l = await lived(t, { sleeps: [[14, 12]], money: 0 }); assert(!l.sent.some(s => s.startsWith('DREAM')))
  assert(l.memory.moments.every(m => !m.held || m.at > MORNING + 20 * HOUR)); const m = await l.morning(); assert.match(m, /Before you slept:.*Built the fence/); assert.doesNotMatch(m, /Hm\.|Gathered/)
})

test('the program stops in the night and starts again in the morning: the day is sorted once, and the conversation is not from before', async t => {
  const l = await lived(t, { sleeps: [], until: 14 }); l.world.sleep(); await l.tick(); await l.go(16)
  l.world.save(); l.world.stop(); assert(l.memory.moments.some(m => m.held))
  const asleep = l.start(); assert(asleep.memory.moments.some(m => m.held), 'he still sleeps'); asleep.world.stop()
  await l.go(26); const up = l.start(); assert(up.memory.moments.length > 3 && up.memory.moments.every(m => !m.held || m.at > MORNING + 20 * HOUR)); up.world.stop()
  const again = l.start(); const nights = () => JSON.stringify(again.journal.steps.filter(s => s.kind === 'night').map(s => s.at)); assert.equal(again.journal.steps.filter(s => s.kind === 'night').length, 1); const had = nights()
  // The power went after the night was in the log, and before his memory knew that.
  const file = join(l.dir, 'memory.json'); again.world.stop(); writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), nights: [again.journal.steps.find(s => s.night)!.night] })); const cut = l.start(); assert.equal(cut.journal.steps.filter(s => s.kind === 'night').length, 1); assert.equal(nights(), had); assert(!('nights' in JSON.parse(readFileSync(file, 'utf8')))); cut.world.stop()
  await again.mind.think(); assert.match(l.sent.at(-1)!, /Before you slept:/); assert.doesNotMatch(l.sent.at(-1)!, /Hm\./); again.world.stop()
})

test('the page behind the scenes: each night with its dream, and the look back still has what he let go', async t => {
  const dist = mkdtempSync(join(tmpdir(), 'ai-dist-')); mkdirSync(join(dist, 'garden')); for (const f of ['index.html', 'main.js', 'raccoon.bin', 'garden.bin', 'admin.html', 'admin.js']) writeFileSync(join(dist, f), f)
  const l = await lived(t, { sleeps: [[14, 3], [18, 9]] }), home = openWindow(l.world, () => ({ now: l.clock.now(), name: '', state: l.world.state, cost: null }), () => undefined, dist, undefined, admin({ world: l.world, view: () => ({ now: l.clock.now(), name: '', state: l.world.state, cost: null }), journal: l.journal, memory: l.memory, mind: () => l.mind, dir: l.dir, dist })).admin
  await new Promise<void>(r => home.listen(0, '127.0.0.1', () => r())); t.after(() => { home.close(); home.closeAllConnections() })
  const port = (home.address() as AddressInfo).port, get = (path: string) => new Promise<any>((done, no) => { const r = request({ port, host: '127.0.0.1', path, headers: { Host: `127.0.0.1:${port}` } }, a => { let all = ''; a.on('data', d => { all += d }); a.on('end', () => done(JSON.parse(all))) }); r.on('error', no); r.end() })
  const nights = await get('/admin/nights'); assert.deepEqual(nights.map((n: any) => [n.night, n.how, !!n.again, Math.round(n.slept), n.dream]), [[1, 'whole', true, 4, ''], [1, 'broken', false, 3, 'The river was made of grass.']])
  const line = nights[0].lines.find((x: any) => x.text === 'Walked to the pool'); assert.deepEqual([line.fate, /new, but it was small|like each other day/.test(line.why)], ['gone', true])
  assert.equal((await get(`/admin/nights?before=${nights[0].id}`)).length, 1); assert.equal((await get(`/admin/nights?at=${MORNING + 17.5 * HOUR}`)).length, 1)
  const then = (await get(`/admin/memory?at=${MORNING + 12 * HOUR}`)).moments as { text: string; held?: boolean; worn?: number; pale?: number }[], walk = then.find(m => m.text === 'Walked to the pool')!
  assert(walk.held && !walk.worn && !walk.pale); assert.equal(then.filter(m => m.text === 'Built the fence').length, 1); assert(!then.some(m => m.text.includes('more than once')), 'this memory was made later')
  const now = (await get('/admin/memory')).moments as { text: string; pale?: number }[]; assert(now.find(m => m.text === 'Walked to the pool')!.pale); assert(now.some(m => m.text === 'Worked on the fence more than once.'))
})

test('he dies in his sleep: that day was never stored', async t => {
  const l = await lived(t, { sleeps: [], until: 14 }); l.world.sleep(); await l.tick(); await l.go(20)
  l.world.state.died = { at: l.clock.now(), why: 'cold', grave: [0, 0] }; l.world.state.activity = { kind: 'idle' }; l.world.changed('Woke up'); await l.tick()
  assert(l.memory.moments.some(m => m.text === 'Built the fence' && m.held)); assert(!l.journal.steps.some(s => s.kind === 'night'))
})

test('when his body waited for days because of us, his day is still clear', async t => {
  const l = await lived(t, { sleeps: [], until: 13 }), fence = l.memory.moments.find(m => m.text === 'Built the fence')!
  l.world.state.away += 4 * DAY; l.world.changed('Walked to the hill'); await l.tick(); assert.equal(l.memory.worn(fence, l.clock.now() + 4 * DAY), 0)
})

test('the guardian angel wakes him in the middle of the night: what was sorted stays, the rest waits and nothing is lost, and nothing says who it was', async t => {
  const woken = async (then: number) => {
    const l = await lived(t, { sleeps: [], until: 14 }), day = l.memory.moments.length; l.world.state.body.warm = 80; l.world.sleep(); await l.tick(); await l.go(17); l.world.wake(); await l.tick()
    const first = l.journal.steps.findLast(s => s.kind === 'night')!.night!
    assert.equal(first.how, 'broken'); assert(first.lines.some(x => x.fate === 'stored') && first.lines.every(x => x.fate === 'stored' || x.fate === 'faint')); assert.equal(first.lines.length, day + Number(l.memory.moments.some(m => m.text === 'Fell asleep on the ground')))
    assert(first.lines.every(x => l.memory.moments.some(m => m.id === x.id && !m.pale))); assert.match(l.world.sleep(), /no sleep comes/)
    const said = await l.morning(); assert.doesNotMatch(said, /angel|woke you up|somebody woke|the owner/i)
    await l.go(then); l.world.state.body.warm = 80; l.world.state.body.food = l.world.state.body.water = 80; l.world.sleep(); await l.tick(); await l.go(then + 12); await l.tick()
    return { ...l, second: l.journal.steps.filter(s => s.kind === 'night')[1]!.night! }
  }
  // Four hours and a half awake is more than one night allows, but he could not sleep before.
  const { second, memory } = await woken(21.5); assert.deepEqual([second.how, second.again], ['whole', true]); const fence = memory.moments.find(m => m.text === 'Built the fence')!; assert(!fence.held && !fence.worn && !fence.pale)
})

test('what he kept while something did not work is never told as if it had worked, by day, in the dream or later', async t => {
  const l = await lived(t, { sleeps: [], until: 13 }), here = 'The berries by the hill were sweet'
  l.replies.push({ stop_reason: 'tool_use', content: [call('remember', { memory: here }), call('pick_up', { thing: 'berries of glass' })] }); await l.mind.think()
  const m = l.memory.moments.find(o => o.text === here)!, came = l.journal.steps.findLast(s => s.did?.length)!.did![1]!; assert(!came.ok || came.result); assert.equal(m.but, came.result)
  l.world.state.body.warm = 80; l.world.sleep(); await l.tick(); await l.tick(); await l.go(26); await l.tick()
  const dream = l.sent.find(s => s.startsWith('DREAM'))!, top = /The strongest of your day:(.*?)\\n\\n/.exec(dream)![1]!; assert.match(top, /berries by the hill were sweet \(In the same moment something did not work: /)
  assert.match(l.memory.say(l.memory.moments.find(o => o.text === here)!, MORNING, l.clock.now()), /something did not work/)
  // He finds it out in a good moment later: then the words stand alone.
  l.memory.keep({ ...m, at: l.clock.now() }); assert.equal(l.memory.moments.find(o => o.text === here && !o.pale)!.but, undefined)
})

test('what was only in the dream never stays as something that he knows, and the dream stays a dream', async t => {
  const dream = 'I dig in the snow and find sweet roots. The fence sings.', night = { dream, stays: ['There are sweet roots under the snow.', 'The fence stands now.', 'The cover of the shelter burned, and I was low.'], i_am: '', wishes: [] }
  const l = await lived(t, { sleeps: [[14, 12]], dream: { content: [{ type: 'text', text: JSON.stringify(night) }], stop_reason: 'end_turn' } })
  assert.deepEqual(l.memory.moments.filter(m => m.kind === 'night').map(m => m.text), night.stays.slice(1)); assert.equal(l.memory.moments.find(m => /roots/.test(m.text))!.kind, 'dream')
  const said = await l.morning(); assert.match(said, /You dreamed: I dig in the snow/); assert.doesNotMatch(said, /There are sweet roots/)
})
