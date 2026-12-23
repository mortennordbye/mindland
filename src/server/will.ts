import { join } from 'node:path'
import { DAY, dayNumber, HOUR, MINUTE, timeWords } from '../shared/clock.ts'
import { isFruit, isLetter } from '../shared/finds.ts'
import { knownPlaces } from '../shared/seen.ts'
import { placesOf } from '../shared/made.ts'
import { funAt, LOW, type State } from '../shared/state.ts'
import { load, save } from './keep.ts'
import { PIECE, words, type Memory } from './memory.ts'

type Begun = { at: number; text: string; met: number; back: number } // something he said he would do. back: how often it came to him again
type Act = { name: string; input: Record<string, unknown>; ok?: boolean; done?: boolean } // done: false when it did not work

const QUIET = 40 * MINUTE, DULL = 50 * MINUTE, BACK = HOUR, OLD = 4 * DAY, KEEP = 12, EMPTY = 5 * HOUR
const STILL = new Set(['rest', 'walk', 'turn', 'feel', 'look_at', 'talk_to_yourself', 'say', 'write_diary', 'read_diary', 'keep_thought', 'go_over_thoughts', 'remember', 'sleep', 'wish', 'change_wish'])
const PLAN = /\b(I'll|I will|I'm going to|I am going to|I want to|I'd like to|I would like to|I'd love to|I hope|I wish|I want|I wonder|maybe I|perhaps I|I could|I might)\b/i
const NOTHING = /\b(stay|wait|rest|sit|stand|watch|listen|let|see (if|whether|what|who)|keep (an eye|still|watching)|enjoy|leave|do nothing|note|write|head back|go back|look around|settle)\b/i
// What an act is called, and the words he may use for it.
const ALSO: Record<string, string> = { draw: 'draw drawing picture paint', gather: 'gather collect find', go_on: 'build finish mend work', write_text: 'write story poem', sing: 'sing song', water_plants: 'water plants', eat: 'eat food', drink: 'drink', wash: 'wash', pick_up: 'pick take hold', look_at: 'look closer', offer_food: 'give feed offer', name_it: 'name call', write_letter: 'letter write', read_letter: 'letter read', put_down: 'put', sleep: 'sleep nap bed', rest: 'sit rest' }
const SPEAKS: Record<string, string> = { say: 'talk speak ask call greet' }
// The same for what he does with things.
const TRIES: Record<string, string> = { tie: 'tie bind rope', stack: 'stack pile build', lean: 'lean build', hit: 'hit break', cut: 'cut', dig: 'dig hole', weave: 'weave basket', spread: 'spread', press: 'press', rub: 'rub', burn: 'burn fire light', hang: 'hang', dry: 'dry', cook: 'cook boil soup stew', plant: 'plant seed sow' }
const called = (a: Act) => { const by = String(a.input.action).toLowerCase(); return `${ALSO[a.name] ?? ''} ${a.name === 'try' && Object.hasOwn(TRIES, by) ? TRIES[by] : ''}` }

/** What an act was about, in his words. */
const about = (a: Act) => ['target', 'thing', 'what', 'on', 'idea', 'title'].map(k => a.input[k]).concat(a.input.things).flat().filter(v => typeof v === 'string').join(' ')

/** What moves in him without a reason from outside: old moments, open plans, boredom, and what he never looked at. He gets facts, never advice. */
export class Will {
  #file: string
  #f: { begun: Begun[]; looked: string[]; told: Record<string, number>; quiet: number; dull: number; times: number; still: { place: string; since: number }; last: string }
  #back: (() => void) | undefined
  #then: (() => void)[] = []
  #calm = false // his last acts were quiet ones

  constructor(dir: string) { this.#file = join(dir, 'will.json'); this.#f = load(this.#file, { begun: [], looked: [], told: {}, quiet: 0, dull: 0, times: 0, still: { place: '', since: 0 }, last: '' }) }
  get begun(): readonly Begun[] { return this.#f.begun }
  #save() { save(this.#file, this.#f) }

  /** After a thought: what he did, and what he said that he would do. */
  after(acts: Act[], said: string[], place: string, now: number) {
    const f = this.#f, did = acts.filter(a => a.ok !== false && a.done !== false)
    if (place && !f.looked.includes(place)) f.looked = [...f.looked, place].slice(-300)
    this.#calm = acts.every(a => STILL.has(a.name))
    for (const a of did) {
      const on = String(a.input.target ?? a.input.thing ?? a.input.animal ?? '').toLowerCase().replace(/^(a|an|the) /, '')
      if (on && a.name !== 'walk_to' && !f.looked.includes(on)) f.looked = [...f.looked, on].slice(-300)
      const w = words(`${called(a)} ${SPEAKS[a.name] ?? ''} ${a.name === 'walk_to' || a.name === 'walk_softly_to' ? on : /^(try|go_on|gather)$/.test(a.name) ? about(a) : ''}`)
      if (w.size) f.begun = f.begun.filter(b => ![...words(b.text)].some(x => w.has(x)))
    }
    for (const text of said) for (const s of text.split(/(?<=[.!?])\s+|\n+/)) {
      const t = s.replace(/["“”]/g, "'").trim()
      if (t.length < 15 || t.length > 180 || !PLAN.test(t) || NOTHING.test(t)) continue
      const mine = words(t)
      if (did.some(a => [...words(`${called(a)} ${about(a)}`)].some(x => mine.has(x)))) continue // he is doing it
      if (!f.begun.some(b => [...words(b.text)].filter(x => mine.has(x)).length >= Math.min(3, mine.size))) f.begun = [...f.begun, { at: now, text: t, met: now, back: 0 }].slice(-KEEP)
    }
    f.begun = f.begun.filter(b => now - b.at < OLD && b.back < 3)
    if (place !== f.still.place) f.still = { place, since: now }
    this.#save()
  }

  /** What passing() gave has reached him. */
  told() { if (!this.#back) return; this.#back = undefined; for (const f of this.#then.splice(0)) f(); this.#save() }
  /** It has not, so it can come again. */
  undo() { this.#back?.(); this.#back = undefined; this.#then = [] }

  /** At most one thing that comes up by itself. "told" gets the memories that came. On the disk nothing changes before told(). */
  passing(s: State, memory: Memory, place: string, now: number, told: Set<number>, tastes: () => string | undefined): string | undefined {
    const was = structuredClone(this.#f); this.#back = () => { this.#f = was }; this.#then = []
    const f = this.#f, fun = funAt(s, now)
    if (fun >= LOW + 15) f.times = 0
    if (fun < LOW && now - f.dull > DULL) { f.dull = now; return this.#bored(s, place, now) }
    if (now - f.quiet < QUIET || !this.#calm) return undefined
    const ways: Record<string, () => string | undefined> = {
      new: () => this.#never(s, memory, now), empty: () => this.#empty(memory, now), begun: () => this.#open(s, now), old: () => this.#old(s, memory, now, told), wish: () => { const w = [...memory.wishes.open].sort((a, b) => a.met - b.met)[0]; if (!w || now - w.met < 2 * HOUR) return undefined; this.#then.push(() => memory.wishes.came([w], now)); return `A wish of yours comes to your mind: ${memory.wishes.say(w, s.born)}` }, taste: tastes,
    }
    // By chance, but not the same kind twice. What he left open comes first a little more often.
    for (const k of Object.keys(ways).filter(k => k !== f.last).map(k => [Math.random() + (k === 'begun' || k === 'empty' ? 0.3 : 0), k] as const).sort((a, b) => b[0] - a[0]).map(x => x[1])) {
      const t = ways[k]!()
      if (t) { f.quiet = now; f.last = k; return t }
    }
    return undefined
  }

  /** Being bored is a feeling, and it grows. Standing still does not end it, something new does. */
  #bored(s: State, place: string, now: number): string {
    const f = this.#f, n = f.times++, long = f.still.place === place && now - f.still.since > HOUR && place, some = <T>(a: T[]) => a[n % a.length]!
    if (long && n % 2 === 0) return some([`You have been at the ${place} for a long time, and it looks the same as before.`, `The ${place} again, like always.`, `You know every blade of grass at the ${place} by now.`])
    return some(n < 3 ? ['The time goes slowly.', 'Your paws are restless.', 'One hour is like the one before.'] : ['You are very bored. It does not go away while you sit.', 'There is an itch in your paws, and it gets stronger.', 'Nothing here holds your eyes for long.'])
  }

  /** That he has no wish is a fact. What he feels about it is his own. */
  #empty(memory: Memory, now: number): string | undefined {
    const f = this.#f
    if (memory.wishes.open.length || now - (f.told['no wish'] ?? -Infinity) < EMPTY) return undefined
    f.told['no wish'] = now
    return 'You carry no wish with you now.'
  }

  #open(s: State, now: number): string | undefined {
    const b = this.#f.begun.filter(b => now - b.met > BACK).sort((a, b) => a.met - b.met)[0]
    if (!b) return undefined
    b.met = now; b.back++
    return `${dayNumber(s.born, b.at) === dayNumber(s.born, now) ? `Today, ${timeWords(b.at)},` : `On day ${dayNumber(s.born, b.at)}`} these were your words: "${b.text}"`
  }

  #old(s: State, memory: Memory, now: number, told: Set<number>): string | undefined {
    const all = memory.moments.filter(m => !told.has(m.id) && now - m.at > DAY / 2 && memory.strength(m, now) > 0.03)
    const m = all[Math.floor(Math.random() * all.length)]
    if (!m) return undefined
    this.#then.push(() => memory.came([m], now)); told.add(m.id)
    if (m.piece) return `For no reason you think of this: ${PIECE} ${m.text}`
    return `For no reason you think of this: (day ${dayNumber(s.born, m.at)}${m.place ? `, ${m.place}` : ''}${m.kind === 'dream' ? ', a dream' : ''}) ${m.text}`
  }

  /** Something near that he never looked at, or a place where he has never been. Each one comes once. */
  #never(s: State, memory: Memory, now: number): string | undefined {
    const f = this.#f, own = placesOf(s), d = (x: number, z: number) => Math.hypot(x - s.x, z - s.z), knows = (n: string) => n in s.known || f.looked.includes(n) || n in f.told || memory.moments.some(m => m.place === n || m.text.toLowerCase().includes(n))
    const thing = s.items.filter(i => i.id !== s.holding && !i.mine && !isFruit(i.id) && !isLetter(i.id) && d(i.x, i.z) < 9 && !knows(i.name)).sort((a, b) => d(a.x, a.z) - d(b.x, b.z))[0]
    const place = knownPlaces(s).filter(p => !s.seen.own.some(o => o.name === p.name) && p.name !== 'heap' && d(...p.at) > 2 && d(...p.at) < 25 && !knows(p.name)).sort((a, b) => d(...a.at) - d(...b.at))[0]
    const name = thing?.name ?? place?.name
    if (!name) return undefined
    f.told[name] = now
    return thing ? `There is a ${name} not far from you. You have never looked at it closely.` : `You have never been at the ${name}.`
  }
}
