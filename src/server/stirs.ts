/**
 * What happens gets to him: stirs.json in the folder of his life. Only with "stirs".
 * His mood is how his needs really stand, and a limited part on top of it from what really happened. Each such thing has its cause in plain words, a strength and a half time. A walk to a known place is none.
 * What he hears of it is a fact: how his body is after the third time in vain, or what happened this morning. Nobody tells him what he feels about it. A failure that comes from the world not understanding him is none of his.
 */
import { join } from 'node:path'
import { stepOf } from '../shared/age.ts'
import { DAY, dayOf, HOUR, hourOf } from '../shared/clock.ts'
import { ACTIONS, plainOf, stuffIn, type Action } from '../shared/craft.ts'
import { isDeed, isSpeech } from '../shared/speech.ts'
import { awakeHours, LOW, needs, type State } from '../shared/state.ts'
import type { Came } from './interests.ts'
import { loadPart, saveLater } from './keep.ts'
import type { Body } from './making.ts'
import type { Fact, Lends, Part } from './part.ts'
import { setBack } from './pause.ts'
import { isFact } from './said.ts'
import { outcome } from './troubles.ts'

/** One thing that got to him. v: how much his mood moved at that time, up or down. half: hours until half of it is gone. cause: what happened, as the end of "This morning ...". bare: the cause is a sentence of its own. told: how often it came back to him. woke: it has kept him awake once. */
export type Stir = { key: string; cause: string; v: number; at: number; half: number; bare?: true; told: number; woke?: true }
/** The same thing in vain, so many times in a row. */
type Row = { n: number; at: number }
type File = { v: 1; stirs: Stir[]; rows: Record<string, Row>; met: Record<string, number>; eased: number } // met: when a voice was here the last time

export const MOST = 25 // so far all of it together can move his mood
const FLOOR = 30 // what happened never takes him lower than this. Only his needs do
const FOLLOWS = 2 // hours until his mood has gone most of the way to where his needs are
const KEEPS = 12, FADED = 1, MOST_ROWS = 20, MOST_MET = 20
const LARGE = 10 // what is as strong as this comes back to him, and can keep him awake
const BACK = [2, 6, 14], STILL = 5 // hours after which it comes back, as long as so much of it is left
const ROW = 10 * HOUR, HEARS = HOUR // so long the times in vain are one row, and so long after it his body still tells it
const VAIN = [3, 7, 12, 16, 18], TRIED_AWAKE = 18 // how much the first, the second and each later time weighs; who is awake for so many hours sleeps at once
const EASES = 0.75, EASED = 3 * HOUR, NIGHT = 0.5

const DOING: Record<Action, string> = { tie: 'tying', stack: 'stacking', lean: 'leaning', hit: 'hitting', cut: 'cutting', dig: 'digging', weave: 'weaving', spread: 'spreading', press: 'pressing', rub: 'rubbing', burn: 'burning', hang: 'hanging', dry: 'drying', cook: 'cooking', plant: 'planting', throw: 'throwing', float: 'floating', roll: 'rolling', blow: 'blowing' }
/** The answers in which the stuff itself did not do what he wanted. All others can be his words that the world did not understand, so they are none. */
const REAL = /\b(only dark earth|in it here|nothing in it moves|meet(s)? only water|round crumbs|wrong place|sticks there|falls? apart|falls? (?:down|to|back|through)|comes? off again|slides? (?:down|off|away)|(?:do|does) not (?:stay|hold on|move)|no edge|stay(s)? closed|The rain (?:falls|makes))\b/
/** Not his: when the answer begins so. After what the stuff did it can go on with what is missing. And what it says anywhere: that nothing changed, or that it was not clear. */
const NOT_HIS = /"|You have (?:no|nothing)\b|You do not|You cannot|You know (?:no|where)\b|There (?:is|are) no (?!clay|roots?|grubs?)/i, NOTHING = /\bnot clear\b|nothing comes of it|as before|stays cool/i
/** What he lays on a work of his: it did not take it, and that is no failure of his paws. */
const WORKS = /\b(?:beams?|posts?|roof|walls?|floor|door|house|shelter|cover)\b/

type Is = { key: string; ok: boolean; bad: string; well: string; much?: number; looks?: true; how?: string } // how: in which way it was in vain. Only the same way is the same thing once more. looks: he only looked for it, and to ask once more at the same place is no new time
/** What an act says about something that he wants: it was in vain, or it worked. undefined: it says nothing, or the world did not understand him. */
export function meant(c: Came): Is | undefined {
  const { name, input, news, failed } = c, answer = c.result.replace(/^You walked to [^.]+\. (?=.)/, ''), o = outcome(c)
  if (o?.key === 'fire:') return { key: 'fire', ok: o.ok, bad: 'the fire did not come', well: 'the fire came' }
  if (o?.key.startsWith('off:')) { const on = o.key.slice(4); return WORKS.test(on) ? undefined : { key: o.key, ok: o.ok, bad: `what you laid on the ${on} did not stay there`, well: `it stayed on the ${on}` } }
  if (news.includes('Caught no fish')) return { key: 'fish', ok: false, bad: 'no fish came', well: 'a fish came' }
  if (news.some(t => /^Caught a fish/.test(t))) return { key: 'fish', ok: true, bad: 'no fish came', well: 'a fish came' }
  if (name === 'gather' || name === 'pick_up') {
    const said = String(input.what ?? input.thing ?? '').toLowerCase(), k = /,|\band\b/.test(said) ? undefined : stuffIn(said), it = k ? plainOf(k) : '', are = /[^s]s$/.test(it) ? 'were' : 'was'
    if (!k) return
    const of = { key: `have:${k}`, bad: `there ${are} no ${it} where you looked`, well: `you got ${it}` }
    if (/^You (?:have|took) \d/.test(answer) && !failed) return { ...of, ok: true }
    const full = /^Your paws are full\b.*[.] (?:1 (.+)|\d+ .+) (?:is|are) too much on top of it\.$/.exec(answer)
    if (full) return { ...of, ok: false, bad: `the ${full[1] ?? it} did not go into your paws`, much: 0.8, how: 'full' }
    const none = /^There (?:is|are) no (?:loose )?([^".]+?) (?:within reach|here now)\b/.exec(answer)?.[1]
    return none && stuffIn(none) === k && !/ here (?:is|are|lie|lies) in |\bYou hold\b|a few steps away|\bclose,|beside you|\bhangs?\b|You once laid|Your .+ lies/.test(answer) ? { ...of, ok: false, much: 0.6, looks: true } : undefined
  }
  const act = name === 'try' ? ACTIONS.find(a => a === String(input.action ?? '').trim().toLowerCase()) : undefined
  if (!act) return
  const of = { key: `try:${act}`, bad: `the ${DOING[act]} came to nothing`, well: `the ${DOING[act]} worked` }
  if (!news.some(t => /^Tried /.test(t))) return failed || !news.length ? undefined : { ...of, ok: true }
  if (/^It begins to be .+ (?:is|are) at an end\./.test(answer)) return { ...of, ok: false, bad: 'what you had was at an end too soon', much: 0.8, how: 'end' }
  const none = act === 'dig' ? /There (?:is|are) no ([a-z ]+) in it here\./.exec(answer)?.[1] : undefined
  const first = /^.*?[.!?](?= |$)/.exec(answer)?.[0] ?? answer, real = REAL.exec(answer)?.[0]
  return real && !NOT_HIS.test(first) && !NOTHING.test(answer) ? { ...of, ok: false, how: none ?? real, ...(none && { bad: `the earth had no ${none} in it` }) } : undefined
}

const low = (t: string) => t[0]!.toLowerCase() + t.slice(1), big = (t: string) => t[0]!.toUpperCase() + t.slice(1)
type New = Omit<Stir, 'at' | 'told'>
/** The first one of these is a day that he remembers. The first sharp stone is a small joy. */
const GREAT = /\b(?:fire|axe|post|posts|beams|roof|walls?|door|house|raft|boat|pot|cloak|bow|flute|cart|bread)\b/
/** What an event does to him. The first one that fits counts. s: his world after it. */
const IN_PARTS = /^(?:roof|wall)$/ // a house has more than one of these: the first one is built, and the roof is not. "Built the left half of the roof" tells what is whole
const EVENTS: [RegExp, (m: RegExpExecArray, s: State) => New | undefined][] = [
  [/^The cover of the shelter burned$/, () => ({ key: 'burned', cause: 'the cover of your shelter burned', v: -25, half: 10 })],
  [/^The floor burned a little$/, () => ({ key: 'burned floor', cause: 'the fire burned a hole in your floor', v: -10, half: 4 })],
  [/^(?!Found)(.+) fell to pieces$/, m => ({ key: `broke:${m[1]}`, cause: `${low(m[1]!)} fell to pieces`, v: -14, half: 8 })],
  [/^Saw that (.+) is gone$/, m => (/\b(?:dog|cat|hen|pig|cow|horse)\b/.test(m[1]!) ? { key: `gone:${m[1]}`, cause: `${low(m[1]!)} was not there any more`, v: -22, half: 14 } : { key: `gone:${m[1]}`, cause: `${m[1]} was gone from its place`, v: -12, half: 8 })],
  [/^Saw (.+ run away with .+)$/, m => ({ key: 'stolen', cause: `${low(m[1]!).replace(' run away ', ' ran away ')}`, v: -13, half: 8 })],
  [/^A pot broke in the fire$/, () => ({ key: 'broke:pot', cause: 'your pot broke in the fire', v: -12, half: 6 })],
  [/^(?:The dam broke|The tower of stones fell)$/, m => ({ key: m[0], cause: low(m[0]).replace('the ', 'your '), v: -5, half: 2 })],
  [/^Became ill\b/, () => ({ key: 'ill', cause: 'you became ill', v: -15, half: 8 })],
  [/^Was well again$/, () => ({ key: 'ill', cause: 'you were well again', v: 12, half: 5 })],
  [/^Was almost dead from (.+)$/, m => ({ key: 'danger', cause: `you were almost dead from ${m[1]}`, v: -25, half: 14 })],
  [/^Was in danger from (.+)$/, m => ({ key: 'danger', cause: `you were in danger from ${m[1]}`, v: -15, half: 10 })],
  [/^Was (?:out of danger|alive and out)\b/, () => ({ key: 'danger', cause: 'the danger was over', v: 10, half: 5 })],
  [/^Fell (?:into the water|off the horse)$/, m => ({ key: m[0], cause: `you ${low(m[0])}`, v: -12, half: 3 })],
  [/^Got a small wound$/, () => ({ key: 'wound', cause: 'you hurt your paw', v: -6, half: 3 })],
  [/^Woke up from the (cold|rain|snow|hunger)$/, m => ({ key: `woke:${m[1]}`, cause: `the ${m[1]} woke you`, v: -8, half: 4 })],
  [/^Found out how to make (.+?)(?::|$)/, (m, s) => { const it = m[1]!.replace(/^(?:an?|the) /, ''); if (IN_PARTS.test(it)) return undefined; return { key: `made:${it}`, ...(s.built.some(b => b.name.replace(/^(?:the|my) /i, '') === it) ? { cause: `you finished the ${it}` } : { cause: `you made ${m[1]} for the first time` }), ...(GREAT.test(it) ? { v: 16, half: 8 } : { v: 8, half: 4 }) } }],
  [/^Built the (.+)$/, (m, s) => { const hours = Math.max(0, ...s.built.filter(b => b.name.replace(/^(?:the|my) /i, '') === m[1] || b.what === m[1]).map(b => b.work)); return { key: `made:${m[1]}`, cause: `you finished the ${m[1]}`, v: Math.min(20, 5 + 2.5 * hours), half: Math.min(10, 3 + hours) } }],
  [/^Made a (?:raft|boat out of a log)$/, m => ({ key: 'made:boat', cause: `you ${low(m[0])}`, v: 22, half: 10 })],
  [/^(?:Cut down a .+|Split a rock into two halves|Opened an old .+)$/, m => ({ key: m[0], cause: `you ${low(m[0])}`, v: 12, half: 5 })],
  [/^Made (?!a fire$)(?:an? )?([a-z ]+)$/, m => ({ key: `made:${m[1]}`, cause: `you made ${m[0].slice(5)}`, v: 5, half: 2 })],
  [/^Saw that (.+) stays beside him$/, m => ({ key: 'stays', cause: `${low(m[1]!)} stayed beside you`, v: 20, half: 12 })],
  [/^Saw that (.+) came to meet him$/, m => ({ key: 'meets', cause: `${low(m[1]!)} came to meet you`, v: 7, half: 3 })],
  [/^Stroked (?!the horse$)(.+)$/, m => ({ key: 'stroked', cause: `you stroked ${m[1]}`, v: 5, half: 2 })],
  [/^Read a letter$/, () => ({ key: 'letter', cause: 'you read a letter', v: 9, half: 5 })],
  [/^Sang a song$/, () => ({ key: 'sang', cause: 'you sang a song', v: 4, half: 2 })],
]
const named = (t: string) => t.toLowerCase().replace(/^(?:an?|the|your) /, '')
/** Is this loss put right by what happened now? The thing is there again, or it is whole again. A thing that he only walks to or speaks of is not. */
function rights(key: string, event: string): boolean {
  const [kind, ...rest] = key.split(':'), of = named(rest.join(':')).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), has = (verbs: RegExp) => !!of && new RegExp(`^(?:${verbs.source}) (?:[a-z]+ ){0,3}?${of}\\b`, 'i').test(event)
  if (key === 'burned') return /^(?:Built|Finished|Mended) .*\b(?:cover|roof)\b/.test(event)
  if (key === 'burned floor') return /^(?:Built|Finished|Mended) .*\bfloor\b/.test(event)
  if (kind === 'broke') return has(/Built|Made|Mended|Burned/)
  return kind === 'gone' && !/ is gone$/.test(event) && (has(/Found|Picked up|Took up|Made|Stroked|Leaned on|Got on|Saw that something brought/) || new RegExp(`^Saw (?:that )?(?:(?:an?|the) )?(?:young )?(?:[a-z]+ )?${of}\\b(?! run)`, 'i').test(event))
}
/** What is told him once and is no event. */
const NEWS: [RegExp, (m: RegExpExecArray) => New][] = [
  [/^The (.+) smells? bad\. You cannot eat that any more\.$/, m => ({ key: `rot:${m[1]}`, cause: `the ${m[1]} went bad`, v: -7, half: 3 })],
  [/^The (.+) are soft and smell bad\. You cannot eat that any more\.$/, m => ({ key: `rot:${m[1]}`, cause: `the ${m[1]} went bad`, v: -7, half: 3 })],
  [/^The ([a-z ]+) broke\.$/, m => ({ key: `broke:${m[1]}`, cause: `the ${m[1]} broke`, v: -11, half: 5 })],
]
/** Food, a night, an animal and work that worked take the edge off. */
const GOOD = /^(?:Ate |Stroked |Built |Made |Mended |Cooked |Caught a fish|Sang )/

/** When it was, as he would say it. */
export function whenWas(at: number, now: number): string {
  const h = hourOf(at), days = dayOf(now) - dayOf(at)
  if (now - at < 3 * HOUR) return 'A while ago'
  if (h >= 21 || h < 5) return now - at < DAY ? 'In the night' : 'Some nights ago'
  return days > 1 ? 'Some days ago' : days ? 'Yesterday' : h < 12 ? 'This morning' : h < 17.5 ? 'This afternoon' : 'Earlier this evening'
}
/** How much of it is left. */
export const left = (o: Pick<Stir, 'v' | 'at' | 'half'>, now: number): number => o.v * 0.5 ** (Math.max(0, now - o.at) / HOUR / o.half)
/** His mood: where his needs are, and what happened on top. Near the top and near the floor the same thing moves him less, so it ends at neither. */
export const moodOf = (base: number, sum: number): number => { const s = Math.min(MOST, Math.max(-MOST, sum)); return Math.min(100, Math.max(0, base + s * (s > 0 ? Math.min(1, (100 - base) / 40) : Math.min(1, Math.max(0, base - FLOOR) / 35)))) }
/** The other way round, after a start of the program: what his needs had come to. */
function baseOf(level: number, sum: number): number { let a = 0, b = 100; for (let i = 0; i < 20; i++) { const m = (a + b) / 2; if (moodOf(m, sum) < level) a = m; else b = m } return (a + b) / 2 }

const num = Number.isFinite, isStir = (o: unknown): o is Stir => { const s = o as Stir; return !!s && typeof s.key === 'string' && typeof s.cause === 'string' && num(s.v) && num(s.at) && num(s.half) && s.half > 0 && num(s.told) }
const only = <T>(o: unknown, is: (v: T) => boolean): Record<string, T> => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o as Record<string, T> : {}).filter(([, v]) => is(v)))
/** A broken file, or one from a later program, is an empty one: then his mood is how his needs stand. */
function read(file: string): File | undefined {
  const f = loadPart<File>(file)
  return f?.v !== 1 ? undefined : { v: 1, stirs: Array.isArray(f.stirs) ? f.stirs.filter(isStir) : [], rows: only<Row>(f.rows, r => !!r && num(r.n) && num(r.at)), met: only<number>(f.met, num), eased: num(f.eased) ? f.eased! : 0 }
}

export class Stirs implements Part {
  readonly name = 'stirs' as const
  #b: Body
  #file: string
  #f: File
  #base: number | undefined
  #at = 0
  #new: boolean // his first time with this: his mood from before says nothing about his needs
  #news: ReadonlySet<string> | undefined // what he was told once and what this has seen already
  #body: { key: string; text: string; at: number } | undefined // what his body does after a row in vain, or when it works at last
  #awake = '' // what keeps him awake just now. The window shows it first
  #offers = new Map<string, () => void>()
  #shown: { why: string[] } = { why: [] }
  constructor(l: Lends) { this.#b = l.body; this.#file = join(l.dir, 'stirs.json'); const f = read(this.#file); this.#new = !f; this.#f = f ?? { v: 1, stirs: [], rows: {}, met: {}, eased: 0 } }

  get all(): readonly Stir[] { return this.#f.stirs }
  #sum(now: number) { return this.#f.stirs.reduce((n, o) => n + left(o, now), 0) }

  // ---- what happens

  /** Something happened that gets to him. The same thing again does not come on top of itself: the stronger one counts. */
  stir(n: New): void {
    const now = this.#b.now(), had = this.#f.stirs.find(o => o.key === n.key), was = had ? left(had, now) : 0
    if (!n.v || (had && was * n.v > 0 && Math.abs(was) >= Math.abs(n.v))) return
    const o: Stir = { ...n, at: now, told: 0 }
    this.#f.stirs = [...this.#f.stirs.filter(o => o !== had), o].sort((a, b) => Math.abs(left(b, now)) - Math.abs(left(a, now))).slice(0, KEEPS)
    if (Math.abs(n.v) >= LARGE) this.#b.state.feeling = null // his own word for it was about the time before
    this.#keep()
  }
  /** Only what the world names as a cause. */
  touched(much: number, cause: string): void { this.stir({ key: cause, cause, v: Math.max(-12, Math.min(12, much * 1.5)), half: 3 }) }

  pulse(s: State, now: number, event?: string): void {
    const news = s.news.filter(t => this.#news && !this.#news.has(t))
    this.#news = new Set(s.news)
    this.#follows(s, now) // his needs until now, with what was in him until now
    if (event) this.#happens(s, now, event)
    for (const t of news) for (const [is, what] of NEWS) { const m = is.exec(t); if (m) { this.stir(what(m)); break } }
    if (s.body.company > 40) this.#ends('alone')
    else if (s.body.company < 15 && now - Math.max(s.born, s.heard.at(-1) ?? 0, s.back.at(-1)?.at ?? 0) > 2 * DAY && !this.#f.stirs.some(o => o.key === 'alone')) this.stir({ key: 'alone', cause: 'nobody has talked with you for days', bare: true, v: -10, half: 24 })
    const stays = this.#f.stirs.filter(o => Math.abs(left(o, now)) >= FADED || now - o.at < DAY)
    if (stays.length < this.#f.stirs.length) { this.#f.stirs = stays; this.#keep() }
    s.mood = { at: now, level: moodOf(this.#base!, this.#sum(now)) }
    if (s.activity.kind !== 'rest' || !s.activity.awake) this.#awake = ''
    const why = [...this.#f.stirs].filter(o => o.key === this.#awake || Math.abs(left(o, now)) >= STILL && !/\p{Lu}/u.test(o.cause) && !o.key.startsWith('voice:')).sort((a, b) => Number(b.key === this.#awake) - Number(a.key === this.#awake) || Math.abs(left(b, now)) - Math.abs(left(a, now))).slice(0, 3).map(o => `${big(o.cause)}.`)
    if (why.join() !== this.#shown.why.join()) this.#shown = { why }
  }
  #follows(s: State, now: number) {
    const { happy } = needs(s, now)
    if (this.#new) { this.#new = false; this.#base = happy; this.#keep() }
    this.#base ??= baseOf(s.mood.level, this.#sum(now))
    if (this.#at) this.#base = happy + (this.#base - happy) * Math.exp(-Math.max(0, now - this.#at) / HOUR / FOLLOWS)
    this.#at = now
  }
  #happens(s: State, now: number, event: string) {
    if (isSpeech(event)) return this.#voice(event, now)
    if (/^Woke up(?: from |$)/.test(event)) this.#night(s, now)
    for (const o of this.#f.stirs) if (rights(o.key, event)) this.#ends(o.key)
    for (const [is, what] of EVENTS) { const m = is.exec(event), n = m && what(m, s); if (n) { this.stir(n); break } }
    if (isDeed(GOOD, event) || (event === 'Stood up again' && s.body.warm > 60 && s.fires.some(f => f.until > now && Math.hypot(f.x - s.x, f.z - s.z) < 3))) this.#eases(now)
  }
  #voice(event: string, now: number) {
    const who = event.slice(0, event.indexOf(' said: "')), name = who === 'A voice' || who.startsWith('A letter') ? '' : who, was = Object.hasOwn(this.#f.met, who) ? this.#f.met[who] : undefined
    this.#f.met = Object.fromEntries([...Object.entries(this.#f.met).filter(([k]) => k !== who), [who, now] as const].slice(-MOST_MET))
    this.#ends('alone')
    const back = name && was !== undefined && now - was > DAY
    this.stir({ key: `voice:${who}`, cause: `${name || 'somebody'} ${back ? 'came back and talked' : 'talked'} with you`, v: back ? 16 : 8, half: back ? 8 : 3 })
    this.#keep()
  }
  /** A good sleep takes half of all away. */
  #night(s: State, now: number) {
    this.#f.rows = {}
    if (now - (s.events.findLast(e => isDeed(/^(Went to sleep|Fell asleep)/, e.text))?.at ?? now) < 3 * HOUR) return
    this.#f.stirs = this.#f.stirs.map(o => ({ ...o, v: o.v * NIGHT })); this.#keep()
  }
  #eases(now: number) {
    if (now - this.#f.eased < EASED || !this.#f.stirs.some(o => o.v < 0)) return
    this.#f.eased = now; this.#f.stirs = this.#f.stirs.map(o => (o.v < 0 ? { ...o, v: o.v * EASES } : o)); this.#keep()
  }
  #ends(key: string) { if (this.#f.stirs.some(o => o.key === key)) { this.#f.stirs = this.#f.stirs.filter(o => o.key !== key); this.#keep() } }

  /** What came of an act of his: the same thing in vain again weighs more each time, and when it works at last he feels that too. It gives how much it got to him, 0 to 1. */
  came(c: Came): number {
    const now = this.#b.now(), burned = c.name === 'try' && !c.failed ? /\bOne fell into the fire\./.test(c.result) : false
    if (burned) { this.stir({ key: 'burnt food', cause: 'a part of your food fell into the fire', v: -11, half: 5 }); return 11 / MOST }
    const is = meant(c)
    if (!is) return 0
    const row = is.how ? `${is.key}/${is.how}` : is.key, key = `vain:${row}`, mine = (k: string) => k === is.key || k.startsWith(`${is.key}/`), fresh = Object.entries(this.#f.rows).filter(([, r]) => now - r.at < ROW)
    if (is.ok) { // it ends each way in which it was in vain
      const had = Math.max(0, ...fresh.filter(([k]) => mine(k)).map(([, r]) => r.n))
      if (!had) return 0
      this.#f.rows = Object.fromEntries(fresh.filter(([k]) => !mine(k))); this.#f.stirs = this.#f.stirs.filter(o => !(o.key.startsWith('vain:') && mine(o.key.slice(5)))); this.#keep()
      if (this.#body && mine(this.#body.key.slice(5))) this.#body = undefined
      if (had < 2) return 0
      const v = Math.min(14, 3 + 3 * had)
      this.stir({ key: `worked:${is.key}`, cause: `${is.well} at last`, v, half: 3 })
      if (had > 2) this.#says(key, `At last ${is.well}. Your shoulders come down.`)
      return v / MOST
    }
    const last = fresh.find(([k]) => k === row)?.[1]
    if (is.looks && last && now - last.at < HOUR) return 0
    const n = (last?.n ?? 0) + 1, v = VAIN[Math.min(n, VAIN.length) - 1]! * (is.much ?? 1)
    this.#f.rows = Object.fromEntries([...Object.entries(this.#f.rows).filter(([k]) => k !== row), [row, { n, at: now }] as const].slice(-MOST_ROWS))
    this.#ends(key); this.#ends(`worked:${is.key}`)
    this.stir({ key, cause: `${is.bad}${n > 2 ? ', again and again' : ''}`, v: -v, half: n > 2 ? 4 : 2 })
    this.#keep()
    if (n === 2) this.#says(key, `That was the second time that ${is.bad}.`)
    if (n === 3) this.#says(key, `That was the third time that ${is.bad}. Your jaw is tight.`)
    if (n === 4) this.#says(key, `That was the fourth time that ${is.bad}. Heat goes up into your ears.`)
    if (n === 6) this.#says(key, `Once more ${is.bad}. Your claws dig into your own paws.`)
    return n > 2 ? v / MOST : 0
  }
  #says(key: string, text: string) { this.#body = { key, text, at: this.#b.now() } }
  /** How much this event got to him just then, 0 to 1. The night keeps a moment for it. */
  of(event: string, at: number): number { const s = this.#b.state; for (const [is, what] of EVENTS) { const m = is.exec(event), n = m && what(m, s); if (n) return this.#f.stirs.some(o => o.key === n.key && Math.abs(o.at - at) < HOUR / 6) ? Math.min(1, Math.abs(n.v) / MOST) : 0 } return isSpeech(event) ? 0.3 : 0 }

  // ---- what he hears

  tell(s: State, now: number): Fact[] {
    this.#offers.clear()
    const b = this.#body, out: Fact[] = []
    if (b && now - b.at < HEARS) { const key = `stirs ${b.at} ${b.text}`; out.push({ key, text: b.text, weight: 0.95 }); this.#offers.set(key, () => { this.#body = undefined }) }
    if (s.activity.kind !== 'sleep') for (const o of this.#f.stirs) {
      const due = BACK[o.told], text = this.#words(o, now), v = Math.abs(left(o, now))
      if (due === undefined || Math.abs(o.v) < LARGE * 0.5 || v < STILL || (o.v > 0 && o.told) || now - o.at < due * HOUR || !isFact(text) || !this.#large(o)) continue
      const key = `stirs ${o.key} ${o.at} ${o.told}`
      out.push({ key, text, weight: 0.4 + v / 100 })
      this.#offers.set(key, () => { this.#f.stirs = this.#f.stirs.map(p => (p.key === o.key && p.at === o.at ? { ...p, told: p.told + 1 + BACK.slice(p.told + 1).filter(h => this.#b.now() - p.at >= h * HOUR).length } : p)); this.#keep() })
    }
    return out
  }
  told(keys: readonly string[]): void { for (const k of keys) this.#offers.get(k)?.(); this.#offers.clear() }
  /** Large when it happened: a night has taken half of it. */
  #large(o: Stir): boolean { return o.half >= 4 && Math.abs(o.v) >= LARGE * (dayOf(this.#b.now()) > dayOf(o.at) ? NIGHT : EASES) }
  #words(o: Stir, now: number): string { return o.bare ? `${big(o.cause)}.` : `${whenWas(o.at, now)} ${o.cause}.` }

  /** What does not let him sleep at once: something large from this day, one time for each thing. Never when his body needs the sleep or anything else. It gives the fact, and then it is used. */
  wakeful(): string | undefined {
    const s = this.#b.state, now = this.#b.now(), b = s.body, n = needs(s, now), h = hourOf(now)
    if (!s.woke || awakeHours(s, now) >= TRIED_AWAKE || (h < 17 && h >= 5) || stepOf(s) !== 'well' || b.sick || b.fear >= 38 || [n.food, n.water, n.warm, n.toilet, n.sleep, n.health].some(v => v < LOW + 5)) return
    const [o] = this.#f.stirs.filter(o => !o.woke && !o.bare && o.at > s.woke && Math.abs(left(o, now)) >= LARGE * 0.6 && this.#large(o) && isFact(this.#words(o, now))).sort((x, y) => Math.abs(left(y, now)) - Math.abs(left(x, now)))
    if (!o) return
    this.#awake = o.key
    this.#f.stirs = this.#f.stirs.map(p => (p === o ? { ...o, woke: true, told: Math.max(1, o.told) } : p)); this.#keep()
    return this.#words(o, now)
  }

  /** For the window: the causes, without who spoke to him and without a name that he gave. */
  shows(): { why: string[] } { return this.#shown }
  held(by: number): void { if (by > 0) { this.#at += this.#at && by; this.#f = { ...this.#f, stirs: this.#f.stirs.map(o => ({ ...o, at: o.at + by })), rows: Object.fromEntries(Object.entries(this.#f.rows).map(([k, r]) => [k, { ...r, at: r.at + by }])) }; if (this.#f.stirs.length) this.#keep() } }
  wentBack(now: number, by: number): void { this.#at = Math.min(this.#at, now); this.#f = setBack(this.#f, now, by); if (this.#f.stirs.length) this.#keep() }
  close(): void { this.#offers.clear() }
  #keep() { saveLater(this.#file, this.#f) }
}
