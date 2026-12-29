import { join } from 'node:path'
import { DAY, dayNumber, dayOf, HOUR, MINUTE, timeWords } from '../shared/clock.ts'
import { isFruit, isLetter } from '../shared/finds.ts'
import { clearness, knownPlaces, KNOWS, sees } from '../shared/seen.ts'
import { homeAt, placesOf } from '../shared/made.ts'
import { isLight } from '../shared/seasons.ts'
import { landmarksNear, FURTHEST } from '../shared/landmarks.ts'
import { isMat } from '../shared/apart.ts'
import { inCave } from '../shared/land.ts'
import { sourcesNear } from '../shared/nature.ts'
import { grows } from '../shared/grow.ts'
import { funAt, LOW, needs, type State } from '../shared/state.ts'
import { load, save } from './keep.ts'
import { alike, words } from './alike.ts'
import { bareThing } from './didof.ts'
import { namesIn, stuffIn } from '../shared/craft.ts'
import type { Memory } from './memory.ts'
import { yours } from './feels.ts'
import { whines } from '../shared/speech.ts'
import { lostAt } from './hand.ts'
import { howFar, sideOf } from './sights.ts'

type Begun = { at: number; text: string; met: number; back: number; to?: string; done?: true } // something he said he would do. back: how often it came to him again. to: he told somebody who spoke to him, so it is a promise, '' when that one gave no name. done: he did it, and has not heard that yet
type Act = { name: string; input: Record<string, unknown>; ok?: boolean; done?: boolean; result?: string } // done: false when it did not work

const QUIET = 40 * MINUTE, DULL = 50 * MINUTE, BACK = HOUR, OLD = 4 * DAY, KEEP = 12, EMPTY = 5 * HOUR
const STILL = new Set(['rest', 'walk', 'turn', 'feel', 'look_at', 'talk_to_yourself', 'say', 'write_diary', 'read_diary', 'keep_thought', 'go_over_thoughts', 'remember', 'sleep', 'wish', 'change_wish'])
const PLAN = /\b(I'll|I will|I'm going to|I am going to|I want to|I'd like to|I would like to|I'd love to|I hope (?:to|I)|I wish I could|I want|I wonder|maybe I|perhaps I|I could|I might|I'm gonna|I wanna|(?:I|I've) gotta(?! (?:say|admit|love|be)\b)|I've got to(?! (?:say|admit|love|be)\b))\b|(?<!\S\s+)(?:gonna|gotta(?! (?:say|admit|love|be)\b))\b/i
/** Without "I will": "Tomorrow: reeds, the mat", "Tomorrow I go back for the shell". Not what only comes or how it feels: see nextDay(). */
const NEXT_DAY = /^(?:(?:so|then|and|but|right|ok|okay|well),? )?(?:tomorrow(?: morning)?|first thing in the morning)\b([:,]?)\s*(?=\w)/i, IS_LATER = /\btomorrow\b|^first thing in the morning\b/i
/** How he is or what he thinks is no deed. */
const STATES = /^(?:be|am|feel|have|know|need|seem|think|remember|forget|hope|like|love|become|wake)$/
const IDLES = /\b(stay|wait|rest|sit|stand|watch|listen|sleep|do nothing|enjoy)\b/i // to go back or to leave is something, when it is for the next day: he goes back for the shell
const NOTHING = /\b(stay|wait|rest|sit|stand|watch|listen|let|see (if|whether|what|who)|keep (an eye|still|watching)|enjoy|leave|do nothing|note|write|head back|go back|look around|settle)\b/i
const PROMISE = /\b(I'll|I will|I'm going to|I am going to|I promise to|I'm gonna|(?:I|I've) gotta|I've got to)\b|(?<!\S\s+)(?:gonna|gotta)\b/i, NO = /\b(not|never|cannot|no longer|no way (?:I|am I)|like hell)\b|n't\b(?! worry\b)/i, MEANS = /\bI(?:'ll|'m gonna|'m not gonna| ain't gonna|(?:'ve)? gotta|'ve got to| will| won't| do not want| don't want| am not going|'m not going| no longer want)\b/i
const PROMISED = 2 * DAY, TIMES = 4, LATER = 6 * HOUR // so long a promise holds him, so often it comes, and so long between its last times when he does not sleep
// What an act is called, and the words he may use for it.
const ALSO: Record<string, string> = { draw: 'draw drawing picture paint', gather: 'gather collect find pick get fetch grab', go_on: 'build finish mend repair fix patch make work', write_text: 'write story poem', sing: 'sing song', water_plants: 'water plants', eat: 'eat food', drink: 'drink', wash: 'wash', pick_up: 'pick take hold get fetch grab', look_at: 'look see closer', offer_food: 'give feed offer bring', name_it: 'name call', write_letter: 'letter write', read_letter: 'letter read', put_down: 'put lay carry bring move place drag set', sleep: 'sleep nap bed', rest: 'sit rest' }
const SPEAKS: Record<string, string> = { say: 'talk speak ask call greet' }
// The same for what he does with things.
const TRIES: Record<string, string> = { tie: 'tie bind rope', stack: 'stack pile build', lean: 'lean build', hit: 'hit break', cut: 'cut chop', dig: 'dig hole', weave: 'weave', spread: 'spread', press: 'press', rub: 'rub', burn: 'burn fire light', hang: 'hang', dry: 'dry', cook: 'cook boil soup stew', plant: 'plant seed sow' }
const GOES = new Set('go walk come visit run climb hike return explore follow'.split(' ')), CARRY = new Set('put lay carry bring move place drag set take get fetch grab'.split(' '))
const GO_DO = /^go (?=(?:get|grab|fetch|find|look|check|dig|cut|chop|make|build|mend|fix|patch|finish|put|pick|gather|collect|catch|eat|drink|wash|sleep|cook|tie|hang)\b)/ // "I'm gonna go fix the roof" is about the roof
const FREE = new Set(['draw', 'write_text', 'write_letter', 'sing', 'say', 'sleep', 'wash', 'drink', 'rest']) // the act names no thing, or only a title
const HOMES = /\b(shelter|house|home|hut|cabin|roof)\b/i, IDLE = /^(stay|wait|rest|sit|stand|watch|listen|let|see|keep|enjoy|leave|do|head|look|settle|hold)$/
const called = (a: Act) => { const by = String(a.input.action).toLowerCase(); return `${ALSO[a.name] ?? ''} ${a.name === 'try' && Object.hasOwn(TRIES, by) ? `${TRIES[by]} make` : a.name === 'try' ? 'make' : ''}` }
let known: Set<string> | undefined // made when it is first asked for: memory.ts reads this file before its own words are there
const KNOWN = () => (known ??= new Set([...words([...Object.values(ALSO), ...Object.values(TRIES), 'make talk speak ask call greet'].join(' ')), ...words([...GOES].join(' '))]))

const NAMELESS = new Set('something some one it them back up down out more good new'.split(' ')) // they name no thing
/** What he wants to do, out of his words: "carry", with "my mat", "under the shelter". Of more than one deed it is the last one: to go somewhere and fetch a thing is not done by the walk. */
type Deed = { verb: string; of: Set<string>; to: string }
const deedAt = (p: string) => shares(words(p.trim().split(/\s+/)[0]!), KNOWN())
/** A word about the next day that is a plan: he does a deed that he can do, or he names only things. "Tomorrow the sun shines" and "Tomorrow feels far away" are none. */
function nextDay(text: string): RegExpExecArray | null {
  const m = NEXT_DAY.exec(text), rest = m ? text.slice(m[0].length) : ''
  if (!m) return null
  if (/^I\b/i.test(rest)) { const verb = rest.replace(/^I\s+(?:(?:also|then|first|just) )?/i, ''); return deedAt(verb) && !STATES.test(verb.split(/\s+/)[0]!.toLowerCase()) ? m : null }
  if (m[1] === ':' && deedAt(rest)) return m
  const things = rest.replace(/[.!]+$/, '').split(/,\s*(?:(?:and|then)\s+)?|\s+(?:and|then)\s+/).filter(p => !/^first(?: thing)?$/i.test(p))
  return things.length > 0 && things.every(p => { const t = bareThing(p); return (m[1] === ':' ? t.split(' ').length <= 3 : /^(?:the|my)\s+\S+$/i.test(p)) && (stuffIn(t) !== undefined || namesIn(t).length > 0 || /\b(?:trap|fire)$/.test(t)) }) ? m : null
}
function deedIn(text: string): Deed | undefined {
  const own = PLAN.exec(text) ?? PROMISE.exec(text), next = own ? null : nextDay(text), m = own ?? next
  if (!m) return
  // "Tomorrow: reeds, the mat" has only the names of things. What he does with the last of them does it.
  const things = next ? text.slice(next[0].length) : 'I'
  if (!/^I\b/i.test(things) && !shares(words(things.split(/\s+/)[0]!), KNOWN())) { const of = things.split(/,\s*|\s+(?:and|then)\s+|[.!]/).map(p => words(p)).findLast(w => w.size); return of && { verb: '', of, to: '' } }
  const parts = text.slice(m.index + m[0].length).split(/\s+(?:and|then)\s+|,\s*/).map(p => {
    const l = p.toLowerCase().trim().replace(/^i (?=\w)/, '').replace(/^(?:(?:to|also|now|then|first|soon|still|just|try to|go and|come and|be able to|i will|i'll) )+/, ''), k = l.replace(/^(?:go|come|be) back for (?=\S)/, 'fetch '), t = grows('voice') ? k.replace(GO_DO, '') : k, [verb = '', ...rest] = t.split(/\s+/), all = rest.join(' '), cut = /\b(under|at|by|in|into|inside|to|on|onto|near|for|from|with|before|after|until|when|if|so|because|about|beside|tonight|today|tomorrow|this (?:evening|morning))\b/.exec(all)
    return { verb: verb.replace(/[^a-z]/g, ''), of: words((cut ? all.slice(0, cut.index) : all).split(' ').filter(w => !NAMELESS.has(w.replace(/[^a-z]/g, ''))).join(' ')), to: cut ? all.slice(cut.index) : '', same: /\b(it|them)\b/.test(all) }
  }), i = Math.max(0, parts.findLastIndex(p => shares(words(p.verb), KNOWN()))), d = parts[i]!
  if (!d.verb) return
  return { verb: CARRY.has(d.verb) && /^(to|into|inside|in|under|on|onto|near|beside|by)\b/.test(d.to) ? 'carry' : d.verb, of: d.of.size || !d.same ? d.of : (parts.slice(0, i).findLast(p => p.of.size)?.of ?? d.of), to: d.to }
}
const shares = (a: Iterable<string>, b: Set<string>) => [...a].some(x => b.has(x))
/** Did this act do it? The deed with the thing does, and never only the place: a walk does it only when he wanted to go there. */
function does(a: Act, d: Deed): boolean {
  if (!d.verb) return !STILL.has(a.name) && a.name !== 'walk_to' && a.name !== 'walk_softly_to' && shares(d.of, words(about(a)))
  if (GOES.has(d.verb)) return (a.name === 'walk_to' || a.name === 'walk_softly_to') && shares(words(String(a.input.target ?? '')), new Set([...d.of, ...words(d.to)]))
  if (!shares(words(d.verb), words(`${called(a)} ${SPEAKS[a.name] ?? ''} ${a.name.replaceAll('_', ' ')} ${a.input.action ?? ''} ${a.input.idea ?? ''}`))) return false
  if (FREE.has(a.name) || !d.of.size) return true
  const puts = a.name === 'put_down' // often without the name of the thing: then the answer has it, and where it lies now
  if (!shares(d.of, words(`${about(a)} ${called(a)} ${puts || a.name === 'pick_up' ? a.result ?? '' : ''}`))) return false
  return !puts || !HOMES.test(d.to) || !a.result || /\b(in|on|at) (your|the) /.test(a.result.replace(/\b(on|in) the (ground|air)\b/g, '')) && !/outside/.test(a.result)
}
/** Does he say otherwise now? "I will not carry the mat", "I will leave my mat at the river". */
const undoes = (t: string, d: Deed) => { const leaves = /\bleave\b/i.test(t), w = words(t); return MEANS.test(t) && NO.test(t) !== leaves && !/\bforget\b/i.test(t) && d.of.size > 0 && shares(d.of, w) && (leaves || shares(words(d.verb), w) || (CARRY.has(d.verb) && shares(words([...CARRY].join(' ')), w))) }

/** What an act was about, in his words. */
const about = (a: Act) => ['target', 'thing', 'what', 'on', 'idea', 'title'].map(k => a.input[k]).concat(a.input.things).flat().filter(v => typeof v === 'string').join(' ')

const plain = (t: string) => t.replace(/["“”]/g, "'").replace(/’/g, "'")
/** Where the thing of a promise is now, when he made it and nobody took it away. there: it is under his roof, and that is what he wanted. */
function standsNow(s: State, d: Deed): { says: string; held?: boolean; there?: boolean } | undefined {
  const b = s.built.filter(b => !b.site && shares(words(b.name.split(' of ')[0]!), d.of)).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0]
  if (!b || lostAt(s, b.name)) return
  const name = yours(b), home = homeAt(s.built, b.x, b.z), far = Math.hypot(b.x - s.x, b.z - s.z)
  if (b.held) return { says: `You hold ${name} now.`, held: true }
  return { says: `${name[0]!.toUpperCase()}${name.slice(1)} ${isMat(b) ? 'lies' : 'stands'} ${home ? `in your ${home.kind}` : 'outside'}, ${far < 12 ? howFar(far) : 'some way off'}.`, there: !!home && HOMES.test(d.to) && d.verb === 'carry' }
}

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
  after(acts: Act[], said: string[], place: string, now: number, voices?: readonly string[]) { // voices: who spoke to him just now
    const f = this.#f, did = acts.filter(a => a.ok !== false && a.done !== false)
    if (place && !f.looked.includes(place)) f.looked = [...f.looked, place].slice(-300)
    this.#calm = acts.every(a => STILL.has(a.name))
    for (const a of did) {
      const on = String(a.input.target ?? a.input.thing ?? a.input.animal ?? '').toLowerCase().replace(/^(a|an|the) /, '')
      if (on && a.name !== 'walk_to' && !f.looked.includes(on)) f.looked = [...f.looked, on].slice(-300)
      f.begun = f.begun.flatMap(b => { const d = b.done ? undefined : deedIn(b.text); return !d || !does(a, d) ? [b] : b.to === undefined ? [] : [{ ...b, done: true as const }] })
    }
    // With "between" he says who his words are for. What he promises an animal is no promise to a voice, and between.ts keeps it.
    const says = acts.filter(a => a.name === 'say' && a.ok !== false).map(a => ({ to: String(a.input.to ?? '').trim(), words: plain(String(a.input.words ?? '')) })), isVoice = (to: string) => !to || !!voices?.some(n => n && to.toLowerCase().includes(n.toLowerCase())) || /^(?:the |a )?(?:voice|stranger|visitor)\b/i.test(to)
    const aloud = says.filter(o => isVoice(o.to)).map(o => o.words).join('\n'), others = says.filter(o => !isVoice(o.to)).map(o => o.words).join('\n')
    for (const text of said) for (const s of text.split(/(?<=[.!?])\s+|\n+/)) {
      const t = plain(s).trim()
      f.begun = f.begun.filter(b => { const d = b.done ? undefined : deedIn(b.text); return !d || !undoes(t, d) })
      if (t.length < 15 || t.length > 180 || NO.test(t) || whines(t)) continue // what he will not do is no plan
      const mine = words(t), d = deedIn(t)
      if (d && did.some(a => does(a, d))) continue // he is doing it
      if (!aloud.includes(t) && others.includes(t) && /\byou\b/i.test(t)) continue // it is said to an animal or to himself
      if (voices?.length && d && PROMISE.test(t) && !IDLE.test(d.verb) && shares(words(d.verb), KNOWN()) && (d.of.size || !GOES.has(d.verb) || (words(d.to).size && !/^(back|home)\b/.test(d.to))) && aloud.includes(t)) {
        const like = (b: Begun) => { const o = deedIn(b.text); return !b.done && !!o && o.verb === d.verb && (o.of.size || d.of.size ? shares(o.of, d.of) : shares(words(o.to), words(d.to))) }, had = f.begun.find(b => b.to !== undefined && like(b)), to = voices.findLast(n => n && says.some(o => o.words.includes(t) && o.to.toLowerCase().includes(n.toLowerCase()))) ?? voices.findLast(n => n && aloud.includes(n)) ?? voices.at(-1)!
        f.begun = [...f.begun.filter(b => !like(b)), { at: now, text: t, met: had?.met ?? now, back: had?.back ?? 0, to }].slice(-KEEP)
        continue
      }
      if (IS_LATER.test(t) ? !d || IDLES.test(t) || (PLAN.test(t) && STATES.test(d.verb)) : !PLAN.test(t) || NOTHING.test(t)) continue
      if (!f.begun.some(b => [...words(b.text)].filter(x => mine.has(x)).length >= Math.min(3, mine.size))) f.begun = [...f.begun, { at: now, text: t, met: now, back: 0 }].slice(-KEEP)
    }
    f.begun = f.begun.filter(b => (b.to !== undefined ? now - b.at < PROMISED : now - b.at < OLD && b.back < 3 && !NO.test(b.text)))
    if (place !== f.still.place) f.still = { place, since: now }
    this.#save()
  }

  /** Only with "evening": what he said last on this day about tomorrow, also in these words of now. */
  later(now: number, said: readonly string[]): string | undefined {
    const mine = [...this.#f.begun.filter(b => b.to === undefined && !b.done && dayOf(b.at) === dayOf(now) && IS_LATER.test(b.text)).map(b => b.text), ...said.flatMap(t => t.split(/(?<=[.!?])\s+|\n+/)).map(t => plain(t).trim()).filter(t => IS_LATER.test(t) && !NO.test(t) && !IDLES.test(t) && !!deedIn(t))]
    return mine.at(-1)
  }
  /** What he named as his work of tomorrow stands in one place, so the same words do not come from here too. */
  joins(job: string): void {
    const left = this.#f.begun.filter(b => b.to !== undefined || !IS_LATER.test(b.text) || !(alike(job, b.text) || alike(b.text, job)))
    if (left.length < this.#f.begun.length) { this.#f.begun = left; this.#save() }
  }

  /** What he told somebody that he will do, or once that he did it. It comes in the next thought, after about an hour, and then after a sleep or some hours. may: does it go with what hurts him now? It counts only after came(). */
  promised(s: State, now: number, may: (text: string) => boolean): { text: string; came: () => void } | undefined {
    const mine = this.#f.begun.filter(b => b.to !== undefined && now - b.at < PROMISED && may(b.text)), over = mine.find(b => b.done), who = (b: Begun) => b.to || 'somebody', at = (b: Begun) => this.#f.begun.findIndex(o => o.at === b.at && o.text === b.text)
    if (over) return { text: `You did what you told ${who(over)}.`, came: () => { this.#f.begun = this.#f.begun.filter((_, i) => i !== at(over)); this.#save() } }
    for (const b of mine) {
      const d = deedIn(b.text), it = d && standsNow(s, d)
      if (b.back >= TIMES || it?.there || (it?.held && now - b.met < HOUR) || (b.back === 1 ? now - b.met < HOUR : b.back > 1 && s.woke <= b.met && now - b.met < LATER)) continue
      const text = [`You told ${who(b)}: "${b.text}"`, `These were your words to ${who(b)}: "${b.text}"`, `You said this to ${who(b)}: "${b.text}"`, `What you told ${who(b)} goes through your head: "${b.text}"`][b.back]!
      return { text: it ? `${text} ${it.says}` : text, came: () => { const i = at(b); if (i >= 0) this.#f.begun[i] = { ...this.#f.begun[i]!, met: now, back: b.back + 1 }; this.#save() } }
    }
    return undefined
  }

  /** What passing() gave has reached him. */
  told() { if (!this.#back) return; this.#back = undefined; for (const f of this.#then.splice(0)) f(); this.#save() }
  /** It has not, so it can come again. */
  undo() { this.#back?.(); this.#back = undefined; this.#then = [] }

  /** At most one thing that comes up by itself. "told" gets the memories that came. On the disk nothing changes before told(). */
  passing(s: State, memory: Memory, place: string, now: number, told: Set<number>, tastes: () => string | undefined, usual?: () => string | undefined, animal = false): string | undefined {
    const was = structuredClone(this.#f); this.#back = () => { this.#f = was }; this.#then = []
    const f = this.#f, fun = funAt(s, now)
    if (fun >= LOW + 15) f.times = 0
    if (fun < LOW && now - f.dull > DULL && !grows('drive')) { f.dull = now; return this.#bored(s, place, now) }
    if (now - f.quiet < QUIET || !(this.#calm || grows('turns'))) return undefined // with "turns" also after he did something, or nothing comes to him on a day of work
    const ways: Record<string, () => string | undefined> = {
      new: () => this.#never(s, memory, now), edge: () => this.#edge(s, now), empty: () => this.#empty(memory, now), begun: () => this.#open(s, now), ...(!grows('sense') && { old: () => this.#old(s, memory, now, told) }), wish: () => { const w = grows('turns') ? memory.wishes.quiet(now, animal) : [...memory.wishes.open].sort((a, b) => a.met - b.met)[0]; if (!w || now - w.met < 2 * HOUR) return undefined; this.#then.push(() => memory.wishes.came([w], now)); return `A wish of yours comes to your mind: ${memory.wishes.say(w, s.born)}` }, taste: tastes, ...(usual && { usual }),
    }
    // By chance, but not the same kind twice. What he left open comes first a little more often.
    for (const k of Object.keys(ways).filter(k => k !== f.last).map(k => [Math.random() + (k === 'begun' || k === 'empty' || k === 'edge' ? 0.3 : k === 'usual' ? 1 : 0), k] as const).sort((a, b) => b[0] - a[0]).map(x => x[1])) {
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
    const b = this.#f.begun.filter(b => b.to === undefined && now - b.met > BACK && !(IS_LATER.test(b.text) && s.woke <= b.at)).sort((a, b) => a.met - b.met)[0]
    if (!b) return undefined
    b.met = now; b.back++
    return `${dayNumber(s.born, b.at) === dayNumber(s.born, now) ? `Today, ${timeWords(b.at)},` : `On day ${dayNumber(s.born, b.at)}`} these were your words: "${b.text}"`
  }

  #old(s: State, memory: Memory, now: number, told: Set<number>): string | undefined {
    const all = memory.moments.filter(m => !told.has(m.id) && now - m.at > DAY / 2 && m.kind !== 'small' && memory.strength(m, now) > 0.03)
    const m = all[Math.floor(Math.random() * all.length)]
    if (!m) return undefined
    this.#then.push(() => memory.came([m], now)); told.add(m.id)
    return `For no reason you think of this: ${memory.say(m, s.born, now)}`
  }

  /** Where what he has seen ends, about once a day: behind something that he sees from here, else only the side. Not in the dark, and not when his body needs something. */
  #edge(s: State, now: number): string | undefined {
    const f = this.#f, n = needs(s, now)
    if (now - (f.told['the edge'] ?? -Infinity) < DAY || !isLight(now, s) || s.body.sick > 0 || (['food', 'water', 'sleep', 'warm', 'health', 'calm'] as const).some(k => n[k] < LOW + 15) || inCave(s.x, s.z) || homeAt(s.built, s.x, s.z)) return undefined
    const spots = [...sourcesNear([s.x, s.z], KNOWS).map(o => ({ at: o.at, seen: s.seen.things[o.id] !== undefined })), ...Object.values(s.seen.places).map(p => ({ at: p.spot, seen: true }))]
      .map(o => ({ seen: o.seen, d: Math.hypot(o.at[0] - s.x, o.at[1] - s.z), a: Math.atan2(o.at[0] - s.x, o.at[1] - s.z) }))
    /** How far he knows the land on this side, or undefined when no more of it lies behind that. */
    const ends = (a: number) => {
      const side = spots.filter(o => Math.abs(Math.atan2(Math.sin(o.a - a), Math.cos(o.a - a))) < 0.4), far = Math.max(0, ...side.filter(o => o.seen).map(o => o.d))
      return side.filter(o => o.d > far + 5).length >= 3 ? far : undefined
    }
    const clear = clearness(now, s), me = { x: s.x, z: s.z, heading: s.heading, wide: Math.PI }
    const mark = landmarksNear(s.x, s.z, FURTHEST).flatMap(l => {
      const known = s.seen.places[l.id], d = Math.hypot(l.at[0] - s.x, l.at[1] - s.z), name = known?.name ?? l.name, end = known && d > 5 && now - (f.told[`behind ${l.id}`] ?? -Infinity) > OLD && sees(me, l.at, l.high, l.far, clear) ? ends(Math.atan2(l.at[0] - s.x, l.at[1] - s.z)) : undefined
      return end !== undefined && end < d + 8 ? [{ l, d, the: /^\p{Lu}/u.test(name) ? name : `the ${name}` }] : []
    }).sort((a, b) => a.d - b.d)[0]
    if (mark) {
      f.told['the edge'] = f.told[`behind ${mark.l.id}`] = now
      return `You see ${mark.the} from here, ${howFar(mark.d)}, ${sideOf(s, ...mark.l.at)}. You have never been in the land behind ${mark.the}.`
    }
    const side = [0, 1, 2, 3].map(i => ({ a: s.heading + (i * Math.PI) / 2, end: ends(s.heading + (i * Math.PI) / 2) })).filter(o => o.end !== undefined).sort((a, b) => a.end! - b.end!)[0]
    if (!side) return undefined
    f.told['the edge'] = now
    return `The land goes on ${sideOf(s, s.x + Math.sin(side.a), s.z + Math.cos(side.a))}, further than you have ever been.`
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
