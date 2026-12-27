/** How marks, tallies and rules are counted, and the words of each event behind them. Pure: it gets his wise.json and changes it in place. wise.ts sees the events, and wise-seed.ts finds those from before. */
import { dayOf, HOUR, hourOf } from '../shared/clock.ts'
import { plainOf, stuff, type Action } from '../shared/craft.ts'
import { words as wordsIn } from './alike.ts'
import { isFact } from './said.ts'
import { fallsNow, FIRM, KEEPS, MOST_KEPT, PROVES, type Count, type MarkKind, type Rule, type Tally, type Wise } from '../shared/wise.ts'

/** So many tallies. The ones without a rule that he met longest ago go first. */
export const MOST_TALLIES = 80
export const WELL_AFTER = 4 * HOUR, AT_ONCE = HOUR // so long after a meal he knows that it did no harm. What he eats of one kind in so long is one meal
export const NIGHTLY = 6 * HOUR // the least between two looks at a trap with a night in between
/** The hours after midnight belong to the evening before. A sleep by day is no night. */
export const eveOf = (at: number) => dayOf(at - 6 * HOUR)
export const nightly = (from: number) => hourOf(from) >= 17 || hourOf(from) < 5
const RISKY = 0.02 // from this risk on it matters how much of it he ate at once

/** One more of a kind. more: what else it counts as. */
export function mark(w: Wise, kind: MarkKind, at: number, text: string, more: Count[] = []): void {
  if (!isFact(text)) return
  const of = w.marks.filter(m => m.kind === kind), old = of.length >= KEEPS ? of[0] : undefined
  w.counts ??= {}
  for (const k of [kind, ...more]) w.counts[k] = (w.counts[k] ?? 0) + 1
  w.marks = [...w.marks.filter(m => m !== old), { kind, at, text }]
}

/** What an event says about a tally. ok: it was so. hard: it did him real harm, and with ok it is what the tally warns of. daily: only the first time of a day counts, so that a thing of each hour is not firm at noon. */
export type Said = { key: string; ok: boolean; text: string; hard?: true; daily?: true }
/** One event for or against. It gives the rule that it hit, when it was against one that stands. */
export function count(w: Wise, { key, ok, text, hard, daily }: Said, at: number): Rule | undefined {
  if (!isFact(text)) return
  const had: Tally | undefined = Object.hasOwn(w.tallies, key) ? w.tallies[key] : undefined
  if (daily && ok && had?.for && dayOf(had.last) === dayOf(at)) return
  const rule = standing(w, key), t: Tally = { for: 0, against: 0, text: '', ...had, last: at, ...(ok && hard && { hard }) }
  if (ok) { t.for++; t.text = text } else { t.against++; t.not = text }
  w.tallies[key] = t
  if (rule && ok) { rule.for++; delete rule.row; if (rule.is === 'new' && rule.for >= FIRM) Object.assign(rule, { is: 'firm', at }) }
  if (rule && !ok) {
    rule.against++; rule.row = (rule.row ?? 0) + 1; if (hard) rule.harm = (rule.harm ?? 0) + 1
    if (fallsNow(rule, !!t.hard)) { const old = sum(t, before(w, key, t)); Object.assign(rule, { is: 'fallen', at }); w.tallies[key] = { ...t, for: 0, against: 0, old } } // what he holds of it next must come from what happens next
  }
  const all = Object.entries(w.tallies)
  if (all.length > MOST_TALLIES) { const out = all.filter(([k]) => k !== key && !standing(w, k)).sort((a, b) => a[1].last - b[1].last)[0]; if (out) delete w.tallies[out[0]] }
  return ok ? undefined : rule
}
const sum = (a: Pick<Tally, 'for' | 'against'>, b: Pick<Tally, 'for' | 'against'> | undefined) => ({ for: a.for + (b?.for ?? 0), against: a.against + (b?.against ?? 0) })
/** What was counted of it before its last rule fell. A file from before this was kept knows it from the fallen rule. */
const before = (w: Wise, key: string, t: Tally) => { const r = t.old ? undefined : w.rules.find(r => r.key === key && r.is === 'fallen'); return t.old ?? (r && { for: r.for, against: r.against }) }
/** How often it was so, in words, in all of his life. */
export function oftenOf(w: Wise, key: string): string {
  const t = w.tallies[key]!, old = before(w, key, t), all = sum(t, old)
  return !all.against ? (t.for > 1 ? ' It was so each time.' : '') : !t.against && old?.against ? ` It was so the last time${t.for > 1 ? 's' : ''}, but not each time before.` : all.for >= 2 * all.against ? ' It was so most times.' : ' It was so some times, and other times it was not.'
}
export const standing = (w: Wise, key: string): Rule | undefined => w.rules.find(r => r.key === key && r.is !== 'fallen')
/** Is there enough behind it for a rule? More for it than against it, and two events, or one real harm. */
export const isOpen = (w: Wise, key: string): boolean => { const t = Object.hasOwn(w.tallies, key) ? w.tallies[key] : undefined; return !!t && t.for > t.against && t.for >= (t.hard ? 1 : PROVES) && !standing(w, key) }
/** Words that say how it is with him, or how much, and not what comes of what. And the forms that wordsIn does not bring together. */
const BARE = new Set(['very', 'again', 'so', 'much', 'becam', 'becom', 'got', 'get', 'felt', 'feel', 'am', 'really', 'too', 'long', 'time', 'then', 'also', 'still', 'always', 'often']), SAME: Record<string, string> = { at: 'eat', slept: 'sleep', kept: 'keep', mad: 'mak', made: 'mak', lay: 'li', laid: 'li', burnt: 'burn' }
const TIES = /\b(when|if|after|before|from|because|since|until|while|without|makes?|made|keeps?|gives?|brings?|becomes?|leaves?|left|ends?|can|so)\b/i
const meant = (text: string) => new Set([...wordsIn(text)].map(k => SAME[k] ?? k).filter(k => !BARE.has(k)))
/** Does it say what comes of what? "You were ill." repeats one half of what happened, and nothing follows from it. */
export function saysWhy(words: string, happened: string): boolean {
  const has = [...meant(words)]
  return has.length > 1 && (TIES.test(words) || !happened.split(/[.,]/).some(half => { const all = meant(half); return has.every(k => all.has(k)) }))
}
/** A new rule from what happened. */
export function hold(w: Wise, key: string, words: string, at: number): void {
  const t = w.tallies[key]!, old = before(w, key, t)
  if (old) t.old = old
  w.rules = [...w.rules.filter(r => r.key !== key), { key, words, for: t.for, against: 0, is: t.for >= FIRM || t.near ? 'firm' as const : 'new' as const, at }]
  while (w.rules.length > MOST_KEPT) { const out = (['fallen', 'new', 'firm'] as const).flatMap(is => w.rules.filter(r => r.is === is).sort((a, b) => a.at - b.at))[0]; w.rules = w.rules.filter(r => r !== out) }
}
/** He almost died of it: one time is enough. */
export function near(w: Wise, key: string, at: number): void {
  const t = w.tallies[key], r = standing(w, key)
  if (t) t.near = true
  if (r?.is === 'new') Object.assign(r, { is: 'firm', at })
}

// ---- the words

const big = (t: string) => t[0]!.toUpperCase() + t.slice(1), an = (t: string) => `${/^[aeiou]/.test(t) ? 'an' : 'a'} ${t}`
/** "raw fish", "roots", "dried herbs". */
export const foodOf = (what: string): string => { const [, how, of] = /^(dried|cooked) (.+)$/.exec(what) ?? []; return of && stuff(of) ? `${how} ${plainOf(of)}` : what === 'fish' ? 'raw fish' : plainOf(what) }
const many = (what: string) => /[^s]s$/.test(plainOf(what)), it = (what: string) => (many(what) ? 'they' : 'it')
/** He ate so many of it at once, and was well some hours after it or became ill from it. For what is a risk, one and more than one are two things. */
export function ateSays(what: string, n: number, ill: boolean): Said[] {
  const one = what === 'fish' ? 'raw fish' : stuff(what).one, end = ill ? 'you became ill' : 'you stayed well'
  if ((stuff(what).risk ?? 0) < RISKY) return [{ key: `well ${what}`, ok: !ill, text: `You ate ${foodOf(what)}, and ${end}.`, daily: true, ...(ill && { hard: true as const }) }]
  return n > 1 ? [{ key: `many ${what}`, ok: ill, text: `You ate more than one ${one} at once, and ${end}.`, ...(ill && { hard: true as const }) }] : [{ key: `one ${what}`, ok: !ill, text: `You ate only one ${one}, and ${end}.`, ...(ill && { hard: true as const }) }]
}
/** When he was very hungry. filled: it ended the hunger. */
export const hungerSays = (what: string, filled: boolean): Said[] => [
  { key: `fills ${what}`, ok: filled, text: `You were very hungry, and ${foodOf(what)} ${filled ? 'filled you' : 'did not fill you'}.` },
  { key: `little ${what}`, ok: !filled, text: `You were very hungry, and ${foodOf(what)} ${filled ? 'filled you' : 'did not fill you'}.` },
]
export const trapSays = (fish: boolean): Said => ({ key: 'trap night', ok: fish, text: fish ? 'After a night there was fish in the trap.' : 'The trap was empty after a night.' })
export const slidSays = (what: string, on: string): Said => ({ key: `slides ${on}`, ok: true, text: `You laid ${plainOf(what)} on the ${on}, and ${it(what)} slid down to the ground.` })
/** The same thing hung there, and in the morning it was still up. */
export const stayedSays = (what: string, on: string): Said => ({ key: `slides ${on}`, ok: false, text: `You hung ${plainOf(what)} from the ${on}, and in the morning ${it(what)} still hung there.` })
export const driedSays = (what: string, dry = true): Said => ({ key: `dries ${what}`, ok: dry, text: `You hung up ${foodOf(what)}, and ${it(what)} ${dry ? 'became hard and dry' : 'went bad before the air took the water out'}.` })
export const againSays = (what: string, grew: boolean): Said => ({ key: `again ${what}`, ok: grew, text: grew ? `You came back to where you had taken ${plainOf(what)}, and there ${many(what) ? 'were more of them' : 'was more of it'} again.` : `You came back for ${plainOf(what)}, and nothing had grown there yet.` })
export const badSays = (what: string, bad = true): Said => ({ key: `bad ${what}`, ok: bad, text: bad ? `You kept ${foodOf(what)} too long, and ${it(what)} went bad.` : `You kept ${foodOf(what)} for days, and ${it(what)} ${many(what) ? 'were' : 'was'} still good to eat.` })
const THINGS: Record<string, string> = { frame: 'row of leaning sticks', cover: 'cover for the leaning sticks', bed: 'bed with legs', 'bed of leaves': 'mat' }, NO_ONE = /^(beams|steps|stairs|shavings|berry colour|charcoal|resin|clay)$/
/** What he can make. undefined: another tally speaks of it. */
export function waySays(key: string, by: Action, of: readonly string[]): Said | undefined {
  const from = of.filter(k => stuff(k)).slice(0, 2).map(plainOf).join(' and '), name = THINGS[key] ?? (key.startsWith('~') ? stuff(key).one : key)
  if (key === 'dried') return by === 'hang' && of[0] && stuff(of[0]) ? driedSays(of[0]) : undefined
  if (key === 'fire' || !from) return
  if (key === 'cooked') return { key: `cooked ${of[0]}`, ok: true, text: `You cooked ${from} over the fire, and ${many(of[0]!) ? 'they were' : 'it was'} ready to eat.` }
  return { key: `made ${key}`, ok: true, text: `You worked with ${from}, and it became ${NO_ONE.test(name) ? name : an(name)}.` }
}
/** How he says what he did, for a thing that failed and then worked. */
const DOING: Partial<Record<string, string>> = { tie: 'tied', stack: 'stacked', lean: 'leaned', hit: 'hit', cut: 'cut', dig: 'dug', weave: 'wove', spread: 'spread', press: 'pressed', rub: 'rubbed', burn: 'burned', hang: 'hung', dry: 'dried', cook: 'cooked' }
export const turnedSays = (act: string, of: readonly string[]): string => `At first it did not work when you ${DOING[act] ?? 'worked with'} ${of.map(plainOf).join(' and ')}. Later it did.`
export const fireSays = (lit: boolean, rain: boolean): Said[] => [
  { key: 'fire', ok: lit, text: lit ? 'You made a fire, and it burned.' : 'You worked for a fire, and no flame came.' },
  ...(rain ? [{ key: 'fire rain', ok: !lit, text: lit ? 'You made a fire while rain fell on you, and it burned.' : 'You worked for a fire while rain fell on you, and no flame came.' }] : []),
]
export const burnsSays = (still: boolean): Said[] => { const text = still ? 'A fire burned when you lay down, and it burned until you woke.' : 'A fire burned when you lay down, and it was out when you woke.'; return [{ key: 'fire stays', ok: still, text }, { key: 'fire goes', ok: !still, text }] }
export const leftSays = (where: string, there: boolean): Said[] => { const text = `Food that you left ${where} was ${there ? 'still there' : 'gone'} in the morning.`; return [{ key: `safe ${where}`, ok: there, text }, { key: `gone ${where}`, ok: !there, text }] }
export const roofSays = (dry: boolean): Said => ({ key: 'roof rain', ok: dry, text: dry ? 'It rained, and under your roof you stayed dry.' : 'It rained, and the rain came through your roof.' })
export const openSays = (wet: boolean): Said => ({ key: 'open rain', ok: wet, text: wet ? 'You were out in the rain without a roof, and your fur got wet.' : 'You were out in the rain without a roof, and you stayed dry.' })
export const bedSays = (warm: boolean): Said => ({ key: 'warm bed', ok: warm, text: warm ? 'The night was cold. You lay on your bed under your roof, and you stayed warm.' : 'The night was cold. You lay on your bed under your roof, and you were cold all the same.' })
export const groundSays = (on: 'ground' | 'floor'): Said => ({ key: 'bare ground', ok: true, text: `You slept on the bare ${on}, and your back was stiff in the morning.`, daily: true })
export const restSays = (long = true): Said => ({ key: 'ill rest', ok: long, text: long ? 'You were ill. You rested for a long time, and you became well again.' : 'You were ill. You rested only a little, and you became well all the same.' })
export const dangerSays = (why: string): Said => ({ key: `danger ${why}`, ok: true, text: `You were close to your end from ${why === 'cold' ? 'the cold' : why}, and you came out of it.`, hard: true })
export const builtSays = (name: string): string => { const says = `You finished the ${name}.`; return isFact(says) ? says : 'You finished a thing that you made.' }
/** hurt: it is known that it hurt. Else only that one meal was not enough. */
export const hungerEnds = (by: string, hurt = true): string => { const was = hurt ? 'Your hunger hurt.' : 'You were hungry, and one meal was not enough.', says = `${was} ${big(by)} ended it.`; return isFact(says) ? says : `${was} Food ended it.` }
export const MARK = {
  night: 'You slept a night under your own cover.', dry: 'It rained, and you stayed dry.', waited: 'It rained, and you were under a roof until it was over.', less: 'It rained. You were under a roof until it was over, and you got much less wet than outside.', under: 'It rained. You were under a roof until it was over, and much less rain came down on you than outside.', cold: 'You came through a cold night.', frost: 'You came through a night of frost.', ill: 'You became ill.', healed: 'You were ill, and you became well again.',
  trap: 'You took the fish out of the trap.', fire: 'You made a fire.', burned: 'Your fire burned through the whole night.', flame: 'At first no flame came. Later you made a fire.',
  stored: (what: string) => `You ate ${foodOf(what)} that you had kept over the night.`, dried: (what: string) => `You ate ${foodOf(what)} that you had kept for days.`,
} as const
