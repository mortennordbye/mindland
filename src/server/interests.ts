/**
 * What he wonders about: interests.json in the folder of his life. Only with "interest". At most three things at one time, each with a question in his own words.
 * We name no topic. What held him more than once is collected from what happened, his dream may choose one of it, and only what comes back from the world feeds it. Work for food does not count.
 * One that nothing fed for some days rests, and to meet the thing wakes it. Facts and his own words only, and never what he could do.
 */
import { join } from 'node:path'
import { BIRDS, hogName } from '../shared/animals.ts'
import { DAY, dayNumber, HOUR, partOfDay } from '../shared/clock.ts'
import { ACTIONS, actOf, parse, plainOf, STUFF, stuff } from '../shared/craft.ts'
import { mayReachHim } from '../shared/grow.ts'
import { design, type Built } from '../shared/made.ts'
import { knownPlaces } from '../shared/seen.ts'
import { isDeed } from '../shared/speech.ts'
import type { State } from '../shared/state.ts'
import { likedActs, without } from './ahead.ts'
import { words } from './alike.ts'
import { plainly } from './daylist.ts'
import { loadPart, saveLater } from './keep.ts'
import type { Body } from './making.ts'
import type { Fact, Lends, Part } from './part.ts'
import { setBack } from './pause.ts'
import { howFar, sideOf } from './sights.ts'
import { didOf } from './today.ts'
import { aboutNeed } from './wishes.ts'

/** about: a key: act:tie, thing:whistle, animal:hedgehog, place:1,-2:pool, stuff:reed, person:Ann, deed:split a rock. question: his words, as "if the whistle can call someone near". found: what came of it, the newest last. fed: when something new last came of it. same: so many times in a row the same came. */
export type Interest = { about: string; words: string; question: string; found: string[]; born: number; fed: number; same: number; told?: number; woke?: number; heard?: string[] } // heard: what came of it already, without its numbers
/** What he met, without a need. days: on which days of his life, the last ones. did: his paws did something with it. */
type Met = { days: number[]; at: number; did?: true }
type File = { v: 1; all: Interest[]; met: Record<string, Met>; told: number; stopped: Record<string, number> } // told: when one of them last came to his mind. stopped: when a usual round last stopped at one
/** One line for the dream. name: how the key is called there. */
export type Seed = { key: string; name: string; text: string }
/** What an act of his came to. news: what happened in it. */
export type Came = { name: string; input: Record<string, unknown>; result: string; news: readonly string[]; failed: boolean }

export const MOST = 3
const FOUND = 3, HEARD = 12, SEEDS = 6, MOST_MET = 80, DAYS = 4, LONG = 110, SAME = 4
const RESTS = 5 * DAY, APART = 3 * HOUR, NEW_AGAIN = 2 * DAY // so long without anything new, and it rests; so long between two times that one comes to his mind; so long an interest is safe from a new one that wants its room
const MEAL = /\b(food|eat|eats|ate|meal|hungry|hunger|cook\w*|taste\w*)\b/i, NOT_HIS = /^(moon|mist|snow|rainbow|butterfly|bird|beside|heap|fish|message|letter|mailbox|swing|boat|it is .*|.* eats|food for .*|sign .*|a mark on the wall)$/
const HOME = new Set(['mailbox', 'fish trap', 'drying rack', 'frame', 'cover', 'bed of leaves', 'post', 'beams', 'roof', 'wall', 'door', 'floor', 'garden bed'])
const LOOKING = new Set(['look_at']), GOING = new Set(['walk_to', 'walk_softly_to', 'pick_up', 'put_down']), NO_DEED = new Set(['say', 'talk_to_yourself', 'remember', 'wish', 'change_wish', 'choose_name', 'feel', 'keep_thought', 'go_over_thoughts', 'write_diary', 'read_diary', 'eat', 'drink', 'wash', 'sleep', 'rest', 'walk', 'turn', 'relieve_yourself', 'look_after', 'take_apart']) // GOING: to go there or to take it is no answer
const NUMBER = /\b(a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|many|some|\d+)\b/gi, ASKS = /^(if|whether|how|what|where|why|who|when|which)\b/i, ADVICE = /\b(should|must|ought|have to|could|need to)\b/i
const low = (t: string) => t[0]!.toLowerCase() + t.slice(1), big = (t: string) => t[0]!.toUpperCase() + t.slice(1), the = (name: string) => (/^\p{Lu}/u.test(name) || /^(the|my|your) /.test(name) ? name : `the ${name}`), bare = (t: string) => t.toLowerCase().replace(/^(the|a|an|my|your) /, '').trim()
const kindOf = (key: string) => key.slice(0, key.indexOf(':')), idOf = (key: string) => key.slice(key.indexOf(':') + 1), isFood = (k: string) => !!STUFF[k] && !!stuff(k).food
const mine = (b: Built | undefined) => !!b && b.left <= 0 && !HOME.has(b.what) && !(b.what !== 'own' && design(b.what).fixed)

/** "if I could call someone with my whistle" as he hears it: "if you can call someone with your whistle". */
export const toHim = (q: string) => q.replace(/\bI could\b/g, 'I can').replace(/\bI(?: am|'m)\b/g, 'you are').replace(/\bam I\b/g, 'are you').replace(/\bI was\b/g, 'you were').replace(/\bI'll\b/g, 'you will').replace(/\bI've\b/g, 'you have').replace(/\bmyself\b/gi, 'yourself').replace(/\bmine\b/gi, 'yours').replace(/\bmy\b/gi, 'your').replace(/\b(?:I|me)\b/g, 'you')

/** The key of what drive.ts keeps under this name, or nothing: food, his home, the weather and the way to the water are none. */
export function keyOf(id: string, s: State, kindOfPet: (id: string) => string | undefined = () => undefined): string | undefined {
  const [, act, of] = /^(?:try|own) (\S+) (.+)$/.exec(id) ?? []
  if (act) return (ACTIONS as readonly string[]).includes(act) && !of!.split(',').some(isFood) ? `act:${act}` : undefined
  const got = /^gather (.+)$/.exec(id)?.[1], pet = /^(?:pet|stroke|ride) (.+)$/.exec(id)?.[1]
  if (got) return STUFF[got] && !isFood(got) ? `stuff:${got}` : undefined
  if (pet) { const kind = kindOfPet(pet); return kind && `animal:${kind}` }
  if (/^-?\d+,-?\d+:(?!drank)/.test(id)) return `place:${id}`
  if (s.items.some(i => i.id === id)) return `thing:${id}`
  if (/^b\d+$/.test(id)) return mine(s.built.find(b => b.id === id)) ? `thing:${id}` : undefined
  if (/^(hedgehog|squirrel|fox|hare|deer|owl|duck|magpie|bat|frog|mole)$/.test(id) || (BIRDS as readonly string[]).includes(id)) return `animal:${id}`
  return /^[a-z][a-z ]{2,40}$/.test(id) && !NOT_HIS.test(id) && !/^(build|work|tree|dish|play) /.test(id) ? `deed:${id}` : undefined
}

const isOne = (o: unknown): o is Interest => { const i = o as Interest; return !!i && typeof i === 'object' && [i.about, i.words, i.question].every(t => typeof t === 'string' && t) && Array.isArray(i.found) && i.found.every(t => typeof t === 'string') && [i.born, i.fed, i.same].every(Number.isFinite) }
/** A broken file, or one from a later program, is an empty one: then he begins to wonder anew. */
function read(file: string): File {
  const f = loadPart<File>(file), met = f?.met && typeof f.met === 'object' ? Object.entries(f.met).filter(([, m]) => m && Array.isArray(m.days) && Number.isFinite(m.at)) : []
  return f?.v !== 1 ? { v: 1, all: [], met: {}, told: 0, stopped: {} } : { ...f, v: 1, all: Array.isArray(f.all) ? f.all.filter(isOne).slice(0, MOST) : [], met: Object.fromEntries(met), told: Number.isFinite(f.told) ? f.told! : 0, stopped: f.stopped && typeof f.stopped === 'object' ? f.stopped : {} }
}

export class Interests implements Part {
  readonly name = 'interest' as const
  #b: Body
  #file: string
  #f: File
  #used: object | undefined // his meetings as they were at the last pulse
  #at: number | undefined // until when they are counted
  constructor(l: Lends) { this.#b = l.body; this.#file = join(l.dir, 'interests.json'); this.#f = read(this.#file) }

  get all(): readonly Interest[] { return this.#f.all }
  #rests(i: Interest, now: number) { return now - Math.max(i.fed, i.born, i.woke ?? 0) >= RESTS }
  /** Those that do not rest. */
  get awake(): readonly Interest[] { const now = this.#b.now(); return this.#f.all.filter(i => !this.#rests(i, now)) }
  /** For the page behind the scenes: his questions, as he wrote them. */
  get asks(): string[] { return this.awake.map(i => `${big(i.question)}.`) }
  /** The acts that he likes, or that he wonders about. What a thing here could become by one of them comes to his mind first, see notices.ts. */
  get acts(): ReadonlySet<string> { const d = this.#b.grown?.drives; return new Set([...(d ? likedActs(d.file) : []), ...this.awake.filter(i => kindOf(i.about) === 'act').map(i => idOf(i.about))]) }

  /** How he calls it: "the wooden whistle", "to tie". undefined: it is gone, or its name cannot reach him. */
  nameOf(key: string): string | undefined {
    const s = this.#b.state, id = idOf(key), pets = this.#b.grown?.by('pets', p => p.with().find(([k]) => k === id)?.[1])
    const names: Record<string, () => string | undefined | false | ''> = { act: () => `to ${id}`, thing: () => { const n = s.items.find(i => i.id === id)?.name ?? s.built.find(b => b.id === id)?.name; return n && the(n) }, animal: () => (id === 'hedgehog' ? hogName(s.wild) : pets ?? the(id)), place: () => { const n = knownPlaces(s).find(p => p.id === id)?.name; return n && the(n) }, stuff: () => STUFF[id] && plainOf(id), person: () => id, deed: () => (/^(split|plant|fell|write|sing)\b/.test(id) ? `to ${id}` : the(id)) }, name = names[kindOf(key)]?.()
    return name && mayReachHim(`You see ${name}.`) ? name : undefined
  }

  // ---- what happens

  pulse(s: State, now: number, event?: string): void {
    const d = this.#b.grown?.drives, used = d?.file.used, calm = (this.#b.grown?.needs?.all[0]?.step ?? 0) < 2 && !s.body.sick
    const who = event && !isDeed('', event) ? /^(\p{Lu}[\p{L} ]{1,30}) said: "/u.exec(event)?.[1] : undefined
    if (who) this.#meets(`person:${who}`, s, now, calm)
    if (!used || used === this.#used) return
    const from = this.#at ?? now; this.#used = used; this.#at = now
    if (from === now) return // a new start: what was before is counted already, or nobody saw how it was
    for (const [id, h] of Object.entries(used)) if (h.at > from && h.at <= now) { const key = keyOf(id, s, p => this.#b.grown?.by('pets', o => o.here.find(b => b.id === p)?.kind)); if (key) this.#meets(key, s, now, calm, /^(try|own|pet|stroke|ride) /.test(id)) }
  }
  /** He met it. That wakes one that rests. Only what he did without a need counts as something that held him. */
  #meets(key: string, s: State, now: number, calm: boolean, did = false) {
    const i = this.#f.all.find(o => o.about === key), was = this.#f.met[key]
    if (i && this.#rests(i, now)) { i.woke = now; this.#keep() }
    if (!calm && !did) return
    const day = dayNumber(s.born, now), days = !calm || was?.days.includes(day) ? was?.days ?? [] : [...was?.days ?? [], day].slice(-DAYS)
    const met = { ...this.#f.met, [key]: { days, at: now, ...((did || was?.did) && { did: true as const }) } }, all = Object.entries(met)
    if (all.length > MOST_MET) delete met[all.reduce((a, b) => (b[1].at < a[1].at ? b : a))[0]]
    this.#f.met = met; this.#keep()
  }

  /** The names by which his words mean it. */
  #names(key: string): string[] { const n = this.nameOf(key), id = idOf(key); return [n && bare(n), kindOf(key) === 'stuff' && STUFF[id] && bare(stuff(id).one), kindOf(key) === 'animal' && id, kindOf(key) === 'thing' && n && bare(n).split(' ').at(-1)].filter((t): t is string => typeof t === 'string' && t.length > 2) }
  #isAbout(key: string, { name, input }: Pick<Came, 'name' | 'input'>): boolean {
    if (kindOf(key) === 'act') return name === 'try' ? actOf(String(input.action ?? ''), String(input.idea ?? ''), {}) === idOf(key) : name === idOf(key)
    const text = ` ${Object.values(input).flat().filter(v => typeof v === 'string').join(' ').toLowerCase()} `, held = this.#b.state.holding
    return this.#names(key).some(n => new RegExp(`\\b${n.replace(/[^\p{L}\p{N} ]/gu, '.')}\\b`, 'u').test(text)) || (key === `thing:${held}` && name === 'try' && !LOOKING.has(name))
  }
  /** What an act of his came to. Talk is no result, and what he does for his food feeds nothing. */
  came(c: Came): void {
    if (NO_DEED.has(c.name)) return
    const now = this.#b.now(), of = [c.input.things, c.input.what, c.input.on].flat().filter((v): v is string => typeof v === 'string')
    if (of.some(t => { const w = parse(t)?.what; return !!w && isFood(w) }) || MEAL.test(String(c.input.idea ?? ''))) return
    const s = this.#b.state
    if (c.name === 'try') for (const o of s.items) if (o.mine && (o.id === s.holding || this.#isAbout(`thing:${o.id}`, c))) this.#meets(`thing:${o.id}`, s, now, false, true)
    for (const i of this.#f.all) {
      if (!this.#isAbout(i.about, c) || (GOING.has(c.name) || (LOOKING.has(c.name) && (i.found.length || /^(You look for|There is no|You know no)|too far away|You hold |There (is|are) no /.test(c.result))))) continue
      const { text, is } = this.#says(c) ?? {}
      if (this.#rests(i, now)) i.woke = now
      if (!text || !is) continue
      if (i.heard?.includes(is)) i.same++; else { i.found = [...i.found, text].slice(-FOUND); i.heard = [...i.heard ?? [], is].slice(-HEARD); i.fed = now; i.same = 0 }
      this.#keep()
    }
  }
  /** What came of it, in one or two sentences. */
  #says({ result, news, failed }: Came): { text: string; is: string } | undefined {
    const deeds = news.filter(t => isDeed('', t)), made = failed ? undefined : deeds.find(t => /^(Found out|Made|Built)\b/.test(t)), tried = deeds.find(t => /^Tried to /.test(t)), answer = without(result.replace(/^You walked? to [^.]*\. /, '').replace(/ You still hold [^.]*\./, ''))
    const text = plainly(made ? `You ${didOf(made.replace(/^(Found out how [^:]+): .*/, '$1'))}.` : tried ? `You ${didOf(tried.replace(/\. It did not work$/, ''))}. ${answer}` : answer, 190) ?? plainly(answer, 190)
    return !text ? undefined : { text, is: (made ? text : answer).toLowerCase().replace(NUMBER, '').replace(/[^\p{L}]+/gu, ' ').trim() } // the same answer with another thing is the same result
  }

  // ---- what comes to his mind

  /** What he perceives of it now: here is all that he reads of this moment. */
  #isNear(key: string, here: string): boolean {
    const s = this.#b.state, id = idOf(key), at = this.#at_(key)
    return at ? Math.hypot(at[0] - s.x, at[1] - s.z) < 12 : kindOf(key) === 'act' ? !!this.#untried(id) : kindOf(key) !== 'deed' && this.#names(key).some(n => here.includes(n))
  }
  #at_(key: string): readonly [number, number] | undefined { const s = this.#b.state, id = idOf(key), o = kindOf(key) === 'thing' ? s.items.find(i => i.id === id) ?? s.built.find(b => b.id === id) : undefined; return o ? [o.x, o.z] : kindOf(key) === 'place' ? knownPlaces(s).find(p => p.id === id)?.at : undefined }
  /** Something here with which he never did this act, as far as he remembers. */
  #untried(act: string): string | undefined {
    const had = [...Object.keys(this.#b.grown?.drives?.file.used ?? {}).flatMap(k => (k.startsWith(`try ${act} `) || k.startsWith(`own ${act} `) ? k.split(' ').slice(2).join(' ').split(',') : [])), ...this.#b.state.ways.filter(w => w.by === act).flatMap(w => w.of)]
    return Object.entries(this.#b.tries?.().have() ?? {}).find(([k, n]) => n > 0 && STUFF[k] && !stuff(k).food && !stuff(k).tool && !had.includes(k))?.[0]
  }
  #now(i: Interest, here: string): string {
    const s = this.#b.state, id = idOf(i.about), at = this.#at_(i.about), kind = kindOf(i.about)
    if (kind === 'thing' && s.holding === id) return 'You hold it now.'
    if (at) { const d = Math.hypot(at[0] - s.x, at[1] - s.z); return kind === 'place' ? (d < 4 ? 'You are there now.' : d < 40 ? `It is ${d < 12 ? howFar(d) : 'some way off'}, ${sideOf(s, ...at)}.` : '') : d < 12 ? `It lies ${howFar(d)}, ${sideOf(s, ...at)}.` : d < 40 ? `It lies some way off, ${sideOf(s, ...at)}.` : '' }
    if (kind === 'act') { const k = this.#untried(id); return k ? `Here ${/[^s]s$/.test(plainOf(k)) ? 'are' : 'is'} ${plainOf(k)}, and you do not remember that you ever did it with that.` : '' }
    return kind === 'animal' && this.#isNear(i.about, here) ? 'It is near you now.' : ''
  }
  /** One of his questions, with what last came of it and what is true here. Once in the morning, and then at most every three hours, when he is well and not afraid. lines: what he reads of this moment. It counts only after came(). */
  passing(lines: readonly string[]): { text: string; came(): void } | undefined {
    const s = this.#b.state, now = this.#b.now(), f = this.#f, today = dayNumber(s.born, now), here = lines.join(' ').toLowerCase()
    if (s.body.sick || s.body.fear >= 25 || (this.#b.grown?.needs?.all[0]?.step ?? 0) >= 2 || now - f.told < APART) return
    if ((!f.told || dayNumber(s.born, f.told) !== today) && !/morning/.test(partOfDay(now)) && now - f.told < DAY) return // the day begins with one, and not in the night
    const all = this.awake.filter(i => this.nameOf(i.about)).map(i => ({ i, near: this.#isNear(i.about, here) })).sort((a, b) => Number(b.near) - Number(a.near) || (a.i.told ?? 0) - (b.i.told ?? 0)), it = (all.find(o => o.near && o.i.told !== f.told) ?? all.find(o => o.i.told !== f.told) ?? all[0])?.i
    if (!it) return
    const last = it.found.at(-1), did = f.met[it.about]?.did, none = kindOf(it.about) === 'thing' && !did ? 'You do not remember that you ever tried anything with it.' : 'Nothing has come of it yet.'
    const text = [`You wondered ${toHim(it.question)}.`, last ? (it.same >= SAME ? `It was the same each time: ${low(last)}` : `This came of it last: ${low(last)}`) : none, this.#now(it, here)].filter(Boolean).join(' ')
    return { text, came: () => { it.told = f.told = now; this.#keep() } }
  }
  /** Does something of his interests lie or stand here, so that a usual round stops? Once in a day for each. not: the thing to which he goes. */
  stops(s: State, now: number, not = ''): string | undefined {
    if (s.body.sick || (this.#b.grown?.needs?.all[0]?.step ?? 0) >= 2) return
    const i = this.awake.find(i => { const at = kindOf(i.about) === 'thing' ? this.#at_(i.about) : undefined; return !!at && s.holding !== idOf(i.about) && idOf(i.about) !== not && Math.hypot(at[0] - s.x, at[1] - s.z) < 4 && dayNumber(s.born, this.#f.stopped[i.about] ?? 0) !== dayNumber(s.born, now) && this.nameOf(i.about) })
    if (!i) return
    this.#f.stopped = { ...Object.fromEntries(Object.entries(this.#f.stopped).filter(([k]) => this.#f.all.some(o => o.about === k))), [i.about]: now }; this.#keep()
    return this.nameOf(i.about)
  }

  // ---- the night

  /** What he wonders about already, for the dream. */
  forNight(): Seed[] {
    return this.#f.all.flatMap(i => { const name = this.nameOf(i.about); return name ? [{ key: i.about, name, text: [`You wondered ${toHim(i.question)}.`, i.found.length ? `This came of it: ${i.found.join(' ')}` : 'Nothing has come of it yet.', i.same >= SAME && 'It was the same each time.', this.#rests(i, this.#b.now()) && 'It has not been in your head for some days.'].filter(Boolean).join(' ') }] : [] })
  }
  /** What held him more than once, at most six. said: his own words of the day. dropped: what he wanted or began, and gave up. tried: did he try something with the thing of this name? likes: what taste.ts says that he likes. */
  seeds({ said, dropped, tried, likes }: { said: readonly string[]; dropped: readonly string[]; tried: (name: string) => boolean; likes: ReadonlySet<string> }): Seed[] {
    const f = this.#f, s = this.#b.state, d = this.#b.grown?.drives, now = this.#b.now(), liked = new Set(d ? likedActs(d.file).filter(a => (ACTIONS as readonly string[]).includes(a)).map(a => `act:${a}`) : [])
    const own = s.items.filter(i => i.mine).map(i => `thing:${i.id}`), keys = [...new Set([...Object.keys(f.met), ...liked, ...own, ...Object.keys(d?.file.used ?? {}).flatMap(k => keyOf(k, s) ?? [])])].filter(k => !f.all.some(i => i.about === k))
    const about = (texts: readonly string[], key: string) => { const names = this.#names(key); return kindOf(key) === 'act' ? undefined : texts.findLast(t => names.some(n => new RegExp(`\\b${n.replace(/[^\p{L}\p{N} ]/gu, '.')}\\b`, 'iu').test(t))) }
    const wonders = said.flatMap(t => t.split(/(?<=[.!?])\s+/)).filter(t => (/\bI wonder\b/i.test(t) || /\?$/.test(t)) && t.length < 160 && !aboutNeed(t, 'food') && !MEAL.test(t))
    return keys.flatMap(key => {
      const name = this.nameOf(key), m = f.met[key], kind = kindOf(key); if (!name) return []
      const asked = about(wonders, key), left = about(dropped.filter(t => !aboutNeed(t, 'food')), key), idle = kind === 'thing' && own.includes(key) && !m?.did && !tried(bare(name)), often = (m?.days.length ?? 0) >= 2
      const facts = [asked && `Your words were: "${asked.replace(/"/g, "'")}"`, left && `You wanted something with it and let it go: ${left.replace(/[\s.]+$/, '')}.`, idle && 'It is yours, and you do not remember that you ever tried anything with it.', liked.has(key) && 'After this you felt better than before.', likes.has(key) && 'You like it.', often && (kind === 'act' ? 'Your paws did it on more than one day, and no need drove them.' : kind === 'person' ? 'You heard this voice on more than one day.' : kind === 'deed' && name.startsWith('to ') ? 'You did it on more than one day, and no need drove you.' : 'You met it on more than one day, and no need drove you there.')].filter((t): t is string => !!t)
      return facts.length ? [{ key, name, text: facts.slice(0, 2).join(' '), worth: (asked ? 4 : 0) + (left ? 3 : 0) + (idle ? 2.5 : 0) + (liked.has(key) ? 3 : 0) + (likes.has(key) ? 2 : 0) + (often ? 1 : 0) - (kind === 'place' ? 0.5 : 0) - (kind === 'stuff' ? 1.5 : 0) - (now - (m?.at ?? 0) > RESTS ? 0.5 : 0) }] : []
    }).sort((a, b) => b.worth - a.worth).slice(0, SEEDS).map(({ key, name, text }) => ({ key, name, text }))
  }
  /** What his dream chose: a new one, or the next question about one that he has. false: it is made of nothing that happened, the words cannot reach him, or there is no room. known: is this made of what he knows? */
  choose(key: string, says: string, question: string, known: (text: string) => boolean): boolean {
    const now = this.#b.now(), name = this.nameOf(key), had = this.#f.all.find(i => i.about === key), of = words(`${name} ${idOf(key).replace(/[^a-z]+/gi, ' ')}`)
    const q = plainly(question.replace(/^\s*I wonder(?:ed)?\s+/i, ''), LONG)?.replace(/\.$/, ''), w = plainly(says, LONG)
    if (!name || !q || !w || !ASKS.test(q) || !known(q) || ADVICE.test(q.replace(/\bcould\b/g, '')) || MEAL.test(q) || !mayReachHim(`You wondered ${toHim(low(q))}.`) || ![...words(`${q} ${w}`)].some(x => of.has(x))) return false
    if (had) { if (had.question === low(q)) return false; Object.assign(had, { question: low(q), words: w, same: 0, woke: now }) } else {
      const room = this.#f.all.length < MOST ? undefined : this.#f.all.filter(i => now - Math.max(i.fed, i.born, i.woke ?? 0) >= NEW_AGAIN).sort((a, b) => a.fed - b.fed)[0]
      if (this.#f.all.length >= MOST && !room) return false
      this.#f.all = [...this.#f.all.filter(i => i !== room), { about: key, words: w, question: low(q), found: [], born: now, fed: now, same: 0 }]
    }
    this.#keep(); return true
  }

  tell(): Fact[] { return [] } // it comes to his mind by itself, see passing()
  told(): void {}
  /** For so long nobody was there for him, so all of it stays as near as it was. */
  held(by: number): void {
    if (!(by > 0)) return
    const f = this.#f
    for (const i of f.all) { i.born += by; i.fed += by; if (i.told) i.told += by; if (i.woke) i.woke += by }
    f.met = Object.fromEntries(Object.entries(f.met).map(([k, m]) => [k, { ...m, at: m.at + by }])); if (f.told) f.told += by
    f.stopped = Object.fromEntries(Object.entries(f.stopped).map(([k, at]) => [k, at + by])); if (this.#at) this.#at += by
    if (f.all.length || Object.keys(f.met).length) this.#keep()
  }
  wentBack(now: number, by: number): void { this.#f = setBack(this.#f, now, by); this.#at = undefined; this.#used = undefined; this.#keep() }
  close(): void {}
  #keep() { saveLater(this.#file, this.#f) }
}
