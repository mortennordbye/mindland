import { stuff, stuffIn } from '../shared/craft.ts'

/** What a person says. Both the name and the words come from outside, so neither can look like anything but speech. */
export type Speech = { at: number; name: string; text: string }

export const LONGEST_NAME = 30
/** The first part of a text. A character that takes two places, like most small pictures, stays whole or stays out: half of one is no text, and Claude refuses each request that has it. */
export const cut = (s: string, most: number) => { const t = s.slice(0, most); return t.length < s.length && /[\ud800-\udbff]$/.test(t) ? t.slice(0, -1) : t }
/** The same with each text in it whole. What was kept with half a character comes out right here, so an old one cannot stop his thoughts. */
export function whole<T>(v: T): T {
  if (typeof v === 'string') return v.toWellFormed() as T
  if (Array.isArray(v)) return v.map(whole) as T
  return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, e]) => [k.toWellFormed(), whole(e)])) as T : v
}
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
// The same in Norwegian, because most visitors at home speak it. Written as alike() makes them: å is a, ø is o. Words that are names of real people alone (Han, Kropp, Sinn, Skogen, Na) stand only in the lists for more than one word.
const add = (to: Set<string>, s: string) => { for (const w of set(s)) to.add(w) }
const LAND_NO = set('vinden manen solen sola regnet snoen himmelen ilden balet vannet havet dammen skogen treet steinen dyret reven ugla pinnsvinet natten natta dagen kvelden morgenen lyset morket brevet postkassen huset gresset')
add(HEAD, 'tanke tanken tanker tankene minne minnet minner minnene drom drommen drommer drommene kropp kroppen verden stemme stemmen stemmer stemmene sinn sinnet hode hodet dagbok dagboken dagboka folelse folelsen folelser folelsene samvittighet samvittigheten vaskebjorn vaskebjornen')
add(DOES, 'er var har hadde kan kunne ser horer horte lukter luktet foler folte kjenner kjente vet visste tenker tenkte husker husket minnes drommer dromte vil ville onsker onsket trenger kommer kom sover sov sovner sovnet vakner vaknet sitter satt gikk fant mistet glemmer glemte lever levde')
add(WHO, 'du jeg han hun det den vi de dette hva hvem noen ingen')
add(SMALL, 'en ei et den det denne dette din ditt dine min mitt mine egen eget egne gammel gammelt gamle ny nytt nye siste forste indre annen av til pa fra om og eller for etter inni i')
add(ALONE, 'du jeg det dette ingen noen tanke tanken tanker tankene minne minnet minner minnene drom drommen drommer drommene kroppen verden stemme stemmen stemmer stemmene dagbok dagboken dagboka samvittighet samvittigheten vaskebjorn vaskebjornen vinden manen solen regnet snoen himmelen vannet havet morket')
const alike = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[øœ]/g, 'o').replace(/æ/g, 'ae')
const wordsOf = (s: string) => alike(s).replace(/['’]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean)
/** How the events of the world begin. A voice with such a name would stand between them like one more. Each beginning of two words or more in test/events.ts must be here, and test/speech.test.ts asks for it. One word alone (Drew, Made, Hung, Saw) is a name of people, and then isSpeech() keeps the two apart. */
const EVENT = new RegExp(`^(${`a pot broke|baked flat|became ill|blew (into|on|out)|broke (a stone|an old|dead|dry twigs)|built (a|the)|burned a|came (back|out of the water|to)|carved a paddle|caught (a|no)|chased the|climbed up|closed (a|the)|crushed grain|cut (a log|at a|branches|down)|died of|drank water|drew a picture|drove a wedge|dried (a|beans|grain|his)|dug (a|something|up)|fell (asleep|off|into the water)|filled (a pot|the clay cup)|found (a|an|no|out|something|the)|gathered ash|gave (food|the)|got (a|an|down|on|seeds)
  |heard a voice|held (it in|smoke under)|hollowed a log|hung a drawing|kept (a thought|seeds)|knocked on|laid (down|earth|stones round|the)|lay (awake|down)|leaned on|left (a|the)|let (a small|the)|lit a candle|made (a (fire|raft|boat out|candle|hollow log|wood stack)|pegs in|dough|the)|mended the|milked the|named (a|the)|opened (an|the)|peeled bark|picked up|poured the water|planted (a young|beans|cabbage|carrots|grain|onions|potatoes|seeds|the seed)|played on|pressed (honey|the)|pulled (a log out|the|up|weeds)|pushed (a log|his|the)|put (a|down|food|on|out|seeds|something on|stones|strange|the|up|water on|wood)|read a letter|relieved himself|sang a song|scattered (ash|dung)|sat down
  |saw (a|an egg|three hens|feathers|footprints|new flowers|nuts in|old cuts|small tooth|smoke|that|the|two blue|young (birds|swallows))|shook the|slept in|split a rock|slid off|stood up|stopped on the water|stroked the|the (cover|dam|floor|tower) (of|broke|burned)|tied (logs together|the)|threshed grain|threw cold water|took (a drawing|bark|his|honeycomb|off|the|up|wood out)|tried (out|something|to)|used the|walked (a part|to)|was (alive|almost|cold|dirty|healed|hungry|in|out|thirsty|tired|well|woken)
  |washed$|watered (a|the)|went (behind|out on the water|round the|over the water|to)|woke up|worked on|wrote (a text|in the)`.replace(/\s*\n\s*/g, '')}|(ate|changed|cooked|gathered|harvested|mended|rolled|threw) (\\d+|an?|the)) ?\\b`)
/** "Saw A Htoo", "Saw The Lu" and "Ate Berry" are people: each word begins large, as in a name. No reader takes what they say for an event. */
const PEOPLE = /^(Saw (A|The)|Ate)( \p{Lu}[\p{Ll}\p{M}]+)+$/u
const MEAL = /^(ate|cooked|dried|gathered|harvested|caught) (.+)$/
const likeAnEvent = (words: string) => { const what = stuffIn(MEAL.exec(words)?.[2] ?? ''); return EVENT.test(words) || (!!what && !!stuff(what).food) }
/** Does this name read like something of his own, or like the world that speaks? "You remember" does. "You Jin", "Memory Banda" and "Sun Moon" are people. */
function notAPerson(name: string, his: string): boolean {
  const all = wordsOf(name), him = wordsOf(his), own = all.length > 0 && him.length > 0
  if (own && (all.join(' ') === him.join(' ') || all.join(' ').startsWith(`${him.join(' ')}s `))) return true // he, or something of his
  if (/^((before|just|right) now|(akkurat |før )?nå)$/.test(name.normalize('NFC').toLowerCase()) || (all.length === 1 && ALONE.has(all[0]!))) return true
  if (!PEOPLE.test(name) && likeAnEvent(all.join(' '))) return true // "Fell asleep", "Ate berries"
  if (all.some(w => /^your(s|self)?$/.test(w))) return true
  if (/\p{Script=Latin}/u.test(name) && name.split(/[^\p{L}\p{M}]+/u).some(w => /\p{Script=Latin}/u.test(w) && /[\p{Script=Cyrillic}\p{Script=Greek}]/u.test(w))) return true // letters that only look the same
  return name.split(/\.\s+/).map(wordsOf).some(w => {
    const [one = '', ...more] = w
    // "You remember", "It is day 9", "Du husker". But He Can, You Lie, Du Er and I Made Wijaya are people.
    if (w.some((m, i) => WHO.has(m) && DOES.has(w[i + 1] ?? '') && !(m === 'i' && w[i + 1] === 'made') && !(/^(can|lie|er|kan|kom|var)$/.test(w[i + 1]!) && w.length === i + 2))) return true
    if (w.length > 2 && w.some((m, i) => DOES.has(m) && w[i + 1] === 'du')) return true // "Nå er du syk"
    if (/^(the|this|that|a)$/.test(one) && more.some(m => HEAD.has(m) || LAND.has(m))) return true // "The world", "The old fox"
    if (/^(den|det|denne|dette)$/.test(one) && more.some(m => LAND_NO.has(m))) return true // "Den gamle reven"
    if (w.some(m => SMALL.has(m)) && w.some(m => HEAD.has(m)) && w.every(m => HEAD.has(m) || SMALL.has(m) || WHO.has(m) || LAND.has(m) || LAND_NO.has(m))) return true // "A voice in the wind", "Stemmen fra skogen"
    return w.length > 1 && w.some(m => HEAD.has(m)) && w.every(m => HEAD.has(m) || SMALL.has(m) || DOES.has(m) || WHO.has(m)) // "Own thought", "Before now a dream"
  })
}
/** The name of somebody outside. It can be nearly anything, but not what sounds like the world, his thoughts, his memory or himself. Then it is a voice without a name. */
export const visitorName = (s: string, his = '') => { const name = cut(cleanName(s), LONGEST_NAME).trim(); return notAPerson(name, his) ? '' : name }

/** The only double quotes are the ones around the words. Also two single ones together look like one. */
const QUOTES = /["“”„‟«»＂″‴〃״ʺ˝ˮ‶‷❝❞❠〝〞〟⹂\u{1F676}-\u{1F678}]|['’‘‚‛`´′‵＇]{2,}/gu
export const cleanWords = (s: string) => flat(s).replace(QUOTES, "'").replace(/'{2,}/g, "'")

export const saidLine = (s: { name: string; text: string }) => `${s.name || 'A voice'} said: "${s.text}"`
export const SPEAKS = /^[^":]{1,60} said: "/ // somebody else, also in a letter
export const saysLine = (s: { name: string; text: string }) => `${s.name || 'A voice'} says: "${s.text}"`
