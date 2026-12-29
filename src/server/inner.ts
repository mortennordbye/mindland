import { join } from 'node:path'
import { hogAt, hogName, BIRDS, birdAt } from '../shared/animals.ts'
import { DAY, dayOf, HOUR, hourOf, MINUTE, partOfDay } from '../shared/clock.ts'
import { isFruit, isLetter } from '../shared/finds.ts'
import { airOf, sensed, type Sense } from '../shared/senses.ts'
import { yearAt } from '../shared/seasons.ts'
import { feelingOf, needs, type Needs } from '../shared/state.ts'
import type { Step } from './journal.ts'
import { load, save } from './keep.ts'
import { words } from './alike.ts'
import type { Memory, Moment } from './memory.ts'
import { howFar } from './sights.ts'
import { grows } from '../shared/grow.ts'
import { isDeed } from '../shared/speech.ts'
import type { Speech } from './speech.ts'
import { tone, type With } from './taste.ts'
import type { World } from './world.ts'

const AGAIN = 10 * HOUR, PAUSE = 25 * MINUTE // the same thing is new again after so long, and so long between two times
const SKIP = new Set(['say', 'talk_to_yourself', 'feel', 'remember', 'wish', 'change_wish', 'walk_to', 'turn', 'choose_name', 'read_diary', 'go_over_thoughts', 'give_name', 'relieve_yourself', 'take_apart', 'pick_up', 'put_down', 'name_it', 'eat', 'drink'])
/** An act as something to like. Others are "to" and their own name. */
const ACTS: Record<string, string> = { water_plants: 'to water your plants', gather: 'to gather things', go_on: 'to build', write_text: 'to write', keep_thought: 'to think about your day', rest: 'to sit still', look_after: 'to look after your things', write_diary: 'to write in your diary', walk: 'to walk without a goal', look_at: 'to look at things closely', offer_food: 'to give food to animals', read_letter: 'letters', write_letter: 'to write letters', walk_softly_to: 'to walk softly' }
const DOES: Record<string, string> = { burn: 'to make a fire', rub: 'to rub wood', cook: 'to cook', plant: 'to put seeds into the earth', dig: 'to dig in the earth', weave: 'to weave' }
const PARTS: Record<string, string> = { night: 'the night', morning: 'the morning', 'late morning': 'the late morning', midday: 'the middle of the day', afternoon: 'the afternoon', evening: 'the evening' }

/** What goes on in him between the world and his thoughts: his senses, what he likes, and what comes up by itself. It sends no requests. */
export class Inner {
  #world: World
  #memory: Memory
  #file: string
  #f: { told: Record<string, [at: number, times: number]>; last: number }
  #back: (() => void) | undefined
  #then: (() => void)[] = []
  #now: Sense[] = [] // what he was told this time
  #was: { at: number; mood: number; n: Needs } | undefined
  #hour = -1
  #who: string[] = []
  #voice: { names: string[]; at: number } | undefined // who spoke to him last. An answer can also come in his next thoughts

  constructor(world: World, memory: Memory) { this.#world = world; this.#memory = memory; this.#file = join(memory.dir, 'senses.json'); this.#f = load(this.#file, { told: {}, last: 0 })
    world.grown?.feels?.before(world.state, memory.moments)
    // An older life has places that he remembers with a feeling. His taste begins there.
    if (!memory.tastes.all.length) for (const m of memory.moments) if (m.place && /happened|kept/.test(m.kind)) memory.tastes.live([{ key: `place:${m.place}`, name: `the ${m.place}`, much: 1 }], (m.mood - 55) / 60 + 0.4 * tone(`${m.text} ${m.feeling}`), m.place, m.at, world.state.born)
  }

  /** Nobody feels metres or minutes. Far places are told only at a start, and a bird that hops is no news. What a voice says stays as it is. */
  soften(text: string, first: boolean): string {
    return text.split('\n').map(l => {
      if (/(says|said): "/.test(l)) return l
      if (!first && l.startsWith('Around you: ')) { const near = l.slice(12, -1).split('; ').filter(p => Number(/\(([\d.]+) m,/.exec(p)?.[1] ?? 0) < 6); l = near.length ? `Around you: ${near.join('; ')}.` : '' }
      if (!first && l.startsWith('Places you know further away: ')) l = ''
      if (l.startsWith('Animals near you: ')) l = `Animals near you: ${[...new Set(l.slice(18, -1).split('; ').map(a => (a.includes('hedgehog') || a.includes('in your arms') ? a : a.replace(/ \(.*/, ''))))].sort().join('; ')}.`
      return l.replace(/([\d.]+) m, /g, (_, m: string) => `${howFar(Number(m))}, `)
    }).filter(Boolean).join('\n')
  }
  /** The time comes with a new hour, or when there is nothing else. */
  clock(lines: string, first: boolean): string {
    const hour = Math.floor(this.#world.now() / HOUR), same = hour === this.#hour, rest = lines.split('\n').filter(l => !/^It is day \d+, [a-z ]+\.$/.test(l)).join('\n')
    if (!first && same && rest) return rest
    this.#hour = hour
    return lines
  }

  /** What is new, strong or near for his senses: one thing, sometimes two, often none. pain: then only what is sudden. */
  sense(heard: Speech[], pain = false): string[] {
    const { state: s } = this.#world, now = this.#world.now(), f = this.#f, here = sensed(s, now), quiet = pain || now - f.last < PAUSE, leaves = yearAt(now, s).leaves // no bare branches while leaves are on the trees
    this.#who = heard.map(h => h.name).filter(Boolean)
    if (heard.length) this.#voice = { names: heard.map(h => h.name), at: now }
    else if (this.#voice && now - this.#voice.at > HOUR) this.#voice = undefined
    this.#memory.air = [...here].sort((a, b) => b.strong - a.strong).filter(h => h.strong >= 0.5).slice(0, 5).map(h => h.sense.key)
    const fresh = here.flatMap(({ sense, strong }) => {
      if (this.#world.grown?.feels?.same.has(sense.key)) return [] // he has it in other words already
      const at = f.told[sense.key]?.[0] ?? -Infinity, sudden = strong >= 0.9
      if (now - at < (sudden ? AGAIN / 2 : AGAIN) || (quiet && !sudden)) return []
      return [{ sense, score: strong + 0.3 * Math.min(2, (now - at) / DAY) + 0.2 * Math.abs(this.#memory.tastes.like(`sense:${sense.key}`, now)) }]
    }).sort((a, b) => b.score - a.score)
    const [one, ...more] = fresh, two = one && more.find(m => m.sense.by !== one.sense.by && m.score > 1.2)
    this.#now = [one, two].flatMap(x => (x ? [x.sense] : []))
    if (!this.#now.length) return []
    const was = structuredClone(f)
    this.#back = () => { this.#f = was }
    f.last = now
    return this.#now.map(({ key, say }) => { const n = f.told[key]?.[1] ?? 0; f.told[key] = [now, n + 1]; say = say.filter(t => !(leaves > 0.3 ? /bare branches/ : /leaves talk/).test(t)); return say[(n + s.born / 1000 % 97 | 0) % say.length]! })
  }
  /** What sense() and passing() gave has reached him. */
  told() {
    if (this.#back) { this.#back = undefined; save(this.#file, this.#f) }
    this.#memory.tastes.told(); this.#memory.will.told()
    for (const f of this.#then.splice(0)) f()
  }
  /** It has not, so it can come again. */
  undo() { this.#back?.(); this.#back = undefined; this.#then = []; this.#memory.tastes.undo(); this.#memory.will.undo() }
  /** Words that belong to what he senses now, so that old moments with the same come back. */
  get scent() { return this.#now.map(n => n.name).join(' ') }
  /** When he is afraid again, the time when he was near death comes back too, or a piece from before a hole in his memory.
   *  A moment from an old time with the same smell or sound, or with something he likes or hates, comes back sooner. */
  pull = (m: Moment): number => {
    const now = this.#world.now()
    return (now - m.at > DAY / 3 && this.#now.some(n => m.with?.includes(n.key)) ? 0.4 : 0) + ((m.deep || m.piece) && now - m.at > HOUR && this.#world.state.body.fear >= 38 ? 0.4 : 0) + (m.place ? 0.12 * Math.abs(this.#memory.tastes.like(`place:${m.place}`, now)) : 0)
  }

  /** animal: one is near. What comes up without a reason, when nobody speaks to him. A taste that has become clear is a memory too. */
  passing(place: string, told: Set<number>, animal = false): string | undefined {
    const now = this.#world.now(), { tastes, will } = this.#memory
    if (this.#world.state.body.fear >= 50) return undefined // with fear there is no room for small wishes and for being bored
    const { ties, needs: body } = this.#world.grown, s = this.#world.state
    // In a quiet evening his way with one of his things goes through his head, when nothing presses.
    const usual = ties && (body?.step ?? 0) < 2 && hourOf(now) >= 18 && !ties.all.some(t => t.asked !== undefined && dayOf(t.asked) === dayOf(now)) ? () => { const it = ties.asks(s, now); if (it) this.#then.push(() => ties.asked(it.id, now)); return it?.says } : undefined
    return will.passing(s, this.#memory, place, now, told, () => {
      const t = tastes.news(now), f = feelingOf(this.#world.state, now)
      if (t) this.#then.push(() => told.add(this.#memory.keep({ at: now, text: t, kind: 'happened', place, feeling: f.word, mood: Math.round(this.#world.state.mood.level), strength: 0.5, held: true }).id))
      return t
    }, usual, animal)
  }

  /** After his acts: what he was with, and how it felt. done: false when an act did not work. */
  after(did: (NonNullable<Step['did']>[number] & { done?: boolean })[], self: string[], place: string) {
    const w = this.#world, { tastes, will } = this.#memory, s = w.state, now = w.now(), acts = did.map(d => ({ ...d, input: (d.input ?? {}) as Record<string, unknown> }))
    const mine = [...self, ...acts.flatMap(a => ['words', 'entry', 'thought', 'memory', 'why', 'feeling'].flatMap(k => (typeof a.input[k] === 'string' ? [a.input[k] as string] : [])))]
    will.after(acts, [...self, ...acts.flatMap(a => (/^(say|talk_to_yourself|write_diary|keep_thought)$/.test(a.name) ? [String(a.input.words ?? a.input.entry ?? a.input.thought ?? '')] : []))], place, now, this.#voice?.names)
    // What got better in his body, and what warmth and calm he lost. That he gets hungry with time is the fault of nothing here.
    const n = needs(s, now), was = this.#was, mood = s.mood.level
    const body = !was ? 0 : (['food', 'water', 'sleep', 'warm', 'calm', 'fun', 'company', 'purpose'] as const).reduce((sum, k) => { const d = n[k] - was.n[k]; return sum + (d > 0 ? d / 90 : k === 'warm' || k === 'calm' ? d / 45 : 0) }, 0)
    const tells = tone(mine.join(' ')) // with "voice" he grumbles all day, and that does not make his day a bad one
    const felt = Math.min(1, Math.max(-1, (was ? (mood - was.mood) / 10 / (1 + (now - was.at) / HOUR) + body : 0) + (grows('voice') && (tells < 0 || grows('stirs')) ? 0.2 : 0.6) * tells))
    const said = words(mine.join(' ')), things = this.#with(acts.filter(a => a.ok !== false && a.done !== false), place, now).map(t => ({ ...t, much: t.much * ([...words(t.name)].some(x => said.has(x)) ? 2 : 1) }))
    w.pleases(tastes.live(things, felt, place, now, s.born))
    this.#was = { at: now, mood: w.state.mood.level, n: needs(w.state, now) }
  }

  #with(acts: { name: string; input: Record<string, unknown> }[], place: string, now: number): With[] {
    const s = this.#world.state, a = airOf(s, now), out: With[] = [], add = (key: string, name: string, much: number) => { if (!out.some(o => o.key === key)) out.push({ key, name, much }) }
    for (const { name, input } of acts) {
      if (name === 'eat') { const ate = s.events.findLast(e => isDeed('Ate ', e.text))?.text.slice(4); if (ate) add(`food:${ate}`, ate.replace(/^(handfuls|bunches) of /, ''), 1.5) }
      if (name === 'try') { const act = String(input.action); add(`act:${act}`, (Object.hasOwn(DOES, act) && DOES[act]) || `to ${act} things`, 1.3); continue }
      if (!SKIP.has(name)) add(`act:${name}`, ACTS[name] ?? `to ${name.replaceAll('_', ' ')}`, 1.3)
    }
    for (const n of this.#who) add(`person:${n.toLowerCase()}`, `it when ${n} is there`, 1.5)
    if (place) add(`place:${place}`, `the ${place}`, 1)
    const hog = hogAt(s.wild.hog, now)
    if (s.wild.hog.met && hog.does !== 'den' && a.far([hog.x, hog.z]) < 4) add('animal:hedgehog', hogName(s.wild), 1.2)
    for (const [key, name] of this.#world.grown?.by('pets', p => p.with()) ?? []) add(`animal:${key}`, name, 1.2)
    BIRDS.forEach((b, i) => { const p = birdAt(s, i, now); if (p?.perch && a.far([p.x, p.z]) < 4) add(`animal:${b}`, `the ${b}`, 0.8) })
    const held = this.#world.held()
    if (held && !isFruit(held.id)) add(isLetter(held.id) ? 'thing:letter' : `thing:${held.id}`, isLetter(held.id) ? 'letters' : `the ${held.name}`, 1)
    if (!a.inside) for (const [is, key, name] of [[a.rain > 0.1, 'rain', 'the rain'], [a.snow > 0.1, 'snow', 'the snow'], [a.wind > 0.6, 'wind', 'the wind'], [a.mist > 0.3, 'mist', 'the mist'], [a.warm < 6, 'cold', 'the cold'], [a.warm > 17, 'warm', 'warm days']] as const) if (is) add(`sky:${key}`, name, 0.7)
    for (const { key, name } of this.#now) add(`sense:${key}`, name, 0.9)
    add(`time:${partOfDay(now)}`, PARTS[partOfDay(now)]!, 0.4)
    add(`season:${a.season}`, `the ${a.season}`, 0.3)
    return out
  }
}
