/** The canon: true, without a goal in it, never two answers, never more weight, and an end to all that can come of it. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { STUFF } from '../src/shared/craft.ts'
import { mayReachHim } from '../src/shared/grow.ts'
import { apply, covers, find, kindFrom, lawful, real, TOO_LITTLE, type Around, type Law, type Question } from '../src/shared/laws.ts'
import { CANON_KINDS, CANON_LAWS, LIKE, SAME } from '../src/shared/canon.ts'
import { HUES, LIMITS, SHAPES, type Heat, type Kind } from '../src/shared/matter.ts'
import { limits, table } from './laws/table.ts'

limits()
const LATER = / melts? [45] / // nothing of today melts at these steps. A judged kind can
const AROUNDS: Around[] = ([0, 1, 2, 3, 4, 5] as Heat[]).flatMap(heat => [true, false].flatMap(water => (['open', 'closed', 'blown'] as const).flatMap(air => [undefined, 'pot', 'board'].map(vessel => ({ heat, water, air, light: true, ...(vessel && { vessel }) })))))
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
    for (const [p, v] of Object.entries(k)) if (typeof v === 'number' && p !== 'depth') { const l = LIMITS[p]; assert(l && v >= l[0] && v <= l[1], `${k.is} ${p}`) }
    for (const w of [k.one, k.many]) assert(mayReachHim(`You see ${w}.`), w)
    assert(!k.hard || k.hard >= 0.6, k.is)
  }
  for (const is of Object.keys(LIKE)) assert(is in STUFF, is)
  for (const [from, to] of Object.entries(SAME)) { assert(!kindOf(from) && !(to in SAME), from); assert.equal(real(from), to) }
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
function closure(rounds: number) {
  const t = table(), done = new Set<string>()
  let uses = 0, last = 0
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
            assert(g.is.length <= 60, g.is); assert(!g.make!.props.hard || g.make!.props.hard >= 0.6, g.is)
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

test('all that can come of the canon is a list with an end, no question has two answers, and nothing gets heavier', { timeout: 60_000 }, () => {
  const c = closure(14), made = c.all().filter(k => k.law)
  console.log(`# ${CANON_LAWS.length} laws, ${new Set(CANON_LAWS.map(l => l.sees)).size} sentences, ${CANON_KINDS.length} raw kinds, ${made.length} kinds after ${c.last} rounds, deepest ${Math.max(...made.map(k => k.depth))}, ${c.uses} uses`)
  assert(c.last < 14, 'new kinds still come')
  assert(made.length > 60 && made.length < 3000, `${made.length} kinds`)
  assert(Math.max(...made.map(k => k.depth)) >= 4)
  if (process.env.KINDS) console.log([...c.starved])
  assert.deepEqual([...c.starved].filter(id => !LATER.test(id)), [], 'laws that nothing can ever meet')
})

test('what comes of real things is what comes of them in nature', () => {
  const { does, kindOf } = doing(), kg = (is: string) => kindOf(is)!.kg
  // Clay: dry it, and water makes it soft again. Fire it, and nothing does. Wet clay breaks in the fire.
  assert.deepEqual(does('dry', { clay: 3 })!.got, { 'dried clay': 3 })
  assert.deepEqual(does('press', { 'dried clay': 2 }, { water: true })!.got, { clay: 2 })
  assert.deepEqual(does('burn', { clay: 2 }, { heat: 2 })!.got, {})
  assert.deepEqual(does('burn', { 'dried clay': 2 }, { heat: 2 })!.got, { 'fired clay': 2 })
  assert.equal(does('burn', { 'dried clay': 2 }, { heat: 1 }), undefined)
  assert(kindOf('fired clay')!.hard! >= 0.6 && kindOf('fired clay')!.fires === undefined && kg('fired clay') < kg('clay')); assert.equal(does('press', { 'fired clay': 1 }, { water: true }), undefined)
  // Wood: ash in the open, charcoal without air. Nothing below the heat of a fire.
  assert.deepEqual(does('burn', { log: 1 }, { heat: 2 })!.got, { ash: 2 }); assert.deepEqual(does('burn', { log: 1 }, { heat: 2, air: 'closed' })!.got, { charcoal: 22 })
  assert.equal(does('burn', { log: 1 }, { heat: 1 }), undefined); assert(does('burn', { stick: 1 }, { heat: 2 })!.sees.endsWith(TOO_LITTLE))
  // Salt goes into water and all of it comes back. In a stream it is gone.
  assert.deepEqual(does('float', { salt: 4 }, { water: true, vessel: 'pot' })!.got, { 'water with salt': 4 }); assert(kindOf('water with salt')!.salt)
  assert.deepEqual(does('cook', { 'water with salt': 4 }, { heat: 2, vessel: 'pot' })!.got, { salt: 4 }); assert.deepEqual(does('float', { salt: 4 }, { water: true })!.got, {})
  // Shell and chalk are one stuff. An open fire is not hot enough for them.
  assert.equal(does('burn', { chalk: 2 }, { heat: 2 }), undefined); assert.deepEqual(does('burn', { chalk: 2 }, { heat: 3 })!.got, { quicklime: 4 }); assert.deepEqual(does('burn', { shell: 8 }, { heat: 3 })!.got, { quicklime: 2 })
  assert.deepEqual(does('float', { quicklime: 2 }, { water: true })!.got, { 'slaked lime': 2 }); assert.deepEqual(does('press', { 'slaked lime': 5, sand: 5 })!.got, { 'slaked lime with sand': 5 })
  assert.deepEqual(does('hang', { 'slaked lime with sand': 1 })!.got, { 'set slaked lime with sand': 1 }); assert(kindOf('set slaked lime with sand')!.hard)
  // Ash: a part goes into the water, and what the fire leaves of that water is potash.
  assert.deepEqual(does('float', { ash: 40 }, { water: true, vessel: 'pot' })!.got, { lye: 20, 'washed ash': 40 }); assert.deepEqual(does('cook', { lye: 20 }, { heat: 2, vessel: 'pot' })!.got, { potash: 4 })
  // Colours: yellow earth gets red, the green stone gets black, and a colour that runs stays on cloth.
  assert.deepEqual(does('burn', { 'yellow earth': 4 }, { heat: 2 })!.got, { 'red earth': 4 }); assert.deepEqual(does('burn', { 'green stone': 1 }, { heat: 2 })!.got, { 'burnt green stone': 1 })
  assert.equal(kindOf('burnt green stone')!.hue, 'black')
  assert.deepEqual(does('press', { cloth: 1, 'berry colour': 1 })!.got, { 'red cloth': 1 })
  const red = kindOf('red cloth')!; assert.deepEqual([red.hue, red.cloth, red.kg, red.depth], ['red', true, STUFF.cloth!.kg, 2]); assert.equal(does('press', { 'red cloth': 1, 'berry colour': 1 }), undefined)
  // A stone that was hot cracks in water. Then a blow breaks it, and small stones are there.
  assert.equal(kindOf('cracked stone'), undefined); assert.deepEqual(does('throw', { stone: 2 }, { heat: 2, water: true })!.got, { 'cracked stone': 2 }); assert.deepEqual(does('hit', { 'cracked stone': 2, 'flat stone': 1 })!.uses, { 'cracked stone': 2 })
  assert.deepEqual(does('hit', { stone: 2, 'flat stone': 1 }), undefined, 'a sound stone does not break so easily')
  // Fish with salt keeps, and it is still food.
  does('rub', { fish: 2, salt: 1 }); assert(kindOf('salted fish')!.keeps! > 500 && kindOf('salted fish')!.food === STUFF.fish!.food && kindOf('salted fish')!.risk === STUFF.fish!.risk)
  // No fire of today melts sand, and nobody gets something out of a stone and a wish.
  for (const heat of [2, 3, 4] as const) assert.deepEqual(does('cook', { sand: 4 }, { heat })!.got, {})
  assert.equal(does('cook', { sand: 4 }, { heat: 5 }), undefined); assert.equal(does('press', { stone: 4, stick: 1 }), undefined)
})
