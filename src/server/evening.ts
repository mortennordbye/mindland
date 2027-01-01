/** The end of his day, only with "evening": the one piece of work that he names for tomorrow, what of his lies outside when it gets dark, and what of the day comes back to him by the fire. Facts only. */
import { DAY, dayOf, hourOf, LIGHT } from '../shared/clock.ts'
import { list, stuff, stuffIn, type FormName } from '../shared/craft.ts'
import { exposure, homeAt, roofed, type Built, type Heap } from '../shared/made.ts'
import { hisHeaps, homeOf } from '../shared/store.ts'
import { fromPaws, isDeed, isSpeech } from '../shared/speech.ts'
import type { State } from '../shared/state.ts'
import { alike, words } from './alike.ts'
import { nextDeed } from './didof.ts'
import { called, farOf, stillTakes, wantsOf, workWords } from './begun.ts'
import type { Lore } from './lore.ts'
import type { Memory, Moment } from './memory.ts'
import { amount, haveAt } from './present.ts'
import { sayable } from './sayable.ts'
import { where } from './sights.ts'
import { brief, type Wish } from './wishes.ts'
import { jobFor, PLACES, refuses } from './chosen.ts'

/** The work that he named for a day, in his words. lived: when he last did something for it, in the time of his life. wish, step: what it belongs to. piece: what he wants at his place, see picture.ts, when his words name it. told: the last day on which he heard it. led: the last day on which its wish came in front for it. did: so many things he had done of it. */
export type Job = { text: string; at: number; lived: number; wish?: number; step?: string; piece?: number; told?: number; led?: number; did?: number }
const MORNING = 4, DUSK = 17, FIRE = 4 // hours of his clock, and metres
export const HOLDS = 2 * DAY // so long a job stays when he does nothing for it

const NEXT = nextDeed('cut chop walk raise set carry weed plant sow split drag hammer lash close cover smoke catch fish clear start begin go come look then'.split(' '))
const LEAD = /^(?:(?:so|then|and|but|right|ok|okay|well|first|now),? |tomorrow(?: morning)?\b[:,]? *|(?:first thing )?in the morning\b,? *|first thing\b,? *|(?:I will|I['’]ll|I am going to|I['’]m going to|I['’]m gonna|I want to|gonna|(?:I|I['’]ve) gotta|I go and|I)\s+|to (?=\p{L}))+/iu
const NONE = /^(?:nothing|none|no|null|undefined|n\/a|-+|empty|no (?:plan|plans|work|job)|I do not know|I don['’]t know)?[.!]?$/i
/** One piece of work, as he said it. The first one when he names more. What he does not do is none. */
export function oneJob(said: unknown): string | undefined {
  if (typeof said !== 'string') return
  const first = said.replace(/["“”]/g, "'").replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+(?=\S)|;\s*|\n/)[0]!, bare = first.replace(LEAD, ''), one = brief(bare.split(NEXT)[0]!.replace(/[\s.,!?:]+$/, ''), 110)
  return NONE.test(one) || refuses(one) || one.length < 3 ? undefined : one[0]!.toUpperCase() + one.slice(1)
}
/** For which day it is. What he says before the first light is for the day that begins. */
export const jobDay = (now: number): number => dayOf(now) + (hourOf(now) < LIGHT ? 0 : 1)
/** Its day has begun. */
export const isDue = (j: Job, now: number): boolean => dayOf(now) > jobDay(j.at) || (dayOf(now) === jobDay(j.at) && hourOf(now) >= MORNING)
/** A new job with the wish that it is for. The same words again keep the time that counts. */
export function jobOf(text: string, now: number, lived: number, open: readonly Wish[], front?: Wish, piece?: number): Job {
  const w = jobFor(text, open, front), step = w?.plan?.find(s => !s.done && !s.gone && (alike(s.text, text) || alike(text, s.text)))?.text
  return { text, at: now, lived, ...(w && { wish: w.id }), ...(step && { step }), ...(piece !== undefined && { piece }) }
}

const BUILDS = /^(?:(?:(?:go|carry|keep) on (?:with|building|tying|laying)|work (?:more )?on|continue(?: with)?|start(?: with)?|build|finish|complete|make|set(?: up)?|raise|put up|tie|lay|bind|lash|fasten|close|cover)\s+)?(?:(?:the|my) )?(?:(?:rest|last part|other part) of )?/i, MANY = /\b(?:each|every|all|both|more|two|three|four|five|six|\d+)\b/i
/** The thing itself that he meant to build stands now: "tie the beams", and he built the beams on the posts. One of many posts, or one half of a roof, is not it. */
export function stands(job: string, texts: readonly string[]): boolean {
  const name = (t: string) => t.split(PLACES)[0]!.trim().toLowerCase().replace(/^(?:the|my|an?) /, ''), it = name(job.trim().replace(BUILDS, ''))
  return it !== '' && !MANY.test(job) && texts.some(t => { const is = /^(?:Built|Finished) (.+)$/.exec(t); return !!is && name(is[1]!) === it })
}

/** What he knows of what this work needs: how far the thing is that it names and what still goes into it, or where he knew the stuff that it names. */
export function jobNeeds(j: Job, s: State, lore: Pick<Lore, 'forWork'> | undefined, now: number): string | undefined {
  const mine = words(j.text), b = s.built.filter((b): b is Built & { what: FormName } => b.left > 0 && !b.held && b.what !== 'mailbox').map(b => ({ b, n: [...words(called(b))].filter(w => mine.has(w)).length })).filter(o => o.n).sort((a, b) => b.n - a.n || far(a.b, s) - far(b.b, s))[0]?.b
  if (b) {
    const takes = wantsOf(b.what, haveAt(s, b, true, workWords(b)), b), lacks = takes.open.filter(o => o.state === 'none').map(o => o.takes.split(/, | or /)), name = called(b), knows = lacks.length ? lore?.forWork(lacks, b, s, now) : undefined
    return sayable(`${/^(?:the|your) /i.test(name) || /^\p{Lu}/u.test(name) ? name[0]!.toUpperCase() + name.slice(1) : `The ${name}`} ${/(?<!s)s$/.test(name.split(' of ')[0]!) ? 'are' : 'is'} ${farOf(b)}. ${stillTakes(takes, far(b, s) < 9)}${knows ? ` ${knows.says}` : ''}`)
  }
  const kind = stuffIn(j.text)
  return kind && !(s.carry[kind]?.n) ? lore?.forWork([[kind]], s, s, now)?.says : undefined
}

const DRY = 0.35, isDry = (h: Heap, k: string) => !stuff(k).food && (stuff(k).tinder ?? 0) >= 0.3 && h.has[k]!.wet < DRY // what a fire begins with
/** What of his lies under the open sky: his tools, and dry stuff that a fire begins with. A basket or a pot can stand there on purpose. It is dusk, and he has a roof. key: what lies there, so that the same is told one time. */
export function liesOutside(s: State, now: number): { text: string; key: string } | undefined {
  const h = hourOf(now), home = homeOf(s)
  if ((h < DUSK && h >= MORNING) || !home || !roofed(home)) return
  const all = hisHeaps(s).filter(o => !o.in && !homeAt(s.built, o.x, o.z) && exposure(s.built, o.x, o.z).rain > 0.3).sort((a, b) => far(a, s) - far(b, s)), of = (o: Heap, ok: (k: string) => boolean) => Object.entries(o.has).filter(([k, b]) => b.n > 0 && ok(k)).map(([k, b]) => amount(k, b.n))
  const tools = all.filter(o => of(o, isTool).length), dry = all.filter(o => of(o, k => isDry(o, k)).length && far(o, home) < 25), took = [...tools.slice(0, 2), ...dry.filter(o => !tools.slice(0, 2).includes(o)).slice(0, 1)]
  if (!took.length) return
  const says = took.map(o => { const what = of(o, k => isTool(k) || isDry(o, k)).slice(0, 3); return { what: list(what), at: where(s, o), id: `${o.id} ${what.join()}` } })
  return { text: sayable(`Under the open sky ${/^an? /.test(says[0]!.what) && !/ and |, /.test(says[0]!.what) ? 'lies' : 'lie'} ${says.map(o => `${o.what}, ${o.at}`).join('; and ')}.`), key: says.map(o => o.id).join(';') }
}
const isTool = (k: string) => !!stuff(k).tool && !/^basket$|pot$/.test(k), far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

/** He sits by a fire that burns, in the evening. */
export const byFire = (s: State, now: number): boolean => hourOf(now) >= 18 && s.fires.some(f => f.until > now && far(f, s) < FIRE)
/** One moment of this day that was more than work: an animal, a find, a person, or something that went wrong. The one that weighs most. */
export function ofToday(memory: Memory, now: number, told: ReadonlySet<number>): Moment | undefined {
  return memory.day(now).map(o => o.m).find(m => dayOf(m.at) === dayOf(now) && now - m.at > DAY / 12 && m.kind === 'happened' && !m.pale && !told.has(m.id) && !fromPaws(m.text) && !isDeed(/^(?:Tried |Woke up|Gathered|Picked up|Laid down|Ate |Drank|You |After you |Found out how)/, m.text) && (!isSpeech(m.text) || !/\?"$/.test(m.text)))
}
