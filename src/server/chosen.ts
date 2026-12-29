/** Only with "turns": which wish his words and his acts are for. It asks for plain signs, because what it finds comes in front in his head: in doubt it is none. See Wishes.chose(). */
import { stuffIn } from '../shared/craft.ts'
import { homesOf, isStray, partOf, type Home } from '../shared/made.ts'
import type { State } from '../shared/state.ts'
import { alike, words } from './alike.ts'
import { called, nextOf } from './begun.ts'
import { aboutNeed, openStep, type Wish } from './wishes.ts'

/** Behind these words stands no longer the thing, but where, with what or why. */
export const PLACES = /[,;.(]|\s+(?:by|with|so|for|near|beside|under|in|into|inside|at|on|onto|over|of|from|to|across|around|outside|behind|that|which|where|when|while|until|because|without)\b/i
const PLAIN = words('real good nice own warm dry big bigger better best new small large long strong whole thick first last other second third one two three four more some half done finished unfinished begun place thing something work way')
/** What a wish or a step is about, without the word for the deed and without where and why: "build a real house by my shelter" is about a house. */
const about = (text: string): string[] => [...words(text.trim().replace(/^to\s+/i, '').replace(/^\S+\s*/, ' ').split(PLACES)[0]!)].filter(w => !PLAIN.has(w))
const hits = (all: Iterable<string>, of: { has(w: string): boolean }) => [...all].some(w => of.has(w))
/** The names of the work for this wish: a house, and the posts of the open step. What a step is made from, such as sticks, is no name: he needs sticks for many things. */
const namesOf = (w: Wish): Set<string> => new Set([...about(w.text), ...about(openStep(w)?.text ?? '').filter(o => !stuffIn(o))])

/** The parts of a house. Its posts, beams and rafters are in nothing else that he builds on. A shelter has a roof and a floor too, and a fence has posts. */
const HOUSE = words('house hut home cabin'), PARTS = words('post beam rafter'), COMMON = words('roof wall floor door'), FOR = /\b(?:for|as|be|build|make|finish|lay) (?:(?:the|a|my|one|half|of|other|left|right|back|front|whole|new) )*(?:roof|walls?|floor|door)\b/i, ELSE = /\b(?:shelter|fence|pen|garden|rack|box|storehouse|shed|trap|boat|raft|cart|table)\b/i
const isHouse = (w: Wish) => hits(about(w.text), HOUSE)
/** Do these words name a part of the house that this wish is about? A floor or a wall is often only a place, so those count only when the thing is for them: "sticks for the roof". */
const namesPart = (w: Wish, text: string): boolean => isHouse(w) && !ELSE.test(text) && (hits(words(text), PARTS) || FOR.test(text))
/** He goes on with this thing: is it the work for this wish? "house" is, and "shelter" is not when the house only stands by the shelter. "The beams" are the house too. */
export const namesWork = (w: Wish, thing: string): boolean => { const it = words(thing.replace(/^(?:the|my|a|an)\s+/i, '').split(PLACES)[0]!); return hits(it, namesOf(w)) || (isHouse(w) && !ELSE.test(thing) && (hits(it, PARTS) || hits(it, COMMON))) }

const half = (h: Home) => (h.kind === 'house' ? !!nextOf(h) : partOf(h, 'cover')?.left !== 0 || !!partOf(h, 'frame')?.left)
/** The building that this wish is about, when it is begun and not whole: so many hours of work are in it. undefined: there is none. See Wishes.stands(). */
export function buildingOf(w: Wish, s: Pick<State, 'built'>): number | undefined {
  if (aboutNeed(about(w.text).join(' '), 'food')) return
  const homes = homesOf(s.built).filter(h => !isStray(h, s.built) && half(h) && (h.kind === 'house' ? isHouse(w) : namesWork(w, h.kind))).flatMap(h => h.parts)
  const all = homes.length ? homes : s.built.filter(b => !b.site && !b.held && b.what !== 'mailbox' && b.left > 0 && namesWork(w, called(b)))
  return all.length ? all.reduce((n, b) => n + b.work - b.left, 0) : undefined
}

/** He says what he does not do: "not the beams again". That is no work. What comes after "so" or "before" is only the reason or the time. */
export const refuses = (text: string): boolean => /\b(?:not|never|cannot|no more|no longer|instead of|enough of)\b|n['’]t\b/i.test(text.split(/,|\b(?:so|because|before|after|until|unless|if|when|that|which)\b/i)[0]!)
/** Only with "evening": the wish that the work of tomorrow is for. A part of the house and a step of a plan name it best, then the thing that he goes at, and else any word. When it fits more than one, the one in front, and else none. */
export function jobFor(text: string, open: readonly Wish[], front?: Wish): Wish | undefined {
  if (refuses(text)) return
  const thing = text.trim().replace(/^\S+\s*/, ''), all = words(text), roof = hits(all, HOUSE) && hits(all, COMMON) && !ELSE.test(text) // "sticks for the house roof"
  for (const is of [(w: Wish) => !w.each && isHouse(w) && (roof || namesPart(w, text)), (w: Wish) => (w.plan ?? []).some(s => !s.done && !s.gone && alike(s.text, text)), (w: Wish) => !w.each && namesWork(w, thing), (w: Wish) => !w.each && hits(about(w.text), all)]) {
    const l = open.filter(is)
    if (l.length) return l.length < 2 ? l[0] : l.find(w => w === front)
  }
}

const WILL = /\b(?:I will|I'll|I am going to|I'm going to|I'm gonna|(?:I|I've) gotta|I've got to)\s+|(?<!\S\s+)(?:gonna|gotta)\s+/i, NO = /\b(?:not|never|cannot|no longer|instead of|no way (?:I|am I)|like hell)\b|n't\b(?! worry\b)|\?/i
/** Not now, or only perhaps. */
const LATER = /\b(?:tomorrow|later|soon|tonight|some ?day|one day|next|another day|maybe|perhaps|when|once|if|unless|until|after|(?:in|this|each|every) (?:the )?(?:morning|midday|afternoon|evening|night|spring|summer|autumn|winter))\b/i
const DEED = /^(?:(?:also|now|then|first|just|still|to|I will|I'll|try to|go) )*(?:(?:go|carry|keep) on (?:with|building|making|working on)|continue (?:with|building|making|working on|to build)|work (?:more )?on|get (?:on with|back to (?:building|making|working on))|(?:start|begin) (?:with|building|working on|to build)|build(?: more)?(?: on)?|finish|complete|make|raise|put up|set up)\s+(.+)$/i
/** Does he say here that he will work for this wish now? Only his own "I will", and the thing that he names must be what the wish is about. */
export function promises(w: Wish, said: string): boolean {
  const names = namesOf(w), all = said.replace(/[‘’]/g, "'").replace(/["“][^"”]*["”]/g, ' ').split(/(?<=[.!?])\s+|\n+/)
  return all.some(s => {
    const m = WILL.exec(s)
    return !!m && !NO.test(s) && !LATER.test(s) && s.slice(m.index + m[0].length).split(/\s+(?:and|then)\s+|[,;:]\s*/).some(p => { const d = DEED.exec(p.trim()); return !!d && (hits(words(d[1]!.split(PLACES)[0]!), names) || namesWork(w, d[1]!)) })
  })
}

type Act = { name: string; input: Record<string, unknown>; head: string; moved: string } // head: what he thought with it. moved: what lies elsewhere now
const FIRE = /\b(?:for|on|into|onto|feed\w*|keep\w*)\s+(?:(?:the|my|a|this)\s+)?(?:\w+\s+)?(?:fires?|ash|flames?|embers?|coals)\b|\bburn/i
const WHOSE = /\bfor\s+(?:the|my|a|an|this|its)\s+(.+)/gi, NEUTRAL = words('night while time moment day rest winter cold rain love life sake hell')
/**
 * Does this act plainly serve the wish? Two signs together: the thing is in a step of its plan that is not over, and his words with the act name what the wish is about. So a pole for the house counts, and a pole for its beams.
 * A pole for the fire, herbs on the rack beside the house, or a stone that he only carries do not, for the thing, the place or the reason is another one.
 */
export function serves(w: Wish, { input, head, moved }: Act): boolean {
  const text = (...all: unknown[]) => all.flat().filter(v => typeof v === 'string').join(' '), said = text(input.on, input.idea, head), core = new Set([...about(w.text), ...(namesPart(w, said) ? [...PARTS, ...COMMON] : [])]), plan = words((w.plan ?? []).filter(s => !s.done && !s.gone).map(s => s.text).join(' '))
  const things = words(text(input.what, input.things, input.thing, moved)), on = words(text(input.on, input.target)), why = text(input.idea, head).replace(/[‘’]/g, "'")
  if (!hits(things, plan) || !hits([...words(why), ...on], core)) return false
  if (on.size && !hits(on, core) && !hits(on, plan) && !hits(on, words('ground earth hole'))) return false
  if (FIRE.test(`${why} ${on.size ? `on ${text(input.on)}` : ''}`) && !core.has('fir')) return false
  const whose = why.split(/(?<=[.!?])\s+|\s+and\s+/).flatMap(s => [...s.matchAll(WHOSE)]).map(m => [...words(m[1]!.split(PLACES)[0]!)].filter(o => !NEUTRAL.has(o))).filter(o => o.length)
  return !whose.length || whose.some(o => hits(o, core) || hits(o, plan))
}
