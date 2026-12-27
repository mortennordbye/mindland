/** Which thing he means, when one that he began lies there: that one, another one, or a place beside it. */
import { actOf, bedSides, fill, FOR_LATER, FORM_NAMES, form, namesIn, SHELTER, stuff, toDry, type Action, type FormName, type Have } from './craft.ts'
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

// ---- with "home": his shelter, or something else

const PLACE = new RegExp(String.raw`\b(beside|besides|by|near|next to|close to|under|below|beneath|inside|in|into|at|behind|before|front of|outside|outside of|around|round|from|left of|right of) ((the|my|our|this|old) )*(${SHELTER})\b`), NAME = new RegExp(String.raw`\b(${SHELTER})\b`)
/** "The top beam", "the roof": a part that stands there already. "A beam" is one that he wants to have. */
const ITS_TOP = /\b(beams?|ridge|roof)\b/, THE_TOP = /\b(the|my) ((top|upper|long|strong|high|ridge) )*(beam|ridge|roof)\b/, ONE_MORE = new RegExp(String.raw`\b(another|second|new|one more) (\w+ )?(${SHELTER})\b`)
const HOUSE = /\b(house|hut|cabin)\b/, POST = /\b(posts?|pillars?|columns?)\b/, ITS_POST = new RegExp(String.raw`\bposts? (of|in|under) ((the|my) )?(${SHELTER})\b`, 'g')
const UPRIGHT = /\b(upright|straight up|(stands?|standing) (alone|free|by itself|in (a|the) (hole|earth|ground))|in(to)? (a|the) (hole|earth|ground|soil))\b/, ELSE = /\b(tree|trunk|rock|fire|water|bed|ground|earth|grass|soil|floor)\b/, NOT_FOR_IT = /\b(break|snap|shorter|fire|flames?)\b/
const HOLDS_IT = /\b(brace|support|prop|rafter|bar|rail|crossbar)\b/
const PUTS: ReadonlySet<Action> = new Set(['tie', 'stack', 'lean', 'hang', 'spread', 'press', 'weave', 'hit']), OF_IT: ReadonlySet<string> = new Set(['some shelter', 'some roof', 'beams', 'wall'])
const spoken = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
/**
 * He brings something to his shelter, which stands beside him: "the pole along the top beam", "to make my shelter firm". wood: it is only wood, and what ties it. other: he makes a thing of his own there, "a small tray".
 * undefined: he wants something else, such as a house, an upright post beside it, a rack, a second shelter or a heap. near: what stands of a house there.
 */
export function forShelter(act: Action, have: Have, idea: string, on: string, near: { posts: number; beams: boolean }): 'wood' | 'more' | 'other' | undefined {
  const at = spoken(on).replace(ITS_POST, 'shelter'), words = spoken(idea).replace(ITS_POST, 'shelter'), all = `${at} . ${words}`, kinds = Object.keys(have).filter(k => !stuff(k).tool), other = (t: string, first: boolean) => namesIn(t).some(o => (o.first || !first) && !OF_IT.has(o.what) && !have[o.what])
  if (!PUTS.has(act) || !kinds.length || HOUSE.test(all) || POST.test(all) || (UPRIGHT.test(all) && !/\bagainst\b/.test(all)) || ONE_MORE.test(all) || NOT_FOR_IT.test(all) || PLACE.test(at) || FOR_LATER.test(words) || toDry(idea) || bedSides(idea, on) || form('drying rack').idea!.test(words) || other(words, true)) return
  const alone = near.posts < 4 && !near.beams // then no other beam and no other roof is there
  const here = !ELSE.test(at) && (NAME.test(at) || (alone && ITS_TOP.test(at))), said = !PLACE.test(words) && !other(at, false) && (!ELSE.test(at) || /\b(ground|earth|grass|soil)\b/.test(at)) && (NAME.test(words) || (alone && THE_TOP.test(words)))
  if (!here && !said) return
  if (/^(an?|my|one) /.test(words) && wished(idea)?.sure && !NAME.test(words) && !THE_TOP.test(words) && !HOLDS_IT.test(words)) return 'other'
  const wood = (k: string) => form('frame').roles.lean!.is(stuff(k)) > 0, ties = (k: string) => form('table').roles.lace!.is(stuff(k)) > 0 && (act === 'tie' || !stuff(k).leafy)
  return kinds.some(wood) && kinds.every(k => wood(k) || ties(k)) ? 'wood' : 'more'
}

// ---- with "home": something larger than his shelter

const HOMELY = `${SHELTER}|house|home|hut|cabin|roof`, SIZE = 'bigger|larger|higher|taller|wider|broader|roomier|extend(ed|s|ing)?|extension|expand(ed|s|ing)?|enlarg(e|ed|es|ing)|widen(ed|s|ing)?|more (room|space)|stand up|stand upright', LARGER = new RegExp(String.raw`\b(${SIZE}) (\w+ ){0,3}(${HOMELY})\b|\b(${HOMELY}) (\w+ ){0,3}(${SIZE}|i can stand|(with|has|have) room)\b|\ban? (\w+ )?(big|large|high) (\w+ )?(${HOMELY})\b`)
const MENDS = /\b(mend|mends|repair|fix|strengthen|stronger|firm|firmer|steady|support|supports|prop|brace|holds?|hold up|finish|against)\b/, STANDS_IN = /\b(upright|straight up|in(to)? (a|the) (hole|earth|ground|soil))\b/, WOOD = /\b(poles?|logs?|trunks?|corners?|roof|it|them)\b/
/** A larger or higher shelter: "make my shelter bigger", "a roof that I can stand up under". */
export const larger = (idea: string): boolean => LARGER.test(spoken(idea))
/**
 * He wants something that stands on posts, and has the wood for one: a larger shelter, a hut, a roof beside his shelter, poles upright in the earth. A row of leaning sticks never becomes that.
 * It gives the part that comes next. undefined: he wants something else, or no pole and no log is there. has: a whole shelter of his stands somewhere. near: what stands of a house beside him.
 */
export function onPosts(act: Action, have: Have, idea: string, on: string, near: { posts: number; beams: boolean }, has: boolean): FormName | undefined {
  const words = spoken(idea), at = spoken(on), first = namesIn(idea).filter(o => o.first && !have[o.what]).map(o => o.what)
  if (!['dig', 'lean', 'stack', 'tie', 'press', 'hit', 'spread', 'hang'].includes(act) || !Object.keys(have).some(k => form('post').roles.post!.is(stuff(k)) > 0) || first.some(o => !['some shelter', 'some roof', 'post'].includes(o)) || NOT_FOR_IT.test(words) || FOR_LATER.test(words) || toDry(idea) || bedSides(idea, on)) return
  const upright = STANDS_IN.test(words) && (WOOD.test(words) || POST.test(words)) && !/\bagainst\b/.test(`${at} ${words}`)
  const bigger = has && (larger(idea) || (/\b(house|hut|cabin|porch|awning)\b/.test(words) && !first.length && /\b(build|make|begin|start|an?|my)\b/.test(words)) || (act === 'dig' && first[0] === 'some roof' && !MENDS.test(words)))
  if (!upright && !bigger) return
  return near.posts < 4 ? 'post' : near.beams || !bigger ? undefined : 'beams'
}

const FEW = 4, FOR_COVER = new RegExp(String.raw`\b(${SHELTER}|rain|wind|cold|snow|storm|sleep\w*|lie|lying|hid(e|ing)|under|roof|wall|home|house|hut|cabin|night|dry place)\b`)
/** Words that say how a frame of sticks is made, and name nothing else. */
const OF_STICKS = /^(an?|the|my|one|two|three|four|few|some|small|little|big|large|long|short|strong|firm|simple|first|wooden|sticks?|poles?|logs?|wood|vines?|rope|make|build|begin|beginning|start|to|with|of|and|by|from|that|it|is|bound|tied|tie|lashed|together|lean|leans|leaning|row|side|each|other|against|on|up|frame)$/
/** With so few sticks he names a thing that is no shelter: "a small tray frame of two sticks", "a stand for my roots". "A frame of sticks" and all that has to do with a roof is the beginning of one. */
export function noShelter(have: Have, idea: string, on: string): boolean {
  const words = spoken(idea)
  return /^(an?|my|one) |\bframe\b/.test(words) && (fill(form('frame'), have).mix.lean?.has ?? 0) < FEW && !FOR_COVER.test(`${words} ${spoken(on)}`) && words.split(/\W+/).some(w => w && !OF_STICKS.test(w))
}
/** "A small tray frame" is a small tray. */
export const unframed = (idea: string): string => idea.replace(/\b(?!(?:an?|the|my|of|and|small|big|little|strong|simple|wooden|stick)\b)(\p{L}+) frame\b/iu, '$1')
