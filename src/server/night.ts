/**
 * What his sleep does with the day. In the day a moment is only held. When he wakes up, all of it is weighed: it is stored, joined with others like it, or let go.
 * How well that works depends on how he slept. All of it are plain functions: no request, no disk, and nothing here changes what it gets.
 * The reasons are for the page behind the scenes. Nothing of them goes to him.
 */
import { DAY, HOUR, hourOf } from '../shared/clock.ts'
import { list, STUFF } from '../shared/craft.ts'
import { grows } from '../shared/grow.ts'
import { RESTED, STARTLED, WIDE } from '../shared/state.ts'
import type { Moment } from './memory.ts'
import { deeds, isDeed, isSpeech } from '../shared/speech.ts'

export type Sleep = { start: number; end: number; woken?: true } // woken: all at once, and then he could not sleep for some hours
/** whole: a night, or as much sleep at another time. broken: a night that ended too early. nap: some sleep in the day. */
export type How = 'whole' | 'broken' | 'nap'
/** faint: it waits for the next sleep, but it is weak and mixed up now. */
export type Fate = 'stored' | 'joined' | 'faint' | 'gone'
/** A moment as it was in the evening, and what became of it. */
export type Line = { id: number; kind: Moment['kind']; times?: number; at: number; text: string; place: string; feeling: string; mood: number; strength: number; fate: Fate; why: string; strong?: true; into?: string } // into: what it was joined to
/** One sleep, as the log keeps it. again: he woke up in this night, and slept on. */
export type Night = Sleep & { how: How; lines: Line[]; again?: true }
/** A night that is not whole yet. When he sleeps on soon, the hours count together. first: when it began. */
export type Part = { first: number; end: number; slept: number; woken?: true }
/** What he has besides the day. words: the words of a moment that carry meaning. */
export type Know = { wishes: readonly { text: string; words: Set<string> }[]; names: readonly string[]; words(m: Moment): Set<string>; waited?: number }

/** So long what was let go can still come back as a piece. */
export const PALE_FOR = 5 * DAY
const KEEPS = 0.45, STRONG = 0.75 // from this weight on it is stored, or stored strong
const MOST_A_NIGHT = 12, MOST_VOICES = 6, MOST_BROKEN = 4, MOST_NAP = 2 // MOST_VOICES: a day with many visitors must not push out his own life
export const WHOLE = 4 * HOUR // so long is a whole night
const BROKEN = HOUR, SOON = (RESTED + 1) * HOUR // in a normal night he sleeps 5 to 8 hours. SOON: awake for less than this, it is still the same night. It must be longer than RESTED, because before that he cannot sleep on
const DIM = 0.5 // so much a night that ended too early takes from what it did not store
const CLEAR_FOR = 17 * HOUR, FOG = DAY // so long a moment is clear without sleep, and so long it takes until nothing is left of it
export const UNCLEAR = 0.35 // from here on he does not know any more when and where it was

// ---- how he slept

const goesOn = (s: Sleep, part?: Part) => !!part && s.start >= part.end && s.start - part.end < SOON + (part.woken ? WIDE : 0) // the hours in which he cannot sleep are not his fault
export function howWas(s: Sleep, part?: Part): How {
  const on = goesOn(s, part), long = s.end - s.start + (on ? part!.slept : 0), h = hourOf(on ? part!.first : s.start)
  return long >= WHOLE ? 'whole' : (h >= 18 || h < 5) && long >= BROKEN ? 'broken' : 'nap'
}
/** Each sleep that ended after this time. slept: the end of the last time that nobody was there to act for him, which counts as a sleep too. */
export function sleepsIn(events: readonly { at: number; text: string }[], slept: number, after: number): Sleep[] {
  const out: Sleep[] = []
  let lay: number | undefined, sat: number | undefined
  for (const { at, text } of deeds(events)) { // a visitor can be called "Woke up"
    if (/^(Went to sleep|Fell asleep)/.test(text)) lay = at
    else if (/^Sat down/.test(text)) sat = at
    else if (/^Woke up/.test(text)) { if (lay !== undefined) out.push({ start: lay, end: at, ...(text === STARTLED && { woken: true as const }) }); lay = undefined } else if (text === 'Stood up again') { if (sat !== undefined && at === slept) out.push({ start: sat, end: at }); sat = undefined }
  }
  return out.filter(s => s.end > after && s.end > s.start)
}

// ---- a moment by itself

/** Near death, and what he must know to live. Nothing takes that from him. */
export const stays = (m: Pick<Moment, 'text' | 'deep'>) => !!m.deep || isDeed(/^(Found out how|Became ill from |Got ill from eating|Was well after eating)/, m.text)
/** How a thought that he kept begins in his memory, and one that was not so. */
export const THOUGHT = /^You (thought|wrote in your diary): /, WRONG = 'Once you thought: '
const SAFE = /\b(ill|sick\w*|poison\w*|die[ds]?|dead|death|danger\w*)\b|\b(I|you) (made|built|found out how)\b/i // what he must know to live, also in his own words
/** Can a day show that it was not so? Only what he thinks, never what happened, and never what must stay. */
export const canBeWrong = (m: Moment) => !stays(m) && !m.piece && !m.pale && !SAFE.test(m.text) && !m.text.startsWith(WRONG) && (m.kind === 'kept' || m.kind === 'night' || THOUGHT.test(m.text) || m.text.startsWith('Something you wanted came true: '))
/** How far it is worn, from 0 to 1: by a bad sleep, and by the time without any. waited: how long his body only waited since the last sleep. That is no time for him. */
export function wornOf(m: Moment, now: number, waited = 0): number {
  const old = m.held ? Math.max(0, now - Math.max(m.at, m.dim ?? 0) - waited - CLEAR_FOR) / FOG : 0
  if (m.deep) return 0 // the time near death stays as clear as it was
  return Math.min(stays(m) ? 0.3 : 1, (m.worn ?? 0) + old * (m.kind === 'small' ? 2 : 1.2 - 0.6 * m.strength)) // what was weak goes first
}

// In wishes and in each day, so they do not show that a moment belongs to a wish.
const PLAIN = new Set('find make more other some thing want good know learn never always again water river lake pool pond tree grass near place safe dry sleep food drink eat ate morning evening night walk'.split(' '))
// What each body does all day. It says nothing about his wishes, and how he feels at that time comes from something else.
export const ROUTINE = /^(?:(?:Walked to|Went behind a tree|Drank|Washed|Sat down|Lay down|Fell asleep|Ate|Gathered|Harvested)\b|[^":]* lands (?:in|on) )/
const shares = (a: Set<string>, b: Set<string>) => { let n = 0; for (const w of a) if (b.has(w)) n++; return n }
const speaker = (text: string) => /^([^":]{1,40}) said: "/.exec(text)?.[1]?.replace(/^A letter from /, '')

const EVEN = 0.15 // only with "stirs": each moment had about so much from a mood that was always high. Without it he would forget most of a day
/** How much it weighs, and why. stored: what he remembers from before. */
export function weigh(m: Moment, stored: readonly Moment[], know: Know): { weight: number; why: string[] } {
  const mine = know.words(m), why: string[] = [], must = stays(m)
  let like = 0
  if (mine.size) for (const o of stored) { if (o.kind !== 'dream') like = Math.max(like, shares(mine, know.words(o)) / mine.size); if (like === 1) break }
  const fresh = mine.size ? 1 - like : 0
  const plain = isDeed(ROUTINE, m.text) && m.kind !== 'kept', felt = plain ? 0 : grows('stirs') && m.got !== undefined ? 45 * m.got : Math.abs(m.mood - 55)
  const wish = plain ? undefined : know.wishes.find(w => [...w.words].some(x => x.length > 3 && !PLAIN.has(x) && mine.has(x)))
  const spoke = isSpeech(m.text) || /^A letter/.test(m.text), person = spoke || know.names.some(n => m.text.includes(n)), alone = spoke && !stored.some(o => isSpeech(o.text) && m.at - o.at < 2 * DAY)
  const got = grows('stirs') && m.got !== undefined
  if (m.deep) why.push('He was near death.')
  else if (must) why.push('He needs it to live.')
  if (m.kind === 'kept') why.push('He wanted to keep it.')
  if (got ? felt >= 9 : felt >= 18 && m.feeling) why.push(got ? 'It got to him.' : `He felt ${m.feeling}.`)
  if (fresh >= 0.6) why.push('It was new.')
  if (spoke) why.push(`Somebody spoke to him${alone ? ', and he had been alone' : ''}.`)
  else if (person) why.push('It is about somebody he knows.')
  if (wish) why.push(`It belongs to his wish: ${wish.text.replace(/[^.!?]$/, '$&.')}`)
  return { weight: must ? 1 : Math.min(1, 0.6 * m.strength + 0.15 * Math.min(1, felt / 45) + 0.25 * fresh + (got && !plain ? EVEN : 0) + (person ? 0.15 : 0) + (alone ? 0.1 : 0) + (wish ? 0.2 : 0) + (m.kind === 'kept' ? 0.4 : 0)), why }
}

// ---- moments of the same kind

const ONES = new Map(Object.values(STUFF).flatMap(s => [s.one, s.many].map(n => [n, s.many.replace(/^\w+ of /, '')] as const)))
const nameOf = (n: string) => ONES.get(n) ?? n.replace(/^(handfuls?|bunch(es)?) of /, '')
/** What moments of one kind have in common, in words that are true for each of them. Without a number, because he did not count. all: the day. */
function kinOf(m: Moment, all: readonly Moment[]): string | undefined {
  const t = m.text, at = m.place && ` at the ${m.place}`, has = (r: RegExp) => all.some(o => isDeed(r, o.text)), who = speaker(t)
  if (who && isSpeech(t)) return `${who} spoke to you more than once.`
  const got = /^(Gathered|Harvested) \d+ (.+)$/.exec(t), ate = /^Ate (.+)$/.exec(t), worked = /^Worked on (the .+)$/.exec(t)
  if (got) return at && `${got[1]} ${list(got[2]!.split(/(?:, | and )(?=\d)/).map(n => nameOf(n.replace(/^\d+ /, ''))))}${at}, more than once.`
  if (ate) return has(/^(Became ill|Got ill)/) ? undefined : `Ate ${nameOf(ate[1]!)} more than once, and did not get ill.`
  if (t === 'Drank water') return at && `Drank water${at}, more than once.`
  if (worked) return `Worked on ${worked[1]} more than once.`
  if (t === 'Tried to make a fire') return has(/^Made a fire/) ? undefined : 'Tried to make a fire more than once, and it did not burn.'
  if (t === 'Caught no fish') return at && !has(/^Caught a fish/) ? `Tried to catch fish${at} more than once, and got none.` : undefined
  return undefined
}
const times = (l: readonly Moment[]) => l.reduce((n, m) => n + (m.times ?? 1), 0)
/** One moment out of several. Only what is the same in all of them stays on it. */
function joined(parts: readonly Moment[], text: string, id: number, end: number): Moment {
  const last = parts.at(-1)!, same = last.with?.filter(k => parts.every(p => p.with?.includes(k))) ?? []
  return {
    id, at: last.at, text, kind: 'happened', place: parts.every(p => p.place === last.place) ? last.place : '', feeling: last.feeling, mood: Math.round(parts.reduce((s, p) => s + p.mood, 0) / parts.length),
    strength: Math.min(1, Math.max(0.45, ...parts.map(p => p.strength))), back: 0, last: end, ...(same.length && { with: same }),
  }
}

// ---- the whole night

const LIKE_ALWAYS = 'It was like each other day.'
/** A bad feeling loses some of its sting, and the fact stays. After near death it does not. */
const softer = (m: Moment): Moment => (m.deep || m.mood >= 45 ? m : { ...m, mood: Math.round((m.mood + 0.2 * (50 - m.mood)) * 10) / 10 })

/** All of his memories after a sleep, and what became of each moment of the day. next: the number for a new memory. part: the sleep before, when that night was not whole. */
export function sorted(was: readonly Moment[], sleep: Sleep, know: Know, next: number, part?: Part): { night: Night; moments: Moment[]; next: number; part?: Part } {
  const { start, end } = sleep, how = howWas(sleep, part), on = goesOn(sleep, part), first = on ? part!.first : start
  const dimmed = (m: Moment) => m.dim !== undefined && m.dim > first // by a part of this same night
  // He sleeps on, and now it is a whole night after all: what the first part of it took comes back.
  const all: readonly Moment[] = on && how === 'whole' ? was.map((m): Moment => { if (!dimmed(m)) return m; const { dim: _, worn, ...o } = m, less = (worn ?? 0) - DIM; return less > 0 ? { ...o, worn: less } : o }) : was
  const lines: Line[] = [], is = new Map<number, Moment | undefined>(), made: Moment[] = [] // is: what a moment is after this night, or undefined when nothing is left
  const day = all.filter(m => m.held && m.at <= start), before = all.filter(m => !m.held && !m.pale && m.at < start)
  const tell = (m: Moment, fate: Fate, why: string, more: Partial<Line> = {}) => lines.push({ id: m.id, kind: m.kind, ...(m.times && { times: m.times }), at: m.at, text: m.text, place: m.place, feeling: m.feeling, mood: m.mood, strength: m.strength, fate, why, ...more })
  const go = (m: Moment, why: string) => { const { held: _, dim: __, ...o } = m; is.set(m.id, { ...o, pale: end }); tell(m, 'gone', why) }
  const store = (m: Moment, weight: number, why: string[]) => {
    const { held: _, worn: __, dim: ___, ...o } = m, worn = wornOf(m, start, know.waited)
    is.set(m.id, { ...o, strength: Math.min(1, Math.max(m.strength, 0.9 * weight)) * (stays(m) ? 1 : 1 - 0.6 * worn), last: end, ...(worn >= UNCLEAR && { worn }) })
    tell(m, 'stored', why.join(' ') || 'It left a mark.', { ...(weight >= STRONG && { strong: true }) })
  }

  // The log knows also what the last nights let go.
  const usual = (m: Moment) => { const mine = know.words(m); return all.some(o => o.pale && mine.size > 0 && shares(mine, know.words(o)) / mine.size > 0.4) }

  let rest = day
  // Awake for too long: this is gone before he sleeps.
  for (const m of day) if (wornOf(m, start, know.waited) >= 1) { is.set(m.id, undefined); tell(m, 'gone', m.worn ? 'He had slept badly before, and it was too weak.' : 'He did not sleep for too long, and it was lost.') }
  rest = rest.filter(m => !is.has(m.id))

  // Bad food and the illness are one thing for him.
  for (const ill of rest.filter(m => isDeed('Became ill from ', m.text))) {
    const ate = rest.find(m => isDeed('Ate ', m.text) && Math.abs(m.last - ill.at) < 5000)
    if (!ate) continue
    const one: Moment = { ...joined([ate, ill], `Got ill from eating ${nameOf(ate.text.slice(4))}.`, next++, end), strength: Math.max(0.7, ill.strength), mood: ill.mood, feeling: ill.feeling }
    made.push(one)
    for (const m of [ate, ill]) { is.set(m.id, undefined); tell(m, 'joined', 'He needs it to live.', { into: one.text }) }
    rest = rest.filter(m => m !== ate && m !== ill)
  }

  let weighed = rest.map(m => ({ m, ...weigh(m, before, know) }))
  if (how === 'whole') {
    const near = all.filter(m => m.at >= start - DAY && m.at <= start), voices = new Set(weighed.filter(o => isSpeech(o.m.text) && o.weight >= KEEPS).sort((a, b) => b.weight - a.weight).slice(0, MOST_VOICES)) // their own words
    const groups = Map.groupBy(weighed.filter(o => !voices.has(o) && (isSpeech(o.m.text) || o.weight < STRONG) && o.m.kind !== 'kept' && !stays(o.m)), o => kinOf(o.m, near) || undefined)
    groups.delete(undefined)
    for (const [text, group] of groups) {
      const parts = group.map(o => o.m), had = before.find(m => m.text === text)
      if (!had && times(parts) < 2) continue
      if (had) { // he knows it already, and now a little better
        is.set(had.id, { ...had, back: had.back + 1, last: end })
        for (const m of parts) go(m, `${LIKE_ALWAYS} He knows it already: ${text}`)
      } else {
        // What the dream said about it in his own way is better than these plain words.
        const mine = joined(parts, text!, next, end), words = know.words(mine), own = all.find(m => m.kind === 'night' && m.at >= start && words.size && shares(words, know.words(m)) / words.size >= 0.6)
        if (!own) { made.push(mine); next++ }
        for (const m of parts) { is.set(m.id, undefined); tell(m, 'joined', 'There was more than one like it.', { into: own?.text ?? text! }) }
      }
      weighed = weighed.filter(o => !group.includes(o))
    }
  }

  weighed.sort((a, b) => b.weight - a.weight)
  const must = weighed.filter(o => stays(o.m)), can = weighed.filter(o => !stays(o.m) && o.weight >= KEEPS && (how !== 'nap' || o.m.kind !== 'small')), kept = (o: { m: Moment }) => o.m.kind === 'kept'
  const most = how === 'whole' ? MOST_A_NIGHT + can.filter(kept).length : how === 'broken' ? Math.min(MOST_BROKEN, Math.ceil(can.length / 3)) : MOST_NAP
  const good = new Set([...must, ...(how === 'whole' ? [...can.filter(kept), ...can.filter(o => !kept(o))] : can).slice(0, most)])
  for (const o of weighed) {
    const { m, weight, why } = o
    if (good.has(o)) store(m, weight, why)
    else if (how === 'nap') continue // it is as clear as before, and waits
    else if (how === 'whole') go(m, weight >= KEEPS ? 'There was too much on this day.' : why.includes('It was new.') && !usual(m) ? 'It was new, but it was small.' : LIKE_ALWAYS)
    else if (dimmed(m)) continue // this night took from it already
    else {
      const worn = (m.worn ?? 0) + DIM
      if (worn >= 1) go(m, 'He slept badly again, and it was too weak.')
      else { is.set(m.id, { ...m, worn, dim: end }); tell(m, 'faint', 'He slept too short to store it well.') }
    }
  }
  const moments = [...all.flatMap(m => (is.has(m.id) ? is.get(m.id) ?? [] : [m])).filter(m => !(m.pale && end - m.pale >= PALE_FOR)), ...made]
  return {
    night: { start, end, how, lines: lines.sort((a, b) => a.at - b.at || a.id - b.id), ...(on && { again: true as const }) }, next,
    moments: how === 'whole' ? moments.map(m => (m.held || m.pale ? m : softer(m))) : moments,
    ...(how !== 'whole' && { part: { first, end, slept: end - start + (on ? part!.slept : 0), ...(sleep.woken && { woken: true as const }) } }),
  }
}

const TALK = new Set('ask call tell told answer speak'.split(' ')) // how he says that somebody spoke
/** Does it speak of something that was only in the dream? A dream stays a dream, and never becomes a thing that he learned. awake: the words of his day and of his older memories. */
export function onlyDreamt(text: Set<string>, dream: Set<string>, awake: Set<string>): boolean { return [...text].some(w => dream.has(w) && !awake.has(w) && !TALK.has(w)) }

/** For a life that ended: what no sleep had stored yet, and all the rest. */
export function unslept(all: readonly Moment[]): { stored: Moment[]; held: Moment[] } { return { stored: all.filter(m => !m.held), held: all.filter(m => m.held) } }
