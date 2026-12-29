import { grows } from './grow.ts'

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

/** Does he shout? Animals run from that. With "voice" he swears and laughs more, so one "!" is no shout: it needs a word of four or more capitals with it, or all of it in capitals, or words that chase. */
export const isLoud = (text: string): boolean => {
  const all = text.length > 6 && text === text.toUpperCase()
  return grows('voice') ? (text.includes('!') && (/[A-ZÅÆØ]{4}/.test(text) || chases(text))) || (all && /\p{Lu}/u.test(text)) : text.includes('!') || all
}
/** "I'm gonna freeze" is a complaint, and no plan. Only with "voice". */
export const whines = (text: string): boolean => grows('voice') && /\b(?:gonna|going to|will|['’]ll) (?:just |probably |all )?(?:die|freeze|starve|puke|scream|cry|be sick|lose (?:my|it)|go (?:mad|crazy|nuts))\b/i.test(text)
/** Words that only curse. They say nothing about what a sentence is about. */
export const CURSES = 'damn damned dammit goddamn goddamned hell shit shitty bullshit crap crappy fuck fucks fucked fucking fucker bastard bastards bloody bugger arse arsehole ass asshole piss pissed screwed freaking effing'.split(' ')

const set = (words: string) => new Set(words.split(' '))
const LEADS = set('hey oi oy hah ha oh ah no now you just and well then right come on fox magpie bird dog cat'), PLACES = set('away off out back')
const SENDS = set('get go keep stay back piss clear bugger fuck sod push buzz'), WHOLE = set('drop+it drop+that leave+it leave+that get+lost beat+it let+go paws+off hands+off'), PARTS = set('paws nose teeth claws mouth beak snout')
const KIND = set('rain wind storm snow sun cold winter night smoke fire water ice sleep bed little small poor dear') // he sends the weather away, or wants the best for somebody
/** Does he chase with these words? "Shoo!", "Get off my fish!" and "Leave my fish alone!" do. "Get out of this rain, little one!" is care, "Get back here!" calls, and "I have to go back!" is his own way. Each part of a sentence with a "!" is read from its first word. */
function chases(text: string): boolean {
  return text.toLowerCase().split(/(?<=[.!?…])/).filter(s => s.includes('!')).some(s => {
    if ((s.match(/\p{L}+/gu) ?? []).some((w, i, all) => KIND.has(w) && !(/^(?:little|small)$/.test(w) && CURSES.includes(all[i + 1] ?? '')))) return false // "little bastard" is no care
    return s.split(/[,;:]/).some(part => {
      const all = part.match(/[\p{L}'’]+/gu) ?? [], w = all.filter((o, i) => !(CURSES.includes(o) && all[i + 1] !== 'off') && !(o === 'the' && CURSES.includes(all[i + 1] ?? '')))
      while (w.length > 1 && LEADS.has(w[0]!)) w.shift()
      const [a = '', b = '', c = '', d = ''] = w
      if (a === 'shoo' || a === 'scram' || WHOLE.has(`${a}+${b}`)) return true
      if (a === 'leave' && w.length > 2 && w.at(-1) === 'alone') return true // "Leave my fish alone!"
      if (a === 'get' && b === 'your' && PARTS.has(c)) return PLACES.has(d)
      return SENDS.has(a) && PLACES.has(b) && !(b === 'back' && /^(?:here|to|in|inside|home|up)$/.test(c))
    })
  })
}
