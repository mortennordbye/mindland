/**
 * The usual way with a thing of his: he goes there and does what he did there the last times, as one act. It costs one thought, or none when it is a strong habit. It stops at each surprise. Only with "needs".
 * Each act goes through the functions of the world that his own acts use, so nothing comes from nothing. What he reads is what the world says to these acts, and SAYS.
 * When he took food out of it and always brought that to the same place (his rack, his fire), the way goes on there: see onward() and Round.
 * A run is only in the memory: after a new start of the program there is none, and what the body does at that moment gets its end as always.
 */
import type Anthropic from '@anthropic-ai/sdk'
import { HOUR, MINUTE } from '../shared/clock.ts'
import { hogAt, hogName } from '../shared/animals.ts'
import { calledBeast, out } from '../shared/beasts.ts'
import { actOf, isOne, parse, plainOf, stuff, wordOf } from '../shared/craft.ts'
import { mayReachHim } from '../shared/grow.ts'
import { placesOf, type Built } from '../shared/made.ts'
import { amountAt, sourcesNear } from '../shared/nature.ts'
import { EDGES, type Worst } from '../shared/need.ts'
import { knownPlaces } from '../shared/seen.ts'
import { didFail, needs } from '../shared/state.ts'
import { FIRE, goneSays, HELPS, isPlace, keyOf, MOST_MOVES, NEAR, yours, type Move, type Onward, type Tending, type Tie } from '../shared/ties.ts'
import { make } from './making-tools.ts'
import type { Ties } from './ties.ts'
import type { World } from './world.ts'

/** The tools that a usual way can hold. "try" only to put wood on a fire, to hang something up and to mend. */
export const USUAL_ACTS: ReadonlySet<string> = new Set(['look_at', 'gather', 'eat', 'drink', 'put_down', 'try', 'go_on', 'water_plants'])
export const SOON = 10 * MINUTE, SHY = 6 // so long after he came an act belongs to the thing, and metres to an animal that stops him
export const BROKE_TWICE = 2
export const NO_USUAL = 'You have no usual way with it yet.'
/** Only in his tools when a tie has a usual way. */
export const LOOK_AFTER: Anthropic.Tool = { name: 'look_after', description: 'Go to a thing of yours and do there what you did the last times. When you always brought what you took there to the same place, you go on to that place too.', input_schema: { type: 'object', properties: { thing: { type: 'string', description: 'Its name.' } }, required: ['thing'], additionalProperties: false } }
/** What he reads that no other act says. {it}: "your fish trap". test/usual.test.ts reads each one. */
export const SAYS = {
  went: 'You went to {it}.', burns: 'The fire burns.', low: 'The fire burns, but it is low.', out: 'The fire is out.', old: 'What lies there smells old.', ripe: 'Something in it is ripe.',
  noWood: 'You have nothing with you that the fire can eat.', noWay: 'You did not come to {it}.', animal: '{who} is near you, and you stopped.', came: 'Something came between, and you stopped.', nothing: 'You did nothing more there.', held: 'You came by {who}, and you stopped.',
} as const

const REACH = 1.5, THERE = 1.5, MOVED = 1, NEAR_PLACE = 8, GONE_NEAR = 5 // metres: what his paws reach, how near his spot he is there, so far from its old spot a thing is another one's doing, and how near a place and the spot of a thing that is gone he must be
const LEAVES = 5, HUNGRY = 75, THIRSTY = 92, FILLS = 98, FULL = 97 // his body alone leaves so many in a store, and eats and drinks only under these: the rule of habits.ts. FILLS and FULL are those of eat() in trying.ts
const FURTHEST = 150 // metres: so far his body goes alone, as FURTHEST_ALONE in habits.ts
const FRESH = 0.3, OLD = 0.7, LARGE = 13 * HOUR // food that smells old, and a fire that takes no more wood
const NOT_ITS_FAULT = /^(Your paws are full|The fire is as large)/

// ---- what he did, and if it was the same

type Kind = 'look' | 'take' | 'eat' | 'drink' | 'lay' | 'hang' | 'burn' | 'mend' | 'water' | 'cook'
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : ''), hisThings = (m: Move) => (Array.isArray(m.input.things) ? m.input.things : []).map(text)
/** What an act is about: the stuffs. Empty when he named none. */
const kindsOf = (m: Move): string[] => (m.name === 'try' ? hisThings(m) : m.name === 'go_on' || m.name === 'look_at' ? [] : [text(m.input.what)]).flatMap(o => parse(o)?.what ?? []).sort()
const foods = (m: Move) => kindsOf(m).filter(k => stuff(k).food), ON_FIRE = /^((on|onto|over|in|into) )?(the |my )?fire$/
/** To pick up food that lies in or on a thing is to take it, whatever tool he says it with. */
export function plainMove(m: Move): Move {
  const what = text(m.input.thing), k = m.name === 'pick_up' && m.n !== undefined ? parse(what)?.what : undefined
  if (!k || !stuff(k).food) return m
  const how_many = m.input.how_many ?? (isOne(what) ? 1 : undefined)
  return { name: 'gather', input: { what, ...(how_many !== undefined && { how_many }) }, n: m.n! }
}
/** What an act is. undefined: it belongs to no usual way. "cook" belongs only to the place where he brings his food. */
function kindOf(m: Move): Kind | undefined {
  const fuel = () => { const all = kindsOf(m); return all.length > 0 && all.every(k => stuff(k).burns && !stuff(k).food) }, on = text(m.input.on).toLowerCase()
  switch (m.name) {
    case 'look_at': return 'look'
    case 'gather': return 'take'
    case 'eat': case 'drink': return m.name
    case 'water_plants': return 'water'
    case 'go_on': return 'mend'
    case 'put_down': return !/\bfire\b/.test(on) ? 'lay' : fuel() ? 'burn' : ON_FIRE.test(on) && foods(m).length ? 'cook' : undefined
    case 'try': {
      const act = actOf(text(m.input.action), '', {}), words = `${on} ${text(m.input.where)} ${text(m.input.idea)}`.toLowerCase(), fire = /\b(fire|flames?|coals|embers)\b/.test(words)
      if (/\b(mend|repair|patch)/.test(words)) return 'mend'
      if ((act === 'hang' || act === 'dry') && !fire && kindsOf(m).length) return 'hang'
      if (act === 'cook' && foods(m).length) return 'cook'
      return (act === 'burn' || (fire && ['stack', 'spread', 'lean', 'throw'].includes(act ?? ''))) && fuel() ? 'burn' : undefined
    }
  }
}
/** The thing that he puts something into, on or beside with this act, waters or mends, in his words. */
export function usesOf(m: Move): string | undefined { const k = kindOf(m); return k === 'water' ? 'garden bed' : k === 'mend' ? text(m.input.thing) || text(m.input.on) || undefined : k === 'lay' || k === 'hang' || k === 'burn' ? text(m.input.on) || (k === 'burn' ? 'fire' : undefined) : undefined }
/** The acts for a usual way: up to the first one that belongs to none, because what comes after it needs it. The looks go, since he always looks first. Only looks are one look. */
function core(acts: readonly Move[]): Move[] {
  const end = acts.findIndex(m => !kindOf(m) || kindOf(m) === 'cook'), all = end < 0 ? acts : acts.slice(0, end), does = all.filter(m => kindOf(m) !== 'look').slice(0, MOST_MOVES)
  return does.length ? does : all.slice(0, 1)
}
const like = (a: Move, b: Move) => { const x = kindsOf(a), y = kindsOf(b); return kindOf(a) === kindOf(b) && (!x.length || !y.length || x.join() === y.join()) } // "eat" and "eat fish" are the same
/** A drink on the way makes no other way of it. */
const dry = (all: readonly Move[]) => { const out = all.filter(m => kindOf(m) !== 'drink'); return out.length ? out : all }
const same = (all: readonly Move[], others: readonly Move[]) => { const a = dry(all), b = dry(others); return a.length === b.length && a.every((m, i) => like(m, b[i]!)) }
/** Is it only the beginning of the other one? */
const begins = (a: readonly Move[], b: readonly Move[]) => (a.every(m => kindOf(m) === 'look') && b.some(m => kindOf(m) !== 'look')) || (a.length < b.length && same(a, b.slice(0, a.length)))

/** A visit is over. acts: what he did there, in order. It gives the tie with `last`, and with `usual` when this visit was like the one before. Pure. Ties calls it. */
export function learn(tie: Tie, acts: readonly Move[]): Tie {
  const is = core(acts), { last } = tie
  if (!is.length) return tie
  if ((tie.runs.at(-1)?.got ?? 0) <= 0 && [last, tie.usual].some(o => o && begins(is, o))) return tie // there was nothing for him this time. So he only looked, and that is no other way
  if (!last || !same(is, last)) return { ...tie, last: is }
  const { broke: _, ...rest } = tie
  let i = 0; const before = dry(last), acts_ = dry(is) // the drinks have no partner in the visit before
  return { ...rest, last: is, usual: is.map(m => { const was = acts_.includes(m) ? before[i++] : undefined; return kindsOf(m).length || !was || !kindsOf(was).length ? m : was }) } // the one in which he named it
}
/** What he does with food that he took somewhere else, when it is the end of a round: he lays it down, hangs it up or cooks it. Without numbers, since there is another number of them each time. what: the food that he took. */
export function brings(m: Move, what: string): { does: Move; cooks: boolean } | undefined {
  const k = kindOf(m)
  if ((k !== 'lay' && k !== 'hang' && k !== 'cook') || !kindsOf(m).includes(what)) return
  const name = plainOf(what), on = text(m.input.on)
  return { cooks: k === 'cook', does: { name: m.name, input: { ...(m.name === 'try' ? { action: text(m.input.action), things: [name] } : { what: name }), ...(on && { on }) } } }
}
/** He brought it there. Two times in a row the same place with the same food, and it is a part of the way with this thing. Pure. Ties calls it. */
export function onward(tie: Tie, is: Onward): Tie {
  const { next } = tie, again = next && next.to === is.to && kindsOf(next.does).join() === kindsOf(is.does).join()
  return { ...tie, next: is, ...(again && { then: is }) }
}

// ---- where it is, and what he sees there

type Pt = [number, number]
const far = (a: { x: number; z: number }, [x, z]: Pt) => Math.hypot(a.x - x, a.z - z)
/** Where he goes for it: to where it was at his last look. it: the thing is still there. undefined: he carries it. */
function spotOf(w: World, t: Tie): { it: boolean; at: Pt; stand: Pt } | undefined {
  const s = w.state, was: Pt = [t.x, t.z], b = s.built.find(b => b.id === t.id)
  if (b?.held) return
  if (isPlace(t.id)) { const p = knownPlaces(s).find(p => p.id === t.id); return { it: !!p, at: p?.at ?? was, stand: p?.stand ?? was } }
  const fire = s.fires.find(f => f.id === t.id), at = fire ?? b ?? s.built.find(b => b.site === t.id)
  if (!at || far(at, was) > MOVED) return { it: false, at: was, stand: was } // what became of it he cannot know before he is there
  return { it: true, at: [at.x, at.z], stand: b ? w.making.stand(b) : placesOf(s).find(p => p.at[0] === at.x && p.at[1] === at.z && (p.name === 'fire') === !!fire)?.stand ?? [at.x, at.z] }
}
const levels = (look: string) => new Map(look.split('|').filter(p => p.includes(':')).map(p => { const i = p.lastIndexOf(':'); return [p.slice(0, i), Number(p.slice(i + 1))] as const }))
/** Is something there that he never saw there, or is something gone or broken that he did not take? was, is: keyOf() at his last look and now. knows: he knows this stuff from there, because he takes it there or lays it there. takes: only what he takes there. */
function strange(was: string, is: string, does: ReadonlySet<Kind>, knows: (k: string) => boolean, takes: (k: string) => boolean): boolean {
  const a = levels(was), b = levels(is), dries = (k: string) => k.replace(/^h /, 'h dried ')
  for (const [k, n] of b) {
    const old = a.get(k) ?? (k.startsWith('h dried ') ? a.get(k.replace('h dried ', 'h ')) : undefined) // it hung there and became dry
    if (k.startsWith('h ') && (k.endsWith('~') ? old === undefined || knows(k.slice(2, -1)) : old === undefined && !knows(k.slice(2)))) return true // old food where he takes food is never as always
    if ((k.startsWith('w') && !does.has('mend') || k.startsWith('d')) && n < (old ?? 0)) return true
    if (k.startsWith('r ') && n === 3 && old !== 3 && !does.has('take')) return true
    if (k === 'b' && !n && (does.has('burn') || does.has('cook'))) return true
  }
  for (const k of a.keys()) if (!b.has(k) && !(k.startsWith('h ') && b.has(dries(k))) && (/^[dw]/.test(k) || (k.startsWith('r ') && !does.has('take')) || (k.startsWith('h ') && !takes(k.slice(2).replace('~', ''))))) return true
  return false
}
/** An animal that walks: the hedgehog, the fox and the others. Small birds are everywhere, and nobody stops for each of them. */
function animalNear(w: World): string | undefined {
  const s = w.state, now = w.now(), hog = hogAt(s.wild.hog, now, s.built), near = (p: { x: number; z: number }) => Math.hypot(p.x - s.x, p.z - s.z) < SHY
  if (hog.does !== 'den' && near(hog)) return hogName(s.wild)
  const o = out(s, now).find(o => near(o.at) && o.at.does !== 'sleep')
  return o && calledBeast(o.kind, o.b)
}

// ---- one run

class Run implements Tending {
  #w: World
  #ties: Ties
  #t: Tie // as it was before he went. What he sees there is held against this
  #alone: boolean
  #many: boolean
  #said: string[] = []
  #step: 'go' | 'way' | 'do' | 'over' = 'go'
  #left: Move[]
  #taken: string | undefined
  #woke: number
  #why = false // he has read what stopped him
  #worst: Worst | undefined
  stopped = false
  did = 0 // acts that worked, without the look
  came = false
  #ran: (worked: boolean) => void
  #onward: boolean // it is the end of a round, and he heard only of the first place that he goes there
  /** ran: who hears if it worked. Without it, it is the usual way with this thing itself. */
  constructor(w: World, ties: Ties, t: Tie, alone: boolean, ran?: (worked: boolean) => void) {
    this.#ran = ran ?? (worked => ties.ran(t.id, worked)); this.#onward = !!ran
    this.#w = w; this.#ties = ties; this.#t = t; this.#alone = alone; this.#left = t.usual!.filter(m => kindOf(m) !== 'look')
    this.#many = ties.all.some(o => o.id !== t.id && o.name === t.name && !isPlace(o.id)); this.#woke = w.state.woke; this.#worst = this.#need()
  }
  get says() { return this.#said.join(' ') }
  get #it() { return yours(this.#t, undefined, this.#many) }
  #need() { return (this.#w as { worst?(): Worst | undefined }).worst?.() }
  #tell(says: string) { if (says && !this.#said.includes(says)) this.#said.push(says) }
  #say(what: keyof typeof SAYS, who = '') { this.#tell(SAYS[what].replace('{it}', this.#it).replace('{who}', who)) }
  /** worked: undefined says nothing about the way itself, as at a surprise. */
  #end(worked?: boolean): false {
    if (this.#step === 'over') return false
    this.#step = 'over'
    if (this.came && !isPlace(this.#t.id)) this.#ties.sees(this.#w.state, this.#w.now(), this.#t) // what is left there he sees too
    if (worked !== undefined) this.#ran(worked)
    return false
  }
  #stop(worked?: boolean): false { this.stopped = true; if (this.came && this.#left.length && !this.#why) this.#say('nothing'); return this.#end(worked) }

  /** It is over as always, and nothing came between. Then this is the food that he took there and still has. */
  took(): string | undefined {
    const k = this.#taken
    if (this.stopped || this.#step !== 'over' || !k || !this.#w.state.carry[k]) return
    if (this.#between()) { this.stopped = true; return }
    return k
  }
  next(): boolean {
    const s = this.#w.state
    if (this.#step === 'over') return false
    if (s.activity.kind !== 'idle' || s.died || s.waits) return this.#stop()
    if (this.#step === 'go') {
      const to = spotOf(this.#w, this.#t)
      if (!to) return this.#stop()
      this.#step = 'way'
      if (far(s, to.stand) > REACH / 2) {
        const { name } = this.#t; this.#w.goTo(to.stand, to.it ? (/^\p{Lu}/u.test(name) ? name : `the ${name}`) : undefined)
        if ((this.#w.state.activity.kind as string) === 'walk') return true
      }
    }
    if (this.#step === 'way' && !this.#arrives()) return false
    return this.#acts()
  }

  /** He is there. He looks first, and then he sees if all is as always. */
  #arrives(): boolean {
    const w = this.#w, t = this.#t, s = w.state, now = w.now(), to = spotOf(w, t), place = isPlace(t.id)
    if (!to || (far(s, to.stand) > THERE && far(s, to.at) > (place ? NEAR_PLACE : to.it ? NEAR : GONE_NEAR))) { this.#say('noWay'); return this.#stop(!s.unheard.length && s.woke === this.#woke ? false : undefined) }
    this.#step = 'do'
    if (!this.#alone || this.#onward) this.#say('went')
    const is = to.it ? keyOf(s, t.id, now) : undefined
    if (is === undefined) { this.#tell(goneSays(t, this.#many)); const all = this.#stop(false); if (keyOf(s, t.id, now) === undefined) this.#ties.ended(t.id); return all }
    this.came = true
    const all = levels(is), fire = all.get('b')
    if (fire !== undefined) this.#say(fire > 1 ? 'burns' : fire ? 'low' : 'out'); else this.#tell(w.lookAt(t.name))
    if ([...all.keys()].some(k => k.endsWith('~')) && !/\b(old|bad)\b/.test(this.says)) this.#say('old')
    if ([...all].some(([k, n]) => k.startsWith('r ') && n === 3)) this.#say('ripe')
    if (!place) this.#ties.sees(s, now, t)
    const does = new Set(this.#left.flatMap(m => kindOf(m) ?? [])), taking = this.#left.filter(m => ['take', 'eat'].includes(kindOf(m)!)), named = new Set(this.#left.flatMap(kindsOf)), open = taking.some(m => !kindsOf(m).length), { known } = s
    const takes = (k: string) => taking.some(m => kindsOf(m).includes(k)) || (open && !!known[`ate ${k}`] && !known[`ill ${k}`]) // without a name it is what he knows as good food
    if (!place && strange(t.look, is, does, k => named.has(k) || takes(k), takes)) return this.#stop()
    return true
  }

  /** What stops him between two acts. */
  #between(): boolean {
    const w = this.#w, s = w.state, to = spotOf(w, this.#t), worst = this.#need()
    if (s.unheard.length) { this.#say('came'); return this.#why = true }
    const animal = animalNear(w)
    if (animal) { const who = animal[0]!.toUpperCase() + animal.slice(1); this.#say('animal', mayReachHim(`${who} is near you.`) ? who : 'An animal'); return this.#why = true }
    const held = w.grown.by('interest', p => p.stops(s, w.now(), this.#t.id)) // something that he wonders about
    if (held) { this.#say('held', held); return this.#why = true }
    const key = worst?.step === 4 && !(this.#worst?.step === 4 && this.#worst.key === worst.key) ? worst.key : undefined
    return s.woke !== this.#woke || !to?.it || (far(s, to.stand) > THERE && far(s, to.at) > (isPlace(this.#t.id) ? NEAR_PLACE : NEAR)) || (!!key && !HELPS[key].some(g => this.#t.gave[g]))
  }

  #acts(): boolean {
    if (this.#between()) return this.#stop()
    for (let m = this.#left[0]; m; m = this.#left[0]) {
      const now = this.#ready(m)
      if (now === 'stop') return this.#stop()
      if (now) { const goes = this.#does(m, now); if (goes !== 'at once') return goes; if (this.#between()) return this.#stop(); continue }
      this.#left.shift() // there is nothing for it this time
    }
    return this.#end(true)
  }
  /** Through the same door as his own act. */
  #does(m: Move, input: Move['input']): boolean | 'at once' {
    const w = this.#w, was = w.state.activity, { carry, holding } = w.state, kind = kindOf(m)!, on = text(input.on) || undefined, what = text(input.what) || undefined
    const says = m.name === 'eat' ? w.eat(what?.toLowerCase() ?? '') : m.name === 'drink' ? w.drink() : m.name === 'water_plants' ? w.water()
      : m.name === 'put_down' ? (w.held() && !what ? w.putDown(on?.replace(/^the /i, '').toLowerCase()) : w.making.tries.layDown(what, on, typeof input.how_many === 'number' ? Math.max(1, Math.round(input.how_many)) : undefined)) : make(w, m.name, input) ?? ''
    const s = w.state, a = s.activity, began = a !== was && a.kind !== 'idle', other = kind === 'take' && a.kind === 'try' && !isPlace(this.#t.id) // his paws went into the stream, and not into the trap
    this.#tell(says)
    if (!(began ? a.kind !== 'try' || !didFail(a.then.event) : s.carry !== carry || s.holding !== holding)) return this.#stop(NOT_ITS_FAULT.test(says) ? undefined : false)
    this.#left.shift(); this.did++
    if (kind === 'take') this.#taken = a.kind === 'gather' ? a.what : undefined
    // His paws did something there, so what is another one now did not come by itself. But a run teaches no way: it is one already.
    this.#ties.did(m, true, w.now()); this.#ties.did(m, false, w.now())
    if (other) { this.#left = []; return true }
    return began || 'at once'
  }

  /** What he does now for this act: the same as the last times, or as much of it as there is. undefined: nothing, and he goes on. */
  #ready(m: Move): Move['input'] | 'stop' | undefined {
    const w = this.#w, s = w.state, t = this.#t, now = w.now(), alone = this.#alone, tries = w.making.tries, b = s.built.find(b => b.id === t.id), here = s.heaps.find(h => h.in === t.id)?.has ?? {}, food = s.body.food
    const place = isPlace(t.id), named = kindsOf(m)[0], only = Object.keys(here).length === 1 ? Object.keys(here)[0] : undefined
    const grows = (k: string) => k.startsWith('~') || sourcesNear([s.x, s.z], REACH).some(o => o.what === k && amountAt(o, s.taken, now, s) > 0)
    /** So many he needs until he is full. */
    const need = (k: string) => (food < HUNGRY ? Math.ceil((FILLS - food) / stuff(k).food!) : 0), safe = (k: string) => !!stuff(k).food && !stuff(k).risk
    /** His body alone eats raw fish only out of his trap, where he chose to eat it on both visits that made this way: when it is fresh, when he is hungry, and not when it made him ill the last time. */
    const caught = (k: string) => k === 'fish' && b?.what === 'fish trap' && food < EDGES.food[1]! && !((s.known['ill fish'] ?? 0) > (s.known['ate fish'] ?? 0)) && Math.max(here[k]?.old ?? 0, s.carry[k]?.old ?? 0) < FRESH
    switch (kindOf(m)) {
      case 'take': {
        if (b?.what === 'garden bed') { const k = named ?? tries.rowsOf(b).find(r => r?.what && r.grown >= 1)?.what; return k && tries.rowsOf(b).some(r => r?.what === k && r.grown >= 1) ? { ...m.input, what: plainOf(k) } : undefined }
        const k = named ?? only
        if (place) return (named ? grows(named) : !alone) && !(alone && named === 'fish') ? m.input : undefined // to catch one is no taking
        if (!k || !b) return named && s.fires.some(f => f.id === t.id && f.coal && f.until <= now) ? m.input : undefined
        if (!here[k]) return
        if (tries.heaps().find(h => h.has[k])?.in !== t.id) return 'stop' // another heap of it is nearer, and his paws would go there
        if (alone && b.what === 'fish trap' && food >= HUNGRY) return { ...m.input, what: wordOf(k), how_many: Math.min(here[k].n, typeof m.input.how_many === 'number' ? m.input.how_many : m.n ?? 1) } // he is full: no more than the last times, and the rest stays in the water
        if (!alone || b.what === 'fish trap' || !stuff(k).food) return named ? m.input : { ...m.input, what: wordOf(k) }
        if (this.#left.some(o => kindOf(o) === 'eat' && (kindsOf(o)[0] ?? this.#named()) === k)) return // he eats it out of the store, where it is counted
        const n = safe(k) ? Math.min(here[k].n - LEAVES, need(k)) : 0 // his own store
        return n >= 1 ? { what: wordOf(k), how_many: Math.floor(n) } : undefined
      }
      case 'eat': {
        const k = named ?? (alone ? this.#named() : this.#taken ?? only), have = k && (place ? tries.eatable(k)?.what === k : here[k] ?? s.carry[k])
        if (food > FULL || (named && !have)) return
        if (!alone) return k && !have ? undefined : k ? (tries.eatable(k)?.old ?? 0) > OLD ? undefined : named ? m.input : { ...m.input, what: plainOf(k) } : place ? m.input : undefined
        if (!k || !have || !(safe(k) || caught(k)) || (tries.eatable(k)?.old ?? 0) > OLD) return
        const heap = tries.heaps().find(h => h.has[k]), most = heap && !caught(k) ? heap.has[k]!.n - LEAVES : Infinity, n = Math.floor(Math.min(need(k), most)) // he eats first what lies there, and then what is in his paws
        return n >= 1 ? { what: `${n} ${wordOf(k)}` } : undefined
      }
      case 'drink': return alone && needs(s, now).water >= THIRSTY ? undefined : m.input
      case 'water': return b && tries.rowsOf(b).some(r => r) ? m.input : undefined
      case 'lay': return named ? (s.carry[named] ? m.input : undefined) : w.held() ? (alone ? undefined : m.input) : Object.keys(s.carry).length ? m.input : undefined
      case 'hang': { const all = this.#has(m, k => !!s.carry[k]); return all && { ...m.input, things: all } }
      case 'cook': { if (alone) return 'stop'; const all = this.#has(m, k => !!s.carry[k]); return all && (m.name === 'try' ? { ...m.input, things: all } : m.input) }
      case 'burn': {
        if (alone) return 'stop' // his body alone feeds no fire and mends nothing
        const have = tries.have(), fire = s.fires.find(f => f.id === t.id), all = m.name === 'try' ? this.#has(m, k => !!have[k]) : s.carry[named!] && []
        if (fire && fire.until - now > LARGE) return
        if (!all) { this.#say('noWood'); this.#why = true; return 'stop' }
        return m.name === 'try' ? { ...m.input, things: all } : m.input
      }
      case 'mend': return alone ? 'stop' : s.built.some((o: Built) => (o.id === t.id || o.site === t.id) && o.left <= 0 && o.wear > 0.1) ? m.input : undefined
    }
  }
  /** What he took in his usual way and named: then "eat" without a word is this. */
  #named() { return this.#t.usual!.filter(m => kindOf(m) === 'take').flatMap(kindsOf).at(-1) }
  /** The things of an act that are here, and not more of them than there are. */
  #has(m: Move, ok: (k: string) => boolean): string[] | undefined {
    const have = this.#w.making.tries.have(), all = hisThings(m).flatMap(o => { const p = parse(o); return p && ok(p.what) ? [p.n > have[p.what]! ? `${have[p.what]} ${p.what}` : o] : [] })
    return all.length ? all : undefined
  }
}

/** The usual way with a thing, and after it the place where he always brings what he took. Each of the two stops at its own surprises. */
class Round implements Tending {
  #w: World; #ties: Ties; #id: string; #alone: boolean; #first: Run; #then: Run | undefined; #asked = false
  constructor(w: World, ties: Ties, t: Tie, alone: boolean) { this.#w = w; this.#ties = ties; this.#id = t.id; this.#alone = alone; this.#first = new Run(w, ties, t, alone) }
  get says() { return [this.#first.says, this.#then?.says].filter(Boolean).join(' ') }
  get stopped() { return this.#first.stopped || !!this.#then?.stopped }
  get did() { return this.#first.did + (this.#then?.did ?? 0) }
  get came() { return this.#first.came }
  next(): boolean {
    if (this.#then) return this.#then.next()
    if (this.#first.next()) return true
    if (this.#asked) return false
    this.#asked = true
    return !!(this.#then = this.#goesOn())?.next()
  }
  #goesOn(): Run | undefined {
    const w = this.#w, s = w.state, now = w.now(), then = this.#ties.byId(this.#id)?.then, k = then && this.#first.took()
    if (!k || !kindsOf(then.does).includes(k)) return
    const to = then.to === FIRE ? this.#fire() : this.#ties.byId(then.to), t = to && { ...to, usual: [then.does] }, spot = t && spotOf(w, t)
    if (!spot || (this.#alone && (then.to === FIRE || far(s, spot.stand) > FURTHEST))) return // his body alone cooks nothing
    return new Run(w, this.#ties, t.look ? t : { ...t, look: keyOf(s, t.id, now) ?? '' }, this.#alone, worked => this.#ties.wentOn(this.#id, worked))
  }
  /** The fire that he means now: one that burns before cold ash. That it burns he sees when he is there. */
  #fire(): Tie | undefined {
    const w = this.#w, s = w.state, now = w.now(), at = w.place('fire')?.at, f = at && s.fires.find(f => f.x === at[0] && f.z === at[1])
    return f && (this.#ties.byId(f.id) ?? { id: f.id, name: 'fire', x: f.x, z: f.z, since: now, worth: 0, at: now, gave: {}, seen: now, look: keyOf(s, f.id, now) ?? '', n: 0, runs: [] })
  }
}

/** One run of it, for the body alone (HabitKeeper) and for lookAfter(). undefined: there is no usual way. It begins nothing before next(). alone: he only takes, lays down, hangs up, waters and drinks. He eats only what he ate there before, no food with a risk but the fresh fish of his own trap when he is hungry, and he leaves some in a store. */
export function tending(w: World, ties: Ties, id: string, alone: boolean): Tending | undefined { return run(w, ties, ties.byId(id), alone) }
function run(w: World, ties: Ties, t: Tie | undefined, alone: boolean): Round | undefined { return t?.usual?.length && spotOf(w, t) ? new Round(w, ties, t, alone) : undefined }
/** The act of the tool: all of the run, and what he saw and did in one text. worked: false when nothing happened or it stopped at once. It waits for his body between the acts, so the caller must await it. */
export async function lookAfter(w: World, ties: Ties, thing: string): Promise<{ says: string; worked: boolean }> {
  const named = ties.byName(w.state, thing), t = named?.usual?.length ? named : ties.all.filter(o => o.name === named?.name && o.usual?.length).sort((a, b) => far(w.state, [a.x, a.z]) - far(w.state, [b.x, b.z]))[0]
  w.mine()
  await w.settled()
  const r = run(w, ties, t, false)
  if (!r) return { says: NO_USUAL, worked: false }
  while (r.next()) await w.settled()
  return { says: r.says, worked: r.came && !(r.stopped && !r.did) }
}
