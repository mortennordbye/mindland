/** Only with "voice": to which animal did he talk today? No other part knows it, so he said good morning to the same dog each hour. It is one fact, without his words: they would pull his old way of talking back. */
import { dayOf, HOUR } from '../shared/clock.ts'
import { CURSES, isSpeech } from '../shared/speech.ts'

/** Words that can stand with a name when he talks to it: "Good morning, you old dog". */
export const CALLS = new Set([...CURSES, ...'hello hi hey hah ha oh ah well ok okay yes so right now then good morning evening night day boy girl you again come here thanks thank sorry easy stupid silly old lazy fat little sweet poor dear dumb greedy nosy sit stay eat move off quiet shut up what'.split(' ')])
/** Words that are said to somebody: just before the name, or as a part of their own before it. A curse is not enough: "Damn dog." */
const HAILS = new Set('hello hi hey you come thanks thank'.split(' ')), HAILS_APART = new Set([...HAILS, ...'morning evening sorry easy sit stay move'.split(' ')])
const ANSWERS = HOUR / 3 // so long after a voice his words are for the one who spoke
/** Does he talk to this one, and not only of it? "Hey, dog." and "Dog, you thief." do. "The dog is gone.", "Wet dog.", "Dog." and a list ("Fire, soup, dog.") do not. In doubt he only spoke of it, and then nothing is said. */
export function talksTo(text: string, name: string): boolean {
  const own = name.toLowerCase().split(' '), calls = (p: string[]) => p.every(w => CALLS.has(w))
  return text.toLowerCase().split(/[.!?;:…"\n]/).some(sentence => {
    const parts = sentence.split(',').map(p => p.match(/[\p{L}'’-]+/gu) ?? []).filter(p => p.length)
    return parts.some((p, i) => {
      const at = p.findIndex((_, j) => own.every((w, k) => p[j + k] === w)), after = p[at + own.length], before = p.slice(0, at)
      if (at < 0 || !calls(before) || (after && after !== 'you')) return false
      // each other part speaks too, and is no thing in a list
      if (!parts.every((o, j) => j === i || calls(o) || (o.length > 1 && !/^(?:and|or)$/.test(o[0]!) && o.some(w => /^(?:i|me|my|you|your)$|^(?:i|you)['’]|n['’]t$/.test(w))))) return false
      const last = parts[i - 1]
      return !!after || before.some((w, j) => HAILS.has(w) || (w === 'good' && /^(?:morning|evening|night)$/.test(before[j + 1] ?? ''))) || parts[i + 1]?.[0] === 'you' || (/^don['’]t$/.test(parts[i + 1]?.[0] ?? '') && parts[i + 1]!.some(w => w === 'me')) || (!!last && calls(last) && last.some((w, j) => HAILS_APART.has(w) || (w === 'night' && last[j - 1] === 'good')))
    })
  })
}
/** The animals of a line "Animals near you: Bo the dog (...); robin (...)." */
export const animalsIn = (line = ''): string[] => (line.startsWith('Animals near you: ') ? line.slice(18).replace(/\.$/, '').split('; ').map(a => a.replace(/ \(.*$/, '').replace(/ in your arms$/, '')) : [])
/** near: who is there now, and was not in the look before. told: what he read of this before, so that he reads it once for each thing said. many: is there more than one of this kind in his land? Then a kind without a name could be the other one, and nothing is said. One with a name counts only by its name. One line at most, about the one that he talked to last. */
export function spokeTo(events: readonly { at: number; text: string }[], near: readonly string[], now: number, told: readonly { at: number; text: string }[] = [], many: (kind: string) => boolean = () => false): string | undefined {
  const all = near.map(n => { const [, name] = /^(.+) the [\p{L} ]+$/u.exec(n) ?? []; return { call: name ?? n, is: name ?? `the ${n}`, sure: !!name || !(n.startsWith('nest of ') || many(n) || near.some(o => o.endsWith(` the ${n}`))) } })
  const who = all.filter(o => o.sure && all.filter(p => p.call === o.call).length === 1).map(o => ({ ...o, read: told.findLast(l => l.text.startsWith(`You talked to ${o.is} `) || l.text.startsWith(`You have talked to ${o.is} `))?.at ?? -Infinity }))
  if (!who.length) return
  let voice = -Infinity
  const said = events.filter(e => dayOf(e.at) === dayOf(now) && e.at <= now).flatMap(e => {
    if (isSpeech(e.text) || /^Heard a voice/.test(e.text)) { voice = e.at; return [] }
    const [, words] = /^Said: "([^]*)"$/.exec(e.text) ?? []
    return words && e.at - voice >= ANSWERS ? who.filter(o => e.at >= o.read && talksTo(words, o.call)).map(o => ({ at: e.at, is: o.is })) : []
  }).at(-1)
  return said && (now - said.at < HOUR ? `You talked to ${said.is} a short time ago.` : `You have talked to ${said.is} today already.`)
}
