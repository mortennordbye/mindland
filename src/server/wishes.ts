import { join } from 'node:path'
import { DAY, dayNumber, HOUR, hourOf } from '../shared/clock.ts'
import { seasonOf, SEASONS, YEAR, yearDay, type Since } from '../shared/seasons.ts'
import { LOW, type Needs } from '../shared/state.ts'
import { load, save } from './keep.ts'
import { Shelf } from './shelf.ts'
import { cut } from './speech.ts'

/** One step of his plan, in his own words. done, gone: he said so. gone: he gave it up. why: his words for it. */
export type PlanStep = { text: string; done?: true; gone?: true; why?: string }
export type Wish = {
  id: number; at: number; text: string
  when: string // his own words for when it comes back, or empty
  due: number | null // the time, when his words name one
  is: 'open' | 'done' | 'dropped'
  ended: number | null
  met: number // when it last came to him
  plan?: PlanStep[] // the way to it. Older lives have none
  works?: true // it is what he works on now. At most one wish has this
  // Only with his drive:
  moved?: number // the time of his life when something last came of the plan: it was made or changed, he worked on it, or a step was over
  found?: string[] // what he found out while he worked on it, the newest last
  why?: string // his words when it ended
}
export const MOST_OPEN = 7
export const MOST_STEPS = 8 // more is a list to say again and again, and no plan
const STEP_LONG = 120
const BODY: [keyof Needs, RegExp][] = [['warm', /\b(warm\w*|cold|fire|bed|shelter|roof|dry place)\b/i], ['food', /\b(food|eat|belly|hungry|hunger|roots?|nuts?|berries|fish|grubs?|herbs?|mushrooms?)\b/i], ['water', /\b(drink|water|thirst\w*)\b/i], ['sleep', /\b(sleep|bed)\b/i]]
const LONG = 300, AGAIN = 6 * HOUR
const ENDED = 60 // so many that are over stay in this file
export const UNTOUCHED = 3 * DAY // after so long without anything done for it, a plan is no longer before him in each thought
const FOUND = 3, SHORT = 110
/** A short piece of a text: whole sentences when they fit, else whole words. */
export function brief(text: string, most = SHORT): string {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length <= most) return t
  const cut = t.slice(0, most + 1), end = Math.max(...['. ', '! ', '? '].map(e => cut.lastIndexOf(e)))
  return end > 20 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:]+$/, '')} ...`
}
const stop = (t: string) => t.replace(/[\s.]+$/, '')

const PARTS: [RegExp, number][] = [[/dawn|sunrise/, 6], [/morning/, 7], [/afternoon/, 15], [/noon|midday/, 12], [/evening|sunset|dusk/, 18], [/night/, 21]]
const SMALL: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3 }
const LEN = YEAR / SEASONS.length, EARLY = LEN / 2 // days: "before winter" comes so long before it
/** The season that his words name. "spring" alone can be water, so a word for a time must stand before it. The first snow comes with the winter. */
function seasonIn(when: string): { before: boolean; now: boolean; of: number } | undefined {
  const m = /\b(before|until|till|in|during|when|once|after|next|this|as soon as|(?:start|beginning|first \w+) of) (?:(?:it|is|the|a|next|first|early) )*(spring|summer|autumn|fall|winter|snow|frost)\b(?! asleep)( (?:(?:is|has) (?:over|gone|passed|melted|ended)|ends|melts|goes)\b)?/.exec(when.toLowerCase())
  if (!m) return undefined
  const over = m[1] === 'after' || !!m[3], name = m[2] === 'fall' ? 'autumn' : /snow|frost/.test(m[2]!) ? 'winter' : m[2]!
  return { before: /^(before|until|till)$/.test(m[1]!) && !m[3], now: /^(?:in|during|this|when (?:it )?is) (?!.*\bnext\b)/.test(m[0]), of: (SEASONS.indexOf(name as 'winter') + (over ? 1 : 0)) % SEASONS.length }
}
/** The time that his words name, or null when they name something else, such as a person. */
export function timeOf(when: string, now: number, born: number, away = 0): number | null {
  const season = seasonIn(when)
  if (season) {
    const to = (((season.of * LEN - yearDay(now, { born, away })) % YEAR) + YEAR) % YEAR // days until it begins
    if (season.now && to > YEAR - LEN) return null // it is that season already
    const start = now + to * DAY
    return season.before ? Math.max(start - EARLY * DAY, (now + start) / 2) : start + 7 * HOUR
  }
  const w = when.toLowerCase(), later = w.match(/\bin (\d{1,3}|an?|one|two|three) (minute|hour|day)s?\b/)
  if (later) return now + (SMALL[later[1]!] ?? Number(later[1])) * { minute: HOUR / 60, hour: HOUR, day: DAY }[later[2] as 'minute' | 'hour' | 'day']
  const clock = w.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/), part = PARTS.find(([r]) => r.test(w)), day = w.match(/\bday (\d{1,5})\b/)
  const days = day ? Number(day[1]) - dayNumber(born, now) : /tomorrow|next day/.test(w) ? (/after tomorrow/.test(w) ? 2 : 1) : 0
  if (!clock && !part && !days && !day) return null
  const hour = clock ? Number(clock[1]) + Number(clock[2]) / 60 : part ? part[1] : 7
  const at = now + (hour - hourOf(now)) * HOUR + days * DAY
  return at <= now && !days && !day ? at + DAY : at
}

const plain = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `

// A visitor can be called "When" or "Comes". These words in his wish are no names.
const NO_NAME = new Set('a and as at back by come comes for from he her him i if in into is it me my near next of on or our says she somebody someone speak speaks stands talks that the them there they this time to us visits voice want wants we when who with you your'.split(' '))

/** What he wants. Only he writes here. */
export class Wishes {
  #file: string
  #old: Shelf<Wish>
  #f: { next: number; wishes: Wish[] }
  #spoke = new Map<number, number>() // when the person of this wish last spoke

  constructor(dir: string) { this.#old = new Shelf(dir, 'wishes', w => w.id); this.#file = join(dir, 'wishes.json'); this.#f = load(this.#file, { next: 1, wishes: [] }) }
  #save() { save(this.#file, this.#f) }

  /** Also those that ended long ago. */
  get all(): readonly Wish[] { return this.#old.with(this.#f.wishes) }
  get open(): readonly Wish[] { return this.#f.wishes.filter(w => w.is === 'open') }
  find(id: number) { return this.open.find(w => w.id === id) }

  /** The open wish with these words. */
  same(text: string) { return this.open.find(w => plain(w.text) === plain(cut(text, LONG))) }

  /** A new wish, or undefined when there are too many open ones. The same words again are the same wish, with the new time when he names one. */
  add(text: string, when: string, now: number, born: number, away = 0): Wish | undefined {
    const had = this.same(text)
    if (had) { this.change(had, undefined, when || undefined, now, born, away); return had }
    if (this.open.length >= MOST_OPEN) return undefined
    const w: Wish = { id: this.#f.next++, at: now, text: cut(text, LONG), when: cut(when, 80), due: timeOf(when, now, born, away), is: 'open', ended: null, met: now }
    this.#f.wishes = [...this.#f.wishes, w]
    this.#save()
    return w
  }
  /** The one that he works on now, when it has a plan. */
  get working(): Wish | undefined { return this.open.find(w => w.works && w.plan?.length) }
  /** He works on this one now, and on no other. */
  #works(w: Wish) { for (const o of this.#f.wishes) if (o !== w) delete o.works; w.works = true }
  /** A new plan takes the place of the old one. A step with the same words stays done. works: this is what he works on now. */
  plan(w: Wish, steps: readonly PlanStep[], works = true, lived?: number) {
    const had = w.plan ?? [], over = new Map(had.filter(s => s.gone || s.why).map(s => [plain(s.text), s])), was = had.map(s => plain(s.text)).join('|')
    const done = new Set(had.filter(s => s.done).map(s => plain(s.text))), plan = steps.map(s => ({ ...s, text: cut(s.text.trim(), STEP_LONG) })).filter(s => s.text).slice(0, MOST_STEPS)
    if (plan.length) w.plan = plan.map(s => { const o = over.get(plain(s.text)); return { text: s.text, ...(s.done || done.has(plain(s.text)) ? { done: true as const } : o?.gone && { gone: true as const }), ...(o?.why && { why: o.why }) } })
    else { delete w.plan; delete w.works }
    if (works && w.plan) this.#works(w)
    if (lived !== undefined && w.plan?.map(s => plain(s.text)).join('|') !== was) w.moved = lived
    this.#save()
  }
  /** These steps are done, he says. The numbers are the ones that he sees. It gives the steps that were not done before. how: with his drive he can also give a step up, and say why. */
  stepsDone(w: Wish, numbers: readonly number[], how?: { lived: number; gone?: boolean; why?: string }): PlanStep[] {
    const now = (w.plan ?? []).filter((s, i) => !s.done && !(how?.gone && s.gone) && numbers.includes(i + 1))
    for (const s of now) { if (how?.gone) s.gone = true; else { s.done = true; delete s.gone } if (how?.why) s.why = brief(how.why) }
    if (how && now.length) w.moved = how.lived
    if (w.plan) this.#works(w)
    this.#save()
    return now
  }
  workOn(w: Wish, lived?: number) { this.#works(w); if (lived !== undefined) w.moved = lived; this.#save() }
  /** He did something for it. found: what came of it that he did not know. */
  worked(w: Wish, lived: number, found?: string) {
    w.moved = lived
    if (found) { const t = brief(found); w.found = [...(w.found ?? []).filter(f => f !== t), t].slice(-FOUND) }
    this.#save()
  }
  /** Has nothing come of its plan for some days? A plan from before this was counted begins to count now. */
  untouched(w: Wish, lived: number): boolean {
    if (w.moved === undefined) { w.moved = lived; this.#save() }
    return lived - w.moved >= UNTOUCHED
  }
  /** The plan in few words, for each thought: what he wants, the step that is open, and the last thing that he learned on the way. Nothing when no step is open: what is over does not hold him. */
  sayShort(w: Wish): string | undefined {
    const plan = w.plan ?? [], next = plan.find(s => !s.done && !s.gone), learned = w.found?.at(-1) ?? plan.findLast(s => s.why)?.why
    return next && `You work on this: ${stop(brief(w.text, 70))}. The step that is open: ${stop(next.text)}.${learned ? ` On the way you found out: ${stop(brief(learned, 90))}.` : ''}`
  }
  /** The plan as he reads it. What is done is done because he said so. */
  sayPlan(w: Wish): string {
    const plan = w.plan ?? [], next = plan.findIndex(s => !s.done && !s.gone), found = w.found?.filter(f => !plan.some(s => s.why && (f.startsWith(s.why.slice(0, 40)) || s.why.startsWith(f.slice(0, 40))))), over = (s: PlanStep) => (s.done || s.gone ? ` (${s.done ? 'done' : 'given up'}${s.why ? `: ${stop(s.why)}` : ''})` : '')
    return `What you work on now is wish ${w.id}: ${w.text}\nYour plan for it:\n${plan.map((s, i) => `${i + 1}. ${s.text}${over(s)}`).join('\n')}${found?.length ? `\nWhat you found out on the way: ${found.map(f => `${stop(f)}.`).join(' ')}` : ''}\n${next < 0 ? (plan.some(s => s.gone) ? 'No step of it is open.' : 'You called each step of it done.') : `The first step that is not done: ${plan[next]!.text}`}`
  }

  /** The old wish that makes room for this one, or undefined. Only for what his body needs now, and never one that is itself about his body or that waits for its hour. */
  gives(text: string, n: Needs): Wish | undefined {
    const needed = BODY.some(([k, words]) => n[k] < (k === 'warm' ? 48 : LOW) && words.test(text))
    return needed ? this.open.filter(w => w.due === null && !BODY.some(([, words]) => words.test(w.text))).sort((a, b) => a.at - b.at)[0] : undefined
  }
  change(w: Wish, text: string | undefined, when: string | undefined, now: number, born: number, away = 0) {
    const twin = text ? this.same(text) : undefined
    if (twin && twin !== w) { // now they are one
      if (twin.plan && !w.plan) { w.plan = twin.plan; if (twin.works) this.#works(w) }
      this.end(twin, 'dropped', now)
    }
    if (text) w.text = cut(text, LONG)
    if (when !== undefined) { w.when = cut(when, 80); w.due = timeOf(when, now, born, away) }
    w.met = now
    this.#save()
  }
  end(w: Wish, is: 'done' | 'dropped', now: number, why?: string) {
    w.is = is; w.ended = now
    if (why) w.why = brief(why)
    delete w.works // the steps stay only for the page behind the scenes
    const over = this.#f.wishes.filter(w => w.is !== 'open')
    if (over.length > ENDED) this.#f.wishes = this.#old.put(over.slice(0, ENDED / 2), this.#f.wishes)
    this.#save()
  }

  say(w: Wish, born: number) { return `${w.id}. ${w.text} (since day ${dayNumber(born, w.at)}${w.when ? `, for: ${w.when}` : ''}${w.plan && !w.works ? ', with a plan that waits' : ''})` }

  /** Does he mean this wish for one of the people who speak? */
  #calls(w: Wish, names: string[]) { const when = plain(w.when); return w.due === null && !!w.when && names.some(n => (n && !NO_NAME.has(plain(n).trim()) && when.includes(plain(n))) || / (someone|somebody|anyone|anybody|voice|visitor) /.test(when)) }
  /** The ones whose moment is now: the hour, a person who begins to speak, or a place. It changes nothing: came() does, when they have reached him. */
  now(now: number, names: string[], place: string, life?: Since): Wish[] {
    return this.open.filter(w => {
      if (w.due !== null) {
        const season = life && now >= w.due && seasonIn(w.when)
        return now >= w.due && (!season || season.before || seasonOf(now, life) === SEASONS[season.of]) // the year waited when nobody was there for him: see Since
      }
      if (!w.when) return false
      if (this.#calls(w, names)) return now - (this.#spoke.get(w.id) ?? -Infinity) > HOUR
      return !!place && plain(w.when).includes(` ${place} `) && now - w.met > 3 * HOUR
    })
  }
  /** These have come to him. names: who spoke to him then. */
  came(found: readonly Wish[], now: number, names: string[] = []) {
    for (const w of this.open) if (this.#calls(w, names)) this.#spoke.set(w.id, now) // one time in each visit, however much they say
    for (const w of found) { w.met = now; if (w.due !== null && now >= w.due) { w.due = null; w.when = '' } } // an hour comes once. After that it is a wish like the others
    if (found.length) this.#save()
  }
  /** Now and then one of them comes to him by itself: the one that has been away longest. */
  passing(now: number): Wish | undefined {
    if (this.open.some(w => now - w.met < AGAIN)) return undefined
    return [...this.open].sort((a, b) => a.met - b.met)[0]
  }
}
