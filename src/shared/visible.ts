/** The events that somebody beside him could see or hear. Only these are told to a visitor: a new kind of event stays out until it stands here. */
const SEEN = /^(Said: "[^"]*"$|Walked (to|a part of the way to) (?!another spot)|Picked up |Put |Laid down |Hung a drawing|Took (a drawing off|bark from|the .+ apart$)|Left a text open|Wrote (in the diary|a text)$|Read a letter$|Sang a song$|Washed$|Drank water$|Watered the plants$|Drew a picture|Ate |Gathered |Harvested |Planted seeds$|Mended |Built |Worked on |Made |Cooked |Dried |Burned a pot|Cut branches|Caught (a|no) fish$|Tried (to make a fire|something)|Gave food to )/
/** An event as a visitor may read it, or nothing. The title of a drawing is his own thought. */
export function visible(text: string): string | null {
  if (!SEEN.test(text) || (text.includes('"') && !text.startsWith('Said: "'))) return null
  return text.replace(/^(Hung a drawing on the wall|Drew a picture): .*$/s, '$1')
}
