import { clockTime, DAY, dayNumber, dayOf, HOUR, hourOf, partOfDay } from '../shared/clock.ts'
import { strengthOf, STRONG, inWords, type Habit } from '../shared/habits.ts'
import { episodeEvent, sinceWords, STEP_NAMES, type NeedKey, type StepName } from '../shared/need.ts'
import type { State } from '../shared/state.ts'
import { HELPS, LEAST_WORTH, unsureOf, worthNow, type Gave, type Tie } from '../shared/ties.ts'
import type { HabitKeeper } from './habits.ts'
import type { Journal, Step } from './journal.ts'
import type { NeedKeeper } from './needs.ts'
import type { Ties } from './ties.ts'
import { aboutNeed, nowOf, openStep, type PlanStep, type Wish } from './wishes.ts'

/** The most important of what goes on in him, all in his own words. next: what he will or wants to do. plan: only when he works on a wish with steps, and now is the step that he can go on with, -1 for none. */
export type OnMind = { at: number; day: number; clock: string; feeling: string; thought: string; next: string; plan: { wish: string; steps: PlanStep[]; now?: number } | null; wants: string[]
  // Only with "needs", and only for now, never for a moment of the past:
  body?: { need: NeedKey; step: StepName; since: string }[] // the worst first. Empty when all is well. since: "since this morning". Empty when nobody knows it
  waits?: string | null // "His plan waits: his belly hurts." Null when it does not hurt, and for a plan about that need
  looksAfter?: { name: string; gave: string; seen: string; unsure: boolean; routine: string }[] // THINGS at most. fewer when it hurts. gave: "Fed him two times." seen: "Last look this morning." routine: "a habit in the morning", "no routine yet"
  wonders?: string[] // his questions, in his own words. Only with "interest", and only when there are some
  learned?: string[] // the last bad time of a need, for one day after it, and while the same need presses again
}
/** Where the four fields come from. World.grown has needs and ties, and World.habits the habits. */
export type Cares = { state: State; now: number; needs?: Pick<NeedKeeper, 'all' | 'episodes' | 'quiet' | 'worst'>; ties?: Pick<Ties, 'all'>; habits?: Pick<HabitKeeper, 'of'>; wonders?: readonly string[] }

const WANTS = 3, THINGS = 3, LESSONS = 2, BACK = 40 // so many steps back it looks for his last words
const WILL = /\b(I['’]ll|I will|I['’]m going to|I am going to|I want to|I['’]d like to|I would like to|I['’]d love to|I hope to|I could|I might|maybe I|perhaps I)\b/i
const NOT = /\bI(?: will| am going to| want to| could| might|['’]ll|['’]m going to) (?:not|never)\b|\bI could(?:n['’]t| hardly)\b/i
const sentences = (text: string) => text.split(/(?<=[.!?]["”’']?)\s+/).map(s => s.trim()).filter(Boolean)
const first = (text: string) => sentences(text)[0] ?? ''

/** Takes the last sentence about what he will do out of a thought. What he will not do is no next step. */
export function split(text: string): { thought: string; next: string } {
  const all = sentences(text), i = all.findLastIndex(s => WILL.test(s) && !NOT.test(s))
  return { thought: all.filter((_, k) => k !== i).join(' '), next: all[i] ?? '' }
}
const wordsOf = (s: Step) => {
  const own = (s.self ?? []).join(' ').trim()
  return own || (s.did ?? []).filter(d => d.name === 'talk_to_yourself' && d.ok !== false).map(d => String((d.input as { words?: unknown } | null)?.words ?? '')).join(' ').trim()
}

// ---- what a visitor reads about his body and his things. None of it reaches him

/** Why his plan waits. */
export const HURTS: Record<NeedKey, string> = { food: 'his belly hurts', water: 'his head hurts from thirst', warm: 'he hurts from the cold', sleep: 'he can hardly stay awake', toilet: 'his bladder hurts', clean: 'his skin burns' }
const GAVE: [Gave, string][] = [['food', 'Fed him'], ['keeps', 'Kept his food'], ['warm', 'Kept him warm'], ['dry', 'Kept him dry'], ['rest', 'Gave him rest'], ['water', 'Gave him water']]
const FEW = ['', 'once', 'two times', 'three times', 'four times', 'five times'], DAYS = ['', '', 'two', 'three', 'four', 'five', 'six']

/** When it was, seen from now: "this morning", "yesterday", "three days ago". */
export function agoWords(at: number, now: number): string {
  const days = dayOf(now) - dayOf(at), part = partOfDay(at).replace('late morning', 'morning')
  if (now - at < HOUR) return 'a short time ago'
  if (days <= 0) return part === 'midday' ? 'around midday' : part !== 'night' ? `this ${part}` : hourOf(at) < 12 ? 'in the night' : 'tonight'
  return days > 1 ? `${DAYS[days] ?? 'many'} days ago` : 'yesterday'
}
/** The most important thing that it did for him. Only one, so that a thing stays two lines. */
export function gaveWords({ gave }: Pick<Tie, 'gave'>): string {
  const [what, words] = GAVE.find(([k]) => gave[k]) ?? []
  return !what ? 'Gave him nothing yet.' : what === 'food' ? `${words} ${FEW[Math.max(1, gave.food!.n)] ?? 'many times'}.` : what === 'warm' && gave.dry ? `${words} and dry.` : `${words}.`
}
/** The time of the day of a routine and how strong it is. It stands behind the name of the thing. */
export function routineWords(h: Habit | undefined, now: number): string {
  const strong = h ? strengthOf(h, now) : 0
  if (!h || (h.meant === undefined && strong <= 0.35)) return 'no routine yet'
  const p = /^in (.+)$/.exec(h.when)?.[1]
  const when = p ? (p === 'midday' ? 'around midday' : p === 'night' ? 'at night' : `in the ${p}`) : /after .+$/.exec(inWords({ ...h, act: 'visit', place: '' }, now).text)?.[0].replace('your', 'his') ?? 'each day'
  if (h.meant !== undefined) return `${p ? `each ${p === 'midday' ? 'day around midday' : p}` : when}, ${strong >= STRONG ? 'as he decided' : 'he decided'}`
  return `${strong >= STRONG ? 'a habit' : 'becoming a habit'} ${when}${dayOf(now) - (h.days.at(-1) ?? dayOf(h.at)) > 2 ? ', but it fades' : ''}`
}
function thing(t: Tie, now: number, h: Habit | undefined) {
  const unsure = unsureOf(t, now) >= 1, never = t.made && !t.old && !t.runs.length && t.seen <= t.since
  const seen = never ? `Made ${agoWords(t.since, now)}${unsure ? ', and he has not looked since' : ''}.` : `Last look ${agoWords(t.seen, now)}.${unsure ? ' He does not know how it stands.' : ''}`
  return { name: t.name[0]!.toUpperCase() + t.name.slice(1), gave: gaveWords(t), seen, unsure, routine: routineWords(h, now) }
}
function cared({ state, now, needs, ties, habits, wonders }: Cares, w: Wish | undefined, open: readonly Wish[]): Pick<OnMind, 'body' | 'waits' | 'looksAfter' | 'learned'> {
  if (state.died) return {}
  const all = needs?.all.filter(n => n.step > 0) ?? [], worst = needs?.quiet ? needs.worst : undefined, about = w ? [w] : open
  const helps = (t: Tie) => Number(!!worst && HELPS[worst.key].some(g => t.gave[g])) // what can end the pain comes first
  const past = [...needs?.episodes ?? []].sort((a, b) => b.to - a.to).filter((e, i, l) => l.findIndex(o => o.need === e.need) === i)
  return {
    ...(wonders?.length && { wonders: wonders.slice(0, THINGS) }),
    ...(needs && {
      body: all.map(n => ({ need: n.key, step: STEP_NAMES[n.step] as StepName, since: n.guess ? '' : sinceWords(n.since, now) })),
      waits: worst && about.length && !about.some(w => aboutNeed(nowOf(w), worst.key)) ? `${w?.plan ? 'His plan waits' : 'What he wants must wait'}: ${HURTS[worst.key]}.` : null,
      learned: past.filter(e => now - e.to < DAY || all.some(n => n.key === e.need && n.step > 1)).map(episodeEvent).filter(Boolean).slice(0, LESSONS).map(t => `He ${t[0]!.toLowerCase()}${t.slice(1)}.`),
    }),
    ...(ties && { looksAfter: ties.all.map(t => ({ t, worth: worthNow(t, now) })).filter(o => o.worth >= LEAST_WORTH).sort((a, b) => helps(b.t) - helps(a.t) || b.worth - a.worth).slice(0, worst ? THINGS - 1 : THINGS).map(({ t }) => thing(t, now, habits?.of(t.id)[0])) }),
  }
}

/** at: a moment of the past. Of a plan only the steps as they are now are kept, so the past has none. Null before his first words. cares: his body and his things, or nothing without "needs". */
export function onMind(journal: Pick<Journal, 'back' | 'after'>, wishes: { all: readonly Wish[]; working: Wish | undefined }, born: number, at?: number, cares?: Cares): OnMind | null {
  let left = BACK
  for (const s of journal.back(at === undefined ? Infinity : journal.after(at))) {
    if (left-- <= 0) break
    const text = s.kind === 'thought' ? wordsOf(s) : ''
    if (!text) continue
    const w = at === undefined ? wishes.working : undefined
    const open = wishes.all.filter(w => (at === undefined ? w.is === 'open' : w.at <= at && (w.is === 'open' || (w.ended ?? 0) > at)))
    return { at: s.at, day: dayNumber(born, s.at), clock: clockTime(s.at), feeling: s.feeling, ...split(text), plan: w?.plan ? { wish: first(w.text), steps: w.plan, now: w.plan.indexOf(openStep(w)!) } : null, wants: w ? [] : open.slice(-WANTS).reverse().map(w => first(w.text)), ...(cares && at === undefined && cared(cares, w, open)) }
  }
  return null
}
