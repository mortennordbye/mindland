/**
 * How he wants his place to be: place.json in the folder of his life. Only with "order".
 * His dream says it, one piece at a time: a thing, and where it belongs at his house. The pieces stay from night to night until they are so, so it is a plan for weeks.
 * The world sees what is done, and never his word. By day he hears at most two times what he wanted and where the thing is. It leads no wish and gives no advice.
 */
import { join } from 'node:path'
import { DAY, dayOf, HOUR, hourOf, LIGHT } from '../shared/clock.ts'
import { namesIn, plainOf, stuff, whichOf, type FormName } from '../shared/craft.ts'
import { homesOf, type Built, type Home } from '../shared/made.ts'
import { called as calledOf } from '../shared/names.ts'
import { MATERIALS } from '../shared/nature.ts'
import { isLight } from '../shared/seasons.ts'
import { isDeed } from '../shared/speech.ts'
import type { State } from '../shared/state.ts'
import { hisHeaps } from '../shared/store.ts'
import { words } from './alike.ts'
import { called, LOOKS, wantsOf } from './begun.ts'
import { atEase, yours } from './feels.ts'
import { loadPart, saveLater } from './keep.ts'
import type { Body } from './making.ts'
import type { Fact, Lends, Part } from './part.ts'
import { setBack } from './pause.ts'
import { GONE, halfWide, houseOf, sayWhere, spotsOf, WHERE, whereAt, type Spot, type Where } from './place.ts'
import { sayable } from './sayable.ts'

/** What a word of his means in the world. stuff: a kind of it. thing: one that he built, by its name. find: something that he found. make: a thing that he can make, and has not. more: he has one, and wants another one. shelter: his old one. */
export type Meant = { kind: 'stuff' | 'thing' | 'find' | 'make' | 'shelter'; of: string; more?: true }
/** One thing that he wants somewhere. home: at which house. done: since when it is so. had: with more, how many he had then, and how many of them there. told: when he last heard what he wanted, in the words of last, and same: so many times in these words. heard: when he heard that it is done. ended: nothing came of it, or he wanted it in another place. */
export type Piece = Meant & { id: number; where: Where; home: string; at: number; had?: { all: number; there: number }; told?: number; last?: string; same?: number; done?: number; heard?: number; ended?: number }
type File = { v: 1; all: Piece[]; night?: number } // night: when a dream last read them

export const MY_PLACE = 'my_place', WANTED = 'How you want your place to be:'
export const MOST_OPEN = 6, MOST_NEW = 3, LASTS = 21 * DAY
const KEPT = 20, A_DAY = 2, APART = 4 * HOUR, FRESH = 7 * DAY, WAITS = [1, 2, 4, 7], DUSK = 17, AT_WORK = HOUR // KEPT: so many that are over stay in the file. FRESH: so long he can hear that it is done. WAITS: days between the same words, when nothing changed. AT_WORK: so long after he worked on a building he has his mind there
const text = (description: string) => ({ type: 'string', description })
/** What stands in the form of the night. It asks only for what is new, so that what he wanted before stays. */
export const placeForm = (where: readonly Where[]) => ({
  type: 'array', description: 'What shall be different at your place from before: one thing or one kind of stuff in each, and where it belongs. What you wanted already stays as it is when you do not name it. It can be empty.',
  items: { type: 'object', required: ['what', 'where'], additionalProperties: false, properties: { what: text('The thing or the stuff, by its name.'), where: { type: 'string', enum: [...where], description: `Where it belongs.${where.includes(GONE) ? ' "gone" is for what you do not want to have there at all.' : ''}` } } },
})

const bare = (t: string) => t.replace(/^(the|my|your|an?) /i, ''), many = (t: string) => /[^s]s$/.test(t) && !/grass$/.test(t)
const AROUND = 9 // metres from the middle of the house: his rack and his fire belong to it
const near = (h: Home) => (o: { x: number; z: number }) => Math.hypot(o.x - h.x, o.z - h.z) < AROUND, isHome = (b: Built, h: Home) => !b.site && !b.held && b.what !== 'mailbox' && near(h)(b)
// ---- a thing that he wants and has not. It stands there when it is made, or it lies in a heap, so both count

/** What his word can become, and the word for it. A pot is soft first and dries, and his blanket can be woven or of cloth. */
const ONE_OF: Record<string, { is: readonly string[]; say: string }> = { 'soft pot': { is: ['soft pot', 'dry pot', 'pot'], say: 'clay pot' }, 'some blanket': { is: ['woven blanket', 'cloth blanket'], say: 'blanket' }, 'some cloak': { is: ['woven cloak', 'cloth cloak'], say: 'cloak' }, 'some bed': { is: ['bed', 'bed of leaves'], say: 'bed' }, mat: { is: ['bed of leaves'], say: 'mat' } }
const kindsOf = (of: string) => ONE_OF[of]?.is ?? [of], OF_A_HOME = new Set(['frame', 'cover', 'post', 'beams', 'floor', 'door', 'wall', 'roof', 'steps', 'some roof', 'some shelter'])
/** Is it one of those? What he put together himself goes by the name that he gave it. */
const isOne = (b: Built, of: string) => kindsOf(of).includes(b.what) || ((b.what === 'own' || b.what === 'figure') && (n => n === of || (of === 'mat' && /\bmats?\b/.test(b.name)))(namesIn(b.name).find(o => o.first)?.what))
/** All of them at his place: the spots of each, and how many he has in his paws. */
function onesOf(s: State, h: Home, of: string): { spots: Spot[][]; paws: number } {
  const spots = s.built.filter(b => isHome(b, h) && b.left <= 0 && isOne(b, of)).map(b => spotsOf(s, h, b, halfWide(b)))
  for (const o of hisHeaps(s).filter(near(h))) for (const k of kindsOf(of)) for (let n = o.has[k]?.n ?? 0; n > 0; n--) spots.push(spotsOf(s, h, o))
  return { spots, paws: kindsOf(of).reduce((n, k) => n + (s.carry[k]?.n ?? 0), 0) + s.built.filter(b => b.held && isOne(b, of)).length }
}

const ANOTHER = /\b(second|third|another|one more|extra)\b|(?<!\b(my|the|your|this|that) )\bnew\b/i
/** What he means, asked of the same functions that his acts use. undefined: the world does not know it at his place. */
export function meant(said: string, s: State, h: Home): Meant | undefined {
  const spaced = ` ${said.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim()} `, more = ANOTHER.exec(said)?.[0].toLowerCase(), within = (names: string[]) => (n => (n && (!more || n.toLowerCase().includes(more)) ? n : undefined))(calledOf(names.map(name => ({ name })), said, () => 0)?.name ?? names.filter(n => spaced.includes(` ${bare(n).toLowerCase()} `)).sort((a, b) => b.length - a.length)[0]) // as #things() in trying.ts: his words hold the whole name. "A second table" is not the one that he has
  const mine = s.built.filter(b => isHome(b, h) || (b.held && !b.site)), thing = within([...new Set(mine.map(called))])
  if (thing) return { kind: 'thing', of: thing }
  const find = within(s.items.filter(i => near(h)(i) || i.id === s.holding).map(i => i.name))
  if (find) return { kind: 'find', of: find }
  if (/\b(shelter|lean to)\b/.test(spaced) && shelters(s, h).length) return { kind: 'shelter', of: 'shelter' }
  const word = namesIn(said).find(o => o.first)?.what, make = word === 'some bed' && /\b(mats?|rugs?|carpet)\b/.test(spaced) ? 'mat' : word, can = make && !OF_A_HOME.has(make)
  if (more && can) { const { spots, paws } = onesOf(s, h, make); return { kind: 'make', of: make, ...(spots.length + paws > 0 && { more: true as const }) } }
  const has = new Set([...hisHeaps(s).filter(near(h)).flatMap(o => Object.keys(o.has)), ...Object.keys(s.carry)]), k = whichOf(said, k => has.has(k))?.what
  if (k && (has.has(k) || (MATERIALS as readonly string[]).includes(k) || s.heaps.some(o => o.has[k]))) return { kind: 'stuff', of: k }
  if (!can) return
  const own = mine.find(b => isOne(b, make)), lies = kindsOf(make).find(k => has.has(k))
  return own ? { kind: 'thing', of: called(own) } : lies ? { kind: 'stuff', of: lies } : { kind: 'make', of: make }
}
/** Does he speak of the same as before? What he wanted to have can be there by now, and then his word means the real one. */
function same(p: Piece, is: Meant, s: State): boolean {
  if (!p.more !== !is.more) return false
  if (p.kind === is.kind) return p.of === is.of
  const [make, has] = p.kind === 'make' ? [p, is] : [is, p]
  return make.kind === 'make' && (has.kind === 'stuff' ? kindsOf(make.of).includes(has.of) : has.kind === 'thing' && (has.of === make.of || s.built.some(b => called(b) === has.of && isOne(b, make.of))))
}
const shelters = (s: State, h: Home) => homesOf(s.built).filter(o => o.kind === 'shelter' && near(h)(o))
const an = (t: string) => `${/^[aeiou]/.test(t) ? 'an' : 'a'} ${t}`
const name = (p: Meant) => (p.kind === 'stuff' ? `the ${plainOf(p.of)}` : p.kind === 'find' ? `the ${bare(p.of)}` : p.kind === 'shelter' ? 'your shelter' : p.kind === 'make' ? (t => (p.more ? `another ${t}` : an(t)))(ONE_OF[p.of]?.say ?? LOOKS[p.of as FormName] ?? (stuff(p.of) as { one: string } | undefined)?.one ?? p.of) : yours({ name: p.of } as Built))

/** Where it is now. so: it is as he wanted. part: of stuff, not all of it lies there. one: there is only one of it. says: one sentence about it, when there is something to say. */
function look(p: Piece, s: State, h: Home): { so: boolean; part?: boolean; one?: boolean; says?: string } {
  const gone = p.where === GONE, at = (spots: readonly Spot[] | undefined) => spots?.[0] && sayWhere(h, spots[0]), there = (spots: readonly string[]) => spots.includes(p.where)
  if (p.kind === 'stuff') {
    const lots = many(plainOf(p.of)), one = stuff(p.of).one, by = new Map<string, number>(), heaps = hisHeaps(s).filter(o => near(h)(o) && (o.has[p.of]?.n ?? 0) > 0), paws = s.carry[p.of]?.n ?? 0, all = heaps.reduce((n, o) => n + o.has[p.of]!.n, paws) // his paws count wherever he is: what he took with him does not lie there
    let here = 0
    for (const o of heaps) { const spots = spotsOf(s, h, o), n = o.has[p.of]!.n; if (there(spots)) here += n; else by.set(at(spots) ?? '', (by.get(at(spots) ?? '') ?? 0) + n) }
    const [spot, n] = [...by].sort((a, b) => b[1] - a[1])[0] ?? [], hung = heaps.every(o => o.in)
    const says = !all ? undefined : paws * 2 > all ? `You have ${lots ? 'them' : 'it'} in your paws.` : !spot ? undefined : all === 1 ? `${an(one).replace(/^a/, 'A')} ${hung ? 'is' : 'lies'} ${spot}.` : n === all ? `${lots ? `They ${hung ? 'are' : 'lie'}` : `It ${hung ? 'is' : 'lies'}`} ${spot}.` : `${n! * 2 > all ? 'Most' : 'Some'} of ${lots ? `them ${hung ? 'are' : 'lie'}` : `it ${hung ? 'is' : 'lies'}`} ${spot}.`
    return { so: gone ? !all : here * 2 > all, part: here < all, one: all === 1, ...(says && { says }) }
  }
  if (p.kind === 'make') {
    const { spots, paws } = onesOf(s, h, p.of), here = spots.filter(there).length, now = at(spots.find(o => !there(o)))
    return { so: !gone && here > (p.had?.there ?? 0) && spots.length + paws > (p.had?.all ?? 0), ...(!p.more && (paws || now) && { says: paws ? 'You have it in your paws.' : `It is ${now}.` }) }
  }
  const mine = s.built.filter(b => p.kind === 'thing' && !b.site && called(b) === p.of), home = mine.filter(b => isHome(b, h))
  const spots = p.kind === 'find' ? s.items.filter(i => i.name === p.of && i.id !== s.holding && near(h)(i)).map(i => spotsOf(s, h, i)) : p.kind === 'shelter' ? shelters(s, h).map(o => spotsOf(s, h, o, 0, false)) : home.filter(b => b.left <= 0).map(b => spotsOf(s, h, b, halfWide(b))), now = at(spots.find(o => !there(o)))
  if ((gone || !spots.some(there)) && (mine.some(b => b.held) || (p.kind === 'find' && s.items.some(i => i.name === p.of && i.id === s.holding)))) return { so: false, says: 'You have it in your paws.' } // what he only lifted is not gone
  return { so: gone ? !spots.length && !home.length : spots.some(there), ...(now && { says: `It is ${now}.` }) }
}
const wants = (p: Piece, h: Home) => (p.where === GONE ? `You want ${name(p)} gone from your place.` : `You want ${name(p)} ${sayWhere(h, p.where)}.`)
function isSo(p: Piece, h: Home, is: { part?: boolean; one?: boolean }): string {
  const n = name(p), its = p.kind === 'make' ? n.replace(/^an? /, 'the ') : p.kind === 'stuff' && is.one ? `the ${stuff(p.of).one}` : p.kind === 'stuff' && is.part ? `most of ${n}` : n, big = its[0]!.toUpperCase() + its.slice(1)
  if (p.where === GONE) return p.kind === 'stuff' ? `No ${plainOf(p.of)} ${many(plainOf(p.of)) ? 'lie' : 'lies'} at your place any more, as you wanted.` : `${big} is not at your place any more, as you wanted.`
  return `${big} ${p.kind === 'stuff' && !is.one && many(plainOf(p.of)) ? 'are' : 'is'} ${sayWhere(h, p.where)}, as you wanted.`
}
/** What he wants and where the thing is, in one line. What is not there yet, or nowhere that has a word, is only what he wants. */
const line = (p: Piece, s: State, h: Home) => sayable([wants(p, h), look(p, s, h).says].filter(Boolean).join(' '))

/** His paws or his mind are at a building: he worked on one a short time ago, or he carries something that goes into an open one. */
function builds(s: State, now: number): boolean {
  if (s.activity.kind === 'work' || s.activity.kind === 'try' || s.events.some(e => now - e.at < AT_WORK && isDeed(/^(Built|Finished|Worked on|Mended|Took .* apart)\b/, e.text))) return true
  const has = Object.fromEntries(Object.entries(s.carry).map(([k, b]) => [k, b.n]))
  return Object.keys(has).length > 0 && s.built.some(b => b.left > 0 && !b.held && b.what !== 'mailbox' && Math.hypot(b.x - s.x, b.z - s.z) < 25 && wantsOf(b.what as FormName, has, b).open.some(o => o.fits.length))
}

const isPiece = (v: unknown): v is Piece => { const p = v as Piece | null; return !!p && typeof p === 'object' && Number.isFinite(p.id) && Number.isFinite(p.at) && typeof p.of === 'string' && typeof p.home === 'string' && (WHERE as readonly unknown[]).includes(p.where) && ['stuff', 'thing', 'find', 'make', 'shelter'].includes(p.kind) && [p.told, p.same, p.heard, p.done, p.ended, p.had?.all, p.had?.there].every(t => t === undefined || Number.isFinite(t)) && (p.kind !== 'stuff' || !!stuff(p.of)) }
const read = (file: string): File => { const f = loadPart<File>(file); return f?.v === 1 && Array.isArray(f.all) ? { v: 1, all: f.all.filter(isPiece), ...(Number.isFinite(f.night) && { night: f.night! }) } : { v: 1, all: [] } }

export class Picture implements Part {
  readonly name = 'order'
  #file: string
  #f: File
  #b: Body
  constructor(l: Lends) { this.#b = l.body; this.#file = join(l.dir, 'place.json'); this.#f = read(this.#file) }
  #set(f: Partial<File>): void {
    const all = f.all ?? this.#f.all, over = all.filter(p => p.done || p.ended).sort((a, b) => (b.done ?? b.ended!) - (a.done ?? a.ended!)).slice(0, KEPT)
    this.#f = { ...this.#f, ...f, all: all.filter(p => !(p.done || p.ended) || over.includes(p)) }; saveLater(this.#file, this.#f)
  }
  #change(p: Piece, to: Partial<Piece>): void { this.#set({ all: this.#f.all.map(o => (o.id === p.id ? { ...o, ...to } : o)) }) }
  /** All of this life. What he wanted before a death is not his any more. */
  #mine(s: State): Piece[] { const from = Math.max(s.born, s.back.at(-1)?.at ?? 0); return this.#f.all.filter(p => p.at >= from) }
  /** What he still wants, the oldest first. */
  open(s = this.#b.state): Piece[] { return this.#mine(s).filter(p => !p.done && !p.ended) }

  /** What came to be as he wanted it, the newest first. Where it lies is the place of it from then on, see spots.ts. */
  done(s = this.#b.state): Piece[] { return this.#mine(s).filter(p => p.done && !p.ended).sort((a, b) => b.id - a.id) }

  // ---- what the world sees

  pulse(s: State, now: number): void {
    for (const p of this.open(s)) {
      const h = homesOf(s.built).find(h => h.id === p.home)
      if (!h || now - p.at >= LASTS) this.#change(p, { ended: now }) // his house is gone, or nothing came of it
      else if (look(p, s, h).so) this.#change(p, { done: now })
    }
  }

  // ---- what he hears by day

  /** One line at most, at home, by day, when nothing presses and he does not build: two times a day, hours apart. What is done comes first and once, while it is so. What he wants is not the same piece both times, and the same words wait longer each time. */
  tell(s: State, now: number): Fact[] {
    const at = (p: Piece) => { const h = homesOf(s.built).find(h => h.id === p.home); return h && near(h)(s) ? h : undefined }, mine = this.#mine(s)
    const t = hourOf(now), told = mine.flatMap(p => [p.told, p.heard]).filter(t => t !== undefined), today = told.filter(t => dayOf(t) === dayOf(now))
    if (s.activity.kind === 'sleep' || t < LIGHT || t >= DUSK || !isLight(now, s) || today.length >= A_DAY || told.some(t => now - t < APART) || !atEase(s, now) || builds(s, now)) return []
    for (const p of mine) { const h = p.done && !p.ended && !p.heard && now - p.done < FRESH ? at(p) : undefined, is = h && look(p, s, h); if (is?.so) return [{ key: `place so ${p.id}`, text: sayable(isSo(p, h!, is)), weight: 0.7 }] }
    const due = (p: Piece, h: Home) => { const days = p.told === undefined ? Infinity : dayOf(now) - dayOf(p.told); return days > 0 && (days >= WAITS[Math.min(p.same ?? 1, WAITS.length) - 1]! || line(p, s, h) !== p.last) }
    const p = mine.filter(p => !p.done && !p.ended && at(p) && due(p, at(p)!)).sort((a, b) => (a.told ?? 0) - (b.told ?? 0) || a.at - b.at)[0]
    return p ? [{ key: `place ${p.id}`, text: line(p, s, at(p)!), weight: 0.45, again: APART / HOUR }] : []
  }
  told(keys: readonly string[], now: number): void {
    for (const p of this.#f.all) { if (keys.includes(`place so ${p.id}`)) this.#change(p, { heard: now }); const s = this.#b.state, h = keys.includes(`place ${p.id}`) && homesOf(s.built).find(h => h.id === p.home), last = h && line(p, s, h); if (last) this.#change(p, { told: now, last, same: p.last === last ? (p.same ?? 1) + 1 : 1 }) }
  }

  // ---- his night

  /** For the dream: each piece that is open with where it is now, and what came to be since the last one. */
  forNight(s: State): string[] {
    const h = houseOf(s)
    return !h ? [] : this.#mine(s).filter(p => p.home === h.id).flatMap(p => (p.ended ? [] : !p.done ? [line(p, s, h)] : p.done > (this.#f.night ?? 0) && look(p, s, h).so ? [sayable(isSo(p, h, look(p, s, h)))] : []))
  }
  /** What the dream says. The same piece again changes nothing, and the same thing in another place takes the place of the old one. With six open there is no room for a new one, so that it stays a plan for weeks. What is so already, or what the world does not know, is no piece. It gives what is new, for the log. */
  takes(said: unknown, s: State, now: number): string[] {
    const h = houseOf(s), may: readonly unknown[] = h ? whereAt(h) : [], out: string[] = []
    const all = (h && Array.isArray(said) ? said.slice(0, MOST_NEW) as ({ what?: unknown; where?: unknown } | null)[] : []).flatMap(o => { const is = typeof o?.what === 'string' && may.includes(o.where) ? meant(o.what, s, h!) : undefined; return is ? [{ is, where: o!.where as Where }] : [] })
    for (const { is, where } of all) {
      const open = this.open(s), had = open.find(p => p.home === h!.id && same(p, is, s)), has = is.more && onesOf(s, h!, is.of), p: Piece = { ...is, id: Math.max(Math.floor(now / 1000), ...this.#f.all.map(p => p.id)) + 1, where, home: h!.id, at: now, ...(has && { had: { all: has.spots.length + has.paws, there: has.spots.filter(o => o.includes(where as Spot)).length } }) } // the number comes from the time, so that none comes again after a broken file
      if (had?.where === p.where) continue
      const so = look(p, s, h!).so
      if (had) this.#change(had, { ended: now })
      if (so || (p.where === GONE && p.kind === 'make')) continue
      if (!had && open.length >= MOST_OPEN) continue
      this.#set({ all: [...this.#f.all, p] }); out.push(this.#short(p))
    }
    this.#set({ night: now })
    return out
  }
  /** Does he name one of them for a day? He must say the thing, and where it goes. */
  named(job: string): number | undefined {
    const has = words(job), is = (t: string) => { const w = [...words(t)]; return w.length > 0 && w.every(k => has.has(k)) }
    return this.open().find(p => is(bare(name(p)).replace(/^another /, '')) && (p.where === GONE ? /\b(away|apart|out|gone|rid)\b/i.test(job) : is(p.where.replace(/^(inside|outside)?( ?by)? ?(the )?|^beside the /g, '').replace(/ wall$/, ''))))?.id
  }
  /** That one is over. */
  over(id: number): boolean { return !this.open().some(p => p.id === id) }

  // ---- for the window

  #short(p: Piece): string { const t = p.where === GONE ? `No ${bare(name(p))}` : `${bare(name(p))} ${p.where}`; return sayable(t[0]!.toUpperCase() + t.slice(1)) }
  /** Open ones first, then what came to be lately. */
  forOwner(): { text: string; done: boolean }[] {
    const s = this.#b.state, now = this.#b.now(), so = this.#mine(s).filter(p => p.done && !p.ended && now - p.done < LASTS / 3).sort((a, b) => b.done! - a.done!).slice(0, 3)
    return [...this.open(s), ...so].map(p => ({ text: this.#short(p), done: !!p.done }))
  }

  held(by: number): void { if (by > 0 && this.#f.all.length) this.#set({ all: this.#f.all.map(p => ({ ...p, ...(!p.done && !p.ended && { at: p.at + by }), ...(p.told !== undefined && { told: p.told + by }), ...(p.heard !== undefined && { heard: p.heard + by }) })) }) }
  wentBack(now: number, by: number): void { if (this.#f.all.length) this.#set(setBack(this.#f, now, by)) }
  close(): void { /* nothing of it runs */ }
}
