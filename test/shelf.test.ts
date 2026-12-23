import assert from 'node:assert/strict'
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { forLife } from '../src/server/keep.ts'
import { Memory } from '../src/server/memory.ts'
import { Pages } from '../src/server/pages.ts'
import { Past } from '../src/server/past.ts'
import { heal, keep, layAway, restore, rightClock, setDeath } from '../src/server/revisions.ts'
import { outside } from '../src/server/window.ts'
import { World } from '../src/server/world.ts'
import { DAY, dayOf, HOUR } from '../src/shared/clock.ts'
import type { View } from '../src/shared/state.ts'
import { Virtual } from '../tools/virtual.ts'
import './home.ts' // always the same land

const START = Date.UTC(2027, 0, 1) + 9 * HOUR
const folder = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-shelf-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
const life = (t: TestContext, dir = folder(t), at = START) => { const c = new Virtual(at), w = new World(dir, c.now, c); t.after(() => w.stop()); if (at === START) { w.state.born = START; w.state.woke = START } return { dir, c, w } }
const kB = (f: string) => statSync(f).size / 1000

test('the diary of years stays whole, and the file that is written at each change stays small', t => {
  const { dir, w } = life(t)
  for (let i = 0; i < 400; i++) w.writeDiary(`Entry ${i}. ${'I looked at the water. '.repeat(10)}`)
  assert.equal(w.diary.length, 400); assert.equal(new Set(w.diary.map(e => e.text)).size, 400)
  assert(w.state.diary.length <= 60 && kB(join(dir, 'world.json')) < 60, `${kB(join(dir, 'world.json'))} kB`)
  w.stop()
  const again = life(t, dir, START + HOUR).w
  assert.deepEqual(again.diary.map(e => e.text.split('.')[0]), Array.from({ length: 400 }, (_, i) => `Entry ${i}`))
})

test('a life that has all of its diary in the state brings it over at the start, and a cut on the way loses nothing', t => {
  const o = life(t); o.w.save(); o.w.stop()
  const file = join(o.dir, 'world.json'), s = JSON.parse(readFileSync(file, 'utf8')); s.diary = Array.from({ length: 300 }, (_, i) => ({ at: START + i, text: `e${i}`, wrote: false })); writeFileSync(file, JSON.stringify(s))
  // The lines went to the new file, one was cut, and the small file is still the old one.
  appendFileSync(join(o.dir, 'diary-old.jsonl'), s.diary.slice(0, 40).map((e: object) => JSON.stringify(e)).join('\n').slice(0, -9))
  const b = life(t, o.dir, START + HOUR); assert.deepEqual(b.w.diary.map(e => e.text), s.diary.map((e: { text: string }) => e.text)); assert(b.w.state.diary.length <= 60); b.w.save(); b.w.stop()
  assert.equal(life(t, o.dir, START + 2 * HOUR).w.diary.length, 300)
})

test('he can turn back in his diary, and he reads only whole pages', t => {
  const { w, c } = life(t)
  w.making.pages.write('A page', 'x', 1, c.now())
  for (let d = 0; d < 60; d++) if (d !== 30) w.state.diary.push({ at: START + d * DAY, text: `Entry ${d}. ${'I looked at the water. '.repeat(20)}`, wrote: true })
  w.state.diary = w.state.diary.slice()
  const last = w.readDiary(), early = w.readDiary(1), none = w.readDiary(31), after = w.readDiary(99)
  assert.match(last, /^The page before these is from day 4\d, and the first one is from day 1\.\nday 4\d, /); assert.match(last, /Entry 59/)
  assert.match(early, /^day 1, .*Entry 0\./); assert.match(early, /\nThe next page is from day 1\d\.$/)
  assert.match(none, /^There is no page from day 31\.\n[\s\S]*Entry 31/); assert.equal(after, 'Nothing stands in it from day 99 or later. The last page is from day 60.')
  for (const l of last.split('\n').slice(1)) assert.match(l, /^day \d+, .*water\. ?$/)
  assert(last.length < 6300)
})

test('there is no end to writing: old texts are found and go on, and their file stays small', t => {
  const dir = folder(t), p = new Pages(dir)
  for (let i = 0; i < 700; i++) assert.equal(p.write(`Text ${i}`, `Words about ${i}. ${'The lake is still. '.repeat(40)}`, 0.5, START + i), 'new')
  assert(kB(join(dir, 'pages.json')) < 75, `${kB(join(dir, 'pages.json'))}`); assert.equal(p.all.length, 700)
  assert.equal(p.write('text 3', 'More.', 0.6, START + 1000), 'more'); p.rename(p.find('Text 4')!, 'Four'); p.lay(p.find('Text 5')!)
  for (let i = 700; i < 1000; i++) p.write(`Text ${i}`, 'The lake is still. '.repeat(40), 0.5, START + 1000 + i)
  p.rename(p.find('Four')!, 'Text 4')
  for (let i = 1000; i < 1200; i++) p.write(`Text ${i}`, 'The lake is still. '.repeat(40), 0.5, START + 1000 + i)
  const b = new Pages(dir)
  assert.equal(b.all.length, 1200); assert.equal(new Set(b.all.map(o => o.id)).size, 1200)
  assert.match(b.find('Text 3')!.text, /Words about 3\.[\s\S]*More\.$/); assert(b.find('Text 4') && !b.find('Four')); assert.equal(b.open!.title, 'Text 5')
})
test('with very many texts he sees those on top, and a word leads him to an old one', t => {
  const { w } = life(t)
  for (let i = 0; i < 300; i++) w.making.pages.write(`Text ${i}`, i === 7 ? 'The otter came to me.' : 'The lake is still. '.repeat(20), 0.5, START + i)
  const all = w.making.read(), found = w.making.read('otter')
  assert(all.length < 1200 && all.includes('"Text 299"') && !all.includes('"Text 100"')); assert.match(all, /Older ones lie under them, and the oldest is "Text 0"\.$/)
  assert.match(found, /These words stand in: "Text 7"\./); assert.match(w.making.read('Text 7'), /The otter came/)
})

test('old dreams, old pictures of himself and old wishes stay, and leave the files that are saved often', t => {
  const dir = folder(t), m = new Memory(dir)
  for (let i = 0; i < 300; i++) { m.night(START + i * DAY, START + i * DAY + 1, `dream ${i}`, `I am ${i}`); const w = m.wishes.add(`wish ${i}`, '', START + i * DAY, START)!; m.wishes.end(w, 'done', START + i * DAY + 5) }
  const b = new Memory(dir), f = JSON.parse(readFileSync(join(dir, 'memory.json'), 'utf8'))
  assert.deepEqual([b.dreams.length, b.selves.length, b.self, b.wishes.all.length], [300, 300, 'I am 299', 300]); assert(f.dreams.length <= 40 && f.selves.length <= 40)
  assert.deepEqual([b.dreams[0]!.text, b.dreams.at(-1)!.text], ['dream 0', 'dream 299'])
  assert(JSON.parse(readFileSync(join(dir, 'wishes.json'), 'utf8')).wishes.length <= 61)
})

test('a full disk takes nothing away: what cannot move stays where it is', t => {
  const { dir, w } = life(t)
  for (let i = 0; i < 60; i++) w.writeDiary(`e${i}`)
  const say = console.error; console.error = () => {}; t.after(() => { console.error = say; forLife(undefined) })
  forLife({ mine() { throw new Error('full') } })
  for (let i = 60; i < 80; i++) w.writeDiary(`e${i}`)
  assert.equal(w.diary.length, 80); assert.equal(w.state.diary.length, 80); assert(!existsSync(join(dir, 'diary-old.jsonl')))
  forLife({ mine() {} }); w.writeDiary('last'); assert.equal(w.diary.length, 81); assert(w.state.diary.length <= 60 && existsSync(join(dir, 'diary-old.jsonl')))
})

test('the old pages are a part of him: they come back with a copy, a lost one is put back, they go to the archive, and their times go back with the clock', t => {
  const o = life(t); for (let i = 0; i < 100; i++) o.w.writeDiary(`e${i}`)
  o.w.save(); const name = keep(o.dir, 'by-hand', START + 1), old = join(o.dir, 'diary-old.jsonl'), was = readFileSync(old, 'utf8')
  for (let i = 100; i < 200; i++) o.w.writeDiary(`e${i}`)
  o.w.save(); o.w.stop(); restore(o.dir, name, START + 2)
  assert.equal(readFileSync(old, 'utf8'), was)
  rmSync(old); assert.match(heal(o.dir, START + 3)!, /diary-old\.jsonl was lost/); assert.equal(readFileSync(old, 'utf8'), was)
  const ahead = JSON.parse(was.split('\n').filter(Boolean)[0]!), world = JSON.parse(readFileSync(join(o.dir, 'world.json'), 'utf8')); world.body.at = START + 5 * DAY; writeFileSync(join(o.dir, 'world.json'), JSON.stringify(world)); writeFileSync(old, JSON.stringify({ ...ahead, at: START + 5 * DAY }) + '\n{"cut')
  rightClock(o.dir, START + 4); const [first, cut] = readFileSync(old, 'utf8').split('\n'); assert.equal(JSON.parse(first!).at, START + 4); assert.equal(cut, '{"cut')
  setDeath(o.dir, { at: START + 5, why: 'age' }); const [place] = layAway(o.dir)
  assert(existsSync(join(place!, 'diary-old.jsonl')) && !existsSync(old))
})

test('a day of the past does not hold the whole diary again, and a window gets only the last page that he wrote', t => {
  const { dir, w, c } = life(t); w.making.pages.write('A page', 'x', 1, START)
  for (let i = 0; i < 600; i++) w.writeDiary(`Entry ${i}. ${'I went to the lake and looked at the water. '.repeat(6)}`)
  const past = new Past(dir, () => ({ name: '', state: w.state, page: null }), v => outside({ ...v, now: 0, cost: null } as View), w)
  past.note()
  const file = join(dir, 'past', `${dayOf(c.now())}.jsonl`)
  assert(kB(file) < 60, `${kB(file)} kB`); assert.equal(w.diary.length, 600)
  const seen = outside({ now: c.now(), name: '', state: w.state, cost: null, page: null } as unknown as View).state
  assert.equal(seen.diary.length, 1); assert.match(seen.diary[0]!.text, /^Entry 599/)
})
