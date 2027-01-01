/**
 * His words for a path of stones between two places, as "a path of flat stones from the door to the fire". Only his words count here. digging.ts finds the two places and lays the stones.
 * Nobody tells him that such a path exists. In doubt it is none, and what he tries has the answers of always. Only with "order".
 */
import type { Try } from './trying.ts'

/** The names of the two places, as he says them. */
export type Between = { from: string; to: string }
const NAME = String.raw`((?:[\p{L}']+ ){0,5}?[\p{L}']+)`, ITS = '(?:(?:the|my|our|this) )?'
const FROM = new RegExp(String.raw`(?<!\p{L})from ${ITS}${NAME} (?:(?:all the way|up|down|out|over|across|back|right|straight|on) )*(?:to|towards?|until|as far as) ${ITS}([^,|]+)`, 'u'), BETWEEN = new RegExp(String.raw`(?<!\p{L})between ${ITS}${NAME} and ${ITS}([^,|]+)`, 'u')
const ENDS = / (?:so|that|for|where|when|with|because|and|of|in|on|over|through|across|along|by|beside|near|which|to|as|if|made|laid|pressed|straight)(?= |$)/u, OF_HOME = /^(?:front )?(?:door|doorway|entrance) (?:of|in|to) (?:the |my )?(?:house|hut|cabin|home)(?= |$)/
const HERE = /^(?:here|there|me|where|one|this|that|it|where i \w+|(?:this|that) (?:spot|place)|side|one side|stone|one stone)$/, WHY = /(?<!\p{L})(?:so|because|where|that)(?= )[^|]*/gu, LATER = /\b(?:later|tomorrow|some ?day|ready)\b/, ASIDE = /\b(?:out of|in|from) (?:the |my |his |our )?way\b/, MAKES = /^(?:lay|spread|put|place|set|pave|press|make|build|create|form|construct|do|stack|arrange|cover)\b/
const PATH = /\b(?:path|trail|road|track|walkway|way)\b|\bto walk (?:on|over)\b/
// Only these words may stand there. Each other one names a thing, a work or a place, or nobody knows what it is: a wall, a ring, a heap and a floor have words that are not here.
const MAY = new Set(`a an the my our some this it is i be to go goes going walk walking on over of with in into onto out all and by one after other another next each side
 path trail road track walkway way stone stones flat pebbles gravel sand board boards log logs wooden ground grass earth soil bare wet dry straight narrow small short long little low good proper new real neat firm solid hard easy nice damn damned bloody
 lay laid lie lies lying put set press pressed make made right down leads leading runs running`.split(/\s+/))
const plain = (t: string | undefined) => (t ?? '').toLowerCase().replace(/[.,;:!?()]+/g, ' , ').replace(/[^\p{L}\p{N},']+/gu, ' ').trim()

/** The two places that he names, and what is left of his words. */
function read(t: Try): (Between & { rest: string }) | undefined {
  const all = [t.idea, t.on, t.where].map(plain).filter(Boolean).join(' | '), m = FROM.exec(all) ?? BETWEEN.exec(all)
  if (!m) return
  const end = m[2]!.trim(), to = OF_HOME.exec(end)?.[0] ?? end.split(ENDS)[0]!.trim(), from = m[1]!.trim()
  return !to || HERE.test(from) || HERE.test(to) ? undefined : { from, to, rest: `${all.slice(0, m.index)} ${end.slice(to.length)} ${all.slice(m.index + m[0].length)}` }
}
/** Does he name two places? Then a path never goes another way. */
export const twoPlaces = (t: Try): boolean => !!read(t)
/** Does he want a path between two places? undefined: he wants another thing, or it is not sure. */
export function wantsWay(t: Try): Between | undefined {
  const r = read(t), word = plain(t.action), rest = r?.rest.replace(WHY, ' ')
  if (!r || !MAKES.test(word) || LATER.test(r.rest) || ASIDE.test(r.rest.replace(/[ ,]+/g, ' ')) || !(PATH.test(rest!) || /^pave\b/.test(word))) return
  return rest!.split(/[ ,|]+/).every(w => !w || /^\d+$/.test(w) || MAY.has(w)) ? { from: r.from, to: r.to } : undefined
}

export const DOOR = /^(?:front )?(?:door|doorway|entrance)(?: (?:of|in|to) (?:the |my )?(?:house|hut|cabin|home))?$|^(?:house|hut|cabin|home)(?: door)?$/, FIRE = /^(?:camp ?fire|fire|fire ?place|fire ?pit|fire ring|cold ash|warm ash|ash|ashes|hearth)(?: place)?$/
/** So far he comes with what he has, or so far the path goes. */
export const howFar = (k: number) => (k < 0.2 ? 'a few steps towards' : k < 0.45 ? 'less than half of the way to' : k < 0.6 ? 'about half of the way to' : k < 0.85 ? 'more than half of the way to' : 'almost all of the way to')
