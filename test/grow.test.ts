/** The switches of "grow", the words that may reach him, and the door for new kinds of stuff. */
import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { forgetStuff, nameStuff, parse, some, STUFF, stuff, stuffIn } from '../src/shared/craft.ts'
import { BANNED, GROWS, grows, growsIn, mayReachHim, NEEDS, setGrow } from '../src/shared/grow.ts'
import { BEGUN } from '../src/shared/laws.ts'

const CLEAR = { one: 'hard clear lump', many: 'hard clear lumps', kg: 0.2 }
afterEach(() => { setGrow([]); forgetStuff('~t'); forgetStuff('~u') })

test('the switches: all off at first, a wrong word throws, and so does one without what it needs', () => {
  assert(GROWS.every(g => !grows(g)))
  assert.deepEqual([growsIn().size, growsIn('').size, growsIn(' , ').size], [0, 0, 0])
  assert.deepEqual([...growsIn('drive, matter')], ['drive', 'matter'])
  assert.equal(growsIn(GROWS.join(',')).size, GROWS.length)
  for (const bad of ['drives', 'Drive', 'drive matter', 'toString']) assert.throws(() => growsIn(bad), /is not one of/, bad)
  assert.throws(() => growsIn('judge,matter'), /"judge" needs "laws"/)
  for (const [g, all] of Object.entries(NEEDS)) for (const n of all) assert.throws(() => growsIn([g, ...all.filter(o => o !== n)].join(',')), /needs/, `${g} without ${n}`)
  assert.throws(() => growsIn('needs'), /"needs" needs "drive"/); assert.deepEqual([...growsIn('drive,needs')], ['drive', 'needs']); assert.deepEqual([...growsIn('pace')], ['pace'], 'pace needs nothing')
  setGrow(growsIn('drive')); assert(grows('drive') && !grows('matter'))
  setGrow([]); assert(!grows('drive'))
})

test('no digit, no software word and no strange sign may reach him', () => {
  for (const good of ['It is hard and clear.', "It breaks, and it doesn't bend.", 'Kåre sees ash.', BEGUN, 'A'.repeat(200)]) assert(mayReachHim(good), good)
  for (let n = 0; n < 10; n++) assert(!mayReachHim(`You see ${n} stones.`))
  const words = ['api', 'model', 'token', 'json', 'file', 'server', 'code', 'data', 'flag', 'version', 'schema', 'prompt', 'ai', 'bug', 'null', 'undefined', 'error', 'files', 'models', 'errors', 'NaN', 'Infinity']; assert(words.every(w => BANNED.test(w)))
  for (const w of words) for (const t of [`It has ${w} in it.`, `It has ${w.toUpperCase()} in it.`]) assert(!mayReachHim(t), t)
  assert(mayReachHim('The clay said nothing, and the rain fell.')) // "ai" inside a word is fine
  for (const bad of ['', 'Ash', 'it is hard.', ' It is hard.', 'It is hard!', 'It is <b>hard</b>.', 'It is hard.\nIt is clear.', 'A'.repeat(201)]) assert(!mayReachHim(bad), bad)
})

test('a new kind of stuff has words like the old ones, and goes away without a trace', () => {
  const was = JSON.stringify(STUFF), words = Object.entries(STUFF).flatMap(([k, s]) => [k, s.one, s.many]), meant = words.map(w => stuffIn(w))
  nameStuff('~t', CLEAR, ['ice stone'])
  assert.equal(stuff('~t'), CLEAR); assert.equal(some(2, '~t'), '2 hard clear lumps')
  assert.deepEqual(parse('2 hard clear lumps'), { what: '~t', n: 2 }); assert.deepEqual(parse('a Hard Clear Lump'), { what: '~t', n: 1 })
  assert.equal(stuffIn('an ice stone'), '~t') // the longest name goes first, so "stone" does not take it
  assert.equal(stuffIn('a stone'), 'stone')
  // The same key again: the old words are gone.
  nameStuff('~t', { ...CLEAR, one: 'glim', many: 'glims' })
  assert.deepEqual([stuffIn('hard clear lump'), stuffIn('ice stone'), stuffIn('two glims')], [undefined, 'stone', '~t'])
  // A word that another one has already keeps its meaning, and a kind without words is never meant.
  nameStuff('~u', { ...CLEAR, one: 'clay', many: 'glims' }, ['', '~'])
  assert.deepEqual([stuffIn('clay'), stuffIn('glims'), stuffIn(''), stuffIn('~u')], ['clay', '~t', undefined, undefined])
  forgetStuff('~t'); assert.equal(stuff('~t'), undefined); assert.equal(stuffIn('glims'), '~u')
  forgetStuff('~u'); forgetStuff('~u')
  assert.equal(JSON.stringify(STUFF), was); assert.deepEqual(words.map(w => stuffIn(w)), meant)
})

test('nobody changes the fixed table', () => {
  const stick = stuff('stick')
  assert.throws(() => forgetStuff('stick'), /fixed/); assert.throws(() => forgetStuff('dried fish'), /fixed/); assert.throws(() => nameStuff('stick', CLEAR), /fixed/)
  assert.equal(stuff('stick'), stick); assert.equal(stuffIn('hard clear lump'), undefined)
})
