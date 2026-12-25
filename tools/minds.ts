/** Minds without a model, for the lab. They cost nothing. */
import type Anthropic from '@anthropic-ai/sdk'
import type { Client } from '../src/server/mind.ts'
import { Sense } from '../src/server/wander.ts'
import type { World } from '../src/server/world.ts'
import { DAY, HOUR, hourOf } from '../src/shared/clock.ts'
import { ACTIONS, plainOf, some, stuff } from '../src/shared/craft.ts'
import { findPath, waterNear, type Pt } from '../src/shared/land.ts'
import { distanceTo, walkable } from '../src/shared/made.ts'
import { MATERIALS } from '../src/shared/nature.ts'
import { FEELS, NEED_KEYS, STRAYS, TOMORROW, type NeedKey, type NeedStep } from '../src/shared/need.ts'
import { knownRaws } from '../src/shared/raws.ts'
import { knownPlaces, KNOWS, standAt } from '../src/shared/seen.ts'
import { needs, type State, type Stroke } from '../src/shared/state.ts'
import { SAYS } from '../src/shared/ties.ts'
import { stepsOf } from './measure.ts'

/** One use of a tool, as the model would give it. */
export type Move = { name: string; input: Record<string, unknown> }
/** A mind without a model. It gets the world to read, never to change, and gives the moves of one thought. n: the number of this thought, from 0. heard: what the last request told him. */
export type Policy = (w: World, chance: () => number, n: number, heard?: Heard) => Move[]
/** lines: of the last look. came: the answers to his last acts. tools: what he can do now. */
export type Heard = { lines: string[]; came: string[]; tools: ReadonlySet<string> }

// ---- the good sense of wander.ts, through the tools

const LEG = 19, SAME = 0.3, AGAIN = 2 * HOUR // metres of one walk (the tool takes 20). The same act at the same spot is not tried again for so long, when nothing began the last time
const far = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])
/** The point on this way that is still one walk from its beginning. */
export function legOf(path: Pt[], most = LEG): Pt {
  const from = path[0]!
  let at = from
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1]!, path[i]!], steps = Math.max(1, Math.ceil(far(a, b) / 0.5))
    for (let k = 1; k <= steps; k++) { const p: Pt = k === steps ? b : [a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps]; if (far(from, p) > most) return at; at = p }
  }
  return at
}

/**
 * Sense moves a World by itself. Here it gets one that only looks like it: it reads the real one, and what it wants to do becomes a move.
 * It decides on what came of an act at once ("is he busy now?"), but here he acts after the thought. So each act counts as begun. When nothing began, the next thought asks Sense the same again, and the same act at the same spot says so.
 * Whatever Sense uses and this does not know is an error, so that a change of wander.ts cannot reach the real world in silence.
 */
class Hands {
  #w!: World
  #s!: State
  #moves: Move[] = []
  #sense: Sense | undefined
  #asked: { key: string; at: Pt; began: boolean; ended: string; was: State['activity'] } | undefined
  #nothing = new Map<string, { at: Pt; until: number }>()
  #ended = new Map<string, string>() // how a try ended the last time

  /** The moves of the next step that is worth a thought, and what it was for. only: other steps give nothing. minds: the needs that he thinks of now. The others look well to him, and what swims in a trap he cannot know. */
  step(w: World, chance: () => number, only?: 'body', minds?: ReadonlySet<NeedKey>): Move[] {
    if (this.#w !== w) { this.#w = w; w.on('change', () => this.#saw()); this.#sense = undefined }
    this.#sense ??= new Sense(this.#shadow(), chance)
    const a = this.#asked
    if (a) { if (!a.began) this.#nothing.set(a.key, { at: a.at, until: w.now() + AGAIN }); if (a.ended) this.#ended.set(a.key, a.ended) }
    this.#asked = undefined
    for (let i = 0; i < 12; i++) {
      this.#moves = []
      this.#s = { ...w.state, activity: { kind: 'idle' }, ...(minds && seeming(w.state, minds, w.now())) }
      const what = this.#sense.step()
      if (only && what !== only) { this.#asked = undefined; return [] }
      if (this.#moves.length) return this.#moves
    }
    return []
  }
  /** Did the last move begin something? What his body does alone is not it. */
  #saw() {
    const a = this.#asked, now = this.#w.state.activity
    if (!a || a.began || now === a.was || now.kind === 'idle' || this.#w.alone) return
    a.began = true
    if (now.kind === 'try') a.ended = now.then.event
  }
  #now(name: string, input: Record<string, unknown> = {}): string { this.#moves.push({ name, input }); return '' }
  /** An act that keeps his body busy. */
  #busy(name: string, input: Record<string, unknown> = {}, key = JSON.stringify([name, input])): string {
    const at: Pt = [this.#s.x, this.#s.z], no = this.#nothing.get(key), start = this.#w.now()
    if (no && far(no.at, at) < SAME && start < no.until) return ''
    this.#moves.push({ name, input })
    this.#asked = { key, at, began: false, ended: '', was: this.#w.state.activity }
    this.#s.activity = name === 'try' ? { kind: 'try', act: 'hit', start, until: start + 1, then: { event: this.#ended.get(key) ?? '' } } : { kind: 'rest', start, until: start + 1 }
    return ''
  }
  #goTo(to: Pt): string {
    const s = this.#s, from: Pt = [s.x, s.z], d = far(from, to)
    if (d < 0.15) return ''
    const name = d > LEG && this.#called(to)
    if (name) return this.#busy('walk_to', { target: name })
    const p = d > LEG ? legOf(findPath(from, to, walkable(s.built))) : to, long = far(from, p)
    if (long < 0.15) return '' // there is no way that is nearer
    const turn = ((s.heading - Math.atan2(p[0] - from[0], p[1] - from[1])) * 180) / Math.PI
    return this.#busy('walk', { turn_degrees: turn - 360 * Math.round(turn / 360), metres: long }, `walk ${to.map(v => v.toFixed(1))}`)
  }
  /** The word that brings him there: what grows or lies there, or the name of the place. */
  #called(to: Pt): string | undefined {
    const w = this.#w, s = w.state, t = w.making.tries, what = MATERIALS.find(k => { const at = t.source(k); return at && far(at, to) < SAME && far(t.lies(k)!, to) < SAME })
    if (what && !knownPlaces(s).some(p => p.name === what)) return what
    return knownPlaces(s).find(p => far(standAt(s, p), to) < SAME && w.place(p.name)?.at.join() === p.at.join())?.name
  }

  #shadow(): World {
    const it = this, only = (what: string, o: object) => new Proxy(o, { get(o, k) { if (typeof k === 'string' && !(k in o)) throw new Error(`Sense uses ${what}.${k}, and the lab has no tool for it`); return Reflect.get(o, k) } })
    const optional = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))
    const tries = only('tries', {
      have: () => it.#w.making.tries.have(), source: (k: string) => it.#w.making.tries.source(k), branches: (t: { x: number; z: number }) => it.#w.making.tries.branches(t),
      get room() { return it.#w.making.tries.room }, get load() { return it.#w.making.tries.load },
      gather: (what?: string, how_many?: number) => it.#busy('gather', optional({ what, how_many })),
      attempt: (t: { action: string; things: string[]; on?: string; where?: string; idea?: string }) => it.#busy('try', optional(t), `try ${t.action} ${t.idea} ${t.on}`),
      goOn: (thing?: string) => it.#busy('go_on', optional({ thing })),
      layDown: (what?: string, on?: string) => it.#now('put_down', optional({ what, on })),
    })
    const making = only('making', { tries, colours: () => it.#w.making.colours(), sing: (words: string) => it.#busy('sing', { words }) })
    return only('world', {
      get state() { return it.#s }, now: () => it.#w.now(), making,
      goTo: (p: Pt) => it.#goTo(p), walk: (turn_degrees: number, metres: number) => it.#busy('walk', { turn_degrees, metres }), walkTo: (target: string) => it.#busy('walk_to', { target }),
      turn: (degrees: number) => { it.#now('turn', { degrees }); it.#s.heading = (it.#s.heading - (degrees * Math.PI) / 180) % (2 * Math.PI) },
      drink: () => it.#busy('drink'), wash: () => it.#busy('wash'), relieve: () => it.#busy('relieve_yourself'), eat: (what?: string) => it.#busy('eat', optional({ what })),
      sleep: () => it.#busy('sleep'), rest: (minutes: number) => it.#busy('rest', { minutes }), putDown: () => it.#now('put_down'),
      draw: (title: string, lines: Stroke[]) => it.#busy('draw', { title, lines }),
    }) as World
  }
}

/** His life as it seems to one who thinks only of these needs. */
function seeming(s: State, minds: ReadonlySet<NeedKey>, now: number): Partial<State> {
  const well = (k: 'food' | 'water' | 'warm') => (minds.has(k) ? s.body[k] : 100)
  return { body: { ...s.body, food: well('food'), water: well('water'), warm: well('warm') }, ...(!minds.has('toilet') && { relieved: now }), ...(!minds.has('clean') && { washed: now }), heaps: s.heaps.filter(h => !trapsOf(s).some(b => b.id === h.in)) }
}
const trapsOf = (s: State) => s.built.filter(b => b.what === 'fish trap' && !b.held)

// ---- the free time of the others

const pick = <T>(all: readonly T[], chance: () => number): T => all[Math.floor(chance() * all.length)]!
const rest = (chance: () => number): Move[] => [{ name: 'rest', input: { minutes: Math.round(20 + 40 * chance()) } }]

/** Known places again and again, and now and then a way that he does not know. */
function walks(w: World, chance: () => number): Move[] {
  const s = w.state, dice = chance(), known = [...knownPlaces(s), ...s.items.filter(i => i.id !== s.holding).map(i => ({ name: i.name, at: [i.x, i.z] as Pt }))]
  if (dice < 0.15 || !known.length) return [{ name: 'walk', input: { turn_degrees: Math.round(chance() * 360 - 180), metres: 15 } }]
  if (dice < 0.3) return rest(chance)
  if (dice < 0.65) return [{ name: 'walk_to', input: { target: pick(known, chance).name } }]
  const near = known.filter(p => far(p.at, [s.x, s.z]) < 12)
  return [{ name: 'look_at', input: { target: pick(near.length ? near : known, chance).name } }]
}

/** The word that he would say for it. A new kind has no word but the ones that he reads. */
const called = (k: string) => (k.startsWith('~') ? plainOf(k) : k)
/** The same few places near him, and rest. Nothing in it is new after some days. */
function stays(w: World, chance: () => number): Move[] {
  const s = w.state, near = knownPlaces(s).map(p => ({ name: p.name, d: far(p.at, [s.x, s.z]) })).sort((a, b) => a.d - b.d).slice(0, 4)
  return near.length && chance() < 0.4 ? [{ name: 'walk_to', input: { target: pick(near, chance).name } }] : rest(chance)
}

const SETTLES = 3 * DAY, ROUND = 5 // so long he makes things, and then so many places are his round
/** He makes things for some days like the homebody. Then he only walks to the same places where he was before, looks at them and rests. */
function circles(): Policy {
  const all = new Hands(); let round: string[] = []
  return (w, chance) => {
    const s = w.state, early = w.now() - s.born < SETTLES, m = all.step(w, chance, early ? undefined : 'body')
    if (m.length || early) return m.length ? m : rest(chance)
    if (!round.length) round = [...new Set(knownPlaces(s).filter(p => p.name in s.known).sort((a, b) => far(a.at, [s.x, s.z]) - far(b.at, [s.x, s.z])).map(p => p.name))].slice(0, ROUND)
    const dice = chance()
    return dice < 0.4 || !round.length ? rest(chance) : [{ name: dice < 0.8 ? 'walk_to' : 'look_at', input: { target: pick(round, chance) } }]
  }
}

const ENOUGH = 3 // kinds of stuff beside him: then most of his free time is for trying
/** new_: so often he goes to a raw kind when he has seen one. What he sees and does not know draws a finder. */
function gathers(w: World, chance: () => number, new_ = 0): Move[] {
  const t = w.making.tries, raws = [...new Set(knownRaws(w.state, KNOWS).filter(o => o.n > 0).map(o => o.what))], known = [...MATERIALS.filter(k => t.source(k)), ...raws], what = known.length ? pick(raws.length && new_ && chance() < new_ ? raws : known, chance) : undefined
  if (!what) return walks(w, chance)
  return [...(t.room - t.load < Math.max(1.5, stuff(what).kg) && Object.keys(w.state.carry).length ? [{ name: 'put_down', input: {} }] : []), { name: 'walk_to', input: { target: called(what) } }, { name: 'gather', input: { what: called(what), how_many: 1 + Math.floor(4 * chance()) } }]
}
/** He knows no law. But he takes one thing at a time, or one and a stone, and what is new to him more often than what he knows. With what a fire needs beside him he makes one. He brings things to it, and what is new also to the water, and now and then he covers it there. */
function seeks(w: World, chance: () => number): Move[] {
  const s = w.state, now = w.now(), have = w.making.tries.have(), kinds = Object.keys(have), at: Pt = [s.x, s.z], lit = s.fires.filter(f => f.until > now), near = lit.some(f => far([f.x, f.z], at) < 1.9)
  if (s.holding) return [{ name: 'put_down', input: {} }]
  if (kinds.length < ENOUGH || chance() < 0.12) return gathers(w, chance, 0.4)
  const fine = ['grass', 'bark', 'leaves'].find(k => have[k]), wood = ['stick', 'pole'].find(k => have[k])
  if (!lit.length && have.flint! >= 2 && fine && wood) return [{ name: 'try', input: { action: 'hit', things: ['2 flint', `1 ${fine}`, some(Math.min(5, have[wood]!), wood)], idea: 'fire' } }]
  if (!near && Object.keys(s.carry).length && lit.some(f => far([f.x, f.z], at) < 60) && chance() < 0.4) return [{ name: 'walk_to', input: { target: 'fire' } }]
  const fresh = kinds.filter(k => k.startsWith('~'))
  if (fresh.some(k => s.carry[k]) && !waterNear(...at, 1.4) && chance() < 0.12) return [{ name: 'walk_to', input: { target: 'water' } }]
  const it = pick(fresh.length && chance() < 0.6 ? fresh : kinds, chance), rest = kinds.filter(k => k !== it), other = chance() < 0.5 ? undefined : have.stone && it !== 'stone' && chance() < 0.5 ? 'stone' : pick(rest, chance), covers = near && chance() < 0.4
  return [{ name: 'try', input: { action: covers ? 'burn' : pick(ACTIONS, chance), things: [some(Math.min(5, have[it]!), it), ...(other && !covers ? [some(1 + Math.floor(chance() * Math.min(3, have[other]!)), other)] : [])], ...(near && { on: 'fire' }), ...(covers && { idea: 'covered with earth' }) } }]
}
/** An act by chance with things by chance. He says no idea: what comes of it must come from the act and the things, and not from a word. */
function tries(w: World, chance: () => number): Move[] {
  const s = w.state, t = w.making.tries, have = t.have(), kinds = Object.keys(have)
  if (s.holding) return [{ name: 'put_down', input: {} }]
  if (kinds.length < ENOUGH || chance() < 0.3) return gathers(w, chance)
  const things: string[] = [], left = [...kinds]
  for (let n = 1 + Math.floor(3 * chance()); n > 0 && left.length; n--) { const [k] = left.splice(Math.floor(chance() * left.length), 1); things.push(some(1 + Math.floor(chance() * Math.min(5, have[k!]!)), k!)) }
  const now = w.now(), at: Pt = [s.x, s.z], round = ['ground', ...(s.fires.some(f => f.until > now && far([f.x, f.z], at) < 3) ? ['fire', 'fire'] : []), ...(waterNear(...at, 1.4) ? ['water'] : []), ...s.built.filter(b => !b.held && distanceTo(b, ...at) < 2.5).map(b => b.name).slice(0, 3)]
  return [{ name: 'try', input: { action: pick(ACTIONS, chance), things, ...(chance() < 0.4 && { on: pick(round, chance) }) } }]
}

/** He goes on with his work in the ground until it is done, and then begins another one near the first one: a hole, a yard, a path, a bank, or stones on what is bare. */
function digs(): Policy {
  const tried = new Map<string, { did: number; times: number }>()
  return (w, chance) => {
    const s = w.state, e = w.grown.earth, at: Pt = [s.x, s.z], have = w.making.tries.have(), t = (action: string, things: string[], idea: string): Move[] => [{ name: 'try', input: { action, things, idea } }]
    if (!e) return rest(chance)
    if (s.holding && s.items.some(i => i.id === s.holding)) return [{ name: 'put_down', input: {} }]
    const to = (p: Pt): Move[] => { const q = legOf(findPath(at, p, walkable(s.built))), turn = ((s.heading - Math.atan2(q[0] - at[0], q[1] - at[1])) * 180) / Math.PI; return far(at, q) < 0.3 ? [] : [{ name: 'walk', input: { turn_degrees: turn - 360 * Math.round(turn / 360), metres: far(at, q) } }] }
    const open = e.jobs.filter(j => !j.done && far([j.x, j.z], at) < 80 && (tried.get(j.id)?.times ?? 0) < 4 && (!j.kind || (have[j.kind] ?? 0) > 0)).sort((a, b) => far([a.x, a.z], at) - far([b.x, b.z], at))[0]
    if (open) {
      const was = tried.get(open.id); tried.set(open.id, { did: open.did, times: was && was.did === open.did ? was.times + 1 : 0 })
      if (far([open.x, open.z], at) < 3.5) return [{ name: 'go_on', input: { thing: open.name, hours: 4 } }]
      const go = to([open.x, open.z]); if (go.length) return go
    }
    const stone = (['flat stone', 'stone'] as const).find(k => (have[k] ?? 0) >= 3), dice = chance(), from = (['flat stone', 'stone'] as const).find(k => w.making.tries.source(k))
    if (stone) return t('lay', [some(have[stone]!, stone)], dice < 0.5 ? 'a yard' : 'a path')
    if (dice < 0.45) return from ? [...(Object.keys(s.carry).length ? [{ name: 'put_down', input: {} }] : []), { name: 'walk_to', input: { target: from } }, { name: 'gather', input: { what: from, how_many: 6 } }] : walks(w, chance)
    if (dice < 0.58) return t('dig', [], 'a hole')
    if (dice < 0.7) return t('level', ['ground'], 'a yard')
    if (dice < 0.8) return t('dig', [], 'a path')
    if (dice < 0.9) return t('heap up', ['earth'], 'a bank of earth')
    return [{ name: 'walk', input: { turn_degrees: Math.round(chance() * 360 - 180), metres: 6 } }]
  }
}

/** What he did in a saved life, one list for each thought. An act without a result never came to the world: the mind threw the answer away, or his life ended before it. */
const savedMoves = (from: string): Move[][] => stepsOf(from).filter(s => s.kind === 'thought').map(s => (s.did ?? []).filter(d => d.result !== undefined).map(d => ({ name: d.name, input: d.input as Record<string, unknown> })))

/**
 * walker: walks and looks, and cares for his body. The life of today.
 * stayer: only the same few places and rest. A saved life gets bored this way before a test, see bet-a2.ts.
 * circler: makes things for three days, and then goes round between places that he knows. His real life did this from its fourth day on.
 * homebody: the good sense of wander.ts, with its work.
 * tinkerer: cares for his body, and in free time does a random act with random things. It is the measure of what the world can answer.
 * digger: he has the good sense of the homebody now and then, and in the rest of his time he works in the ground. It is the measure of what digging does to a life, and it needs the switch ground.
 * replay: the moves of a saved life again. After its end he rests.
 * finder: he has the good sense of the homebody now and then, and in the rest of his time he tries one thing at a time and goes on with what is new. It is the measure of what the laws give.
 * keeper: makes a fish trap on his first day, and does the work of the homebody. He knows of his body and of his things only what he reads, and he acts on each new line. It is the measure of what the words can give.
 * worker: the same work and the same trap, but he reads no line about his body or his things. Only a low level moves him, and then he eats a bite.
 * real: as his real mind did. He follows a plan, ticks its steps off, looks at things a lot, acts on one new line of two, and after one meal he is at his plan again.
 */
export const POLICIES: Record<'walker' | 'stayer' | 'circler' | 'homebody' | 'tinkerer' | 'finder' | 'digger' | 'keeper' | 'worker' | 'real' | 'replay', (o?: { from?: string }) => Policy> = {
  walker: () => { const body = new Hands(); return (w, chance) => { const m = body.step(w, chance, 'body'); return m.length ? m : walks(w, chance) } },
  stayer: () => { const body = new Hands(); return (w, chance) => { const m = body.step(w, chance, 'body'); return m.length ? m : stays(w, chance) } },
  circler: circles,
  homebody: () => { const all = new Hands(); return (w, chance) => { const m = all.step(w, chance); return m.length ? m : rest(chance) } },
  tinkerer: () => { const body = new Hands(); return (w, chance) => { const m = body.step(w, chance, 'body'); return m.length ? m : tries(w, chance) } },
  finder: () => { const home = new Hands(); return (w, chance, n) => { const m = home.step(w, chance, n % 4 ? 'body' : undefined); return m.length ? m : seeks(w, chance) } },
  digger: () => { const home = new Hands(), work = digs(); return (w, chance, n) => { const m = home.step(w, chance, n % 4 ? 'body' : undefined); return m.length ? m : work(w, chance, n) } },
  keeper: () => listener({ listens: 1, goes: true, means: true }), worker: () => listener({ listens: 0 }), real: () => listener({ listens: 0.5, bites: true, plan: true }),
  replay: o => {
    if (!o?.from) throw new Error('A replay needs the folder of a saved life: from=folder')
    const all = savedMoves(o.from)
    return (_, chance, n) => (n < all.length ? all[n]! : rest(chance))
  },
}

// ---- what he hears of his body and of his things

/** One line that speaks of his body or of a thing of his. new_: it comes from the words of "needs". Without the switch the same words can come from the old ones. */
export type Line = { kind: 'need' | 'relief' | 'strays' | 'lesson' | 'tomorrow' | 'thing' | 'facts' | 'meant'; text: string; key?: NeedKey; step?: NeedStep; new_: boolean }
const STEPS = { notices: 1, presses: 2, hurts: 3, critical: 4 } as const
const FELT: [string, Omit<Line, 'text' | 'new_'>][] = NEED_KEYS.flatMap(key => [...[FEELS[key].steps, FEELS[key].dull ?? {}].flatMap(o => Object.entries(o).flatMap(([step, all]) => (all as readonly string[]).map(t => [t, { kind: 'need', key, step: STEPS[step as keyof typeof STEPS] }] as [string, Omit<Line, 'text' | 'new_'>]))), ...FEELS[key].eases.map(t => [t, { kind: 'relief', key }] as [string, Omit<Line, 'text' | 'new_'>])])
/** A sentence with holes as a pattern from its beginning. */
const holes = (all: readonly string[]) => new RegExp(`^(${all.map(t => t.split(/…|\{\w+\}/).map(part => part.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')).join('.+')).join('|')})`)
const { unsure, burns, left, looked, saw, made, gone } = SAYS, FACTS = (['often', 'times', 'nearer', 'further', 'hour', 'more'] as const).flatMap(k => [...SAYS[k]])
const SHAPES: [RegExp, Line['kind']][] = [
  [holes(STRAYS), 'strays'], [holes(TOMORROW.flatMap(o => [...o.says])), 'tomorrow'], [/^(The last time |You remember the last time |It was like this before\. |Your body has not forgotten the last time )/, 'lesson'],
  [/^(It is \w+\. |[^.:"]+\. )?You (meant this for each |meant to .+ each )/, 'meant'], [holes(FACTS), 'facts'], [holes([unsure, burns, left, looked, saw, made, gone].flatMap(o => [...o])), 'thing'],
]
/** The old words: src/server/world.ts, belly.ts, and reasons() in body.ts, which speaks also with "needs". */
const OLD: [RegExp, NeedKey, NeedStep][] = [
  [/You are very hungry\.|Your belly is empty and hurts\./, 'food', 4], [/You are hungry\./, 'food', 2], [/Your stomach growls\./, 'food', 1], [/You are very thirsty\.|Your mouth is dry like dust/, 'water', 4], [/You are thirsty\./, 'water', 2],
  [/You cannot feel your paws any more\.|You shake all over with cold\./, 'warm', 4], [/You are cold, and you shiver\./, 'warm', 2], [/The cold goes into your fur\./, 'warm', 1], [/Your bladder is full, and it presses\./, 'toilet', 2], [/You are dirty\.|Your fur is stiff with dirt/, 'clean', 2], [/Your eyes close by themselves\.|You are (very )?tired\./, 'sleep', 2],
]
const OLD_THING = /^(You have not looked into .+(today|since you made it)\.|You (last looked into|made) .+ (and you have not looked into it since then|\w+)\.|.+, you looked into .+, and not since then\.)$/
/** What this look says about his body and his things. */
export function careIn(lines: readonly string[]): Line[] {
  return lines.flatMap((text): Line[] => {
    const felt = FELT.find(([t]) => text.startsWith(t) && (text.length === t.length || text[t.length] === ' ') && !OLD.some(([r]) => r.test(text.slice(t.length))))
    if (felt) return [{ ...felt[1], text, new_: true }]
    const shape = SHAPES.find(([r]) => r.test(text))
    if (shape) return [{ kind: shape[1], text, new_: true }]
    if (OLD_THING.test(text)) return [{ kind: 'thing', text, new_: false }]
    return OLD.flatMap(([r, key, step]) => { const is = r.exec(text); return is ? [{ kind: 'need' as const, key, step, text: is[0], new_: false }] : [] })
  })
}
/** The last request in lines, for a policy and for the count of what reached him. undefined: it is the request of the night. */
export function heardIn(p: Anthropic.MessageCreateParamsNonStreaming): Heard | undefined {
  if (p.output_config?.format) return
  const { content } = p.messages.at(-1)!, all = typeof content === 'string' ? [{ type: 'text' as const, text: content }] : content
  return { lines: all.flatMap(b => (b.type === 'text' ? b.text.split('\n') : [])), came: all.flatMap(b => (b.type === 'tool_result' && typeof b.content === 'string' ? [b.content] : [])), tools: new Set((p.tools ?? []).flatMap(t => ('name' in t ? [t.name] : []))) }
}

// ---- lives that show what these words change

const TRAP = 'fish trap', FIBRES = ['reed', 'vine', 'stick'], TRAP_TAKES = 10, BESIDE_TRAP = 3
/** He makes a fish trap and goes to it. He knows what is in it only when he stands beside it. */
class Trapper {
  #tries = 0
  #rests = 0
  #there = false // he went to look, and the next thought is about what he saw
  #plain = 0 // until then he goes the long way, because the short one did not work
  looked = -Infinity
  has(s: State) { return trapsOf(s).some(b => b.left <= 0) }
  /** The next moves for a trap. Empty: not now. */
  make(w: World, chance: () => number): Move[] {
    const s = w.state, t = w.making.tries, now = w.now(), at: Pt = [s.x, s.z], begun = trapsOf(s).find(b => b.left > 0)
    if (now < this.#rests) return []
    if (++this.#tries % 30 === 0) { this.#rests = now + 6 * HOUR; return [] }
    if (begun) return far([begun.x, begun.z], at) < 1.6 ? [{ name: 'go_on', input: { thing: TRAP, hours: 2 } }] : [{ name: 'walk_to', input: { target: TRAP } }]
    let left = TRAP_TAKES
    const things = FIBRES.flatMap(k => { const n = Math.min(left, s.carry[k]?.n ?? 0); left -= n; return n ? [some(n, k)] : [] })
    if (left <= 0) return waterNear(...at, 1.4) ? [{ name: 'try', input: { action: 'weave', things, idea: TRAP } }] : [{ name: 'walk_to', input: { target: 'water' } }]
    const what = FIBRES.filter(k => t.source(k)).sort((a, b) => far(t.source(a)!, at) - far(t.source(b)!, at))[0], other = Object.keys(s.carry).find(k => !FIBRES.includes(k) && !stuff(k).tool)
    if (!what) return [{ name: 'walk', input: { turn_degrees: Math.round(chance() * 180 - 90), metres: 15 } }]
    return [...(other && t.room - t.load < left * stuff(what).kg ? [{ name: 'put_down', input: { what: other } }] : []), { name: 'walk_to', input: { target: what } }, { name: 'gather', input: { what, how_many: left } }]
  }
  /** He goes there and looks. short: he has the tool for his usual way. */
  visit(w: World, short: boolean): Move[] {
    this.looked = w.now()
    if (short && w.now() > this.#plain) { this.#plain = w.now() + HOUR; return [{ name: 'look_after', input: { thing: TRAP } }] }
    this.#there = true
    return [{ name: 'walk_to', input: { target: TRAP } }, { name: 'look_at', input: { target: TRAP } }]
  }
  /** What he does with what he saw. saw: he looked into it on his way, and it holds fish. */
  after(w: World, saw: boolean): Move[] {
    const s = w.state, went = this.#there || saw, b = trapsOf(s).find(b => b.left <= 0 && far([b.x, b.z], [s.x, s.z]) < BESIDE_TRAP && s.heaps.some(h => h.in === b.id && h.has.fish))
    this.#there = false
    if (went && b) this.looked = w.now()
    return went && b ? [...(w.making.tries.room - w.making.tries.load < 1 ? [{ name: 'put_down', input: {} }] : []), { name: 'gather', input: { what: 'fish' } }, ...(s.body.food < FITS ? [{ name: 'eat', input: { what: 'fish' } }] : [])] : []
  }
}
const HOLDS_FISH = /(A fish is|Some fish are) in it\./, FITS = 84, OLD_FISH = 0.7 // so full he eats no fish more, and a fish that smells

/** From this level his body moves him without a word, and until that one he goes on. It keeps the lives alive that hear nothing. A guess after his real days: he ate a bite now and then, and his food stayed between 13 and 21. */
const FLOOR: Partial<Record<NeedKey, [number, number]>> = { food: [16, 22], water: [28, 70], warm: [25, 45], toilet: [20, 60], clean: [12, 60] }
const SATED: Partial<Record<NeedKey, number>> = { food: 50, water: 70, warm: 48, toilet: 60, clean: 60 } // so long he goes on when he listened
const NEWS = DAY / 2, A_MEAL = 5, PATIENT = 12 * HOUR // the same words again so soon are no news to him. points of one meal. So long he means to go to a thing
type Listens = {
  listens: number // the part of the new lines that he acts on
  goes?: true // hunger makes him think of his trap
  bites?: true // one meal, and his thoughts are at his work again
  means?: true // he wishes to look into the trap each morning
  plan?: true // his work is a plan with steps that he ticks off, and he looks at things a lot
}
const HOME = 'home', ROUNDS = 'rounds', MAKES = 'makes', DAWN_LOOK = 'dawn'
type Step = { text: string; does: typeof HOME | typeof ROUNDS | typeof MAKES | typeof DAWN_LOOK; times?: number }
const PLANS: { wish: string; steps: Step[] }[] = [
  { wish: 'To have fish and a dry place of my own', steps: [{ text: 'Make a roof and a bed', does: HOME, times: 25 }, { text: 'Make a fish trap in the water', does: MAKES }, { text: 'Look into the new trap at first light', does: DAWN_LOOK }, { text: 'Go on with my home', does: HOME, times: 50 }] },
  { wish: 'To make my home strong', steps: [{ text: 'Bring what the home still needs', does: HOME, times: 40 }, { text: 'Go round and see how the land is', does: ROUNDS, times: 12 }, { text: 'Work on the walls and the roof', does: HOME, times: 60 }] },
]
const LOOKS = 0.3 // of his thoughts. On his real fifth day it was about one in four

function listener(o: Listens): Policy {
  const hands = new Hands(), trap = new Trapper(), had = new Map<string, number>(), minds = new Map<NeedKey, { floor?: true; from: number }>()
  let goal: { thing: string; at: number } | undefined, meant = false, plan: { of: number; wish?: number; done: boolean[]; times: number[] } | undefined, plans = 0
  /** The new lines that he acts on, and what they bring to his mind. */
  const hear = (w: World, chance: () => number, lines: readonly string[]) => {
    const now = w.now(), s = w.state, n = needs(s, now)
    for (const l of careIn(lines)) {
      const was = had.get(l.text); had.set(l.text, now)
      if ((was !== undefined && now - was < NEWS) || !(chance() < o.listens)) continue
      if (l.kind === 'need' && l.step! >= 2 && l.key !== 'sleep') { minds.set(l.key!, { from: n[l.key!] }); if (l.key === 'food' && o.goes && trap.has(s) && now - trap.looked > 6 * HOUR) goal = { thing: TRAP, at: now } }
      else if (l.kind === 'thing' || l.kind === 'meant') { const thing = [TRAP, ...s.built.map(b => b.name), ...(s.fires.length ? ['fire'] : [])].find(t => l.text.includes(t)); if (thing && (thing !== TRAP || trap.has(s)) && !new RegExp(`${thing} (is|are) not`).test(l.text)) goal = { thing, at: now } }
    }
    for (const [k, [from, to]] of Object.entries(FLOOR) as [NeedKey, [number, number]][]) {
      const is = minds.get(k)
      if (!is) { if (n[k] < from) minds.set(k, { floor: true, from: n[k] }) } else if (n[k] >= (is.floor ? to : SATED[k]!) || (o.bites && k === 'food' && n.food >= is.from + A_MEAL && n.food >= from)) minds.delete(k)
      else is.from = Math.min(is.from, n[k])
    }
  }
  const home = (w: World, chance: () => number): Move[] => { const m = hands.step(w, chance, undefined, new Set(minds.keys())); return m.length ? m : rest(chance) }
  /** The work on his plan. */
  const works = (w: World, chance: () => number): Move[] => {
    const now = w.now(), h = hourOf(now)
    if (!plan) { const of = Math.min(plans++, PLANS.length - 1), { wish, steps } = PLANS[of]!; plan = { of, done: steps.map(() => false), times: steps.map(() => 0) }; return [{ name: 'wish', input: { wish, steps: steps.map(s => s.text) } }] }
    const p = plan, { steps } = PLANS[p.of]!, made = trap.has(w.state)
    const over = steps.findIndex((s, i) => !p.done[i] && (s.does === MAKES ? made : p.times[i]! >= (s.times ?? 1)))
    if (over >= 0) { p.done[over] = true; const all = p.done.every(Boolean); if (all) plan = undefined; if (p.wish) return [{ name: 'change_wish', input: { number: p.wish, ...(all ? { end: 'came true' } : { done: [over + 1] }) } }] }
    for (const [i, s] of steps.entries()) if (!p.done[i]) {
      if (s.does === DAWN_LOOK) { if (!made || h < 4 || h > 10 || now - trapsOf(w.state)[0]!.at < 3 * HOUR) continue; p.times[i]!++; return trap.visit(w, false) }
      const m = s.does === MAKES ? trap.make(w, chance) : s.does === ROUNDS ? walks(w, chance) : home(w, chance)
      if (m.length) { p.times[i]!++; return m }
    }
    return home(w, chance)
  }
  return (w, chance, _n, heard = { lines: [], came: [], tools: new Set() }) => {
    const s = w.state, now = w.now(), h = hourOf(now), fish = s.carry.fish
    hear(w, chance, heard.lines)
    if (s.holding && s.items.some(i => i.id === s.holding)) return [{ name: 'put_down', input: {} }]
    const saw = trap.after(w, heard.came.some(t => HOLDS_FISH.test(t)) && chance() < o.listens), number = heard.came.map(t => /You want this now\. It is wish (\d+)|You carry this wish already\. It is wish (\d+)/.exec(t)).find(Boolean)
    if (plan && number && !plan.wish) plan.wish = Number(number[1] ?? number[2])
    if (saw.length) return saw
    if (fish && fish.old > OLD_FISH) return [{ name: 'put_down', input: { what: 'fish' } }]
    if (fish && (minds.has('food') || s.body.food < SATED.food!)) return [{ name: 'eat', input: { what: 'fish' } }]
    if (goal && now - goal.at > PATIENT) goal = undefined
    const go = (): Move[] => { const { thing } = goal!; goal = undefined; return thing === TRAP ? trap.visit(w, heard.tools.has('look_after')) : [{ name: 'walk_to', input: { target: thing } }, { name: 'look_at', input: { target: thing } }] }
    const day = h >= 5 && h < 21
    if (goal?.thing === TRAP && day && minds.has('food') && !minds.has('water') && !minds.has('warm')) return go()
    const m = hands.step(w, chance, 'body', new Set(minds.keys()))
    if (m.length) return m
    if (goal && day) return go()
    if (o.means && !meant && trap.has(s)) { meant = true; return [{ name: 'wish', input: { wish: `look into the ${TRAP}`, when: 'each morning' } }] }
    if (o.plan) return chance() < LOOKS ? looksAt(w, chance) : works(w, chance)
    const trapping = trap.has(s) || !day ? [] : trap.make(w, chance)
    return trapping.length ? trapping : home(w, chance)
  }
}
/** Something near him, again and again. */
function looksAt(w: World, chance: () => number): Move[] {
  const s = w.state, all = [...knownPlaces(s).map(p => ({ name: p.name, at: p.at })), ...[...s.items.filter(i => i.id !== s.holding), ...s.built.filter(b => b.what !== TRAP)].map(i => ({ name: i.name, at: [i.x, i.z] as Pt }))].filter(p => far(p.at, [s.x, s.z]) < 12)
  return all.length ? [{ name: 'look_at', input: { target: pick(all, chance).name } }] : walks(w, chance)
}

const NIGHT = JSON.stringify({ dream: '', stays: [], i_am: '', wishes: [], no_longer_true: [] }) // he sleeps without a dream, and nothing of the day stays by choice
/** A Client for Mind: each request gets the moves of the policy as tool_use blocks, with a usage of 0 tokens. The request of the night gets an empty dream. */
export function scripted(world: () => World, policy: Policy, chance: () => number): Client {
  let n = 0
  return { messages: { async create(p) {
    const night = !!p.output_config?.format, id = night ? 'night' : `t${n}`, moves = night ? [] : policy(world(), chance, n++, heardIn(p))
    const content = moves.length ? moves.map((m, i) => ({ type: 'tool_use', id: `${id}_${i}`, name: m.name, input: m.input })) : [{ type: 'text', text: night ? NIGHT : '...' }]
    return { id, type: 'message', role: 'assistant', model: p.model, content, stop_reason: moves.length ? 'tool_use' : 'end_turn', stop_sequence: null, usage: { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, cache_creation: null } } as unknown as Anthropic.Message
  } } }
}

// ---- a stand-in for the long thought and for the one who follows its plan. It shows only that the way works: the facts come, a plan is made of them, and the plan is before him until its steps are over. It says nothing about what a real mind does

const textsOf = (m: Anthropic.MessageParam): string[] => (typeof m.content === 'string' ? [m.content] : m.content.flatMap(b => (b.type === 'text' ? [b.text] : b.type === 'tool_result' && typeof b.content === 'string' ? [b.content] : [])))
const namesIn = (words: string | undefined): string[] => (words ? words.split(/, | and /).map(t => t.replace(/^(the|to) /, '').trim()).filter(Boolean) : [])
/** A plan out of the facts and of nothing else: something that he saw and never had, then acts that he never tried, then a place where he never was. */
export function farMind(text: string, chance: () => number): Move[] {
  const line = (r: RegExp) => namesIn(r.exec(text)?.[1]), never = line(/ever had it in your paws: (.+)\.$/m), idle = line(/ever tried anything with it: (.+)\.$/m), lies = line(/lies with you or in your heaps: (.+)\.$/m), acts = line(/your paws ever tried this: (.+)\.$/m), places = line(/ever stood there: (.+)\.$/m)
  const what = [never, idle, lies].find(l => l.length), it = what && pick(what, chance), some = [...acts].sort(() => chance() - 0.5).slice(0, FEW_ACTS)
  const steps = [...(it && what === never ? [`Take some ${it}`] : []), ...(it ? some.map(a => `Try to ${a} the ${it}`) : []), ...(places.length ? [`Walk to the ${pick(places, chance)}`] : [])]
  return steps.length ? [{ name: 'wish', input: { wish: it ? `To know what can become of ${it}` : 'To know the land further away', steps } }] : []
}
const FEW_ACTS = 3, PATIENCE = 3 // times that he takes one step up again
/** What stands about his plan in this request: the number of the wish and its steps, as he sees them, and the one that is open. undefined: nothing is open before him now. */
export function planIn(messages: Anthropic.MessageParam[]): { wish: number; at: number; step: string } | undefined {
  let wish = 0, steps: string[] = []
  for (const m of messages) {
    if (m.role === 'assistant' && Array.isArray(m.content)) for (const b of m.content) if (b.type === 'tool_use' && b.name === 'wish' && Array.isArray((b.input as { steps?: unknown }).steps)) steps = (b.input as { steps: string[] }).steps
    for (const t of textsOf(m)) {
      wish = Number(/(?:It is|What you work on now is) wish (\d+)/.exec(t)?.[1] ?? wish)
      const all = /Your plan for it:\n((?:\d+\. .+\n?)+)/.exec(t)?.[1]
      if (all) steps = all.trim().split('\n').map(l => l.replace(/^\d+\. /, '').replace(/ \((done|given up)(: .*)?\)$/, ''))
    }
  }
  const step = /(?:The step that is open|The first step that is not done): (.+?)(?:\. On the way|\.?$)/m.exec(textsOf(messages.at(-1)!).join('\n'))?.[1], at = step ? steps.findIndex(s => s === step) + 1 : 0
  return wish && at && step ? { wish, at, step } : undefined
}
const NO_USE = /^(There (is|are) no |You know no |You have no |You cannot |Your paws are full|You found no way|You are already at |Nothing happened)|too far away/
/** Goes on with the open step when his body needs nothing. A step that worked is done, and one that did not work some times is given up, with what he saw. Without a plan he does what the other policy does. */
function follower(other: Policy): (w: World, chance: () => number, n: number, messages: Anthropic.MessageParam[]) => Move[] {
  const body = new Hands()
  let on = { step: '', times: 0, asked: false }
  return (w, chance, n, messages) => {
    const p = planIn(messages), last = messages.at(-1)!, came = Array.isArray(last.content) ? last.content.flatMap(b => (b.type === 'tool_result' && typeof b.content === 'string' ? [b.content] : [])).at(-1) : undefined
    if (p && on.asked && on.step === p.step && came) {
      const good = !NO_USE.test(came) || (/^Walk to/.test(p.step) && /already at/.test(came)), close = (how: object): Move[] => { on = { step: '', times: 0, asked: false }; return [{ name: 'change_wish', input: { number: p.wish, ...how, why: came.replace(/\d+/g, 'some').slice(0, 100) } }] }
      if (good) return close({ done: [p.at] })
      if (on.times >= PATIENCE) return close({ gave_up: [p.at] })
    }
    on.asked = false
    const m = body.step(w, chance, 'body')
    if (m.length) return m
    if (!p) return other(w, chance, n)
    if (on.step !== p.step) on = { step: p.step, times: 0, asked: false }
    on.times++; on.asked = true
    const [, act, what] = /^Try to (\w+) the (.+)$/.exec(p.step) ?? [], some = /^Take some (.+)$/.exec(p.step)?.[1], place = /^Walk to the (.+)$/.exec(p.step)?.[1]
    const free: Move[] = w.state.holding || w.making.tries.room - w.making.tries.load < 1.5 ? [{ name: 'put_down', input: {} }] : []
    if (act && what) return [{ name: 'try', input: { action: act, things: [what] } }]
    if (some) return [...free, { name: 'walk_to', input: { target: some } }, { name: 'gather', input: { what: some, how_many: 4 } }]
    return place ? [{ name: 'walk_to', input: { target: place } }] : other(w, chance, n)
  }
}
/** scripted() with a long thought: a request to the model far gets a plan out of the facts in it. All others get the follower. */
export function planning(world: () => World, policy: Policy, chance: () => number, far: string): Client {
  const small = follower(policy)
  let n = 0
  return { messages: { async create(p) {
    const night = !!p.output_config?.format, long = !night && p.model === far, id = night ? 'night' : `t${n}`, moves = night ? [] : long ? farMind(textsOf(p.messages.at(-1)!).join('\n'), chance) : small(world(), chance, n, p.messages)
    if (!night) n++
    const content = moves.length ? moves.map((m, i) => ({ type: 'tool_use', id: `${id}_${i}`, name: m.name, input: m.input })) : [{ type: 'text', text: night ? NIGHT : '...' }]
    return { id, type: 'message', role: 'assistant', model: p.model, content, stop_reason: moves.length ? 'tool_use' : 'end_turn', stop_sequence: null, usage: { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, cache_creation: null } } as unknown as Anthropic.Message
  } } }
}
