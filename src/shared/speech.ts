/** In the list of what happened stands also what others said, and there the name comes first: a visitor can be called "Drew", or "Fell asleep". So who looks for an event of his asks here, and never only how a text begins. */

/** Is this event somebody who spoke? His own words are "Said: ...". A letter is speech too. */
export const isSpeech = (event: string) => /^[^":]{1,60} said: "/.test(event)
/** Does this text tell an event of this kind, or one that begins so? What somebody said never does. */
export const isDeed = (kind: RegExp | string, text: string) => (typeof kind === 'string' ? text.startsWith(kind) : kind.test(text)) && !isSpeech(text)
/** What happened, without what others said. */
export const deeds = <T extends { text: string }>(events: readonly T[]): T[] => events.filter(e => !isSpeech(e.text))
