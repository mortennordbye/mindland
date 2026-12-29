/** Only with "turns": which wish his words and his acts are for. It asks for plain signs, because what it finds comes in front in his head: in doubt it is none. See Wishes.chose(). */
import { stuffIn } from '../shared/craft.ts'
import { words } from './alike.ts'
import { openStep, type Wish } from './wishes.ts'

const PLACES = /[,;.(]|\s+(?:by|with|so|for|near|beside|under|in|into|inside|at|on|onto|over|of|from|to|across|around|outside|behind|that|which|where|when|while|until|because|without)\b/i
const PLAIN = words('real good nice own warm dry big bigger better best new small large long strong whole thick first last other second third one two three four more some half done finished unfinished begun place thing something work way')
/** What a wish or a step is about, without the word for the deed and without where and why: "build a real house by my shelter" is about a house. */
const about = (text: string): string[] => [...words(text.trim().replace(/^to\s+/i, '').replace(/^\S+\s*/, ' ').split(PLACES)[0]!)].filter(w => !PLAIN.has(w))
const hits = (all: Iterable<string>, of: { has(w: string): boolean }) => [...all].some(w => of.has(w))
/** The names of the work for this wish: a house, and the posts of the open step. What a step is made from, such as sticks, is no name: he needs sticks for many things. */
const namesOf = (w: Wish): Set<string> => new Set([...about(w.text), ...about(openStep(w)?.text ?? '').filter(o => !stuffIn(o))])

/** He goes on with this thing: is it the work for this wish? "house" is, and "shelter" is not when the house only stands by the shelter. */
export const namesWork = (w: Wish, thing: string): boolean => hits(words(thing.replace(/^(?:the|my|a|an)\s+/i, '').split(PLACES)[0]!), namesOf(w))

const WILL = /\b(?:I will|I'll|I am going to|I'm going to|I'm gonna|(?:I|I've) gotta|I've got to)\s+|(?<!\S\s+)(?:gonna|gotta)\s+/i, NO = /\b(?:not|never|cannot|no longer|instead of|no way (?:I|am I)|like hell)\b|n't\b(?! worry\b)|\?/i
/** Not now, or only perhaps. */
const LATER = /\b(?:tomorrow|later|soon|tonight|some ?day|one day|next|another day|maybe|perhaps|when|once|if|unless|until|after|(?:in|this|each|every) (?:the )?(?:morning|midday|afternoon|evening|night|spring|summer|autumn|winter))\b/i
const DEED = /^(?:(?:also|now|then|first|just|still|to|I will|I'll|try to|go) )*(?:(?:go|carry|keep) on (?:with|building|making|working on)|continue (?:with|building|making|working on|to build)|work (?:more )?on|get (?:on with|back to (?:building|making|working on))|(?:start|begin) (?:with|building|working on|to build)|build(?: more)?(?: on)?|finish|complete|make|raise|put up|set up)\s+(.+)$/i
/** Does he say here that he will work for this wish now? Only his own "I will", and the thing that he names must be what the wish is about. */
export function promises(w: Wish, said: string): boolean {
  const names = namesOf(w), all = said.replace(/[‘’]/g, "'").replace(/["“][^"”]*["”]/g, ' ').split(/(?<=[.!?])\s+|\n+/)
  return all.some(s => {
    const m = WILL.exec(s)
    return !!m && !NO.test(s) && !LATER.test(s) && s.slice(m.index + m[0].length).split(/\s+(?:and|then)\s+|[,;:]\s*/).some(p => { const d = DEED.exec(p.trim()); return !!d && hits(words(d[1]!.split(PLACES)[0]!), names) })
  })
}

type Act = { name: string; input: Record<string, unknown>; head: string; moved: string } // head: what he thought with it. moved: what lies elsewhere now
const FIRE = /\b(?:for|on|into|onto|feed\w*|keep\w*)\s+(?:(?:the|my|a|this)\s+)?(?:\w+\s+)?(?:fires?|ash|flames?|embers?|coals)\b|\bburn/i
const WHOSE = /\bfor\s+(?:the|my|a|an|this|its)\s+(.+)/gi, NEUTRAL = words('night while time moment day rest winter cold rain love life sake hell')
/**
 * Does this act plainly serve the wish? Two signs together: the thing is in a step of its plan that is not over, and his words with the act name what the wish is about. So a pole for the house counts.
 * A pole for the fire, herbs on the rack beside the house, or a stone that he only carries do not, for the thing, the place or the reason is another one.
 */
export function serves(w: Wish, { input, head, moved }: Act): boolean {
  const text = (...all: unknown[]) => all.flat().filter(v => typeof v === 'string').join(' '), core = new Set(about(w.text)), plan = words((w.plan ?? []).filter(s => !s.done && !s.gone).map(s => s.text).join(' '))
  const things = words(text(input.what, input.things, input.thing, moved)), on = words(text(input.on, input.target)), why = text(input.idea, head).replace(/[‘’]/g, "'")
  if (!hits(things, plan) || !hits([...words(why), ...on], core)) return false
  if (on.size && !hits(on, core) && !hits(on, plan) && !hits(on, words('ground earth hole'))) return false
  if (FIRE.test(`${why} ${on.size ? `on ${text(input.on)}` : ''}`) && !core.has('fir')) return false
  const whose = why.split(/(?<=[.!?])\s+|\s+and\s+/).flatMap(s => [...s.matchAll(WHOSE)]).map(m => [...words(m[1]!.split(PLACES)[0]!)].filter(o => !NEUTRAL.has(o))).filter(o => o.length)
  return !whose.length || whose.some(o => hits(o, core) || hits(o, plan))
}
