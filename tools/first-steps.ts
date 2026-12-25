/**
 * What he can make, and what is missing for the rest. For each form of craft.ts: which part of it has no material that he can get, and why. It only reads.
 *   node tools/first-steps.ts            a new life in the land of number 33
 *   node tools/first-steps.ts <file>     a life: a world.json, or a file with { now, state }. Its content never goes into the project
 * Lies near: within FAR metres on foot. An edge opens the rest: what a tree gives, and what is cut.
 */
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { FORM_NAMES, form, stuff, STUFF, type FormName } from '../src/shared/craft.ts'
import { canReach } from '../src/shared/land.ts'
import { walkable } from '../src/shared/made.ts'
import { amountAt, inSeason, KINDS, MATERIALS, sourcesNear, type Material } from '../src/shared/nature.ts'
import { homeland, openedLand, openLand } from '../src/shared/terrain.ts'
import type { State } from '../src/shared/state.ts'

export const FAR = 60
type Why = 'has it' | 'seen' | 'never seen' | 'too far' | 'out of season' | 'needs an edge' | 'needs another thing first'
export type Way = { why: Why; metres?: number }
/** What each material needs before he has it. at: where he starts from. */
export function materials(s: State, now: number, at: [number, number]): Map<string, Way> {
  const out = new Map<string, Way>(), can = canReach(at, walkable(s.built)), all = sourcesNear(at, 110), have = new Set([...Object.keys(s.carry), ...s.heaps.flatMap(h => Object.keys(h.has))])
  for (const what of MATERIALS) {
    const here = all.filter(o => o.what === what && can(o.at)).map(o => ({ o, d: Math.hypot(o.at[0] - at[0], o.at[1] - at[1]) })).sort((a, b) => a.d - b.d), known = here.find(({ o }) => s.seen.things[o.id] !== undefined), near = known ?? here[0]
    out.set(what, have.has(what) ? { why: 'has it' } : !inSeason(what, now, s) ? { why: 'out of season' } : !near || near.d > FAR ? { why: 'too far', ...(near && { metres: Math.round(near.d) }) } : { why: known ? 'seen' : 'never seen', metres: Math.round(near.d) })
  }
  return out
}
const GOOD = 0.5 // stuff that is worse than this holds for a moment, and it is no way to the thing
const OPEN = new Set<Why>(['has it', 'seen'])
/** For each form: the parts for which he has nothing yet, with the reason that is nearest to an answer. edge: he has a sharp stone. */
export function steps(s: State, now: number, at: [number, number]): { form: FormName; missing: { role: string; what: string; why: Way }[] }[] {
  const ways = materials(s, now, at), rank: Why[] = ['has it', 'seen', 'never seen', 'needs an edge', 'needs another thing first', 'too far', 'out of season'], sure = new Set([...ways].filter(([, w]) => OPEN.has(w.why)).map(([k]) => k))
  // What he can make of what he can get, again and again, until nothing new comes.
  const fits = (n: FormName, has: (k: string) => boolean) => Object.values(form(n).roles).every(r => r.may || Object.keys(STUFF).some(k => has(k) && r.is(stuff(k)) >= GOOD))
  for (let more = true; more;) {
    more = false
    for (const n of FORM_NAMES) if (form(n).good && !sure.has(n) && fits(n, k => sure.has(k)) && (n !== 'sharp stone' || sure.has('flint'))) { sure.add(n); more = true }
    if (['sharp stone', 'stone axe', 'old knife', 'axe head'].some(k => sure.has(k))) for (const k of ['stick', 'pole', 'bark']) if (!sure.has(k)) { sure.add(k); more = true } // from a tree
    if (['stone axe', 'axe head'].some(k => sure.has(k)) && !sure.has('log')) { sure.add('log'); more = true }
  }
  const whyOf = (k: string): Way => (sure.has(k) ? { why: 'seen' } : ways.get(k) ?? { why: /board|shavings/.test(k) ? 'needs an edge' : 'needs another thing first' })
  return FORM_NAMES.filter(n => n !== 'own').map(n => ({ form: n, missing: Object.entries(form(n).roles).flatMap(([role, r]) => {
    if (r.may) return []
    const all = Object.keys(STUFF).filter(k => r.is(stuff(k)) >= GOOD && !k.startsWith('~') && !/^(dried|cooked) /.test(k) && !['old knife', 'axe head'].includes(k) && !(n === 'sharp stone' && role === 'core' && k !== 'flint'))
    if (all.some(k => sure.has(k))) return []
    const what = all.sort((a, b) => rank.indexOf(whyOf(a).why) - rank.indexOf(whyOf(b).why))[0]
    return what ? [{ role, what, why: whyOf(what) }] : []
  }) }))
}
export function newLife(seed = 33): { s: State; now: number; at: [number, number] } {
  const land = homeland(seed); openLand(land)
  const now = Date.UTC(2026, 5, 1, 8), s = { land, born: now, x: land.at[0], z: land.at[1], built: [], carry: {}, heaps: [], taken: {}, seen: { places: {}, things: {}, own: [], news: [] } } as unknown as State
  // After his first days he has seen what lies round the place where he woke up, as far as his eyes reach on the way.
  for (const o of sourcesNear(land.at, 40)) if (canReach(land.at)(o.at) && KINDS[o.what as Material].far >= 8) s.seen.things[o.id] = amountAt(o, {}, now, s)
  return { s, now, at: land.at }
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = process.argv[2]
  let life: { s: State; now: number; at: [number, number] }
  if (file) { const f = JSON.parse(readFileSync(file, 'utf8')) as { now?: number; state?: State } & State, s = f.state ?? f; openLand(s.land); const home = s.built.find(b => b.site) ?? s.built[0]; life = { s, now: f.now ?? s.body.at, at: home ? [home.x, home.z] : openedLand().at } } else life = newLife()
  console.log('material'.padEnd(14), 'why, and metres from home'); for (const [k, w] of materials(life.s, life.now, life.at)) console.log(k.padEnd(14), w.why, w.metres ?? '')
  console.log('\nform'.padEnd(17), 'what is missing'); for (const o of steps(life.s, life.now, life.at)) console.log(o.form.padEnd(16), o.missing.map(m => `${m.role}: ${m.what}, ${m.why.why}${m.why.metres !== undefined ? ` (${m.why.metres} m)` : ''}`).join('; ') || '-')
}
