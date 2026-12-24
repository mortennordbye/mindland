import { clockTime, dayNumber } from '../shared/clock.ts'
import type { Journal, Step } from './journal.ts'
import type { PlanStep, Wish } from './wishes.ts'

/** The most important of what goes on in him, all in his own words. next: what he will or wants to do. plan: only when he works on a wish with steps. */
export type OnMind = { at: number; day: number; clock: string; feeling: string; thought: string; next: string; plan: { wish: string; steps: PlanStep[] } | null; wants: string[] }

const WANTS = 3, BACK = 40 // so many steps back it looks for his last words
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

/** at: a moment of the past. Of a plan only the steps as they are now are kept, so the past has none. Null before his first words. */
export function onMind(journal: Pick<Journal, 'back' | 'after'>, wishes: { all: readonly Wish[]; working: Wish | undefined }, born: number, at?: number): OnMind | null {
  let left = BACK
  for (const s of journal.back(at === undefined ? Infinity : journal.after(at))) {
    if (left-- <= 0) break
    const text = s.kind === 'thought' ? wordsOf(s) : ''
    if (!text) continue
    const w = at === undefined ? wishes.working : undefined
    const open = wishes.all.filter(w => (at === undefined ? w.is === 'open' : w.at <= at && (w.is === 'open' || (w.ended ?? 0) > at)))
    return { at: s.at, day: dayNumber(born, s.at), clock: clockTime(s.at), feeling: s.feeling, ...split(text), plan: w?.plan ? { wish: first(w.text), steps: w.plan } : null, wants: w ? [] : open.slice(-WANTS).reverse().map(w => first(w.text)) }
  }
  return null
}
