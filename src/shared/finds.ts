import { isOld, textOfOld } from './olden.ts'
/** Things that arrive in the garden, one at a time. The words must be true for the shape in src/web/things.ts. */
export type Find = { id: string; name: string; where: 'pool' | 'garden'; text: string }
export const FINDS: Find[] = [
  { id: 'shell', name: 'white shell', where: 'pool', text: 'A flat white shell with fine ribs, like a small fan. Its inside is smooth.' },
  { id: 'snail', name: 'spiral shell', where: 'garden', text: 'An empty snail shell. A brown line goes round and round to the middle.' },
  { id: 'bottle', name: 'blue bottle', where: 'pool', text: 'A small bottle of blue glass with a cork. There is nothing in it but air.' },
  { id: 'message', name: 'green bottle', where: 'pool', text: 'A green bottle with a roll of paper inside. The water has washed the words away. Only one is left: "soon".' },
  { id: 'redfeather', name: 'red feather', where: 'garden', text: 'A long red feather with a white quill. It weighs almost nothing.' },
  { id: 'goldfeather', name: 'golden feather', where: 'garden', text: 'A feather in the yellow of ripe corn. No bird here has such a colour.' },
  { id: 'key', name: 'iron key', where: 'garden', text: 'A heavy iron key with two teeth and a ring at the end. It fits no door here.' },
  { id: 'goldkey', name: 'tiny golden key', where: 'garden', text: 'A key as small as a claw, yellow and shiny. It is for something very small.' },
  { id: 'blueglass', name: 'piece of blue glass', where: 'pool', text: 'A piece of blue glass. The water has made its edges round and its skin dull.' },
  { id: 'redglass', name: 'piece of red glass', where: 'pool', text: 'A piece of red glass with soft edges. The world is red behind it.' },
  { id: 'bell', name: 'small bell', where: 'garden', text: 'A small brass bell with a loop on top. It rings with a thin, clear sound.' },
  { id: 'button', name: 'brass button', where: 'garden', text: 'A round brass button with four holes. A bit of thread is still in it.' },
  { id: 'coin', name: 'old coin', where: 'pool', text: 'A brown coin, worn smooth. You can feel a face on it, but not see whose.' },
  { id: 'cup', name: 'clay cup', where: 'garden', text: 'A small cup of red clay with a white stripe and a chip in the rim.' },
  { id: 'thimble', name: 'thimble', where: 'garden', text: 'A silver thimble full of tiny dents. It fits on one finger.' },
  { id: 'spool', name: 'spool of red thread', where: 'garden', text: 'A wooden spool with red thread. There is a lot of thread on it.' },
  { id: 'compass', name: 'compass', where: 'garden', text: 'A round brass compass. The red end of its needle always turns the same way.' },
  { id: 'watch', name: 'pocket watch', where: 'garden', text: 'A pocket watch with a white face. It stands still at ten past ten.' },
  { id: 'driftwood', name: 'piece of driftwood', where: 'pool', text: 'A grey branch, washed smooth and light. It looks a little like a deer.' },
  { id: 'holestone', name: 'stone with a hole', where: 'pool', text: 'A pale stone with a hole right through it. You can look through the hole.' },
  { id: 'crystal', name: 'purple crystal', where: 'garden', text: 'A group of purple crystals with sharp points on a grey stone.' },
  { id: 'amber', name: 'piece of amber', where: 'pool', text: 'A lump of amber, yellow like honey and warm to touch. A small fly is inside.' },
  { id: 'horse', name: 'wooden horse', where: 'garden', text: 'A small horse cut from wood, with a red saddle. One ear is missing.' },
  { id: 'boat', name: 'paper boat', where: 'pool', text: 'A boat folded from white paper. It is dry inside.' },
  { id: 'tin', name: 'tin box', where: 'garden', text: 'A flat tin box, blue with a yellow star on the lid. It smells of tea.' },
  { id: 'egg', name: 'blue eggshell', where: 'garden', text: 'Half an eggshell, pale blue with small brown spots. The bird has left it.' },
  { id: 'ring', name: 'silver ring', where: 'pool', text: 'A thin silver ring with a green stone. It is too small for your paw.' },
  { id: 'lens', name: 'magnifying glass', where: 'garden', text: 'A round glass with a wooden handle. A blade of grass looks huge behind it.' },
  { id: 'whistle', name: 'wooden whistle', where: 'garden', text: 'A short whistle of pale wood with two holes. It makes a high, soft note.' },
  { id: 'horseshoe', name: 'horseshoe', where: 'garden', text: 'A rusty horseshoe with seven holes for nails. It is heavy.' },
  { id: 'top', name: 'spinning top', where: 'garden', text: 'A wooden top with a red, a white and a green stripe. It dances on its point.' },
  { id: 'star', name: 'starfish', where: 'pool', text: 'A dry orange starfish with five rough arms.' },
]
const START: Record<string, string> = {
  cap: 'A red metal cap from a bottle, with a wavy edge.', spoon: 'A tin spoon. Your face is upside down in it.', stone: 'A smooth grey stone. It lies well in your paw.',
  feather: 'A blue feather with a white quill.', marble: 'A glass marble, green like water, with an orange twist inside.', cone: 'A brown pine cone. It is open and dry.',
}
// Later ones look like the first ones, but somebody has tied a thread round them. So each is another thing, and there are enough for a whole life.
export const THREADS = { red: 0xb52b2b, blue: 0x2f5fa8, green: 0x3f7d3a, yellow: 0xe0b030, white: 0xf4f0e6, black: 0x26221f, brown: 0x7a5638, grey: 0x8c8a86, orange: 0xdd7a2c, purple: 0x7d4f94 }
const COLOURS = Object.keys(THREADS) as (keyof typeof THREADS)[], KNOTS = ['one knot', 'two knots', 'three knots']
export const LATE = FINDS.length * COLOURS.length * KNOTS.length
/** A pine cone that fell from a tree is closed, with its seeds in it: a zero stands before its number, and goes when it opens. The first one, and all from before 26 December 2026, were open from the beginning. */
export const isCone = (id: string) => /^cone\d*$/.test(id), isClosed = (id: string) => /^cone0\d+$/.test(id), isOpen = (id: string) => isCone(id) && !isClosed(id), opened = (id: string) => id.replace(/^cone0/, 'cone')
export function lateFind(n: number): Find {
  const f = FINDS[n % FINDS.length]!, rest = Math.floor(n / FINDS.length), colour = COLOURS[rest % COLOURS.length]!, knots = KNOTS[Math.floor(rest / COLOURS.length) % KNOTS.length]!
  return { ...f, id: `${f.id}~${n}`, name: `${f.name} with ${/^[aeiou]/.test(colour) ? 'an' : 'a'} ${colour} thread`, text: `${f.text} ${/^[aeiou]/.test(colour) ? 'An' : 'A'} ${colour} thread is tied round it, with ${knots}.` }
}
/** The shape of a find and the colour of its thread. */
const PUT: Record<string, string> = { gift: 'gift', branch: 'branch', bits: 'bits', note: 'message' } // what the hand of the owner puts there
export const looksLike = (id: string): { id: string; thread?: number } => { const put = PUT[/^([a-z]+)\d+$/.exec(id)?.[1] ?? '']; if (put) return { id: put }; const [base, n] = id.split('~'); return n === undefined ? { id } : { id: base!, thread: THREADS[COLOURS[Math.floor(Number(n) / FINDS.length) % COLOURS.length]!] } }
export const textOf = (id: string) => (isOld(id) ? textOfOld(id) : undefined) ?? (id.includes('~') ? lateFind(Number(id.split('~')[1])).text : undefined) ?? FINDS.find(f => f.id === id)?.text ?? (isClosed(id) ? 'A brown pine cone. Its scales are closed and hard.' : undefined) ?? START[id.replace(/^cone\d+$/, 'cone')] ?? (id.startsWith('pie.') ? 'A long feather, white in the middle and black at the tip. In the light the black shines green and blue.' : undefined) ?? (id.startsWith('fruit') ? 'A ripe red fruit with a small crown.' : '')
export const isFruit = (id: string) => id.startsWith('fruit')
export const isLetter = (id: string) => id.startsWith('letter')
