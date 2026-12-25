import { fromBeside, isStrange, STAR } from './hand.ts'

/** The events that somebody beside him could see or hear. Only these are told to a visitor: a new kind of event stays out until it stands here. */
const SEEN = /^(Said: "[^"]*"$|Walked (to|a part of the way to) (?!another spot)|Picked up |Put |Laid down |Hung a drawing|Took (a drawing off|off the |bark from|the .+ apart$)|Left a text open|Wrote (in the diary|a text)$|Read a letter$|Sang a song$|Washed$|Drank water$|Watered the plants$|Drew a picture|Ate |Gathered |Harvested |Planted seeds$|Mended |Built |Worked on |Made |Cooked |Dried |Burned a pot|Cut (branches|down a tree|at a tree)|Caught (a|no) fish$|Tried (to make a fire|something)|Gave food to |Let .+ go with the water$|Threw |Dug a hole near the water$|Rolled |Blew |Found the .+ again that the water took$|The (tower of stones fell|dam broke)$|Saw (a|the|two|young|small|that) (?!.*["])|Climbed up to the nest|Shook the tree with|Tried out |Changed the |The .+ fell to pieces$|Came to |Opened |Broke an old box open$|Found (an iron key|a piece of a plate|something )|Dug something |Took (boards|poles|ropes|handfuls of nuts|pieces of charcoal|flat stones) from |Got an axe head |Saw (smoke far away|old cuts in a tree|footprints in the ground|feathers on the ground|new flowers open)|Knocked on a standing stone|Left the print |Played on |Put strange seeds |Put (the pieces|a warm cloth))/
/** Does the event tell what he did? Then "he" can stand before it. "The bench fell to pieces" is a sentence of its own. */
export const isHis = (text: string) => /^(?!Red\b)(?:[A-Z][a-z]+ed|Took|Put|Made|Built|Went|Got|Gave|Found|Saw|Sat|Stood|Woke|Wrote|Read|Drew|Sang|Drank|Ate|Fell|Slept|Left|Laid|Lay|Hung|Caught|Threw|Let|Swept|Dug|Cut|Blew|Broke|Heard|Held|Ran|Began|Became|Set|Came|Shook|Spoke|Told|Lost|Was|Did|Had|Bound|Wove|Hid|Kept|Met|Sent|Tore|Won|Wore)\b/.test(text)
/** An event as a visitor may read it, or nothing. The title of a drawing is his own thought. */
export function visible(text: string): string | null {
  if (isStrange(text) || text === STAR) return text.includes('"') ? null : fromBeside(text) // what stands in the world is there for all. Nobody is told whose hand it was
  if (!SEEN.test(text) || (text.includes('"') && !text.startsWith('Said: "'))) return null
  return text.replace(/^(Hung a drawing on the wall|Drew a picture): .*$/s, '$1')
}
