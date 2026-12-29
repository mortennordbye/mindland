/** Which words of a text carry meaning, and do two texts say nearly the same. Many parts of his mind ask this, so it needs none of them. */
import { grows } from '../shared/grow.ts'
import { CURSES } from '../shared/speech.ts'
import { THOUGHT } from './night.ts'

const COMMON = new Set('a an and are as at be been but by can did do does for from had has have he her him his how i if in is it its me my not of on or our say says she so some that the their them then there they this to too up us was we were what when where which who will with would you your about just very now here day today voice want like tell know remember said'.split(' '))
/** What rough talk has more of: curses, and what is left of "I'm", "can't" and "gonna". Two sentences that share only these say nothing alike. Only with "voice". */
const ROUGH = new Set([...CURSES, ...'m t s d ll ve re don won didn doesn isn wasn aren weren couldn wouldn hasn haven ain gonna gotta wanna'.split(' ')])
/** The words that carry meaning, without their endings. */
export function words(text: string): Set<string> {
  const out = new Set<string>(), rough = grows('voice')
  for (const w of text.toLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]+/gu) ?? []) {
    if (COMMON.has(w) || (rough && ROUGH.has(w))) continue
    const stem = w.length > 4 ? w.replace(/(ings?|ed|es|s)$/, '') : w.length > 3 ? w.replace(/s$/, '') : w
    out.add(stem.replace(/(.)\1$/, '$1').replace(/e$/, ''))
  }
  return out
}

export const mine = (text: string) => text.replace(THOUGHT, '')
/** Does the older one say nearly the same as the newer one? More than half of its words are in it. */
export function alike(older: string, newer: string): boolean { const a = words(mine(older)), b = words(mine(newer)); return a.size > 0 && [...a].filter(w => b.has(w)).length > a.size / 2 }
/** Without "Day 7, evening, at the stream:" before it. */
const HEAD = /^day \d+[^:.]{0,60}[:.] /i, COUNTS = /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/gi
/** Does the newer note say hardly anything that the older one does not? Most of its words are in it, and no other number is in it. */
export function nearlySame(older: string, newer: string): boolean {
  const [a, b] = [older, newer].map(t => t.replace(HEAD, '')) as [string, string], had = words(a), now = words(b), counts = new Set(a.toLowerCase().match(COUNTS))
  return now.size > 0 && [...now].filter(w => had.has(w)).length >= 0.7 * now.size && (b.toLowerCase().match(COUNTS) ?? []).every(n => counts.has(n))
}
