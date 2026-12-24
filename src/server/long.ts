/**
 * When the model of the night thinks with him by day: the first thought after a whole night, and when he is stuck.
 * It is the same request in the same conversation, so it is still his own mind. He is not told about it. Plain functions: no request and no disk.
 */
import { dayOf, HOUR } from '../shared/clock.ts'
import { LOW, needs, type State } from '../shared/state.ts'
import type { Step } from './journal.ts'
import { WHOLE, type Sleep } from './night.ts'
import type { PlanStep } from './wishes.ts'

export const LONG_ANSWER = 12_000 // tokens. The contact ends after two minutes, and in that time not more than this comes
export const NEAR_LIMIT = 0.9 // of the money of a day: the dearest answer must fit under this, and what is left is for his other thoughts and his dreams
const STUCK_A_DAY = 3, TRIES = 3, IDLE = 4 * HOUR, APART = 2 * HOUR
/** What stays when he goes away: a thing that he made or worked on, and what he found out. To gather and to eat is each day's work. */
const LASTS = /^(Built|Worked on|Mended|Made|Found out how|Planted|Cooked|Dried|Burned a pot|Drew|Wrote a text|Named)\b/
const BODY = ['food', 'water', 'sleep', 'warm', 'health', 'calm'] as const

export type Now = {
  state: State; now: number; steps: () => readonly Step[]
  first: boolean // a conversation begins with this thought
  heard: boolean // somebody speaks to him. That is no moment to look far ahead
  night: Readonly<Sleep> | undefined // his last night
  woke: number // the end of it, or of the time when nobody was there for him
  tries: number // thoughts in a row in which something did not work
}
export function whyLong({ state: s, now, steps, first, heard, night, woke, tries }: Now): Step['long'] {
  const morning = first && !!night && night.end >= woke, idle = () => now - Math.max(woke, s.woke, s.born, s.back.at(-1)?.at ?? 0, s.events.findLast(e => LASTS.test(e.text))?.at ?? 0) >= IDLE, well = () => { const n = needs(s, now); return !s.body.sick && BODY.every(k => n[k] >= LOW) }
  const stuck = !heard && (tries >= TRIES || (idle() && well()))
  if (!morning && !stuck) return undefined
  const all = steps(), long = all.filter(j => j.long), today = long.filter(j => dayOf(j.at) === dayOf(now)) // also those that gave no good answer
  if (morning && !today.some(j => j.long === 'morning') && !all.some(j => j.kind === 'thought' && j.at >= night.end)) {
    const how = all.findLast(j => j.kind === 'night' && j.at === night.end)?.night?.how // the parts of a night count together
    if (how ? how === 'whole' : night.end - night.start >= WHOLE) return 'morning'
  }
  return stuck && today.filter(j => j.long === 'stuck').length < STUCK_A_DAY && now - (long.at(-1)?.at ?? -Infinity) >= APART ? 'stuck' : undefined
}

/** The steps of a plan as a mind sends them: a list, or one text with a line for each. The number before a step and "(done)" after it are only how he reads them. */
export function stepsIn(v: unknown): PlanStep[] | undefined {
  const list = typeof v === 'string' ? v.split('\n') : v
  if (!Array.isArray(list) || !list.every(s => typeof s === 'string')) return undefined
  return list.flatMap(s => { const text = s.replace(/^\s*(\d+[.)]|[-*])\s+/, '').replace(/\s*\(done\)\s*$/i, '').trim(); return text ? [{ text, ...(/\(done\)\s*$/i.test(s) && { done: true as const }) }] : [] })
}
