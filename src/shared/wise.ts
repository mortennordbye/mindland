/** What his survived days make of him: marks of what he lived through, tallies of what came of what, his own rules, and the ladder. Only with "wise". src/server/wise.ts keeps it, src/shared/signs.ts reads it, and the page shows it. The numbers are for the owner. He never gets one. */

/** How far he has come. It never falls. */
export type Grade = 0 | 1 | 2 | 3 | 4
export const GRADES = ['New here', 'Has come through', 'Knows his place', 'Keeps ahead', 'Old hand'] as const
export const MARKS = ['night', 'hunger', 'rain', 'cold', 'ill', 'trap', 'work', 'fire', 'stored', 'healed'] as const
/** night: under his own cover. hunger: a strong one that he ended. rain: one in which he stayed dry, or that he waited out under a roof and got much less wet than outside. cold: a cold night that he came through. ill: he became ill. healed: he is well again. trap: emptied, with fish. work: one that is finished. fire: one that he made. stored: food that he kept over a night and ate. */
export type MarkKind = (typeof MARKS)[number]
/** text: the event, as a sentence to him. Only the last ones of a kind stay here, see KEEPS. counts knows how many there were. */
export type Mark = { kind: MarkKind; at: number; text: string }
/** key: the tally behind it. words: his own. for, against: the events of the tally. at: when it became what it is. */
export type Rule = { key: string; words: string; for: number; against: number; is: 'new' | 'firm' | 'fallen'; at: number; row?: number; harm?: number } // row: so many times one after the other it was not so. harm: how often he became ill when it was not so
/** text: what happened, true each time that "for" went up. */
export type Tally = { for: number; against: number; last: number; text: string; not?: string; hard?: true; near?: true; old?: { for: number; against: number } } // old: what was counted before a rule of it fell. for and against begin anew then, and what he hears of it stays true. not: the same for the last time that it was not so. hard: a real harm, one of it is enough for a rule. near: he almost died of it, and then one is enough for a firm rule
/** What is counted: each kind of mark, and what is more than a mark. burned: a fire that lived through a night. dried: dried food eaten days later. frost: nights in the frost that he came through. fed: days without strong hunger, the longest row of them. turned: a thing that failed and then worked. */
export type Count = MarkKind | 'burned' | 'dried' | 'frost' | 'fed' | 'turned'
export type Wise = { v: 1; marks: Mark[]; tallies: Record<string, Tally>; rules: Rule[]; grade: Grade; counts?: Partial<Record<Count, number>> }
export const newWise = (): Wise => ({ v: 1, marks: [], tallies: {}, rules: [], grade: 0 })

/** So many marks of one kind stay. What is older is only a part of the count. */
export const KEEPS = 6
/** So many events make a rule possible, and make it firm. */
export const PROVES = 2, FIRM = 3
/** A rule falls when it was not so FALLS times one after the other: then the world is another one now. Or when SHARE of all its events were against it: what fails one time in four does not carry him, and what fails two times in a long life still does.
 *  An exception that made him ill counts as HARM of them. A rule that a real harm made says that a thing is a danger. To be lucky does not end a danger, so it falls only after LUCK times without harm for each harm. */
export const FALLS = 2, SHARE = 0.25, HARM = 3, LUCK = 6
export function fallsNow(r: Rule, danger: boolean): boolean {
  if (danger) return r.against >= LUCK * Math.max(1, r.for)
  const no = r.against + (HARM - 1) * (r.harm ?? 0)
  return (r.row ?? 0) >= FALLS || (no >= FALLS && no >= SHARE * (r.for + no))
}
/** So many rules stand in his thoughts, and so many are kept in all. */
export const MOST_RULES = 12, MOST_KEPT = 40

/** How many there were of this kind. */
export const countOf = (w: Wise, what: Count): number => Math.max(w.counts?.[what] ?? 0, w.marks.reduce((n, m) => n + Number(m.kind === what), 0))
export const firmRules = (w: Wise): Rule[] => w.rules.filter(r => r.is === 'firm')
/** One rung: what the owner reads, how far he is, and how much it takes. */
type Rung = { what: string; have(w: Wise): number; need: number }
const rung = (what: string, need: number, of: Count): Rung => ({ what, need, have: w => countOf(w, of) })
/** What each grade takes. The first one takes nothing. */
export const LADDER: Record<Grade, readonly Rung[]> = {
  0: [],
  1: [rung('Nights under his own cover', 3, 'night'), { what: 'Strong hungers that he ended, or days without one', need: 3, have: w => countOf(w, 'hunger') + countOf(w, 'fed') }, { what: 'A rain, a cold night or an illness behind him', need: 1, have: w => countOf(w, 'rain') + countOf(w, 'cold') + countOf(w, 'healed') }],
  2: [rung('Nights under his own cover', 10, 'night'), rung('Rains that he waited out dry or under a roof', 2, 'rain'), rung('Food kept over a night', 1, 'stored'), { what: 'Firm rules of his own', need: 2, have: w => firmRules(w).length }],
  3: [rung('Nights under his own cover', 20, 'night'), rung('A fire through a whole night', 1, 'burned'), rung('Dried food eaten days later', 1, 'dried'), { what: 'Firm rules of his own', need: 5, have: w => firmRules(w).length }],
  4: [rung('Nights under his own cover', 40, 'night'), rung('Nights in the frost', 3, 'frost'), rung('Days in a row without strong hunger', 10, 'fed'), { what: 'Firm rules of his own', need: 8, have: w => firmRules(w).length }],
}
/** What he still has to live through for the next grade, all rungs of it. Empty for an old hand. */
export const nextOf = (w: Wise): WiseShown['next'] => (w.grade === 4 ? [] : LADDER[(w.grade + 1) as Grade].map(r => ({ what: r.what, have: Math.min(r.need, r.have(w)), need: r.need })))
/** The grade that his life has earned. Never under the one that he has. */
export function earned(w: Wise): Grade {
  let g = w.grade
  while (g < 4 && LADDER[(g + 1) as Grade].every(r => r.have(w) >= r.need)) g = (g + 1) as Grade
  return g
}

/** What the page gets, as View.next.wise. */
export type WiseShown = { grade: Grade; next: { what: string; have: number; need: number }[]; rules: { words: string; for: number; firm: boolean }[]; skills: { name: string; word: string }[] }
