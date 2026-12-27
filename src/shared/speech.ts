/** In the list of what happened stands also what others said, and there the name comes first: a visitor can be called "Drew", or "Fell asleep". So who looks for an event of his asks here, and never only how a text begins. */

/** Is this event somebody who spoke? His own words are "Said: ...". A letter is speech too. */
export const isSpeech = (event: string) => /^[^":]{1,60} said: "/.test(event)
/** Does this text tell an event of this kind, or one that begins so? What somebody said never does. */
export const isDeed = (kind: RegExp | string, text: string) => (typeof kind === 'string' ? text.startsWith(kind) : kind.test(text)) && !isSpeech(text)
/**
 * An event in which something came from his paws: he made it, or went on with it. This is the one list, for the night, his heart, his feelings and his long thoughts.
 * What only feeds him or a fire for the day (to gather, to fish, to eat, to put wood on), what failed and what was play are none. test/today.test.ts asks for each new kind of work.
 */
const FROM_PAWS = /^(Built|Worked on|Mended|Changed|Made(?! the sky)|Cooked|Baked|Dried(?! his fur)|Burned a (pot|hollow)|Pressed|Crushed|Threshed|Harvested|Planted|Scattered|Kept seeds|Pulled weeds|Put seeds|Put up a home|Put a fence|Put .+ into the stream$|Gave the bees a home|Wrote a text|Drew|Dug (?!something|up the nuts)|Closed a hole|Cut|Hung|Split a rock|Drove a wedge|Tied logs|Hollowed|Carved|Laid (?!down|earth))\b/
/** Speech is none of it: a visitor can be called Drew. */
export const fromPaws = (event: string) => isDeed(FROM_PAWS, event)
/** What happened, without what others said. */
export const deeds = <T extends { text: string }>(events: readonly T[]): T[] => events.filter(e => !isSpeech(e.text))
