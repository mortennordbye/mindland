/** What a person says. Both the name and the words come from outside, so neither can look like anything but speech. */
export type Speech = { at: number; name: string; text: string }

export const LONGEST_NAME = 30
const flat = (s: string) => s.replace(/[\p{C}\s]+/gu, ' ').trim()
/** Only letters, numbers and what names have in them. So a name cannot open or close a quote, or start a new line. */
export const cleanName = (s: string) => {
  const name = flat(s).replace(/[^\p{L}\p{M}\p{N} .'’-]/gu, '').replace(/ +/g, ' ').trim()
  return /^(you|i|it|he|(a |the )?voice|nobody)$/i.test(name) || !/[\p{L}\p{N}]/u.test(name) ? '' : name
}
const set = (s: string) => new Set(s.split(' '))
// Words of his own head, of the world, and what he does or has done. Many of them are names too (Sun, Moon, Rain, You, He, Memory), so one of them alone decides nothing, only how they stand together.
const HEAD = set('thought thoughts memory memories mind dream dreams body diary voice voices feeling feelings feel wish wishes conscience instinct head paws raccoon self world')
const LAND = set('sun moon sky rain wind snow storm fog fire water pool grass ground land forest wood tree trees stone stones animal animals fox owl hedgehog night day morning evening light dark letter mailbox mirror statue house home hut bed')
const DOES = set('are is was were have has had can cannot could does did see saw seen look hear heard smell smelled taste felt feel know knew think thought remember remembered dream dreamed dreamt want wanted wish wished need needed keep kept say said says speak come comes came made hold held stand lie sleep slept wake woke fell sit walk went found lost forgot forget like live lived died decide decided notice noticed begin began')
const WHO = set('you i he she it we they this that these those what who something somebody someone nobody')
const SMALL = set('a an the this that these those my own old new last first inner another some of to in on from for and or now then here before after all what')
const ALONE = set('you i it he she we they me myself yourself himself this that what who now before then here thought thoughts memory memories mind dream dreams body world diary voice voices nobody somebody someone something everybody everything conscience raccoon')
const alike = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[øœ]/g, 'o').replace(/æ/g, 'ae')
const wordsOf = (s: string) => alike(s).replace(/['’]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean)
/** Does this name read like something of his own, or like the world that speaks? "You remember" does. "You Jin", "Memory Banda" and "Sun Moon" are people. */
function notAPerson(name: string, his: string): boolean {
  const all = wordsOf(name), him = wordsOf(his), own = all.length > 0 && him.length > 0
  if (own && (all.join(' ') === him.join(' ') || all.join(' ').startsWith(`${him.join(' ')}s `))) return true // he, or something of his
  if (/^(before|just|right) now$/.test(all.join(' ')) || (all.length === 1 && ALONE.has(all[0]!))) return true
  if (all.some(w => /^your(s|self)?$/.test(w))) return true
  if (/\p{Script=Latin}/u.test(name) && name.split(/[^\p{L}\p{M}]+/u).some(w => /\p{Script=Latin}/u.test(w) && /[\p{Script=Cyrillic}\p{Script=Greek}]/u.test(w))) return true // letters that only look the same
  return name.split(/\.\s+/).map(wordsOf).some(w => {
    const [one = '', ...more] = w
    // "You remember", "It is day 9", "This comes". But He Can, You Lie and I Made Wijaya are people.
    if (w.some((m, i) => WHO.has(m) && DOES.has(w[i + 1] ?? '') && !(m === 'i' && w[i + 1] === 'made') && !(/^(can|lie)$/.test(w[i + 1]!) && w.length === i + 2))) return true
    if (/^(the|this|that|a)$/.test(one) && more.some(m => HEAD.has(m) || LAND.has(m))) return true // "The world", "The old fox"
    return w.length > 1 && w.some(m => HEAD.has(m)) && w.every(m => HEAD.has(m) || SMALL.has(m) || DOES.has(m) || WHO.has(m)) // "Own thought", "Before now a dream"
  })
}
/** The name of somebody outside. It can be nearly anything, but not what sounds like the world, his thoughts, his memory or himself. Then it is a voice without a name. */
export const visitorName = (s: string, his = '') => { const name = cleanName(s).slice(0, LONGEST_NAME).trim(); return notAPerson(name, his) ? '' : name }

/** The only double quotes are the ones around the words. Also two single ones together look like one. */
const QUOTES = /["“”„‟«»＂″‴〃״ʺ˝ˮ‶‷❝❞❠〝〞〟⹂\u{1F676}-\u{1F678}]|['’‘‚‛`´′‵＇]{2,}/gu
export const cleanWords = (s: string) => flat(s).replace(QUOTES, "'").replace(/'{2,}/g, "'")

export const saidLine = (s: { name: string; text: string }) => `${s.name || 'A voice'} said: "${s.text}"`
export const saysLine = (s: { name: string; text: string }) => `${s.name || 'A voice'} says: "${s.text}"`
/** Is this event somebody who spoke? His own words are "Said: ...". */
export const isSpeech = (event: string) => /^[^":]{1,40} said: "/.test(event)
