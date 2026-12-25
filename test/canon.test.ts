/** The canon: true, without a goal in it, never two answers, never more weight, and an end to all that can come of it. */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import './tmp.ts'
import { lawOf } from '../src/server/judge.ts'
import { LawBook } from '../src/server/lawbook.ts'
import { ACTIONS, STUFF } from '../src/shared/craft.ts'
import { mayReachHim } from '../src/shared/grow.ts'
import { apply, covers, find, kindFrom, lawful, real, sumOf, TOO_LITTLE, worthOf, type Around, type Law, type Question } from '../src/shared/laws.ts'
import { CANON_KINDS, CANON_LAWS, SAME } from '../src/shared/canon.ts'
import { HUES, isOf, LIMITS, MOST_KINDS, SHAPES, lookOf, wordsOf, type Heat, type Kind } from '../src/shared/matter.ts'
import { GOLDEN, matterOf } from './judge/golden.ts'
import { table } from './laws/table.ts'
import { nameOf, right } from '../tools/judge-bench.ts'

const LATER = / melts? [45] / // nothing of today melts at these steps. A judged kind can
const AROUNDS: Around[] = ([0, 1, 2, 3, 4, 5] as Heat[]).flatMap(heat => [true, false].flatMap(water => (['open', 'closed', 'blown'] as const).flatMap(air => [undefined, 'fired clay pot', 'board'].map(vessel => ({ heat, water, air, light: true, ...(vessel && { vessel }) })))))
const ask = (kindOf: (is: string) => Kind | undefined, act: Law['act'], of: Record<string, number>, around: Partial<Around> = {}): Question =>
  ({ act, of: Object.entries(of).map(([is, n]) => ({ is, n, kg: kindOf(is)!.kg, props: {} })), around: { heat: 0, water: false, air: 'open', light: true, ...around } })
/** Asks the canon, and puts what comes of it into the table. */
function doing() {
  const t = table()
  return { ...t, does(act: Law['act'], of: Record<string, number>, around: Partial<Around> = {}) {
    const q = ask(t.kindOf, act, of, around), f = find(CANON_LAWS, q, t.kindOf)
    if (!f) return
    const r = apply(f.law, q, f.rounds, t.kindOf)
    for (const g of r.gives) if (!t.kindOf(g.is)) t.add(kindFrom(g, r.uses, t.kindOf, f.law.id)!)
    return { ...r, law: f.law.id, got: Object.fromEntries(r.gives.map(g => [g.is, g.n])) }
  } }
}

test('every law and every raw kind is in order', () => {
  const { kindOf } = table()
  for (const l of CANON_LAWS) { assert.equal(lawful(l, kindOf), true, l.id); assert(l.source === 'canon' && l.on && l.inputs.every(i => 'needs' in i), l.id) }
  assert.equal(new Set(CANON_LAWS.map(l => l.id)).size, CANON_LAWS.length)
  assert.equal(new Set(CANON_KINDS.map(k => k.is)).size, CANON_KINDS.length)
  for (const k of CANON_KINDS) {
    assert(k.depth === 0 && !k.of.length && k.kg > 0 && SHAPES.includes(k.shape) && (!k.hue || HUES.includes(k.hue)) && !(k.is in STUFF), k.is)
    assert.deepEqual(wordsOf(k), { one: k.one, many: k.many }, 'his words come from the properties')
    for (const [p, v] of Object.entries(k)) if (typeof v === 'number' && p !== 'depth') { const l = LIMITS[p]; assert(l && v >= l[0] && v <= l[1], `${k.is} ${p}`) }
    for (const w of [k.one, k.many]) assert(mayReachHim(`You see ${w}.`), w)
    assert(!k.hard || k.hard >= 0.6, k.is)
  }
  for (const [from, to] of Object.entries(SAME)) { assert(!CANON_KINDS.some(k => k.is === from) && !(from in STUFF) && !(to in SAME), from); assert.equal(real(from), to) }
})

test('no law names a goal: no sentence knows a made thing or gives advice, and no input is a made kind', () => {
  const MADE = /\b(computers?|machines?|paints?|glass|metals?|wires?|batter(y|ies)|engines?|wheels?|bricks?|pots?|jars?|bowls?|tiles?|mortar|cement|plaster|glue|soap|ink|dyes?|tools?|weapons?|knife|knives|axes?|copper|iron|bronze|steel|tin|lead|gold|silver|coins?|lamps?|candles?|mills?|kilns?|ovens?|furnaces?|bellows|bread|flour|paper|houses?|walls?|useful|invent\w*|lens|mirrors?|magnets?|electric\w*)\b/i
  const ADVICE = /\b(should|could|try|maybe|perhaps|can (now )?(make|use|build)|good for|better if|you need|use it)\b/i
  for (const l of CANON_LAWS) { assert(!MADE.test(l.sees), l.sees); assert(!ADVICE.test(l.sees), l.sees); assert(!/\d/.test(l.sees) && mayReachHim(l.sees)) }
  // A pattern that only one made kind can meet would be that kind by another name. So each input is also met by something that is not far from raw nature.
  const near = closure(2)
  for (const l of CANON_LAWS) if (!LATER.test(l.id)) for (const i of l.inputs) {
    const one: Law = { ...l, inputs: [i], gives: [], around: {} }
    assert(near.all().some(k => k.depth <= 2 && covers(one, ask(near.kindOf, l.act, { [k.is]: 20 }), near.kindOf)), `${l.id}: "${i.as}" is met only by what is made of made things`)
  }
})

/** All kinds that can come of the canon in so many rounds, from all that the land and his paws have today. Every use of a law on the way is checked. */
function closure(rounds: number, more: Parameters<ReturnType<typeof table>['matter']['add']>[0][] = []) {
  const t = table(), done = new Set<string>()
  let uses = 0, last = 0
  for (const k of more) t.matter.add(k, 0)
  const starved = new Set(CANON_LAWS.map(l => l.id))
  for (let r = 0; r < rounds; r++) {
    const kinds = t.all(), sum = kinds.length
    for (const l of CANON_LAWS) {
      // The kinds that each input takes, asked alone, and then all their pairs.
      const alone = l.inputs.map(i => kinds.filter(k => covers({ ...l, inputs: [i], gives: [], around: {} }, ask(t.kindOf, l.act, { [k.is]: 20 }), t.kindOf)).map(k => k.is))
      const sets = alone.length === 1 ? alone[0]!.map(a => [a]) : alone[0]!.flatMap(a => alone[1]!.filter(b => b !== a).map(b => [a, b]))
      for (const set of sets) {
        const id = `${l.id}|${set}`
        if (done.has(id)) continue
        done.add(id)
        const full = Object.fromEntries(set.map(is => [is, 20])), rivals = CANON_LAWS.filter(o => o !== l && o.act === l.act && covers({ ...o, around: {} }, ask(t.kindOf, l.act, full), t.kindOf))
        let got = ''
        for (const around of AROUNDS) {
          if (got && !rivals.length) break
          const q = ask(t.kindOf, l.act, full, around)
          if (!covers(l, q, t.kindOf)) continue
          const other = rivals.filter(o => covers(o, q, t.kindOf))
          assert.deepEqual(other.map(o => o.id), [], `${l.id} and another law both speak about ${set} in ${JSON.stringify(around)}`)
          if (got) continue
          got = l.id
          const m = covers(l, q, t.kindOf)!, a = apply(l, q, m.rounds, t.kindOf)
          uses++; starved.delete(l.id)
          for (const g of a.gives) if (!t.kindOf(g.is)) {
            for (const [p, v] of Object.entries(g.make!.props)) if (!['tool', 'spun', 'cloth'].includes(p)) { const lim = LIMITS[p]; assert(lim && v! >= lim[0] && v! <= lim[1], `${g.is}: ${p} is ${v}`) }
            assert(g.is.length <= 40, g.is); assert(!g.make!.props.hard || g.make!.props.hard >= 0.6, g.is)
            const k = kindFrom(g, a.uses, t.kindOf, l.id)!
            assert(JSON.stringify(k).length < 600, g.is)
            t.add(k)
            if (process.env.KINDS) console.log(`${k.depth} ${k.is} <- ${k.of} [${k.law}] ${k.kg.toFixed(3)}`)
          }
        }
      }
    }
    last = r + 1
    if (t.all().length === sum) break
  }
  return { ...t, uses, last, starved }
}

test('all that can come of the canon is a list with an end, no question has two answers, and nothing gets heavier', { timeout: 240_000 }, () => {
  const c = closure(14), made = c.all().filter(k => k.law)
  console.log(`# ${CANON_LAWS.length} laws, ${new Set(CANON_LAWS.map(l => l.sees)).size} sentences, ${CANON_KINDS.length} raw kinds, ${made.length} kinds after ${c.last} rounds, deepest ${Math.max(...made.map(k => k.depth))}, ${c.uses} uses`)
  assert(c.last < 14, 'new kinds still come')
  assert(made.length > 60 && made.length < 3000, `${made.length} kinds`)
  assert(Math.max(...made.map(k => k.depth)) >= 4)
  if (process.env.KINDS) console.log([...c.starved])
  assert(made.every(k => typeof k.one === 'string' && mayReachHim(`You see ${k.one}.`)))
  assert.deepEqual([...c.starved].filter(id => !LATER.test(id)), [], 'laws that nothing can ever meet')
})

test('a thing that the judge finds brings only a few others with it, so the table lasts for years', { timeout: 240_000 }, () => {
  const plain = closure(14).matter.size, HUE = ['black', 'brown', 'green', 'white', 'violet', 'orange'] as const
  // The worst of them: a brittle hard lump that melts, dissolves or changes in fire. And a sheet, a powder and a thread.
  const all = Array.from({ length: 24 }, (_, i) => ({
    is: `odd ${'abcdefghijklmnopqrstuvwx'[i]} stuff`, kg: 0.5, depth: 3, of: ['sand'], hue: HUE[i % 6]!,
    ...[{ shape: 'lump' as const, brittle: 0.7, hard: 0.7, heavy: 0.5 }, { shape: 'lump' as const, brittle: 0.4, hard: 0.8, heavy: 0.5 }, { shape: 'lump' as const, brittle: 0.8, melts: 3 as Heat }, { shape: 'lump' as const, brittle: 0.6, dissolves: 0.9 }, { shape: 'lump' as const, brittle: 0.7, fires: 2 as Heat, dissolves: 0.3 }, { shape: 'sheet' as const, soft: 0.6, burns: 0.5, flat: 0.8 }, { shape: 'grain' as const, grain: 0.9, dye: 0.8, brittle: 0.5 }, { shape: 'lump' as const, fires: 2 as Heat, sticky: 0.8, wet: 0.3 }][i % 8]!,
  })), size = closure(14, all), each = (size.matter.size - plain - all.length) / all.length
  if (process.env.KINDS) for (const k of size.all()) if (/\bodd\b/.test(k.is)) console.log(`ODD ${k.is}`)
  console.log(`# ${plain} new kinds of the canon alone, and ${each.toFixed(1)} more for each found thing, so ${Math.floor((MOST_KINDS - plain) / (each + 1))} found things fill the table`)
  assert(each < 12.5, `${each} for each`)
})

test('no road of six steps gives more food, fuel or kilos than it began with', () => {
  const dir = mkdtempSync(join(tmpdir(), 'canon-')), seed = { n: 11 }, r = () => (seed.n = (seed.n * 1664525 + 1013904223) % 4294967296) / 4294967296, pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)]!
  try {
    let steps = 0, found = 0, long = 0
    for (let world = 0; world < 4; world++) {
      const at = join(dir, String(world)); mkdirSync(at)
      const matter = matterOf(), book = new LawBook(at, matter), stuffOr = (is: string) => matter.byIs(is), stuff = (is: string) => matter.byIs(is)!, start = [...CANON_KINDS.map(k => k.is), ...Object.keys(STUFF).filter(k => k[0] !== '~').map(k => matter.byIs(isOf(k))!.is), ...matter.file.kinds.map(k => k.is)]
      for (let road = 0; road < 250; road++) {
        let bag = new Map(Array.from({ length: 5 }, (_, i) => [i ? pick(start) : 'stone', 5 + Math.floor(r() * 60)])), done = 0
        const worth = () => sumOf([...bag].map(([is, n]) => ({ n, worth: worthOf(stuff(is)) }))), began = worth()
        for (let tries = 0; done < 6 && tries < 300; tries++) {
          // Mostly he does what a law speaks about, with what he has for it. Sometimes anything with anything.
          const names = [...bag.keys()], l = r() < 0.97 ? pick(book.all) : undefined, ar = l?.around ?? {}
          const of = [...new Set(l ? l.inputs.flatMap(i => { const fit = names.filter(is => covers({ ...l, inputs: [i], gives: [], around: {} }, ask(stuffOr, l.act, { [is]: 1000 }), stuffOr)); return fit.length ? [pick(fit)] : [] }) : [pick(names), pick(names)])]
          if (of.length < (l?.inputs.length ?? 1)) continue
          const q: Question = { act: l?.act ?? pick(ACTIONS), of: of.map(is => ({ is, n: bag.get(is)!, kg: stuff(is).kg, props: {} })), around: { heat: ar.heat ? pick(ar.heat) : pick([0, 2, 4] as const), water: ar.water ?? r() < 0.3, air: ar.air ? pick(ar.air) : 'open', light: true, ...(ar.vessel?.length && { vessel: 'fired clay pot' }) } }
          if (!book.knows(q) && r() < 0.2) {
            // A judge that is as generous as it can be.
            const l = lawOf({ happens: true, hours: 1, sees: 'It is there.', uses: of.map(is => ({ is, n: 1 + Math.floor(r() * 5) })), gives: Array.from({ length: 1 + Math.floor(r() * 2) }, () => ({ is: r() < 0.4 ? pick(start) : `odd ${pick(['crumb', 'bar', 'cake', 'brew'])} ${pick(['a', 'b', 'c', 'd', 'e'])}`, n: 1 + Math.floor(r() * 9), shape: 'lump' as const, props: { kg: r() * 2, food: r() * 60, drink: r() * 60, fuel: r() * 10, burns: 1, keeps: 9 } })) }, q, matter, 0, 'x')
            if (typeof l !== 'string' && typeof book.add(l) !== 'string') found++
          }
          const w = book.work(q, tries)
          if (!w) continue
          const next = new Map(bag), key = (id: string) => (matter.byId(id) ?? stuff(isOf(id))).is
          for (const [id, n] of Object.entries(w.uses)) { const is = key(id), left = next.get(is)! - n; assert(left >= 0); if (left) next.set(is, left); else next.delete(is) }
          for (const [id, n] of Object.entries(w.gives)) next.set(key(id), (next.get(key(id)) ?? 0) + n)
          if (Object.keys(w.gives).length) { done++; steps++ }
          if (!next.size) break
          bag = next
          const now = worth()
          for (const p of ['kg', 'food', 'fuel'] as const) assert(now[p] <= began[p] * (1 + 1e-6) + 1e-6, `${p}: ${began[p]} became ${now[p]} by ${w.law.id} ${JSON.stringify(w.law.gives)}`)
        }
        if (done === 6) long++
      }
    }
    console.log(`# 1000 roads, ${steps} steps, ${long} roads of six steps, ${found} laws of a generous judge: nothing for nothing`)
    assert(long > 200 && found > 100, `${long} ${found}`)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('what comes of real things is what comes of them in nature', () => {
  const { does, kindOf } = doing(), kg = (is: string) => kindOf(is)!.kg
  // Clay: dry it, and water makes it soft again. Fire it, and nothing does.
  assert.deepEqual(does('dry', { clay: 3 })!.got, { 'dried clay': 3 })
  assert.deepEqual(does('press', { 'dried clay': 2 }, { water: true })!.got, { clay: 2 })
  assert.deepEqual(does('burn', { 'dried clay': 2 }, { heat: 2 })!.got, { 'fired clay': 2 })
  assert.equal(does('burn', { 'dried clay': 2 }, { heat: 1 }), undefined)
  assert(kindOf('fired clay')!.hard! >= 0.6 && kindOf('fired clay')!.fires === undefined && kg('fired clay') <= kg('clay')); assert.equal(does('press', { 'fired clay': 1 }, { water: true }), undefined)
  // Wood: ash in the open, charcoal without air. Nothing below the heat of a fire.
  assert.deepEqual(does('burn', { log: 1 }, { heat: 2 })!.got, { ash: 2 }); assert.deepEqual(does('burn', { log: 1 }, { heat: 2, air: 'closed' })!.got, { charcoal: 5 }, 'two fifths of the heat are left')
  assert.equal(does('burn', { log: 1 }, { heat: 1 }), undefined); assert(does('burn', { stick: 1 }, { heat: 2 })!.sees.endsWith(TOO_LITTLE))
  // Salt goes into water and all of it comes back. In a stream it is gone.
  assert.deepEqual(does('float', { salt: 4 }, { water: true, vessel: 'fired clay pot' })!.got, { 'water with salt': 4 }); assert(kindOf('water with salt')!.salt)
  assert.deepEqual(does('cook', { 'water with salt': 4 }, { heat: 2, vessel: 'fired clay pot' })!.got, { salt: 4 }); assert.deepEqual(does('float', { salt: 4 }, { water: true })!.got, {})
  // Shell and chalk are one stuff. An open fire is not hot enough for them.
  assert.equal(does('burn', { chalk: 2 }, { heat: 2 }), undefined); assert.deepEqual(does('burn', { chalk: 2 }, { heat: 3 })!.got, { quicklime: 4 }); assert.deepEqual(does('burn', { shell: 8 }, { heat: 3 })!.got, { quicklime: 2 })
  assert.deepEqual(does('float', { quicklime: 2 }, { water: true })!.got, { 'slaked lime': 2 }); assert.deepEqual(does('press', { 'slaked lime': 5, sand: 5 })!.got, { 'slaked lime with grit': 5 })
  assert.equal(does('hang', { 'slaked lime with grit': 1 }), undefined, 'that takes weeks')
  // Ash: a part goes into the water, and what the fire leaves of that water is potash. Potash in water is that water again.
  assert.deepEqual(does('float', { ash: 40 }, { water: true, vessel: 'fired clay pot' })!.got, { lye: 20, 'washed ash': 40 }); assert.deepEqual(does('cook', { lye: 20 }, { heat: 2, vessel: 'fired clay pot' })!.got, { potash: 4 })
  assert.deepEqual(does('float', { potash: 4 }, { water: true, vessel: 'fired clay pot' })!.got, { lye: 20 })
  // Colours: yellow earth gets red, the green stone gets black, and a colour that runs stays on cloth.
  assert.deepEqual(does('burn', { 'yellow ochre': 4 }, { heat: 2 })!.got, { 'red ochre': 4 }); assert.deepEqual(does('burn', { malachite: 1 }, { heat: 2 })!.got, { 'burnt malachite': 1 })
  assert.equal(kindOf('burnt malachite')!.hue, 'black')
  assert.deepEqual(does('press', { cloth: 1, 'berry colour': 1 })!.got, { 'red cloth': 1 })
  const red = kindOf('red cloth')!; assert.deepEqual([red.hue, red.cloth, red.kg, red.depth], ['red', true, STUFF.cloth!.kg, 2]); assert.equal(does('press', { 'red cloth': 1, 'berry colour': 1 }), undefined)
  // A stone that was hot cracks in water. Then a blow breaks it, and small stones are there.
  assert.equal(kindOf('cracked stone'), undefined); assert.deepEqual(does('throw', { stone: 2 }, { heat: 2, water: true })!.got, { 'cracked stone': 2 }); assert.deepEqual(does('hit', { 'cracked stone': 2, 'flat stone': 1 })!.uses, { 'cracked stone': 2 })
  assert.deepEqual(does('hit', { stone: 2, 'flat stone': 1 }), undefined, 'a sound stone does not break so easily')
  // Fish with salt keeps, and it is still food.
  assert.equal(does('rub', { fish: 2, salt: 1 }), undefined, 'a moment with salt is not enough'); does('hang', { fish: 2, salt: 1 }); assert(kindOf('salted fish')!.keeps! > STUFF.fish!.keeps! && kindOf('salted fish')!.keeps! < 200 && kindOf('salted fish')!.food === STUFF.fish!.food && kindOf('salted fish')!.risk === STUFF.fish!.risk)
  // A stone that can be something is still that in small pieces.
  does('throw', { magnetite: 1 }, { heat: 2, water: true }); assert.deepEqual(does('hit', { 'cracked magnetite': 1, stone: 1 })!.got, { 'broken magnetite': 1 })
})

/** What nature answers and the canon does not know. It must stay silent, because after a law of the canon nobody is asked. */
const OPEN: [act: Law['act'], of: Record<string, number>, heat: Heat, around?: Partial<Around>][] = [
  // glass, and what sand does with ash, lime and salts
  ...([4, 5] as const).flatMap(h => (['ash', 'soda ash', 'potash', 'quicklime', 'chalk', 'shell', 'salt'] as const).flatMap(o => (['burn', 'cook'] as const).map(a => [a, { sand: 6, [o]: 10 }, h, { air: 'blown' }] as (typeof OPEN)[number]))),
  ['burn', { sand: 6, ash: 6, chalk: 2 }, 5, { air: 'blown' }], ['burn', { sand: 4 }, 5, { air: 'blown' }], ['cook', { ash: 10 }, 5, { air: 'blown' }],
  // metal out of stones: in lumps, broken, with charcoal, wood or a gas with little air
  ...(['closed', 'blown'] as const).flatMap(air => ([3, 4, 5] as const).flatMap(h => ['malachite', 'burnt malachite', 'magnetite', 'red ochre', 'yellow ochre', 'copper ore', 'tin ore', 'lead ore', 'iron ore', 'iron sand'].flatMap(o => [{ [o]: 4, charcoal: 20 }, { [o]: 4, 'ground charcoal': 20 }, { [o]: 4, charcoal: 20, chalk: 1 }].map(of => ['burn', of, h, { air }] as (typeof OPEN)[number])))),
  ['burn', { magnetite: 2 }, 5, { air: 'closed' }], ['burn', { malachite: 2 }, 4, { air: 'closed' }], ['burn', { malachite: 2 }, 4, { air: 'blown' }], ['burn', { 'yellow ochre': 2 }, 3, { air: 'closed' }], ['burn', { sand: 6, charcoal: 20 }, 5, { air: 'blown' }], ['cook', { copper: 4, tin: 1 }, 4, { air: 'blown' }],
  // soap, glue, varnish
  ...[0, 2].flatMap(h => [['cook', { fat: 3, lye: 3 }, h as Heat, POT()], ['press', { fat: 3, ash: 3 }, h as Heat, POT()], ['cook', { resin: 2, ash: 4 }, h as Heat, POT()], ['cook', { resin: 2, fat: 1 }, h as Heat, POT()]] as (typeof OPEN)[number][]),
  ['cook', { resin: 4 }, 2, { air: 'closed', vessel: 'fired clay pot' }], ['cook', { fat: 2 }, 2, { air: 'closed' }], ['burn', { fat: 2 }, 2, { air: 'closed' }], ['cook', { 'hide scraps': 4 }, 2, { water: true, ...POT() }],
  // tar comes out of bark, and only charcoal out of other small stuff
  ['burn', { bark: 6 }, 2, { air: 'closed' }], ['burn', { 'birch bark': 6 }, 2, { air: 'closed' }], ['burn', { bone: 4 }, 2, { air: 'closed' }], ['burn', { charcoal: 4, 'soda ash': 4 }, 2],
  // food: dough and what comes of it, and sour milk
  ['press', { flour: 3 }, 0, { water: true }], ['press', { 'ground seeds': 3 }, 0, { water: true, ...POT() }], ['press', { flour: 3, honey: 1 }, 0], ['press', { flour: 3, salt: 1 }, 0, { water: true }], ['press', { flour: 3, ash: 1 }, 0, { water: true }], ['cook', { dough: 2 }, 2], ['cook', { 'ground seeds': 2 }, 2, { water: true, ...POT() }], ['cook', { milk: 3, 'sour juice': 1 }, 2, POT()], ['float', { flour: 2 }, 0, { water: true, ...POT() }],
  // powders and pastes that get hard, and what is no clay
  ['press', { 'plaster powder': 3 }, 0, { water: true }], ['float', { 'plaster powder': 3 }, 0, { water: true }], ['cook', { gypsum: 3 }, 2, POT()], ['burn', { gypsum: 3 }, 2], ['burn', { chalk: 3, clay: 3 }, 5, { air: 'blown' }], ['burn', { 'dried clay': 2 }, 3, { air: 'closed' }], ['burn', { 'dried clay': 2 }, 5, { air: 'blown' }], ['press', { quicklime: 2, sand: 4 }, 0, { water: true }], ['press', { clay: 2, ash: 1 }, 0], ['press', { clay: 2, quicklime: 1 }, 0],
  ['burn', { 'dried clay': 2, ash: 2 }, 4, { air: 'blown' }], ['burn', { 'fired clay': 1, salt: 2 }, 5], ['burn', { 'washed ash': 4 }, 3],
  // skins, fibres, dyes and sour things
  ['press', { hide: 1, 'bark water': 4 }, 0], ['float', { hide: 1, bark: 6 }, 0, { water: true, ...POT() }], ['float', { hide: 1, lye: 3 }, 0, { water: true }], ['press', { 'plant pulp': 3 }, 1], ['dry', { 'plant pulp': 3 }, 1], ['rub', { wool: 4 }, 1, { water: true }], ['float', { chalk: 2, 'sour juice': 2 }, 0], ['press', { malachite: 1, 'sour juice': 2 }, 0], ['cook', { cloth: 2, lye: 2 }, 2, POT()],
  // liquids whose water nobody weighed, melted things, and what floats because it is hollow
  ['cook', { 'sea water': 6 }, 2, POT()], ['dry', { 'sour juice': 4 }, 1, POT()], ['blow', { glass: 2 }, 4, { air: 'blown' }], ['hit', { glass: 1, stone: 1 }, 0], ['rub', { glass: 1, sand: 1 }, 0], ['hit', { gold: 1, stone: 1 }, 0], ['float', { glass: 1 }, 0, { water: true }], ['rub', { egg: 1, stone: 1 }, 0], ['throw', { iron: 1 }, 4, { water: true }], ['rub', { iron: 1, lodestone: 1 }, 0],
]
function POT(): Partial<Around> { return { vessel: 'fired clay pot' } }

test('the canon is silent where nature has more to say than it knows', () => {
  const m = matterOf(), kindOf = (is: string) => m.byIs(is), make = (is: string, act: Law['act'], of: Record<string, number>, around: Partial<Around>) => {
    if (kindOf(is)) return
    const q = ask(kindOf, act, of, around), f = find(CANON_LAWS, q, kindOf); assert(f, is)
    const r = apply(f.law, q, f.rounds, kindOf), g = r.gives.find(g => g.is === is); assert(g, `${is}: ${r.gives.map(g => g.is)}`)
    m.add(kindFrom(g, r.uses, kindOf, f.law.id)!, 0)
  }
  const wrong: string[] = []
  m.add({ is: 'iron sand', kg: 0.8, shape: 'grain', hue: 'black', grain: 1, heavy: 0.9, depth: 0, of: [] }, 0)
  make('washed ash', 'float', { ash: 4 }, { water: true, ...POT() });
  m.add({ is: 'potash', kg: 0.02, shape: 'grain', hue: 'white', grain: 0.8, dissolves: 1, bites: 0.6, melts: 3, depth: 2, of: ['lye'] }, 0)
  make('burnt malachite', 'burn', { malachite: 2 }, { heat: 2 }); make('ground charcoal', 'rub', { charcoal: 2, stone: 1 }, {}); make('ground seeds', 'rub', { seeds: 2, stone: 1 }, {})
  make('dried clay', 'dry', { clay: 2 }, {}); make('fired clay', 'burn', { 'dried clay': 2 }, { heat: 2 }); make('bark water', 'cook', { bark: 9 }, { heat: 2, water: true, ...POT() })
  for (const [act, of, heat, around] of OPEN) {
    const q = ask(kindOf, act, Object.fromEntries(Object.keys(of).map(is => [is, 1000])), { heat, ...around })
    const f = find(CANON_LAWS, q, kindOf)
    if (f) wrong.push(`${f.law.id}: ${act} ${Object.entries(of).map(([is, n]) => `${n} ${is}`)} at ${heat} ${JSON.stringify(around ?? {})}`)
  }
  assert.deepEqual(wrong, []); assert(OPEN.length > 250)
})

test('where the canon answers a golden question, its answer is the right one', () => {
  const m = matterOf(), kindOf = (is: string) => m.byIs(is), wrong: string[] = []
  let known = 0
  for (const g of GOLDEN) {
    const f = find(CANON_LAWS, { ...g.q, of: g.q.of.map(o => ({ ...o, n: 1000 })) }, kindOf)
    if (!f) continue
    known++
    const gives = apply(f.law, { ...g.q, of: g.q.of.map(o => ({ ...o, n: 1000 })) }, f.rounds, kindOf).gives.map(o => o.is)
    // Its own words for some of them.
    const said = gives.map(is => ({ 'slaked lime with grit': 'lime mortar', 'clay with fibre': 'clay and grass', 'red cloth': 'dyed cloth', 'broken fired clay pot': 'pot shards', 'broken dried clay': 'clay powder', 'ground dried clay': 'clay powder', 'broken shell': 'crushed shell' })[is] ?? is)
    if (!right(g, { happens: gives.length > 0, gives: said, law: true, cut: false, broke: false })) wrong.push(`${nameOf(g)}: ${gives.join(', ') || 'nothing'} by ${f.law.id}. Meant: ${g.gives ?? 'nothing'}`)
  }
  console.log(`# the canon answers ${known} of ${GOLDEN.length} golden questions itself`)
  assert.deepEqual(wrong, []); assert(known >= 15)
})

test('no hidden name reaches him', () => {
  // States and what he sees with his own eyes are no secret. The names of the stuff are.
  const plain = new Set(['with', 'water', 'red', 'yellow', 'dried', 'broken', 'ground', 'burnt', 'boiled', 'set', 'fired', 'washed', 'melted', 'charred', 'cracked', 'smooth', 'wet'])
  const names = [...CANON_KINDS.map(k => k.is), ...CANON_LAWS.flatMap(l => l.gives.map(g => g.is.replace(/\{[^}]*\}/g, ''))), ...Object.keys(SAME), 'haematite', 'goethite', 'quartz', 'iron', 'copper']
  const hidden = new RegExp(`\\b(${[...new Set(names.flatMap(n => n.match(/[a-z]+/g) ?? []))].filter(w => !plain.has(w) && !SEEN.has(w)).join('|')})s?\\b`, 'i')
  for (const w of ['malachite', 'sand', 'charcoal', 'quicklime', 'ash', 'potash', 'lye', 'bitumen']) assert(hidden.test(`It is ${w}.`), w)
  for (const l of CANON_LAWS) assert(!hidden.test(l.sees), `${l.id}: ${hidden.exec(l.sees)?.[0]} in "${l.sees}"`)
  for (const k of CANON_KINDS) for (const t of [k.one, k.many, lookOf({ ...k, id: '~1', at: 0 })]) assert(!hidden.test(t), `${k.is}: ${t}`)
})
/** Words that are in a hidden name and also plain talk. */
const SEEN = new Set(['burnt', 'rock', 'table', 'plant', 'tree', 'sea', 'wood', 'clay', 'pine', 'natural'])
