/** The guardian angel: he is healed or comes back only by hand, his memory has a hole, and nothing that he gets is false. */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { admin, type Angel } from '../src/server/admin.ts'
import { broken, comeBack, darkPiece, GIFTS, give, GONE, heal, healed, LOST, piece, wakes, WARMTH } from '../src/server/angel.ts'
import { Purse } from '../src/server/cost.ts'
import { KNOWS } from '../src/server/death.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory, type Moment } from '../src/server/memory.ts'
import { Mind } from '../src/server/mind.ts'
import type { Files } from '../src/server/upgrade.ts'
import { openWindow } from '../src/server/window.ts'
import { World } from '../src/server/world.ts'
import { spanOf, stepOf, yearsOf } from '../src/shared/age.ts'
import { ends, freshBody } from '../src/shared/body.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { dread } from '../src/shared/scar.ts'
import { live, needs, roundAt, type State } from '../src/shared/state.ts'
import { asks } from '../src/web/angel.ts'
import { chanceOf } from '../tools/grow-lives.ts'
import { Virtual } from '../tools/virtual.ts'
import './home.ts'

const T0 = Date.UTC(2027, 0, 1) + 9 * HOUR, YEAR = 48 * DAY
/** What nobody may ever tell him. */
const NEVER = /\b(die|died|dead|death|should|must|need to|have to|angel|heal\w*|sav(ed|ior)|helped|simulation|game|system|server|user|prompt|token|percent|health)\b|\d/i
const folder = () => mkdtempSync(join(tmpdir(), 'ai-angel-'))
const filesIn = (dir: string): Files => Object.fromEntries(readdirSync(dir).filter(f => f.endsWith('.json')).map(f => [f, JSON.parse(readFileSync(join(dir, f), 'utf8'))]))
const moment = (id: number, at: number, text: string, more: Partial<Moment> = {}): Moment => ({ id, at, text, kind: 'happened', place: 'river', feeling: 'low', mood: 40, strength: 0.5, back: 0, last: at, ...more })

/** A life that died of this, with a day before it full of traces. */
function dead(t: TestContext, why = 'cold', at = T0 + 10 * DAY) {
  const dir = folder(), clock = new Virtual(at), w = new World(dir, clock.now, clock), m = new Memory(dir), from = at - LOST
  t.after(() => w.stop())
  m.keep({ at: from - DAY, text: 'Ate berries by the lake', kind: 'happened', place: 'lake', feeling: 'good', mood: 70, strength: 0.5 })
  m.keep({ at: at - 20 * HOUR, text: 'He fell into the river when he looked for reeds', kind: 'happened', place: 'river', feeling: 'afraid', mood: 30, strength: 0.6, held: true })
  m.air = ['cold ash']; m.keep({ at: at - 15 * HOUR, text: 'The fire went out in the rain, and there were no dry sticks', kind: 'kept', place: 'fire', feeling: 'sad', mood: 20, strength: 0.6, held: true }); m.air = []
  m.keep({ at: at - 3 * HOUR, text: 'Was almost dead from cold', kind: 'happened', place: 'great tree', feeling: 'very afraid', mood: 10, strength: 1, deep: true, held: true })
  m.night(from - DAY, from - DAY, 'I flew over the lake.', 'I like the lake.'); m.night(at - 14 * HOUR, at - 12 * HOUR, 'I was dying in the snow.', 'I am the one who dies of cold.')
  m.wishes.add('a warm house', '', from - DAY, T0); m.wishes.add('not to die tonight', '', at - 5 * HOUR, T0)
  const old = m.wishes.add('see the hill', '', from - DAY, T0)!; m.wishes.change(old, 'see the hill before I die', undefined, at - 5 * HOUR, T0)
  m.people.keep(m.people.hear('Ingrid', from - 2 * DAY), 'she likes fish', from - 2 * DAY); m.people.keep(m.people.hear('Ingrid', at - 6 * HOUR), 'she says I am dying', at - 6 * HOUR); m.people.hear('Tom', at - 5 * HOUR)
  m.will.after([], ['I want to find dry wood before I die here.'], 'river', at - 4 * HOUR)
  Object.assign(w.state, {
    born: T0, events: [{ at: from - HOUR, text: 'Built a shelter' }, { at: at - 5 * HOUR, text: 'Was almost dead from cold' }, { at, text: `Died of ${why}` }], news: ['The stick broke.'], away: 7,
    diary: [{ at: at - 16 * HOUR, text: 'The moon was so near. I think I will die.', wrote: false }, { at: at - 8 * HOUR, text: 'I wrote that I am cold.', wrote: true }],
    said: { at: at - HOUR, text: 'help' }, body: { ...freshBody(at), health: 1, fade: 1, food: 0, water: 0, warm: 0, sick: at + DAY, hurt: 0.6, chill: 0.4 }, died: { at, why, grave: [w.state.x, w.state.z] },
    habits: { ...w.state.habits, facts: ['You lay down to die.'] },
  })
  w.save(); writeFileSync(join(dir, 'died.json'), JSON.stringify({ at, why }))
  return { dir, at, w, files: filesIn(dir) }
}

test('healed: out of danger, weak, thin and tired, and he does not fall back at once', t => {
  const { w } = dead(t), now = T0 + 10 * DAY, s: State = { ...w.state, died: null, body: { ...freshBody(now), health: 1, fade: 0.9, food: 0, water: 0, warm: 0, sick: now + DAY, hurt: 0.8, fear: 95 }, brink: 2 }
  const h = heal(s, now)
  assert.equal(stepOf(h), 'weak'); assert.deepEqual([h.body.fade, h.body.sick, h.body.hurt, h.body.chill], [0, 0, 0, 0]); assert(h.body.food < 55 && h.body.fear < 25)
  assert.equal(h.news.at(-1), WARMTH); assert.deepEqual(h.events, s.events, 'he keeps his memory')
  assert(ends(h.body, roundAt(h, now, h)) === Infinity, 'nothing harms him at this moment')
  let l = h; for (let i = 0; i < 12; i++) l = live({ ...l, activity: { kind: 'idle' } }, now + i * HOUR)
  assert(!['dying', 'dead'].includes(stepOf(l)), stepOf(l))
  for (const health of [90, 30]) assert.throws(() => heal({ ...s, body: { ...freshBody(now), health } }, now), /not in danger/)
  assert.throws(() => heal(w.state, now), /dead/)
  const waits = heal({ ...s, waits: { why: 'money', since: now } }, now); assert.equal(waits.waits?.why, 'money')
  assert(healed(s.body, 12).health <= 12, 'his age stays')
})

test('a piece is short, true to what was there, and says no time, no place, no name and no end', () => {
  assert.match(piece(moment(1, T0, 'Fell into the river when he looked for reeds')), /reeds|water/i)
  assert.match(piece(moment(1, T0, 'The fire went out', { with: ['cold ash'] })), /cold ash/)
  assert.match(piece(moment(2, T0, 'Ingrid said: "you will die, look at the moon"')), /moon/)
  assert.doesNotMatch(piece(moment(3, T0, 'It was not cold by the tree', { feeling: '' })), /cold/i)
  assert.equal(piece(moment(4, T0, 'Took the name Bo', { feeling: '' })), '')
  for (const text of ['Was almost dead from cold', 'Was in danger from hunger', 'Ingrid said: "you are dead on day 31"', 'I will die here by the great tree at 04:20', 'He lay down beside the spruce and shook with cold'])
    for (const kind of ['happened', 'kept', 'night'] as const) for (const feeling of ['dying', 'afraid of death', 'good']) assert.doesNotMatch(piece(moment(5, T0, text, { kind, feeling })), NEVER)
})

test('the nearer to his death, the less is left, and a memory from before is whole', () => {
  const died = T0 + 5 * DAY, all = Array.from({ length: 480 }, (_, i) => moment(i + 1, died - 2 * DAY + i * 0.1 * HOUR, `Saw ${['a tree', 'the river', 'some moss', 'a bird', 'the snow'][i % 5]} number ${i}`, { held: true }))
  const days = all.map(m => (m.at < died - LOST ? moment(m.id, m.at, m.text) : m)), left = broken(days, died, died + DAY), old = left.filter(m => !m.piece), pieces = left.filter(m => m.piece)
  assert.equal(old.length, all.filter(m => m.at < died - LOST).length); assert(left.every(m => !m.held)); assert(pieces.length > 1 && pieces.length < 30, String(pieces.length))
  assert(pieces.every(m => m.at < died - GONE && !m.place && !m.feeling && m.strength < 0.3)); assert.equal(new Set(pieces.map(m => m.text)).size, pieces.length)
  assert(pieces.some((m, i) => i > 0 && m.at < pieces[i - 1]!.at), 'without order')
  assert.deepEqual(broken(days, died, died + DAY), left, 'the same each time')
})

test('what a sleep had stored stays also from his last day, but not its last hours, his end, or the words of somebody he does not know any more', () => {
  const died = T0 + 5 * DAY, at = (h: number) => died - h * HOUR
  const left = broken([moment(1, at(20), 'Built the wall of sticks'), moment(2, at(19), 'Built the door of sticks', { held: true }), moment(3, at(18), 'Was in danger from cold', { deep: true }), moment(4, at(17), 'Tom said: "I came"'), moment(5, at(16), 'Tom waved'), moment(6, at(2), 'Drew a picture: moon'), moment(7, at(15), 'I will die by the river', { kind: 'kept' }), moment(8, at(60), 'Saw the snow and no bed', { held: true }), moment(9, at(16.5), 'Ingrid said: "You look so weak"')], died, died, ['Tom'])
  assert.deepEqual(left.filter(m => !m.piece).map(m => m.id), [1]); assert(left.every(m => !m.held && m.id !== 6))
})

test('back: he lives, no older, and nothing that he gets says that he died', t => {
  for (const why of ['cold', 'thirst', 'hunger', 'illness', 'a wound', 'not known']) {
    const { files, at } = dead(t, why), was = structuredClone(files), now = at + 30 * DAY, f = comeBack(files, now, { at: [3, 4], scents: ['cold ash'] }), s = f['world.json'] as State & { back: unknown[] }
    assert.deepEqual(files, was, 'the old files are not touched'); assert(!('died.json' in f)); assert.equal(s.died, null); assert.equal(s.waits, null); assert.equal(stepOf(s), 'weak')
    assert.equal(yearsOf(s, now), yearsOf(was['world.json'], at)); assert.equal(s.away, 7 + 30 * DAY); assert.deepEqual([s.x, s.z], [3, 4]); assert.deepEqual(s.back, [{ at: now, of: why }])
    assert.deepEqual(s.news, [wakes()]); assert.deepEqual(s.events.map(e => e.text), ['Built a shelter', 'Woke up']); assert.deepEqual(s.diary.map(e => e.text), ['I wrote that I am cold.'], 'paper does not forget')
    const m = f['memory.json'], pieces = m.moments.filter((o: Moment) => o.piece) as Moment[]
    assert(pieces.length > 1 && pieces.some(o => o.text === darkPiece(why))); assert(m.moments.some((o: Moment) => o.text === 'Ate berries by the lake' && !o.piece))
    assert.equal(new Set(m.moments.map((o: Moment) => o.id)).size, m.moments.length); assert(m.moments.every((o: Moment) => o.id < m.next))
    assert.deepEqual([m.selves.length, m.dreams.length, f['wishes.json'].wishes.map((w: { text: string }) => w.text), f['will.json'].begun], [1, 1, ['a warm house'], []])
    // All that can reach him, in one text. What he wrote on paper is his own.
    const gets = [KNOWS.replace(/dies.*?and you too|dies much sooner|after death/g, ''), ...s.news, ...s.events.map(e => e.text), ...s.habits.facts, ...m.moments.map((o: Moment) => `${o.text} ${o.feeling} ${o.place}`), m.selves.at(-1).text, m.dreams.at(-1).text, ...f['people.json'].people.flatMap((p: { kept: { text: string }[] }) => p.kept.map(k => k.text))]
    for (const text of gets) assert.doesNotMatch(text, NEVER)
  }
})

test('the words about the people of that day are true', t => {
  const { files, at, dir } = dead(t), now = at + 2 * DAY; Object.assign(files['memory.json'], { nights: [{ start: at - DAY, end: at - HOUR, how: 'whole', lines: [] }], part: { first: at - DAY, end: at - HOUR, slept: HOUR } })
  const f = comeBack(files, now, { at: [0, 0] }); assert(!('nights' in f['memory.json']) && !('part' in f['memory.json']), 'the log keeps no night that is a hole for him'); assert.equal(f['memory.json'].slept, now)
  writeFileSync(join(dir, 'people.json'), JSON.stringify(f['people.json']))
  const { people } = new Memory(dir), ingrid = people.hear('Ingrid', now), tom = people.hear('Tom', now)
  assert.match(people.about(ingrid, T0), /^You remember somebody called Ingrid\. The last time that you know of was .*she likes fish$/)
  assert.equal(people.about(tom, T0), 'You do not remember anybody called Tom.')
  people.hear('Tom', now + 60_000); assert.equal(people.about(tom, T0), 'Somebody called Tom has spoken to you before.')
})

test('twice, and of old age: the same way again, and an old body stays old', t => {
  const { files, at } = dead(t), one = comeBack(files, at + DAY, { at: [0, 0] }), again = at + DAY + 5 * HOUR
  const s = one['world.json'] as State; s.died = { at: again, why: 'thirst', grave: [0, 0] }; one['died.json'] = { at: again, why: 'thirst' }
  const two = comeBack(one, again + DAY, { at: [0, 0] }), z = two['world.json'] as State & { back: unknown[] }
  assert.equal(z.back.length, 2); assert.equal(z.died, null); assert.equal(yearsOf(z, again + DAY), yearsOf(s, again)); assert(two['memory.json'].moments.filter((m: Moment) => m.piece).length >= 2)
  const old = dead(t, 'old age', T0 + (spanOf({ born: T0 }) + 0.05) * YEAR); old.files['world.json'].away = 0
  const o = comeBack(old.files, old.at + DAY, { at: [0, 0] })['world.json'] as State, e = ends(o.body, roundAt(o, old.at + DAY, o))
  assert.equal(o.died, null); assert(e > 6 && e < 48, `${e} hours`)
})

test('the fear that stays: only near what killed him, small, and weaker over many days', () => {
  const now = T0, b = freshBody(now), scar = [{ at: now, of: 'cold' }]
  assert.equal(dread([], { ...b, warm: 5 }, now), 0); assert.equal(dread(scar, { ...b, warm: 70 }, now), 0); assert.equal(dread(scar, { ...b, water: 0 }, now), 0)
  const near = { ...b, warm: 25 }, days = [0, 10, 20, 40].map(d => dread(scar, near, now + d * DAY))
  assert.equal(days[0], 1); assert(days[1]! < 0.6 && days[2]! < days[1]!); assert.equal(days[3], 0)
  for (const [of, body] of [['thirst', { water: 5 }], ['hunger', { food: 5 }], ['illness', { sick: now + DAY }], ['a wound', { hurt: 0.4 }]] as const) assert.equal(dread([{ at: now, of }], { ...b, ...body }, now), 1, of)
  assert.equal(dread([{ at: now, of: 'not known' }, { at: now, of: 'old age' }], b, now), 0)
})

test('the admin page asks only in danger and after death, in plain words', t => {
  const { w, at } = dead(t), a = asks(w.state, at + DAY, 'Kåre')!
  assert.deepEqual([a.title, a.button], ['Kåre is dead', 'Bring him back']); assert.match(a.bad, /^He died on day 11 at \d\d:\d\d, of cold\.$/); assert(a.sure)
  const s: State = { ...w.state, died: null, body: { ...freshBody(at), warm: 0, health: 3 } }, d = asks(s, at, 'Kåre')!
  assert.match(d.bad, /^Kåre is in danger from cold\. If nothing changes, he dies in about \d+ (minutes|hours)\.$/); assert.equal(d.sure, undefined)
  assert.match(asks({ ...s, waits: { why: 'money', since: at } }, at)!.bad, /His body waits now/); assert.equal(asks({ ...s, body: freshBody(at) }, at), undefined)
})

test('only the owner can do it: a visitor, another page and a proxy get nothing', async t => {
  const { w: world, dir } = dead(t), done: string[] = [], dist = folder(), memory = new Memory(dir), journal = new Journal(dir)
  mkdirSync(join(dist, 'garden')); for (const f of ['index.html', 'main.js', 'raccoon.bin', 'garden.bin', 'admin.html', 'admin.js']) writeFileSync(join(dist, f), f)
  const angel: Angel = { heal() { throw new Error('His life is not in danger.') }, back() { done.push('back') }, wake() { done.push('wake') }, fast() { done.push('fast') }, normal() { done.push('normal') }, give(what) { done.push(`give ${what}`) } }, view = () => ({ now: world.now(), name: 'Bo', state: world.state, cost: null })
  const garden = openWindow(world, view, () => undefined, dist, undefined, admin({ world, view, journal, memory, mind: () => undefined, dir, dist, angel })), own = garden.admin.listen(0, '127.0.0.1'), open = garden.listen(0, '127.0.0.1')
  t.after(() => { for (const s of [own, open]) { s.close(); s.closeAllConnections() } })
  await Promise.all([own, open].map(s => s.listening || new Promise(r => s.once('listening', r))))
  const post = (s: typeof own, path: string, more: Record<string, string> = {}, method = 'POST', text = 'yes') => new Promise<[number, string]>((ok, no) => {
    const { port } = s.address() as AddressInfo, host = `127.0.0.1:${port}`, r = request({ host: '127.0.0.1', port, path, method, headers: { Host: host, Origin: `http://${host}`, 'Content-Type': 'application/json', ...more } }, a => { let b = ''; a.on('data', d => { b += d }).on('end', () => ok([a.statusCode!, b])) })
    r.on('error', no); r.end(method === 'POST' ? JSON.stringify({ text }) : undefined)
  })
  for (const p of ['/admin/heal', '/admin/back', '/admin/wake', '/admin/fast', '/admin/normal', '/admin/give', '/heal', '/back', '/wake']) for (const how of ['POST', 'GET', 'PUT']) assert((await post(open, p, {}, how))[0] >= 400, `a visitor: ${how} ${p}`)
  for (const more of [{ Origin: 'http://evil.example' }, { Origin: '' }, { Host: 'evil.example', Origin: 'http://evil.example' }, { 'Sec-Fetch-Site': 'cross-site' }, { 'X-Forwarded-For': '1.2.3.4' }, { 'Content-Type': 'text/plain' }] as Record<string, string>[]) assert((await post(own, '/admin/back', more))[0] >= 400, JSON.stringify(more))
  assert((await post(own, '/admin/back', {}, 'GET'))[0] >= 400); assert((await post(own, '/admin/steps'))[0] === 405); assert.equal(done.length, 0)
  assert.equal((await post(own, '/admin/back'))[0], 204); assert.deepEqual(done, ['back'])
  // When the owner has the admin page in the window, all the acts are there too: only from our own page, and only under a name that he gave.
  const names = ['home.example'], acts: Angel = { heal() { done.push('heal') }, back() { done.push('back') }, wake() { done.push('wake') }, fast() { done.push('fast') }, normal() { done.push('normal') }, give(what) { done.push(`give ${what}`) } }
  const home = openWindow(world, view, () => undefined, dist, names, admin({ world, view, journal, memory, mind: () => undefined, dir, dist, angel: acts, names }), undefined, undefined, true).listen(0, '127.0.0.1'); t.after(() => { home.close(); home.closeAllConnections() })
  if (!home.listening) await new Promise(r => home.once('listening', r))
  const ours = { Host: 'home.example', Origin: 'http://home.example' }
  done.splice(0)
  for (const p of ['/admin/heal', '/admin/back', '/admin/wake', '/admin/fast', '/admin/normal']) for (const more of [{ Origin: 'http://evil.example' }, { Origin: '' }, { Host: 'evil.example', Origin: 'http://evil.example' }, { 'Sec-Fetch-Site': 'cross-site' }, { 'Content-Type': 'text/plain' }] as Record<string, string>[]) assert((await post(home, p, { ...ours, ...more }))[0] >= 400, `${p} ${JSON.stringify(more)}`)
  assert.equal(done.length, 0)
  for (const p of ['/admin/heal', '/admin/back', '/admin/wake', '/admin/fast', '/admin/normal']) assert.equal((await post(home, p, { ...ours, 'X-Forwarded-For': '10.0.0.9' }))[0], 204)
  assert.equal(done.join(), 'heal,back,wake,fast,normal')
  assert.equal((await post(home, '/admin/give', ours, 'POST', 'warm'))[0], 204); assert.equal(done.pop(), 'give warm')
  const log = console.error; console.error = () => {}; try { assert.deepEqual(await post(own, '/admin/heal'), [409, 'His life is not in danger.']) } finally { console.error = log }
})

test('a piece comes to his mind without a day, and also when he thinks of old things for no reason', async t => {
  const { files, at, dir, w } = dead(t); w.stop()
  for (const [f, v] of Object.entries(comeBack(files, at + DAY, { at: [w.state.x, w.state.z] }))) writeFileSync(join(dir, f), JSON.stringify(v))
  rmSync(join(dir, 'died.json'))
  const clock = new Virtual(at + DAY), world = new World(dir, clock.now, clock), memory = new Memory(dir), sent: string[] = []; t.after(() => world.stop())
  world.state.body.fear = 60 // near what killed him
  const answer = { content: [{ type: 'text', text: 'Hm.' }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null } } as unknown as Anthropic.Message
  const mind = new Mind({ world, purse: new Purse(dir, 1, clock.now), memory, journal: new Journal(dir), see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 120_000, client: { messages: { create: async p => { sent.push(JSON.stringify(p.messages)); return answer } } } })
  await mind.think()
  assert.match(sent[0]!, /There is a hole in what you remember\./); assert.match(sent[0]!, /\(only a piece, and you do not know from when\) /); assert.doesNotMatch(sent[0]!, /died|dying|almost dead|Died of|last day/i)
  assert.match(sent[0]!, /I wrote that I am cold/)
})

test('what is on the shelf of old things breaks too: thoughts of a full day, dreams and wishes, but no page that he wrote', t => {
  const { files, at } = dead(t), from = at - LOST, line = (o: object) => JSON.stringify(o) + '\n', thoughts = Array.from({ length: 70 }, (_, i) => ({ at: from + (i + 1) * 0.3 * HOUR, text: `The snow and the dark, thought ${i}`, wrote: false }))
  files['diary-old.jsonl'] = line({ at: from - DAY, text: 'An old thought', wrote: false }) + 'half a li\n' + line({ at: from + HOUR, text: 'I wrote of the snow', wrote: true }) + thoughts.slice(0, 40).map(line).join('')
  files['dreams-old.jsonl'] = line({ at: from - DAY, text: 'a fish' }) + line({ at: from + HOUR, text: 'I was dying' }); files['selves-old.jsonl'] = line({ at: from + HOUR, text: 'I am nearly dead' })
  files['wishes-old.jsonl'] = line({ id: 90, at: from - DAY, text: 'find moss', met: from - DAY, is: 'done', ended: from - HOUR }) + line({ id: 91, at: from + HOUR, text: 'not to die', met: from + HOUR, is: 'dropped', ended: at }); files['pages-old.jsonl'] = line({ id: 1, at: from + HOUR, text: 'my last day' })
  files['world.json'].diary.push(...thoughts.slice(40))
  const f = comeBack(files, at + DAY, { at: [0, 0] })
  assert.equal(f['diary-old.jsonl'], line({ at: from - DAY, text: 'An old thought', wrote: false }) + 'half a li\n' + line({ at: from + HOUR, text: 'I wrote of the snow', wrote: true }))
  assert(!JSON.stringify([f['world.json'], f['memory.json']]).includes('thought 1')); assert(f['memory.json'].moments.some((m: Moment) => m.piece && /snow|dark/i.test(m.text)), 'pieces of the thoughts')
  assert.equal(f['dreams-old.jsonl'], line({ at: from - DAY, text: 'a fish' })); assert.equal(f['selves-old.jsonl'], ''); assert.deepEqual([...f['wishes-old.jsonl'].matchAll(/"id":(\d+)/g)].map(m => m[1]), ['90']); assert.equal(f['pages-old.jsonl'], files['pages-old.jsonl'], 'paper stays')
})

test('the pieces come to his mind now and then, and get weaker over many days', t => {
  const { files, at, dir } = dead(t), f = comeBack(files, at + 5 * DAY, { at: [0, 0] }), back = at + 5 * DAY
  for (const n of ['memory.json']) writeFileSync(join(dir, n), JSON.stringify(f[n]))
  const m = new Memory(dir), dark = m.moments.find(o => o.text === darkPiece('cold'))!, pieces = m.moments.filter(o => o.piece), about = (o: Moment) => m.recall(o.text, '', 40, back + HOUR, new Set(), 5).includes(o)
  assert(pieces.every(about), 'near something of that day')
  for (let i = 0; i < 40; i++) m.keep({ at: back + i * 0.2 * DAY, text: `Gathered ${['moss', 'nuts', 'clay', 'reeds'][i % 4]} at the ${['lake', 'hill'][i % 2]} ${i}`, kind: 'happened', place: 'lake', feeling: 'calm', mood: 60, strength: 0.35 })
  const chance = chanceOf(7)
  let nights = 0; for (let i = 0; i < 200; i++) if (m.forNight(back + 8 * DAY, back + 8 * DAY, () => false, chance).includes(dark)) nights++
  assert(nights > 5 && nights < 160, `in some dreams: ${nights} of 200`)
  const s = [0, 5, 15, 40].map(d => m.strength(dark, back + d * DAY)); assert(s[0]! > 0.4 && s[1]! < s[0]! && s[2]! < s[1]! && s[3]! < 0.04, String(s)); assert(!m.recall('dark paws', '', 40, back + 60 * DAY, new Set(), 5).includes(dark))
})

test('a gift meets one of his needs at any time, he feels it, and nothing tells him from where it comes', () => {
  for (const line of Object.values(GIFTS)) assert.doesNotMatch(line, NEVER)
  const w = new World(mkdtempSync(join(tmpdir(), 'ai-gift-'))), now = w.now(); w.stop()
  const s: State = { ...w.state, woke: now - 16 * HOUR, relieved: now - 9 * HOUR, washed: now - 40 * HOUR, fun: { at: now, level: 5 }, activity: { kind: 'idle', start: now }, body: { ...freshBody(now), food: 10, water: 10, warm: 10, wet: 0.8, calm: 10, company: 10, purpose: 10, health: 40, hurt: 0.5, sick: 3, chill: 0.6 } }
  const was = needs(s, now)
  for (const k of Object.keys(GIFTS) as (keyof typeof GIFTS)[]) {
    const g = give(s, k, now), has = needs(g, now)
    assert.equal(g.news.at(-1), GIFTS[k])
    for (const n of Object.keys(was) as (keyof typeof was)[]) if (n !== 'happy') { if (k === 'all' || n === k) assert(has[n] >= 95, `${k} gives ${n}: ${has[n]}`); else assert.equal(has[n], was[n], `${k} leaves ${n}`) }
  }
  assert(roundAt(give(s, 'warm', now), now, s).air > roundAt(s, now, s).air + 5, 'the warmth stays for a time')
  assert.equal(give(give(s, 'food', now), 'food', now).news.filter(n => n === GIFTS.food).length, 1)
  const asleep: State = { ...s, activity: { kind: 'sleep', start: now - HOUR, until: now + HOUR } as State['activity'] }
  assert.throws(() => give(asleep, 'sleep', now), /He sleeps/); assert.equal(give(asleep, 'all', now).woke, s.woke)
  assert.throws(() => give({ ...s, died: { at: now, why: 'cold', grave: [0, 0] } }, 'food', now), /dead/)
})
