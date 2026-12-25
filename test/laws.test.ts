/** Laws as data: keys, matching, weight, order, thousands of them, and the book of one world. */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import './tmp.ts'
import { ACTIONS } from '../src/shared/craft.ts'
import { CANON_LAWS } from '../src/shared/canon.ts'
import { apply, comesOf, covers, find, heatOf, keyOf, kindFrom, lawful, real, sumOf, TOO_LITTLE, worthOf, type Around, type Law, type Output, type Question } from '../src/shared/laws.ts'
import { LIMITS, MOST_KINDS, SHAPES, type Heat, type Prop } from '../src/shared/matter.ts'
import { LawBook, MOST_OPEN } from '../src/server/lawbook.ts'
import { table } from './laws/table.ts'

const T = table(), kindOf = T.kindOf
const AT: Around = { heat: 0, water: false, air: 'open', light: true }
const ask = (act: Law['act'], of: Record<string, number>, around: Partial<Around> = {}): Question => ({ act, of: Object.entries(of).map(([is, n]) => ({ is, n, kg: kindOf(is)?.kg ?? 1, props: {} })), around: { ...AT, ...around } })
const LAW: Law = { id: 'j:1', v: 1, act: 'press', inputs: [{ as: 'a', is: 'clay', n: 2 }, { as: 'b', is: 'sand', n: 1 }], around: {}, hours: 0.5, gives: [{ is: 'stiff clay', n: 2, make: { props: { kg: 1.2, sticky: 0.5 }, shape: 'lump' } }], sees: 'It gets stiff.', source: 'judge', on: true, at: 0, used: 0 }
const chance = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }

test('the same question has the same key, and another one has another', () => {
  const q = ask('press', { clay: 2, sand: 1, ash: 3 }), key = keyOf(q)
  assert.equal(keyOf({ ...q, of: [...q.of].reverse() }), key)
  assert.equal(keyOf(ask('press', { ash: 1, sand: 9, clay: 1 })), key) // how many is no other question
  assert.equal(keyOf({ ...q, of: [...q.of, q.of[0]!] }), key)
  assert.equal(keyOf(ask('press', { ashes: 1, sand: 1, clay: 1 })), key) // another word for the same
  const others = [ask('rub', { clay: 2, sand: 1, ash: 3 }), ask('press', { clay: 2, sand: 1 }), ...[{ heat: 1 }, { water: true }, { air: 'closed' }, { vessel: 'fired clay pot' }].map(a => ({ ...q, around: { ...q.around, ...a } as Around })), ask('press', { 'clay sand': 1, ash: 1 })]
  for (const a of [{ light: false }, { air: 'blown' }] as Partial<Around>[]) assert.equal(keyOf({ ...q, around: { ...q.around, ...a } }), key) // blown air changes only a fire
  const fire = (air: Around['air']) => keyOf({ ...q, around: { ...q.around, heat: 3, air } }); assert.notEqual(fire('blown'), fire('open'))
  assert.equal(new Set([key, ...others.map(keyOf)]).size, others.length + 1)
})

test('a law covers what it names, all of it and nothing else', () => {
  const rounds = (l: Law, of: Record<string, number>, a: Partial<Around> = {}) => covers(l, ask('press', of, a), kindOf)?.rounds
  assert.equal(rounds(LAW, { clay: 2, sand: 1 }), 1); assert.equal(rounds(LAW, { sand: 5, clay: 7 }), 3)
  assert.equal(rounds(LAW, { clay: 1, sand: 1 }), undefined); assert.equal(rounds(LAW, { clay: 2 }), undefined)
  assert.equal(rounds(LAW, { clay: 2, sand: 1, ash: 1 }), undefined, 'one thing too many is another question')
  assert.equal(covers(LAW, ask('rub', { clay: 2, sand: 1 }), kindOf), undefined)
  const stays: Law = { ...LAW, inputs: [LAW.inputs[0]!, { ...LAW.inputs[1]!, stays: true }] }
  assert.equal(rounds(stays, { clay: 8, sand: 1 }), 4, 'what stays does not run out')
  const near: Law = { ...LAW, around: { heat: [2, 3], water: false, air: ['open', 'blown'], vessel: [{ prop: 'tight', least: 0.8 }], light: true } }
  const good: Partial<Around> = { heat: 2, vessel: 'fired clay pot' }
  assert.equal(rounds(near, { clay: 2, sand: 1 }, good), 1)
  for (const bad of [{ heat: 1 }, { heat: 4 }, { water: true }, { air: 'closed' }, { vessel: undefined }, { vessel: 'stick' }, { light: false }] as Partial<Around>[]) assert.equal(rounds(near, { clay: 2, sand: 1 }, { ...good, ...bad }), undefined, JSON.stringify(bad))
  assert.equal(rounds({ ...LAW, around: { vessel: [] } }, { clay: 2, sand: 1 }, { vessel: 'fish' }), 1, 'a fish is no vessel')
  assert.equal(rounds({ ...LAW, around: { vessel: [] } }, { clay: 2, sand: 1 }), 1); assert.equal(rounds({ ...LAW, around: { vessel: [] } }, { clay: 2, sand: 1 }, { vessel: 'fired clay pot' }), undefined)
  // Two patterns that the first thing also fits: the search goes back and finds the other way round.
  const two: Law = { ...LAW, inputs: [{ as: 'any', n: 1, needs: [{ prop: 'kg', least: 0 }] }, { as: 'soft', n: 1, needs: [{ prop: 'sticky', least: 0.5 }] }], gives: [{ is: 'soft {any}', n: 1, make: { from: 'any', props: {}, shape: 'lump' } }] }
  assert.equal(rounds(two, { clay: 1, sand: 1 }), 1)
  // Several kinds are one input only when the law says so, and they count together.
  const heap: Law = { ...LAW, inputs: [{ as: 'wood', n: 3, mixed: true, needs: [{ prop: 'burns', least: 0.3 }] }], gives: [{ is: 'ash', n: 1, share: 0.05 }] }
  assert.equal(rounds(heap, { stick: 4, pole: 2 }), 2)
  assert.equal(rounds({ ...heap, inputs: [{ as: 'wood', n: 3, needs: [{ prop: 'burns', least: 0.3 }] }] }, { stick: 4, pole: 2 }), undefined, 'two kinds together can be another question')
  assert.deepEqual(apply(heap, ask('press', { stick: 4, pole: 2 }), 2, kindOf).uses, { pole: 2, stick: 4 })
})

test('what a law gives is worked out: names, numbers, hue, weight, hours', () => {
  const two = apply(LAW, ask('press', { clay: 5, sand: 2 }), 2, kindOf)
  assert.deepEqual([two.uses, two.gives.map(g => [g.is, g.n]), two.hours, two.sees], [{ clay: 4, sand: 2 }, [['stiff clay', 4]], 1, 'It gets stiff.'])
  assert.throws(() => apply(LAW, ask('press', { clay: 5, sand: 2 }), 3, kindOf)); assert.throws(() => apply(LAW, ask('press', { clay: 5, sand: 2 }), 0, kindOf)); assert.throws(() => apply(LAW, ask('hit', { clay: 5, sand: 2 }), 1, kindOf))
  // A law that says too much gives less: a new kind gets lighter, and of a known one fewer pieces come.
  const much = apply({ ...LAW, gives: [{ ...LAW.gives[0]!, n: 4 }] }, ask('press', { clay: 2, sand: 1 }), 1, kindOf).gives[0]!; assert.equal(much.n, 4); assert(Math.abs(much.make!.props.kg! - 2.9 / 4) < 1e-9)
  assert.deepEqual(apply({ ...LAW, gives: [{ is: 'flat stone', n: 9 }] }, ask('press', { clay: 2, sand: 1 }), 1, kindOf).gives, [{ is: 'flat stone', n: 1 }])
  const dry: Law = { ...LAW, act: 'dry', inputs: [{ as: 'it', n: 1, needs: [{ prop: 'wet', least: 0.1 }] }], gives: [{ is: 'dried {it}', n: 1, make: { from: 'it', props: { wet: 0, sticky: 0 }, shape: 'plate' } }] }
  const r = apply(dry, ask('dry', { clay: 3 }), 3, kindOf), k = kindFrom(r.gives[0]!, r.uses, kindOf, dry.id)!
  assert.equal(r.hours, 0.5, 'three lumps dry at the same time')
  assert.deepEqual(k, { is: 'dried clay', kg: 1.2, tight: 0.7, heavy: 0.6, holdsHeat: 0.6, fires: 2, dye: 0.2, hue: 'brown', shape: 'plate', depth: 1, of: ['clay'], law: 'j:1' })
  // A share follows the weight: a log gives more than a stick, and one stick gives too little.
  const burn: Law = { ...LAW, act: 'burn', inputs: [{ as: 'it', n: 1, needs: [{ prop: 'burns', least: 0.3 }] }], gives: [{ is: 'ash', n: 1, share: 0.01 }] }
  assert.deepEqual(apply(burn, ask('burn', { log: 1 }), 1, kindOf).gives, [{ is: 'ash', n: 2 }])
  const less = apply(burn, ask('burn', { stick: 1 }), 1, kindOf); assert.deepEqual(less.gives, []); assert(less.sees.endsWith(TOO_LITTLE))
  // A tool stays a flag in a kind.
  const same: Law = { ...LAW, inputs: [{ as: 'it', n: 1, needs: [{ prop: 'tool', least: 1 }] }], gives: [{ is: 'old {it}', n: 1, make: { from: 'it', props: {}, shape: 'rod' } }] }, s = apply(same, ask('press', { spear: 1 }), 1, kindOf)
  assert.equal(kindFrom(s.gives[0]!, s.uses, kindOf, 'j:1')!.tool, true); assert.equal(kindFrom({ is: 'ash', n: 1 }, {}, kindOf, 'j:1'), undefined)
})

test('what is not lawful cannot be a law', () => {
  assert.equal(lawful(LAW, kindOf), true)
  const g = LAW.gives[0]!, make = g.make!, i = LAW.inputs[0]!
  const bad: [string, Partial<Law>][] = [
    ['id', { id: 'c:1' }], ['act', { act: 'fly' as Law['act'] }], ['hours', { hours: 0 }], ['hours', { hours: NaN }], ['hours', { hours: 1e4 }], ['digit', { sees: 'You get 2 lumps.' }], ['word', { sees: 'It is an error.' }],
    ['no input', { inputs: [] }], ['half', { inputs: [{ ...i, n: 1.5 }] }], ['nobody knows it', { inputs: [{ as: 'a', is: 'unicorn', n: 1 }] }], ['twice', { inputs: [i, { ...i, as: 'z' }] }], ['same part', { inputs: [i, i] }],
    ['anything', { inputs: [{ as: 'a', n: 1, needs: [] }] }], ['prop', { inputs: [{ as: 'a', n: 1, needs: [{ prop: 'magic' as Prop, least: 1 }] }] }], ['never met', { inputs: [{ as: 'a', n: 1, needs: [{ prop: 'hard', least: 1, most: 0 }] }] }],
    ['heat', { around: { heat: [3, 2] } }], ['heat', { around: { heat: [0, 9 as Heat] } }], ['air', { around: { air: [] } }],
    ['heavier', { gives: [{ ...g, n: 3 }] }], ['no weight', { gives: [{ ...g, make: { ...make, props: {} } }] }], ['over the limit', { gives: [{ ...g, make: { ...make, props: { kg: 1, hard: 2 } } }] }], ['prop', { gives: [{ ...g, make: { ...make, props: { kg: 1, toString: 1 } as never } }] }],
    ['shape', { gives: [{ ...g, make: { ...make, shape: 'cube' as never } }] }], ['no make', { gives: [{ is: 'mithril', n: 1 }] }], ['name', { gives: [{ ...g, is: 'Clay No 5' }] }], ['part', { gives: [{ ...g, is: 'dried {x}' }] }], ['from', { gives: [{ ...g, make: { ...make, from: 'x' } }] }],
    ['share', { gives: [{ is: 'ash', n: 1, share: 0.6 }, { is: 'sand', n: 1, share: 0.6 }] }], ['share', { gives: [{ is: 'ash', n: 1, share: -1 }] }], ['too many', { gives: Array.from({ length: 5 }, () => ({ is: 'ash', n: 1 })) }],
    ['canon with a name', { id: 'c:x', source: 'canon' }],
    ['a pattern without a share', { inputs: [{ as: 'a', n: 1, needs: [{ prop: 'hard', least: 0.5 }] }], gives: [{ is: 'ash', n: 1 }] }],
    ['made from what stays', { inputs: [{ as: 'a', n: 1, stays: true, needs: [{ prop: 'hard', least: 0.5 }] }], gives: [{ is: 'new {a}', n: 1, make: { from: 'a', props: {}, shape: 'lump' } }] }],
    ['a share of nothing', { inputs: [{ ...i, stays: true }], gives: [{ is: 'ash', n: 1, share: 0.1 }] }],
    ['two of one', { inputs: [{ as: 'a', n: 1, needs: [{ prop: 'hard', least: 0.5 }] }], gives: ['new {a}', 'old {a}'].map(is => ({ is, n: 1, make: { from: 'a', props: {}, shape: 'lump' as const } })) }],
  ]
  for (const [why, o] of bad) assert.equal(typeof lawful({ ...LAW, ...o }, kindOf), 'string', `${why}: ${JSON.stringify(o)}`)
  assert.equal(lawful({ ...LAW, gives: [] }, kindOf), true, 'nothing comes of it is an answer')
})

test('ten thousand made-up laws never give more than they took, lawful or not, and none of them throws', () => {
  const r = chance(7), pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)]!, is = T.all().map(k => k.is), props = Object.keys(LIMITS) as Prop[]
  let much = 0, good = 0
  for (let n = 0; n < 10_000; n++) {
    const names = [...new Set([pick(is), pick(is), pick(is)])].slice(0, 1 + Math.floor(r() * 3)), pattern = r() < 0.5
    const inputs: Law['inputs'] = names.map((is, k) => ({ as: `p${k}`, n: 1 + Math.floor(r() * 3), ...(pattern ? { needs: [{ prop: 'kg' as Prop, least: 0 }] } : { is }), ...(r() < 0.2 && { stays: true as const }) }))
    const gives: Output[] = Array.from({ length: Math.floor(r() * 4) }, (_, k) => r() < 0.3 ? { is: pick(is), n: 1 + Math.floor(r() * 4), ...(r() < 0.6 && { share: r() * 0.7 }) }
      : { is: r() < 0.5 ? `new {p${Math.floor(r() * names.length)}}` : `thing ${'abcd'[k]}`, n: 1 + Math.floor(r() * 4), ...(r() < 0.4 && { share: r() * 0.7 }), make: { props: { ...(r() < 0.6 && { kg: r() * 2 }), ...(r() < 0.4 && { food: r() * 40, fuel: r() * 10 }), [pick(props)]: r() }, shape: pick(SHAPES), ...(r() < 0.5 && { from: `p${Math.floor(r() * names.length)}` }) } })
    const l: Law = { ...LAW, act: pick(ACTIONS), inputs, gives }, q = ask(l.act, Object.fromEntries(names.map(is => [is, 3 + Math.floor(r() * 20)])))
    const c = covers(l, q, kindOf); assert(c, 'it was made to fit')
    if (lawful(l, kindOf) === true) good++
    const a = apply(l, q, c.rounds, kindOf), worth = (is: string, g?: Output) => worthOf(kindOf(is) ?? g!.make!.props)
    const into = sumOf(Object.entries(a.uses).map(([is, n]) => ({ n, worth: worth(is) }))), out = sumOf(a.gives.map(g => ({ n: g.n, worth: worth(g.is, g) })))
    for (const w of ['kg', 'food', 'fuel'] as const) assert(out[w] <= into[w] * (1 + 1e-6) + 1e-6, `${w}: ${out[w]} out of ${into[w]} by ${JSON.stringify(l)}`)
    assert(a.gives.every(g => Number.isInteger(g.n) && g.n > 0))
    for (const [is, n] of Object.entries(a.uses)) assert(n <= q.of.find(o => o.is === is)!.n)
    if (a.gives.length < gives.length) much++
  }
  assert(much > 1000 && good > 500, `${much} cut, ${good} lawful`)
})

test('two laws that give the same new thing with another weight: both go on, and none throws', () => inFolder(dir => {
  const { matter: m } = table(), book = new LawBook(dir, m), law = (is: string, kg: number) => book.add({ ...NEW, inputs: [{ as: 'a', is, n: 1 }], gives: [{ is: 'frit', n: 1, make: { props: { kg }, shape: 'lump' } }] })
  assert(typeof law('magnetite', 2) !== 'string'); assert(typeof law('gravel', 0.2) !== 'string')
  assert.deepEqual(book.work(ask('press', { magnetite: 1 }), 0)!.gives, { [m.byIs('frit')!.id]: 1 })
  const sand = book.work(ask('press', { gravel: 1 }), 0)!; assert.deepEqual(sand.gives, {}); assert(sand.sees.endsWith(TOO_LITTLE))
  assert.deepEqual(book.work(ask('press', { magnetite: 1, clay: 1 }), 0), undefined)
}))

test('a full table is an answer: nothing comes of it, and nothing is used', () => inFolder(dir => {
  const { matter: m } = table(), book = new LawBook(dir, m), letters = (n: number) => [...n.toString(26)].map(c => String.fromCharCode(97 + parseInt(c, 26))).join('')
  for (let i = 0; m.room > 0; i++) m.add({ is: `made up ${letters(i)}`, kg: 1, shape: 'lump', depth: 1, of: [] }, 0)
  assert(book.find(ask('dry', { clay: 2 }))); assert.equal(book.work(ask('dry', { clay: 2 }), 0), undefined); assert.equal(m.size, MOST_KINDS)
  assert.deepEqual(book.work(ask('burn', { log: 1 }, { heat: 2 }), 0)!.gives, { [m.byIs('ash')!.id]: 2 }, 'what the world has already still comes')
}))

test('no thing comes of what does not hold it', () => {
  const can = (is: string, act: Law['act'], from: string[], heat: Heat = 0) => comesOf(is, act, from, heat, kindOf)
  for (const [is, act, from, heat] of [['fish', 'hit', ['stone']], ['iron axe', 'cut', ['log']], ['copper', 'burn', ['sand', 'charcoal'], 5], ['fired clay pot', 'press', ['clay']], ['fired clay pot', 'press', ['dry clay pot']], ['cooked fish', 'cook', ['roots'], 2], ['stone axe', 'tie', ['stick', 'vine']], ['cloth', 'weave', ['log']], ['clay', 'press', ['sand']], ['stick', 'cut', ['stone']], ['bread', 'press', ['seeds']], ['ash', 'rub', ['log']], ['nuts', 'press', ['seeds']], ['charcoal', 'burn', ['stone'], 2]] as [string, Law['act'], string[], Heat?][]) assert.equal(typeof can(is, act, from, heat), 'string', `${is} from ${from}`)
  for (const [is, act, from, heat] of [['iron', 'burn', ['magnetite', 'charcoal'], 5], ['copper', 'burn', ['malachite', 'charcoal'], 4], ['fired clay pot', 'burn', ['dry clay pot'], 2], ['broken fired clay pot', 'hit', ['fired clay pot', 'stone']], ['cooked fish', 'cook', ['fish'], 2], ['stone axe', 'tie', ['sharp stone', 'stick', 'rope']], ['cloth', 'weave', ['thread']], ['wax', 'press', ['resin']], ['iron ore', 'cut', ['stone']], ['stick', 'cut', ['stick', 'stone']]] as [string, Law['act'], string[], Heat?][]) assert.equal(can(is, act, from, heat), true, `${is} from ${from}`)
})

test('canon goes before local, the more exact law first, and a law that is off is not found', () => {
  const near = (id: string, o: Partial<Law> = {}): Law => ({ ...LAW, id, ...o }), q = ask('press', { clay: 2, sand: 1 }), need = (p: Prop, least: number) => ({ prop: p, least })
  const canon = near('c:x', { source: 'canon', inputs: [{ as: 'a', n: 1, needs: [need('sticky', 0.5)] }, { as: 'b', n: 1, needs: [need('grain', 0.5)] }] })
  const exact = near('c:y', { source: 'canon', inputs: [{ as: 'a', n: 1, needs: [need('sticky', 0.5), need('tight', 0.5)] }, { as: 'b', n: 1, needs: [need('grain', 0.5)] }] })
  const local = near('j:1'), closer = near('j:2', { around: { water: false } }), owner = near('o:3', { source: 'owner' })
  for (const all of [[local, canon, closer, exact, owner], [exact, owner, closer, canon, local]]) {
    const laws = all.map(l => ({ ...l })), got = () => find(laws, q, kindOf)?.law, order: string[] = []
    for (let l = got(); l; l = got()) { order.push(l.id); l.on = false } // the same list: a switch counts at once
    assert.deepEqual(order, ['c:y', 'c:x', 'j:2', 'o:3', 'j:1'])
  }
  assert.equal(find([], q, kindOf), undefined)
})

test('five thousand laws of one world: the right one is found, and only a few of them are looked at', () => {
  // The count of the laws that it looks at, and no clock: a busy computer is no slower search. Each law that it looks at is asked if it is on.
  let looked = 0
  const kinds = T.all().map(k => k.is), seen = new Set<string>(), qs: Question[] = [], r = chance(3), counts = (l: Law): Law => { const { on, ...rest } = l; return Object.defineProperty(rest as Law, 'on', { enumerable: true, get: () => { looked++; return on } }) }, laws: Law[] = CANON_LAWS.map(counts)
  while (laws.length < CANON_LAWS.length + 5000) {
    const [a, b, c] = [0, 0, 0].map(() => kinds[Math.floor(r() * kinds.length)]!) as [string, string, string], act = ACTIONS[laws.length % 3]!, key = [act, ...[a, b, c].sort()].join()
    if (new Set([a, b, c]).size < 3 || seen.has(key)) continue
    seen.add(key)
    laws.push(counts({ ...LAW, id: `j:${laws.length}`, act, inputs: [a, b, c].map((is, k) => ({ as: `p${k}`, is, n: 1 })), gives: [] }))
    qs.push(ask(act, { [c]: 1, [a]: 2, [b]: 1 }))
  }
  let most = 0
  for (const [k, q] of qs.entries()) { const was = looked; assert.equal(find(laws, q, kindOf)?.law, laws[CANON_LAWS.length + k]); most = Math.max(most, looked - was) }
  const each = looked / qs.length
  assert(each > 0, 'the count works')
  looked = 0; assert.equal(find(laws, ask('tie', { stick: 1, 'red earth': 1 }), kindOf), undefined)
  console.log(`# of 5000 laws it looks at ${each.toFixed(0)}, at most ${most}, and at ${looked} when there is none`)
  assert(each < 100 && most < 250 && looked < 250, `${each}, ${most}, ${looked}`)
})

test('the heat follows from what stands there', () => {
  const at = (o: Partial<Parameters<typeof heatOf>[0]>) => heatOf({ fire: true, coal: false, walls: 0, blown: false, sun: 0, ...o })
  assert.deepEqual([at({ fire: false }), at({ fire: false, sun: 1 }), at({}), at({ walls: 0.6 }), at({ walls: 0.6, blown: true }), at({ walls: 0.6, blown: true, coal: true })], [0, 1, 2, 3, 4, 5])
  assert.deepEqual([at({ blown: true }), at({ coal: true }), at({ coal: true, blown: true }), at({ walls: 0.2, blown: true }), at({ fire: false, coal: true, walls: 1, blown: true })], [2, 2, 3, 2, 0])
})

// ---- the book

const { matter } = T
const NEW = (({ id: _, used: __, on: ___, ...l }) => l)(LAW)
function inFolder(f: (dir: string) => void) { const dir = mkdtempSync(join(tmpdir(), 'laws-')); try { f(dir) } finally { rmSync(dir, { recursive: true, force: true }) } }

test('the book writes no file before something changed, and reads its own file again as the same', () => inFolder(dir => {
  const book = new LawBook(dir, matter), q = ask('press', { clay: 2, sand: 1 }), q2 = ask('tie', { clay: 1, stick: 1 })
  book.find(q); book.knows(q2); book.turn('c:nobody', false); book.turn(CANON_LAWS[0]!.id, true); book.used('j:9'); book.save()
  assert.deepEqual(readdirSync(dir), [])
  assert.deepEqual([book.all.length, book.open, book.today], [CANON_LAWS.length, [], { spent: 0, asked: 0, day: '' }])
  const tie = book.add({ ...NEW, act: 'tie', inputs: [{ as: 'a', is: 'clay', n: 1 }, { as: 'b', is: 'stick', n: 1 }], gives: [] }) as Law
  assert.equal(tie.id, 'j:1'); assert(existsSync(join(dir, 'laws.json')))
  assert.equal(book.find(q2)?.law, tie)
  book.used(tie.id); book.used(CANON_LAWS[0]!.id); book.turn(CANON_LAWS[1]!.id, false); book.paid(0.01, 'a'); book.paid(0.02, 'a'); book.wall(ask('blow', { stone: 1 }), 'no money', 5); book.save()
  const again = new LawBook(dir, matter)
  assert.deepEqual([again.all, again.open, again.today], [book.all, book.open, book.today])
  assert.deepEqual([again.all[0]!.used, again.all[1]!.on, again.today.asked, again.all.at(-1)!.used], [1, false, 2, 1])
  assert.equal(CANON_LAWS[0]!.used, 0); assert.equal(CANON_LAWS[1]!.on, true) // the canon of the code is for every world
  again.turn(CANON_LAWS[1]!.id, true); assert.equal(new LawBook(dir, matter).all[1]!.on, true)
  again.paid(0.03, 'b'); assert.deepEqual(again.today, { spent: 0.03, asked: 1, day: 'b' }); assert.throws(() => again.paid(NaN, 'b'))
  const file = readFileSync(join(dir, 'laws.json'), 'utf8'); again.save(); assert.equal(readFileSync(join(dir, 'laws.json'), 'utf8'), file)
}))

test('a law that is off gives nothing, and its question is still known', () => inFolder(dir => {
  const book = new LawBook(dir, matter), q = ask('tie', { clay: 1, stick: 1 }), l = { ...NEW, act: 'tie' as const, inputs: [{ as: 'a', is: 'clay', n: 1 }, { as: 'b', is: 'stick', n: 1 }], gives: [] }
  assert.equal(book.knows(q), false)
  book.wall(q, 'no money', 1); assert.equal(book.open.length, 1)
  const made = book.add(l) as Law
  assert.equal(book.open.length, 0, 'the question has its answer now')
  book.turn(made.id, false)
  assert.equal(book.find(q), undefined); assert.equal(book.knows(q), true); assert.equal(new LawBook(dir, matter).knows(q), true)
  assert.equal(typeof book.add(l), 'string', 'the judge does not say the same again')
  const mine = book.add({ ...l, source: 'owner' }) as Law; assert.equal(mine.id, 'o:2'); assert.equal(book.find(q)?.law.id, 'o:2')
  const canon = book.find(ask('dry', { clay: 1 }))!.law; book.turn(canon.id, false)
  assert.equal(book.find(ask('dry', { clay: 1 })), undefined); assert.equal(book.knows(ask('dry', { clay: 1 })), true)
  for (const bad of [{ ...l, hours: -1 }, { ...l, source: 'canon' as const }]) assert.equal(typeof book.add(bad), 'string')
}))

test('at most two hundred open questions, and the one that was asked longest ago goes', () => inFolder(dir => {
  const book = new LawBook(dir, matter), kinds = T.all().map(k => k.is), q = (n: number) => ask(ACTIONS[n % ACTIONS.length]!, { [kinds[n % kinds.length]!]: 1 }, { heat: (n % 6) as Heat, water: n % 7 < 3 })
  const n = MOST_OPEN + 30, keys = Array.from({ length: n }, (_, k) => keyOf(q(k))); assert.equal(new Set(keys).size, n)
  for (let k = 0; k < MOST_OPEN; k++) book.wall(q(k), 'no answer', k)
  book.wall(q(0), 'refused', 900) // asked again
  for (let k = MOST_OPEN; k < n; k++) book.wall(q(k), 'no money', k)
  assert.equal(book.open.length, MOST_OPEN)
  assert.deepEqual({ ...book.open.find(o => o.key === keys[0]), q: 0 }, { key: keys[0], q: 0, times: 2, at: 0, last: 900, why: 'refused' })
  assert.deepEqual(keys.map((k, i) => (book.open.some(o => o.key === k) ? -1 : i)).filter(i => i >= 0), Array.from({ length: 30 }, (_, i) => i + 1))
  assert.equal(new LawBook(dir, matter).open.length, MOST_OPEN)
}))

test('one real thing has one name', () => {
  for (const same of [['dry clay', 'dried clay'], ['fired dry clay pot', 'fired clay pot'], ['fired dried clay', 'fired clay'], ['wet dried clay', 'clay'], ['water with potash', 'lye'], ['blue-vitriol', 'blue vitriol'], ['Burnt Lime', 'quicklime'], ['melted broken glass', 'glass'], ['ground broken clay', 'ground clay'], ['cracked smooth stone', 'cracked stone'], ['wet ground dried clay', 'clay']]) assert.equal(real(same[0]!), same[1])
  assert.equal(real('dry clay pot'), 'dry clay pot')
})

test('he holds too little: the law is there, nobody is asked again, and he can be told', () => inFolder(dir => {
  const book = new LawBook(dir, matter), few = ask('press', { clay: 1, sand: 1 }), l = { ...NEW, inputs: [{ as: 'a', is: 'clay', n: 4 }, { as: 'b', is: 'ash', n: 1 }] }, some = ask('press', { clay: 1, ash: 1 })
  assert(typeof book.add(l) !== 'string'); assert.deepEqual([book.find(some), book.knows(some), book.tooLittle(some)], [undefined, true, true]); assert.equal(book.tooLittle(ask('press', { clay: 4, ash: 1 })), false)
  assert.equal(book.tooLittle(ask('press', { magnetite: 1, ash: 1 })), false); assert(book.knows(few))
}))

test('what was refused stays refused, also when the walls forgot it', () => inFolder(dir => {
  const book = new LawBook(dir, matter), q = ask('tie', { clay: 1, stick: 1 }); book.refuse(q, 0); book.refuse(q, 1)
  for (let i = 1; i <= MOST_OPEN + 20; i++) book.wall({ ...ask(ACTIONS[i % ACTIONS.length]!, { [T.all()[i % 60]!.is]: 1 }), around: { ...AT, heat: (i % 6) as Heat } }, 'no money', 100 + i)
  assert(!book.open.some(o => o.key === keyOf(q))); const again = new LawBook(dir, matter); assert(again.refused({ ...q, around: { ...AT, light: false } })); assert(!again.refused(ask('tie', { clay: 1 })))
}))

test('a book of another form stops the start', () => inFolder(dir => {
  writeFileSync(join(dir, 'laws.json'), JSON.stringify({ v: 2 })); assert.throws(() => new LawBook(dir, matter), /form 2/)
}))
