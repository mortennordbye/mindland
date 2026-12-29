/** What came of a thing that he wanted for the day: "Make a fire and cook the roots", and then he made a fire. It asks only for deeds that leave a plain word in what happened to him. In doubt nothing came of it. Only for daylist.ts. */
import { stuffIn } from '../shared/craft.ts'
import { words } from './alike.ts'

/** The begin of his words, and what happens to him when he does it. The first group is the thing that it was done with, and the second one the place. */
const DEEDS: [says: RegExp, is: RegExp][] = [
  [/^(?:make|light|start) (?=(?:(?:a|the|my) )?(?:\w+ )?fire\b)/, /^Made a (fire)$/],
  [/^(?:cook|roast) /, /^Cooked (.+) over the fire$/],
  [/^(?:fetch|gather|get|find|look for|pick up|dig up|dig|collect) /, /^(?:Gathered|Picked up|Took) (.+)$/],
  [/^(?:finish|build|make|weave|put up) /, /^(?:Built|Finished|Made) (?:a thing: )?(.+)$/],
  [/^(?:mend|repair|fix) /, /^Mended (.+)$/],
  [/^(?:put|lay|hang) /, /^(?:Put|Hung|Laid) (.+?) (?:in|into|on|onto) (.+)$/],
  [/^drink\b.*/, /^Drank water()/],
]
const VERBS = 'make light start cook roast fetch gather get find look see pick dig collect finish build weave put mend repair fix lay hang drink wash eat bring keep bind tie work take share give turn feel fill go sit leave count try'.split(' ').join('|')
const NEXT = new RegExp(`,? (?:and |then |and then )(?=(?:${VERBS})\\b)|, (?=(?:${VERBS})\\b)`)
/** Nobody can see from one deed that this is done. */
const OPEN = /\b(?:no|not|never|only|less|than|until|each|every|enough)\b/
const REASON = /[;(]|,? (?:by|with|so|for|near|beside|under|at|over|from|to|that|which|where|when|while|until|because|before|after|if|soft|as)\b/, PLACE = / (?:in|into|on|onto) /
const PLAIN = words('dry wet loose fresh raw old new more some next first last other half done finished begun big small good two three the my')
const names = (thing: string) => [...words(thing)].filter(w => !PLAIN.has(w))
/** Is it the same thing? A stone is not the dark smooth stone. */
const same = (thing: string, is: string) => { const what = stuffIn(thing), all = names(thing), has = words(is); return what ? stuffIn(is) === what : all.length > 0 && all.every(w => has.has(w)) }

/** did: what he did of it, in words that can reach him. whole: he did all of it. texts: what happened to him since he wanted it. */
export function didOf(entry: string, texts: readonly string[]): { did: string[]; whole: boolean } {
  const did = new Set<string>()
  let whole = true
  for (const part of entry.toLowerCase().replace(/\.$/, '').split(NEXT)) {
    const [says, is] = DEEDS.find(([r]) => r.test(part)) ?? []
    if (!says || !is || OPEN.test(part)) { whole = false; continue }
    const [things = '', place] = part.replace(says, '').split(REASON)[0]!.split(PLACE), all = things.split(/, (?:and )?| and /).filter(t => t.trim())
    for (const thing of all.length ? all : ['']) {
      const t = texts.find(t => { const m = is.exec(t); return !!m && (!thing || same(thing, m[1]!)) && (place === undefined || same(place, m[2] ?? (/ (?:in|into|on|onto) (.+)/.exec(m[1]!)?.[1] ?? ''))) })
      if (t) did.add(`you ${t[0]!.toLowerCase()}${t.slice(1).replace(/\b1 /g, 'a ').replace(/\b\d+ /g, '')}`); else whole = false
    }
  }
  return { did: [...did], whole }
}
