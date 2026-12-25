/** New kinds of stuff: the table, its words, its checks and its file. */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, test, type TestContext } from 'node:test'
import { quiet } from './quick.ts'
import './tmp.ts'
import { knownOf, Matters, MOST_KNOWN } from '../src/server/matters.ts'
import { namesIn, parse, plainOf, some, STUFF, stuff, stuffIn } from '../src/shared/craft.ts'
import { mayReachHim } from '../src/shared/grow.ts'
import { checked, depthOf, HUES, isId, isOf, LIMITS, lookOf, Matter, MOST_BYTES, MOST_KINDS, SHAPES, wordsOf, type Kind, type MatterFile } from '../src/shared/matter.ts'
import { MATERIALS } from '../src/shared/nature.ts'
import type { Way } from '../src/shared/state.ts'

type New = Parameters<Matter['add']>[0]
/** The same chance each time. */
const chance = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32 }
const letters = (n: number) => [...n.toString(26)].map(c => String.fromCharCode(97 + parseInt(c, 26))).join('')
const NUMBERS = Object.keys(LIMITS).filter(p => p !== 'kg')
function some_(r: () => number, i: number): New {
  const k: Record<string, unknown> = { is: `made up ${letters(i)}`, shape: SHAPES[Math.floor(r() * SHAPES.length)], depth: Math.floor(r() * 9), of: ['clay', 'stone'], kg: 0.01 + r() * 3 }
  for (let n = 3 + Math.floor(r() * 8); n > 0; n--) { const p = NUMBERS[Math.floor(r() * NUMBERS.length)]!, [least, most] = LIMITS[p]!, v = least + r() * (most - least); k[p] = p === 'melts' || p === 'fires' ? Math.round(v) : v }
  if (r() < 0.7) k.hue = HUES[Math.floor(r() * HUES.length)]
  return k as New
}
const GLASS: New = { is: 'glass', shape: 'lump', depth: 2, of: ['~1', 'charcoal'], kg: 0.2, hard: 0.9, clear: 0.9, brittle: 0.9 }
const SAND: New = { is: 'sand', shape: 'grain', depth: 0, of: [], kg: 0.2, grain: 0.9, hue: 'white', melts: 4 }
/** It goes in, or the test is wrong. */
const put = (m: Matter, k: New, now: number): Kind => { const it = m.add(k, now); assert(it, k.is); return it }
const folder = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'matter-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
const an = (t: string) => `${/^[aeiou]/.test(t) ? 'an' : 'a'} ${t}`
const START = JSON.stringify(STUFF), open: Matter[] = []
const opened = (m: Matter) => { m.open(); open.push(m); return m }
afterEach(() => { for (const m of open.splice(0)) m.close(); assert.equal(JSON.stringify(STUFF), START) })

test('5000 kinds go in, each has words of its own, and the table opens fast', ctx => {
  const r = chance(1), m = new Matter(), all = Array.from({ length: MOST_KINDS }, (_, i) => put(m, some_(r, i), i))
  assert.equal(m.size, MOST_KINDS); assert.equal(new Set(all.map(k => k.id)).size, MOST_KINDS)
  assert.deepEqual([m.room, m.add(GLASS, 1), m.size], [0, undefined, MOST_KINDS]); assert.equal(put(m, some_(chance(1), 0), 1), all[0]) // one that is there is still found
  for (const k of all) {
    assert(isId(k.id)); assert.equal(m.byIs(k.is), k); assert.equal(m.byId(k.id), k)
    assert(JSON.stringify(k).length <= MOST_BYTES, JSON.stringify(k)); assert(mayReachHim(`You see ${an(k.one)}.`), k.one)
  }
  assert.equal(new Set(all.flatMap(k => [k.one, k.many])).size, 2 * MOST_KINDS)
  const ready = Array.from({ length: 5 }, () => new Matter(structuredClone(m.file))); let on: Matter | undefined
  const took = quiet(() => { on = ready.pop()!; on.open() }, 5, () => on!.close())
  ctx.diagnostic(`open() of ${MOST_KINDS} kinds: ${took.toFixed(0)} ms; ${(JSON.stringify(m.file).length / 1e6).toFixed(1)} MB; ${all.filter(k => / kind$/.test(k.one)).length} have a number word; longest: "${all.reduce((a, b) => (a.one.length > b.one.length ? a : b)).one}"`)
  assert(took < 50, `${took}`)
  const named = new Matter(structuredClone(m.file)); for (const k of all) named.name(k.id, `${letters(1e9 + parseInt(k.id.slice(1), 36))} of the long winter ice`.slice(0, 30))
  assert.deepEqual(named.file.kinds.filter(k => !k.named).map(k => k.one), [])
  assert(named.file.kinds.every(k => k.before && JSON.stringify(k).length <= MOST_BYTES), `${Math.max(...named.file.kinds.map(k => JSON.stringify(k).length))}`)
  opened(m)
  const t = performance.now()
  for (let i = 0; i < all.length; i += 7) { const k = all[i]!; assert.deepEqual(parse(`3 ${k.many}`), { what: k.id, n: 3 }, k.many); assert.equal(stuffIn(`${an(k.one)} by the fire`), k.id); assert.equal(stuffIn(plainOf(k.id)), k.id) }
  ctx.diagnostic(`stuffIn() with ${MOST_KINDS} kinds: ${((performance.now() - t) / 3 / (all.length / 7)).toFixed(2)} ms`)
  for (const w of ['stone', 'long grass', 'a lump of clay', 'two sticks']) assert(STUFF[stuffIn(w)!] && stuffIn(w)![0] !== '~', w)
})

test('every single kind is found by its words', () => {
  const r = chance(2), m = opened(new Matter())
  for (let i = 0; i < 400; i++) { const k = put(m, some_(r, i), i); assert.equal(stuff(k.id), k) }
  for (const k of m.file.kinds) for (const w of [k.one, k.many, plainOf(k.id)]) assert.equal(stuffIn(w), k.id, w)
})

test('two roads to the same real thing give the same kind', () => {
  const m = new Matter(), a = put(m, GLASS, 5), b = put(m, { ...GLASS, is: ' Glass ', hue: 'green', depth: 7 }, 9)
  assert.equal(a, b); assert.deepEqual([m.size, a.at, a.depth, a.one], [1, 5, 2, 'hard clear lump'])
  // The fixed table is the same land: nobody makes a second clay.
  assert.equal(put(m, { ...GLASS, is: 'clay' }, 9).id, 'clay'); assert.equal(m.size, 1)
  assert.equal(m.add({ ...GLASS, is: 'x-ray 3' }, 1), undefined); assert.equal(m.add({ ...GLASS, is: 'other', kg: NaN }, 1), undefined); assert.equal(m.size, 1)
  assert.equal(m.byIs('constructor'), undefined); assert.equal(m.byId('__proto__'), undefined)
})

test('the fixed kinds have a real identity, a depth and limits too', () => {
  const m = new Matter()
  for (const key of Object.keys(STUFF)) {
    const k = m.byIs(isOf(key))!
    assert.equal(k.id, key); assert.equal(m.byIs(key)!.id, key); assert.equal(m.byId(key), k)
    assert.equal(depthOf(key), (MATERIALS as readonly string[]).includes(key) ? 0 : 1)
    const c = checked(k); assert(typeof c !== 'string', `${key}: ${c}`)
    for (const [p, v] of Object.entries(STUFF[key]!)) { const now = (c as unknown as Record<string, unknown>)[p]; if (typeof v === 'number' ? Math.abs(v - Number(now ?? 0)) > 0.001 : v !== now) assert.fail(`${key} ${p}: ${v}, ${now}`) } // LIMITS cut nothing off
  }
  assert.equal(m.byIs('clay')!.sticky, 0.9); assert.equal(m.byIs('clay')!.fires, 2); assert.equal('fires' in STUFF.clay!, false); assert.equal(isOf('pot'), 'fired clay pot')
  assert.throws(() => isOf('~1'), /no kind/); assert.throws(() => depthOf('toString'), /no kind/)
  const g = put(opened(m), GLASS, 1); assert.deepEqual([isOf(g.id), depthOf(g.id)], ['glass', 2])
})

test('a wild kind comes inside the limits, or it says why not', () => {
  const r = chance(3), wild = [undefined, null, NaN, Infinity, -Infinity, -5, 0, 0.5, 1e9, 1e-9, '', 'lump', 'glass', '__proto__', 'x'.repeat(2000), true, [], [1, 'a', null], {}, 10n, Symbol('a'), () => 1]
  const keys = ['id', 'is', 'shape', 'depth', 'of', 'law', 'at', 'named', 'before', 'one', 'many', 'hue', 'kg', 'tool', 'other', ...NUMBERS]
  let good = 0
  for (let i = 0; i < 4000; i++) {
    const k: Record<string, unknown> = r() < 0.7 ? { ...some_(r, i) } : {}
    for (let n = Math.floor(r() * 5); n > 0; n--) k[keys[Math.floor(r() * keys.length)]!] = wild[Math.floor(r() * wild.length)]
    const c = checked(k as Partial<Kind>)
    if (typeof c === 'string') { assert(c.length > 5); continue }
    good++
    for (const [p, v] of Object.entries(c)) if (typeof v === 'number' && LIMITS[p]) assert(v >= LIMITS[p]![0] && v <= LIMITS[p]![1], `${p} ${v}`)
    assert(c.kg > 0 && c.kg <= (k.kg as number)); assert(SHAPES.includes(c.shape) && Number.isInteger(c.depth) && c.depth >= 0 && Number.isFinite(c.at) && !('other' in c))
    assert(JSON.stringify(c).length <= MOST_BYTES); assert(mayReachHim(`You see ${an(c.one)}.`), c.one)
    assert.deepEqual(checked(c), c) // a second look changes nothing
  }
  assert(good > 1000 && good < 4000, `${good}`)
  const trap = new Proxy({}, { get() { throw new Error('no') } })
  for (const bad of [null, undefined, 3, 'glass', [], trap]) assert.equal(typeof checked(bad as unknown as Partial<Kind>), 'string')
  // The reasons, one by one.
  for (const [more, why] of [[{ kg: 0 }, /weight/], [{ shape: 'cube' }, /shape/], [{ hue: 'pink' }, /colour/], [{ hard: 'yes' }, /"hard"/], [{ is: '' }, /what it is/], [{ id: 'mine' }, /id/]] as const) assert.match(checked({ ...GLASS, ...more } as Partial<Kind>) as string, why)
  // Of all properties at once the faintest go. The ones that make it food or let it melt stay.
  const full = checked({ ...GLASS, ...Object.fromEntries(NUMBERS.map((p, i) => [p, LIMITS[p]![1] * (0.301 + i / 60)])) }) as Kind
  assert(full.food && full.keeps && full.risk && full.melts !== undefined && full.glows && !full.long); assert(JSON.stringify(full).length <= MOST_BYTES)
  assert.equal((checked({ ...GLASS, melts: 0 }) as Kind).melts, 0); assert.equal((checked({ ...GLASS, kg: 0.12349 }) as Kind).kg, 0.1234); assert.equal((checked({ ...GLASS, kg: 0.0029 }) as Kind).kg, 0.0029)
})

test('the words come from what he can see, and what only a try shows is not in them', () => {
  const words = (k: object) => wordsOf({ one: '', many: '', kg: 0.2, shape: 'lump', ...k } as Kind)
  assert.deepEqual(words({ hard: 0.9, clear: 0.9 }), { one: 'hard clear lump', many: 'hard clear lumps' })
  assert.deepEqual(words({ shape: 'grain', hue: 'white' }), { one: 'handful of fine white grains', many: 'handfuls of fine white grains' })
  assert.equal(words({}).one, 'plain lump'); assert.equal(words({ hue: 'red', wet: 0.9, shape: 'drop' }).one, 'wet red drop'); assert.equal(words({ hue: 'clear' }).one, 'clear lump')
  const g = { hard: 0.9, hue: 'grey' }
  assert.deepEqual(words({ ...g, conducts: 1, pulls: 1, melts: 3, bites: 1, salt: 1, rings: 1, food: 9, risk: 1 }), words(g))
  const r = chance(4)
  for (let i = 0; i < 1000; i++) {
    const k = { ...some_(r, i), id: '~1', at: 0, one: '', many: '' } as Kind, w = wordsOf(k), look = lookOf(k)
    assert.deepEqual(wordsOf(structuredClone(k)), w)
    for (const t of [w.one, w.many]) { assert(mayReachHim(`You see ${t}.`), t); assert.deepEqual(namesIn(t), [], t); assert(!STUFF[t]) } // they name no thing that he can make
    assert(mayReachHim(look), look); assert(look.split('. ').length <= 2, look); assert(!/\b(should|could|try|maybe|can)\b/i.test(look), look)
  }
  assert.equal(lookOf(put(new Matter(), GLASS, 0)), 'It is hard. Light goes through it, and small bits break off at the edge.')
})

test('kinds that look the same get other words, also when nothing that he sees is different', () => {
  const m = new Matter(), add = (is: string, more: object = {}) => put(m, { ...GLASS, is, ...more }, 1).one
  assert.deepEqual([add('glass'), add('red glass', { hue: 'red' }), add('wire glass', { conducts: 1 }), add('same glass'), add('last glass')],
    ['hard clear lump', 'hard clear red lump', 'hard clear lump of a second kind', 'hard clear lump of a third kind', 'hard clear lump of a fourth kind'])
  opened(m); for (const k of m.file.kinds) assert.equal(stuffIn(`two ${k.many}`), k.id)
  // Hundreds of the same: still no digit, and "an eighth".
  const many = new Matter(); for (let i = 0; i < 1300; i++) put(many, { ...GLASS, is: `glass ${letters(i)}` }, i)
  const one = many.file.kinds.map(k => k.one); assert.equal(new Set(one).size, 1300); assert(one.every(w => mayReachHim(`You see a ${w}.`)))
  assert.deepEqual([one[7], one[20], one[99], one[1299]].map(w => w!.replace('hard clear lump of ', '')), ['an eighth kind', 'a twenty first kind', 'a one hundredth kind', 'a one thousand three hundredth kind'])
})

test('words that are given stay only when they are free and may reach him', () => {
  const m = opened(new Matter()), add = (is: string, one: string, many: string) => put(m, { ...GLASS, is, one, many }, 1).one
  assert.equal(add('sand', 'handful of sand', 'handfuls of sand'), 'handful of sand'); assert.equal(stuffIn('some sand'), '~1')
  assert.equal(add('other sand', 'heap of sand', 'heaps of sand'), 'hard clear lump')      // "sand" is another one
  assert.equal(add('mudstone', 'mud', 'muds'), 'hard clear lump of a second kind')          // "mud" is clay for him, and only craft.ts knows that
  assert.equal(add('third', 'model 3', 'models 3'), 'hard clear lump of a third kind'); assert.equal(stuffIn('mud'), 'clay')
})

test('he gives it a name, and the words from before still mean it', () => {
  const m = opened(new Matter()), g = put(m, GLASS, 1), s = put(m, SAND, 2)
  m.name(g.id, 'the Glim'); assert.deepEqual([m.byId(g.id)!.named, some(1, g.id), some(2, g.id), plainOf(g.id)], ['Glim', '1 lump of Glim', '2 lumps of Glim', 'Glim'])
  for (const w of ['glim', 'two glims', 'lump of glim', 'a hard clear lump', 'hard clear lumps']) assert.equal(stuffIn(w), g.id, w)
  assert.equal(m.byIs('glass'), m.byId(g.id))
  const taken = m.file
  for (const bad of ['glim', 'Glims', 'clay', 'rock', 'wood', 'stick', 'hard clear lump', 'it', 'two', 'the', '', '7', 'model', 'x'.repeat(31), '<b>']) m.name(s.id, bad)
  m.name('clay', 'glorp'); m.name('~zz', 'glorp'); m.name(g.id, 'Glim')
  assert.equal(m.file, taken); assert.equal(stuffIn('rock'), 'stone'); assert.equal(stuffIn('it is two'), undefined)
  m.name(s.id, 'sun-dust'); assert.equal(some(2, s.id), '2 handfuls of sun dust')
  // Another name later: the first words stay, the name in between is free again.
  m.name(g.id, 'ice stone'); assert.deepEqual([stuffIn('ice stone'), stuffIn('glim'), stuffIn('hard clear lump'), stuffIn('stone')], [g.id, undefined, g.id, 'stone'])
  assert.deepEqual(m.byId(g.id)!.before, ['hard clear lump', 'hard clear lumps'])
  m.name(s.id, 'glim'); assert.equal(m.byId(s.id)!.named, 'glim')
  // A new kind that looks as the named one did gets other words.
  assert.equal(put(m, { ...GLASS, is: 'clear salt' }, 3).one, 'hard clear lump of a second kind')
  const cup = put(m, { ...GLASS, is: 'glass cup', shape: 'vessel' }, 4); m.name(cup.id, 'sun cup'); assert.equal(some(2, cup.id), '2 sun cups')
  m.name(cup.id, 'cup of light'); assert.deepEqual([stuffIn('two cups of light'), stuffIn('the light')], [cup.id, undefined])
  // After a restart all is the same.
  m.close(); const again = opened(new Matter(JSON.parse(JSON.stringify(m.file)) as MatterFile))
  assert.deepEqual(again.file, m.file); assert.equal(stuffIn('a hard clear lump'), g.id); assert.equal(stuffIn('glim'), s.id)
  assert.equal(put(again, { ...GLASS, is: 'new' }, 9).id, '~5')
})

test('two worlds at the same time: the one that closes does not take the kinds of the other', () => {
  const a = opened(new Matter()), b = new Matter(); put(a, GLASS, 1); put(b, SAND, 1); opened(b)
  a.close(); assert.equal(stuff('~1').one, 'handful of fine white grains'); b.close(); assert.equal(stuff('~1'), undefined)
})

test('the file: none for an empty table, written only after a change, and read again as the same', t => {
  const dir = folder(t), file = join(dir, 'matter.json'), a = new Matters(dir)
  a.save(); a.matter.open(); a.matter.close(); a.save(); assert(!existsSync(file))
  const g = put(a.matter, GLASS, 1); assert(!existsSync(file)); a.save(); assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), a.matter.file)
  rmSync(file); put(a.matter, GLASS, 2); a.matter.name(g.id, 'clay'); a.save(); assert(!existsSync(file)) // nothing changed
  a.matter.name(g.id, 'glim'); a.save(); const was = statSync(file).mtimeMs
  const b = new Matters(dir); assert.deepEqual(b.matter.file, a.matter.file); b.save(); assert.equal(statSync(file).mtimeMs, was)
  assert.throws(() => new Matter({ v: 2, next: 1, kinds: [] } as unknown as MatterFile), /not known/)
})

test('he is told at most six lines, and they do not grow with the number of kinds', ctx => {
  const m = new Matter(), sand = put(m, SAND, 1), glass = put(m, { ...GLASS, of: [sand.id, 'charcoal'] }, 2), way = (key: string, of: string[], at = 1) => ({ key, by: 'tie', of, at, times: 1 }) as Way
  assert.deepEqual(knownOf({}, [], m), []); assert.deepEqual(knownOf({ stick: 2 }, [way('table', ['stick'])], m), []); assert.deepEqual(knownOf({ [glass.id]: 0 }, [], m), [])
  const line = 'Fine white grains and charcoal became a hard clear lump.'
  for (const have of [{ [glass.id]: 1 }, { [sand.id]: 3 }, { charcoal: 1 }]) assert.deepEqual(knownOf(have, [], m), [line])
  assert.deepEqual(knownOf({ [glass.id]: 1 }, [way('sign', ['board', glass.id]), way('fire', ['stick'])], m), [line, 'With boards and hard clear lumps you made a sign.'])
  // A real name is no key: it is found, but never said. A part that nobody knows makes no line.
  assert.deepEqual(knownOf({ [glass.id]: 1 }, [way('sign', ['quicklime', glass.id])], m), [line])
  put(m, { ...GLASS, is: 'pane', shape: 'sheet', of: ['glass'] }, 3); assert.equal(knownOf({ [glass.id]: 1 }, [], m)[1], 'Hard clear lumps became a hard clear sheet.')
  const lines = (n: number) => {
    const r = chance(5), w = new Matter()
    for (let i = 0; i < n; i++) put(w, { ...some_(r, i), of: i < 3 ? ['clay'] : ['clay', `~${1 + Math.floor(r() * 3)}`, 'stone', 'stick'] }, i)
    let out: string[] = []; const ways = Array.from({ length: 150 }, (_, i) => way('table', ['~1', 'stick'], i)), ms = quiet(() => { out = knownOf({ clay: 2, '~1': 1, '~3': 2 }, ways, w) })
    return { out, ms }
  }
  const few = lines(5), all = lines(MOST_KINDS)
  for (const o of [few, all]) { assert(o.out.length <= MOST_KNOWN && o.out.length > 2); for (const l of o.out) assert(mayReachHim(l) && !/\b(made up|should|could|try|maybe)\b/i.test(l), l) }
  assert(all.out.join('').length < 1000); assert(all.ms < 25, `${all.ms}`)
  ctx.diagnostic(`knownOf() with ${MOST_KINDS} kinds: ${all.ms.toFixed(1)} ms, ${all.out.join(' ').length} letters`)
})
