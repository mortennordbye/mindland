/** How many he says, in his own words: "3 sticks", "the two sticks", "my last 2 berries", "a couple of vines", "fifteen reeds". */
const ONES = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const SOME: Record<string, number> = { a: 1, an: 1, another: 1, single: 1, half: 1, couple: 2, pair: 2, few: 3, handful: 3, dozen: 12, hundred: 100 }
/** They stand before the number and say nothing about it. */
const BEFORE = /^((all|only|just|about|around|roughly|nearly|almost|exactly|maybe|the|these|those|my|your|our|his|of|first|last|other|remaining|next|up to|at (least|most)|(no|not) more than|more than|less than) )+/
/** A heap has no number. Only for stuff that is not counted like that itself, as a bunch of long grass is. */
const HEAPS = /^(?:(?:an?|the|my|this|that|whole|big|large|small|little|good) )*(pile|heap|stack|bundle|bunch|armful|load|lot)s? (of )?/

/** "Both arms full of sticks" and "the three foot long stick": the number is not of the sticks. */
const OTHERS = /^(arms?|paws?|hands?|armfuls?|pawfuls?|handfuls?|piles?|heaps?|bundles?|stacks?|loads?|foot|feet|met(er|re)s?|steps?|inch(es)?|days?|hours?)$/

/** one, many: the words for this stuff, "bunch of long grass". 0 when he says no number. */
export function countIn(text: string, one = '', many = ''): number {
  const own = (word: string) => ` ${one} ${many} `.includes(` ${word} `) || (word === 'handful' && / of /.test(one)) // an armful of leaves is no three of them
  let t = text.toLowerCase().replace(/(\d)\s*[x×]\s/, '$1 ').replace(/(\d),(?=\d{3})/g, '$1').replace(/(\p{L}+)-(\p{L}+)/gu, (both, a: string, b: string) => (TENS.includes(a) && of(b) ? both : a + b)).replace(/[^\p{L}\d./]+/gu, ' ').trim()
  const after = /^\p{L}+(?: \p{L}+){0,3} (?:x ?)?(\d+)$/u.exec(t) // "sticks (3)", "sticks x3"
  if (after) return Math.min(60, Number(after[1]))
  const heap = HEAPS.exec(t)
  if (heap && !own(heap[1]!) && !own(`${heap[1]}s`)) { t = t.slice(heap[0].length); if (!/^\d/.test(t) && !of(t.split(' ')[0]!)) return 0 }
  const said = t.replace(BEFORE, '').replace(/^an? (?:whole|good|last|further) (?=(?:few|dozen|couple|pair|hundred)\b)/, 'a '), [a = '', b = '', c = ''] = said.split(' ')
  if (/^(an?|another)$/.test(a) && (/^\d/.test(b) || of(b) || TENS.indexOf(b) > 1)) return OTHERS.test(c) && !own(c) ? 1 : countIn(said.slice(a.length + 1), one, many) // "another two sticks", and "a three foot long stick" is one
  const n = Number(a), ten = TENS.indexOf(a), number = a && Number.isFinite(n) ? n : ten > 1 ? ten * 10 + (of(b) < 10 ? of(b) : 0) : of(a) || (a === 'both' ? 2 : 0)
  if (number > 0) return OTHERS.test(b) && !own(b) ? 0 : Math.min(60, Math.ceil(number) * (b === 'hundred' ? 100 : b === 'dozen' ? 12 : 1))
  if (/^\d+\/\d+$/.test(a)) return 1
  if (a === 'half') return /^an?$/.test(b) ? (c === 'dozen' ? 6 : 1) : b === 'dozen' ? 6 : 0 // "half of the sticks" says no number
  if (/^an?$/.test(a) && Object.hasOwn(SOME, b) && !own(b)) return Math.min(60, b === 'half' && c === 'dozen' ? 6 : SOME[b]!)
  return Object.hasOwn(SOME, a) && !own(a) ? Math.min(60, SOME[a]!) : 0
}
const of = (word: string) => Math.max(0, ONES.indexOf(word))
