/**
 * What goes badly for him again and again: troubles.json in the folder of his life. Only with "better".
 * We name no answer. The world counts what he wanted and did not get, and what was so each time. When it comes back it bothers him, his dream may ask why and make a wish of its own to change it, and after that he sees if it became better.
 * Food has a voice of its own (needs.ts), so a trouble with food is never one of these. Facts only, without numbers.
 */
import { join } from 'node:path'
import { DAY, dayNumber, HOUR } from '../shared/clock.ts'
import { FORMS, plainOf, stuff, stuffIn, type FormName } from '../shared/craft.ts'
import { grows, mayReachHim } from '../shared/grow.ts'
import { isLight, rainAt } from '../shared/seasons.ts'
import { exposure } from '../shared/made.ts'
import { isOwn } from '../shared/own.ts'
import { swift, woodIn, workOf } from '../shared/swift.ts'
import { LEAST_NIGHT } from '../shared/nights.ts'
import type { State } from '../shared/state.ts'
import { words } from './alike.ts'
import { plainly } from './daylist.ts'
import type { Came } from './interests.ts'
import { nightly } from './wise-marks.ts'
import { loadPart, saveLater } from './keep.ts'
import type { Body } from './making.ts'
import type { Fact, Lends, Part } from './part.ts'
import { setBack } from './pause.ts'

/** One time that he wanted it. ok: he got it. so: what was true then, as keys of SO. */
type Time = { at: number; ok: boolean; so: string[] }
/** What he wants to change. wish: the number of his wish. from: since when he did something for it. before: how it was until then. */
type Change = { wish: number; text: string; at: number; from?: number; before: { good: number; bad: number } }
export type Trouble = { times: Time[]; told?: number; change?: Change; vain?: string[] } // vain: what he changed, and it was as before
type File = { v: 1; all: Record<string, Trouble>; told: number }
/** One line for the dream. name: how it is called there. */
export type Bother = { key: string; name: string; text: string }

const LASTS = 5 * DAY, TIMES = 16, MOST = 40, NIGHTS = 3, LONG = 190 // what is older says nothing of now; so many times of one kind, kinds in all, and for one night
const APART = 3 * HOUR, AGAIN = DAY // between two that come to his mind, and for the same one
const FRESH = HOUR, GIVES_UP = 2 * LASTS // so long after it went badly he still hears it; so long without an answer, and it can bother him anew
const FEELS = HOUR / 7, HELPS = 2 // so long he works before he knows how it goes, and a tool that makes it so many times as fast helps: as in swift.ts
const SOON = 2, WET = 0.3, NEAR = 3
const ends = (t: string) => t.replace(/[.\s]+$/, ''), big = (t: string) => t[0]!.toUpperCase() + t.slice(1), are = (k: string) => (/[^s]s$/.test(plainOf(k)) ? 'were' : 'was')

/** The words for a kind of trouble. bad: it was so again. well: it is over, each time or most times. name: for the dream. */
function wordsOf(key: string): { name: string; bad: string; well: (each: boolean) => string } | undefined {
  const [kind, of = ''] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)]
  const w = kind === 'fire' ? { name: 'the fire', bad: 'The fire did not come', well: (e: boolean) => `the fire came ${often(e)}` }
    : kind === 'far' && stuffIn(of) ? { name: `no ${plainOf(of)} near you`, bad: `You wanted ${plainOf(of)}, and there ${are(of)} none near you`, well: (e: boolean) => `what you laid down gave you ${plainOf(of)} when you wanted some, ${often(e)}` }
    : kind === 'off' ? { name: `what you lay on the ${of}`, bad: `What you laid on the ${of} did not stay there`, well: (e: boolean) => `what you laid on the ${of} stayed there ${often(e)}` }
    : kind === 'night' ? { name: `the ${of} in your sleep`, bad: `The ${of} woke you`, well: (e: boolean) => (e ? `the ${of} has not woken you` : `the ${of} has let you sleep in most nights`) }
    : key === 'slow:dig' ? { name: 'digging with your bare paws', bad: 'You dug with your bare paws, and it went slowly', well: (e: boolean) => `your digging went fast ${often(e)}` }
    : key === 'slow:wood' ? { name: 'thick wood in your bare paws', bad: 'You worked on thick wood with your bare paws, and it went slowly', well: (e: boolean) => `your work on thick wood went fast ${often(e)}` }
    : undefined
  return w && mayReachHim(`${w.bad}.`) ? w : undefined
}
const often = (each: boolean) => (each ? 'each time' : 'most times')
const SO = (k: string): string | undefined => (k === 'rain' ? 'it rained' : k === 'dark' ? 'it was dark' : k.startsWith('wet:') && stuffIn(k.slice(4)) ? `the ${plainOf(k.slice(4))} near you ${are(k.slice(4))} wet` : undefined)

/** What he lays on a part of his house or shelter: it did not take it, or it is whole. That is no failure of his paws, and no trouble that he can end by work on that part. */
export const WORKS = /\b(?:beams?|posts?|roof|walls?|floor|door|house|shelter|cover)\b/
/** What an act of his says about a kind of trouble. own: the kinds of stuff that he had laid down near him when it began. undefined: nothing, as for all that is food, and for words that the world did not understand. */
export function outcome({ name, input, result, news }: Came, own: ReadonlySet<string> = new Set()): { key: string; ok: boolean } | undefined {
  if (news.some(t => /^Made a fire$/.test(t))) return { key: 'fire:', ok: true }
  if (news.some(t => /^Tried to make a fire\b/.test(t))) return { key: 'fire:', ok: false }
  const answer = result.replace(/^You walked to [^.]+\. (?=.)/, ''), walked = answer !== result
  if (name === 'gather' || name === 'pick_up') {
    const said = String(input.what ?? input.thing ?? ''), k = /,|\band\b/.test(said) ? undefined : stuffIn(said)
    if (!k || stuff(k).food || stuff(k).tool || walked) return
    // It is only true that there was none when it does not lie a few steps away, is not in a thing of his here, and is not in his paws.
    const none = /^There (?:is|are) no (?:loose )?([^."]+?) (?:within reach|here now)\b/.exec(answer)?.[1]
    if (none) return stuffIn(none) !== k || / here (is|are|lie|lies) in |\bYou hold\b|a few steps away|\bclose,|beside you|\bhangs?\b/.test(answer) ? undefined : { key: `far:${k}`, ok: false }
    // And it goes well when he takes it from what he laid down: at the trees there are always sticks.
    return /^You (have|took) /.test(answer) && own.has(k) ? { key: `far:${k}`, ok: true } : undefined
  }
  if (name === 'put_down' || (name === 'try' && typeof input.on === 'string')) {
    const fell = /\b(?:does|do) not stay on the ([\p{L} ]+)\.|\bslides? down from the ([\p{L} ]+)\.|\bfalls? through the ([\p{L} ]+)\./u.exec(answer)?.slice(1).find(Boolean), lies = /\b(?:lies?|hangs?) on the ([\p{L} ]+?) now\b/u.exec(answer)?.[1]
    const down = /\bfalls? (?:through|down)\b/.test(answer), on = fell ?? lies ?? (down ? String(input.on ?? '').toLowerCase().replace(/^(on|onto|in|over) /, '').replace(/^(the|my|a|an) /, '').trim() : '')
    return !on || /ground$|grass$|\bash$/.test(on) || WORKS.test(on) ? undefined : { key: `off:${on.trim()}`, ok: !fell && !down }
  }
}

/** How his work goes now, for the ground and for thick wood: with bare paws it goes slowly, and with a good tool it does not. Practice does not count, and a tool that helps a little says nothing. */
export function slowly(s: State, now: number): { key: string; ok: boolean } | undefined {
  const a = s.activity, b = a.kind === 'work' && !a.mend ? s.built.find(b => b.id === a.id) : undefined
  const work = b && !isOwn(b) && Object.hasOwn(FORMS, b.what) ? workOf(b.what as FormName, b.mix) : a.kind === 'try' && a.then.earth?.how === 'dig' ? { what: 'garden bed' as const, act: 'dig' as const, stuff: [] } : undefined
  const key = work?.act === 'dig' ? 'slow:dig' : work?.act === 'cut' && woodIn(work.stuff) === 'thick' ? 'slow:wood' : undefined
  if (!key || !grows('swift')) return
  const { by, rate } = swift({ ...s, skills: {} }, work!, now)
  return !by ? { key, ok: false } : rate >= HELPS ? { key, ok: true } : undefined
}

const isTrouble = (o: unknown): o is Trouble => { const t = o as Trouble; return !!t && typeof t === 'object' && Array.isArray(t.times) && t.times.every(i => i && Number.isFinite(i.at) && typeof i.ok === 'boolean' && Array.isArray(i.so) && i.so.every(k => typeof k === 'string')) && (t.change === undefined || (!!t.change && Number.isFinite(t.change.wish) && Number.isFinite(t.change.at) && typeof t.change.text === 'string' && Number.isFinite(t.change.before?.good) && Number.isFinite(t.change.before?.bad))) && (t.vain === undefined || (Array.isArray(t.vain) && t.vain.every(v => typeof v === 'string'))) }
/** A broken file, or one from a later program, is an empty one: then nothing bothers him yet. */
function read(file: string): File {
  const f = loadPart<File>(file)
  return f?.v !== 1 ? { v: 1, all: {}, told: 0 } : { v: 1, all: Object.fromEntries(Object.entries(f.all && typeof f.all === 'object' ? f.all : {}).filter(([k, t]) => isTrouble(t) && !(k.startsWith('off:') && WORKS.test(k)))), told: Number.isFinite(f.told) ? f.told! : 0 }
}
const sum = (times: readonly Time[]) => ({ good: times.filter(t => t.ok).length, bad: times.filter(t => !t.ok).length })

export class Troubles implements Part {
  readonly name = 'better' as const
  #b: Body
  #file: string
  #f: File
  #so: string[] = [] // what was true when his act began
  #own: ReadonlySet<string> = new Set() // what he had laid down near him then
  #began: number | undefined // and when that was
  #slept: number | undefined // since when he sleeps
  #works: number | undefined // when the work began that he knows already
  #hot: { key: string; at: number } | undefined // what just went badly once more
  constructor(l: Lends) { this.#b = l.body; this.#file = join(l.dir, 'troubles.json'); this.#f = read(this.#file) }
  get all(): Readonly<Record<string, Trouble>> { return this.#f.all }

  // ---- what happens

  /** An act of his begins. What it uses up is gone afterwards, so it is looked at now. */
  begins(): void {
    const s = this.#b.state, now = this.#b.now(), wet = new Set<string>(), near = s.heaps.filter(h => Math.hypot(h.x - s.x, h.z - s.z) < NEAR)
    this.#began = now; this.#own = new Set(near.filter(h => !h.id.startsWith('w')).flatMap(h => Object.keys(h.has)))
    for (const g of [s.carry, ...near.map(h => h.has)]) for (const [k, b] of Object.entries(g)) if (stuff(k).burns && !stuff(k).food && b.wet > WET) wet.add(`wet:${k}`)
    this.#so = [...(rainAt(now, s) * exposure(s.built, s.x, s.z).rain > 0.05 ? ['rain'] : []), ...(isLight(now, s) ? [] : ['dark']), ...wet]
  }
  /** What came of it. */
  came(c: Came): void {
    const o = outcome(c, this.#own)
    if (o) this.#counts(o.key, o.ok, o.key === 'fire:' ? this.#so : this.#so.filter(k => !k.startsWith('wet:')), this.#began)
    this.#began = undefined
  }
  pulse(s: State, now: number, event?: string): void {
    const by = event && /^Woke up from the (cold|rain|snow)$/.exec(event)?.[1], from = this.#slept
    if (by) this.#counts(`night:${by}`, false, [])
    // Only a whole night can say that nothing woke him. A nap by day says nothing.
    else if (event === 'Woke up' && from !== undefined && now - from >= LEAST_NIGHT * HOUR && nightly(from)) for (const k of Object.keys(this.#f.all)) if (k.startsWith('night:')) this.#counts(k, true, [])
    const a = s.activity
    if ((a.kind === 'work' || a.kind === 'try') && now - a.start >= FEELS) {
      if (this.#works !== a.start) { this.#works = a.start; const o = slowly(s, now); if (o) this.#counts(o.key, o.ok, []) }
      else if (this.#hot?.key.startsWith('slow:')) this.#hot.at = now // he hears it when the work is over
    }
    this.#slept = s.activity.kind === 'sleep' ? s.activity.start : undefined
  }
  #counts(key: string, ok: boolean, so: readonly string[], began?: number): void {
    const now = this.#b.now(), at = began ?? now, had = this.#f.all[key]
    if (ok && this.#hot?.key === key) this.#hot = undefined // it is over, so he does not hear of it any more
    if ((ok && !had) || !wordsOf(key)) return // what always goes well is no trouble
    // The same try over and over in one hour is one bad time, or a bad hour would be a bad life.
    const last = had?.times.at(-1)
    if (!ok && last && !last.ok && at - last.at < HOUR) { this.#hot = { key, at: now }; return }
    const t: Trouble = { ...had, times: [...(had?.times ?? []).filter(i => now - i.at < LASTS || (had?.change?.from !== undefined && i.at >= had.change.from)), { at, ok, so: [...so] }].slice(-TIMES) }
    this.#f.all = { ...this.#f.all, [key]: t }
    if (Object.keys(this.#f.all).length > MOST) { const out = Object.entries(this.#f.all).filter(([k, t]) => k !== key && !t.change).sort((a, b) => (a[1].times.at(-1)?.at ?? 0) - (b[1].times.at(-1)?.at ?? 0))[0]; if (out) delete this.#f.all[out[0]] }
    if (!ok) this.#hot = { key, at: now }
    this.#keep()
  }

  /** The times that say how it is now. */
  #lately(t: Trouble) { const now = this.#b.now(); return t.times.filter(i => now - i.at < LASTS) }
  /** It came back: on more than one of his days, or three times, and it goes well no more than two of three times. */
  #bothers(t: Trouble): boolean { const born = this.#b.state.born, l = this.#lately(t), bad = l.filter(i => !i.ok), { good } = sum(l); return (bad.length >= 3 || new Set(bad.map(i => dayNumber(born, i.at))).size >= 2) && bad.length * 2 >= good }
  /** What was so when it went badly, and not when it went well. */
  #each(t: Trouble): string {
    const l = this.#lately(t), bad = l.filter(i => !i.ok), good = l.filter(i => i.ok), n = (all: Time[], k: string) => all.filter(i => i.so.includes(k)).length
    const k = [...new Set(bad.flatMap(i => i.so))].filter(k => n(bad, k) >= 2 && n(bad, k) * 3 >= bad.length * 2 && n(good, k) * 2 <= good.length && SO(k)).sort((a, b) => n(bad, b) - n(bad, a))[0]
    return k ? ` ${n(bad, k) === bad.length ? 'Each time' : 'Most of these times'} ${SO(k)}.` : ''
  }
  #says(key: string, t: Trouble): string { const bad = this.#lately(t).filter(i => !i.ok).length; return `${wordsOf(key)!.bad}. It was so ${bad > 3 ? 'again and again' : 'more than once'} in these days.${this.#each(t)}` }

  // ---- what comes to his mind

  /** Did it become better since he worked on it? true, false, or undefined as long as nobody can say it. */
  #better(t: Trouble): boolean | undefined {
    const c = t.change; if (c?.from === undefined) return
    const { good, bad } = sum(t.times.filter(i => i.at > c.from!)), was = c.before.bad / Math.max(1, c.before.bad + c.before.good)
    if (good >= SOON && bad / (good + bad) <= was / 2) return true
    return bad > SOON && bad / (good + bad) >= was * 0.8 ? false : undefined
  }
  /** What he sees of his change, or what just went badly once more. The first one always comes, and the second not again and again. It counts only after came(). */
  passing(): { text: string; came(): void } | undefined {
    const s = this.#b.state, now = this.#b.now(), f = this.#f
    if (s.body.sick || s.body.fear >= 25 || s.activity.kind === 'sleep') return
    for (const [key, t] of Object.entries(f.all)) {
      const is = this.#better(t), w = wordsOf(key); if (is === undefined || !w) continue
      const { bad } = sum(t.times.filter(i => i.at > t.change!.from!)), wanted = `You wanted this: ${ends(t.change!.text)}.`
      // The file is read again there: in between nobody may have been there for him, and then it is a new one.
      return { text: is ? `${wanted} Since you worked on it, ${w.well(!bad)}. Before that it went badly more than once.` : `${wanted} You worked on it, and it is as before. ${w.bad} again.`, came: () => {
        const o = this.#f.all[key]; if (!o?.change) return
        if (is) { const { [key]: _, ...rest } = this.#f.all; this.#f.all = rest } else this.#inVain(key)
        this.#f.told = now; this.#keep()
        if (is) { this.#b.enjoy('something that you made better', 40, `better ${key}`); this.#b.proud(2) }
      } }
    }
    const hot = this.#hot, key = hot && now - hot.at < FRESH ? hot.key : undefined, t = key ? f.all[key] : undefined
    if (!key || !t || t.change || !this.#bothers(t) || now - f.told < APART || now - (t.told ?? -Infinity) < AGAIN) return
    return { text: this.#says(key, t), came: () => { const o = this.#f.all[key]; if (o) this.#f.all = { ...this.#f.all, [key]: { ...o, told: now } }; this.#f.told = now; this.#hot = undefined; this.#keep() } }
  }
  /** What he did for it changed nothing, so it can bother him again, and the same idea does not come twice. */
  #inVain(key: string): void { const { change, ...rest } = this.#f.all[key]!; this.#f.all = { ...this.#f.all, [key]: { ...rest, ...(change?.from !== undefined && { vain: [...rest.vain ?? [], change.text].slice(-3) }) } } }

  // ---- the night

  /** Before the night: a change whose wish is gone, or that gave no answer for long, is over. open: the numbers of his open wishes. */
  tidy(open: ReadonlySet<number>): void {
    const now = this.#b.now()
    for (const [key, { change: c }] of Object.entries(this.#f.all)) if (c && ((c.from === undefined && !open.has(c.wish)) || now - (c.from ?? c.at) > GIVES_UP)) { this.#inVain(key); this.#keep() }
  }
  /** What bothers him and what he does nothing about yet, the worst first. */
  forNight(): Bother[] {
    return Object.entries(this.#f.all).filter(([, t]) => !t.change && this.#bothers(t)).map(([key, t]) => ({ key, t, bad: sum(this.#lately(t)).bad })).sort((a, b) => b.bad - a.bad).slice(0, NIGHTS)
      .map(({ key, t }) => ({ key, name: wordsOf(key)!.name, text: `${this.#says(key, t)}${t.vain?.length ? ` You worked on this already, and it was as before: ${t.vain.map(ends).join('; ')}.` : ''}` }))
  }
  /** What he wants to change, and what came of it so far, for the dream. */
  working(): string[] { return Object.entries(this.#f.all).filter(([, t]) => t.change).map(([key, t]) => `${big(wordsOf(key)!.name)}: ${ends(t.change!.text)}. ${t.change!.from === undefined ? 'You have not worked on it yet.' : 'You worked on it.'}`) }
  /** Can this wish of the night be one for this trouble? It speaks of what he knows, and it is not one that was in vain. */
  fits(key: string, wish: string, known: (text: string) => boolean): string | undefined {
    const t = this.#f.all[key], text = plainly(wish, LONG)
    return t && !t.change && text && known(text) && !(t.vain ?? []).some(v => { const a = words(v), b = words(text); return [...b].every(x => a.has(x)) }) ? text : undefined
  }
  /** His dream made this wish of it. */
  wants(key: string, wish: number, text: string): void { const t = this.#f.all[key]; if (t) { this.#f.all = { ...this.#f.all, [key]: { ...t, change: { wish, text, at: this.#b.now(), before: sum(this.#lately(t)) } } }; this.#keep() } }
  /** He did something for this wish that changed something. From the first time on it is compared. */
  worked(wish: number): void { for (const t of Object.values(this.#f.all)) if (t.change?.wish === wish && t.change.from === undefined) { t.change.from = this.#b.now(); this.#keep() } }
  /** The wish ended. One that came true is still compared. One that he let go can bother him again. */
  ended(wish: number, done: boolean): void { for (const [key, t] of Object.entries(this.#f.all)) if (t.change?.wish === wish) { if (done) t.change.from ??= this.#b.now(); else this.#inVain(key); this.#keep() } }

  tell(): Fact[] { return [] } // it comes to his mind by itself, see passing()
  told(): void {}
  /** For so long nobody was there for him, so all of it stays as near as it was. */
  held(by: number): void {
    if (!(by > 0) || !Object.keys(this.#f.all).length) return
    this.#f = { v: 1, told: this.#f.told && this.#f.told + by, all: Object.fromEntries(Object.entries(this.#f.all).map(([k, t]) => [k, { ...t, times: t.times.map(i => ({ ...i, at: i.at + by })), ...(t.told && { told: t.told + by }), ...(t.change && { change: { ...t.change, at: t.change.at + by, ...(t.change.from !== undefined && { from: t.change.from + by }) } }) }])) }
    this.#keep()
  }
  wentBack(now: number, by: number): void { this.#f = setBack(this.#f, now, by); this.#hot = undefined; this.#keep() }
  close(): void {}
  #keep() { saveLater(this.#file, this.#f) }
}
