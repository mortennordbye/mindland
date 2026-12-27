/** Natural ways to say what the paws do, as a small model writes them: what he does, with what, on what, and what he wants. It is used by hands.test.ts. */
import type { FormName, Have } from '../src/shared/craft.ts'
import type { Try } from '../src/server/trying.ts'

/** The switches of his real life. */
export const HIS = 'drive,matter,laws,ground,needs,pace,hangs,learns,lore,swift,trails,sprout,sense,wise,pets,birch'
/** What stands beside him already. */
export type Stands = 'nothing' | 'sticks begun' | 'sticks' | 'cover begun' | 'one post' | 'posts' | 'beams' | 'roof' | 'walls'
/** gives: what must come of it, or a pattern of what he must be told when nothing can come of it. */
export type Said = Try & { has: Have; stands?: Stands; gives: FormName | 'fire' | RegExp }
/** With switches some words have another end that is as true. Each has its reason. */
export const ELSE: Record<string, RegExp> = {
  'a hole for a post': /^You dig\. The earth that you take out lies in a heap beside the hole\./, // with "ground" he gets the hole that he asks for
  'a warm coat': /^Nothing new comes of it, and they stay as they are\. There are no vines, rope or thread in it\.$/, // with "sense" his cloth stays whole
}
const say = (gives: Said['gives'], has: Have, action: string, things: string[], idea?: string, on?: string, stands?: Stands, where?: string): Said => ({ gives, has, action, things, ...(idea && { idea }), ...(on && { on }), ...(where && { where }), ...(stands && { stands }) })

const flints = { flint: 2 }, axe = { 'sharp stone': 1, stick: 1, vine: 1 }, spear = { 'sharp stone': 1, pole: 1, vine: 1 }, lean = { stick: 10, pole: 1 }
export const WAYS: Said[] = [
  // the pole at the top is there, and only sticks are missing
  say('frame', { pole: 1, vine: 1 }, 'tie', ['1 pole', '1 vine'], 'A pole bound fast across the top of the shelter\'s leaning sticks, so they stay together.', 'shelter', 'sticks begun', 'top'),
  say('frame', { pole: 1, reed: 6 }, 'tie', ['1 pole', '6 reeds'], undefined, 'shelter', 'sticks begun', 'front'),
  say('frame', { stick: 4 }, 'stack', ['4 sticks'], 'close the gaps in the row of leaning sticks', 'shelter', 'sticks begun'),
  // from the first lives that built a house: "left" is a side of the roof
  say('roof', { stick: 7, reed: 2, grass: 2 }, 'tie', ['7 sticks', '2 reeds', '2 bunches of long grass'], 'Left half of the roof: sticks laid on the beams and bound with reeds and grass', 'beams', 'beams', 'left'),
  say('roof', { pole: 3 }, 'lean', ['3 poles'], 'poles laid across the beams to carry the roof on the left half', 'beams on the posts', 'beams', 'left'),
  say('roof', { pole: 3, vine: 1 }, 'tie', ['3 poles', '1 vine'], 'finish the left half of the roof with poles tied across the beams', 'beams on the posts', 'beams', 'left'),
  say(/no beams lie from post to post/, { grass: 2 }, 'tie', ['2 bunches of long grass'], 'left half of the roof, tied across the beams', 'beams', 'posts', 'left'),
  // a sharp edge
  say('sharp stone', flints, 'hit', ['2 dark smooth stones'], 'a sharp edge'),
  say('sharp stone', { flint: 1, stone: 1 }, 'hit', ['1 dark smooth stone'], 'break off a sharp flake to cut with', 'stone'),
  say('sharp stone', { flint: 1, stone: 1 }, 'strike', ['1 dark smooth stone', '1 stone'], 'a piece with an edge'),
  say('sharp stone', flints, 'break', ['2 dark smooth stones'], 'a stone knife'),
  say('sharp stone', { flint: 1, stone: 1 }, 'hit', ['1 stone', '1 dark smooth stone'], 'see if the dark stone breaks'),
  say('sharp stone', { flint: 1, 'flat stone': 1 }, 'hit', ['1 dark smooth stone'], 'a thin sharp piece breaks off', '1 flat stone'),
  // an axe
  say('stone axe', axe, 'tie', ['1 sharp stone', '1 stick', '1 vine'], 'an axe'),
  say('stone axe', axe, 'bind', ['sharp stone', 'stick', 'vine'], 'a sharp edge on a handle'),
  say('stone axe', axe, 'attach', ['1 sharp stone', '1 vine'], 'a tool with a handle for cutting wood', '1 stick'),
  say('stone axe', axe, 'lash', ['1 sharp stone', '1 stick', '1 vine'], 'something to cut branches from a tree'),
  say('stone axe', axe, 'tie', ['1 vine', '1 sharp stone'], 'the sharp stone held tight on the end of the stick', 'the stick'),
  say('stone axe', { 'sharp stone': 1, stick: 1, grass: 3 }, 'tie', ['1 sharp stone', '1 stick', '3 bunches of long grass'], 'a hand axe bound with grass'),
  say('stone axe', axe, 'weave', ['1 sharp stone', '1 stick', '1 vine'], 'wrap the vine round the stone and the stick to make an axe'),
  say('stone axe', { 'sharp stone': 1, stick: 5, vine: 3 }, 'tie', ['sharp stone', 'stick', 'vine'], 'a cutting tool to take poles from a tree'),
  say('stone axe', axe, 'press', ['1 sharp stone', '1 stick', '1 vine'], 'fix the sharp stone to the stick with the vine'),
  // a spear
  say('spear', spear, 'tie', ['1 sharp stone', '1 pole', '1 vine'], 'a spear for fish'),
  say('spear', spear, 'fasten', ['1 sharp stone', '1 pole', '1 vine'], 'a long pole with a sharp point'),
  // a digging stick
  say('digging stick', { 'sharp stone': 1, stick: 1 }, 'cut', ['1 sharp stone', '1 stick'], 'a digging stick'),
  say('digging stick', { 'sharp stone': 1, stick: 1 }, 'sharpen', ['1 stick'], 'a point for digging', 'sharp stone'),
  say('digging stick', { 'sharp stone': 1, stick: 1 }, 'cut', ['1 stick'], 'a pointed end that opens the earth'),
  say('digging stick', { 'sharp stone': 1, stick: 1 }, 'carve', ['1 stick', '1 sharp stone'], 'a pointed stick to dig holes for posts'),
  say('digging stick', { 'sharp stone': 1, stick: 1 }, 'cut', ['1 stick'], 'a tool to dig holes in the ground'),
  // a basket and a rope
  say('basket', { vine: 8 }, 'weave', ['8 vines'], 'something to carry things in'),
  say('basket', { reed: 8 }, 'braid', ['8 reeds'], 'a basket'),
  say('rope', { grass: 3 }, 'twist', ['3 bunches of long grass'], 'a strong cord'),
  // sticks that lean
  say('frame', lean, 'lean', ['10 sticks', '1 pole'], 'a shelter'),
  say('frame', lean, 'prop', ['10 sticks'], 'a row of sticks against the pole', '1 pole'),
  say('frame', lean, 'build', ['10 sticks', '1 pole'], 'a small shelter to sleep under'),
  say('frame', lean, 'lean', ['1 pole', '10 sticks'], 'a frame that carries a roof of reeds'),
  say('frame', { ...lean, vine: 2 }, 'tie', ['10 sticks', '1 pole', '2 vines'], 'a frame for a roof over my head'),
  say('frame', lean, 'lean', ['10 sticks', '1 pole'], 'a lean-to'),
  say('frame', lean, 'spread', ['10 sticks', '1 pole'], 'sticks leaning side by side on one long pole'),
  // a cover on them
  say('cover', { reed: 12 }, 'spread', ['12 reeds'], 'a roof', 'the leaning sticks', 'sticks'),
  say('cover', { fern: 12 }, 'cover', ['12 ferns'], 'keep the rain out', 'shelter', 'sticks'),
  say('cover', { reed: 12 }, 'thatch', ['reeds'], 'a thick thatch', 'shelter', 'sticks'),
  say('cover', { grass: 12 }, 'stack', ['12 bunches of long grass'], 'thatch', 'row of leaning sticks', 'sticks'),
  say('cover', { bark: 12 }, 'place', ['12 pieces of bark'], 'bark over the sticks so the rain runs off', 'shelter', 'sticks'),
  say('cover', { fern: 12, vine: 2 }, 'tie', ['12 ferns', '2 vines'], 'a closed roof on the leaning sticks', 'shelter', 'sticks'),
  say('cover', { reed: 6 }, 'lay', ['6 reeds'], 'close the open places', 'cover on the sticks', 'cover begun'),
  say('cover', { reed: 12 }, 'spread', ['12 reeds'], undefined, 'the shelter', 'sticks'),
  // a house
  say('post', { pole: 1, 'digging stick': 1 }, 'dig', ['1 pole', '1 digging stick'], 'the first post of a house'),
  say('post', { pole: 1 }, 'dig', ['1 pole'], 'a hole with the pole standing in it, for a house'),
  say('post', { pole: 1, 'digging stick': 1 }, 'dig', ['digging stick'], 'a hole for a post', undefined, undefined),
  say('post', { log: 1 }, 'plant', ['1 log'], 'a post that stands in the earth'),
  say('post', { pole: 1 }, 'set', ['1 pole'], 'a corner post', 'hole in the ground', 'one post', 'front right'),
  say('post', { pole: 1 }, 'press', ['1 pole'], 'push the pole into the earth as a corner of my house', undefined, 'one post'),
  say('beams', { pole: 4, vine: 4 }, 'tie', ['4 poles', '4 vines'], 'beams across the posts', 'posts', 'posts'),
  say('beams', { pole: 4, vine: 4 }, 'bind', ['4 poles', '4 vines'], 'poles from post to post that carry a roof', 'the posts', 'posts'),
  say('beams', { log: 4, vine: 4 }, 'lay', ['4 logs', '4 vines'], 'logs laid over the tops of the posts', undefined, 'posts'),
  say('beams', { pole: 4, vine: 4 }, 'attach', ['4 poles', '4 vines'], undefined, 'posts', 'posts'),
  say('roof', { pole: 4, bark: 12 }, 'spread', ['4 poles', '12 pieces of bark'], 'the roof of the house', 'the beams', 'beams'),
  say('roof', { stick: 8, reed: 12 }, 'cover', ['8 sticks', '12 reeds'], 'keep the rain out of my house', 'beams', 'beams'),
  say('roof', { pole: 4, reed: 12 }, 'thatch', ['4 poles', '12 reeds'], undefined, 'the beams', 'beams'),
  say('roof', { stick: 8, reed: 12 }, 'lay', ['8 sticks', '12 reeds'], 'sticks and reeds over the beams', undefined, 'beams', 'left'),
  say('wall', { stick: 14, clay: 5 }, 'weave', ['14 sticks', '5 lumps of clay'], 'a wall between the posts against the wind', 'posts', 'beams', 'back'),
  say('wall', { log: 5 }, 'pile', ['5 logs'], 'close the back side of the house', undefined, 'beams', 'back'),
  say('floor', { board: 8 }, 'lay', ['8 boards'], 'a dry floor in the house', 'the ground between the posts', 'roof'),
  say('door', { bark: 3, vine: 2 }, 'fix', ['3 pieces of bark', '2 vines'], 'something that closes the opening of the house', 'the opening', 'walls'),
  // a fire
  say('fire', { flint: 1, stone: 1, shavings: 3, stick: 5 }, 'strike', ['1 dark smooth stone', '1 stone', '3 handfuls of wood shavings', '5 sticks'], 'a spark that catches'),
  say('fire', { stick: 5, shavings: 3 }, 'light', ['5 sticks', '3 handfuls of wood shavings'], 'a warm fire'),
  // what cannot work must say truly why
  say(/long and stiff|pole/, { stick: 10 }, 'lean', ['10 sticks'], 'a shelter'),
  say(/slide|fall/, { reed: 12 }, 'spread', ['12 reeds'], 'a roof over my bed'),
  say(/sticks|poles/, { vine: 3 }, 'tie', ['3 vines'], 'a roof of leaning poles tied together with vines', 'shelter', 'sticks'),
  say(/slide down, and the shelter is as before/, { stone: 3 }, 'press', ['3 stones'], 'stones that hold the cover down so the wind cannot lift it', 'cover on the sticks', 'cover begun'),
  say('cover', { stick: 5, grass: 3 }, 'tie', ['5 sticks', '3 bunches of long grass'], 'sticks tied over the thin places to hold the roof down', 'shelter roof', 'cover begun'),
  // the same, only with the acts that his paws know, and with looser words
  say('stone axe', axe, 'tie', ['1 sharp stone', '1 stick', '1 vine'], 'a hatchet'),
  say('stone axe', axe, 'tie', ['1 sharp stone', '1 stick', '1 vine'], 'something sharp to chop wood with'),
  say('stone axe', axe, 'tie', ['1 sharp stone', '1 stick', '1 vine']),
  say('spear', spear, 'tie', ['1 sharp stone', '1 pole', '1 vine'], 'something to catch fish with from the bank'),
  say('basket', { vine: 8 }, 'weave', ['8 vines'], 'a bag for my back'),
  say('board', { 'stone axe': 1, log: 1 }, 'cut', ['1 log'], 'flat boards for a floor'),
  say('frame', lean, 'lean', ['10 sticks', '1 pole'], 'a small hut'),
  say('frame', lean, 'lean', ['1 pole', '10 sticks'], 'a little house of sticks to sleep in'),
  say('frame', lean, 'lean', ['10 sticks', '1 pole'], 'a wall against the wind'),
  say('frame', lean, 'stack', ['10 sticks', '1 pole'], 'a windbreak, sticks against the pole'),
  say('frame', { ...lean, fern: 12 }, 'lean', ['10 sticks', '1 pole', '12 ferns'], 'a dry shelter with a roof of ferns'),
  say('cover', { fern: 12 }, 'stack', ['12 ferns'], 'a warm roof', 'shelter', 'sticks'),
  say('cover', { reed: 12 }, 'weave', ['12 reeds'], 'reeds woven close so no rain comes through', 'leaning sticks', 'sticks'),
  say('cover', { bark: 12 }, 'spread', ['12 pieces of bark'], 'bark on top, one over the other', 'sticks', 'sticks'),
  say('post', { pole: 1, 'digging stick': 1 }, 'dig', ['1 digging stick', '1 pole'], 'a deep hole, and the pole stands in it'),
  say('post', { pole: 1 }, 'dig', ['1 pole'], 'the pole standing upright', 'corner', 'one post'),
  say('beams', { pole: 4, vine: 4 }, 'tie', ['4 poles', '4 vines'], 'a frame that can carry a roof', 'posts', 'posts'),
  say('beams', { pole: 4, rope: 4 }, 'stack', ['4 poles', '4 ropes'], 'poles across the top', 'the posts', 'posts'),
  say('roof', { pole: 4, fern: 12 }, 'stack', ['4 poles', '12 ferns'], 'cover over my head', 'beams', 'beams'),
  say('roof', { stick: 8, grass: 12 }, 'spread', ['8 sticks', '12 bunches of long grass'], 'thatch', 'the beams', 'beams'),
  say('wall', { stick: 14 }, 'weave', ['14 sticks'], 'fill the open space between two posts', 'posts', 'beams'),
  say('wall', { stone: 14 }, 'stack', ['14 stones'], 'a wall of stones', undefined, 'beams', 'back'),
  say('door', { bark: 3, vine: 2 }, 'hang', ['3 pieces of bark', '2 vines'], 'a door that keeps the wind out', 'house', 'walls'),
  say('fire', { flint: 1, stone: 1, grass: 3, stick: 5 }, 'hit', ['1 dark smooth stone', '3 bunches of long grass', '5 sticks'], 'fire'),
  say('fire', { stick: 6, shavings: 3 }, 'rub', ['6 sticks', '3 handfuls of wood shavings'], 'heat until it smokes and burns'),
  // against the cold
  say('thread', { bark: 5 }, 'weave', ['5 pieces of bark'], 'twist the fibres into thread'),
  say('thread', { grass: 5 }, 'rub', ['5 bunches of long grass'], 'yarn'),
  say('rope', { grass: 4 }, 'weave', ['4 bunches of long grass'], 'a strong rope'),
  say('cloth', { thread: 4 }, 'weave', ['4 balls of thread'], 'a piece of cloth'),
  say('cloth', { thread: 5 }, 'weave', ['thread']),
  say(/too thick for that\. There are no balls of thread/, { grass: 6 }, 'weave', ['6 bunches of long grass'], 'cloth'),
  say('woven blanket', { grass: 10 }, 'weave', ['10 bunches of long grass'], 'a blanket to lie over me at night'),
  say('woven blanket', { reed: 9 }, 'weave', ['9 reeds'], 'something warm to sleep under'),
  say('woven blanket', { grass: 10 }, 'weave', ['10 bunches of long grass'], 'a thick mat to put over me while I sleep', 'mat of reeds'),
  say('bed of leaves', { reed: 9 }, 'weave', ['9 reeds'], 'a mat to sleep on'),
  say('bed of leaves', { reed: 9 }, 'weave', ['9 reeds'], 'a rug for the floor'),
  say('cloth blanket', { cloth: 3, thread: 1 }, 'tie', ['3 pieces of cloth', '1 ball of thread'], 'sew the pieces into a warm blanket'),
  say('cloth cloak', { cloth: 2, vine: 1 }, 'tie', ['2 pieces of cloth', '1 vine'], 'a cloak to wear'),
  say(/slide apart\. There are no vines, rope or thread/, { cloth: 2 }, 'tie', ['2 pieces of cloth'], 'a warm coat'),
  say('woven cloak', { reed: 9 }, 'weave', ['9 reeds'], 'a rain cape for my shoulders'),
  say('woven cloak', { reed: 9 }, 'tie', ['9 reeds'], 'something to wear against the rain'),
  say('pillow', { cloth: 1, leaves: 4 }, 'tie', ['1 piece of cloth', '4 armfuls of leaves'], 'a soft pillow for my head'),
  say(/no cloth round them/, { leaves: 4 }, 'press', ['4 armfuls of leaves'], 'a pillow'),
  // what he really tried in his test lives, and what he must be told
  say(/where it is open\. It takes reeds, long grass, ferns or bark\.$/, { stick: 10 }, 'weave', ['10 sticks'], 'a roof of sticks woven into the leaves, closing the gaps so no wind, rain or sky comes through', 'shelter roof', 'cover begun'),
  say(/stand as before/, { pole: 2 }, 'dig', ['2 poles'], 'the feet of the leaning sticks pushed deeper into the soil, so they stand firm', 'ground at the feet of the leaning sticks', 'cover begun'),
  say(/nothing at the two ends.*Not every corner has a post/, { stick: 5, grass: 1 }, 'tie', ['5 sticks', '1 bunch of long grass'], 'sticks tied to the post so they stand', 'post', 'one post'),
  say(/no long, strong pole or log in it/, { stick: 3, leaves: 1 }, 'lean', ['3 sticks', '1 armful of leaves'], 'a small dry shelter against the logs, for sleeping tonight'),
  say(/no long, strong pole or log in it/, { stick: 3, resin: 2 }, 'tie', ['3 sticks', '2 lumps of resin'], 'a tripod frame of sticks bound with resin for a shelter'),
  say(/Most of it is missing: long grass or reeds/, { reed: 2 }, 'weave', ['2 reeds'], 'a small woven reed wrap to keep the cold off my back', 'mat of reeds'),
  say(/Most of it is missing: reeds, long grass, ferns or bark/, { reed: 1, vine: 3 }, 'tie', ['1 reed', '3 vines'], 'a roof of reed and vines over the leaning sticks, dry and tight', 'shelter', 'sticks'),
]
