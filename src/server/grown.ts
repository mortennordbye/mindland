/** All that "grow" adds to one world, behind its flags: his drive, the kinds of stuff, the laws, the judge and the ground. world.ts, trying.ts and own.ts ask here. With no flag, and no file of it in the folder, nothing of it is there. */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { CANON_KINDS, LIKE } from '../shared/canon.ts'
import { ACTIONS, plainOf, STUFF, stuff, stuffIn, type Action, type Have } from '../shared/craft.ts'
import { grows } from '../shared/grow.ts'
import { apply, heatOf, keyOf, kindFrom, MOST_OF, real, type Law, type Question } from '../shared/laws.ts'
import { checked, HUES, LIMITS, MOST_KINDS, type Kind, type Prop } from '../shared/matter.ts'
import { does, partsIn } from '../shared/own.ts'
import { careAt } from '../shared/drive.ts'
import { homesOf, type Built } from '../shared/made.ts'
import { funAt, type Activity, type State, type View, type Way } from '../shared/state.ts'
import { Areas } from './areas.ts'
import { Drives } from './drives.ts'
import type { Invention } from './inventions.ts'
import type { Judge } from './judge.ts'
import { LawBook } from './lawbook.ts'
import { knownOf, Matters } from './matters.ts'
import { wallsOf, type Walls } from './walls.ts'

/** What is true round him now. fire: one burns beside him. wet: rain or snow falls on him. */
export type Round = { fire: boolean; water: boolean; sun: number; light: boolean; wet: boolean }
/** What came of a law. uses and good are by the keys of STUFF. fresh: the kinds that this world did not have before. */
export type Came = { uses: Have; good: Have; hours: number; sees: string; fresh: Kind[] }
/** Words that no act of today knows. As long as the laws do not answer, he does not know how. */
export const MIXES: Readonly<Record<string, { act: Action; more?: string }>> = {
  mix: { act: 'press' }, stir: { act: 'press' }, blend: { act: 'press' }, wash: { act: 'float', more: 'water' }, soak: { act: 'float', more: 'water' }, rinse: { act: 'float', more: 'water' }, pour: { act: 'float', more: 'water' }, melt: { act: 'cook' },
}
/** He shuts the air out: under earth, or with a lid on it. */
export const SHUT = /\b(cover\w*|bur(y|ied)|clos\w+|seal\w*|under)\b.*\b(earth|clay|sand|ash|mud|ground)\b|\b(lid|without air|no air|closed pot)\b/
const BLOWN = /\b(blow\w*|bellows|fan(ning|ned)?)\b/, IN_FIRE = /\b(fire|flames?|embers?|coals?)\b/, WET = /\b(water|stream|river|pool|pond|lake|soak\w*|wash\w*|wet)\b/
const LONGEST = 2 // hours. The rest of a long wait goes by without him: a try keeps his paws, and he must eat and sleep
const OWN = 'own' // in the place of the law: he put it together himself. It is no stuff of nature, so no question is about it
const ID = /~[1-9a-z][0-9a-z]*/g

/** What he does, in one word: the act of a try and of his work, and else the kind of what keeps his body busy. */
export const doing = (a: Activity): string => (a.kind === 'try' || a.kind === 'work' ? a.act : a.kind === 'idle' ? '' : a.kind)
const numbers = (k: object): Partial<Record<Prop, number>> => Object.fromEntries(Object.entries(k).flatMap(([p, v]) => (typeof v === 'number' && Object.hasOwn(LIMITS, p) ? [[p, v]] : p === 'hue' ? [[p, HUES.indexOf(v as never)]] : [])))
/** No id may reach him or a window, also when some old text puts a key where a word belongs. */
export const sayable = (text: string): string => (text.includes('~') ? text.replace(ID, id => (STUFF[id] ? plainOf(id) : id)) : text)

/** Stands for a new kind in a thing that he built, as long as the windows do not know new kinds. */
const LIKES: Record<string, string> = { grain: 'clay', rod: 'stick', sheet: 'bark', thread: 'vine', plate: 'flat stone', vessel: 'soft pot', drop: 'resin' }
const like = (id: string) => LIKES[(STUFF[id] as Kind | undefined)?.shape ?? ''] ?? 'stone'
const isId = (v: unknown): v is string => typeof v === 'string' && /^~[1-9a-z][0-9a-z]*$/.test(v)
/** The same without new kinds: what lies in a heap is not there, and in a thing that he built another stuff stands for it. What does not change stays the same object. */
function plain<T>(v: T): T {
  if (!v || typeof v !== 'object') return v
  if (Array.isArray(v)) { let other = false; const all = v.map(o => { const p = isId(o) ? like(o) : plain(o); if (p !== o) other = true; return p }); return (other ? all : v) as T }
  const out: Record<string, unknown> = {}
  let other = false
  for (const [k, o] of Object.entries(v)) {
    if (isId(k) || k === 'ask') { other = true; continue }
    const p = isId(o) ? like(o) : plain(o)
    if (p !== o) other = true
    out[k] = p
  }
  return (other ? out : v) as T
}
/** What a window can draw. Until it knows new kinds, it gets none: no id, and never what a kind really is. */
export function drawable(v: View): View {
  const a = v.state.activity, asks = a.kind === 'try' && !!a.then.ask
  return asks || Object.keys(STUFF).at(-1)!.startsWith('~') ? { ...v, state: plain(v.state) as State } : v
}

export class Grown {
  readonly drives?: Drives
  #home = '' // which one he was told about
  readonly matters?: Matters
  readonly book?: LawBook
  readonly areas?: Areas
  judge: Judge | undefined
  #send: (what: 'kind' | 'law', it: Kind | Law) => void
  constructor(dir: string, send: (what: 'kind' | 'law', it: Kind | Law) => void = () => {}) {
    this.#send = send
    if (grows('drive')) this.drives = new Drives(dir)
    // A life that has new kinds keeps them when the flag goes off again. Without them his heaps would hold something that nobody knows.
    if (grows('matter') || existsSync(join(dir, 'matter.json'))) { this.matters = new Matters(dir); this.matters.matter.open() }
    if (grows('laws')) this.book = new LawBook(dir, this.matters!.matter)
    if (grows('ground')) this.areas = new Areas(dir)
  }
  close(): void { this.matters?.matter.close() }
  /** Goes to the disk with the world. The kinds are there before it, see #add, and his drive goes with any file of the folder. */
  save(): void { this.areas?.save() }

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

  /** The kind of a key of STUFF. */
  #kind(key: string): Kind | undefined { return this.matters?.matter.byId(key) }
  /** Into the table, and to the disk at once: a heap must never name a kind that a power cut took away. */
  #add(all: Parameters<Matters['matter']['add']>[0][], now: number): Kind[] | undefined {
    const m = this.matters!.matter, fresh = all.filter(k => !m.byIs(k.is))
    if (m.size + fresh.length > MOST_KINDS || fresh.some(k => typeof checked({ ...k, id: '', at: now }) === 'string')) return
    const out = fresh.map(k => m.add(k, now))
    if (out.length) { this.matters!.save(); for (const k of out) this.#send('kind', k) }
    return out
  }
  /** What he put together himself, when it is small, is a kind too. His own name for it never gets in: only what it is made of. */
  own(b: Built, now: number): void {
    if (!grows('matter') || !does(b).small) return
    try {
      const parts = Object.entries(partsIn(b)), of = parts.map(([k]) => this.#kind(k)?.is).filter(k => k !== undefined), kilos = parts.reduce((sum, [k, n]) => sum + stuff(k).kg * n, 0)
      const props: Record<string, number> = {}
      for (const [k, n] of parts) for (const [p, v] of Object.entries(numbers(this.#kind(k) ?? stuff(k)))) if (!['kg', 'hue', 'food', 'drink', 'keeps', 'risk', 'melts', 'fires'].includes(p)) props[p] = (props[p] ?? 0) + (v * stuff(k).kg * n) / kilos
      this.#add([{ ...props, kg: kilos, is: `own thing of ${of.sort().join(' and ')}`.replace(/[^a-z' -]/g, ' ').slice(0, 40).trim(), shape: 'lump', depth: 1 + Math.max(0, ...parts.map(([k]) => this.#kind(k)?.depth ?? 0)), of, law: OWN }], now)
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
    const kinds = of.map(k => this.#kind(k))
    if (kinds.some(k => !k || k.law === OWN)) return
    return {
      act, of: kinds.map((k, i) => ({ is: k!.is, n: have[of[i]!]!, kg: stuff(of[i]!).kg, props: { ...numbers(LIKE[k!.is] ?? {}), ...numbers(k!) } })),
      around: { heat: heatOf({ fire: fire && at.fire, coal: false, walls: 0, blown: BLOWN.test(t), sun: at.sun }), water: wet, air: SHUT.test(t) ? 'closed' : BLOWN.test(t) ? 'blown' : 'open', light: at.light, ...(inPot && { vessel: this.#kind('pot')!.is }) },
    }
  }
  /** What nature does with it, when a law covers it. A law that cannot be used, also because the table is full, is none: he gets the answer of today. */
  answer(q: Question, now: number): Came | undefined {
    try {
      const m = this.matters!.matter, kindOf = (is: string) => m.byIs(is), hit = this.book!.find(q)
      if (!hit) return
      const hands = !['dry', 'hang', 'burn', 'cook', 'float'].includes(q.act), rounds = hands ? Math.min(hit.rounds, Math.max(1, Math.floor(LONGEST / hit.law.hours))) : hit.rounds
      const r = apply(hit.law, q, rounds, kindOf), key = new Map(q.of.map(o => [real(o.is), m.byIs(o.is)!.id]))
      const add = r.gives.filter(g => !m.byIs(g.is)).map(g => { const raw = CANON_KINDS.find(k => k.is === g.is); return raw ? { ...raw, of: Object.keys(r.uses), law: hit.law.id } : kindFrom(g, r.uses, kindOf, hit.law.id) })
      if (add.some(k => !k)) return
      const fresh = this.#add(add as Kind[], now)
      if (!fresh) return
      const by = (h: [string, number][]) => { const out: Have = {}; for (const [k, n] of h) out[k] = (out[k] ?? 0) + n; return out }
      const came = { uses: by(Object.entries(r.uses).map(([is, n]) => [key.get(is)!, n])), good: by(r.gives.map(g => [m.byIs(g.is)!.id, g.n])), hours: Math.min(LONGEST, r.hours), sees: r.sees, fresh }
      this.book!.used(hit.law.id)
      this.#send('law', hit.law)
      return came
    } catch (e) { this.#broken(e) }
  }
  /** Nobody knows what comes of it. true: the judge thinks about it while he works. false: it is written down as an open question. */
  asks(q: Question, now: number): boolean {
    try {
      if (this.book!.knows({ ...q, of: q.of.map(o => ({ ...o, n: 1000 })) })) return false // he has too little of it, and that is no open question
      if (this.book!.open.some(o => o.why === 'refused' && o.key === keyOf(q))) { this.book!.wall(q, 'refused', now); return false } // it was answered: nature does nothing here
      if (this.judge?.can) { void this.judge.decide(q); return true }
      this.book!.wall(q, this.judge ? 'no money' : 'no answer', now)
    } catch (e) { this.#broken(e) }
    return false
  }
  #broken(e: unknown): undefined { console.error('The laws:', e instanceof Error ? e.message : e) }

  /** The list for the workshop, without a word of his. */
  walls(inventions: readonly Invention[], day: number): Walls | undefined { return grows('walls') && this.book ? wallsOf({ book: this.book, matter: this.matters!.matter, inventions, day }) : undefined }
}
