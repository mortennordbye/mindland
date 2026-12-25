/** What he means with a fire, in his own words. His fire and his warmth come first: only when he clearly wants something else than a fire does the wood get another end. */

const GOAL = String.raw`\b(make|makes|making|get|gets|want|wants|need|needs|have|for|into|to|becomes?|as|find|see if|some|out of)\b( \w+){0,5}? `
const CHAR = new RegExp(`${GOAL}(char ?coals?|black coals?|char)\\b|\\b(without|with no|no|little|less|keeps? out|shuts? out|closed? off) (the |any |fresh )?air\\b|\\bchar(s|red|ring)?\\b (it|them|the (wood|sticks?|poles?|logs?))|^\\W*(\\w+ )?(some |black )*(char ?coals?)\\W*$`)
const FROM = /\b(with|from|of|on|using|add(ing)?|under|over|near|beside|by|in) (the |my |some |this |old |hot |red )*(char ?coals?|coals?)\b/g // there it is what he uses, and not what he wants
const ASH = new RegExp(`\\b(make|get|want|need|for|(in)?to|becomes?|until (it is|they are|there is))( (it|them|the|some|only|just|fine|grey|white|nothing but|down|soft))* ash(es)?\\b`)
/** Words about the fire itself: it lives, grows, warms him or lights the night. */
const KEEP = /\b(feed\w*|stok\w*|bank\w*|kindl\w*|fuel\w*|tend\w*|relight\w*|rekindl\w*|wake|awake|alive|living|lives?|lasts?|lasting|stays?|keep\w*|hold\w*|surviv\w*|save|again|all night|through|until|till|morning|tomorrow|night|overnight|bigger|larger|higher|stronger|brighter|grows?|warm\w*|heat|hot|light|cold|going|burning|burns? (on|long|longer|slow|slowly|well|bright|high)|die|dies|goes out|go out)\b/
const FIRE = /\b(fire|campfire|flames?|embers?|coals|glow|glowing|hearth|warmth|warm|heat)\b/
/** He covers the wood: with earth or ash, or with a lid. What is covered: it, them, wood or nothing named. The fire, the coals, himself and his bed are something else. */
const OVER = String.raw`(earth|soil|dirt|clay|sand|ash|ashes|mud|ground|turf|sod|moss|wet leaves)(?! (pot|bowl|jar|cup|basin|ring|wall|floor|bed)s?\b)`
const WOOD = String.raw`(it|them|all|this|these|(the |my )?(\w+ )?(wood|sticks?|poles?|logs?|reeds?|branch(es)?|bark|grass|leaves|heap|pile|stack|boards?|ropes?|ferns?|strands?|sheets?))`
const COVERED = new RegExp(`\\b(cover(ed|ing)?|bur(y|ied|ying)|seal(ed|ing)?|clos(e|ed|ing)|pack(ed|ing)?|heap(ed|ing)?)\\b( ${WOOD})?( up| over| all over| whole| tight| completely| well| deep)?( in the fire)? (with|under|in|by|beneath|below|inside) (the |a |some |wet |damp |thick |heavy |cold |warm |hot |loose |layer of |much )*${OVER}`)
const UNDER = new RegExp(`(^|[,;] ?|\\b(burn|wood|sticks?|logs?|poles?|reeds?|them|it|fire) )(deep |right )?(under|beneath|below|inside) (the |a |some |wet |damp |thick |heavy |layer of |much )*${OVER}`)
const OTHER = /\b(pots?|bowls?|jars?|cups?|basins?|coals|embers|fire|food|meat|fish|roots?|paws|back|me|myself|bed|roof|wall|hut|home)( \w+){0,2} (covered|buried|sealed|closed|packed)\b/g // this is covered, and not the wood
const LID = /\b(a |the |with |under )+(closed |tight |heavy )*lid\b|\bclosed pot\b/

// ---- a fire that he does not want
// A fire that dies because of a wrong guess costs him more than some burned sticks. So only a clear refusal counts, and what only says that a fire is weak, or that there is none, is a wish for one.
const BLAZE = String.raw`(?:(?:the|a|an|my|our|this|that|any|new|hot|open|big|small) )*(?:fires?|campfires?|flames?|sparks?)\b`
const SMOKE = String.raw`(?:(?:the|a|any|this|that) )*smoke\b`
/** What he keeps from it. "Burn out" and "burn down" are the end of the fire itself. */
const OWN = String.raw`(?:them|it|these|those|this|my \w+)\b(?! (?:out|down|away|up|low|itself|needs?)\b)`
const THEM = String.raw`(?:${OWN}|(?:all |any of )?the (?:wood|sticks?|poles?|logs?|branches|boards?|grass|leaves|ferns?|reeds?|bark|store|pile|heap|stack|hut|shelter|house|roof|bed|mat|basket|food|rest)\b(?! (?:it|that it) needs?\b))`
const EAT = 'eat|reach|touch|swallow|destroy|hurt|damage|lick|blacken|burn|catch', GET = 'get|have|take|steal|find|come to|get to|jump to|go to'
const EATING = 'eating|reaching|touching|swallowing|destroying|hurting|damaging|burning|catching|getting|getting to|taking'
const AUX = '(?:does|do|did|can|could|will|would|may|must|should|shall)', WILL = '(?:will|would|may|must|should|shall)'
/** Nothing more comes that would change it: "I do not want a fire", and not "I do not want a fire that dies". */
const POINT = String.raw`(?=\s*(?:$|[,.;:!]|(?:here|now|today|tonight|with|near|in|on|under|at|only|just|but|and|because|so|before)\b))`
const ENDS = '(?:die|end|sleep|fade|go out|burn out|burn down|go cold)'
const before = (words: string) => String.raw`(?<!\b(?:${words})\b[^,.;:]*)` // in the same part of the sentence
const REFUSES = [
  // "So the fire does not reach them" is what he wants. "The fire does not reach them" alone is what he sees, and then it needs wood.
  `${BLAZE} ${WILL} (?:not|never) (?:(?:${EAT}|${GET}) ${THEM}|spread\\b)`, `${BLAZE} can (?:not|never) have ${THEM}`,
  `\\b(?:so|so that|that|where) ${BLAZE} (?:${AUX} )?(?:not|never|no longer) (?:(?:${EAT})(?:e?s)? ${THEM}|(?:${GET})s? ${THEM}|spreads?\\b)`,
  `\\bno ${BLAZE} (?:${EAT}|${GET})(?:e?s)? ${THEM}`, `\\b(?:not|never) (?:let|want) ${BLAZE} (?:to )?(?:${EAT}|${GET}) ${THEM}`, `\\b(?:stop|keep) ${BLAZE} from (?:(?:${EATING}) ${THEM}|spreading\\b)`,
  // "not on the fire". "It is not in the fire yet" and "I have not put wood on the fire" say what is missing.
  `(?<!\\b(?:is|are|was|were|have|has|had|did) )\\b(?:not|never) (?:(?:put|lay|throw|go|goes|be|come|fall|too|directly|right|straight|close|them|it|this|these|the|my|sticks?|wood|anything|any|all|of) ){0,6}?(?:on|in|into|onto|inside|to|at|near|over) ${BLAZE}`,
  `\\b(?:not|never) (?:(?:use|meant|keep|take) )?(?:(?:them|it|this|these) )?for ${BLAZE}`,
  `(?<!\\b(?:can|could|did|have|has|had|why) )${before('if|unless|until|when')}\\b(?:not|never) (?:(?:want|need|wish|try|trying|mean|going|like|to|be) ){0,4}?(?:make|making|light|lighting|start|starting|build|building|feed|feeding|use|using|want|need|wake) ${BLAZE}${POINT}`,
  `\\bwithout (?:making|lighting|starting|building|feeding|using) ${BLAZE}`, `\\b(?:make|light|start|build|want|need|use) no (?:more )?${BLAZE}${POINT}`, `\\bno (?:more )?${BLAZE}(?=[ ,.;:]*(?:only|just)\\b)`,
  `${before('not|never|nothing|nobody|no|without|rain|wind|snow|storm|before|if|when')}\\b(?:put(?:ting)? out ${BLAZE}|put(?:ting)? ${BLAZE} out\\b|(?:stop|kill|smother|douse|quench|extinguish|drown) ${BLAZE}${POINT})`,
  `${before('not|never|nothing|nobody|if|when|before')}\\b(?:let ${BLAZE} ${ENDS}|want ${BLAZE} to ${ENDS})\\b`, `${before('if|when|before')}${BLAZE} (?:shall|should) ${ENDS}\\b`,
  `${before('wind|rain|snow|water|cold|wet|damp|not|ash|ashes|earth|dirt|mud|pot|lid|stones?')}\\b(?:(?:away|safe|far|clear|hidden|out|off) (?:from|of)|off|(?:protect|hide|save|shield|keep)s? (?:them|it|this|these|my \\w+|the \\w+) (?:from|off)) ${BLAZE}`,
  `\\bkeep ${BLAZE} (?:away|off|out)(?:\\s*(?=$|[,.;:!])| (?:(?:from|of) )?${THEM})`, '\\bkeep out (?:the )?fire\\b',
  '\\b(?:so (?:that )?(?:\\w+ ){0,3}(?:not|nothing|never|none)|(?:must|should|may) not|nothing) (?:\\w+ )?catch(?:es)? fire\\b',
].map(r => new RegExp(r, 'g'))
/** The same without the word fire: only of use when he names the fire as the place. */
const NOT_IT = [
  '\\b(?:not|never) (?:going to )?feed it\\b', '\\bkeep (?:them|these|those) for\\b', '\\b(?:these|they|those) are for my (?:hut|house|shelter|bed|roof)\\b',
  '\\b(?:save|store|spare) (?:them|these|those|(?:my|the|this|some) (?:dry |last |good )*(?:wood|sticks?|poles?|logs?|branches|boards?|grass|leaves|reeds?|bark))\\b',
  `\\b(?:must|shall|should|do|will|to) (?:not|never) burn (?:${THEM})`, `${before('fires?|flames?|embers|coals')}\\b(?:must|shall|should) (?:not|never) burn${POINT}`, `\\bnot (?:for|to) (?:burning\\b|burn(?:${POINT}| ${THEM}))`, '(?<!\\b(?:is|are|was|were) )\\bnot (?:on|in|into) it\\b',
].map(r => new RegExp(r))
const SMOKELESS = [`${SMOKE} (?:${AUX} )?(?:not|never) (?:reach|touch|come|get|go)(?:e?s)?\\b`, `\\b(?:no|without|against|not in|not into|out of|away from|from) ${SMOKE}`, `\\bkeep(?:s|ing)? (?:out ${SMOKE}|${SMOKE} (?:out|away|off)\\b)`].map(r => new RegExp(r, 'g'))
const COLD = /\b(cold|freez\w*|shiver\w*|warm\w*|cook\w*|dark|night|want|need)\b/

/** His words without the fire that he refuses. no: he refuses it. "Save them, so the fire does not eat them" asks for no fire, and "so the fire does not go out" does. */
export function unwished(words: string): { words: string; no: boolean } {
  const t = words.toLowerCase().replace(/[’]/g, "'").replace(/\bcannot\b|\bcan't\b/g, 'can not').replace(/\bwon't\b/g, 'will not').replace(/n't\b/g, ' not')
  let left = REFUSES.reduce((o, r) => o.replace(r, ' '), t)
  if (!COLD.test(t)) left = left.replace(/([,;:] |\b(?:but|and) )no (?:fire|flames)\s*$/, ' ') // "a heap, no fire". With "I am cold" before it, he says what he lacks
  return { words: SMOKELESS.reduce((o, r) => o.replace(r, ' '), left), no: left !== t || NOT_IT.some(r => r.test(t)) }
}
const LAID = /^(?:(?:right|straight|down) )?(?:(?:on|onto|in|into|to|over) )?(?:(?:the|my|a|this|hot|red|glowing|burning|low|small|big|weak) )*(?:fire|campfire|flames?|embers|coals)$/
/** He lays it on a fire that burns, and that is what a fire gets its wood by. Only a refusal, a place beside it, or another use of the wood is something else. */
export const laidOn = (on: string, idea: string): boolean => LAID.test(on.toLowerCase().replace(/[^\p{L}]+/gu, ' ').trim()) && !unwished(idea).no
  && !/\b(beside|besides|next to|around|round|near|above) (it|the|my|this)\b|\b(for later|dry|dries|drying|pots?|racks?|stand|spit|hang|roof|walls?|screen|shield|windbreak|wind|fence|ring|roast|cook|to sit on)\b|^\W*(a|my|the) (\w+ )?(house|hut)\W*$/.test(idea.toLowerCase())

/** keep: a fire is what he wants. coal: he burns it without air. ash: he wants what is left. undefined: his words say none of it. place: the words only say where, so a name of stuff in them is no wish. */
export function meansOfFire(words: string, place = false): 'keep' | 'coal' | 'ash' | undefined {
  const t = words.toLowerCase().replace(/[’]/g, "'").replace(OTHER, '$1'), aim = t.replace(FROM, ' ')
  if (!place && CHAR.test(aim) && !/\b(feed\w*|stok\w*|bank\w*)\b/.test(aim)) return 'coal'
  if (KEEP.test(t) && FIRE.test(t)) return 'keep'
  if (/\b(feed\w*|stok\w*|bank\w*|kindl\w*|tend\w*)\b/.test(t)) return 'keep'
  if (ASH.test(t)) return 'ash'
  if (COVERED.test(t) || UNDER.test(t) || LID.test(t)) return 'coal'
}
/** He says that the fire itself shall get it or shall live, so the stuff in his paws goes into the fire, whatever he calls the work. */
export const feedsIt = (words: string): boolean => {
  const t = unwished(words).words
  return !/\b(bed|lie|sit|dry|roof|shelter|walls?|screen|shield|windbreak|wind|rain|fence|ring|torch|cook|roast|eat)\b/.test(t) && /\b(feed\w*|stok\w*|bank\w*|tend\w*|keep\w*|hold\w*|save) (the |my |our |this |a )?(\w+ )?(fire|flames?|embers?|coals|hearth|glow)\b|\b(fire|flames?|embers?|coals|hearth|glow)( \w+){0,3}? (lives?|living|alive|awake|lasts?|stays?|burn(s|ing)?|going|grows?|bigger|higher|warm|hot|red|till|until|through|all night)\b/.test(t)
}
/** Earth, ash and the like, which cover something and are no wood. */
export const covering = (thing: string): boolean => /^(the |some |a |an |\d+ |wet |damp |loose |cold |warm |fine |grey |handfuls? of |lumps? of |heaps? of |layer of )*(earth|soil|dirt|mud|turf|sod|ash(es)?|sand|clay)$/.test(thing.toLowerCase().trim())
