/** Which thing he means, when one that he began lies there: that one, another one, or a place beside it. */
import { actOf, FORM_NAMES, form, namesIn, toDry, type Action, type FormName } from './craft.ts'
import { wished } from './own.ts'

const BESIDE = String.raw`\b(beside|besides|by|near|next to|close to|far from|away from|behind|in front of|around|round|under|between|before|against|outside|off|not (on|in|to|for)) (\w+ ){0,3}`
/** "Beside the mat", for a thing with these names. A name can have such a word in it itself: "nest by the pine". */
export function aside(words: string, names: readonly string[]): boolean {
  const plain = (t: string) => ` ${t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `, t = names.map(plain).sort((a, b) => b.length - a.length).reduce((o, n) => (n.trim() ? o.replaceAll(n, ' @ ') : o), plain(words))
  return new RegExp(`${BESIDE}@`).test(t)
}
/** "Another mat", "a second one": a new thing. "Another layer on the mat" is more of the same. */
export function another(idea: string): boolean {
  const more = /(?<!\bnot (?:an? )?)\b(?:another|second|new|one more) (.+)/i.exec(idea.replace(/[^\p{L}\p{N}]+/gu, ' '))?.[1]
  return !!more && (/^ones?\b/i.test(more) || namesIn(more).some(o => o.first))
}
/** A thing with a name of his own: "a hat". "Press it flat" and "only to look at it" say what he does, and name nothing. */
const names = (idea: string): boolean => { const o = wished(idea), first = o?.name.split(' ')[0] ?? ''; return !!o?.sure && !/^(only|just|also|still)$/.test(first) && !(actOf(first, '', {}) && / (it|them|this|these|those)\b/.test(o.name)) }
/** His words say something else than more work on this thing: another name, also one of his own, a use that another form has, or no certain thing. */
export const elsewise = (idea: string, act: Action, what: FormName): boolean => namesIn(idea).some(o => o.first) || another(idea) || names(idea) || toDry(idea)
  || /\b(something|other|else|different)\b/i.test(idea) || FORM_NAMES.some(n => n !== what && form(n).by.includes(act) && form(n).idea?.test(idea.toLowerCase()))
