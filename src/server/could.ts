import { fill, form, goodness, list, plainOf, share, spark, stuff, type FormName, type Have } from '../shared/craft.ts'
import { grows } from '../shared/grow.ts'
import type { Way } from '../shared/state.ts'

/** What is true round him now, for the question if something could come of it. dry: 0 to 1, the driest fine stuff. shelterAt, houseAt: there is room for a new one. tree: a whole tree that can come down is within his reach. rawRoots: it is evening, he can make a fire, and he knows roots, but none from a fire. low: only with "home": his shelter is whole, he cannot stand up in it, and no house has a post at each corner. */
export type Round = { frame: boolean; cover: boolean; posts: number; beams: boolean; roof: boolean; front: boolean; shelterAt: () => boolean; houseAt: () => boolean; bedAt: () => boolean; water: boolean; fire: boolean; light: boolean; rain: number; wind: number; dry: number; skill: number; tree: () => boolean; rawRoots?: boolean; low?: () => boolean }
export type Key = Way['key'] | 'tree' | `cooked ${string}` | `dried ${string}` // with "sense" each food counts for itself: who has dried herbs knows nothing of fish yet

const big = (t: string) => t[0]!.toUpperCase() + t.slice(1)
const of = (have: Have) => list(Object.entries(have).map(([k, n]) => `the ${n === 1 && !/ of /.test(stuff(k).one) ? stuff(k).one : plainOf(k)}`))
const many = (have: Have) => { const all = Object.entries(have); return all.length > 1 || (/[^s]s$/.test(of(have)) && !/grass$/.test(of(have))) }
const only = (have: Have, f: (k: string) => unknown): Have => Object.fromEntries(Object.entries(have).filter(([k]) => f(k))), without = (have: Have, what: string) => only(have, k => k !== what)
type Look = { when?: (r: Round, have: Have) => unknown; part?: number; says: (used: Have, tool: string, have: Have) => string }
/** What four of them carry. Only with "home". A roof of a house is so high that he stands under it, see HIGH in made.ts. */
export const fourPosts = (have: Have): string => `Four ${stuff(Object.keys(have)[0]!).many} like yours, upright in the earth, would carry beams and a roof, high enough to stand under.`
/** What it looks like before he has made it: which things, and what it would be. The first one that he has never made comes first. No name of the thing, and nothing that he shall do. */
const LOOKS: [FormName, Look][] = [
  ['sharp stone', { when: (_, have) => have.flint, says: (_, __, have) => `${have.flint! > 1 ? 'The dark smooth stones' : `The dark smooth stone and the ${have.stone ? 'stone' : 'flat stone'}`} are hard. Where one hits the other, a thin piece could break off, and it would have a sharp edge.` }],
  ['stone axe', { says: u => `${big(of(u))} could hold together. It would have an edge on a handle.` }],
  ['digging stick', { when: (_, have) => have['sharp stone'] || have['stone axe'], says: (u, tool) => `The ${tool} could take the end of ${of(u)} down to a point. It would go deep into the earth.` }],
  ['frame', { part: 0.5, when: r => !r.frame && !r.posts && r.shelterAt(), says: u => `${big(of(Object.keys(u).length > 1 ? without(u, u.log ? 'log' : 'pole') : u))} could lean side by side on ${Object.keys(u).length > 1 ? `the ${u.log ? 'log' : 'pole'}` : 'one of them'}, if that one lies at the top. It would be the beginning of something to lie under.` }],
  ['cover', { part: 0.5, when: r => r.frame && !r.cover, says: u => `${big(of(u))} could lie on the leaning sticks, one layer over the other. Much of the rain would run off.` }],
  ['basket', { says: u => `${big(of(u))} ${many(u) ? 'bend and do' : 'bends and does'} not break. Woven round and round, ${many(u) ? 'they' : 'it'} would hold more than your paws.` }],
  ['spear', { says: u => `${big(of(u))} could hold together. It would have a sharp point far away from your paw.` }],
  ['beams', { part: 0.5, when: r => r.posts === 4 && !r.beams, says: u => `${big(of(only(u, k => (stuff(k).long ?? 0) >= 0.9)))} could reach across from post to post, and ${of(only(u, k => stuff(k).bend))} could hold them there. A roof would have something to lie on.` }],
  ['roof', { part: 0.5, when: r => r.beams && !r.roof, says: u => `${big(of(u))} could lie on the beams. The rain would run off, and not fall on you.` }],
  ['wall', { part: 0.5, when: r => r.posts === 4, says: u => `${big(of(u))} could stand between the posts. Less of the wind would come in.` }],
  ['door', { when: r => r.front, says: u => `${big(of(u))} could hang in the opening of the front wall. It would swing, and close.` }],
  ['floor', { part: 0.5, when: r => r.posts === 4 && r.beams, says: u => `${big(of(u))} could lie side by side between the posts. Your feet would not stand on the wet ground.` }],
  ['bed of leaves', { when: r => r.bedAt(), says: u => `${big(of(u))} ${many(u) ? 'are' : 'is'} soft. In a thick layer ${many(u) ? 'they' : 'it'} would keep the cold of the ground away from you.` }],
  ['woven blanket', { when: (r, have) => r.bedAt() && !have['cloth blanket'], says: u => `${big(of(u))} ${many(u) ? 'are' : 'is'} long and easy to bend. Woven wide and flat, ${many(u) ? 'they' : 'it'} could lie over you while you sleep, and less of the cold would come to you.` }],
  ['woven cloak', { when: (r, have) => (r.rain > 0.1 || r.wind > 0.4) && !have['cloth cloak'], says: u => `${big(of(u))} could hang down in rows from a string, one row over the other. The rain would run off it, and not into your fur.` }],
  ['cloth blanket', { says: u => `${big(of(u))} could become one large, soft piece. You could lie under it.` }],
  ['cloth cloak', { says: u => `${big(of(u))} could hang from your shoulders. Your back would be warm while you walk.` }],
  ['cloth', { says: u => `${big(of(u))} could go over and under, close and even. It would be soft, and lie in folds.` }],
  ['thread', { says: u => `Thin strands come off ${of(u)}. Turned round each other, they could become one long, even line.` }],
  ['rope', { says: u => `${big(of(u))} could turn round and round and hold like one strong line.` }],
  ['board', { when: (_, have) => have['stone axe'], says: (u, tool) => `${big(of(u))} could open along its length under the ${tool}. Flat pieces would fall off.` }],
  ['fish trap', { when: r => r.water, says: u => `${big(of(u))} could become a cage with a narrow mouth. In this water a fish could swim into it.` }],
  ['soft pot', { says: u => `${big(of(u))} ${many(u) ? 'keep' : 'keeps'} each form that your paws press into it. It could be round and hollow.` }],
  ['post', { when: r => (r.low ? r.low() : !r.posts && r.cover && r.houseAt()), says: u => grows('home') ? fourPosts(u) : `${big(of(u))} could stand upright in a hole in the earth. It would not move, and it would carry something.` }],
]

/** A fire, and food over it or in the air, are no forms. */
function others(have: Have, r: Round): [Key, string][] {
  const out: [Key, string][] = [], here = (f: (k: string) => unknown) => Object.keys(have).filter(f), fine = here(k => (stuff(k).tinder ?? 0) >= 0.5 && !stuff(k).long)[0], wood = here(k => stuff(k).long && stuff(k).stiff && stuff(k).stiff! > 0.5 && !stuff(k).flat).find(k => have[k]! > 1), stones = Object.fromEntries(here(k => stuff(k).hard && !stuff(k).tool).map(k => [k, have[k]!]))
  if (!r.fire && fine && wood) {
    const hit = have.flint && Object.values(stones).reduce((a, n) => a + n, 0) > 1, use = { [fine]: 1, [wood]: 2, ...(hit && stones) }
    if (spark(use, hit ? 'hit' : 'rub', r.dry, r.skill, r.rain, r.wind).luck > 0.1) out.push(['fire', `${hit ? `A spark could jump off where the dark smooth stone hits another, and the dry ${plainOf(fine)} could catch it.` : `The ${plainOf(wood)} would get hot where they rub on each other, and the dry ${plainOf(fine)} could catch it.`} With the ${plainOf(wood)} it would burn for some time.${grows('sense') ? `${r.light ? '' : ' It would be light and warm round you.'}${have.fish ? ' Raw fish can make a belly ill, and fish from a fire does not.' : ''}` : ''}`])
  }
  const raw = ['roots', 'fish'].find(k => have[k]), dries = ['berries', 'fruit', 'mushrooms', 'fish'].find(k => have[k])
  if (grows('sense')) out.push(...foods(have, r)); else {
  if (r.fire && raw) out.push(['cooked', `The ${plainOf(raw)} could get soft over the fire.`])
  if (dries && r.light && r.rain <= 0.05) out.push(['dried', `The water could go out of the ${plainOf(dries)} in the sun and the wind. What is dry keeps for long.`])
  }
  if (have['stone axe'] && r.tree()) out.push(['tree', 'The stone axe could go all the way through the trunk of this tree, in some hours. The whole tree would come down.'])
  return out
}

/** It comes in the evening, also when no fire burns and he holds no root. */
const NEVER_COOKED = 'You have known roots as food for days, and you have never eaten one from the fire. A root could get soft there.'
/** With "sense": the same for each food that he has. Fish comes first, because it is bad the soonest. */
function foods(have: Have, r: Round): [Key, string][] {
  const the = (k: string) => plainOf(k).replace(/^(handfuls|bunches) of /, ''), air = r.light && r.rain <= 0.05
  return [
    ...(r.rawRoots && !(r.fire && have.roots) ? [['cooked roots', NEVER_COOKED] as [Key, string]] : []),
    ...(r.fire ? ['fish', 'roots'].filter(k => have[k]).map((k): [Key, string] => [`cooked ${k}`, k === 'fish' ? 'The skin of the fish could get brown over the fire. Raw fish can make a belly ill, and fish from the fire does not.' : `The ${the(k)} could get soft over the fire.`]) : []),
    ...(air ? ['fish', 'mushrooms', 'berries', 'fruit', 'herbs'].filter(k => have[k]).map((k): [Key, string] => [`dried ${k}`, `The water could go out of the ${the(k)} in the sun and the wind. What is dry keeps for long.`]) : []),
  ]
}

/** What could come of the things that he has here, with his tools, and that he has never made. Each one is really possible now. */
export function could(have: Have, r: Round, made: (key: Key) => boolean): { key: Key; says: string }[] {
  const out: { key: Key; says: string }[] = []
  for (const [what, o] of LOOKS) {
    if (made(what) || (o.when && !o.when(r, have))) continue
    const { mix, used, short, tool } = fill(form(what), have)
    if (short || share(form(what), mix) < (o.part ?? 0.99) || goodness(form(what), mix) < 0.34 || (mix.cover && mix.cover.fit < 0.5)) continue // poor stuff promises nothing
    out.push({ key: what, says: o.says(used, tool ?? '', have) })
  }
  const more = others(have, r).filter(([key]) => !made(key)).map(([key, says]) => ({ key, says })), at = out.findIndex(o => !['sharp stone', 'stone axe', 'digging stick'].includes(o.key))
  out.splice(at < 0 ? out.length : at, 0, ...more) // after the first tools comes the fire
  return out
}
