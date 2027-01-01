import { shown } from './idle.ts'
import { list, parse, some } from '../shared/craft.ts'
import { clockTime, DARK, DAY, dayNumber, dayOf, HOUR, hourOf, LIGHT, partOfDay, until } from '../shared/clock.ts'
import { grows } from '../shared/grow.ts'
import { strengthOf, STRONG, inWords, type Habit } from '../shared/habits.ts'
import { episodeEvent, sinceWords, STEP_NAMES, type NeedKey, type StepName } from '../shared/need.ts'
import { whines } from '../shared/speech.ts'
import type { State } from '../shared/state.ts'
import { HELPS, LEAST_WORTH, unsureOf, worthNow, type Gave, type Tie } from '../shared/ties.ts'
import { alike } from './alike.ts'
import type { HabitKeeper } from './habits.ts'
import type { Journal, Step } from './journal.ts'
import { building, lately, type Builds } from './lately.ts'
import type { NeedKeeper } from './needs.ts'
import { LEFT, STOPPED } from './pace.ts'
import { wanted } from './bring.ts'
import { forWords } from './reasons.ts'
import type { Ties } from './ties.ts'
import { aboutNeed, brief, eachOf, hourOfStep, markEnds, markHours, nowOf, openStep, type Each, type PlanStep, type Wish } from './wishes.ts'

/** The most important of what goes on in him, all in his own words. words: all of his newest thought, thought: the short form of it. next: what comes: the acts that he chose already, at most two, and then the step of his plan and what is for later, at most two. lately: what he did, the newest first. yesterday: before the last midnight, so the clock alone would mislead. builds: only while a building of his is not whole. plan: only when he works on a wish with steps, and now is the step that he can go on with, -1 for none. */
export type OnMind = { at: number; day: number; clock: string; feeling: string; words: string; thought: string; next: Next[]; lately: { clock: string; text: string; yesterday?: true }[]; builds: Builds | null; plan: { wish: string; steps: PlanStep[]; now?: number } | null; wants: string[]
  silent?: { clock: string; does: string } // he did something after these words and said nothing with it: when, and what it was. Then the words have a time in the box
  // Only with "needs", and only for now, never for a moment of the past:
  body?: { need: NeedKey; step: StepName; since: string }[] // the worst first. Empty when all is well. since: "since this morning". Empty when nobody knows it
  waits?: string | null // "His plan waits: his belly hurts." Null when it does not hurt, and for a plan about that need
  looksAfter?: { name: string; gave: string; seen: string; unsure: boolean; routine: string }[] // THINGS at most. fewer when it hurts. gave: "Fed him two times." seen: "Last look this morning." routine: "a habit in the morning", "no routine yet"
  between?: string[] // what is open between him and others. Only with "between"
  wonders?: string[] // his questions, in his own words. Only with "interest", and only when there are some
  place?: { text: string; done: boolean }[] // how he wants his place to be, what is open first. Only with "order", and only when there is some
  learned?: string[] // the last bad time of a need, for one day after it, and while the same need presses again
}
/** when: "After this", "This evening", "Soon". text: his own words, cut only at the end of a clause. chosen: an act that he has chosen already, so it waits for nothing. */
export type Next = { when: string; text: string; chosen?: true }
/** Where his body, his things, what he did and what he builds come from. For a moment of the past it is the state of that moment, and only the last two are shown. World.grown has needs and ties, and World.habits the habits. row: only while his mind works or he does what he chose: from this step of his log on, an act without a result still comes. */
export type Cares = { state: State; now: number; row?: number; needs?: Pick<NeedKeeper, 'all' | 'episodes' | 'quiet' | 'worst'>; ties?: Pick<Ties, 'all'>; habits?: Pick<HabitKeeper, 'of'>; wonders?: readonly string[]; between?: readonly string[]; place?: readonly { text: string; done: boolean }[]; job?: { when: string; text: string } | undefined } // job: the work that he named in the evening, only with "evening"

const WANTS = 3, THINGS = 3, LESSONS = 2, BACK = 40 // so many steps back it looks for his last words
const NOT_DONE: ReadonlySet<string> = new Set([STOPPED, LEFT])
const WILL = /\b(I['’]ll|I will|I['’]m going to|I am going to|I want to|I['’]d like to|I would like to|I['’]d love to|I hope to|I could|I might|maybe I|perhaps I|I['’]m gonna|I wanna|(?:I|I['’]ve) gotta|I['’]ve got to)\b|(?<!\S\s+)(?:gonna|gotta)\b/i
const NOT = /\bI(?: will| am going to| want to| could| might|['’]ll|['’]m going to|['’]m gonna) (?:not|never)\b|\b(?:no way (?:I|am I)|like hell)\b|\bI could(?:n['’]t| hardly)\b/i
const sentences = (text: string) => text.split(/(?<=[.!?]["”’']?)\s+/).map(s => s.trim()).filter(Boolean)
const first = (text: string) => sentences(text)[0] ?? ''

/** Takes the last sentence about what he will do out of a thought. What he will not do is no next step. */
export function split(text: string): { thought: string; next: string } {
  const all = sentences(text), i = all.findLastIndex(s => WILL.test(s) && !NOT.test(s) && !whines(s))
  return { thought: all.filter((_, k) => k !== i).join(' '), next: all[i] ?? '' }
}

// ---- what comes next

const LONG = 160, CLAUSES = 60, LONGEST = 110, HOURS: Record<Exclude<Each, 'day'>, [from: number, to: number]> = { morning: [LIGHT, 12], midday: [12, 14], afternoon: [14, 17.5], evening: [17.5, 22], night: [DARK, LIGHT] }
type Part = keyof typeof HOURS
/** A time of the day that comes. to: when it is over. */
type Later = { part?: Part; at: number; to: number }
const SURE = /^(I['’]ll|I will|I['’]m going to|I am going to|I['’]m gonna|(?:I|I['’]ve) gotta|I['’]ve got to|gonna|gotta)\s+/i, IF = /^(?:(?:and|but|or|then|so) )*(if|unless|until|when|once|after|as soon as|while|before)\b/i, SMALL = /^(and|then|so|but|now|next|first|later|soon|afterwards|\s)*$/i
const AT = /\b(this|tomorrow|each|every|in the|at|(?:when|once|as soon as)(?: the)?) (?:early |late )?(dawn|sunrise|morning|midday|noon|afternoon|evening|sunset|dusk|nightfall|night)\b/i
const LOWER = /\bsun (?:(?:is|gets|goes|stands|sinks) (?:lower|low|down)|sets)\b|\b(?:when|once|as soon as) it (?:is|gets|grows) dark\b/i, big = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
/** The short form of a thought: as many whole sentences as fit, at least the first. */
const shorter = (text: string) => { let out = first(text); for (const s of sentences(text).slice(1)) { if (out.length + 1 + s.length > LONG) break; out += ` ${s}` } return brief(out, 2 * LONG) }
const WHY = /\b(?:so|because|since|which|where|that|until|before)\b/i
const clauses = (text: string) => text.split(/(?<=[,;:])\s+/)
/** As many clauses as fit, at least the first. A condition always stays with its clause, or the words would say more than he did. */
function fitting([one = '', ...more]: string[]): string {
  let out = one, open = IF.test(one)
  for (const c of more) { if (!open && !IF.test(c) && out.length + 1 + c.length > CLAUSES) break; out += ` ${c}`; open = IF.test(c) }
  return big(brief(out.replace(/[\s,;:.]+$/, ''), LONGEST))
}
function comes(part: Part, now: number, tomorrow = false): Later {
  const [from, to] = HOURS[part], long = ((to - from + 24) % 24) * HOUR, since = ((hourOf(now) - from + 24) % 24) * HOUR
  const at = tomorrow ? now + DAY + (from - hourOf(now)) * HOUR : since < long ? now - since : now + until(from, now)
  return { part, at, to: at + long }
}
/** The time of the day that a clause names for what he will do. "For the night" and "last night" name none. */
function timeIn(clause: string, now: number): Later | undefined {
  const [, , named] = AT.exec(clause) ?? [], word = named?.toLowerCase() ?? (/\btonight\b/i.test(clause) ? 'night' : LOWER.test(clause) ? 'evening' : ''), tomorrow = /\btomorrow\b/i.test(clause)
  const part = /dawn|sunrise|morning/.test(word) ? 'morning' : word === 'afternoon' ? word : /noon|midday/.test(word) ? 'midday' : /evening|sunset|dusk/.test(word) ? 'evening' : word ? 'night' : undefined
  if (part) return comes(part, now, tomorrow)
  if (tomorrow) { const at = now + DAY - hourOf(now) * HOUR; return { at, to: at + DAY } }
}
/** "This evening", "Tomorrow morning", "Tonight". */
function whenWords({ part, at }: Later, now: number): string {
  const same = dayOf(at) <= dayOf(now)
  return !part ? 'Tomorrow' : part === 'night' ? (same || at - now < DAY / 2 ? 'Tonight' : 'Tomorrow night') : part === 'midday' ? (same ? 'At midday' : 'Tomorrow at midday') : `${same ? 'This' : 'Tomorrow'} ${part}`
}
/** His sentence about what he will do, short, and the time that he named in it. at: when he said it. */
export function ownNext(sentence: string, at: number): { text: string; later?: Later } {
  const all = clauses(sentence), will = all.flatMap((c, i) => (WILL.test(c) ? [i] : []))
  const time = (i: number) => { // "so I can look again tomorrow" is not when he does it, and "I sleep until the morning, when I will ..." is
    const c = all[i]!, before = i && !WILL.test(all[i - 1]!) ? all[i - 1]! : '', k = c.search(WILL)
    return timeIn(k < 0 ? c : c.slice(0, k) + c.slice(k).split(WHY)[0]!, at) ?? timeIn(/^when $/i.test(c.slice(0, k)) ? before.replace(/\buntil\b/i, 'in') : before, at)
  }
  const i = will.find(i => time(i)) ?? will[0] ?? 0, later = time(i), clause = all[i]!, k = Math.max(0, clause.search(WILL)), lead = clause.slice(0, k)
  const from = all.slice(0, i).findLastIndex(c => WILL.test(c)) + 1, before = all.slice(from, i).filter(c => IF.test(c) && !timeIn(c, at)) // "If the rain stops, ..." belongs to it
  const cut = !before.length && (SMALL.test(lead) || (later && /^when $/i.test(lead)) || timeIn(lead, at)) ? clause.slice(k).replace(SURE, '') : clause
  return { text: fitting([...before, cut, ...all.slice(i + 1)]), ...(later && { later }) }
}
/** The time of the day that a wish is for, or undefined when any time is good. */
function timeOfWish(w: Wish, now: number): Later | undefined {
  const each = w.each ?? eachOf(w.when)
  if (each) return each === 'day' ? undefined : comes(each, now)
  if (w.due === null || w.due <= now || w.due - now >= DAY) return
  return { part: partOfDay(w.due).replace('late ', '') as Part, at: w.due, to: w.due + HOUR }
}
/** The step without its time of the day, when that stands beside it already: "This evening: Sit a little way off from it". */
const timeless = (text: string, { part }: Later) => { const m = part && AT.exec(text); return m && !/^tomorrow$/i.test(m[1]!) && timeIn(m[0], 0)?.part === part ? `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length).replace(/^ comes\b/, '')}`.replace(/\s+/g, ' ').replace(/ (?=[,.;:]|$)/g, '').replace(/^[ ,]+/, '') : text }
/** What comes, at most two. First the open step of the plan in front, when its time is now, then what is for later today or tomorrow. said: his own sentence, and when he said it. since: he did something after it, so what he wanted to do soon can be done already. For the past there are no wishes here. */
export function ahead(said: { text: string; at: number; since?: true }, front: Wish | undefined, open: readonly Wish[], now: number, sleeps = false): Next[] {
  const own = said.text && now - said.at < DAY ? ownNext(said.text, said.at) : undefined, isLater = (l?: Later) => !!l && l.at > now
  /** The step that will be open in that part of the day, and not the one of now. */
  const step = (w: Wish, l?: Later) => { markHours(w, l ? (l.at + l.to) / 2 : now); const s = openStep(w); markHours(w, now); return s && fitting(clauses(l ? timeless(s.text, l) : s.text)) }
  /** When its open step comes: at the time of the wish, or of the step itself. */
  const time = (w: Wish) => { markHours(w, now); const s = openStep(w), each = s && hourOfStep(s), l = timeOfWish(w, now); return isLater(l) || !each || each === 'day' ? l : comes(each, now) }
  const plan = front && !isLater(time(front)) ? step(front) : undefined
  const soon = !plan && own && !said.since && !isLater(own.later) && !(own.later && own.later.to <= now) && !(sleeps && /\b(sleep|lie|rest|bed)\b/i.test(own.text)) ? own.text : undefined
  const later = [...(own && isLater(own.later) ? [{ at: own.later!.at, when: whenWords(own.later!, now), text: own.text }] : []), ...open.flatMap(w => { const l = time(w), text = l && step(w, l); return l && isLater(l) && text ? [{ at: l.at, when: whenWords(l, now), text }] : [] })]
  const rows = [...(plan ? [{ when: 'After this', text: plan }] : soon ? [{ when: 'Soon', text: soon }] : []), ...later.filter((r, i) => later.findIndex(o => o.when === r.when) === i).sort((a, b) => a.at - b.at).map(({ when, text }) => ({ when, text }))]
  return rows.filter((r, i) => rows.findIndex(o => o.text === r.text) === i).slice(0, 2)
}
const wordsOf = (s: Step) => {
  const own = (s.self ?? []).join(' ').trim()
  return own || (s.did ?? []).filter(d => d.name === 'talk_to_yourself' && d.ok !== false).map(d => String((d.input as { words?: unknown } | null)?.words ?? '')).join(' ').trim()
}

/** What he does with only a word for it. All that is not here, and not in the words below, is only in his head or too small for a row. */
const PLAIN: Record<string, string> = { eat: 'Eat', drink: 'Drink', wash: 'Wash', sleep: 'Sleep', rest: 'Rest', relieve_yourself: 'Relieve himself', walk: 'Walk on', offer_food: 'Offer food', sing: 'Sing', draw: 'Draw', water_plants: 'Water the plants', read_letter: 'Read a letter', write_letter: 'Write a letter', write_text: 'Write on his paper', read_text: 'Read' }
const ofHis = (t: string) => t.replace(/\b(?:my|your)\b/gi, 'his')
const the = (t: string) => (/^(?:the|my|a|an|his) |^\p{Lu}/u.test(t) ? t.replace(/^my /, 'his ') : `the ${t}`), INTO = /\b(?:basket|pot|cup|trap|store|storehouse|pit|hole|bag|box|water|pool|stream|lake)\b/
/** An act that he chose, for a visitor: "Put 2 poles on the ground". Nothing about how it ends. */
export function actWords(name: string, input: unknown): string | undefined {
  const i = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>, of = (k: string) => (typeof i[k] === 'string' || typeof i[k] === 'number' ? String(i[k]).replace(/[_\s]+/g, ' ').trim() : ''), many = of('how_many'), counted = (what: string) => (many && !/^\d/.test(what) ? `${many} ${what}` : what)
  const text = (() => {
    switch (name) {
      case 'walk_to': return of('target') && `Walk to ${the(of('target'))}`
      case 'walk_softly_to': return of('target') && `Walk softly to ${the(of('target'))}`
      case 'look_at': return of('target') && `Look at ${the(of('target'))}`
      case 'gather': return of('what') && `Gather ${counted(of('what'))}`
      case 'pick_up': return of('thing') && `Pick up ${counted(of('thing'))}`
      case 'put_down': { const what = counted(of('what')), on = of('on'); return on ? `Put ${what || 'what he holds'} ${INTO.test(on) ? 'into' : 'on'} ${the(on)}` : `Lay down ${[what || 'what he holds', of('for') && forWords(ofHis(of('for')).replace(/^for /i, ''))].filter(Boolean).join(' ')}` }
      case 'bring': { const things = wanted(i.things).map(o => { const k = parse(o.what)?.what; return k ? some(o.n, k) : /^\d/.test(o.what) ? o.what : `${o.n} ${o.what}` }), to = ofHis(of('to')); return things.length ? `Fetch ${list(things)}${to && !/^here$/i.test(to) ? ` for ${the(to)}` : ''}` : undefined }
      case 'eat': return of('what') ? `Eat ${of('what')}` : PLAIN.eat
      case 'wear': return of('thing') && `Put on ${the(of('thing'))}`
      case 'go_on': return of('thing') ? `Go on with ${the(of('thing'))}` : 'Go on with his work'
      case 'take_apart': return of('thing') && `Take ${the(of('thing'))} apart`
      case 'look_after': return of('thing') && `Look after ${the(of('thing'))}`
      case 'rest': { const t = shown(i.meanwhile); return t ? `Rest, ${t}` : PLAIN.rest }
      case 'try': { const things = (Array.isArray(i.things) ? i.things : [i.things]).filter(t => typeof t === 'string' && t.trim()) as string[]; return of('action') && `${of('action')} ${list(things.length ? things : [of('on') && the(of('on'))].filter(Boolean))}${things.length && of('on') ? ` ${INTO.test(of('on')) ? 'into' : 'on'} ${the(of('on'))}` : ''}`.trim() }
      default: return PLAIN[name]
    }
  })()
  return text ? big(brief(text, CLAUSES)) : undefined
}
const CHOSEN = 2 // of the acts that he has chosen so many are shown
/** What he has chosen already in his newest thought and has not begun. An answer that was cut or refused does nothing. */
function chosen(s: Step | undefined, row: number | undefined): Next[] {
  if (!s || row === undefined || s.id < row || (s.stop && s.stop !== 'tool_use')) return []
  const all = (s.did ?? []).flatMap(d => (d.result === undefined ? [actWords(d.name, d.input)] : [])).filter((t, i, l) => !!t && t !== l[i - 1]) as string[]
  const goes = s.did?.find(d => d.result === undefined)?.name === 'bring' // it takes an hour, and he does it now
  return all.slice(0, CHOSEN).map((text, i) => ({ when: i ? 'Then' : goes ? 'Now' : 'After this', text, chosen: true }))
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
function cared({ state, now, needs, ties, habits, wonders, between, place }: Cares, w: Wish | undefined, open: readonly Wish[]): Pick<OnMind, 'body' | 'waits' | 'looksAfter' | 'learned' | 'place'> {
  if (state.died) return {}
  const all = needs?.all.filter(n => n.step > 0) ?? [], worst = needs?.quiet ? needs.worst : undefined, about = w ? [w] : open
  const helps = (t: Tie) => Number(!!worst && HELPS[worst.key].some(g => t.gave[g])) // what can end the pain comes first
  const past = [...needs?.episodes ?? []].sort((a, b) => b.to - a.to).filter((e, i, l) => l.findIndex(o => o.need === e.need) === i)
  return {
    ...(place?.length && { place: [...place] }), ...(between?.length && { between: between.slice(-THINGS) }),
    ...(wonders?.length && { wonders: wonders.slice(0, THINGS) }),
    ...(needs && {
      body: all.map(n => ({ need: n.key, step: STEP_NAMES[n.step] as StepName, since: n.guess ? '' : sinceWords(n.since, now) })),
      waits: worst && about.length && !about.some(w => aboutNeed(nowOf(w), worst.key)) ? `${w?.plan ? 'His plan waits' : 'What he wants must wait'}: ${HURTS[worst.key]}.` : null,
      learned: past.filter(e => now - e.to < DAY || all.some(n => n.key === e.need && n.step > 1)).map(episodeEvent).filter(Boolean).slice(0, LESSONS).map(t => `He ${t[0]!.toLowerCase()}${t.slice(1)}.`),
    }),
    ...(ties && { looksAfter: ties.all.map(t => ({ t, worth: worthNow(t, now) })).filter(o => o.worth >= LEAST_WORTH).sort((a, b) => helps(b.t) - helps(a.t) || b.worth - a.worth).slice(0, worst ? THINGS - 1 : THINGS).map(({ t }) => thing(t, now, habits?.of(t.id)[0])) }),
  }
}

/** at: a moment of the past. Of a plan only the steps as they are now are kept, so the past has none. Null before his first words. cares: the state of that moment, and with "needs" his body and his things. */
export function onMind(journal: Pick<Journal, 'back' | 'after'>, wishes: { all: readonly Wish[]; working: Wish | undefined }, born: number, at?: number, cares?: Cares): OnMind | null {
  let left = BACK, newest: Step | undefined
  for (const s of journal.back(at === undefined ? Infinity : journal.after(at))) {
    if (left-- <= 0) break
    if (s.kind === 'thought') newest ??= s
    const text = s.kind === 'thought' ? wordsOf(s) : ''
    if (!text) continue
    const w = at === undefined ? wishes.working : undefined
    const open = wishes.all.filter(w => (at === undefined ? w.is === 'open' : w.at <= at && (w.is === 'open' || (w.ended ?? 0) > at)))
    const { thought, next } = split(text), now = cares?.now ?? at ?? s.at, dead = !!cares?.state.died, acts = chosen(newest, at === undefined ? cares?.row : undefined)
    const last = grows('quiet') && newest && newest !== s && !dead ? (newest.did ?? []).flatMap(d => (d.result !== undefined && !NOT_DONE.has(d.result) ? [actWords(d.name, d.input)] : [])).findLast(t => t) : undefined // with "quiet" many goes have no words
    if (at === undefined && cares?.state.built) for (const w of open) { markHours(w, now); markEnds(w, cares.state, now) } // time can go by since his last thought
    return { at: s.at, day: dayNumber(born, s.at), clock: clockTime(s.at), feeling: s.feeling, words: text.replace(/\s+/g, ' ').trim(), thought: shorter(thought || next), ...(last && { silent: { clock: clockTime(newest!.at), does: last } }),
      next: dead ? [] : [...acts, ...(at === undefined && cares?.job ? [cares.job] : []), ...ahead({ text: thought ? next : '', at: s.at, ...(last && { since: true as const }) }, w, at === undefined ? open : [], now, cares?.state.activity?.kind === 'sleep').filter(n => !cares?.job || (n.when !== cares.job.when && !alike(cares.job.text, n.text))).slice(0, cares?.job ? 1 : 2).map(n => (acts.length && n.when === 'After this' ? { ...n, when: 'After that' } : n))],
      lately: dead ? [] : lately(cares?.state.events ?? [], now).map(e => ({ clock: clockTime(e.at), text: e.text, ...(dayOf(e.at) < dayOf(now) && { yesterday: true as const }) })), builds: !dead && cares?.state.built ? building(cares.state) : null,
      plan: w?.plan ? { wish: first(w.text), steps: w.plan, now: w.plan.indexOf(openStep(w)!) } : null, wants: w ? [] : open.slice(-WANTS).reverse().map(w => first(w.text)), ...(cares && at === undefined && cared(cares, w, open)) }
  }
  return null
}
