/** All that "grow" adds to one world, behind its flags: his drive, the kinds of stuff, the laws, the judge and the ground. world.ts, trying.ts and own.ts ask here. With no flag, and no file of it in the folder, nothing of it is there. */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { ACTIONS, plainOf, STUFF, stuff, stuffIn, type Action, type Have } from '../shared/craft.ts'
import { grows, type Grow } from '../shared/grow.ts'
import { heatOf, MOST_OF, type Law, type Question } from '../shared/laws.ts'
import { HUES, LIMITS, type Kind, type Prop } from '../shared/matter.ts'
import { does, partsIn } from '../shared/own.ts'
import { careAt } from '../shared/drive.ts'
import { kindLook, MOST_LOOKS, type Kinds } from '../shared/kinds.ts'
import { meansOfFire } from '../shared/fire.ts'
import { homesOf, type Built } from '../shared/made.ts'
import { funAt, type Activity, type State, type View, type Way } from '../shared/state.ts'
import { putOver } from '../shared/land.ts'
import { Earth } from './earth.ts'
import { Groves } from './grove.ts'
import { CANON_KINDS } from '../shared/canon.ts'
import { RULES, type Lie } from '../shared/deposits.ts'
import { isRawPlace, rawAt, rawOf } from '../shared/raws.ts'
import { Boat } from './boat.ts'
import { Carts } from './cart.ts'
import { Cups } from './cup.ts'
import { Drives } from './drives.ts'
import { Farm } from './farm.ts'
import { Feels } from './feels.ts'
import { Bees } from './bees.ts'
import { Between } from './between.ts'
import { Idle } from './idle.ts'
import { Interests } from './interests.ts'
import type { Invention } from './inventions.ts'
import type { Judge } from './judge.ts'
import { NeedKeeper } from './needs.ts'
import { Ties } from './ties.ts'
import { LawBook } from './lawbook.ts'
import { knownOf, Matters, OWN } from './matters.ts'
import { wallsOf, type Walls } from './walls.ts'
import { Learns } from './learns.ts'
import { Lore } from './lore.ts'
import type { Body } from './making.ts'
import { Other } from './other.ts'
import { asked, type Lends, type Part } from './part.ts'
import { Pets } from './pets.ts'
import { Picture } from './picture.ts'
import { Plants } from './planted.ts'
import { Rides } from './ride.ts'
import { Said } from './said.ts'
import { ID } from './sayable.ts'
import { Stirs } from './stirs.ts'
import { Sprout } from './sprout.ts'
import { Stone } from './stone.ts'
import { Hangs } from './stores.ts'
import { Swift } from './swift.ts'
import { Trails } from './trails.ts'
import { Troubles } from './troubles.ts'
import type { Try } from './trying.ts'
import { Wisdom } from './wise.ts'

/** The parts with a voice of their own, see part.ts, in their order. sprout moves the time of a take, so it comes before those that read it. cup answers only for a cup that he names. farm comes before pets, so that "let the cow into the pen" is about the pen. bees comes before boat: both make a log hollow, and bees leaves it to the boat at the water. wise is the last one: it reads what the others keep. */
const PARTS = { hangs: Hangs, learns: Learns, sprout: Sprout, cup: Cups, lore: Lore, trails: Trails, other: Other, swift: Swift, stone: Stone, ride: Rides, cart: Carts, farm: Farm, bees: Bees, boat: Boat, pets: Pets, birch: Groves, plant: Plants, wise: Wisdom, interest: Interests, better: Troubles, stirs: Stirs, between: Between, idle: Idle, order: Picture } satisfies Partial<Record<Grow, new (l: Lends) => Part>>
type Parts = { [K in keyof typeof PARTS]: InstanceType<(typeof PARTS)[K]> }
const MOST_AT_ONCE = 20 // events that the parts themselves make in one pulse

/** What is true round him now. fire: one burns beside him. wet: rain or snow falls on him. */
export type Round = { fire: boolean; water: boolean; sun: number; light: boolean; wet: boolean }
/** What came of a law. uses and good are by the keys of STUFF. fresh: the kinds that this world did not have before. */
export type Came = { uses: Have; good: Have; hours: number; sees: string; fresh: Kind[] }
/** Words that no act of today knows. As long as the laws do not answer, he does not know how. */
export const MIXES: Readonly<Record<string, { act: Action; more?: string }>> = {
  mix: { act: 'press' }, stir: { act: 'press' }, blend: { act: 'press' }, wash: { act: 'float', more: 'water' }, soak: { act: 'float', more: 'water' }, rinse: { act: 'float', more: 'water' }, pour: { act: 'float', more: 'water' }, melt: { act: 'cook' },
}
/** What he does for his fire, in words that no act of today knows. */
export const FEEDS = /^(add|bank|stoke|keep|tend|fuel|refuel|rekindle|relight|maintain)$/
/** Acts that change stuff by itself. How sticks stand, lean, are tied or lie on each other is not in a question, so nobody can answer it. */
const CHANGES: readonly Action[] = ['press', 'rub', 'hit', 'burn', 'cook', 'dry', 'hang', 'float', 'spread']
const STANDS = /\b(stand\w*|lean\w*|upright|roof\w*|walls?|posts?|beams?|house|home|hut|shelter|den|fence|frame|door|floor|bed|nest|table|bench|chair|shelf|box|basket|trap|cage|cloak|blanket|hat|rope|knot\w*|tie\w*|tied|bind\w*|bound|hold\w*|support\w*|bridge|raft|tower|heap|pile|stack\w*|row|ring|circle|path|spear|axe|handle|tool|swing|kite|toy|puppet|figure|digging|dig|shade|cover|sign|mark)\b/
const BLOWN = /\b(blow\w*|bellows|fan(ning|ned)?)\b/, IN_FIRE = /\b(fire|flames?|embers?|coals?)\b/, WET = /\b(water|stream|river|pool|pond|lake|soak\w*|wash\w*|wet)\b/
const LONGEST = 2 // hours. The rest of a long wait goes by without him: a try keeps his paws, and he must eat and sleep
const ALONE: readonly Action[] = ['dry', 'hang', 'burn', 'cook', 'float'] // the sun, the fire and the water work on all of it at once
const WHERE: Record<Lie, string> = { bank: 'Along the water', scar: 'Where the earth lies open in the slope', vein: 'In the rock that looks out of the hill', crust: 'On the flat ground', bed: 'Round a burnt tree', seep: 'Where something dark comes out of the ground', wash: 'In small round pieces at the edge of the water' }

/** What he does, in one word: the act of a try and of his work, and else the kind of what keeps his body busy. */
export const doing = (a: Activity): string => (a.kind === 'try' || a.kind === 'work' ? a.act : a.kind === 'idle' ? '' : a.kind)
const numbers = (k: object): Partial<Record<Prop, number>> => Object.fromEntries(Object.entries(k).flatMap(([p, v]) => (typeof v === 'number' && Object.hasOwn(LIMITS, p) ? [[p, v]] : p === 'hue' ? [[p, HUES.indexOf(v as never)]] : [])))

/** Stands for a new kind in a thing that he built, for a window that is older than new kinds. */
const LIKES: Record<string, string> = { grain: 'clay', rod: 'stick', sheet: 'bark', thread: 'vine', plate: 'flat stone', vessel: 'soft pot', drop: 'resin' }
const like = (id: string) => LIKES[(STUFF[id] as Kind | undefined)?.shape ?? ''] ?? 'stone'
/** An id can also stand inside a longer text, like the key of what he played with. */
const word = (v: unknown): unknown => (typeof v === 'string' ? (v.includes('~') ? v.replace(ID, id => (STUFF[id] ? like(id) : id)) : v) : plain(v))
const isId = (v: unknown): v is string => typeof v === 'string' && /^~[1-9a-z][0-9a-z]*$/.test(v)
/** The same without new kinds: what lies in a heap is not there, and in a thing that he built another stuff stands for it. What does not change stays the same object. */
function plain<T>(v: T): T {
  if (!v || typeof v !== 'object') return v
  if (Array.isArray(v)) { let other = false; const all = v.map(o => { const p = word(o); if (p !== o) other = true; return p }); return (other ? all : v) as T }
  const out: Record<string, unknown> = {}
  let other = false
  for (const [k, o] of Object.entries(v)) {
    if (isId(k) || k === 'ask') { other = true; continue }
    const p = word(o), name = word(k) as string
    if (p !== o || name !== k) other = true
    out[name] = p
  }
  return (other ? out : v) as T
}
/** The ids that a part of the state names, in their order. */
function idsIn(v: unknown, out: Set<string>): void {
  if (typeof v === 'string') { if (v.includes('~')) for (const id of v.match(ID) ?? []) if (STUFF[id]) out.add(id) } else if (Array.isArray(v)) for (const o of v) idsIn(o, out)
  else if (v && typeof v === 'object') for (const [k, o] of Object.entries(v)) { if (isId(k) && STUFF[k]) out.add(k); idsIn(o, out) }
}
/** A window gets the words and the look of each new kind that the state names, those near him first, and never what it really is. What the judge is asked stays here. With no new kind it is the same object. */
export function named(v: View): View {
  const s = v.state, a = s.activity, asks = a.kind === 'try' && !!a.then.ask, any = Object.keys(STUFF).at(-1)!.startsWith('~')
  if (!asks && !any && !v.kinds) return v
  const ids = new Set<string>(), far = (o: { x: number; z: number }) => (o.x - s.x) ** 2 + (o.z - s.z) ** 2, near = <T extends { x: number; z: number }>(all: T[]) => [...all].sort((a, b) => far(a) - far(b))
  for (const o of [s.carry, s.wears, a, near(s.heaps), near(s.built), s]) idsIn(o, ids)
  const kinds: Kinds = Object.fromEntries([...ids].slice(0, MOST_LOOKS).map(id => [id, v.kinds?.[id] ?? kindLook(STUFF[id] as Kind)])), { kinds: _, ...rest } = v
  return { ...rest, ...(ids.size && { kinds }), ...(asks && { state: { ...s, activity: { ...a, then: { ...a.then, ask: undefined } } } }) }
}
/** The same for how it is now. With raw kinds in the land the state always says how much is gone of them: from that a window knows that it draws them. */
export function drawable(v: View): View {
  const n = named(v)
  const { dug, ...rest } = n.state
  return grows('matter') === !!dug ? n : { ...n, state: dug ? rest : { ...rest, dug: {} } }
}
/** For a page that was open before the windows knew new kinds. It would stop at the first one. */
export function older(v: View): View { const { kinds, ...rest } = v; return kinds || v.state.dug ? { ...rest, state: plain(v.state) as State } : v }

/** Can the question hold what he tries? Only stuff that changes by itself. A thing that he builds or puts somewhere, and stiff wood that lies there, is no such question. */
function seen(q: Question, idea: string): boolean {
  const p = (o: Question['of'][number], k: Prop) => o.props[k] ?? 0, wood = q.of.every(o => p(o, 'stiff') > 0.5 && p(o, 'long') > 0), some = (k: Prop, least: number) => q.of.some(o => p(o, k) >= least)
  if (!CHANGES.includes(q.act) || (!['press', 'rub', 'burn', 'cook'].includes(q.act) && STANDS.test(idea.toLowerCase()))) return false // a paint for the wall is still a question about the paint
  if (['dry', 'hang'].includes(q.act)) return some('wet', 0.1) && !some('long', 0.5)
  if (q.act === 'burn' || q.act === 'cook') return true
  if (wood) return false
  if (q.act === 'hit') return some('hard', 0.6) || some('brittle', 0.4)
  return q.of.length > 1 && ['sticky', 'dye', 'grain', 'wet', 'dissolves', 'bites', 'salt'].some(k => some(k as Prop, 0.3)) || q.act === 'float' && some('dissolves', 0.1)
}

export class Grown {
  readonly drives?: Drives
  readonly feels?: Feels
  /** What his body needs, and what he depends on. Both only with "needs". */
  readonly needs?: NeedKeeper
  readonly ties?: Ties
  #home = '' // which one he was told about
  readonly matters?: Matters
  readonly book?: LawBook
  readonly earth?: Earth
  judge: Judge | undefined
  #send: (what: 'kind' | 'law', it: Kind | Law) => void
  /** The parts of PARTS that are on. */
  readonly parts: readonly Part[]
  /** Their one voice. There when a part is on. */
  readonly said?: Said
  constructor(dir: string, now: number, send: (what: 'kind' | 'law', it: Kind | Law) => void, body: Body) {
    this.#send = send
    if (grows('drive')) { this.drives = new Drives(dir); this.feels = new Feels(dir) }
    if (grows('needs')) { this.needs = new NeedKeeper(dir); this.ties = new Ties(dir, now) }
    // Eggs and milk of "pets", the round slices of "cart", what the field of "farm" gives, the honey of "bees" and the seeds of "plant" are such kinds too. A life that has new kinds keeps them when the flag goes off again. Without them his heaps would hold something that nobody knows.
    if (grows('matter') || grows('pets') || grows('farm') || grows('cart') || grows('bees') || grows('plant') || existsSync(join(dir, 'matter.json'))) { this.matters = new Matters(dir); this.matters.matter.open() }
    if (grows('laws')) this.book = new LawBook(dir, this.matters!.matter)
    if (grows('ground')) this.earth = new Earth(dir); else putOver()
    this.parts = (Object.keys(PARTS) as (keyof Parts)[]).filter(grows).map(k => new PARTS[k]({ dir, body }))
    if (this.parts.length) this.said = new Said(dir)
  }
  /** Another life lies in the folder from now on, or an older hour of this one. What the judge still says belongs to nobody. gives: the money of today, which is spent all the same. */
  end(): LawBook['today'] | undefined { this.judge = undefined; this.close(); return this.book?.end() }
  close(): void { this.matters?.matter.close(); this.earth?.close(); for (const p of this.parts) asked(p, () => p.close()); this.said?.close() }
  /** The ground goes to the disk together with the world. The kinds are there before it, see answer(), and his drive goes with any file of the folder. world: writes world.json. */
  save(state: State, world: () => void): void { if (this.earth) this.earth.save(state, world); else world() }

  // ---- the parts with a voice of their own

  part<T extends Part>(name: Grow): T | undefined { return this.parts.find(p => p.name === name) as T | undefined }
  /** Asks one part for something. undefined: it is off, it broke, or it has nothing to say. */
  by<K extends keyof Parts, R>(name: K, what: (p: Parts[K]) => R): R | undefined { const p = this.part<Parts[K]>(name); return p && asked(p, () => what(p)) }
  /** A try that one of them knows. */
  attempt(t: Try): string | undefined { for (const p of this.parts) { const says = p.attempt && asked(p, () => p.attempt!(t)); if (says !== undefined) return says } return undefined }
  #events: (string | undefined)[] | undefined
  /** Time went on, or something changed. What a part changes by itself comes to all of them after it, and not in the middle. */
  pulse(s: State, now: number, event?: string): void {
    if (!this.parts.length || s.died || !s.woke) return
    if (this.#events) { if (event && this.#events.length < MOST_AT_ONCE) this.#events.push(event); return }
    this.#events = [event]
    try { for (const e of this.#events) for (const p of this.parts) if (p.pulse) asked(p, () => p.pulse!(s, now, e)) } finally { this.#events = undefined }
  }
  held(by: number): void { for (const p of this.parts) asked(p, () => p.held(by)); this.said?.held(by) }
  wentBack(now: number, by: number): void { for (const p of this.parts) asked(p, () => p.wentBack(now, by)); this.said?.wentBack(now, by) }
  /** What he hears of them in this look. quiet: when it hurts, only his body speaks. */
  facts(s: State, now: number, quiet: boolean): string[] { return this.said?.lines(quiet ? [] : this.parts, s, now) ?? [] }
  /** A fact about this step of his plan. came: it reached him. */
  step(text: string, s: State, now: number): { text: string; came(): void } | undefined {
    const f = this.by('lore', l => l.step(text, s, now)), { said } = this
    return f && said?.may(f, now) ? { text: f.text, came: () => said.heard(this.part('lore')!, [f.key], now) } : undefined
  }
  /** Why this step of his plan waits for another part of the year. */
  waits(text: string, s: State, now: number): string | undefined { return this.by('lore', l => l.waits(text, s, now)) }
  #next: View['next']
  /** What a window gets of them: { next }, or nothing. The same object as long as nothing in it is new. */
  get next(): { next?: NonNullable<View['next']> } {
    if (!this.parts.length) return {}
    const all = { trails: this.by('trails', p => p.shows()), other: this.by('other', p => p.shows()), sprout: this.by('sprout', p => p.shows()), stone: this.by('stone', p => p.shows()), pets: this.by('pets', p => p.shows()), farm: this.by('farm', p => p.shows()), cart: this.by('cart', p => p.shows()), grove: this.by('birch', p => p.shows()), boat: this.by('boat', p => p.shows()), bees: this.by('bees', p => p.shows()), plant: this.by('plant', p => p.shows()), wise: this.by('wise', p => p.shows()), ride: this.by('ride', p => p.shows()), cup: this.by('cup', p => p.shows()), stirs: this.by('stirs', p => p.shows()) }, had = this.#next
    if (!all.trails && !all.other && !all.sprout && !all.stone && !all.pets && !all.farm && !all.cart && !all.grove && !all.boat && !all.bees && !all.plant && !all.wise && !all.ride && !all.cup && !all.stirs) return {}
    if (!had || had.trails !== all.trails || had.other !== all.other || had.sprout !== all.sprout || had.stone !== all.stone || had.pets !== all.pets || had.farm !== all.farm || had.cart !== all.cart || had.grove !== all.grove || had.boat !== all.boat || had.bees !== all.bees || had.plant !== all.plant || had.wise !== all.wise || had.ride !== all.ride || had.cup !== all.cup || had.stirs !== all.stirs) this.#next = { ...(all.trails && { trails: all.trails }), ...(all.other && { other: all.other }), ...(all.sprout && { sprout: all.sprout }), ...(all.stone && { stone: all.stone }), ...(all.pets && { pets: all.pets }), ...(all.farm && { farm: all.farm }), ...(all.cart && { cart: all.cart }), ...(all.grove && { grove: all.grove }), ...(all.boat && { boat: all.boat }), ...(all.bees && { bees: all.bees }), ...(all.plant && { plant: all.plant }), ...(all.wise && { wise: all.wise }), ...(all.ride && { ride: all.ride }), ...(all.cup && { cup: all.cup }), ...(all.stirs && { stirs: all.stirs }) }
    return { next: this.#next! }
  }

  // ---- his drive

  /** Two facts at most: how bored he is, and how his home looks when he is there. told() says that they reached him. */
  tell(s: State, now: number): string[] {
    const d = this.drives
    if (!d) return []
    const [home] = homesOf(s.built), at = home && Math.hypot(home.x - s.x, home.z - s.z) < 9 ? home : undefined, care = at && careAt(s.built, at.x, at.z)
    if (at && at.id !== this.#home) { if (this.#home) d.settle(care!, now); this.#home = at.id } // another home: nothing to compare it with
    return d.tell(funAt(s, now), now, care)
  }

  // ---- kinds

  #met: Record<string, number> | undefined
  /** He sees places with raw kinds. What this world did not have is in the table from now on, so its words stay the same. One sentence for each that is new to him: only what he sees. */
  meets(things: Record<string, number>, now: number): string[] {
    if (!this.matters || !grows('matter') || things === this.#met) return []
    this.#met = things
    const m = this.matters.matter, out: string[] = []
    for (const [raw, id] of new Map(Object.keys(things).filter(isRawPlace).map(id => [rawAt(id), id] as const))) {
      const kind = raw && !m.byIs(raw) && CANON_KINDS.find(k => k.is === raw), k = kind && m.add(kind, now)
      if (!k) continue
      this.#send('kind', k)
      out.push(`${WHERE[rawOf(id)?.lie ?? RULES[raw].lie]} you see ${plainOf(k.id)}. You have not seen this before.`)
    }
    if (out.length) this.matters.save() // before anything of it can be in a heap
    return out
  }

  /** The kind of a key of STUFF. */
  #kind(key: string): Kind | undefined { return this.matters?.matter.byId(key) }
  /** What he put together himself, when it is small, is a kind too. His own name for it never gets in: only what it is made of. */
  own(b: Built, now: number): void {
    if (!grows('matter') || !does(b).small) return
    try {
      const parts = Object.entries(partsIn(b)), of = parts.map(([k]) => this.#kind(k)?.is).filter(k => k !== undefined), kilos = parts.reduce((sum, [k, n]) => sum + stuff(k).kg * n, 0)
      const props: Record<string, number> = {}
      for (const [k, n] of parts) for (const [p, v] of Object.entries(numbers(this.#kind(k) ?? stuff(k)))) if (!['kg', 'hue', 'food', 'drink', 'keeps', 'risk', 'melts', 'fires'].includes(p)) props[p] = (props[p] ?? 0) + (v * stuff(k).kg * n) / kilos
      const m = this.matters!.matter, had = m.size, k = m.add({ ...props, kg: kilos, is: `own thing of ${of.sort().join(' and ')}`.replace(/[^a-z' -]/g, ' ').slice(0, 40).trim(), shape: 'lump', depth: 1 + Math.max(0, ...parts.map(([k]) => this.#kind(k)?.depth ?? 0)), of, law: OWN }, now)
      if (k && m.size > had) { this.matters!.save(); this.#send('kind', k) }
    } catch (e) { this.#broken(e) }
  }
  /** His own name for a kind, by any word that means it. undefined: these are no words for a new kind. */
  name(what: string, name: string): string | undefined {
    const id = this.matters && stuffIn(what)
    if (!id?.startsWith('~')) return
    const m = this.matters!.matter
    m.name(id, name)
    const named = m.byId(id)?.named
    if (!named || !name.toLowerCase().includes(named.toLowerCase())) return `"${name.slice(0, 40)}" cannot be its name. It means something else already, or it is no name.`
    this.matters!.save()
    return `For you it is "${named}" now.`
  }
  /** What he found out about the stuff that is in his paws and beside him. What he put together himself is told elsewhere. */
  known(have: Have, ways: readonly Way[]): string[] { return this.matters?.matter.size ? knownOf(have, ways, this.matters.matter) : [] }

  // ---- laws

  /** The question that this try is. undefined: something is missing that he can see himself, like a fire or water, and the answer of today says it. */
  question(act: Action, have: Have, words: string, at: Round, all: Have = have): Question | undefined {
    if (!this.book || !ACTIONS.includes(act)) return
    const t = words.toLowerCase(), hot = act === 'burn' || act === 'cook', fire = hot || IN_FIRE.test(t), wet = act === 'float' || WET.test(t), keys = Object.keys(have)
    const inPot = keys.length > 1 && !!have.pot || !!all.pot && !have.pot && (act === 'cook' || /\bpot\b/.test(t)), of = keys.filter(k => !(inPot && k === 'pot'))
    if (!of.length || of.length > MOST_OF || (hot && !at.fire) || (wet && !at.water && !(inPot && act === 'cook')) || (['dry', 'hang'].includes(act) && at.wet)) return
    const kinds = of.map(k => this.#kind(k)), round = fire && this.by('stone', p => p.heat(have)) || { coal: false, walls: 0 }
    if (kinds.some(k => !k || k.law === OWN)) return
    return {
      act, of: kinds.map((k, i) => ({ is: k!.is, n: have[of[i]!]!, kg: stuff(of[i]!).kg, props: numbers(k!) })),
      around: { heat: heatOf({ fire: fire && at.fire, ...round, blown: BLOWN.test(t), sun: at.sun }), water: wet, air: meansOfFire(t) === 'coal' ? 'closed' : BLOWN.test(t) ? 'blown' : 'open', light: at.light, ...(inPot && { vessel: this.#kind('pot')!.is }) },
    }
  }
  /** What nature does with it, when a law covers it. A law that cannot be used, also because the table is full, is none: he gets the answer of today. */
  answer(q: Question, now: number): Came | undefined {
    try {
      const m = this.matters!.matter, had = m.size, hit = this.book!.find(q)
      if (!hit || (!hit.law.gives.length && hit.law.inputs.every(i => i.stays))) return // "nothing comes of it" is no better than what he hears today, and that can have a hint
      // The work of his paws has an end. He does so many rounds as fit into it, and the rest of his stuff stays.
      const most = ALONE.includes(q.act) ? hit.rounds : Math.max(1, Math.floor(LONGEST / hit.law.hours)), r = this.book!.work(hit.rounds > most ? { ...q, of: q.of.map(o => ({ ...o, n: Math.min(o.n, (hit.law.inputs.reduce((n, i) => Math.max(n, i.n), 1)) * most) })) } : q, now)
      if (!r) return
      const fresh = Object.keys(r.gives).filter(k => k.startsWith('~')).map(k => m.byId(k)!).filter(k => k.at === now && k.law === r.law.id && !this.#told.has(k.id))
      if (m.size > had) this.matters!.save() // at once: a heap must never name a kind that a power cut took away
      for (const k of fresh) { this.#told.add(k.id); this.#send('kind', k) }
      this.#send('law', r.law)
      return { uses: r.uses, good: r.gives, hours: Math.min(LONGEST, r.hours), sees: r.sees, fresh }
    } catch (e) { this.#broken(e) }
  }
  #told = new Set<string>() // the kinds that were sent
  /** A law makes something of this, and he only has too little of it. */
  tooLittle(q: Question): boolean { return this.book!.tooLittle(q) }
  /** Nobody knows what comes of it. true: the judge thinks about it while he works. false: it is written down as an open question. */
  asks(q: Question, now: number, idea = ''): boolean {
    try {
      if (!seen(q, idea)) return false
      if (this.book!.knows(q)) return false
      if (this.book!.refused(q)) { this.book!.refuse(q, now); return false }
      if (this.judge?.can) { void this.judge.decide(q); return true }
      this.book!.wall(q, this.judge ? 'no money' : 'no answer', now)
    } catch (e) { this.#broken(e) }
    return false
  }
  #broken(e: unknown): undefined { console.error('The laws:', e instanceof Error ? e.message : e) }

  /** The list for the workshop, without a word of his. */
  walls(inventions: readonly Invention[], day: number): Walls | undefined { return grows('walls') && this.book ? wallsOf({ book: this.book, matter: this.matters!.matter, inventions, day }) : undefined }
}
