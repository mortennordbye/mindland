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
  const t = words.toLowerCase()
  return !/\b(bed|lie|sit|dry|roof|shelter|walls?|screen|shield|windbreak|wind|rain|fence|ring|torch|cook|roast|eat)\b/.test(t) && /\b(feed\w*|stok\w*|bank\w*|tend\w*|keep\w*|hold\w*|save) (the |my |our |this |a )?(\w+ )?(fire|flames?|embers?|coals|hearth|glow)\b|\b(fire|flames?|embers?|coals|hearth|glow)( \w+){0,3}? (lives?|living|alive|awake|lasts?|stays?|burn(s|ing)?|going|grows?|bigger|higher|warm|hot|red|till|until|through|all night)\b/.test(t)
}
/** Earth, ash and the like, which cover something and are no wood. */
export const covering = (thing: string): boolean => /^(the |some |a |an |\d+ |wet |damp |loose |cold |warm |fine |grey |handfuls? of |lumps? of |heaps? of |layer of )*(earth|soil|dirt|mud|turf|sod|ash(es)?|sand|clay)$/.test(thing.toLowerCase().trim())
