/** How many he says, in his own words: "3 sticks", "the two sticks", "my last 2 berries", "a couple of vines", "fifteen reeds". */
const ONES = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const SOME: Record<string, number> = { a: 1, an: 1, another: 1, single: 1, half: 1, couple: 2, pair: 2, both: 2, few: 3, handful: 3, dozen: 12, hundred: 100 }
/** They stand before the number and say nothing about it. */
const BEFORE = /^((all|only|just|about|around|roughly|nearly|almost|exactly|maybe|the|these|those|my|your|our|his|of|first|last|other|remaining|next|up to|at (least|most)|(no|not) more than|more than|less than) )+/
/** A heap has no number. Only for stuff that is not counted like that itself, as a bunch of long grass is. */
const HEAPS = /^(an?|the|my|this|that|whole|big|large|small|little|good) ((whole|big|large|small|little|good) )*(pile|heap|stack|bundle|bunch|armful|load|lot)s? (of )?/

/** one, many: the words for this stuff, "bunch of long grass". 0 when he says no number. */
export function countIn(text: string, one = '', many = ''): number {
  const own = (word: string) => ` ${one} ${many} `.includes(` ${word} `) || (word === 'handful' && / of /.test(one)) // an armful of leaves is no three of them
  let t = text.toLowerCase().replace(/(\d)\s*[x×]\s/, '$1 ').replace(/(\d),(?=\d{3})/g, '$1').replace(/[^\p{L}\d./]+/gu, ' ').trim()
  const after = /^\p{L}+(?: \p{L}+){0,3} (?:x ?)?(\d+)$/u.exec(t) // "sticks (3)", "sticks x3"
  if (after) return Math.min(60, Number(after[1]))
  const heap = HEAPS.exec(t)
  if (heap && !own(heap[4]!) && !own(`${heap[4]}s`)) { t = t.slice(heap[0].length); if (!/^\d/.test(t) && !of(t.split(' ')[0]!)) return 0 }
  const [a = '', b = '', c = ''] = t.replace(BEFORE, '').split(' '), n = Number(a)
  if (a && Number.isFinite(n)) return n > 0 ? Math.min(60, Math.ceil(n)) : 0
  if (/^\d+\/\d+$/.test(a)) return 1
  if (a === 'half') return /^an?$/.test(b) ? (c === 'dozen' ? 6 : 1) : b === 'dozen' ? 6 : 0 // "half of the sticks" says no number
  if (/^an?$/.test(a) && Object.hasOwn(SOME, b) && !own(b)) return Math.min(60, b === 'half' && c === 'dozen' ? 6 : SOME[b]!)
  const ten = TENS.indexOf(a)
  return Math.min(60, ten > 1 ? ten * 10 + Math.max(0, of(b) < 10 ? of(b) : 0) : of(a) || (Object.hasOwn(SOME, a) && !own(a) ? SOME[a]! : 0))
}
const of = (word: string) => Math.max(0, ONES.indexOf(word))
