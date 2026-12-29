/**
 * The guardian angel: the owner can heal him when his life is in danger, and bring him back after a death. Only by hand, and only from the page behind the scenes.
 * Here is what becomes of him: his body, what he feels, and a memory with a hole in it. All of it are plain functions, and nothing here writes to the disk.
 * He gets only what he would feel. Nobody tells him that somebody helped, and nobody tells him that he was dead.
 */
import { mostHealth, stepOf, type Died } from '../shared/age.ts'
import { freshHabits } from '../shared/habits.ts'
import { HEALTH_ENDS, type Body } from '../shared/body.ts'
import { DAY, HOUR } from '../shared/clock.ts'
import type { Pt } from '../shared/land.ts'
import { SENSES } from '../shared/senses.ts'
import type { Entry, State } from '../shared/state.ts'
import { chance } from '../shared/weather.ts'
import type { Moment } from './memory.ts'
import { THOUGHT, unslept } from './night.ts'
import type { Person } from './people.ts'
import { isSpeech } from '../shared/speech.ts'
import type { Taste } from './taste.ts'
import type { Files } from './upgrade.ts'
import type { Wish } from './wishes.ts'

export const WARMTH = 'It is warm all at once, and your breath is calm. You do not know where the warmth came from.'
export const wakes = (bed = '') => `You open your eyes. You lie ${bed ? `in the ${bed}` : 'on the ground'}, and your body is stiff. There is a hole in what you remember.`

// ---- his body

/** Out of danger, and the illness or the wound is gone. But he is weak, thin and tired. He has enough in him to act before he falls back. most: what his age allows. */
export const healed = (b: Body, most = 100): Body => ({
  ...b, health: Math.max(HEALTH_ENDS, Math.min(most, Math.max(b.health, 36))), fade: 0, sick: 0, chill: 0, hurt: 0, wet: 0,
  food: Math.max(b.food, 35), water: Math.max(b.water, 50), warm: Math.max(b.warm, 90), calm: Math.max(b.calm, 50), fear: Math.min(b.fear, 20),
})
/** So long the warmth stays in him, whatever the air is like. Without it, a night in deep winter would take him again before he can make a fire. */
export const WARM_FOR = 3 * DAY
/** His normal life stays his own. */
export const canHeal = (s: State) => ['danger', 'dying'].includes(stepOf(s))
const TIRED = 13 * HOUR // so long he feels awake
export function heal(s: State, now: number): State {
  if (!canHeal(s)) throw new Error(s.died ? 'He is dead.' : 'His life is not in danger.')
  return { ...s, body: healed(s.body, mostHealth(s, now)), glow: now + WARM_FOR, woke: Math.max(s.woke, now - TIRED), news: [...s.news, WARMTH].slice(-6) }
}

// ---- a gift: one of his needs is met, at any time

/** What he feels when it comes. He never learns from where. */
export const GIFTS = {
  food: 'Your belly is full all at once. You do not know why.',
  water: 'Your mouth is wet and your thirst is gone. You do not know why.',
  sleep: 'The tiredness goes out of you all at once, as after a long night. You do not know why.',
  toilet: 'The press in your belly is gone all at once. You do not know why.',
  warm: 'A warmth goes through you, from your ears to your tail. You do not know why.',
  clean: 'Your fur is clean and light all at once. You do not know why.',
  health: 'Your body feels whole and strong all at once. You do not know why.',
  calm: 'All at once your heart is calm, and nothing presses on you. You do not know why.',
  fun: 'All at once you are in high spirits. You do not know why.',
  company: 'For a moment it feels as if a good friend sits beside you. You do not know why.',
  purpose: 'All at once it feels good and right to be here. You do not know why.',
  all: 'All at once nothing in you is missing. You are full, warm and calm. You do not know why.',
}
export type Gift = keyof typeof GIFTS
export const isGift = (x: string): x is Gift => Object.hasOwn(GIFTS, x)
const STAYS = 8 * HOUR // so long a given warmth goes out of him, slowly. Else cold air takes it in a moment
export function give(s: State, what: Gift, now: number): State {
  if (s.died) throw new Error('He is dead.')
  if (s.waits) throw new Error('His body waits now, so nothing reaches him.')
  const sleeps = s.activity.kind === 'sleep', on = (k: Gift) => what === k || (what === 'all' && !(k === 'sleep' && sleeps)), b = s.body
  if (what === 'sleep' && sleeps) throw new Error('He sleeps now, so he gets it by himself.')
  const body: Body = {
    ...b, ...(on('food') && { food: 100 }), ...(on('water') && { water: 100 }), ...(on('warm') && { warm: 100, wet: 0, chill: 0 }), ...(on('calm') && { calm: 100, fear: 0 }),
    ...(on('company') && { company: 100 }), ...(on('purpose') && { purpose: 100 }), ...(on('health') && { health: mostHealth(s, now), sick: 0, hurt: 0, chill: 0, fade: 0 }),
  }
  return {
    ...s, body, ...(on('warm') && { glow: Math.max(s.glow ?? 0, now + STAYS) }), ...(on('sleep') && s.woke > 0 && { woke: now }), ...(on('toilet') && { relieved: now }), ...(on('clean') && { washed: now }), ...(on('fun') && { fun: { at: now, level: 100 } }),
    news: [...s.news.filter(n => n !== GIFTS[what]), GIFTS[what]].slice(-6),
  }
}

// ---- the broken memory

/** About one of his days is broken, and of its last hours nothing is left. */
export const LOST = DAY, GONE = 4 * HOUR

// What can stay of a memory: only what is in its own words.
const THINGS: [RegExp, string][] = [
  [/\breeds?\b/, 'reeds'], [/\bash(es)?\b/, 'ash'], [/\b(fire|flames?|sparks?)\b/, 'a fire'], [/\bsmoke\b/, 'smoke'], [/\b(river|lake|pool|stream|ford|water|drank|washed)\b/, 'water'], [/\b(sticks?|twigs?|branch(es)?|poles?)\b/, 'sticks'],
  [/\b(stones?|rocks?|flint)\b/, 'a stone'], [/\b(trees?|spruce|pines?|trunks?|logs?)\b/, 'a tree'], [/\b(lea(f|ves)|ferns?)\b/, 'leaves'], [/\bgrass\b/, 'grass'], [/\bmoss\b/, 'moss'], [/\b(clay|mud)\b/, 'mud'], [/\bberr(y|ies)\b/, 'berries'],
  [/\bfruits?\b/, 'fruit'], [/\bnuts?\b/, 'nuts'], [/\b(roots?)\b/, 'a root'], [/\bmushrooms?\b/, 'mushrooms'], [/\bfish\b/, 'a fish'], [/\b(ropes?|vines?)\b/, 'something long that bends'], [/\b(roof|hut|house|shelter)\b/, 'a roof'], [/\bcave\b/, 'hollow rock'],
  [/\bhedgehog\b/, 'small steps'], [/\b(birds?|owl|blackbird|wings?)\b/, 'a bird'], [/\bletters?\b/, 'a letter'], [/\bsnow\b/, 'snow'], [/\brain\b/, 'rain'], [/\b(wind|storm)\b/, 'wind'], [/\b(mist|fog)\b/, 'mist'], [/\bmoon\b/, 'the moon'], [/\b(night|dark)\b/, 'the dark'],
]
const WAS: [RegExp, string][] = [
  [/\b(cold|froze|freezing|frost)\b/, 'So cold.'], [/\b(dark|black)\b/, 'It was dark.'], [/\b(quiet|silent|silence|still)\b/, 'It was so quiet.'], [/\b(wet|soaked)\b/, 'Wet fur.'], [/\b(hunger|hungry)\b/, 'An empty belly.'], [/\b(thirst|thirsty)\b/, 'A dry mouth.'],
  [/\b(hurt|pain|wound|burned)\b/, 'Something hurt.'], [/\b(afraid|fear|danger)\b/, 'Your heart beat fast.'], [/\b(shook|shaking|shiver(ed)?)\b/, 'Your paws shook.'],
]
const FELT: [RegExp, string][] = [[/\b(afraid|scared|uneasy|fear)\b/, 'Your heart beat fast.'], [/\b(low|sad|lonely|alone)\b/, 'A heavy feeling, and no reason for it.'], [/\b(good|happy|glad|calm|content|proud|safe)\b/, 'It was good. You do not know what it was.']]
const NOT = /\b(not|no|never|without|n't)\W+(\w+\W+)?$/ // "not cold" says nothing about cold
const big = (s: string) => s[0]!.toUpperCase() + s.slice(1)
const hash = (s: string) => { let h = 7; for (const c of s) h = (Math.imul(h, 31) + c.codePointAt(0)!) | 0; return h & 0x3fffffff }

/** A short piece of it: a thing, a smell, how it was. Never more than was there, and no time, no place and no name. Empty when nothing in it can stay. */
export function piece(m: Pick<Moment, 'text' | 'kind' | 'feeling' | 'with'>): string {
  const text = m.text.toLowerCase(), lot = (n: number, salt: number) => Math.floor(chance(hash(m.text), salt) * n), some = <T>(a: T[], salt: number) => a[lot(a.length, salt)]
  const thing = some(THINGS.filter(([r]) => r.test(text)).map(([, t]) => t), 1), sense = some((m.with ?? []).flatMap(k => SENSES.find(s => s.key === k)?.name ?? []), 2)
  // Only what happened can say how it was. In his own words and in those of others it can be a wish or a question.
  const was = m.kind === 'happened' && !isSpeech(m.text) && !THOUGHT.test(m.text) ? some(WAS.flatMap(([r, t]) => { const at = r.exec(text); return at && !NOT.test(text.slice(0, at.index)) ? [t] : [] }), 3) : undefined
  const felt = FELT.find(([r]) => r.test(m.feeling.toLowerCase()) && !NOT.test(m.feeling.toLowerCase()))?.[1]
  const about = thing && (lot(2, 4) ? `Something about ${thing}.` : `${big(thing)}, and then nothing.`)
  const all = [sense && `${big(sense)}.`, about, was, felt].filter(x => !!x) as string[]
  const two = all.slice(0, 2)
  return (lot(2, 5) ? two.reverse() : two).join(' ')
}

/** In his own words about what he wants. A wish from before that he changed on that day can speak of it. */
const END = /\b(die|dies|died|dying|dead|death|alive|surviv\w*|last (hours?|breath|day|night))\b/i

/**
 * What he has instead of the memories of his last day. What a sleep had stored stays. The rest was never stored: the nearer to his death, the less is left.
 * Of the last hours, and of what speaks of the end, nothing stays also when it was stored. names: the people that he does not know any more from that day.
 */
export function broken(all: readonly Moment[], died: number, now: number, names: readonly string[] = []): Moment[] {
  const from = died - LOST, { stored, held } = unslept(all), whole = (m: Moment) => m.at < from || (m.at < died - GONE && !m.deep && !m.piece && m.kind !== 'dream' && !isSpeech(m.text) && !END.test(m.text) && !names.some(n => m.text.includes(n)))
  const out = stored.filter(whole), had = new Set<string>(), can = [...stored.filter(m => !whole(m)), ...held].flatMap((m): (Moment & { luck: number })[] => {
    if (m.piece) return [{ ...m, strength: 0.6 * m.strength, luck: 0 }] // from the time before
    const far = (died - m.at - GONE) / (LOST - GONE), text = far > 0 && m.kind !== 'dream' ? piece(m) : ''
    if (!text || had.has(text)) return []
    had.add(text)
    return [{ id: m.id, at: m.at, text, kind: 'happened', place: '', feeling: '', mood: m.mood, strength: Math.max(0.12, 0.45 * m.strength), back: 0, last: now, piece: true, ...(m.with && { with: m.with }), luck: chance(m.id, 77) - 0.8 * far }]
  })
  const stays = can.filter(m => m.luck < 0.1), rest = can.filter(m => m.luck >= 0.1).sort((a, b) => a.luck - b.luck)
  for (const { luck: _, ...m } of [...stays, ...rest.slice(0, Math.max(0, 2 - stays.length))].sort((a, b) => chance(a.id, 78) - chance(b.id, 78))) out.push(m)
  return out
}

// Of the end itself only this stays, without a thing that explains it. His body told him the same words then.
const DARK: Record<string, string> = { thirst: 'Your mouth was dry like dust.', hunger: 'Your belly was empty and hurt.', cold: 'You could not feel your paws.', illness: 'You were hot and cold, and everything was heavy.', 'a wound': 'Something hurt at each move.', 'old age': 'Everything was heavy.' }
export const darkPiece = (of: string) => ['It got dark before your eyes.', Object.hasOwn(DARK, of) && DARK[of]].filter(Boolean).join(' ')

/** Where and how he wakes. bed: its name, when he lies in one. scents: what he could smell and hear when he died. */
export type Where = { at: Pt; bed?: string; scents?: string[] }
/** The lines of a file from the shelf (see shelf.ts), without those that are taken away. A line that nobody can read stays. */
const lines = <T>(files: Files, name: string, stays: (o: T) => boolean) => { const f = `${name}-old.jsonl`; if (typeof files[f] === 'string') files[f] = (files[f] as string).split('\n').filter(l => { let o: T; try { o = JSON.parse(l) as T } catch { return true } return stays(o) }).join('\n') }

/** All of his files as they are when he is back. Nothing of the old ones is changed: they are in the copy from before. */
export function comeBack(old: Files, now: number, where: Where): Files {
  const { 'died.json': note, ...files } = structuredClone(old), s = files['world.json'] as State
  const died: Died = s.died ?? { ...(note as { at: number; why: string }), grave: [s.x, s.z] }, gone = Math.max(0, now - died.at), from = died.at - LOST, before = (e: { at: number }) => e.at < from, on = (t: number) => Math.min(now, t + gone)
  const head = s.diary.filter(e => !e.wrote && !before(e)) // paper does not forget, but his head does
  // On a day with many thoughts the first ones are on the shelf already.
  lines<Entry>(files, 'diary', e => { if (e.wrote || before(e)) return true; if (!head.some(h => h.at === e.at && h.text === e.text)) head.push(e); return false })
  for (const name of ['dreams', 'selves']) lines(files, name, before)
  const mine = (w: Wish) => before(w) && !(w.met >= from && END.test(w.text))
  lines(files, 'wishes', mine)
  const older = { ...s, away: (s.away ?? 0) + gone } // he got no older
  files['world.json'] = {
    ...older, died: null, waits: null, brink: 0, x: where.at[0], z: where.at[1], activity: { kind: 'idle', start: now }, body: { ...healed(s.body, mostHealth(older, now)), at: now },
    glow: now + WARM_FOR, woke: now - TIRED, slept: now, // the conversation from before does not go on: see Mind
    ate: on(s.ate), drank: on(s.drank), relieved: now - 2 * HOUR, washed: on(s.washed), fun: { at: now, level: 45 }, mood: { at: now, level: Math.min(38, s.mood.level) }, feeling: null, said: null, heard: [], unheard: [],
    news: [wakes(where.bed)], events: [...s.events.filter(before), { at: now, text: 'Woke up' }], diary: s.diary.filter(e => !head.includes(e)),
    seen: { ...s.seen, news: [] }, wild: { ...s.wild, news: [] }, habits: { ...freshHabits(), all: s.habits.all }, back: [...s.back, { at: now, of: died.why }],
  }
  const m = files['memory.json']
  if (m) {
    const kept = (e: { at: number; text: string }, i: number): Moment => ({ id: -1 - i, at: e.at, text: e.text, kind: 'kept', place: '', feeling: '', mood: 50, strength: 0.6, back: 0, last: e.at, held: true })
    const lost = (files['people.json']?.people ?? []).filter((p: Person) => p.last >= from).map((p: Person) => p.name)
    m.moments = broken([...m.moments, ...head.filter(e => !m.moments.some((o: Moment) => o.at === e.at && THOUGHT.test(o.text))).map(kept)], died.at, now, lost).map(o => (o.id < 0 ? { ...o, id: m.next++ } : o))
    m.moments.push({ id: m.next++, at: died.at, text: darkPiece(died.why), kind: 'happened', place: '', feeling: '', mood: 10, strength: 0.7, back: 0, last: now, piece: true, ...(where.scents?.length && { with: where.scents }) } satisfies Moment)
    m.slept = now; m.waited = older.away; delete m.nights; delete m.part // he wakes up from no sleep
    m.selves = m.selves.filter(before); m.dreams = m.dreams.filter(before)
  }
  const wishes = files['wishes.json']
  if (wishes) wishes.wishes = wishes.wishes.filter(mine)
  const will = files['will.json']
  if (will) { will.begun = will.begun.filter(before); will.still = { place: '', since: now } }
  const people = files['people.json']
  // Who spoke to him on that day did speak to him. He only does not know it, and the words about them say so: see People.
  if (people) people.people = people.people.map((p: Person): Person => {
    if (p.last < from && !p.kept.some(k => k.at >= from)) return p
    const kept = p.kept.filter(before)
    return p.first >= from ? { ...p, kept, visits: 0, said: 0, before: null, gap: died.at } : p.last < from ? { ...p, kept } : { ...p, kept, last: p.before !== null && p.before < from ? p.before : p.first, gap: died.at }
  })
  // What got to him on that day, and what was in vain then, is gone with the day.
  const stirs = files['stirs.json']
  if (Array.isArray(stirs?.stirs)) files['stirs.json'] = { ...stirs, stirs: stirs.stirs.filter(before), rows: Object.fromEntries(Object.entries(stirs.rows ?? {}).filter(([, r]) => before(r as { at: number }))), met: Object.fromEntries(Object.entries(stirs.met ?? {}).filter(([, at]) => (at as number) < from)), eased: 0 }
  const tastes = files['tastes.json']
  if (tastes && died.why === 'cold') {
    const t: Taste = tastes.tastes['sky:cold'] ?? { name: 'the cold', v: 0, n: 1, first: died.at, last: died.at, full: 0, at: died.at, told: 0, from: [] }
    tastes.tastes['sky:cold'] = { ...t, v: Math.max(-1, t.v - 0.35) }
  }
  return files
}
