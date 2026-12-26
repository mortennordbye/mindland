/** Which words of a text carry meaning, and do two texts say nearly the same. Many parts of his mind ask this, so it needs none of them. */
import { THOUGHT } from './night.ts'

const COMMON = new Set('a an and are as at be been but by can did do does for from had has have he her him his how i if in is it its me my not of on or our say says she so some that the their them then there they this to too up us was we were what when where which who will with would you your about just very now here day today voice want like tell know remember said'.split(' '))
/** The words that carry meaning, without their endings. */
export function words(text: string): Set<string> {
  const out = new Set<string>()
  for (const w of text.toLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]+/gu) ?? []) {
    if (COMMON.has(w)) continue
    const stem = w.length > 4 ? w.replace(/(ings?|ed|es|s)$/, '') : w.length > 3 ? w.replace(/s$/, '') : w
    out.add(stem.replace(/(.)\1$/, '$1').replace(/e$/, ''))
  }
  return out
}

export const mine = (text: string) => text.replace(THOUGHT, '')
/** Does the older one say nearly the same as the newer one? More than half of its words are in it. */
export function alike(older: string, newer: string): boolean { const a = words(mine(older)), b = words(mine(newer)); return a.size > 0 && [...a].filter(w => b.has(w)).length > a.size / 2 }
