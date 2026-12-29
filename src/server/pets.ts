/**
 * The animals of "pets": several of a kind, each one a being of its own, with trust, needs and a nature. New kinds come to his land by and by, wild ones and strays. An animal that trusts him deeply can choose him:
 * then it follows him, waits for him and sleeps beside him, and it stays as long as he cares for it. He cannot order that. No requests to Claude: habits and chance are enough.
 * pets.json in the folder of his life, only with "pets". world.json gets no new form from it: an older program starts with it and finds the hedgehog, the squirrel, the fox, the mouse and the magpie with their names and their trust.
 * What the page gets is in src/shared/pets.ts. src/server/wild.ts gives the clock, his eyes and his voice.
 */
import { join } from 'node:path'
import { hogAt } from '../shared/animals.ts'
import { beastAt, greyOf, lived, middleOf, NATURES, WALKERS } from '../shared/beasts.ts'
import { DAY, dayNumber, dayOf, HOUR, hourOf } from '../shared/clock.ts'
import { parse, plainOf, some, stuff } from '../shared/craft.ts'
import { findPath, height, waterNear, type Pt } from '../shared/land.ts'
import { homeAt, roofed, walkable } from '../shared/made.ts'
import type { Kind as Kind_ } from '../shared/matter.ts'
import { arrives, beingAt, COATS, LOOKS, NEWCOMERS, OLD_ONES, type BeingPose, type BeingShown, type Kind, type PetsShown, type Rests } from '../shared/pets.ts'
import { grows } from '../shared/grow.ts'
import { degreesAt, isLight, lightHours, rainAt, wind, yearAt } from '../shared/seasons.ts'
import { LOW, pathLength, poseAt, walkEnd, type Item, type State } from '../shared/state.ts'
import { openedLand } from '../shared/terrain.ts'
import { chance } from '../shared/weather.ts'
import { aside } from './faults.ts'
import { loadPart, saveLater } from './keep.ts'
import { placeAt, reaches } from '../shared/store.ts'
import type { Fact, Lends, Part } from './part.ts'
import { setBack } from './pause.ts'
import { pawsFull } from './paws.ts'
import type { Try } from './trying.ts'

/** What it is about. It decides what comes next when it is there. */
type Job = 'lair' | 'roam' | 'visit' | 'flees' | 'food' | 'follow' | 'by him' | 'sleep' | 'graze' | 'waits' | 'carried' | 'stroked' | 'goes' | 'ridden'
export type Being = Pick<BeingShown, 'id' | 'kind' | 'look' | 'path' | 'start' | 'pace' | 'up' | 'then' | 'turn'> & {
  until: number; job: Job; goal?: string // goal: the food that lies there for it
  home: Pt // where it sleeps as long as it is wild
  nature: (typeof NATURES)[number]; born: number; span: number // in his lived time, as with the old animals
  trust: number; gained: number; day: number; days: number; good: number; bad: number // day: the last one with him. days: on how many they were together
  name: string | null; met: boolean
  his?: number; left?: number; back?: number; over?: true // since when it is with him, when it went, when it comes again. over: it was old, and it does not come again
  at: number; food: number; warm: number; fear: number; poor: number // poor: hours in which it had too little of what it depends on. seen: when they were together the last time. on: the last day that counts in days
  seen: number; on?: number; egg?: number; milk?: number; ate?: number; had?: { what: string; laid: number; at: number } // ate: when it had food from him the last time. had: the same with what it was, and when he laid it down. laid is 0 when nobody knows. Only with "between"
}
export type Steed = { b: Being; coat: string; at: BeingPose; size: number; thin: number; grey: number; name: string }
type New = (typeof NEWCOMERS)[number]
export type PetsFile = { v: 1; since: number; next: Partial<Record<New, number>>; all: Being[]; made: number; dice: number; young?: number; at?: number } // at: until when they have lived. A longer time without them (the switch was off, he was dead) is no time for them

export const isOld = (k: Kind): k is (typeof OLD_ONES)[number] => (OLD_ONES as readonly string[]).includes(k)
const BIG = new Set<Kind>(['pig', 'cow', 'horse']), GRAZES = new Set<Kind>(['hen', 'pig', 'cow', 'horse']), LIFTS = new Set<Kind>(['cat', 'hen', 'hedgehog', 'squirrel', 'mouse'])
const row = <T>(...v: [T, T, T, T, T, T, T, T, T, T, T]): Record<Kind, T> => Object.fromEntries([...NEWCOMERS, ...OLD_ONES].map((k, i) => [k, v[i]!])) as Record<Kind, T>
// dog, cat, hen, pig, cow, horse, hedgehog, squirrel, fox, mouse, magpie
const WALKS = row(0.75, 0.6, 0.3, 0.55, 0.6, 0.85, 0.22, 0.8, 0.9, 0.45, 7), RUNS_ = row(3.2, 2.6, 1.3, 2.2, 2.4, 4.5, 0.5, 2.4, 3.6, 1.7, 7)
const SIGHT = row(20, 14, 14, 18, 30, 35, 7, 13, 20, 5, 18) // metres: so far away he sees it by day
const GAP = row(1.3, 0.9, 1.3, 1.7, 2.2, 2.2, 0.7, 0.9, 1.8, 0.6, 1.2) // so near it comes to him when it trusts him
const SHY = row(3, 4, 1.8, 2.6, 2.2, 6, 2, 3.4, 7, 2.6, 3) // so near he may walk to one that does not know him
const YEARS = row(5, 6, 3, 5, 7, 8, 5, 3, 4, 1.25, 4) // so long it lives, in his years
const USES = row(1.1, 1, 1.3, 1, 0.9, 0.9, 0.9, 1, 1, 1, 1) // of its food, each hour
const FEEDS = row(1.7, 2.4, 5, 1, 0.8, 0.8, 5, 5, 1.8, 9, 4) // what one unit of food in his table does for it
const FEELS_COLD = row(-4, 1, 1, -1, -8, -8, 2, -3, -8, 1, -8) // degrees: under this it is cold for it
const TOUCHED = row(35, 45, 50, 40, 40, 50, 60, 65, 80, 60, 75), CHOOSES = row(60, 60, 60, 65, 65, 70, 75, 75, 80, 75, 80)
const MOST_HIS = 4, MOST_OF: Record<New, number> = { dog: 2, cat: 3, hen: 6, pig: 3, cow: 2, horse: 2 }, GROUP: Partial<Record<New, number>> = { hen: 3 }
/** Days after the switch goes on. The dog or the cat is the first one, and the other one of the two is the second. */
const COMES: Record<Exclude<New, 'dog' | 'cat'>, [number, number]> = { hen: [7, 10], pig: [12, 16], cow: [17, 23], horse: [26, 34] }, FIRST = [0.2, 0.8] as const, SECOND = [3, 5] as const
const A_DAY = 15, DAYS = 3, NEAR = 55 // most trust in one day, on so many days they were together before it can choose him, and most trust that comes only from being near: for more he must do something for it
const LEAVES = 60, THIN = 45, STARVES = 15, FULL = 85, KEEPS = 25 // hours of want until it goes, its food when it begins to be thin, when it is in want and when it takes no more, and the trust with which it comes again
const FINDS = 20, ALONE = 8 * DAY // the food up to which one of his finds something by itself, and after so long a time with nothing from his paw that is not enough for it
const COMPANY = 70, WITH_TWO = 76, GROWN = 14 * DAY // as much as somebody he likes gives him, and no more. A young one is grown up after so long
const RETRY = HOUR / 3, REACH = 2.2
const FRIENDS = 45, TALKS = HOUR / 2 // with so much trust it answers his voice and goes along with him, and so long after one talk the next one counts
const mostBy = (trust: number) => 10 + 0.5 * trust // so much company one gives that belongs to nobody: more, the better they know each other
const HARSH = /\b(go|get|keep|stay) (away|off|out|back)\b|\b(leave|shoo|scram|stop)\b/i

const an = (t: string) => (/^[aeiou]/.test(t) ? 'an ' : 'a ') + t, big = (t: string) => t[0]!.toUpperCase() + t.slice(1), r2 = (v: number) => Math.round(v * 100) / 100
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z), pt = ([x, z]: Pt) => ({ x, z }), clamp = (v: number, a = 0, b = 100) => Math.min(b, Math.max(a, v))
const FISH = ['fish', 'cooked fish', 'dried fish'], GREEN = ['grass', 'herbs', 'leaves', 'fern'], GARDEN = ['carrots', 'fruit', 'berries', 'roots', 'pumpkins', 'beans']
/** What it eats of the field of "farm", by what it is. */
const FIELD_FOOD: Partial<Record<Kind, string[]>> = { cow: ['cabbage', 'grain', 'grain ears', 'dry grain ears', 'potato'], horse: ['cabbage', 'grain', 'grain ears', 'dry grain ears'], hen: ['grain', 'grain ears', 'dry grain ears', 'dry beans', 'cabbage'], pig: ['grain ears', 'dry grain ears'] }
/** What it eats of the stuff that he can have. */
const eats = (kind: Kind, what: string, is = ''): boolean => {
  const raw = what.replace(/^(cooked|dried) /, ''), egg = /\begg$/.test(is), milk = is === 'milk'
  if (FIELD_FOOD[kind]?.includes(is)) return true
  switch (kind) {
    case 'dog': case 'fox': return FISH.includes(what) || egg || milk || what === 'grubs' || (kind === 'dog' && (what.startsWith('cooked ') || ['roots', 'carrots', 'fruit'].includes(what)))
    case 'cat': return FISH.includes(what) || egg || milk || what === 'grubs'
    case 'pig': return !!stuff(what)?.food || GREEN.includes(what)
    case 'cow': case 'horse': return GREEN.includes(what) || GARDEN.includes(raw) || what === 'seeds'
    case 'hen': return ['seeds', 'grubs', 'nuts', 'beans', 'herbs', 'berries', 'fruit', 'tomatoes'].includes(raw)
    case 'hedgehog': return ['grubs', 'fruit', 'berries'].includes(raw) || egg
    case 'squirrel': return ['nuts', 'mushrooms', 'seeds', 'berries'].includes(raw)
    default: return ['seeds', 'nuts', 'beans', 'berries', 'fruit', 'grubs', 'roots', 'carrots'].includes(raw)
  }
}
/** The one word for its coat, when there are more of its kind. */
const tint = (b: Being) => COATS[b.kind][b.look]!.split(/ with | and shaggy/)[0]!
const WORDS: [RegExp, Kind][] = [[/^(dogs?|hounds?|pup|puppy|puppies)$/, 'dog'], [/^(cats?|kittens?|kitty)$/, 'cat'], [/^(hens?|chickens?|chicks?)$/, 'hen'], [/^(pigs?|piglets?|sow)$/, 'pig'], [/^(cows?|calf|calves|cattle)$/, 'cow'], [/^(horses?|foals?|mare|pony)$/, 'horse']]
const PART_OF = '(?:head|back|belly|ears?|chin|nose|neck|fur|side|tail|paws?|coat|face|cheeks?|flank|mane|body|feathers|ribs|eyes|udder|legs?|wounds?|spines)'
/** "The ground in front of the dog", "behind the dog's ear" and "the dog by the fire" are the dog. "A picture of a dog" and "the dog's bed" are not. */
const bare = (t: string) => {
  const o = t.toLowerCase().trim().replace(/[.!?]+$/, '').replace(/’/g, "'").replace(new RegExp(`^(?:the |its |behind |under |on )*${PART_OF} of `), '').replace(/^((down |right )?(on|onto|to) )?((the )?(ground|grass|earth|floor|spot|place|snow) )?((right |close |just )?(in front of|near|next to|close to|beside|towards?|to|for|with|at|on|onto|behind|under|around|round|over|by) )?/, '')
    .replace(new RegExp(`'s? (?:\\w+ )?${PART_OF}$`), '').replace(/(?<=\w) (who|that|which|near|by|beside|behind|under|in|on|at|next to|over there|outside|here|there)( .*)?$/, '')
  return o.replace(/^((the|a|an|my|that|this|your|our) )+/, '')
}
/** Words that can stand before the kind: "the thin brown dog". "A wooden horse" is none. */
const ADJECTIVES = new Set(('and little small big large young old stray wild tame thin hungry skinny lean starving fat shy scared frightened afraid lost lonely poor sad friendly good dear sweet sleeping tired cold wet shivering quiet calm gentle strange unknown other first second same new injured sick ill dirty soft warm fluffy ' + Object.values(COATS).flat().join(' ').replace(/[-]/g, ' ') + ' gray orange golden dark light striped spotted red-brown').split(' '))
const NO_PAW = /\b(paws?|hands?|fingers?|arms?|palm)\b/i, PLAYS = /\b(play\w*|fetch\w*|catch\w*|brings?|game|fun|chase it|run after|runs after|follow\w*)\b/i, HARMS = /\b(away|hurt\w*|hit|drive\w*|scare\w*|frighten\w*|kill\w*|off|leave|stop)\b/i
const GIVES_IT = /^(put|lay|place|leave|drop|set|spread|scatter|throw|toss|hold|press|use|lean|offer|show|slide|push)$/, KEEPS_IT = /\b(hang\w*|dry|dries|drying|keep\w*|stor(e|es|ed|ing)|not|never)\b|n't\b/i
/** His whole idea is that an animal gets this: "food for the dog", "feed the hungry dog", "hold it out to the dog on my open paw". */
const FOR_IT = /^(?:(?:(?:this is |here is |it is )?(?:some |a |the )?(?:small |little |good )?(?:food|treat|gift|meal|present) )?for|(?:to )?feed(?: (?:it|this|them) to)?|(?:to )?(?:give|offer|hold|throw) (?:it |this |them |some )?(?:out )?to) ((?:(?:the|my|a|this|that|hungry|small|little) )*[\p{L}-]+)(?: to eat)?(?: now)?(?: (?:on|from|with) my (?:open )?paws?)?[.!]?$/u
const GIVES = /^(throw|toss|push|use|press|hold|spread|put|lay|place|leave|drop|roll|show|slide|set)$/
const says = (text: string, word: string) => new RegExp(`(?<![\\p{L}])${word.replace(/[^\p{L}\p{N} -]/gu, '.')}(?![\\p{L}])`, 'iu').test(text)

/** What it gets from the world of the animals: his eyes, his ears and the clock. */
export type Eyes = {
  notice(kind: string, text: string, every: number, much: number, rare: boolean, event: string): boolean
  result(text: string, event: string): void
  near(x: number, z: number): string
  indoors(p: { x: number; z: number }): boolean
  /** The clock of the animals is set again. */
  arm(): void
  /** This old animal is with him now, and the old part of the world leaves it alone. */
  parks(kind: (typeof OLD_ONES)[number]): void
  /** The hedgehog that was with him was old and is gone. Another one lives here from now on. */
  another(): void
  /** He gives this food to an animal. what: in his words, or nothing when any will do. */
  gives(whom: string, what: string): string
  /** An animal that is not one of these: where it is, or what to say when he does not see it. undefined: it is no animal. */
  other(target: string): { name: string; at: Pt } | string | undefined
}

export class Pets implements Part {
  readonly name = 'pets' as const
  #l: Lends
  #file: string
  #f: PetsFile
  #eyes?: Eyes
  #shown?: { text: string; is: PetsShown }
  #due = 0
  constructor(l: Lends) { this.#l = l; this.#file = join(l.dir, 'pets.json'); this.#f = { v: 1, since: 0, next: {}, all: [], made: 0, dice: 0, ...loadPart<PetsFile>(this.#file) }; const f = this.#f; f.all = Array.isArray(f.all) ? f.all.filter(b => b && b.kind in LOOKS && Array.isArray(b.path) && b.path.length > 0) : []; f.next = f.next && typeof f.next === 'object' ? f.next : {} }
  /** From here on it can speak to the rest of his world. The old animals are joined at once, also while his time stands still, so nothing old is written over what is newer. */
  attach(eyes: Eyes): void { this.#eyes = eyes; this.#joinsOnce() }
  #joinsOnce(): void { if (!this.#joined) { this.#joined = true; this.#joins(this.#now) } }
  get file(): PetsFile { return this.#f }
  get #s(): State { return this.#l.body.state }
  get #now() { return this.#l.body.now() }
  #keep() { saveLater(this.#file, this.#f) }
  #changed(event?: string) { this.#keep(); this.#l.body.changed(event); this.#eyes?.arm() }
  #dice() { return chance(Math.abs(openedLand().seed % 1e6) + this.#f.dice++ * 17, 83) }
  #from(a: number, b: number) { return a + (b - a) * this.#dice() }

  // ---- who is there

  /** All that are in the land now. */
  get here(): Being[] { return this.#f.all.filter(b => b.left === undefined) }
  get his(): Being[] { return this.here.filter(b => b.his !== undefined) }
  /** Is this old animal with him? Then the old part of the world leaves it alone. */
  has(kind: string): boolean { return this.#f.all.some(b => b.kind === kind && isOld(b.kind) && b.left === undefined) }
  /** "Rask", "the dog", and "the white hen" when there are more. */
  called(b: Being): string { return b.name ?? this.#plain(b) }
  #plain(b: Being): string {
    const same = this.here.filter(o => o.kind === b.kind && o.met && !o.name), young = this.#size(b, this.#now) < 0.75 ? 'young ' : ''
    return `the ${young}${same.length > 1 && same.some(o => o.look !== b.look) ? `${tint(b)} ` : ''}${b.kind}`
  }
  /** Is this a word for a kind or for one of them? */
  kind(target: string): Kind | undefined {
    const t = bare(target), own = this.#f.all.find(b => b.name && (t === b.name.toLowerCase() || t === `${b.name.toLowerCase()} the ${b.kind}`))
    const all = t.split(' '), last = all.at(-1)!, word = WORDS.find(([r]) => r.test(last))?.[1] ?? this.his.find(b => b.kind === last)?.kind
    return own?.kind ?? (word && all.slice(0, -1).every(w => ADJECTIVES.has(w.replace(/,$/, ''))) ? word : undefined)
  }
  /** Those that he can mean with these words, the nearest first. */
  #meant(target: string): Being[] {
    const t = bare(target), kind = this.kind(target), s = this.#s, now = this.#now
    if (!kind) return []
    const named = this.here.filter(b => b.name && (t === b.name.toLowerCase() || t.startsWith(`${b.name.toLowerCase()} the `))), all = named.length ? named : this.here.filter(b => b.kind === kind), coat = all.filter(b => ` ${t}`.includes(` ${tint(b)} `))
    return (coat.length ? coat : all).sort((a, b) => far(beingAt(a, now, s), s) - far(beingAt(b, now, s), s))
  }
  #size(b: Being, now: number) { return b.span ? Math.min(1, 0.45 + (0.55 * Math.max(0, lived(this.#s, now) - b.born)) / GROWN) : 1 }
  #at(b: Being): BeingPose { return beingAt(b, this.#now, this.#s) }
  get #me() { return poseAt(this.#s, this.#now) }
  #awake() { const k = this.#s.activity.kind; return k !== 'sleep' && k !== 'toilet' }
  #inside(p: { x: number; z: number }) { return this.#eyes?.indoors(p) ?? false }
  /** Can he see this spot now? In the dark only what is near, or in the light of a fire. */
  #sees(p: { x: number; z: number }, reach: number): boolean {
    const s = this.#s, now = this.#now, me = this.#me
    if (!this.#awake() || (this.#inside(me) && !this.#inside(p))) return false
    return far(me, p) < (isLight(now, s) || s.fires.some(f => f.until > now && far(f, p) < 9) ? reach : Math.min(reach, 7))
  }

  // ---- time

  /** When the next one has something to do. */
  get due(): number { return this.#rests || !this.#f.since ? this.#due : this.here.reduce((t, b) => Math.min(t, b.job === 'carried' ? t : b.until), this.#due) }
  /** They do nothing before his first morning, after his death, and while his time stands still. */
  get #rests() { const s = this.#s; return !!s.died || !s.woke || !!s.waits }
  pulse(_: State, now: number): void { if (!this.#f.since && !this.#rests) this.#begins(now) }
  tick(now: number): void {
    const f = this.#f
    if (this.#rests || !f.since) { const c = this.#s.died && this.carried; if (c) { this.#down(c); this.#changed() } this.#due = now + HOUR / 4; return }
    if (f.at !== undefined && now - f.at > DAY / 2) this.held(now - f.at)
    f.at = now
    this.#joinsOnce()
    this.#arrivals(now)
    for (const b of this.here) {
      this.#wants(b, now)
      if (b.job === 'carried' ? this.#lets(b, now) : now >= b.until) {
        // A fault of one does not stop the others: it stands where it is, and thinks again later.
        if (!aside(`the ${b.kind}`, () => this.#plan(b, now))) { delete b.goal; b.until = now + HOUR }
        if (b.until <= now) b.until = now + HOUR / 4
      }
    }
    this.#due = now + (this.carried ? 15_000 : HOUR / 4)
    this.#keep()
  }

  #joined = false
  /** After a start. While the switch was off the old animals lived on by themselves: what the world knows of one is newer than what is here, and one that got old there does not come back. */
  #joins(now: number) {
    const w = this.#s.wild
    for (const b of this.here) {
      if (!isOld(b.kind)) continue
      const o = b.kind === 'hedgehog' ? w.hog : w.beasts?.all[b.kind], born = b.kind === 'hedgehog' ? w.beasts?.hog.born : w.beasts?.all[b.kind]?.born
      if (!o) continue
      if (born !== undefined && born > b.born + DAY) { this.#f.all = this.#f.all.filter(a => a !== b); continue }
      b.trust = o.trust; b.name = o.name ?? b.name
      this.#tellsOld(b); this.#eyes?.parks(b.kind)
    }
  }

  // ---- how they come

  #begins(now: number) {
    const f = this.#f, dog = this.#dice() < 0.5, [first, second] = dog ? ['dog', 'cat'] as const : ['cat', 'dog'] as const
    f.since = now
    f.next = { [first]: now + this.#from(...FIRST) * DAY, [second]: now + this.#from(...SECOND) * DAY, ...Object.fromEntries(Object.entries(COMES).map(([k, [a, b]]) => [k, now + this.#from(a, b) * DAY])) }
    this.#keep()
  }
  #arrivals(now: number) {
    const f = this.#f, s = this.#s, h = hourOf(now), l = lightHours(now, s)
    for (const b of f.all) if (b.left !== undefined && b.back !== undefined && now >= b.back && h > l.from + 1 && h < l.to - 2 && !isOld(b.kind)) this.#again(b, now)
    if (dayNumber(s.born, now) < 3 || h < l.from + 1 || h > l.to - 2 || rainAt(now, s) > 0.3) return
    for (const kind of NEWCOMERS) {
      const at = f.next[kind]
      if (at === undefined) { if (!f.all.some(b => b.kind === kind && !b.over && (b.left === undefined || b.back !== undefined))) f.next[kind] = now + this.#from(10, 20) * DAY; continue }
      if (now < at || (BIG.has(kind) || kind === 'hen') && yearAt(now, s).snow > 0.3) continue
      if (this.#comes(kind, now)) { delete f.next[kind]; this.#keep() } else f.next[kind] = now + HOUR
      return // one kind at a time
    }
    this.#litter(now)
  }
  /** Where it comes from: free ground out of his sight, with a way to him. He is the middle when he is outside, because a stray goes where somebody is. */
  #edge(kind: Kind, now: number): Pt | undefined {
    const s = this.#s, me = this.#me, home = pt(middleOf(s)), round = far(home, me) < 60 && (kind !== 'dog' && kind !== 'cat') ? home : me
    for (let i = 0; i < 6; i++) {
      const p = this.#spot(kind, round, 24, 32)
      if (!p || far(pt(p), me) < 20 || this.#sees(pt(p), SIGHT[kind])) continue
      const end = findPath(p, [me.x, me.z], this.#land).at(-1)!
      if (Math.hypot(end[0] - me.x, end[1] - me.z) < 1.5) return p
    }
    return undefined
  }
  #comes(kind: New, now: number): boolean {
    const p = this.#edge(kind, now)
    if (!p) return false
    const many = GROUP[kind] ?? 1, from = Math.floor(this.#dice() * LOOKS[kind])
    for (let i = 0; i < many; i++) {
      const at = i ? this.#spot(kind, pt(p), 0.6, 2.5) ?? p : p, small = (kind === 'dog' || kind === 'cat') && this.#dice() < 0.25
      this.#new(kind, at, now, { look: (from + i) % LOOKS[kind], age: small ? 5 * DAY : this.#from(0.12, 0.35) * YEARS[kind] * 48 * DAY })
    }
    this.#changed()
    return true
  }
  #new(kind: Kind, at: Pt, now: number, o: { look: number; age: number; trust?: number }): Being {
    const f = this.#f, trust = o.trust ?? { dog: 24, cat: 16, hen: 20, pig: 18, cow: 24, horse: 10 }[kind as New] ?? 20
    const b: Being = {
      id: `${kind}.${++f.made}`, kind, look: o.look, path: [at, [at[0] + 0.001, at[1]]], start: now, pace: WALKS[kind], then: 'look', until: now + this.#from(10, 40) * 1000, job: 'lair', home: at,
      nature: NATURES[Math.floor(this.#dice() * NATURES.length)]!, born: lived(this.#s, now) - o.age, span: YEARS[kind] * 48 * DAY * this.#from(0.8, 1.2),
      trust, gained: 0, day: 0, days: 0, good: 0, bad: 0, name: null, met: false, at: now, food: kind === 'dog' || kind === 'cat' ? 38 : 65, warm: 80, fear: 0, poor: 0, seen: now, ...(kind === 'hen' && { egg: now + this.#from(0.8, 2) * DAY }),
    }
    f.all = [...f.all, b]
    return b
  }
  /** One that had gone comes back, thinner, and wild again. It knows him. */
  #again(b: Being, now: number) {
    const p = this.#edge(b.kind, now)
    if (!p) { b.back = now + HOUR; return }
    delete b.left; delete b.back
    Object.assign(b, { path: [p, [p[0] + 0.001, p[1]]], start: now, home: p, job: 'lair', then: 'look', until: now + HOUR / 4, at: now, food: 30, warm: 70, fear: 0, poor: 0, seen: now - 2 * DAY })
    this.#changed()
  }
  /** Once in each spring two of a kind that live near him can have a young one. */
  #litter(now: number) {
    const s = this.#s, f = this.#f, year = Math.floor((lived(s, now) - s.born) / DAY / 48), day = ((lived(s, now) - s.born) / DAY) % 48
    if (f.young === year || day < 8 || day > 20) return
    f.young = year
    for (const kind of NEWCOMERS) {
      const all = this.here.filter(b => b.kind === kind), old = all.find(b => b.his && this.#size(b, now) >= 1 && b.food > 50 && b.job !== 'carried')
      if (!old || all.filter(b => this.#size(b, now) >= 1).length < 2 || all.length >= MOST_OF[kind] || this.#dice() < 0.4) continue
      const p = this.#at(old), b = this.#new(kind, [r2(p.x), r2(p.z)], now, { look: Math.floor(this.#dice() * LOOKS[kind]), age: 0, trust: 45 })
      b.born = lived(s, now); b.met = false; b.days = DAYS
    }
    this.#keep()
  }

  // ---- what each one depends on

  /** Food, warmth and fear since the last look, and how long it had too little of it. */
  #wants(b: Being, now: number) {
    const gone = now - b.at
    if (gone < HOUR / 12) return
    b.at = now
    const h = Math.min(6 * HOUR, gone) / HOUR, s = this.#s, p = this.#at(b), snow = yearAt(now, s).snow > 0.3, inHome = homeAt(s.built, p.x, p.z), dry = this.#inside(p) || (!!inHome && roofed(inHome)), fire = s.fires.some(f => f.until > now && far(f, p) < 3.5)
    const finds = GRAZES.has(b.kind) && !snow && !this.#l.body.grown?.by('farm', f => f.bare(p)) // grass, seeds and worms are everywhere as long as no snow lies, but not for long behind a fence
    const little = b.his === undefined ? 40 : FINDS, alone = b.his !== undefined && b.food < THIN && now - Math.max(b.his, b.ate ?? 0) > ALONE
    if (finds && b.food < 75) b.food = Math.min(75, b.food + 3 * h)
    else if (!snow && b.food < little) b.food = Math.min(little, b.food + h) // a little it finds by itself: one of his stays thin on it, but it does not starve
    else b.food = Math.max(b.his === undefined ? 20 : 4, b.food - USES[b.kind] * (b.his === undefined || snow ? 1 : 0.65) * h)
    const degrees = degreesAt(now, s) - (rainAt(now, s) > 0.2 && !dry ? 6 : 0) + (dry ? 5 : 0), to = fire ? 100 : degrees < FEELS_COLD[b.kind] - (this.#size(b, now) < 0.75 ? -4 : 0) ? 10 : 85
    b.warm += clamp(to - b.warm, -10 * h, 25 * h)
    b.fear = clamp(b.fear - 14 * h + (wind(now, s) > 0.8 && !dry ? 24 * Math.min(1, h) : 0))
    const apart = far(p, this.#me) > 40 && now - b.seen > 2 * DAY
    b.poor = clamp(b.poor + h * (b.his === undefined ? -1 : b.food < STARVES || b.warm < 20 || apart || alone ? 1 : -1.5), 0, 200)
  }
  /** So much of its want shows. */
  #thin(b: Being) { return clamp((THIN - b.food) / THIN, 0, 1) }

  // ---- ways

  get #land() { return walkable(this.#s.built) }
  /** Free ground round a point. A small one that trusts him also goes into his home, a large one never. */
  #spot(kind: Kind, round: { x: number; z: number }, near: number, wide: number, inHome = false, side?: number): Pt | undefined {
    const g = this.#land, s = this.#s, body = BIG.has(kind) ? 0.55 : 0
    for (let i = 0; i < 16; i++) {
      const a = side === undefined ? this.#dice() * 6.283 : side + (this.#dice() - 0.5) * (0.8 + i * 0.4), r = this.#from(near, wide), p: Pt = [r2(round.x + Math.sin(a) * r), r2(round.z + Math.cos(a) * r)]
      if (g.blocked(...p) || height(...p) < 0 || waterNear(...p, 0.3) || (body && [[body, 0], [-body, 0], [0, body], [0, -body]].some(([x, z]) => g.blocked(p[0] + x!, p[1] + z!)))) continue
      if (!inHome && homeAt(s.built, ...p, 0.4)) continue
      if (s.fires.some(f => f.until > this.#now && far(f, pt(p)) < 0.9) || s.built.some(b => !b.held && far(b, pt(p)) < 0.4)) continue
      return p
    }
    return undefined
  }
  /** Over the ground, round water and walls, and through a door when there is one. false: there is no way. */
  #go(b: Being, to: Pt, then: Rests, stay: number, job: Job, fast = false, look?: { x: number; z: number }): boolean {
    const p = this.#at(b), from: Pt = [r2(p.x), r2(p.z)], path = b.kind === 'magpie' ? [from, to] : findPath(from, to, this.#land).map(([x, z]): Pt => [r2(x), r2(z)]), end = path.at(-1)!
    if (Math.hypot(end[0] - to[0], end[1] - to[1]) > 0.6) return false
    if (path.length < 2) path.push([end[0] + 0.001, end[1]])
    this.#moves(b, path, this.#now, fast, then, job, look)
    b.until = Math.ceil(arrives(b)) + stay
    this.#changed()
    return true
  }
  #moves(b: Being, path: Pt[], start: number, fast: boolean, then: Rests, job: Job, look?: { x: number; z: number }) {
    const end = path.at(-1)!, slow = (1 - 0.35 * greyOf(b, this.#s, this.#now)) * (this.#size(b, this.#now) < 0.75 ? 0.85 : 1)
    delete b.up; delete b.turn
    Object.assign(b, { path, start, pace: r2((fast ? RUNS_ : WALKS)[b.kind] * slow), then, job, ...(b.kind === 'magpie' && { up: true as const }), ...(look && { turn: r2(Math.atan2(look.x - end[0], look.z - end[1])) }) })
  }
  #stand(b: Being, then: Rests, stay: number, job: Job, look?: { x: number; z: number }) {
    const p = this.#at(b), turn = look && far(look, p) > 0.05 ? Math.atan2(look.x - p.x, look.z - p.z) : p.heading, now = this.#now
    delete b.up
    Object.assign(b, { path: [[r2(p.x), r2(p.z)], [r2(p.x) + 0.001, r2(p.z)]], start: now, pace: WALKS[b.kind], then, turn: r2(turn), job, until: now + stay })
    this.#changed()
  }

  // ---- what each one does next

  #plan(b: Being, now: number) {
    if (b.job === 'food' && this.#eatsIt(b, now)) return
    if (b.job === 'goes') return this.#gone(b, now)
    if (b.his !== undefined) return this.#withHim(b, now)
    const s = this.#s, me = this.#me, at = this.#at(b), night = this.#night(now), low = b.nature === 'shy' ? 1.3 : b.nature === 'bold' ? 0.8 : 1
    if (lived(s, now) - b.born > b.span) return this.#dies(b, now)
    if (night || rainAt(now, s) > 0.4) { if (far(at, pt(b.home)) < 2 || !this.#go(b, b.home, 'sleep', HOUR, 'lair')) this.#stand(b, 'sleep', HOUR, 'lair'); return }
    this.#lays(b, now)
    // Its place comes along when he lives somewhere else. Nobody sees how.
    if (far(pt(b.home), me) > 70 && far(at, me) > 45 && this.#awake()) { const p = this.#edge(b.kind, now); if (p) { b.home = p; b.path = [p, [p[0] + 0.001, p[1]]]; b.start = now; b.until = now + HOUR / 4; b.job = 'lair'; b.then = 'look'; delete b.up; this.#changed(); return } }
    const first = b.kind === 'hen' ? this.here.find(o => o.kind === 'hen' && o.his === undefined) : undefined
    if (first && first !== b) { // hens stay together: where the first one goes, the others go
      const round = pt(first.path.at(-1)!), to = this.#spot(b.kind, round, 0.7, 2.8)
      if (to && this.#go(b, to, 'eat', this.#from(0.1, 0.3) * HOUR, first.job === 'visit' ? 'visit' : 'roam')) return
    }
    const comes = b.trust >= CHOOSES[b.kind] ? 0.85 : b.kind === 'dog' || b.kind === 'cat' ? 0.55 : 0.3
    if (this.#awake() && far(me, pt(b.home)) < 60 && !this.#inside(me) && s.activity.kind !== 'walk' && this.#dice() < comes) {
      const gap = Math.max(GAP[b.kind] + 0.6, (11 - 0.15 * b.trust) * low), to = this.#spot(b.kind, me, gap, gap + 2, false, Math.atan2(at.x - me.x, at.z - me.z))
      if (to && this.#go(b, to, b.kind === 'dog' || b.kind === 'cat' ? 'sit' : GRAZES.has(b.kind) ? 'eat' : 'look', this.#from(0.25, 0.7) * HOUR, 'visit', false, me)) return
    }
    const to = this.#spot(b.kind, pt(b.home), 1, 8)
    if (!to || !this.#go(b, to, GRAZES.has(b.kind) ? 'eat' : this.#dice() < 0.4 ? 'lie' : 'look', this.#from(0.2, 0.6) * HOUR, 'roam')) this.#stand(b, 'look', RETRY, 'roam')
  }
  #night(now: number) { const l = lightHours(now, this.#s), h = hourOf(now); return h < l.from || h > l.to }
  /** One that has chosen him. */
  #withHim(b: Being, now: number) {
    const s = this.#s, me = this.#me, at = this.#at(b), asleep = s.activity.kind === 'sleep', small = !BIG.has(b.kind), d = far(at, me), mid = pt(middleOf(s)), base = far(mid, me) < 45 || GRAZES.has(b.kind) || b.kind === 'cat' ? mid : me
    if (lived(s, now) - b.born > b.span) return this.#dies(b, now)
    if ((b.poor > LEAVES || b.trust < 25) && !this.#sees(at, 12)) return this.#leaves(b, now)
    this.#lays(b, now)
    b.home = [r2(base.x), r2(base.z)]
    const cool = b.poor > LEAVES / 2 ? 4 : 0 // it keeps further away from him before it goes
    if (asleep || this.#night(now)) {
      const by = asleep ? me : base, pen = GRAZES.has(b.kind) ? this.#l.body.grown?.by('farm', f => f.penFor(at)) : undefined
      if (pen && this.#night(now)) return this.#settles(b, pen, 0.1, 1.1, HOUR)
      if (!small) return this.#settles(b, by, 3.5, 6, HOUR)
      const fire = s.fires.filter(f => f.until > now + HOUR / 2 && far(f, by) < 6).sort((a, c) => far(a, by) - far(c, by))[0]
      if (cool || d > 60) return this.#settles(b, by, 3 + cool, 6 + cool, HOUR)
      if (fire && !this.#inside(by) && this.#dice() < 0.5) return this.#settles(b, fire, 1.1, 1.7, HOUR)
      return this.#settles(b, by, GAP[b.kind] * 0.75, GAP[b.kind] + 0.5, HOUR)
    }
    // Food that lies there for anybody it takes when it is hungry.
    const food = b.food < 60 ? s.items.find(i => i.id.startsWith('fruit') && i.id !== s.holding && !i.on && far(i, at) < 9 && this.#eats(b, i.what ?? 'fruit')) : undefined
    if (food && this.#toFood(b, food)) return
    if (d > 45 && b.kind !== 'dog') { // it waits where his home is
      if (far(at, base) > 7) { const to = this.#spot(b.kind, base, 1.5, 5); if (to && this.#go(b, to, small ? 'sit' : 'stand', 0.7 * HOUR, 'waits', false, me)) return }
      if (GRAZES.has(b.kind)) { const to = this.#spot(b.kind, base, 2, 9); if (to && this.#go(b, to, 'eat', this.#from(0.3, 0.8) * HOUR, 'graze')) return }
      return this.#stand(b, small ? 'sit' : 'stand', 0.8 * HOUR, 'waits', me)
    }
    const luck = this.#dice(), rain = rainAt(now, s) > 0.2, fire = s.fires.find(f => f.until > now && far(f, me) < 12)
    if ((rain || b.warm < 50) && fire && small) return this.#settles(b, fire, 1.1, 1.8, 0.4 * HOUR, 'lie')
    if (GRAZES.has(b.kind) && luck < 0.6) { const to = this.#spot(b.kind, d > 15 ? base : at, 1.5, 6); if (to && far(pt(to), base) < 16 && this.#go(b, to, 'eat', this.#from(0.2, 0.6) * HOUR, 'graze')) return }
    if (s.activity.kind === 'walk') return this.#stand(b, 'look', HOUR / 6, 'waits', me)
    if (luck < 0.75 || d > 14 || b.food < 30) return this.#settles(b, me, GAP[b.kind] + cool, GAP[b.kind] + 1 + cool, this.#from(0.25, 0.7) * HOUR, b.food < 30 ? 'look' : small ? (this.#dice() < 0.5 ? 'sit' : 'lie') : 'stand')
    const to = this.#spot(b.kind, me, 3, 8)
    if (!to || !this.#go(b, to, 'look', this.#from(0.1, 0.3) * HOUR, 'by him')) this.#stand(b, 'look', RETRY, 'by him', me)
  }
  /** It lies down or sits near a point, and stays there when it is there already. */
  #settles(b: Being, by: { x: number; z: number }, near: number, wide: number, stay: number, then: Rests = 'sleep') {
    const at = this.#at(b), d = far(at, by), job: Job = then === 'sleep' ? 'sleep' : 'by him', look = then === 'sleep' ? undefined : by
    if (d >= Math.min(near, 0.6) && d <= wide + 0.4 && at.does !== 'walk' && at.does !== 'run') { if (b.then === then && b.job === job) { b.until = this.#now + stay; return } return this.#stand(b, then, stay, job, look) }
    const to = this.#spot(b.kind, by, near, wide, !BIG.has(b.kind) && b.kind !== 'magpie')
    if (!to || !this.#go(b, to, then, stay, job, d > 12, look)) this.#stand(b, then === 'sleep' ? 'sleep' : 'look', RETRY, job, look)
  }

  // ---- he walks

  /** Called at the start of each walk of his. */
  walks(): void {
    const s = this.#s, a = s.activity, now = this.#now
    if (a.kind !== 'walk' || a.about || a.trip || a.path.length < 2) return
    for (const b of this.here) {
      if (b.job === 'carried' || b.job === 'goes' || b.job === 'ridden' || b.kind === 'magpie') continue
      if (b.his !== undefined) aside(`the ${b.kind}`, () => this.#follows(b, a, now))
      else if (b.kind === 'dog' && b.met && b.trust >= FRIENDS && b.fear < 30 && b.job === 'visit' && far(pt(a.path.at(-1)!), pt(b.home)) < 60 && this.#dice() < 0.7) aside(`the ${b.kind}`, () => this.#follows(b, a, now)) // a friend goes along, also before it is his
      else this.#gives(b, a, now)
    }
  }
  /** It goes the same way behind him, and stops a little before him, so it never stands where he steps. */
  #follows(b: Being, a: Extract<State['activity'], { kind: 'walk' }>, now: number) {
    const p = this.#at(b), at = pt(a.path.at(-1)!), long = pathLength(a.path), home = pt(b.home), me = pt(a.path[0]!)
    if (a.relief || long < 2.5 || far(p, at) < 4 || far(p, me) > 30 || b.poor > LEAVES / 2 || (b.food < 12 && this.#dice() < 0.5)) return
    if (b.kind !== 'dog' && (far(at, home) > (b.kind === 'cat' || b.kind === 'pig' ? 35 : 14) || (b.kind === 'cat' && this.#night(now)) || this.#dice() < (b.kind === 'cat' ? 0.45 : BIG.has(b.kind) ? 0.7 : 0.6))) return
    // Where it comes to his way: the point of it that is nearest to it.
    let i = 0
    for (let k = 1; k < a.path.length; k++) if (far(pt(a.path[k]!), p) < far(pt(a.path[i]!), p)) i = k
    const own = findPath([p.x, p.z], a.path[i]!, this.#land), join = own.at(-1)!
    if (far(pt(join), pt(a.path[i]!)) > 0.6) return
    const all = [...own, ...a.path.slice(i + 1)], gap = GAP[b.kind], whole = pathLength(all) - gap, path: Pt[] = [all[0]!]
    if (whole < 1) return
    for (let k = 1, left = whole; k < all.length && left > 0; k++) { const [c, d] = [all[k - 1]!, all[k]!], m = Math.hypot(d[0] - c[0], d[1] - c[1]); path.push(m <= left ? d : [c[0] + ((d[0] - c[0]) * left) / m, c[1] + ((d[1] - c[1]) * left) / m]); left -= m }
    this.#moves(b, path.map(([x, z]): Pt => [r2(x), r2(z)]), now + 900, false, b.kind === 'dog' ? 'look' : 'sit', 'follow')
    b.pace = r2(Math.min(RUNS_[b.kind], Math.max(WALKS[b.kind] * 0.6, whole / Math.max(1, (walkEnd(a) - now) / 1000))))
    b.until = Math.ceil(arrives(b)) + this.#from(0.1, 0.25) * HOUR
    this.#keep()
  }
  /** One that does not know him goes out of his way. */
  #gives(b: Being, a: Extract<State['activity'], { kind: 'walk' }>, now: number) {
    const s = this.#s, p = this.#at(b), reach = SHY[b.kind] * Math.max(0, 1 - b.trust / 60) * (a.soft ? 0.5 : 1) * (b.nature === 'shy' ? 1.2 : 1)
    if (reach < 0.4 || p.does === 'walk' || p.does === 'run' || far(p, this.#me) > 40) return
    for (let t = now; t <= Math.min(walkEnd(a) + 200, now + 60_000); t += 400) {
      const him = poseAt(s, t)
      if (far(him, p) >= reach) continue
      const to = this.#spot(b.kind, p, 4, 7, false, Math.atan2(p.x - him.x, p.z - him.z))
      if (!to || !this.#go(b, to, 'look', HOUR / 4, 'flees', !a.soft, him)) return
      const by = Math.max(0, t - now - 300); b.start += by; b.until += by
      if (!a.soft && b.trust > 10) this.#trusts(b, -0.5)
      if (a.to === this.called(b) && b.met && this.#sees(p, SIGHT[b.kind])) this.#eyes?.result(`${big(this.called(b))} does not let you come near. It goes some steps away and looks at you.`, `Saw ${this.#plain(b)} go away`)
      return
    }
  }

  // ---- how he is to them

  #trusts(b: Being, much: number) {
    const day = dayOf(this.#now)
    if (b.day !== day) Object.assign(b, { day, gained: 0 })
    const add = much > 0 ? Math.min(much * (b.nature === 'shy' ? 0.8 : 1), A_DAY - b.gained) : much
    if (add > 0) b.gained += add
    b.trust = clamp(b.trust + add)
    if (isOld(b.kind)) this.#tellsOld(b)
  }
  /** To be near each other. It is what he is lonely without, day and night. Together they give no more than somebody he likes, so a voice and his work still count. */
  closeness(hours: number): void {
    const s = this.#s, now = this.#now, me = this.#me, body = s.body, inside = this.#inside(me)
    if (this.#rests) return
    let close = 0, small = 0
    for (const b of this.here) {
      const p = this.#at(b), d = far(p, me)
      if (d > (b.his === undefined ? 10 : 8) || (inside && !this.#inside(p))) continue
      if (b.his !== undefined) { close++; this.#meets(b, now); this.#trusts(b, (b.food < STARVES || b.warm < 20 ? -0.5 : 2) * hours) } else if (b.met && this.#awake() && s.activity.kind !== 'walk') { small = Math.max(small, b.trust); if (b.trust < NEAR) this.#trusts(b, 5 * hours); b.seen = now }
      const today = dayOf(now)
      if (b.met && this.#awake() && b.trust > 30 && b.on !== today) { b.on = today; b.days++ }
      if (b.his === undefined && b.met && this.#mayChoose(b, d) && this.#dice() < 1.2 * hours) this.#chooses(b, now)
    }
    this.#olds(hours, now)
    const most = close > 1 ? WITH_TWO : COMPANY
    if (close && body.company < most) body.company = Math.min(most, body.company + 0.45 * hours * (most - body.company))
    else if (small >= 20 && body.company < mostBy(small)) body.company = Math.min(mostBy(small), body.company + (10 * hours * small) / 100)
  }
  #mayChoose(b: Being, d: number) { const s = this.#s; return b.trust >= CHOOSES[b.kind] && b.days >= DAYS && b.fear < 30 && d < 5 && this.#awake() && s.activity.kind !== 'walk' && this.his.length < MOST_HIS + (b.kind === 'hen' ? 2 : 0) }
  /** They are together again after some hours. */
  #meets(b: Being, now: number) {
    const apart = now - b.seen
    b.seen = now
    if (apart < 3 * HOUR || !this.#awake()) return
    const name = big(this.called(b)), me = this.#me, at = this.#at(b), beside = far(at, me) < GAP[b.kind] + 1
    const text = at.does === 'sleep' ? `${name} opens its eyes, looks at you and closes them again.` : b.kind === 'cat' && beside ? `${name} rubs its head on your leg.` : beside ? `${name} looks up at you${b.kind === 'dog' ? ', and its tail goes from side to side' : ''}.` : `${name} ${b.kind === 'dog' ? 'comes to you, and its tail goes from side to side' : 'lifts its head and comes to you'}.`
    if (this.#eyes?.notice(`pet meets ${b.id}`, text, DAY, 14, true, `Saw that ${this.#plain(b)} came to meet him`) && b.job !== 'sleep') this.#settles(b, me, GAP[b.kind], GAP[b.kind] + 0.8, HOUR / 4, 'look')
  }
  /** It has chosen him. He did nothing for it in this moment. */
  #chooses(b: Being, now: number) {
    const name = big(this.called(b)), me = this.#me, who = this.#plain(b)
    Object.assign(b, { his: now, poor: 0, seen: now, food: Math.max(b.food, 45) })
    this.#settles(b, me, GAP[b.kind] * 0.75, GAP[b.kind] + 0.3, 0.6 * HOUR, BIG.has(b.kind) ? 'stand' : b.kind === 'hen' || b.kind === 'magpie' ? 'sit' : 'lie')
    this.#eyes?.result(BIG.has(b.kind) ? `${name} comes to you, puts its nose ${b.kind === 'pig' ? 'against your leg' : 'on your shoulder'} and stays there. When you take a step, it takes a step too.` : `${name} comes to you and ${b.kind === 'hen' || b.kind === 'magpie' ? 'sits' : 'lies'} down at your feet. When you move, it looks up, and it does not go away.`, `Saw that ${who} stays beside him`)
    this.#l.body.enjoy(`pet ${b.id}`, 35)
  }
  /** The old animals of his land: one that trusts him deeply can choose him too. It keeps its name, its age and what it knows of him. */
  #olds(hours: number, now: number) {
    const s = this.#s, w = s.wild, me = this.#me
    if (this.his.length >= MOST_HIS || !this.#awake() || s.activity.kind === 'walk') return
    for (const kind of OLD_ONES) {
      if (this.has(kind)) continue
      const hog = kind === 'hedgehog', o = hog ? w.hog : w.beasts?.all[kind], pose = hog ? hogAt(w.hog, now, s.built) : o && 'den' in o ? beastAt(o, now, s.built) : undefined
      if (!o || !pose || o.trust < CHOOSES[kind] || pose.does === 'den' || pose.does === 'away' || pose.does === 'fly' || ('mouth' in o && o.mouth) || !o.met || far(pose, me) > (kind === 'fox' ? 6 : 4) || this.#dice() > 0.8 * hours) continue
      const life = hog ? w.beasts?.hog : w.beasts?.all[kind], old = this.#f.all.find(b => b.kind === kind)
      this.#f.all = this.#f.all.filter(b => b !== old)
      const b = this.#new(kind, [r2(pose.x), r2(pose.z)], now, { look: 0, age: 0, trust: o.trust })
      Object.assign(b, { name: o.name, met: true, days: DAYS, food: 60, ...(life && { born: life.born, span: life.span }), ...('nature' in o && { nature: o.nature }) })
      this.#eyes?.parks(kind)
      this.#chooses(b, now)
      return
    }
  }
  /** What the old part of the world keeps of an old animal that is with him: its name and its trust are always there, so a way back loses nothing. */
  #tellsOld(b: Being) {
    const w = this.#s.wild, o = b.kind === 'hedgehog' ? w.hog : w.beasts?.all[b.kind as (typeof WALKERS)[number]]
    if (!isOld(b.kind) || !o) return
    o.trust = b.trust; o.name = b.name; o.met = true
    if (b.over) { if (b.kind !== 'hedgehog') (o as { born: number }).born = b.born } // the old rules send a young one in its place
  }

  // ---- how it ends

  #leaves(b: Being, now: number) {
    const at = this.#at(b), away = this.#spot(b.kind, at, 18, 28, false, Math.atan2(at.x - this.#me.x, at.z - this.#me.z))
    if (away && this.#go(b, away, 'stand', 1000, 'goes')) return
    if (this.#l.body.grown?.by('farm', f => f.penned(at))) return this.#stand(b, 'look', RETRY, 'waits') // behind a closed fence it cannot go
    this.#gone(b, now)
  }
  #gone(b: Being, now: number) {
    b.left = now; delete b.his; delete b.goal
    b.trust = r2(Math.min(NEAR - 5, b.trust * 0.8)) // it knows him, but he must do something for it before it chooses him once more. So it does not come and go for ever
    if (b.trust > KEEPS && !isOld(b.kind)) b.back = now + this.#from(2, 5) * DAY
    this.#tellsOld(b)
    if (isOld(b.kind)) this.#f.all = this.#f.all.filter(o => o !== b) // it lives on where it lived before
    this.#changed()
  }
  /** It was old. It goes away for that, as animals do, and nobody sees it. */
  #dies(b: Being, now: number) {
    if (this.#sees(this.#at(b), SIGHT[b.kind])) { this.#stand(b, 'lie', HOUR, 'lair'); return }
    b.over = true; b.left = now; delete b.back
    this.#tellsOld(b)
    if (b.kind === 'hedgehog') this.#eyes?.another()
    this.#changed()
  }

  // ---- food, eggs and milk

  #is(what: string) { return (stuff(what) as Kind_ | undefined)?.is ?? '' }
  #eats(b: Being, what: string) { return eats(b.kind, what, this.#is(what)) }
  #feeds(b: Being, what: string, laid = this.#now) {
    b.food = clamp(b.food + Math.max(12, (stuff(what)?.food ?? 0) * FEEDS[b.kind])); b.poor = Math.max(0, b.poor - 12); b.good++; b.ate = this.#now; this.#had(b, what, laid)
    this.#trusts(b, 10)
  }
  #had(b: Being, what: string, laid: number) { if (grows('between')) b.had = { what, laid, at: this.#now } }
  #full(b: Being) { return `${big(this.called(b))} smells at your paws and turns its head away. Its belly is round.` }
  #toFood(b: Being, i: Item): boolean {
    const at = this.#at(b), a = Math.atan2(at.x - i.x, at.z - i.z), gap = Math.min(0.3, far(at, i)), to: Pt = [r2(i.x + Math.sin(a) * gap), r2(i.z + Math.cos(a) * gap)]
    b.goal = i.id
    return this.#go(b, this.#land.blocked(...to) ? [r2(i.x), r2(i.z)] : to, 'eat', 9000, 'food', false, i)
  }
  /** It is at the food. false: the food is not there any more. */
  #eatsIt(b: Being, now: number): boolean {
    const s = this.#s, at = this.#at(b), i = s.items.find(o => o.id === b.goal && o.id !== s.holding && !o.on && far(o, at) < 1.3)
    delete b.goal
    if (!i) return false
    const what = i.what ?? 'fruit', name = big(this.called(b)), seen = this.#sees(at, SIGHT[b.kind])
    s.items = s.items.filter(o => o !== i)
    this.#feeds(b, what, i.came ?? 0)
    this.#stand(b, 'look', HOUR / 6, b.his ? 'by him' : 'visit', this.#me)
    if (seen) { b.seen = now; this.#eyes?.result(b.kind === 'hen' ? `${name} picks the ${i.name} to pieces and swallows them one by one.` : `${name} eats the ${i.name}${b.food < 60 ? ', smells at the empty spot and looks at you.' : ' and licks its mouth.'}`, `Saw ${this.#plain(b)} eat the food`) }
    return true
  }
  /** What he gives it. undefined: he means none of these. */
  offer(target: string, piece: (what?: string) => Item | null, named = false): string | undefined {
    const [b] = this.#meant(target), s = this.#s
    if (!b) return this.kind(target) ? this.missing(target) : undefined
    const at = this.#at(b), d = far(at, s), name = big(this.called(b))
    if (!this.#sees(at, SIGHT[b.kind])) return this.missing(target)
    if (d > 9) return `${name} is too far away.`
    if (b.food > FULL && b.trust > 30) return this.#full(b) // nothing of his food is lost
    const i = piece(named ? undefined : this.#suits(b))
    if (!i) return 'You have no food, and there is none within reach.'
    if (s.holding === i.id) s.holding = null
    const a = Math.atan2(at.x - s.x, at.z - s.z), l = Math.min(0.9, d / 2)
    Object.assign(i, { x: s.x + Math.sin(a) * l, z: s.z + Math.cos(a) * l, came: this.#now })
    this.#l.body.changed(`Put food on the grass for ${this.#plain(b)}`)
    if (b.job === 'carried') this.#down(b)
    if (!this.#eats(b, i.what ?? 'fruit')) { if (d < 3) this.#stand(b, 'look', HOUR / 12, b.his ? 'by him' : 'visit', i); return d < 3 ? `You put the food on the grass. ${name} smells at the ${i.name} and turns its head away.` : `You put the food on the grass. ${name} looks at the ${i.name} and does not come for it.` }
    this.#toFood(b, i)
    if (b.trust < 20 && b.nature === 'shy') b.start += 20_000, b.until += 20_000 // it waits, and then it comes
    return `You put the food on the grass. ${name} looks at it.`
  }
  /** Of the food that he has here, the first that this one eats. He gives a dog his fish and not his herbs. undefined: he has none, or he holds it in his paw. */
  #suits(b: Being): string | undefined {
    const s = this.#s, held = s.items.find(i => i.id === s.holding && i.id.startsWith('fruit'))
    if (held && this.#eats(b, held.what ?? 'fruit')) return
    const k = [s.carry, ...s.heaps.filter(h => far(h, s) < 1.5).map(h => h.has)].flatMap(g => Object.keys(g)).find(k => !!stuff(k)?.food && this.#eats(b, k))
    return k && (k.startsWith('~') ? stuff(k).one : k)
  }
  #lays(b: Being, now: number) {
    const s = this.#s, h = hourOf(now)
    if (b.kind !== 'hen' || now < (b.egg ?? 0) || h < 6 || h > 13 || b.food < 35 || yearAt(now, s).snow > 0.3 || this.#size(b, now) < 0.9) return
    const egg = this.#l.body.grown?.matters?.kindOf(EGG, now), p = this.#at(b)
    b.egg = now + this.#from(1.1, 2.2) * DAY
    if (!egg || s.heaps.filter(o => o.has[egg]).length >= 3 || homeAt(s.built, p.x, p.z)) return
    s.heaps = [...s.heaps, { id: `h${++s.made}`, x: r2(p.x), z: r2(p.z), has: { [egg]: { n: 1, old: 0, wet: 0 } } }]
    this.#changed()
  }
  /** So much of it is in his paws or beside him, and takes it from there. */
  #take(what: string, n: number): boolean {
    const s = this.#s, less = (g: State['carry']) => { const { [what]: b, ...rest } = g; return b!.n > n ? { ...g, [what]: { ...b!, n: b!.n - n } } : rest }
    if ((s.carry[what]?.n ?? 0) >= n) { s.carry = less(s.carry); return true }
    const h = s.heaps.find(h => (h.has[what]?.n ?? 0) >= n && far(h, s) < 1.5)
    if (!h) return false
    s.heaps = s.heaps.map(o => (o === h ? { ...h, has: less(h.has) } : o)).filter(o => Object.keys(o.has).length)
    return true
  }
  #milks(b: Being): string {
    const s = this.#s, now = this.#now, name = big(this.called(b)), at = this.#at(b)
    if (far(at, s) > REACH) return `${name} is too far away.`
    if (this.#size(b, now) < 0.9) return `${name} is young, and there is no milk in it.`
    if (b.trust < 45) { this.#backs(b); return `${name} takes a step away from your paws.` }
    if (now - (b.milk ?? 0) < 0.7 * DAY || b.food < 35) return b.food < 35 ? `No milk comes. ${name} is thin.` : 'No milk comes. It is not long ago that you took it.'
    this.#l.body.face([at.x, at.z]); this.#stand(b, 'stand', HOUR / 6, 'by him')
    const pot = (s.carry.pot?.n ?? 0) > 0 || s.heaps.some(h => h.has.pot && far(h, s) < 1.5), milk = this.#l.body.grown?.matters?.kindOf(MILK, now)
    if (!pot || !milk) return 'A little warm milk runs over your paw and into the grass. You have nothing here that holds it.'
    if (s.carry[milk]) return 'The pot is still full of milk.'
    b.milk = now; b.seen = now; this.#trusts(b, 3)
    this.#l.body.start({ kind: 'try', act: 'press', start: now, until: now + HOUR / 5, then: { event: 'Milked the cow', good: { [milk]: 4 } } })
    return `Warm white milk runs into the pot, with foam on it. ${name} stands still.`
  }

  // ---- his paws and his voice

  /** Words that no other part of the world takes: he strokes one, milks one, gives grass to one, or cooks an egg. */
  attempt(t: Try): string | undefined {
    const act = t.action.toLowerCase().trim(), [word = '', ...rest] = act.split(/\s+/), all = [t.on, ...t.things, rest.join(' '), t.idea].filter((o): o is string => !!o), s = this.#s, now = this.#now
    if (/^(cook|burn|fry|roast|boil|bake)$/.test(word)) { // an egg over the fire
      const egg = t.things.map(o => parse(o)?.what).find(k => k && this.#is(k) === EGG.is), hot = egg && this.#l.body.grown?.matters?.kindOf(HOT, now)
      if (!egg || !hot || t.things.length > 1 || !s.fires.some(f => f.until > now && far(f, s) < 2)) return
      const n = Math.max(1, Math.min(5, parse(t.things[0]!)?.n || 1, s.carry[egg]?.n ?? s.heaps.find(h => h.has[egg] && far(h, s) < 1.5)?.has[egg]?.n ?? 0))
      if (!this.#take(egg, n)) return
      this.#l.body.start({ kind: 'try', act: 'cook', start: now, until: now + HOUR / 4, then: { event: 'Cooked an egg', good: { [hot]: n } } })
      return `The shell gets hot and dark, and there is a small crack in it. ${n > 1 ? 'They are' : 'It is'} firm inside.`
    }
    const names = [t.on, ...t.things, rest.join(' ')].filter((o): o is string => !!o), it = names.find(o => this.kind(o)), foods = t.things.map(o => parse(o)?.what).filter((k): k is string => !!k && !!stuff(k).food), stuffs = t.things.filter(o => !this.kind(o) && !NO_PAW.test(o) && parse(o)), idea = t.idea ?? ''
    if (it !== undefined && foods.length && GIVES.test(word)) return this.#serves(bare(it), { what: foods[0]!, n: Math.max(0, ...t.things.map(o => parse(o)).filter(o => o?.what === foods[0]).map(o => o!.n)) }) // to throw a fish to the dog is no blow
    const treat = foods.length && foods.length === t.things.length ? this.#treats(word, t) : undefined
    if (treat) return treat
    if (it !== undefined && /^(call|whistle)$/.test(word)) { const heard = this.said(`${bare(it)}, come`); return `You call.${heard ? ` ${heard}` : ''}` }
    if (it !== undefined && /^(hold|carry|lift|catch|grab|take)$/.test(word) && !stuffs.length) return this.lift(it) ?? this.missing(it)
    if (it !== undefined && /^(tie|bind|wrap|wind|attach|fasten)$/.test(word) && stuffs.length) return this.#ties(it, parse(stuffs[0]!)!.what)
    const strokes = /^(stroke|pet|pat|caress|cuddle|comfort|hug|groom)$/.test(word) || (it !== undefined && /^(scratch|brush)$/.test(word)), rubs = /^(rub|touch|press|lean)$/.test(word) && !stuffs.length || (word === 'use' && (!stuffs.length || /\b(strok\w*|pet\w*|touch\w*|brush\w*|milk)\b/i.test(idea))), milks = word === 'milk' || (it !== undefined && /^(press|rub|use)$/.test(word) && /\bmilk\b/i.test(idea)), gives = /^(feed|give|offer|share)$/.test(word)
    const hits = /^(hit|kick|chase|push|cut|beat)$/.test(word) || (word === 'throw' && !PLAYS.test(`${idea} ${t.on ?? ''}`) && (stuffs.some(o => /ston|rock|flint/.test(parse(o)!.what)) || HARMS.test(idea))) // a stick that flies past it is a game
    if (!strokes && !rubs && !milks && !gives && !hits) return
    const words = all.flatMap(o => [o, o.replace(/^.*\b(the|my|to|of|with|at) (?=\S)/i, '')]), whom = hits || rubs || strokes ? it : words.find(o => this.kind(o))
    if (whom === undefined && (strokes || milks)) {
      const other = names.map(o => this.#eyes?.other(bare(o))).find(o => o !== undefined), near = other === undefined && !names.some(o => parse(o)) ? this.here.filter(b => b.met && this.#sees(this.#at(b), 9)).sort((a, b) => far(this.#at(a), s) - far(this.#at(b), s))[0] : undefined
      if (typeof other === 'string') return other
      if (other) return Math.hypot(other.at[0] - s.x, other.at[1] - s.z) > REACH ? `${big(other.name)} is too far away.` : milks ? `No milk comes from ${other.name}.` : `You hold out your paw to ${other.name}. It keeps away from your paw.`
      if (near && strokes) return this.#stroke(near) // "behind its ear"
      if (!near || near.kind !== 'cow') return milks ? 'There is no animal here that gives milk.' : 'There is no animal beside your paws.'
      return this.#milks(near)
    }
    if (whom === undefined) return
    const [b] = this.#meant(whom)
    if (!b || !this.#sees(this.#at(b), SIGHT[b.kind])) return hits && /throw|cut/.test(word) ? undefined : this.missing(whom)
    if (milks) return b.kind === 'cow' ? this.#milks(b) : `No milk comes from ${this.called(b)}.`
    if (gives) { // grass is no food for him, so the other way does not know it
      const green = t.things.map(o => parse(o)?.what).find(k => k && GREEN.includes(k) && !stuff(k).food)
      if (!green) return
      const name = big(this.called(b))
      if (far(this.#at(b), s) > REACH + 2) return `${name} is too far away.`
      if (!this.#eats(b, green)) return `${name} smells at it and turns its head away.`
      if (b.food > FULL) return this.#full(b)
      if (!this.#take(green, 1)) return `You have no ${stuff(green).many.replace(/^\w+ of /, '')} in your paws.`
      this.#feeds(b, green); b.seen = now
      this.#stand(b, 'eat', HOUR / 6, b.his ? 'by him' : 'visit', s)
      this.#l.body.changed(`Gave food to ${this.#plain(b)}`)
      return `${name} pulls it out of your paw and chews.`
    }
    if (hits) {
      const blow = /^(hit|kick|cut|beat|push)$/.test(word), d = far(this.#at(b), s)
      if (d > (blow ? REACH : 9)) return `${big(this.called(b))} is too far away.`
      if (word === 'push') { this.#trusts(b, -2); const had = b.path; this.#backs(b); this.#l.body.changed(); return b.path !== had ? `${big(this.called(b))} takes some steps away from your paws.` : `${big(this.called(b))} stays where it is.` }
      const at = this.#at(b), name = big(this.called(b)), to = this.#spot(b.kind, at, 10, 16, false, Math.atan2(at.x - s.x, at.z - s.z))
      b.bad++; b.fear = 100; this.#trusts(b, -30)
      const ran = !!to && this.#go(b, to, 'look', HOUR, 'flees', true, s)
      this.#l.body.changed(`Chased ${this.#plain(b)} away`)
      return `${name} ${word === 'chase' ? '' : 'cries out and '}${ran ? 'runs away from you' : 'presses itself to the ground'}.`
    }
    return this.#stroke(b)
  }
  // ---- a horse that carries him, see ride.ts

  /** The horses that he has met, the nearest first. */
  steeds(): Steed[] { return this.here.filter(b => b.kind === 'horse' && b.met).map(b => ({ b, coat: tint(b), at: this.#at(b), size: this.#size(b, this.#now), thin: this.#thin(b), grey: greyOf(b, this.#s, this.#now), name: this.called(b) })).sort((a, c) => far(a.at, this.#s) - far(c.at, this.#s)) }
  /** It goes this way with him on its back. After "until" it does again what it wants, also when nobody knows any more that it carried him. */
  carries(b: Being, way: Pick<Being, 'path' | 'start' | 'pace' | 'until' | 'turn'>): void { delete b.up; delete b.turn; delete b.goal; Object.assign(b, way, { then: 'stand', job: 'ridden' }); this.#changed() }
  /** He is down. It stays there for a moment, or it steps aside. */
  sets(b: Being, aside: boolean): void { if (aside) this.#backs(b); if (!aside || b.job === 'ridden') this.#stand(b, 'look', HOUR / 5, b.his ? 'by him' : 'visit') }
  /** He wants to get up on one that carries nobody. */
  keepsOff(target: string): string | undefined {
    const [b] = this.#meant(target), s = this.#s
    if (!b || b.kind === 'horse' || !this.#sees(this.#at(b), SIGHT[b.kind])) return this.missing(target)
    const name = big(this.called(b)), was = b.path
    if (far(this.#at(b), s) > REACH) return `${name} is too far away.`
    this.#backs(b); this.#l.body.changed()
    return b.path !== was ? `${name} steps aside when you come to its back.` : `There is no place for you on the back of ${this.called(b)}.`
  }
  likes(b: Being, much: number): void { this.#trusts(b, much); b.seen = this.#now; this.#keep() }

  /** A rope or a vine round it: none stays with an animal. */
  // ---- a horse that draws something, see cart.ts

  /** The horses beside him that he can mean, those that are his first. named: only when his words say so. */
  drawers(words: string, named = false): { id: string; name: string; his: boolean }[] {
    const t = ` ${words.toLowerCase().replace(/[^\p{L}]+/gu, ' ')} `, all = this.here.filter(b => b.kind === 'horse' && far(this.#at(b), this.#s) < 5 && this.#size(b, this.#now) > 0.8), says = (b: Being) => /\b(horse|mare|pony|stallion)\b/.test(t) || (!!b.name && t.includes(` ${b.name.toLowerCase()} `))
    return (named ? all.filter(says) : all).sort((a, b) => Number(b.his !== undefined) - Number(a.his !== undefined) || far(this.#at(a), this.#s) - far(this.#at(b), this.#s)).map(b => ({ id: b.id, name: this.called(b), his: b.his !== undefined }))
  }
  /** Where the horse is that stands before the cart. undefined: it is gone, or it is not his any more. */
  led(id: string): { x: number; z: number; name: string; hungry: boolean; until: number } | undefined { const b = this.his.find(b => b.id === id), p = b && this.#at(b); return b && { x: p!.x, z: p!.z, name: this.called(b), hungry: b.food < 25, until: b.until } }
  /** It goes this way with the cart behind it. After "until" it does again what it wants, also when nobody leads it any more. */
  draws(id: string, path: readonly Pt[], start: number, pace: number, until: number, turn?: number): void {
    const b = this.his.find(b => b.id === id)
    if (!b) return
    delete b.up; delete b.turn; delete b.goal
    Object.assign(b, { path: path.map(([x, z]): Pt => [r2(x), r2(z)]), start, pace: Math.round(pace * 1000) / 1000, then: 'stand', job: 'waits', until, ...(turn !== undefined && { turn: r2(turn) }) }); this.#changed()
  }
  free(id: string, now: number): void { const b = this.his.find(b => b.id === id); if (b) { b.until = now; this.#changed() } }

  #ties(target: string, what: string): string {
    const [b] = this.#meant(target), with_ = stuff(what).one
    if (!b || !this.#sees(this.#at(b), SIGHT[b.kind])) return this.missing(target)!
    const name = big(this.called(b))
    if (far(this.#at(b), this.#s) > REACH) return `${name} is too far away.`
    if (b.his === undefined && b.trust < TOUCHED[b.kind]) { this.#backs(b); this.#l.body.changed(); return `${name} steps back from the ${with_} and looks at you.` }
    this.#l.body.changed()
    return `You lay the ${with_} round ${this.called(b)}. It shakes its whole body, and the ${with_} slides off.${this.#s.carry[what] ? ' You have it in your paws again.' : ''}`
  }
  #backs(b: Being) { const at = this.#at(b), s = this.#s, to = this.#spot(b.kind, at, 1, 2, false, Math.atan2(at.x - s.x, at.z - s.z)); if (to) this.#go(b, to, 'look', HOUR / 6, b.his ? 'by him' : 'visit', false, s) }
  #stroke(b: Being): string {
    const s = this.#s, now = this.#now, at = this.#at(b), name = big(this.called(b)), c = s.body
    if (b.job !== 'carried' && far(at, s) > REACH) return `${name} is too far away.`
    if (at.does === 'walk' || at.does === 'run' || at.does === 'fly') return `${name} goes past your paw.`
    if (b.job !== 'carried') this.#l.body.face([at.x, at.z])
    if (b.his === undefined && b.trust < TOUCHED[b.kind]) { this.#backs(b); this.#l.body.changed(); return `${name} steps back from your paw and looks at you.` }
    const calm = b.fear > 25
    b.fear *= 0.4; b.seen = now
    this.#trusts(b, 4)
    if (b.job !== 'carried') this.#stand(b, 'stroked', HOUR / 10, 'stroked', s)
    if (c.company < 60) c.company = Math.min(60, c.company + 5)
    c.calm = clamp(c.calm + 4)
    this.#l.body.enjoy(`stroke ${b.id}`, 14)
    this.#l.body.changed(`Stroked the ${b.kind}`)
    const thin = this.#thin(b) > 0.45, feel = b.kind === 'hedgehog' ? 'Its spines lie flat under your paw.' : b.kind === 'hen' || b.kind === 'magpie' ? `Its feathers are smooth and warm${thin ? ', and its body under them is light and thin' : ''}.` : `Its fur is ${b.warm < 35 ? 'cold' : 'warm'} under your paw${thin ? ', and you feel each of its ribs' : ''}.`
    const does = calm ? 'It stops shaking.' : { dog: 'It leans on your leg and closes its eyes.', cat: 'It purrs, and you feel it in your paw.', hen: 'It sits down and makes a low sound.', pig: 'It grunts and lies down on its side.', cow: 'It breathes out, long and warm.', horse: 'It lowers its head to you.' }[b.kind as string] ?? 'It holds still and closes its eyes.'
    return `You stroke ${this.called(b)}. ${feel} ${does}`
  }
  get carried(): Being | undefined { return this.here.find(b => b.job === 'carried') }
  /** For pick_up: a small one that knows him lies in his arms. undefined: he means no animal. */
  lift(target: string): string | undefined {
    if (!this.kind(target)) return
    const s = this.#s, [b] = this.#meant(target), body = this.#l.body
    if (!b || !this.#sees(this.#at(b), SIGHT[b.kind])) return // he can have a thing with such a name
    const at = this.#at(b), name = big(this.called(b)), size = this.#size(b, this.#now), c = this.carried
    if (c === b) return `${name} lies in your arms already.`
    if (far(at, s) > REACH) return `${name} is too far away to reach.`
    if (!LIFTS.has(b.kind) && (size > 0.75 || BIG.has(b.kind) && b.kind !== 'pig')) return `${name} is too heavy for your arms.`
    if (c || s.holding || body.heavy()) return pawsFull(s, body.heavy(), c ? `${big(this.called(c))} lies in your arms.` : '')
    if (b.his === undefined && b.trust < Math.max(50, TOUCHED[b.kind])) { this.#backs(b); return `${name} slips out of your paws and looks at you from some steps away.` }
    delete b.up; delete b.goal; delete b.turn
    Object.assign(b, { job: 'carried', then: 'carried', path: [[r2(at.x), r2(at.z)], [r2(at.x) + 0.001, r2(at.z)]], start: this.#now, until: this.#now + 2 * HOUR, seen: this.#now })
    this.#due = 0
    this.#trusts(b, 3)
    this.#changed(`Picked up the ${b.kind}`)
    return `You lift ${this.called(b)} up. It lies warm in your arms.`
  }
  /** Is this an animal of his land that is here, by a name that he uses? What he calls it, without the words before it. */
  #beast(o: string | undefined): string | undefined {
    const n = bare((o ?? '').toLowerCase().trim().replace(/[.!?]+$/, '').replace(/^(down )?(near|beside|by|before|in front of|next to|close to|for|to|at|on) (?=\S)/, '')), [b] = this.kind(n) ? this.#meant(n) : []
    return n && n !== 'fish' && (b ? this.#sees(this.#at(b), SIGHT[b.kind]) : !this.kind(n) && typeof this.#eyes?.other(n) === 'object') ? n : undefined
  }
  /** "Hold the fish out to the dog", "put the nuts here, food for the squirrel": it is here, and he plainly gives it now. undefined: he means something else, and that is so each time when it is not clear. His store is worth more than a gift. */
  #treats(word: string, t: Try): string | undefined {
    const idea = (t.idea ?? '').toLowerCase().trim(), at = [t.on, t.where].find(Boolean), food = parse(t.things[0]!)
    if (!food || !GIVES_IT.test(word) || KEEPS_IT.test([t.action, at, idea].join(' '))) return
    const open = !at || /^((on|onto|to|down) )*(the |my )?(ground|grass|earth|snow|open paw|paw)$/i.test(at.trim())
    const whom = this.#beast(open ? FOR_IT.exec(idea)?.[1] : at)
    return whom && this.#has(food.what) ? this.#serves(whom, food) : undefined // without it he hears what he always heard
  }
  #has(k: string): boolean { const s = this.#s, held = s.items.find(i => i.id === s.holding); return !!this.#l.body.tries?.().have()[k] || (!!held && (held.what ?? 'fruit') === k) }
  #serves(whom: string, food: { what: string; n: number }) { return this.serves(food, () => this.#eyes?.gives(whom, food.what)) }
  /** He gives one piece. When he spoke of more, he hears how much it was and what he still has. Of a food that is not there he hears its name, because another one can be there. */
  serves({ what: k, n }: { what: string; n: number }, gives: () => string | undefined): string | undefined {
    const had = this.#has(k), says = gives(), left = this.#l.body.tries?.().have()[k] ?? 0
    if (!had && says?.startsWith('You have no food')) return `You have no ${plainOf(k)}, and there is none within reach.`
    if (!says || n < 2 || !/^You (put|threw) /.test(says)) return says
    return `${says.replace(/^You put the food /, `You put ${some(1, k)} `)}${left ? ` You still have ${some(left, k)}.` : ''}`
  }
  /** For put_down. undefined: he means something else. any: he holds nothing else that he could put down. */
  putDown(what: string | undefined, any: boolean, on?: string, many?: number): string | undefined {
    const b = this.carried, food = what === undefined ? undefined : parse(what)
    if (food && on && this.kind(on) && GREEN.includes(food.what) && !stuff(food.what).food) return this.attempt({ action: 'feed', things: [what!], on: bare(on) })
    if (food && stuff(food.what).food) { // food for the animal that he names, or one single piece where a hungry one looks on
      const ground = !on || /^((down|on|onto) )?(the )?(ground|grass|earth|floor|snow)$/i.test(on.trim()), one = ground && (many ?? food.n) === 1 ? this.here.filter(o => o.met && o.job !== 'carried' && o.food < 60 && far(this.#at(o), this.#s) < 9 && this.#sees(this.#at(o), 9) && this.#eats(o, food.what)).sort((a, c) => far(this.#at(a), this.#s) - far(this.#at(c), this.#s))[0] : undefined
      const whom = on && !ground ? (this.kind(on) ? bare(on) : this.#beast(on)) : undefined
      if (whom) return this.#serves(whom, { what: food.what, n: many ?? food.n })
      if (one) return this.#eyes?.gives(one.name ?? this.#plain(one), food.what)
    }
    if (!b || !(what ? this.#meant(what).includes(b) || /\b(animal|it|pet)\b/.test(what) : any)) return
    const name = this.called(b)
    if (this.#s.afloat) return `${big(name)} looks at the water on all sides and holds on to your fur.`
    this.#down(b); this.#changed(`Put down the ${b.kind}`)
    return `You set ${name} down, and it stands beside you.`
  }
  #down(b: Being) {
    const p = this.#me, g = this.#land, k = [0, 0.8, -0.8, 1.6, -1.6, 3.1].find(a => !g.blocked(p.x + Math.sin(p.heading + a) * 0.5, p.z + Math.cos(p.heading + a) * 0.5)), at: Pt = k === undefined ? [r2(p.x), r2(p.z)] : [r2(p.x + Math.sin(p.heading + k) * 0.5), r2(p.z + Math.cos(p.heading + k) * 0.5)]
    Object.assign(b, { path: [at, [at[0] + 0.001, at[1]]], start: this.#now, then: 'look', job: b.his ? 'by him' : 'visit', until: this.#now + HOUR / 8 })
  }
  /** He fell into the water. The small one in his arms swims to the shore by itself. Its name, when there was one. */
  swims([x, z]: Pt): string | undefined {
    const b = this.here.find(b => b.job === 'carried')
    if (!b) return
    Object.assign(b, { path: [[x, z], [x + 0.001, z]], start: this.#now, then: 'look', job: 'by him', until: this.#now + HOUR }); b.fear = clamp(b.fear + 30)
    return this.called(b)
  }
  /** It does not stay in his arms when he lies down or needs his paws. true: it is on the ground now, and that was its plan. */
  #lets(b: Being, now: number): boolean {
    const s = this.#s, k = s.activity.kind
    if (s.afloat) return false // it holds on to him until there is land again
    if (now < b.until && !s.holding && !this.#l.body.heavy() && ['idle', 'walk', 'rest', 'eat', 'drink'].includes(k)) return false
    const name = big(this.called(b))
    this.#down(b)
    if (this.#awake()) this.#eyes?.result(`${name} jumps out of your arms.`, `Saw ${this.#plain(b)} jump down`); else this.#changed()
    return false
  }
  /** He says something. Who hears its name, and knows him, comes. What he sees of it. */
  said(text: string): string | undefined {
    const s = this.#s, loud = text.includes('!') && /[A-ZÅÆØ]{4}/.test(text) || (text.length > 6 && text === text.toUpperCase()), out: string[] = []
    for (const b of this.here) {
      const at = this.#at(b), d = far(at, s)
      if (loud && d < 9) { b.fear = clamp(b.fear + 45); this.#trusts(b, -4); if (b.his === undefined && b.trust < 50) { const to = this.#spot(b.kind, at, 5, 9, false, Math.atan2(at.x - s.x, at.z - s.z)); if (to) this.#go(b, to, 'look', HOUR / 2, 'flees', true, s) } continue }
      const kind = says(text, b.kind) && this.here.filter(o => o.kind === b.kind).length === 1, meant = !!b.name && says(text, b.name) || kind || (b.his !== undefined && /^\W*(come|here)\b/i.test(text))
      if (!meant || d > 30 || b.job === 'carried' || b.job === 'ridden' || !b.met) { if (d < 6 && b.met && !loud) this.#trusts(b, 0.6); continue }
      const seen = this.#sees(at, SIGHT[b.kind]), name = big(this.called(b))
      if (b.his === undefined && b.trust < 45) { if (seen) { this.#trusts(b, 1); out.push(`${name} looks at you and stays where it is.`) } continue }
      if (b.job === 'food') continue
      if (d < GAP[b.kind] + 1) { if (seen) { out.push(`${name} turns its ears to you.`); this.#talks(b, text) } b.seen = this.#now; continue }
      if (b.kind === 'cat' && this.#dice() < 0.3) { if (seen) out.push(`${name} looks at you, and stays where it is.`); continue }
      const me = this.#me, to = this.#spot(b.kind, me, GAP[b.kind], GAP[b.kind] + 0.6, !BIG.has(b.kind), Math.atan2(at.x - me.x, at.z - me.z))
      if (to && this.#go(b, to, 'look', HOUR / 5, b.his ? 'by him' : 'visit', d > 5, me) && seen) { out.push(`${name} lifts its head and comes to you.`); this.#talks(b, text) }
    }
    return out.length ? out.slice(0, 2).join(' ') : undefined
  }
  /** It answered his voice. Both know each other a little better then, and he is less alone. An angry word does nothing of that. */
  #talks(b: Being, text: string) {
    const now = this.#now, c = this.#s.body, most = b.his === undefined ? mostBy(b.trust) : COMPANY
    if (HARSH.test(text) || now - (this.#talked.get(b.id) ?? -Infinity) < TALKS) return
    this.#talked.set(b.id, now)
    this.#trusts(b, 2)
    if (c.company < most) c.company = Math.min(most, c.company + 6)
    this.#keep()
  }
  #talked = new Map<string, number>()
  nameIt(target: string, name: string, asked: string): string | undefined {
    if (!this.kind(target)) return
    const [b] = this.#meant(target)
    if (!b?.met) return `You have not seen ${/^(the|a|an) /.test(target) ? target : an(bare(target))} yet.`
    if (!name || this.kind(name) || this.#f.all.some(o => o.name?.toLowerCase() === name.toLowerCase())) return `"${asked.slice(0, 40)}" cannot be its name.`
    const was = this.called(b)
    b.name = name
    this.#tellsOld(b)
    this.#changed(`Named the ${b.kind} ${name}`)
    return `${big(was)} is ${name} now.`
  }

  // ---- what he sees

  find(target: string): { name: string; at: Pt; stand: Pt } | null {
    const s = this.#s, b = this.#meant(target).find(b => this.#sees(this.#at(b), SIGHT[b.kind]))
    if (!b) return null
    const p = this.#at(b), l = Math.hypot(s.x - p.x, s.z - p.z) || 1, k = Math.min(GAP[b.kind] * 0.8, l) / l
    return { name: this.called(b), at: [p.x, p.z], stand: [p.x + (s.x - p.x) * k, p.z + (s.z - p.z) * k] }
  }
  missing(target: string): string | undefined {
    const kind = this.kind(target), own = this.#f.all.find(b => b.name && bare(target) === b.name.toLowerCase())
    return kind && `You do not see ${own?.name ?? an(kind)} here.`
  }
  look(target: string): { text: string; at: Pt } | undefined {
    const f = this.find(target), b = f && this.#meant(target).find(b => this.#sees(this.#at(b), SIGHT[b.kind]))
    if (!f || !b) return
    const now = this.#now, size = this.#size(b, now), grey = greyOf(b, this.#s, now), thin = this.#thin(b)
    const body = [`It is ${size < 0.75 ? 'young, and ' : ''}${COATS[b.kind][b.look]}.`, thin > 0.45 ? 'Its ribs show.' : '', b.warm < 35 ? 'It shivers.' : '', b.fear > 40 ? 'Its ears lie flat, and it shakes.' : '', grey > 0.4 ? 'There is grey round its mouth, and it gets up slowly.' : '']
    const how = b.his !== undefined ? (b.poor > LEAVES / 2 ? 'It looks at you, and then away to the trees.' : 'It looks at you, and its whole body is calm.') : b.trust < 30 ? 'It keeps its eyes on you, and it is ready to run.' : b.trust < 55 ? 'It looks at you often, and goes on with what it does.' : 'It lets you come near, and stays calm.'
    return { at: f.at, text: [...body, how].filter(Boolean).join(' ') }
  }
  /** Those near him, for the list of the animals. */
  near(where: (x: number, z: number) => string): string[] {
    const does = { walk: 'it walks', run: 'it runs', fly: 'it flies', stand: 'it stands still', look: 'it stands and looks round', eat: 'it eats', sit: 'it sits', lie: 'it lies there', sleep: 'it sleeps', stroked: 'it holds still', carried: '' }, s = this.#s
    return this.here.filter(b => b.met).map(b => ({ b, p: this.#at(b) })).filter(o => this.#sees(o.p, Math.min(SIGHT[o.b.kind], 10))).sort((a, b) => far(a.p, s) - far(b.p, s)).slice(0, 4)
      .map(({ b, p }) => `${b.name ? `${b.name} the ${b.kind}` : this.#plain(b).slice(4)} (${p.does === 'carried' ? 'in your arms' : `${where(p.x, p.z)}, ${does[p.does]}`})`)
  }
  /** Everything new since the last look round. Called by the world of the animals, and its limits count here too. */
  sees(): void {
    const s = this.#s, now = this.#now, eyes = this.#eyes, me = this.#me
    if (!eyes || this.#rests || !this.#awake()) return
    for (const b of this.here) {
      const p = this.#at(b), size = this.#size(b, now)
      if (!this.#sees(p, SIGHT[b.kind])) continue
      const on = eyes.near(p.x, p.z), name = big(this.called(b))
      if (!b.met) {
        const young = size < 0.75, group = this.here.filter(o => o.kind === b.kind && !o.met && far(this.#at(o), p) < 14), mother = young && this.here.find(o => o.kind === b.kind && o.his !== undefined && far(this.#at(o), p) < 12), much = group.length > 2 && b.kind === 'hen'
        if (b.kind === 'hen' && !much && !mother && this.here.some(o => o.kind === 'hen' && o.met)) { b.met = true; continue } // one more of them is no news
        const thin = this.#thin(b) > 0.1 ? ' It is thin.' : '', eats = p.does === 'eat', does = { walk: 'walks', run: 'runs', sit: 'sits', lie: 'lies', sleep: 'lies' }[p.does as string] ?? 'stands', looks = p.does === 'sleep' ? 'Its eyes are closed.' : p.does === 'walk' || p.does === 'run' ? 'It has seen you.' : 'It looks at you.'
        const how = p.does === 'sleep' ? looks : { dog: does === 'stands' ? 'It looks at you, and its tail hangs low.' : looks, cat: does === 'walks' ? looks : 'It looks at you and does not come closer.', pig: eats ? 'It pushes its nose through the ground and grunts.' : looks, cow: eats ? 'It eats grass, and its breath is loud and slow.' : looks, horse: eats ? 'It eats grass, and its ears turn to each sound.' : does === 'stands' ? 'It holds its head high and looks at you.' : looks }[b.kind as string] ?? looks
        const text = much ? (eats || does === 'walks' ? `Three hens go through the grass ${on} and pick at the ground. When one of them lifts its head, all of them stand still.` : `Three hens are in the grass ${on}, close to each other.`)
          : mother ? `A small ${b.kind} stands close to ${this.called(mother)}, and its legs are not firm yet. It was not there before.`
          : b.kind === 'hen' ? `A ${tint(b)} hen is in the grass ${on}.` : isOld(b.kind) ? `${big(an(b.kind))} is ${on}.` : `A ${young ? 'young ' : ''}${b.kind} ${does} ${on}, ${COATS[b.kind][b.look]}.${thin} ${how}`
        if (eyes.notice(`pet first ${b.id}`, text, Infinity, 28, true, much ? 'Saw three hens in the grass' : `Saw a ${b.kind} ${on}`)) { for (const o of much ? group : [b]) o.met = true; s.wild.told[`pet visits ${b.kind}`] = now }
        continue
      }
      if (b.his === undefined && b.job === 'visit' && p.does !== 'walk' && p.does !== 'run' && far(p, me) < 14) eyes.notice(`pet visits ${b.kind}`, `${name} ${{ sit: 'sits', lie: 'lies', sleep: 'sleeps', eat: 'looks for food' }[p.does as string] ?? 'stands'} ${on}.${p.does === 'sleep' || p.does === 'eat' ? '' : b.trust > 45 ? ' It looks at you and does not go away.' : ' It stays some steps away and looks at you.'}`, (b.kind === 'dog' || b.kind === 'cat' ? 2 : 5) * DAY, 10, b.kind === 'dog' || b.kind === 'cat', `Saw ${this.#plain(b)} ${on}`)
    }
    const egg = this.#l.body.grown?.matters?.matter.byIs(EGG.is)?.id, lies = egg && s.heaps.find(h => h.has[egg] && far(h, me) < 4 && this.#sees(h, 4))
    if (lies) eyes.notice('pet egg', `${big(an(stuff(egg).one))} lies in the grass ${eyes.near(lies.x, lies.z)}. It is ${this.here.some(b => b.kind === 'hen' && far(this.#at(b), lies) < 1.5) ? 'still warm' : 'smooth and pale'}.`, DAY, 14, false, 'Saw an egg in the grass')
    // What is not there any more. He sees it where he lives, by day.
    for (const b of this.#f.all) {
      if (b.left === undefined || !b.met || now - b.left < 5 * HOUR || s.wild.told[`pet gone ${b.id} ${b.left}`] !== undefined || far(pt(b.home), me) > 40 || !isLight(now, s)) continue
      const name = b.name ?? `the ${b.kind}`
      if (now - b.left > 6 * DAY) { s.wild.told[`pet gone ${b.id} ${b.left}`] = now; continue }
      eyes.notice(`pet gone ${b.id} ${b.left}`, b.over ? `You have not seen ${name} for some time. It was old, and it walked slowly.` : `${big(name)} is not here. ${b.food < 25 ? 'It was thin.' : 'Its place in the grass is cold.'}`, Infinity, 5, true, `Saw that the ${b.kind} is gone`)
    }
  }

  tell(s: State, now: number): Fact[] {
    if (this.#rests || !this.#awake()) return []
    const me = this.#me, out: Fact[] = []
    for (const b of this.here) {
      const p = this.#at(b), d = far(p, me)
      if (!b.met || d > 9 || !this.#sees(p, SIGHT[b.kind])) continue
      const of = b.name && !/^[\p{L}' ]+$/u.test(b.name) ? this.#plain(b) : this.called(b), name = big(of), thin = this.#thin(b), put = (key: string, text: string, weight: number, again: number) => out.push({ key: `pet ${key} ${b.id}`, text, weight, again, spots: [[p.x, p.z]] })
      if (b.fear > 45) put('fear', b.his !== undefined && d < 3 ? `${name} presses itself to the ground beside you. It shakes.` : `${name} shakes, and its ears lie flat.`, 0.7, 10)
      if (b.warm < 35) put('cold', `${name} shivers${rainAt(now, s) > 0.1 && b.kind !== 'hen' ? '. Its fur is wet' : ''}.`, 0.6, 12)
      if (b.poor > LEAVES / 2 && b.his !== undefined) put('far', `${name} keeps further away from you than before, and looks to the trees.`, 0.75, 20)
      if (thin > 0.45) put('ribs', `The ribs of ${of} show.${b.his !== undefined ? ' It looks at your paws.' : ''}`, 0.65, b.his !== undefined ? 24 : 40)
      else if (thin > 0.2 && b.his !== undefined && now - (b.ate ?? 0) > 6 * HOUR) put('hungry', `${name} smells at the ground where food was, and looks at you.`, 0.5, 24)
      const still = p.does !== 'walk' && p.does !== 'run', food = still && d < 6 && b.food < 60 && b.fear <= 45 ? this.#wishes(b) : undefined
      if (food) put('wants', `${name} looks at the ${plainOf(food.what)} ${food.paws ? 'in your paws' : 'near you'}, and then at you.`, 0.6, 8)
      if (still && d < 4 && b.trust >= FRIENDS && b.fear <= 45) {
        if (b.job === 'follow') put('along', `${name} came along with you.`, 0.5, 12)
        if (s.body.company < LOW + 10) put('close', `${name} is close to you. The quiet around you feels smaller.`, 0.55, 10)
      }
      if (b.his === undefined || !still) continue
      const bed = s.built.find(o => /^bed/.test(o.what) && !o.held && o.left <= 0 && far(o, p) < 2), fire = s.fires.find(f => f.until > now && far(f, p) < 2.4)
      if (greyOf(b, s, now) > 0.4) put('old', `${name} is grey round the mouth. It gets up slowly in the morning.`, 0.3, 200)
      if (b.kind !== 'magpie' && (p.does === 'sleep' || p.does === 'lie') && d < 4 && now - b.his > 6 * HOUR) put('lies', bed ? `${name} lies beside your bed${p.does === 'sleep' ? ' and sleeps' : ''}.` : fire ? `${name} lies by the fire${p.does === 'sleep' ? ' and sleeps' : ''}, near you.` : `${name} lies near you${p.does === 'sleep' ? ' and sleeps. You hear its breath' : ''}.`, 0.35, 30)
    }
    // The one that he knows best is not here, and he is alone.
    const best = this.here.filter(b => b.met && b.trust >= FRIENDS).sort((a, b) => b.trust - a.trust)[0]
    if (best && s.body.company < LOW && far(this.#at(best), me) > 25) out.push({ key: `pet misses ${best.id}`, text: `${big(this.called(best))} is not here. Your ears listen for it.`, weight: 0.45, again: 16 })
    return out
  }
  /** Food that it eats and that it sees or smells here: in his paws, or on the ground near him. */
  #wishes(b: Being): { what: string; paws: boolean } | undefined {
    const s = this.#s, me = this.#me, held = s.items.find(i => i.id === s.holding && i.id.startsWith('fruit')), good = (k: string) => !!stuff(k)?.food && this.#eats(b, k)
    const paws = [...(held ? [held.what ?? 'fruit'] : []), ...Object.keys(s.carry)].find(good)
    if (paws) return { what: paws, paws: true }
    const lies = s.heaps.filter(h => far(h, me) < 2.5 && reaches('fox', placeAt(s.built, h))).flatMap(h => Object.keys(h.has)).find(good)
    return lies === undefined ? undefined : { what: lies, paws: false }
  }
  told(): void {}

  // ---- for the field of "farm"

  /** Those that eat grass and what stands in a garden. eats: it stands there and eats now. free: nothing else is on its mind. */
  grazers(): { id: string; kind: Kind; called: string; x: number; z: number; his: boolean; food: number; eats: boolean; free: boolean; likes: (what: string) => boolean }[] {
    return this.here.filter(b => GRAZES.has(b.kind) && b.job !== 'carried').map(b => { const p = this.#at(b); return { id: b.id, kind: b.kind, called: this.called(b), x: p.x, z: p.z, his: b.his !== undefined, food: b.food, eats: p.does === 'eat', free: ['graze', 'roam', 'by him', 'waits', 'visit', 'sleep'].includes(b.job) && p.does !== 'walk' && p.does !== 'run', likes: k => this.#eats(b, k) } })
  }
  #one(id: string) { return this.here.find(b => b.id === id) }
  /** It goes there and eats, when there is a way for it. */
  leads(id: string, to: Pt, stay: number): boolean { const b = this.#one(id); return !!b && this.#go(b, to, 'eat', stay, b.his === undefined ? 'roam' : 'graze') }
  /** It found so much food. */
  fills(id: string, much: number): void { const b = this.#one(id); if (b) b.food = Math.min(FULL, b.food + much) }
  /** It ate one piece of this. */
  fed(id: string, what: string): void { const b = this.#one(id); if (b) { b.food = clamp(b.food + Math.max(12, (stuff(what)?.food ?? 0) * FEEDS[b.kind])); b.ate = this.#now; this.#had(b, what, 0) } }
  /** So many hours without water. */
  suffers(id: string, hours: number): void { const b = this.#one(id); if (b) b.poor = clamp(b.poor + 2 * hours, 0, 200) }
  /** The one that stands as this in "Animals near you", for what is between them. */
  idOf(near: string): string | undefined { return this.here.find(b => b.met && near === (b.name ? `${b.name} the ${b.kind}` : this.#plain(b).slice(4)))?.id }
  /** paws: food in his paws that it eats. */
  about(id: string): { called: string; kind: string; name: string | null; had?: Being['had']; paws?: string } | undefined { const b = this.#one(id), food = b && this.#wishes(b); return b && { called: this.called(b), kind: b.kind, name: b.name, ...(b.had && { had: b.had }), ...(food?.paws && { paws: food.what }) } }
  /** For what he likes: those beside him, by a key and in words. */
  with(): [key: string, name: string][] { return this.here.filter(b => b.met && far(this.#at(b), this.#me) < 4).map(b => [b.kind, this.called(b)]) }
  /** For his dream: who is with him, and how it is with them. */
  forNight(now: number): string[] {
    const out = this.his.slice(0, 5).map(b => { const thin = this.#thin(b), d = far(this.#at(b), this.#me); return `${b.name ? `${b.name} the ${b.kind}` : big(this.#plain(b))} came to you by its own choice and stays with you. ${thin > 0.45 ? 'Its ribs show.' : thin > 0.1 ? 'It is a little thin.' : 'It is well fed.'}${b.warm < 35 ? ' It is cold.' : ''}${b.poor > LEAVES / 2 ? ' It keeps further away from you than before.' : d < 5 ? ' It sleeps near you.' : ''}` })
    const wild = this.here.filter(b => b.met && b.his === undefined && b.trust > 30 && now - b.seen < 2 * DAY).sort((a, b) => b.trust - a.trust)[0]
    if (wild) out.push(`${big(this.called(wild))} belongs to nobody. It comes near you on some days${wild.good ? ', and it has eaten what you gave it' : ''}.`)
    return out
  }

  // ---- what the page gets

  shows(): PetsShown | undefined {
    const now = this.#now, s = this.#s
    if (!this.here.length) return undefined
    const all = this.here.map((b): BeingShown => {
      const over = now > arrives(b), path = over && b.path.length > 2 ? b.path.slice(-2) : b.path, thin = Math.round(this.#thin(b) * 10) / 10
      return {
        id: b.id, kind: b.kind, look: b.look, size: Math.round(this.#size(b, now) * 20) / 20, grey: Math.round(greyOf(b, s, now) * 10) / 10, thin, ...(b.warm < 35 && { cold: true as const }), ...(b.his !== undefined && { his: true as const }), ...(b.name && { name: b.name }),
        path, start: Math.round(b.start), pace: b.pace, ...(b.up && { up: true as const }), then: b.then, ...(b.turn !== undefined && { turn: b.turn }),
      }
    }), text = JSON.stringify(all)
    if (this.#shown?.text !== text) this.#shown = { text, is: { all } }
    return this.#shown.is
  }

  /** For so long he could not act because of us: that is no time for them either. */
  held(by: number): void {
    const f = this.#f
    if (f.at !== undefined) by = Math.min(by, this.#now - f.at) // what they have lived already is not taken from them, and nothing of theirs comes to stand after now
    if (!(by > 0) || !f.since) return
    if (f.at !== undefined) f.at += by
    f.since += by; f.next = Object.fromEntries(Object.entries(f.next).map(([k, t]) => [k, t + by]))
    for (const b of f.all) { b.at += by; b.until += by; b.seen += by; for (const k of ['his', 'left', 'back', 'egg', 'milk'] as const) if (b[k] !== undefined) b[k] += by; if (b.had) b.had = { ...b.had, laid: b.had.laid + by, at: b.had.at + by } }
    this.#keep()
  }
  wentBack(now: number, by: number): void { if (this.#f.since) { this.#f = setBack(this.#f, now, by); this.#due = 0; this.#keep() } }
  close(): void { this.#shown = undefined }
}

type Raw = Omit<Kind_, 'id' | 'at'>
/** Food that comes from them. They are kinds of matter.json and not of the fixed table, so an older program knows them from there and can still open his life. */
export const EGG: Raw = { is: 'egg', one: 'egg', many: 'eggs', kg: 0.06, food: 9, drink: 1, keeps: 300, risk: 0.02, brittle: 0.8, hue: 'white', shape: 'lump', depth: 0, of: [] }
export const HOT: Raw = { is: 'cooked egg', one: 'cooked egg', many: 'cooked eggs', kg: 0.06, food: 13, keeps: 60, brittle: 0.5, hue: 'white', shape: 'lump', depth: 1, of: ['egg'] }
export const MILK: Raw = { is: 'milk', one: 'gulp of milk', many: 'gulps of milk', kg: 0.2, food: 5, drink: 6, keeps: 30, wet: 1, hue: 'white', shape: 'drop', depth: 0, of: [] }
