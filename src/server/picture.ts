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
import { GONE, halfWide, houseOf, sayWhere, spotOf, WHERE, whereAt, type Where } from './place.ts'
import { sayable } from './sayable.ts'

/** What a word of his means in the world. stuff: a kind of it. thing: one that he built, by its name. find: something that he found. make: a thing that he can make, and has not. shelter: his old one. */
export type Meant = { kind: 'stuff' | 'thing' | 'find' | 'make' | 'shelter'; of: string }
/** One thing that he wants somewhere. home: at which house. done: since when it is so. told: when he heard what he wanted. heard: he knows that it is done. ended: nothing came of it, or he wanted it in another place. */
export type Piece = Meant & { id: number; where: Where; home: string; at: number; told?: number; done?: number; heard?: true; ended?: number }
type File = { v: 1; all: Piece[]; night?: number } // night: when a dream last read them

export const MY_PLACE = 'my_place', WANTED = 'How you want your place to be:'
export const MOST_OPEN = 6, MOST_NEW = 3, LASTS = 21 * DAY
const KEPT = 20, A_DAY = 2, APART = 4 * HOUR, FRESH = 2 * DAY, DUSK = 17, AT_WORK = HOUR // KEPT: so many that are over stay in the file. FRESH: so long he can hear that it is done. AT_WORK: so long after he worked on a building he has his mind there
const text = (description: string) => ({ type: 'string', description })
/** What stands in the form of the night. It asks only for what is new, so that what he wanted before stays. */
export const placeForm = (where: readonly Where[]) => ({
  type: 'array', description: 'What shall be different at your place from before: one thing or one kind of stuff in each, and where it belongs. What you wanted already stays as it is when you do not name it. It can be empty.',
  items: { type: 'object', required: ['what', 'where'], additionalProperties: false, properties: { what: text('The thing or the stuff, by its name.'), where: { type: 'string', enum: [...where], description: `Where it belongs.${where.includes(GONE) ? ' "gone" is for what you do not want to have there at all.' : ''}` } } },
})

const bare = (t: string) => t.replace(/^(the|my|your|an?) /i, ''), many = (t: string) => /[^s]s$/.test(t) && !/grass$/.test(t)
const AROUND = 9 // metres from the middle of the house: his rack and his fire belong to it
const near = (h: Home) => (o: { x: number; z: number }) => Math.hypot(o.x - h.x, o.z - h.z) < AROUND, isHome = (b: Built, h: Home) => !b.site && !b.held && b.what !== 'mailbox' && near(h)(b)
/** What he means, asked of the same functions that his acts use. undefined: the world does not know it at his place. */
export function meant(said: string, s: State, h: Home): Meant | undefined {
  const spaced = ` ${said.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim()} `, within = (names: string[]) => calledOf(names.map(name => ({ name })), said, () => 0)?.name ?? names.filter(n => spaced.includes(` ${bare(n).toLowerCase()} `)).sort((a, b) => b.length - a.length)[0] // as #things() in trying.ts: his words hold the whole name
  const thing = within([...new Set(s.built.filter(b => isHome(b, h)).map(called))])
  if (thing) return { kind: 'thing', of: thing }
  const find = within(s.items.filter(near(h)).map(i => i.name))
  if (find) return { kind: 'find', of: find }
  if (/\b(shelter|lean to)\b/.test(spaced) && shelters(s, h).length) return { kind: 'shelter', of: 'shelter' }
  const has = new Set([...hisHeaps(s).filter(near(h)).flatMap(o => Object.keys(o.has)), ...(near(h)(s) ? Object.keys(s.carry) : [])]), k = whichOf(said, k => has.has(k))?.what
  if (k && (has.has(k) || (MATERIALS as readonly string[]).includes(k) || s.heaps.some(o => o.has[k]))) return { kind: 'stuff', of: k }
  const make = namesIn(said).find(o => o.first)?.what
  return make && !['house', 'shelter', 'roof', 'wall', 'post', 'beams', 'floor', 'door', 'frame', 'cover'].includes(make) ? { kind: 'make', of: make } : undefined
}
const shelters = (s: State, h: Home) => homesOf(s.built).filter(o => o.kind === 'shelter' && near(h)(o))
const things = (s: State, h: Home, p: Meant) => s.built.filter(b => isHome(b, h) && b.left <= 0 && (p.kind === 'thing' ? called(b) === p.of : b.what === p.of))
const name = (p: Meant) => (p.kind === 'stuff' ? `the ${plainOf(p.of)}` : p.kind === 'find' ? `the ${bare(p.of)}` : p.kind === 'shelter' ? 'your shelter' : p.kind === 'make' ? (t => `${/^[aeiou]/.test(t) ? 'an' : 'a'} ${t}`)(LOOKS[p.of as FormName] ?? p.of) : yours({ name: p.of } as Built))

/** Where it is now. so: it is as he wanted. says: one sentence about it, when there is something to say. */
function look(p: Piece, s: State, h: Home): { so: boolean; says?: string } {
  const gone = p.where === GONE, put = (spot: string | undefined) => spot && sayWhere(h, spot)
  if (p.kind === 'stuff') {
    const by = new Map<string, number>(), heaps = hisHeaps(s).filter(o => near(h)(o) && (o.has[p.of]?.n ?? 0) > 0), paws = near(h)(s) ? s.carry[p.of]?.n ?? 0 : 0, all = heaps.reduce((n, o) => n + o.has[p.of]!.n, paws)
    for (const o of heaps) { const k = spotOf(s, h, o) ?? ''; by.set(k, (by.get(k) ?? 0) + o.has[p.of]!.n) }
    const [spot, n] = [...by].filter(([k]) => k !== p.where).sort((a, b) => b[1] - a[1])[0] ?? [], at = put(spot), lots = many(plainOf(p.of)), one = stuff(p.of).one, hung = heaps.every(o => o.in)
    const says = !all ? undefined : paws * 2 > all ? `You have ${lots ? 'them' : 'it'} in your paws.` : !at ? undefined : all === 1 ? `${/^[aeiou]/.test(one) ? 'An' : 'A'} ${one} ${hung ? 'is' : 'lies'} ${at}.` : n === all ? `${lots ? `They ${hung ? 'are' : 'lie'}` : `It ${hung ? 'is' : 'lies'}`} ${at}.` : `${n! * 2 > all ? 'Most' : 'Some'} of ${lots ? `them ${hung ? 'are' : 'lie'}` : `it ${hung ? 'is' : 'lies'}`} ${at}.`
    return { so: gone ? !all : all > 0 && (by.get(p.where) ?? 0) * 2 >= all, ...(says && { says }) }
  }
  const spots = p.kind === 'find' ? s.items.filter(i => i.name === p.of && i.id !== s.holding && near(h)(i)).map(i => spotOf(s, h, i)) : p.kind === 'shelter' ? shelters(s, h).map(o => spotOf(s, h, o, 0, false)) : things(s, h, p).map(b => spotOf(s, h, b, halfWide(b))), at = put(spots[0])
  if (p.kind === 'find' && s.items.some(i => i.name === p.of && i.id === s.holding)) return { so: false, says: 'You have it in your paws.' }
  const begun = p.kind !== 'find' && p.kind !== 'shelter' && s.built.some(b => isHome(b, h) && (p.kind === 'thing' ? called(b) : b.what) === p.of)
  return { so: gone ? !spots.length && !begun : spots.includes(p.where as never), ...(at && { says: `It is ${at}.` }) }
}
const wants = (p: Piece, h: Home) => (p.where === GONE ? `You want ${name(p)} gone from your place.` : `You want ${name(p)} ${sayWhere(h, p.where)}.`)
function isSo(p: Piece, h: Home): string {
  const n = name(p), its = (p.kind === 'make' ? n.replace(/^an? /, 'the ') : n), big = its[0]!.toUpperCase() + its.slice(1)
  if (p.where === GONE) return p.kind === 'stuff' ? `No ${plainOf(p.of)} ${many(plainOf(p.of)) ? 'lie' : 'lies'} at your place any more, as you wanted.` : `${big} is not at your place any more, as you wanted.`
  return `${big} ${p.kind === 'stuff' ? (many(plainOf(p.of)) ? 'are' : 'is') : 'is'} ${sayWhere(h, p.where)}, as you wanted.`
}
/** What he wants and where the thing is, in one line. What is not there yet, or nowhere that has a word, is only what he wants. */
const line = (p: Piece, s: State, h: Home) => sayable([wants(p, h), look(p, s, h).says].filter(Boolean).join(' '))

/** His paws or his mind are at a building: he worked on one a short time ago, or he carries something that goes into an open one. */
function builds(s: State, now: number): boolean {
  if (s.activity.kind === 'work' || s.activity.kind === 'try' || s.events.some(e => now - e.at < AT_WORK && isDeed(/^(Built|Finished|Worked on|Mended|Took .* apart)\b/, e.text))) return true
  const has = Object.fromEntries(Object.entries(s.carry).map(([k, b]) => [k, b.n]))
  return Object.keys(has).length > 0 && s.built.some(b => b.left > 0 && !b.held && b.what !== 'mailbox' && Math.hypot(b.x - s.x, b.z - s.z) < 25 && wantsOf(b.what as FormName, has, b).open.some(o => o.fits.length))
}

const isPiece = (v: unknown): v is Piece => { const p = v as Piece | null; return !!p && typeof p === 'object' && Number.isFinite(p.id) && Number.isFinite(p.at) && typeof p.of === 'string' && typeof p.home === 'string' && (WHERE as readonly unknown[]).includes(p.where) && ['stuff', 'thing', 'find', 'make', 'shelter'].includes(p.kind) && [p.told, p.done, p.ended].every(t => t === undefined || Number.isFinite(t)) && (p.kind !== 'stuff' || !!stuff(p.of)) }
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

  // ---- what the world sees

  pulse(s: State, now: number): void {
    for (const p of this.open(s)) {
      const h = homesOf(s.built).find(h => h.id === p.home)
      if (!h || now - p.at >= LASTS) this.#change(p, { ended: now }) // his house is gone, or nothing came of it
      else if (look(p, s, h).so) this.#change(p, { done: now })
    }
  }

  // ---- what he hears by day

  /** One line at most. What is done comes first and once, while it is so. What he wants comes at home, by day, when nothing presses and he does not build: two times a day, hours apart, and not the same piece both times. */
  tell(s: State, now: number): Fact[] {
    const at = (p: Piece) => { const h = homesOf(s.built).find(h => h.id === p.home); return h && near(h)(s) ? h : undefined }, mine = this.#mine(s)
    for (const p of mine) { const h = p.done && !p.heard && now - p.done < FRESH ? at(p) : undefined; if (h && look(p, s, h).so) return [{ key: `place so ${p.id}`, text: sayable(isSo(p, h)), weight: 0.7 }] }
    const t = hourOf(now), told = mine.filter(p => p.told !== undefined), today = told.filter(p => dayOf(p.told!) === dayOf(now))
    if (s.activity.kind === 'sleep' || t < LIGHT || t >= DUSK || !isLight(now, s) || today.length >= A_DAY || told.some(p => now - p.told! < APART) || !atEase(s, now) || builds(s, now)) return []
    const p = mine.filter(p => !p.done && !p.ended && !today.includes(p) && at(p)).sort((a, b) => (a.told ?? 0) - (b.told ?? 0) || a.at - b.at)[0]
    return p ? [{ key: `place ${p.id}`, text: line(p, s, at(p)!), weight: 0.45, again: APART / HOUR }] : []
  }
  told(keys: readonly string[], now: number): void {
    for (const p of this.#f.all) { if (keys.includes(`place ${p.id}`)) this.#change(p, { told: now }); if (keys.includes(`place so ${p.id}`)) this.#change(p, { heard: true }) }
  }

  // ---- his night

  /** For the dream: each piece that is open with where it is now, and what came to be since the last one. */
  forNight(s: State): string[] {
    const h = houseOf(s)
    return !h ? [] : this.#mine(s).filter(p => p.home === h.id).flatMap(p => (p.ended ? [] : !p.done ? [line(p, s, h)] : p.done > (this.#f.night ?? 0) && look(p, s, h).so ? [sayable(isSo(p, h))] : []))
  }
  /** What the dream says. The same piece again changes nothing, and the same thing in another place takes the place of the old one. What is so already, or what the world does not know, is no piece. It gives what is new, for the log. */
  takes(said: unknown, s: State, now: number): string[] {
    const h = houseOf(s), may: readonly unknown[] = h ? whereAt(h) : [], out: string[] = [], again = new Set<number>()
    const all = (h && Array.isArray(said) ? said.slice(0, MOST_NEW) as ({ what?: unknown; where?: unknown } | null)[] : []).flatMap(o => { const is = typeof o?.what === 'string' && may.includes(o.where) ? meant(o.what, s, h!) : undefined; return is ? [{ is, where: o!.where as Where }] : [] })
    for (const { is } of all) for (const p of this.open(s)) if (p.kind === is.kind && p.of === is.of && p.home === h!.id) again.add(p.id) // what he says again is not the one that goes for a new one
    for (const { is, where } of all) {
      const open = this.open(s), had = open.find(p => p.kind === is.kind && p.of === is.of && p.home === h!.id), p: Piece = { ...is, id: Math.max(0, ...this.#f.all.map(p => p.id)) + 1, where, home: h!.id, at: now }
      if (had?.where === p.where) continue
      const so = look(p, s, h!).so
      if (had) this.#change(had, { ended: now })
      if (so || (p.where === GONE && p.kind === 'make')) continue
      if (!had && open.length >= MOST_OPEN) this.#change(open.find(o => !again.has(o.id))!, { ended: now })
      again.add(p.id); this.#set({ all: [...this.#f.all, p] }); out.push(this.#short(p))
    }
    this.#set({ night: now })
    return out
  }
  /** Does he name one of them for a day? He must say the thing, and where it goes. */
  named(job: string): number | undefined {
    const has = words(job), is = (t: string) => { const w = [...words(t)]; return w.length > 0 && w.every(k => has.has(k)) }
    return this.open().find(p => is(bare(name(p))) && (p.where === GONE ? /\b(away|apart|out|gone|rid)\b/i.test(job) : is(p.where.replace(/^(inside|outside)?( ?by)? ?(the )?|^beside the /g, '').replace(/ wall$/, ''))))?.id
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

  held(by: number): void { if (by > 0 && this.#f.all.length) this.#set({ all: this.#f.all.map(p => (p.done || p.ended ? p : { ...p, at: p.at + by, ...(p.told !== undefined && { told: p.told + by }) })) }) }
  wentBack(now: number, by: number): void { if (this.#f.all.length) this.#set(setBack(this.#f, now, by)) }
  close(): void { /* nothing of it runs */ }
}
