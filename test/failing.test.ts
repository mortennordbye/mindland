/** What goes wrong in his life. Every line here is made up. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { globSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { shelter, spot, thing } from './home.ts'
import { admin } from '../src/server/admin.ts'
import { Journal } from '../src/server/journal.ts'
import { LEFT } from '../src/server/pace.ts'
import { Memory } from '../src/server/memory.ts'
import { openWindow } from '../src/server/window.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { fill, form } from '../src/shared/craft.ts'
import { BACK, failing, MOST_FAILING, rowsOf, thoughtsOf, type Line, type Sort, type Stands } from '../src/shared/failing.ts'
import { Virtual } from '../tools/virtual.ts'

const BORN = Date.UTC(2027, 0, 1) + until(7, Date.UTC(2027, 0, 1)), HERE = join(import.meta.dirname, '..'), folder = () => mkdtempSync(join(tmpdir(), 'failing-'))
type Did = { name: string; input?: unknown; result?: string; ok?: boolean }
let id = 0
const at = (hour: number) => BORN + hour * HOUR
const thought = (hour: number, self: string, ...did: Did[]): Line => ({ id: ++id, at: at(hour), kind: 'thought', self: [self], did: did.map(d => ({ ok: true, input: {}, ...d })) })
const event = (hour: number, text: string): Line => ({ id: ++id, at: at(hour), kind: 'event', text })
const gather = (hour: number, what: string, result: string, self = `I want ${what}.`) => thought(hour, self, { name: 'gather', input: { what }, result })
const NONE = 'There are no reeds within reach.', GOT = 'You have 2 reeds now.'
const find = (steps: Line[], hour: number, sort: Sort, more: Stands = {}) => failing(steps, more, at(hour)).filter(f => f.sort === sort)

test('the same act that is refused three times is one line, with his last words and how often', () => {
  const vain = [1, 2, 3].map(h => gather(h, 'reeds', NONE, `Reeds, look ${h}.`)), [f, ...rest] = find(vain, 4, 'refused')
  assert.deepEqual(rest, []); assert.equal(f!.text, 'He tried to gather reeds, and the land said that it is not there.')
  assert.deepEqual([f!.times, f!.since, f!.last, f!.words, f!.says, f!.now], [3, at(1), at(3), 'Reeds, look 3.', NONE, undefined])
  assert.deepEqual(find(vain.slice(1), 4, 'refused'), [], 'two times is no fault')
  assert.equal(find([...vain, { ...vain[2]!, self: ['Written twice.'] }], 4, 'refused')[0]!.times, 3, 'the journal writes a thought twice')
})

test('acts of a row that he never began are no tries, and break no count', () => {
  const left = [1, 2, 3].map(h => gather(h, 'reeds', LEFT)).map(l => ({ ...l, did: l.did!.map(d => ({ ...d, ok: false })) }))
  assert.deepEqual(failing(left, {}, at(4)).filter(f => f.sort !== 'nothing won'), []); assert.equal(find([gather(0, 'reeds', NONE), ...left, gather(4, 'reeds', NONE)], 5, 'refused').length, 0)
})

test('what is solved goes away by itself: it went well two times, or it stayed away for two of his days', () => {
  const vain = [1, 2, 3].map(h => gather(h, 'reeds', NONE))
  assert.equal(find([...vain, gather(5, 'reeds', GOT)], 6, 'refused').length, 1)
  assert.equal(find([...vain, gather(5, 'reeds', GOT), gather(6, 'reeds', GOT)], 7, 'refused').length, 0)
  assert.equal(find(vain, 50, 'refused').length, 1); assert.equal(find(vain, 52, 'refused').length, 0)
  // After a long quiet time it is a new fault, and it is open only since then.
  const [f] = find([...vain, ...[101, 102, 103].map(h => gather(h, 'reeds', NONE))], 104, 'refused')
  assert.deepEqual([f!.times, f!.since], [3, at(101)])
  assert.equal(find(vain, 4 + BACK / HOUR, 'refused').length, 0)
})

test('he stands at a thing and hears that there is none: that is its own line, not a refusal', () => {
  const one = (h: number) => thought(h, 'The flat stones are here.', { name: 'walk_to', input: { target: 'flat stones' }, result: 'You walked to the flat stones.' }, { name: 'put_down', input: { what: 'flat stones' }, result: 'There is no "3 flat stones" within reach.' })
  const all = [one(1), one(2), one(3)], [f] = find(all, 4, 'denied')
  assert.equal(f!.text, 'He stood at flat stones, and the land said that there is none.'); assert.equal(f!.times, 3); assert.equal(find(all, 4, 'refused').length, 0)
  assert.equal(find([1, 2, 3].map(h => thought(h, '', { name: 'put_down', input: { what: 'flat stones' }, result: 'There is no "3 flat stones" within reach.' })), 4, 'denied').length, 0, 'he did not stand there')
})

test('laid down and taken again, the same look and the same note are found, and a look weighs little', () => {
  const trip = (h: number) => [thought(h, 'I lay them down.', { name: 'put_down', input: { what: 'herbs' }, result: '2 bunches of herbs lie on the ground beside you now.' }), gather(h + 0.2, 'herbs', 'You have 2 bunches of herbs now.')]
  const trips = [1, 2, 3].flatMap(trip), looks = [4, 5, 6, 7].map(h => thought(h, 'What is it?', { name: 'look_at', input: { target: 'mushroom' }, result: 'A mushroom. It smells of earth.' })), notes = [1, 2, 3].map(h => thought(h, '', { name: 'keep_thought', input: { thought: `Day 1: the ground here pulls everything away, time ${h}` }, result: 'It stays in your head.' }))
  assert.equal(find(trips, 5, 'to and fro')[0]!.times, 3); assert.equal(find(looks, 8, 'same look')[0]!.times, 4); assert.equal(find(looks.slice(1), 8, 'same look').length, 0)
  assert.match(find(notes, 5, 'same note')[0]!.words, /pulls everything away/)
  const all = failing([...trips, ...looks], {}, at(9)); assert.deepEqual(all.map(f => f.sort), ['to and fro', 'same look'], 'the worst first')
})

test('eight thoughts in which nothing was won are a row. A drink, talk and rest are not', () => {
  const walk = (h: number) => thought(h, `Step ${h}.`, { name: 'walk', result: 'You walked some steps.' }), row = (from: number, n: number) => Array.from({ length: n }, (_, i) => walk(from + i / 10)), rows = (l: Line[]) => rowsOf(thoughtsOf(l)).map(r => r.length)
  assert.deepEqual(rows(row(1, 7)), []); assert.deepEqual(rows(row(1, 8)), [8])
  assert.deepEqual(rows([...row(1, 5), thought(1.45, '', { name: 'drink', result: 'You drank water.' }), ...row(2, 5)]), [])
  assert.deepEqual(rows([...row(1, 5), { ...walk(1.45), heard: ['Hello'] }, ...row(2, 5)]), [])
  assert.deepEqual(rows([...row(1, 6), thought(1.55, '', { name: 'rest', result: 'You sat down.' }), ...row(2, 1)]), [], 'a rest does not count')
  const [f] = find([...row(1, 8), gather(3, 'reeds', GOT), ...row(4, 9)], 6, 'nothing won')
  assert.deepEqual([f!.times, f!.cost, f!.since], [2, 17, at(1)]); assert.match(f!.text, /longest row has 9 thoughts/)
})

test('an illness is told with what he ate, and whether it is over', () => {
  const ate = thought(1, 'I eat it now.', { name: 'eat', input: { what: 'fish' }, result: 'You ate 3 fish. It is raw and cold.' }), ill = event(2, 'Became ill from the fish')
  const [f] = find([ate, ill], 5, 'harm'); assert.equal(f!.text, 'He became ill from the fish. He is still ill.'); assert.deepEqual([f!.words, f!.says], ['I eat it now.', 'You ate 3 fish. It is raw and cold.'])
  assert.match(find([ate, ill, event(9, 'Was well again')], 10, 'harm')[0]!.text, /He is well again\.$/); assert.equal(find([ate, ill, event(9, 'Was well again')], 51, 'harm').length, 0)
  assert.match(find([event(3, 'Was hungry until it hurt, in the morning')], 4, 'harm')[0]!.text, /^He was hungry until it hurt/)
})

function world(t: TestContext) {
  const dir = folder(), clock = new Virtual(BORN), w = new World(dir, clock.now, clock); t.after(() => w.stop())
  return { w, dir, clock }
}
test('how it stands now: half a work, food far away, fish in the trap, hunger and a plan. Each goes away with its cause', t => {
  const { w } = world(t), h = shelter(w), s = () => ({ state: w.state }), old = { old: 0.1, wet: 0 }
  assert.deepEqual(failing([], s(), at(30)), [])
  const bed = thing(w, 'bed of leaves', { x: h.x + 3, z: h.z, turn: 0 }, { name: 'bed of grass', mix: fill(form('bed of leaves'), { grass: 12 }).mix }, 0.5), [f] = find([thought(1, 'My bed of grass is half done.')], 8, 'begun', s())
  assert.equal(f!.text, 'He began the bed of grass and did not finish it. About 50 percent is done. He has all that it takes, in his paws or beside it.'); assert.deepEqual([f!.now, f!.words], [true, 'My bed of grass is half done.'])
  assert.equal(find([], 2, 'begun', s()).length, 0, 'he has only begun it')
  w.state.built = w.state.built.map(b => (b === bed || b.id === bed.id ? { ...b, left: 0 } : b)); assert.equal(find([], 8, 'begun', s()).length, 0)

  w.state.heaps = [{ id: 'h1', x: h.x + 30, z: h.z, has: { herbs: { n: 4, old: 0.6, wet: 0 } } }, { id: 'h2', x: h.x + 1, z: h.z, has: { roots: { n: 2, ...old } } }, { id: 'h3', x: h.x + 40, z: h.z, has: { stone: { n: 4, ...old } } }]
  const laid = thought(1, 'I leave them here.', { name: 'put_down', input: { what: 'herbs' }, result: '4 bunches of herbs lie on the ground beside you now.' }), away = find([laid], 8, 'food away', s())
  assert.deepEqual(away.map(o => [o.text, o.since, o.words]), [['4 bunches of herbs lie 30 metres from his home. Not fresh any more.', at(1), 'I leave them here.']])

  const [x, z] = spot(20, 0), trap = thing(w, 'fish trap', { x, z, turn: 0 }), saw = thought(1, 'The trap is empty.', { name: 'look_at', input: { target: 'fish trap' }, result: 'A fish trap of reed. No fish is in it now.' })
  w.state.heaps = [{ id: 'h4', x, z, in: trap.id, has: { fish: { n: 2, ...old } } }]
  assert.equal(find([saw], 5, 'food in trap', s()).length, 0, 'he looked not long ago')
  assert.deepEqual(find([saw], 12, 'food in trap', s()).map(o => [o.text, o.since, o.words]), [['2 fish wait in his trap. Still fresh.', at(1), 'The trap is empty.']])
  assert.equal(find([], 12, 'food away', s()).length, 0, 'the trap has its own line')

  const eat = thought(4, 'I eat.', { name: 'eat', input: { what: 'roots' }, result: 'You ate 1 root.' }), rest = thought(5, 'I lie here.', { name: 'rest', result: 'You sat down.' })
  assert.equal(find([eat, rest], 8, 'low', { needs: [{ key: 'food', step: 2, since: at(3) }] })[0]!.text, 'He is hungry, and it does not end. Since then he did 2 acts, and 1 of them was to eat. 1 was to rest.')
  assert.equal(find([], 8, 'low', { needs: [{ key: 'food', step: 1, since: at(3) }] }).length, 0)
  const wishes = [{ is: 'open', at: at(0), moved: at(1), plan: [{ text: 'Find clay', done: true }, { text: 'Look for reeds' }] }, { is: 'done', at: at(0), plan: [{ text: 'Old' }] }]
  assert.deepEqual(find([], 20, 'plan', { wishes }).map(o => [o.text, o.words]), [['A plan of his does not move. 1 of its 2 steps are open.', 'Look for reeds']]); assert.equal(find([], 5, 'plan', { wishes }).length, 0)
  const named = [{ ...wishes[0]!, text: 'To make a chair of reeds. It is for the evening.' }]
  assert.equal(find([], 20, 'plan', { wishes: named })[0]!.text, 'His plan "To make a chair of reeds" does not move. 1 of its 2 steps are open.', 'five lines without a name say nothing')
  const step = { text: 'Look for reeds', since: at(2), times: 9 }
  assert.deepEqual(find([], 20, 'plan', { wishes, step }).map(o => [o.times, o.since]), [[9, at(2)]], 'one step is one line'); assert.equal(find([], 20, 'plan', { wishes: [], step }).length, 0, 'the wish is over')
})

test('a very long journal costs little, and never more than some lines come out', () => {
  const many = Array.from({ length: 6000 }, (_, i) => gather(i / 25, ['reeds', 'herbs', 'roots', 'sticks', 'clay'][i % 5]!, i % 3 ? NONE : `${NONE} You see nothing.`))
  const t = performance.now(), all = failing(many, {}, at(6000 / 25)); assert(performance.now() - t < 3000); assert(all.length > 0 && all.length <= MOST_FAILING)
})

test('the admin page gives the list and keeps it for some time. No visitor gets it, and nothing else of his world knows it', async t => {
  const { w, dir, clock } = world(t), dist = folder(), journal = new Journal(dir), memory = new Memory(dir), view = () => ({ now: clock.now(), name: 'Bo', state: w.state, cost: null })
  mkdirSync(join(dist, 'garden')); for (const f of ['index.html', 'main.js', 'raccoon.bin', 'garden.bin', 'admin.html', 'admin.js']) writeFileSync(join(dist, f), f)
  const write = (h: number) => journal.write({ at: at(h) - 5 * HOUR, kind: 'thought', feeling: 'good', mood: 50, place: '', self: ['a secret reed'], did: [{ name: 'gather', input: { what: 'reeds' }, result: NONE, ok: true }] })
  for (const h of [1, 2, 3]) write(h)
  const garden = openWindow(w, view, () => undefined, dist, undefined, admin({ world: w, view, journal, memory, mind: () => undefined, dir, dist })), own = garden.admin.listen(0, '127.0.0.1'), open = garden.listen(0, '127.0.0.1')
  t.after(() => { for (const s of [own, open]) { s.close(); s.closeAllConnections() } })
  await Promise.all([own, open].map(s => s.listening || new Promise(r => s.once('listening', r))))
  const get = (s: typeof own, path: string, head: Record<string, string> = {}) => new Promise<[number, string]>((ok, no) => { const { port } = s.address() as AddressInfo; request({ host: '127.0.0.1', port, path, headers: { Host: `127.0.0.1:${port}`, ...head } }, a => { let b = ''; a.on('data', d => { b += d }).on('end', () => ok([a.statusCode!, b])) }).on('error', no).end() })
  const list = async () => (JSON.parse((await get(own, '/admin/failing'))[1]) as { list: { times: number; words: string; since: { day: number; clock: string } }[] }).list
  const [f] = await list(); assert.deepEqual([f!.times, f!.words, f!.since.clock], [3, 'a secret reed', '03:00'])
  write(4); assert.equal((await list())[0]!.times, 3, 'it is kept')
  clock.after(1.1 * HOUR, () => {}); await clock.run(BORN + 1.1 * HOUR, () => false); assert.equal((await list())[0]!.times, 4)
  assert.equal((await get(open, '/admin/failing'))[0], 404)
  for (const head of [{ Host: 'evil.example' }, { 'Sec-Fetch-Site': 'cross-site' }, { 'X-Forwarded-For': '1.2.3.4' }] as Record<string, string>[]) assert.equal((await get(own, '/admin/failing', head))[0], 404, JSON.stringify(head))
  assert.equal((await get(own, `/admin/failing?at=${BORN}`))[0], 404, 'only how it is now is counted')
  const users = globSync('src/**/*.ts', { cwd: HERE }).filter(f => /shared\/failing\.ts|\.\/failing\.ts/.test(readFileSync(join(HERE, f), 'utf8')))
  assert.deepEqual(users.sort(), ['src/server/admin.ts', 'src/shared/score.ts', 'src/web/admin.ts'])
})

test('the command reads a folder, also with a cut line, and without a world', () => {
  const dir = folder(), run = (...a: string[]) => spawnSync(process.execPath, [join(HERE, 'tools/failing.ts'), ...a], { env: { ...process.env, DATA_DIR: dir }, encoding: 'utf8' })
  assert.equal(run().status, 1)
  writeFileSync(join(dir, 'journal.jsonl'), [1, 2, 3].map(h => JSON.stringify(gather(h, 'reeds', NONE))).join('\n') + '\n{"id":9,"at":17')
  assert.match(run().stdout, /He tried to gather reeds.*3 times, since day 1, 08:00/); assert.equal((JSON.parse(run('json=yes').stdout) as unknown[]).length, 1); assert.equal(run('what').status, 1)
})
