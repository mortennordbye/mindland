/** What came of a thing that he wanted for the day: "Make a fire and cook the roots", and then he made a fire. It asks only for deeds that leave a plain word in what happened to him. In doubt it is not over. For daylist.ts, and sameThing() for the steps of a plan in wishes.ts too. */
import { isOne, plainOf, stuff, stuffIn } from '../shared/craft.ts'
import { words } from './alike.ts'

const plain = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
/** "The clay cup" and "1 clay cup" without the word before it. */
export const bareThing = (t: string) => plain(t).replace(/^(?:the|my|your|an?|one|this|that|\d+) /, '')
/** The stuff that has exactly this name. "Stone knife" and "flat stone" are no stone. */
const kindOf = (t: string) => { const k = stuffIn(t); return k !== undefined && [stuff(k).one, stuff(k).many, plainOf(k)].some(n => plain(n) === bareThing(t)) ? k : undefined }
/** Two names of one kind of thing, word for word: a rope is no rope ladder, and a stone is no dark smooth stone. */
export const sameThing = (a: string, b: string): boolean => { const k = kindOf(a); return bareThing(a) !== '' && (bareThing(a) === bareThing(b) || (k !== undefined && k === kindOf(b))) }

/** The begin of his words, and what happens to him when he does it. The first group is the thing that it was done with, and the second one the place. */
const DEEDS: [says: RegExp, is: RegExp][] = [
  [/^(?:make|light|start) (?=(?:(?:a|the|my) )?(?:\w+ )?fire\b)/, /^Made a (fire)$/],
  [/^(?:cook|roast) /, /^Cooked (.+) over the fire$/],
  [/^(?:fetch|gather|get|find|look for|pick up|dig up|dig|collect) /, /^(?:Gathered|Picked up) (.+)$/],
  [/^(?:finish|build|make|weave|put up) /, /^(?:Built|Finished|Made) (?:a thing: )?(.+)$/],
  [/^(?:mend|repair|fix) /, /^Mended (.+)$/],
  [/^(?:put|lay|hang) /, /^(?:Put|Hung|Laid) (.+?) (?:in|into|on|onto) (.+)$/],
  [/^drink /, /^Drank (water)\b/],
]
const VERBS = 'make light start cook roast fetch gather get find look see pick dig collect finish build weave put mend repair fix lay hang drink wash eat bring keep bind tie work take share give turn feel fill go sit leave count try'.split(' ').join('|')
/** Where the next deed begins in his words. more: other words for deeds. */
export const nextDeed = (more: readonly string[] = []) => { const all = [VERBS, ...more].join('|'); return new RegExp(`,? (?:and |then |and then )(?=(?:${all})\\b)|, (?=(?:${all})\\b)`) }
const NEXT = nextDeed()
/** Nobody can see from one deed that this is done. */
const OPEN = /\b(?:no|not|never|only|less|than|until|each|every|enough|all|both|when|if|out|again)\b/
const REST = /,? (?:by|with|so|for|near|beside|under|at|over|from|to|that|which|where|while|because|before|after|as|between|around|round|behind|inside|outside)\b.*|[;(,].*/, PLACE = / (?:in|into|on|onto) /
/** What can stand behind the thing and asks for nothing more: why he wants it, or that it is soon. */
const NOTHING_MORE = /^(?:,? so (?:that )?(?:i|we)\b(?!.*\b(?:\d+|two|three|four|five|six|seven|eight|nine|ten|twelve|more|enough)\b).*|,? before (?:it|they|the (?:evening|night|dark|rain))\b[^,]*|)$/
const HOW = /^(?:(?:the|my|an?|some|more|many|few|several|lot|of|new|next|dry|wet|loose|fresh|raw|old|good|big|small|\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve) )+/
/** Has something of it come? The thing itself or some of it, "the beams on the posts" for the beams, and "the left side of the roof" for the roof. Then he hears what he did, and it is not over. */
const partly = (thing: string, is: string) => { const t = `${thing} `.replace(HOW, '').trim(), x = bareThing(is); return t !== '' && (sameThing(t, is) || x.startsWith(`${bareThing(t)} on the `) || x.endsWith(` of the ${bareThing(t)}`)) }
/** Is this one deed all of it? With a number in what happened, more than one thing is never sure, and nobody knows if it was his own one or the one that he meant. */
const wholly = (thing: string, is: string) => { const n = /^\d+/.exec(is)?.[0], one = isOne(bareThing(thing)); return sameThing(thing, is) && !/^\d/.test(thing) && (kindOf(thing) === undefined ? n === undefined || n === '1' : one && (n === undefined || /^(?:an?|one) /.test(thing))) }

/** did: what he did of it, in words that can reach him. whole: he did all of it. texts: what happened to him since he wanted it. */
export function didOf(entry: string, texts: readonly string[]): { did: string[]; whole: boolean } {
  const did = new Set<string>()
  let whole = true
  for (const own of entry.toLowerCase().trim().replace(/\.$/, '').split(NEXT)) {
    const part = own.replace(/^drink(?: water)?(?: (?:at|from) the \w+)?$/, 'drink water').replace(/^(finish (?:the|my) )(?:half[- ]done|unfinished|begun) /, '$1')
    const [says, is] = DEEDS.find(([r]) => r.test(part)) ?? []
    if (!says || !is || OPEN.test(part)) { whole = false; continue }
    const all = part.replace(says, ''), rest = REST.exec(all.replace(/, (?:and )?(?=(?:the|my|an?) )/g, ' and '))?.[0] ?? '', body = all.replace(/, (?:and )?(?=(?:the|my|an?) )/g, ' and '), [things = '', place, more] = (rest ? body.slice(0, body.length - rest.length) : body).split(PLACE)
    const puts = says.source.includes('hang'), finds = /^(?:find|look for) /.test(part) // what he gathered can be his own from his own heap
    if (!NOTHING_MORE.test(rest) || more !== undefined || (puts && place === undefined)) whole = false
    // Only what he puts down has a place in what happened. "The beams on the posts" is the name of a thing.
    for (const thing of (puts || place === undefined ? things : `${things} on ${place}`).split(' and ').map(t => t.trim())) {
      const fits = (sure: boolean) => texts.find(t => { const m = is.exec(t); return !!m && (sure ? wholly : partly)(thing, m[1]!) && (!puts || (place !== undefined && m[2] !== undefined && sameThing(place, m[2]))) })
      const done = finds && kindOf(thing) !== undefined ? undefined : fits(true), t = done ?? fits(false)
      if (t) did.add(`you ${t[0]!.toLowerCase()}${t.slice(1).replace(/a thing: (?=(.))/, (_, c: string) => (/[aeiou]/i.test(c) ? 'an ' : 'a ')).replace(/\b1 /g, 'a ').replace(/\b\d+ /g, '')}`)
      if (!done) whole = false
    }
  }
  return { did: [...did], whole }
}
