/**
 * When the model of the night thinks with him by day: the first thought after a whole night, when he is stuck, and, with a switch of its own, when he is truly bored.
 * It is the same request in the same conversation, so it is still his own mind. He is not told about it. Plain functions: no request and no disk.
 */
import { DAY, dayOf, HOUR } from '../shared/clock.ts'
import { BORED_FROM } from '../shared/drive.ts'
import { fromPaws, isDeed } from '../shared/speech.ts'
import { LOW, needs, type State } from '../shared/state.ts'
import type { Step } from './journal.ts'
import { WHOLE, type Sleep } from './night.ts'
import type { PlanStep, Wish } from './wishes.ts'

export const LONG_ANSWER = 12_000 // tokens. The contact ends after two minutes, and in that time not more than this comes
export const NEAR_LIMIT = 0.9 // of the money of a day: the dearest answer must fit under this, and what is left is for his other thoughts and his dreams
const STUCK_A_DAY = 3, ONLY_STUCK = 2, TRIES = 3, IDLE = 4 * HOUR, APART = 2 * HOUR
/** What stays when he goes away: a thing that he made or worked on, and what he found out. To gather and to eat is each day's work. */
const LASTS = /^(Found out how|Named)\b/ // and all that came from his paws
const BODY = ['food', 'water', 'sleep', 'warm', 'health', 'calm'] as const

export type Now = {
  state: State; now: number; steps: () => readonly Step[]
  first: boolean // a conversation begins with this thought
  heard: boolean // somebody speaks to him. That is no moment to look far ahead
  night: Readonly<Sleep> | undefined // his last night
  woke: number // the end of it, or of the time when nobody was there for him
  tries: number // thoughts in a row in which something did not work
  mornings?: boolean // false: only when his tries come to nothing, not in the morning, not after quiet hours, and at most ONLY_STUCK times a day
}
export function whyLong({ state: s, now, steps, first, heard, night, woke, tries, mornings = true }: Now): Step['long'] {
  const morning = mornings && first && !!night && night.end >= woke, idle = () => now - Math.max(woke, s.woke, s.born, s.back.at(-1)?.at ?? 0, s.events.findLast(e => fromPaws(e.text) || isDeed(LASTS, e.text))?.at ?? 0) >= IDLE, well = () => { const n = needs(s, now); return !s.body.sick && BODY.every(k => n[k] >= LOW) }
  const stuck = !heard && (tries >= TRIES || (mornings && idle() && well()))
  if (!morning && !stuck) return undefined
  const all = steps(), long = all.filter(j => j.long), today = long.filter(j => dayOf(j.at) === dayOf(now)) // also those that gave no good answer
  if (morning && !today.some(j => j.long === 'morning') && !all.some(j => j.kind === 'thought' && j.at >= night.end)) {
    const how = all.findLast(j => j.kind === 'night' && j.at === night.end)?.night?.how // the parts of a night count together
    if (how ? how === 'whole' : night.end - night.start >= WHOLE) return 'morning'
  }
  return stuck && today.filter(j => j.long === 'stuck').length < (mornings ? STUCK_A_DAY : ONLY_STUCK) && now - (long.at(-1)?.at ?? -Infinity) >= APART ? 'stuck' : undefined
}

export const SHORT_MONEY = 0.6 // of the money of a day: to be bored is no need, so more is left for his other thoughts and his dreams
export const BORED_APART = DAY // at most one in each of his days, and three in one of ours
const ALONE = HOUR / 2 // so long after a voice he is with somebody
const MOVES = DAY // so long after something came of his plan, he has a way to go, and nothing looks further
/** A quiet moment in which he is truly bored: see BORED_FROM. bored: 0 to 1. plan: what he works on. lived: the time of his life. */
export function whyBored({ state: s, now, steps, heard, bored, plan, lived }: Pick<Now, 'state' | 'now' | 'steps' | 'heard'> & { bored: number; plan: Wish | undefined; lived: number }): 'bored' | undefined {
  if (bored < BORED_FROM || heard || s.unheard.length || now - (s.heard.at(-1) ?? -Infinity) < ALONE || s.body.sick || s.body.fear >= 25 || s.waits) return undefined
  const n = needs(s, now)
  if (!([...BODY, 'toilet'] as const).every(k => n[k] >= LOW)) return undefined
  if (plan?.moved !== undefined && lived - plan.moved < MOVES && plan.plan?.some(p => !p.done && !p.gone)) return undefined
  return now - (steps().findLast(j => j.long)?.at ?? -Infinity) >= APART && now - (steps().findLast(j => j.long === 'bored')?.at ?? -Infinity) >= BORED_APART ? 'bored' : undefined // also those that gave no good answer
}

/** The steps of a plan as a mind sends them: a list, or one text with a line for each. The number before a step and "(done)" after it are only how he reads them. */
export function stepsIn(v: unknown): PlanStep[] | undefined {
  const list = typeof v === 'string' ? v.split('\n') : v
  if (!Array.isArray(list) || !list.every(s => typeof s === 'string')) return undefined
  return list.flatMap(s => { const text = s.replace(/^\s*(\d+[.)]|[-*])\s+/, '').replace(/\s*\(done\)\s*$/i, '').trim(); return text ? [{ text, ...(/\(done\)\s*$/i.test(s) && { done: true as const }) }] : [] })
}
