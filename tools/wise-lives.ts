/**
 * What survived days make of him, in long lives without a model: node tools/wise-lives.ts [policy=careful,careless,idle] [days=2,10,40,200] [count=1] [seed=420] [stub=on] [rules=on] [grow=...]
 * careful: the keeper of minds.ts, who looks after his body, his home and his trap. careless: he eats, drinks and sleeps only when it is urgent, and does no work. idle: he only rests.
 * One life goes through all the days, and at each of them one line is printed: the grade, the marks, the rules, the signs, and the size of wise.json, of the system text and of one look. When he dies, the line of that day is the last one.
 * The rules of the careful one lay his mat before he has a roof, and he never lays it again. So the lab puts it under his first roof, once. Else he would sleep outside for all of his life.
 * His dream has no model here, so each night the tally that waits first becomes a rule in the words of the tally, without how often it was so.
 * stub=on: a small count stands for src/server/wise.ts. Without the word it is on when that part is not there. It shows only that this tool and the signs work, and nothing about the ladder.
 * rules=on: below each line stand his rules as he reads them, and those that fell.
 * It costs nothing and keeps nothing. Forty days of a careful life take about a minute.
 */
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { World } from '../src/server/world.ts'
import { DAY, dayOf, HOUR } from '../src/shared/clock.ts'
import { type Grow, growsIn } from '../src/shared/grow.ts'
import { homeAt, homesOf, outOf, roofed } from '../src/shared/made.ts'
import { degreesAt, frost, rainAt } from '../src/shared/seasons.ts'
import { signsOf } from '../src/shared/signs.ts'
import { needs } from '../src/shared/state.ts'
import { countOf, earned, firmRules, KEEPS, MARKS, newWise, type Count, type MarkKind, type Wise } from '../src/shared/wise.ts'
import { live, type Life } from './grow-lives.ts'
import { POLICIES, type Policy } from './minds.ts'
import type { Virtual } from './virtual.ts'

const GROW = 'drive,matter,laws,ground,needs,pace,hangs,learns,lore,swift,trails,sprout,sense,wise'
/** What this tool uses of src/server/wise.ts. file: what it keeps. */
type Keeper = { readonly file: Wise; rulesOf(): string[]; talliesOf(): { key: string; text: string }[]; prove(key: string, words: string): boolean; gradeOf(): number }
export type At = { day: number; died: boolean; grade: number; marks: number; kinds: string; rules: number; firm: number; signs: string; words: string[]; file: number; system: number; look: number }

const act = (name: string, input: Record<string, unknown> = {}) => ({ name, input })
export const WAYS: Record<'careful' | 'careless' | 'idle', () => Policy> = {
  careful: () => POLICIES.keeper(),
  careless: () => (w, chance) => {
    const n = needs(w.state, w.now()), dice = chance(), food = ['berries', 'fruit', 'roots', 'nuts'].find(k => w.making.tries.source(k)), turn = act('walk', { turn_degrees: Math.round(chance() * 360 - 180), metres: 15 })
    if (n.water < 25) return [act('walk_to', { target: 'water' }), act('drink')]
    if (n.food < 25) return food ? [act('walk_to', { target: food }), act('gather', { what: food, how_many: 3 }), act('eat', { what: food })] : [turn, act('eat')]
    if (n.sleep < 25) return [act('sleep')]
    return [dice < 0.5 ? turn : act('rest', { minutes: 60 })]
  },
  idle: () => () => [act('rest', { minutes: 120 })],
}

/** Counts a few things of his life, roughly. */
class Stub implements Keeper {
  w: Wise = newWise()
  #night = { cold: false, frost: false, wet: false }
  #world: World
  constructor(world: World) { this.#world = world; world.on('change', () => this.#saw()) }
  #last = 0
  #hungry = false
  #saw() {
    const s = this.#world.state
    for (const e of s.events) if (e.at > this.#last) {
      if (/^Woke up/.test(e.text)) { const h = homeAt(s.built, s.x, s.z, 1), n = this.#night, ill = s.body.sick; if (h && roofed(h)) { this.add('night', e.at); if (n.wet) this.add('rain', e.at); if (n.cold) this.add('cold', e.at); if (n.frost) this.add('frost', e.at); if (!ill) this.add('fed', e.at); if (countOf(this.w, 'night') % 4 === 0) this.#rule(e.at) } this.#night = { cold: false, frost: false, wet: false } }
      if (/^Gathered .*fish/.test(e.text) && s.built.some(b => b.what === 'fish trap' && Math.hypot(b.x - s.x, b.z - s.z) < 3)) this.add('trap', e.at)
      if (/^Ate (dried|cooked)/.test(e.text)) { this.add('stored', e.at); this.add('dried', e.at) }
      if (e.text === 'Made a fire') { this.add('fire', e.at); this.add('burned', e.at) }
      if (/^Ate /.test(e.text) && this.#hungry) this.add('hunger', e.at)
    }
    this.#last = s.events.at(-1)?.at ?? this.#last; this.#hungry = s.body.food < 35
  }
  hour(now: number) { const s = this.#world.state, n = this.#night; n.cold ||= degreesAt(now, s) < 4; n.frost ||= frost(now, s) > 0; n.wet ||= rainAt(now, s) > 0.2 }
  add(what: Count, at: number) {
    const counts = { ...this.w.counts, [what]: countOf(this.w, what) + 1 }, kind = MARKS.find(k => k === what) as MarkKind | undefined
    const marks = kind ? [...this.w.marks, { kind, at, text: 'You came through.' }] : this.w.marks, mine = marks.filter(m => m.kind === kind), old = mine.length > KEEPS ? mine[0] : undefined
    this.w = { ...this.w, counts, marks: marks.filter(m => m !== old) }; this.w.grade = earned(this.w)
  }
  #rule(at: number) { if (this.w.rules.length < 12) this.w = { ...this.w, rules: [...this.w.rules, { key: `r${this.w.rules.length}`, words: 'What I kept under my roof stayed dry.', for: 3, against: 0, is: 'firm', at }] } }
  get file() { return this.w }
  rulesOf() { return firmRules(this.w).map(r => r.words) }
  talliesOf(): { key: string; text: string }[] { return [] }
  prove() { return false }
  gradeOf() { return this.w.grade }
}

/** Lays his mat under his roof. false: he has no roof or no mat yet. */
function matUnder(w: World): boolean {
  const s = w.state, home = homesOf(s.built).find(roofed), mat = s.built.find(b => b.what === 'bed of leaves' && !b.held && b.left <= 0)
  if (!home || !mat || s.activity.kind !== 'idle') return false
  const [x, z] = outOf(home, 0, -0.12)
  s.built = s.built.map(b => (b.id === mat.id ? { ...b, x, z, turn: home.turn } : b))
  return true
}

/** One life, and how it stood on each of these days. */
export async function wiseLife(o: { way: keyof typeof WAYS; days: number[]; seed: number; life: number; grow: Set<Grow>; stub?: boolean }): Promise<At[]> {
  const top = mkdtempSync(join(tmpdir(), 'wise-')), dir = join(top, 'life'), out: At[] = [], last = Math.max(...o.days), signs: Record<string, number> = {}
  let note = (_: number, __: boolean) => {}, size = { system: 0, look: 0 }, start = 0, end = 0
  const watch: NonNullable<Life['watch']> = (w: World, clock: Virtual) => {
    const real = w.grown.parts.find(p => (p.name as string) === 'wise') as unknown as Keeper | undefined, stub = o.stub || !real ? new Stub(w) : undefined, it: Keeper = stub ?? real!, file = join(dir, 'wise.json')
    start = clock.now()
    note = (day, died) => {
      const f = it.file, bytes = stub ? JSON.stringify(stub.w).length : existsSync(file) ? statSync(file).size : 0
      out.push({ day, died, grade: it.gradeOf(), marks: f.marks.length, kinds: ([...MARKS, 'burned', 'dried', 'frost', 'fed', 'turned'] as const).filter(k => countOf(f, k)).map(k => `${k} ${countOf(f, k)}`).join(', '), rules: it.rulesOf().length, firm: firmRules(f).length, signs: Object.entries(signs).map(([k, n]) => `${k} ${n}`).join(', '), words: [...f.rules].map(r => `${r.is}, ${r.for} for and ${r.against} against${it.rulesOf().includes(r.words) ? '' : ', not in his thoughts'}: ${r.words}`), file: bytes, ...size })
    }
    let night = dayOf(start), laid = o.way !== 'careful'
    if (!laid) w.on('change', () => { laid ||= matUnder(w) })
    const heard = new Set<string>() // one sign in an hour, as if he read it
    const hour = () => {
      const now = clock.now()
      if (w.state.died) return
      end = now
      stub?.hour(now)
      if (w.state.activity.kind !== 'sleep') for (const g of signsOf(w.state, now, it.file, k => heard.has(k), w.grown.needs?.stores).slice(0, 1)) { heard.add(g.key); const k = g.key.split('/')[0]!; signs[k] = (signs[k] ?? 0) + 1 }
      if (dayOf(now) > night) { night = dayOf(now); it.talliesOf().some(t => it.prove(t.key, t.text.replace(/ It was so [^.]*\.$/, ''))) }
      const day = (now - start) / DAY
      for (const d of o.days) if (d < last && day >= d && day < d + HOUR / DAY - 1e-6) note(d, false)
      clock.after(HOUR, hour)
    }
    hour()
    const length = (v: unknown) => JSON.stringify(v, (_, x) => (x?.type === 'image' ? 0 : x))?.length ?? 0
    return p => { if (!p.output_config?.format) size = { system: length(p.system), look: length(p.messages.at(-1)) } }
  }
  try {
    const m = await live({ dir, policy: WAYS[o.way](), days: last, seed: o.seed, life: o.life, grow: o.grow, watch })
    note(m.died ? Math.round((10 * (end - start)) / DAY) / 10 : last, m.died) // his files are on the disk now
    return out
  } finally { rmSync(top, { recursive: true, force: true }) }
}

if (import.meta.main) {
  const ask = Object.fromEntries(process.argv.slice(2).map(a => a.split('='))) as Record<string, string | undefined>, stop = (why: string): never => { console.error(why); process.exit(1) }
  const ways = (ask.policy ?? 'careful,careless,idle').split(',') as (keyof typeof WAYS)[], days = (ask.days ?? '2,10,40,200').split(',').map(Number)
  if (ways.some(w => !Object.hasOwn(WAYS, w)) || days.some(d => !(d > 0)) || Object.keys(ask).some(k => !['policy', 'days', 'count', 'seed', 'stub', 'rules', 'grow'].includes(k))) stop('Use: node tools/wise-lives.ts [policy=careful,careless,idle] [days=2,10,40,200] [count=1] [seed=420] [stub=on] [rules=on] [grow=...]')
  if (process.env.ANTHROPIC_API_KEY && process.env.MIND === 'on') stop('The lab has no model, and here a key is set and MIND=on. Take one of them away.')
  for (const way of ways) for (let i = 1; i <= Number(ask.count ?? 1); i++) for (const a of await wiseLife({ way, days, seed: Number(ask.seed ?? 420), life: i, grow: growsIn(ask.grow ?? GROW), stub: ask.stub === 'on' })) {
    console.log(`${way} ${i}, day ${a.day}${a.died ? ' (he died)' : ''}: grade ${a.grade}, marks ${a.marks} (${a.kinds || 'none'}), rules ${a.rules} (firm ${a.firm}), wise.json ${a.file} letters, system text ${a.system}, one look ${a.look}, signs: ${a.signs || 'none'}`)
    if (ask.rules === 'on') for (const r of a.words) console.log(`  ${r}`)
  }
  process.exit(0)
}
