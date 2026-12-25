/** A single thing by a shorter name than its full one: "golden key" and "key" are the tiny golden key. */
import { stuffIn } from './craft.ts'

const plain = (t: string) => t.toLowerCase().trim().replace(/^(?:(?:the|my|an?|one) )+/, '')
const ends = (all: string, word: string) => all === word || all.endsWith(` ${word}`)
/** What comes after these words tells more of the thing, and is not the thing: a stone with a hole is no hole. */
const MORE = / (?:with|for|round|in|on|at|by|under|from) /
/** Is it a word for a material? "Key with a red thread" is none. */
export const isStuff = (words: string) => !!stuffIn(plain(words).split(MORE)[0]!)

/** Do these words mean it? They are the last words of its name, or of its name without what comes after "of" or "with". Words for a material never do: "stone" is stone, also when a smooth stone lies there. */
export function isCalled(name: string, words: string): boolean {
  const all = plain(name), word = plain(words), head = all.split(MORE)[0]!
  if (all === word) return true
  return !!word && !isStuff(word) && (ends(head, word) || ends(head.split(' of ')[0]!, word) || (MORE.test(word) && ends(all, word)))
}

/** The one that he means. Its full name comes first. When more than one fits, it is the nearest. */
export function called<T extends { name: string }>(all: readonly T[], words: string, far: (o: T) => number): T | undefined {
  const exact = all.filter(o => plain(o.name) === plain(words))
  return (exact.length ? exact : all.filter(o => isCalled(o.name, words))).sort((a, b) => far(a) - far(b))[0]
}
