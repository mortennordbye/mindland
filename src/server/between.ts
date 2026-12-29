/**
 * What is open between him and each one: a promise, a question without an answer, a theft, a gift, and words for somebody who is away. between.json in the folder of his life. Only with "between".
 * It comes back as one plain fact when that one appears, or when the thing is in his paws. What he does with it is his own. Each has an end: kept, answered, given back, or too old.
 */
import { join } from 'node:path'
import { DAY, dayNumber, HOUR } from '../shared/clock.ts'
import { plainOf, stuff, stuffIn } from '../shared/craft.ts'
import { mayReachHim } from '../shared/grow.ts'
import { knownPlaces } from '../shared/seen.ts'
import type { State } from '../shared/state.ts'
import { plainly } from './daylist.ts'
import { toHim, type Came } from './interests.ts'
import { loadPart, save, saveLater } from './keep.ts'
import type { Body } from './making.ts'
import type { Moment } from './memory.ts'
import type { Fact, Lends, Part } from './part.ts'
import { setBack } from './pause.ts'
import type { Person } from './people.ts'
import { cut } from './speech.ts'
import { CALLS, talksTo } from './spoke.ts'

/** said: he told an animal that it gets something. asked: a visitor went before an answer. took: he saw the magpie fly off with it. lost: it was gone, and a feather lay there. gave: the magpie brought him something. words: the night gave him words for somebody who is away. */
const KINDS = ['said', 'asked', 'took', 'lost', 'gave', 'words'] as const
/** who: "dog.1", "magpie", or "person 1". call: how he calls that one. thing: a kind of food, or the name of a thing. of: the id of that thing. times: how often it came to him. met: that one is back, and he has not heard of it yet. */
type Open = { who: string; call: string; kind: (typeof KINDS)[number]; at: number; text?: string; thing?: string; of?: string; times: number; last?: number; kept?: true }
type File = { v: 1; all: Open[]; calls: Record<string, number[]>; since?: number } // calls: on which of his days he used this word for this animal. since: what lay in the nest before this file is in it
type Near = { who: string; call: string; kind: string; name?: string }
export type Line = { text: string; came(): void }

const MOST_EACH = 3, MOST = 40, TIMES = 3, APART = 3 * HOUR, BETWEEN = HOUR // for each one, in all, so often each comes, and so long between two times of the same and of any
const LASTS: Record<Open['kind'], number> = { said: 3 * DAY, asked: 20 * DAY, took: 20 * DAY, lost: 20 * DAY, gave: 3 * DAY, words: 10 * DAY }
const VISIT = HOUR, ANSWERS = HOUR / 3, GONE = 6 * HOUR, FRESH = 2 * HOUR // as in people.ts and spoke.ts. So long away is worth a word about what happened, and so long "you did it" is new
const BEASTS = /(?:^|^(.+) the )(magpie|fox|squirrel|mouse|hedgehog)$/, FEATHER = 'black and white feather'
const big = (t: string) => t.charAt(0).toUpperCase() + t.slice(1), plain = (t: string) => t.replace(/[’‘]/g, "'").replace(/[“”"]/g, '').replace(/\s+/g, ' ').trim()

// ---- what a promise to an animal is

// In doubt it is none. A false promise would be a lie of the world, and a missed one is nothing.
const NOT = /\b(?:no|none|not|never|cannot|if|unless|until|or|maybe|perhaps|might|would|could|nothing|like hell|think|hope|wish|guess|away|out of|off|from you|when (?!I(?:'m back| (?:have|get|find|catch|come|cook))\b))\b|n't\b/i
const JOKE = /\b(?:as if|in your dreams|yeah,? right|fat chance|kidding|joking)\b/i, TAKEN_BACK = /^\s*(?:not|never|no|nope)\b/i
const BEGINS = String.raw`(?:^|[,;:]\s*|\b(?:and|but|so|then|well|okay|ok|sure|yes|dog|promise|swear) )`
const GIVES = new RegExp(String.raw`${BEGINS}(I)(?:'ll| will| promise to|'m (?:gonna|going to)| am going to) (?:(?!you\b)\w+ ){0,2}?(share|give|bring|save|keep|leave|get|fetch|find|catch|throw)\b(.*)$`, 'i'), GETS = new RegExp(String.raw`${BEGINS}you(?:('ll| will|'re (?:gonna|going to)| are going to))? (?:\w+ )?(get|have|eat)\b(.*)$`, 'i')
/** What he gives: some words of its own, one that can be food, and then the end or a word that begins something new. "Fish trap" and "a dry piece of ground" are no food. */
const GIVEN = new RegExp(String.raw`^((?:(?:some|half|all|most|more|rest|lot|bits?|pieces?|bites?|share|part|couple|handful|heads?|tails?|scraps) of |(?!(?:and|or|for|from|in|into|on|onto|with|at|by|to|under|near|behind|about|than|like|of|as|eaten|caught|had|been|got|you|it)\b)[\p{L}'-]+ ){0,5}?)((?!(?:the|an?|all|my|your|this|that|these|those)\b)[\p{L}'-]+)(?=$|[,.!;:]| (?:with|for|to|from|when|once|later|soon|tomorrow|today|tonight|now|too|then|again|after|before|in|on|here|there|and|while|as|heads?|tails?|bones?|guts|skins?|scraps|dog|cat|boy|girl|buddy|friend|you)\b)(.*)$`, 'iu')
const MEAL = /^(?:food|breakfast|dinner|supper|meal|treat|share|scraps|leftovers|heads?|tails?)$/i, SOME = /^(?:some|more|half|rest|little|plenty)$/i
const foodOf = (w: string): string | undefined => { const k = stuffIn(w.toLowerCase()); return k && stuff(k).food ? k : undefined }
/** Does he say here that somebody gets food from him? "I will not reach for you" and "I'll get you!" say nothing of it. food: which one, when he names it. */
export function promisesFood(words: string): { food?: string } | undefined {
  const all = plain(words)
  if (JOKE.test(all)) return
  for (const [i, s] of all.split(/(?<=[.!?;])\s+/).entries()) {
    const gives = GIVES.exec(s), m = gives ?? GETS.exec(s)
    if (!m || s.endsWith('?')) continue
    const verb = m[2]!.toLowerCase(), clause = s.slice(Math.max(0, s.slice(0, m.index + 4).search(/\bbut\b[^,]*$/i)))
    if (NOT.test(clause) || TAKEN_BACK.test(all.split(/(?<=[.!?;])\s+/)[i + 1] ?? '') || (!gives && !m[1] && verb !== 'get')) continue
    const own = m[3]!.trim(), toYou = /^you\b/i.test(own), [, , what = '', then = ''] = GIVEN.exec(own.replace(/^you /i, '')) ?? []
    // For whom it is: "I'll get some fish" is his own fish.
    if (gives && (verb === 'share' ? /\bwith (?!you\b)/i.test(then) : !toYou && !/^ (?:for|to) you\b/i.test(then))) continue
    const food = foodOf(what), others = [...new Set((all.match(/\p{L}+/gu) ?? []).map(foodOf).filter(k => k !== undefined))]
    if (food) return { food }
    if ((MEAL.test(what) && !/\bmy (?:head|tail)/i.test(own)) || (/^something$/i.test(what) && /^ to eat\b/i.test(then))) return {}
    if (SOME.test(what) && others.length) return others.length === 1 ? { food: others[0]! } : {}
  }
  return undefined
}
/** The last question that he put to somebody, as he said it. "Right?" asks for nothing. */
export const questionIn = (words: string): string | undefined => { const q = plain(words).split(/(?<=[.!?])\s+/).findLast(s => s.endsWith('?')); return q && q.split(' ').length > 2 && q.length > 11 ? cut(q, 160) : undefined }

const COMMON = new Set([...CALLS, ...'friend friends buddy bud mate pal fella fellow animal beast creature bird pup puppy hound kitty kitten everyone everybody anyone anybody somebody all world sky rain wind fire god myself self me nobody none visitor stranger voice woods himself itself one this that dog cat cow horse hen fox magpie hedgehog squirrel mouse duck frog robin birds fish'.split(' ')])
/** What he can speak to, or be busy with, and what is never the name of an animal: his body, his home and his land. */
const NO_NAME = new Set('body belly stomach gut head face eye ear nose mouth tongue tooth teeth throat back leg foot feet paw hand finger claw tail fur skin heart bone knee shoulder arm chest blood pain hunger sleep dream mind house home hut shelter roof wall beam post pole frame floor door window bed bench table chair box basket trap net rack line rope cloth mat cup pot bowl tool axe knife spear stick log wood stone rock pebble ash charcoal smoke flame ember spark hearth oven kiln garden field fence pen cart sled boat raft mailbox whistle drawing picture text letter diary book song tree bush leaf leaves branch root flower grass fern reed moss herb berry mushroom seed plant forest hill mountain valley cave shore beach island bank meadow path trail lake pool pond stream river sea water ice snow storm thunder cloud mist fog moon star earth ground mud sand clay land morning evening night day winter spring summer autumn work life death luck feather nest egg'.split(' '))
/** A word that can be a name: one word that is no word for just anybody. */
const nameOf = (to: string): string | undefined => { const w = plain(to).replace(/[^\p{L} '-]/gu, '').replace(/^(?:(?:the|my|you|old|little|good|damn) )+/i, '').trim(), is = w.toLowerCase(); return /^\p{Lu}[\p{L}'-]{2,15}$/u.test(w) && ![is, is.replace(/s$/, '')].some(o => COMMON.has(o) || NO_NAME.has(o)) && !stuffIn(is) ? is : undefined }
/** What he remembers, said to him: the world writes it of him, and his wishes are in his own words. */
const toYou = (t: string) => toHim(t.replace(/\bhe was\b/gi, 'you were').replace(/\bhe has\b/gi, 'you have').replace(/\bhe does\b/gi, 'you do').replace(/\bhimself\b/gi, 'yourself').replace(/\bhis\b/gi, 'your').replace(/\b(?:he|him)\b/gi, 'you'))
const raw = (food: string) => food.replace(/^(?:cooked|dried) /, '')

const isOpen = (o: unknown): o is Open => { const e = o as Open; return !!e && typeof e === 'object' && KINDS.includes(e.kind) && [e.who, e.call].every(t => typeof t === 'string') && [e.at, e.times].every(Number.isFinite) && [e.text, e.thing, e.of].every(t => t === undefined || typeof t === 'string') }
/** A broken file, or one from a later program, is an empty one. */
function read(file: string): File {
  const f = loadPart<File>(file)
  if (f?.v !== 1) return { v: 1, all: [], calls: {} }
  return { v: 1, all: (Array.isArray(f.all) ? f.all : []).filter(isOpen), calls: Object.fromEntries(Object.entries(f.calls && typeof f.calls === 'object' ? f.calls : {}).filter(([, d]) => Array.isArray(d) && d.every(Number.isFinite))), ...(Number.isFinite(f.since) && { since: f.since }) }
}

export class Between implements Part {
  readonly name = 'between' as const
  #b: Body
  #file: string
  #f: File
  #near: Near[] = [] // who was there in the last look that reached him
  #paws = '' // and what he had in his paws then
  #told = -Infinity
  #voice: { id: number; name: string; at: number } | undefined // who spoke last
  constructor(l: Lends) { this.#b = l.body; this.#file = join(l.dir, 'between.json'); this.#f = read(this.#file) }
  get open(): readonly Open[] { return this.#f.all }

  #set(all: Open[]) { this.#f = { ...this.#f, all }; saveLater(this.#file, this.#f) }
  #ends(which: (o: Open) => boolean) { if (this.#f.all.some(which)) this.#set(this.#f.all.filter(o => !which(o))) }
  /** The newest three of each one stay. */
  #adds(o: Omit<Open, 'times'>) {
    const rest = this.#f.all.filter(e => !(e.who === o.who && e.kind === o.kind && (e.of ?? e.thing ?? '') === (o.of ?? o.thing ?? '')) && !(e.who === o.who && e.kind === o.kind && ['asked', 'words', 'said'].includes(o.kind)))
    const same = rest.filter(e => e.who === o.who), out = new Set(same.slice(0, Math.max(0, same.length - MOST_EACH + 1)))
    this.#set([...rest.filter(e => !out.has(e)), { ...o, times: 0 }].slice(-MOST))
  }

  // ---- what happens

  /** Is this thing with the magpie now? Else no word about it would be true. */
  #with(name: string): { id: string } | undefined { const w = this.#b.state.wild.beasts; return [...(w?.nests ?? []).flatMap(n => n.has), ...(w?.beak ? [w.beak] : [])].find(i => i.name === name) }
  #magpie(): string { const n = this.#b.state.wild.beasts?.all.magpie?.name; return n || 'the magpie' }
  pulse(s: State, now: number, event?: string): void {
    this.#ends(o => now - o.at > LASTS[o.kind] || (!!o.of && s.items.some(i => i.id === o.of)))
    for (const o of this.#f.all) { const had = o.kind === 'said' && !o.kept ? this.#pet(o.who)?.had : undefined; if (had && had.laid > o.at && isIt(o, had.what)) this.#kept(o, now) }
    if (!event) return
    const took = /^Saw (.+) fly off with the (.+)$/.exec(event)?.[2], gone = /^Saw that the (.+) is gone$/.exec(event)?.[1], fed = /^Put food on the grass for (.+)$/.exec(event)?.[1]?.toLowerCase(), brought = /^Saw (.+) bring (.+?)( that was gone)?$/.exec(event)
    if (took) { const i = this.#with(took); if (i) this.#adds({ who: 'magpie', call: this.#magpie(), kind: 'took', at: now, thing: took, of: i.id }) }
    if (gone) { const i = this.#with(gone); if (i && s.items.some(o => o.name === FEATHER)) this.#adds({ who: 'magpie', call: this.#magpie(), kind: 'lost', at: now, thing: gone, of: i.id }) }
    if (brought && brought[1]!.toLowerCase() === this.#magpie().toLowerCase()) this.#adds({ who: 'magpie', call: this.#magpie(), kind: 'gave', at: now, thing: brought[2]! })
    if (fed) for (const o of this.#f.all) if (!o.who.includes('.') && !o.who.startsWith('person ') && fed === this.#calls(o).toLowerCase()) { if (o.kind === 'said' && !o.kept && isIt(o, s.items.findLast(i => now - (i.came ?? 0) < 1000 && i.id.startsWith('fruit'))?.what ?? 'fruit')) this.#kept(o, now); if (o.kind === 'gave') this.#ends(e => e === o) }
    if (event === 'Put a letter in the mailbox') this.#ends(o => o.kind === 'words')
  }
  #kept(o: Open, now: number) { this.#set(this.#f.all.map(e => (e === o ? { ...e, kept: true as const, at: now, times: 0 } : e))) }
  /** What was between him and the magpie before this file was there, as he remembers it. */
  remembers(all: readonly Moment[]): void {
    if (this.#f.since !== undefined) return
    this.#f = { ...this.#f, since: this.#b.now() }
    for (const m of all) if (m.kind === 'happened' || m.kind === 'small') this.#before(m.text, m.at)
    saveLater(this.#file, this.#f)
  }
  #before(text: string, at: number) {
    const took = /^Saw .+ fly off with the (.+)$/.exec(text)?.[1], gone = /^Saw that the (.+) is gone$/.exec(text)?.[1], thing = took ?? gone, i = thing && this.#with(thing)
    if (i && this.#b.now() - at < LASTS.took && (took || this.#b.state.items.some(o => o.name === FEATHER))) this.#adds({ who: 'magpie', call: this.#magpie(), kind: took ? 'took' : 'lost', at, thing, of: i.id })
  }

  /** Somebody speaks. What he asked that one just before has its answer, whatever it is. */
  heard(p: Person, at: number): void { this.#voice = { id: p.id, name: p.name, at }; this.#ends(o => o.kind === 'asked' && o.who === `person ${p.id}` && at - o.at < VISIT) }

  /** The words of this one reach him only now: he slept when they came. So what he says next is for them. */
  reads(p: Person): void { this.#voice = { id: p.id, name: p.name, at: this.#b.now() } }

  /** For whom his words are. to: what he says himself about it. It is wrong at times, so one that he calls in his words comes first, and only one who is there counts. */
  #whom(words: string, to: string): Near | undefined {
    const now = this.#b.now(), v = this.#voice, there = v && now - v.at < ANSWERS ? { who: `person ${v.id}`, call: v.name, kind: 'person', name: v.name } : undefined
    const all = [...this.#near, ...(there ? [there] : [])], is = (o: Near, t: string) => o.name?.toLowerCase() === t || t === o.kind || t.endsWith(` ${o.kind}`), named = all.filter(o => talksTo(words, o.name ?? o.kind) || talksTo(words, o.kind)), t = plain(to).toLowerCase().replace(/^the /, '')
    const by = named.length ? named : all.filter(o => is(o, t))
    if (by.length) return by.length === 1 ? by[0] : by.find(o => is(o, t))
    const animals = this.#near.filter(o => o.who !== 'nest')
    if (/^(?:myself|me|nobody|no ?one|self|none)?$/.test(t)) return !t && there && !animals.length ? there : undefined
    return t === 'visitor' || t === 'voice' ? there : undefined
  }
  /** The only animal there, when he calls it by a word that nobody knows. That says who it is, and is too little for a promise. */
  #only(): Near | undefined { const v = this.#voice, animals = this.#near.filter(o => o.who !== 'nest'); return animals.length === 1 && !(v && this.#b.now() - v.at < ANSWERS) ? animals[0] : undefined }
  /** He did this. Only what he says aloud counts here. people: all that he knows. told: what he remembers that happened. */
  came({ name, input }: Came, people: readonly Person[] = [], told: readonly Moment[] = []): void {
    if (name !== 'say' || typeof input.words !== 'string') return
    const { words } = input, to = typeof input.to === 'string' ? input.to : '', whom = this.#whom(words, to), now = this.#b.now()
    if (!whom) { const one = this.#only(); if (one) this.#learnsName(one, to, people, told); return }
    if (whom.kind === 'person') { const q = questionIn(words); if (q) this.#adds({ who: whom.who, call: whom.call, kind: 'asked', at: now, text: q }); return }
    const p = promisesFood(words)
    if (p) this.#adds({ who: whom.who, call: whom.call, kind: 'said', at: now, ...(p.food && { thing: p.food }) })
    this.#learnsName(whom, to, people, told)
  }
  /** A word that he uses for an animal without a name on two of his days is its name. */
  #learnsName(a: Near, to: string, people: readonly Person[], told: readonly Moment[]) {
    const w = nameOf(to), day = dayNumber(this.#b.state.born, this.#b.now()), key = `${a.who} ${w}`
    if (!w || a.name || w === a.kind || w.endsWith(` ${a.kind}`) || this.#isKnown(w, people, told)) return
    const days = [...new Set([...(this.#f.calls[key] ?? []), day])].slice(-2)
    this.#f = { ...this.#f, calls: Object.fromEntries([...Object.entries(this.#f.calls).filter(([k]) => k !== key), [key, days] as const].slice(-MOST)) }
    if (days.length > 1) { this.#b.wild?.nameIt?.(a.call.replace(/^the /, ''), big(w)); this.#f.calls = Object.fromEntries(Object.entries(this.#f.calls).filter(([k]) => !k.startsWith(`${a.who} `))) }
    saveLater(this.#file, this.#f)
  }

  /** Is this word somebody or something else already: one that he knows, a thing, a place, or a word from what happened to him? */
  #isKnown(w: string, people: readonly Person[], told: readonly Moment[]): boolean {
    const s = this.#b.state, all = [...people.map(p => p.name), ...[...s.items, ...s.built, ...knownPlaces(s)].map(o => o.name), ...told.filter(m => m.kind === 'happened' && !m.text.includes('"')).map(m => m.text)], one = (t: string) => t.toLowerCase().replace(/s$/, '')
    return all.some(t => (t.match(/[\p{L}'-]+/gu) ?? []).some(o => one(o) === one(w)))
  }

  // ---- what comes to his mind

  #pet(who: string) { return who.includes('.') ? this.#b.grown?.by('pets', p => p.about(who)) : undefined }
  /** How that one is called now: it can have a name since then. */
  #calls(o: Open): string { return o.who === 'magpie' ? this.#magpie() : this.#pet(o.who)?.called ?? o.call }
  /** The names in "Animals near you" as those that he can have something with. */
  #whoIs(names: readonly string[]): Near[] {
    return names.flatMap((n): Near[] => {
      if (n.startsWith('nest of ')) return [{ who: 'nest', call: n, kind: 'nest' }]
      const [, name, kind] = BEASTS.exec(n) ?? [], id = this.#b.grown?.by('pets', p => p.idOf(n)), pet = id ? this.#pet(id) : undefined
      return pet ? [{ who: id!, call: pet.called, kind: pet.kind, ...(pet.name && { name: pet.name }) }] : kind ? [{ who: kind, call: name ?? `the ${kind}`, kind, ...(name && { name }) }] : []
    })
  }
  #says(o: Open, night = false): string {
    const call = this.#calls(o), Call = big(call)
    switch (o.kind) {
      case 'said': return o.kept ? `You did what you told ${call}.` : `You told ${call} that it gets ${o.thing ? `some ${plainOf(o.thing)}` : 'something to eat'} from you${o.who.includes('.') && o.times % 2 === 0 && (this.#pet(o.who)?.had?.at ?? 0) <= o.at ? ', and it has had nothing from you since' : ''}.`
      case 'asked': return `You asked ${o.call}: "${o.text}" ${o.call} went before you heard an answer.`
      case 'took': return `${Call} flew off with the ${o.thing}. You have not had it back.`
      case 'lost': return night ? `The ${o.thing} was gone, and a ${FEATHER} lay there.` : `${Call} has black and white feathers. A ${FEATHER} lay where the ${o.thing} had been.`
      case 'gave': return `${Call} brought you ${o.thing}. It has had nothing from you since.`
      case 'words': return `In the night you found words for ${o.call}: "${o.text}"`
    }
  }
  #came(o: Open) { const now = this.#b.now(); this.#told = now; this.#set(o.kept || o.times + 1 >= (o.kind === 'asked' || o.kind === 'gave' ? 1 : TIMES) ? this.#f.all.filter(e => !same(e, o)) : this.#f.all.map(e => (same(e, o) ? { ...e, times: e.times + 1, last: now } : e))) }
  /** One line at most. names: the animals of this look. calm: nobody speaks, and no need is strong. */
  passing(names: readonly string[], calm: boolean): (Partial<Line> & { came(): void }) {
    const s = this.#b.state, now = this.#b.now(), near = this.#whoIs(names), paws = [...Object.keys(s.carry), ...s.items.filter(i => i.id === s.holding).map(i => i.what ?? i.name)].sort(), had = this.#near, before = this.#paws
    const fresh = (who: string) => near.some(n => n.who === who) && !had.some(n => n.who === who), takes = paws.join() !== before, seen = () => { this.#near = near; this.#paws = paws.join() }
    if (!calm || now - this.#told < BETWEEN) return { came: () => { if (calm) seen(); else this.#near = near } }
    /** What makes him think of it now. */
    const cue = (o: Open): string | undefined => {
      if (o.kept) return now - o.at < FRESH ? this.#says(o) : undefined
      if (o.kind === 'said') {
        const food = takes ? this.#pet(o.who)?.paws ?? (o.thing && paws.includes(o.thing) ? o.thing : undefined) : undefined
        return food ? `${this.#says({ ...o, times: 1 })} You have ${plainOf(food)} in your paws.` : fresh(o.who) ? this.#says(o) : undefined
      }
      if (o.who !== 'magpie') return
      if (o.kind !== 'gave' && fresh('nest') && this.#with(o.thing!)) return `Something shines in the nest of ${this.#magpie()}. ${o.kind === 'took' ? `It flew off with the ${o.thing}.` : `A ${FEATHER} lay where the ${o.thing} had been.`}`
      return fresh('magpie') ? this.#says(o) : undefined
    }
    for (const o of [...this.#f.all].filter(o => o.kept || now - (o.last ?? -Infinity) >= APART).sort((a, b) => Number(!!b.kept) - Number(!!a.kept) || a.times - b.times || b.at - a.at)) {
      const text = cue(o)
      if (text && mayReachHim(text.replace(/: /g, ', '))) return { text, came: () => { seen(); this.#came(o) } }
    }
    return { came: seen }
  }
  /** Somebody comes back: his open question to that one, the words that the night gave him for them, and what happened since. moments: his memories. */
  back(p: Person, moments: readonly Moment[]): Line | undefined {
    const now = this.#b.now(), all = this.#f.all.filter(o => o.who === `person ${p.id}` && (o.kind === 'words' || (o.kind === 'asked' && p.last - o.at >= VISIT))), { before } = p
    const since = before !== null && p.last - before > GONE ? moments.filter(m => m.kind === 'happened' && !m.pale && !m.piece && m.at > before + VISIT && m.at < now && !NO_NEWS.test(m.text)).sort((a, b) => b.strength - a.strength).filter((m, i, l) => l.findIndex(o => o.text === m.text) === i).slice(0, 3).sort((a, b) => a.at - b.at) : []
    const text = [...all.map(o => this.#says(o)), since.length > 0 && `Since ${p.name} was here: ${since.map(m => toYou(m.text.replace(/\.$/, ''))).join('. ')}.`].filter(Boolean).join('\n')
    return text ? { text, came: () => this.#ends(o => all.some(e => same(e, o))) } : undefined
  }
  /** A new day, or a new start: the words of the night for somebody who is away, and that a letter reaches those who come by. away: he feels just now that somebody is away. */
  writes(away: boolean, calm = true): Line | undefined {
    const now = this.#b.now(), o = !calm ? undefined : this.#f.all.find(o => o.kind === 'words' && now - (o.last ?? -Infinity) >= APART), box = this.#b.state.built.some(b => b.what === 'mailbox' && !b.held && b.left <= 0)
    if (!o && !(away && box)) return
    return { text: [o && this.#says(o), box && 'What you write and put into the mailbox reaches those who come by here.'].filter(Boolean).join(' '), came: () => { if (o) this.#came(o) } }
  }

  // ---- the night

  forNight(): string[] { return this.#f.all.filter(o => !o.kept && o.kind !== 'words').slice(-4).map(o => this.#says({ ...o, times: 0 }, true)) }
  /** Who can be meant by words for somebody who is away: one who came more than once and is not here now. */
  away(all: readonly Person[]): Person[] { const now = this.#b.now(); return all.filter(p => p.visits > 1 && now - p.last > GONE).sort((a, b) => b.last - a.last).slice(0, 3) }
  /** Words that his dream gave him for one of them. */
  finds(who: unknown, words: unknown, all: readonly Person[], known: (t: string) => boolean): string | undefined {
    const text = plainly(words, 200), away = this.away(all), p = away.find(p => typeof who === 'string' && p.name.toLowerCase() === who.trim().toLowerCase())
    if (!text || !p || !known(text)) return
    this.#adds({ who: `person ${p.id}`, call: p.name, kind: 'words', at: this.#b.now(), text }); save(this.#file, this.#f)
    return `Words for ${p.name}: ${text}`
  }

  tell(): Fact[] { return [] } // it speaks by itself, see passing()
  told(): void {}
  /** For the owner: what is open, in short words. */
  forOwner(): string[] {
    return this.#f.all.filter(o => !o.kept).map(o => {
      const call = this.#calls(o)
      switch (o.kind) { // one at a time: a tin spoon is no food
        case 'said': return `He told ${call} that it gets ${o.thing ? `some ${plainOf(o.thing)}` : 'something to eat'}`
        case 'asked': return `He asked ${call}: "${o.text}"`
        case 'took': return `${big(call)} has the ${o.thing}`
        case 'lost': return `The ${o.thing} is gone, and a feather lay there`
        case 'gave': return `${big(call)} brought him ${o.thing}`
        case 'words': return `He has words for ${call}: "${o.text}"`
      }
    })
  }
  held(by: number): void { if (this.#f.all.length) this.#set(this.#f.all.map(o => ({ ...o, at: o.at + by, ...(o.last !== undefined && { last: o.last + by }) }))) }
  wentBack(now: number, by: number): void { this.#f = setBack(this.#f, now, by); this.#told = -Infinity; this.#voice = undefined; saveLater(this.#file, this.#f) }
  close(): void {}
}
/** What is no news for a visitor: his thoughts, what somebody said, and what comes each day. */
const NO_NEWS = /^(?:You |Your |After you |Something you |Most |Each |Once |Heard |Said|A voice|Saw .+ near |Cooked |Ate |Woke |Went |Fell asleep|Sang )|"/
/** Is this food what he told that one? A cooked fish is a fish. */
const isIt = (o: Open, what: string) => !o.thing || raw(o.thing) === raw(what)
const same = (a: Open, b: Open) => a.who === b.who && a.kind === b.kind && a.at === b.at && a.thing === b.thing
