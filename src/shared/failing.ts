/**
 * What goes wrong in his life, the worst first: where he tries the same in vain, what he began and left, and what he lacks.
 * Pure functions over the steps of his journal and over how it stands now. It is a judgement with numbers in it, so it never reaches him. It holds his own words, so only the page behind the scenes may have it.
 */
import { DAY, HOUR } from './clock.ts'
import { fill, form, FORM_NAMES, list, plainOf, some, stuff, STUFF, stuffIn, type FormName } from './craft.ts'
import { actsOf, NEVER_BEGAN, type Act } from './loops.ts'
import { done, homesOf, type Built, type Goods, type Heap } from './made.ts'
import { BAD_TIME } from './need.ts'

type Did = { name: string; input?: unknown; result?: string; ok?: boolean }
/** What it needs of a step of the journal. */
export type Line = { id: number; at: number; kind: string; text?: string; heard?: string[]; self?: string[]; did?: Did[] }
/** How it stands now. Without it only the journal speaks. */
export type Stands = {
  state?: { x: number; z: number; built: Built[]; heaps: Heap[]; carry: Goods }
  needs?: readonly { key: string; step: number; since: number }[] // those that are not well
  wishes?: readonly { text?: string; is: string; at: number; moved?: number; plan?: { text: string; done?: boolean }[] }[]
  step?: { text: string; since: number; times: number } // the step of his plan that is open, and how many acts he did for it
}
export type Sort = 'refused' | 'denied' | 'same look' | 'to and fro' | 'same note' | 'nothing won' | 'harm' | 'begun' | 'food away' | 'food in trap' | 'low' | 'plan'
/** cost: about how many thoughts it took or how heavy it is, by our own weights, and only to order them. since: since when it is open. says: what the land said last. now: it is so at this moment. Without it, it came again and again, and goes away when it stays away. */
export type Failing = { sort: Sort; text: string; times: number; cost: number; since: number; last: number; words: string; says: string; now?: true }
/** An act of his with the thought it was in. */
export type Deed = Act & { step: number; name: string; words: string; result: string }

/** What did not come again for so long is solved. */
export const QUIET = 2 * DAY
/** So far back it reads, so that a long life costs no more than a short one. */
export const BACK = 9 * DAY
/** So many come out at most. */
export const MOST_FAILING = 20
const NEAR_HOME = 12, NEAR_WORK = 12 // metres
const ROW = 8, AGAIN = 3, LOOKS = 4, STEP_ACTS = 6 // from so many on it counts
const LEFT = 3 * HOUR, UNSEEN = 8 * HOUR, STILL = 8 * HOUR // a work without him, a trap without a look, a plan that does not move
const OLD = 0.45, BAD = 0.7 // of his food: 0 fresh, 1 bad

const wordsIn = (d: Did) => Object.values((d.input && typeof d.input === 'object' ? d.input : {}) as object).flat().filter(v => typeof v === 'string').join(' ')
const own = (o: Line | undefined) => (o?.self ?? []).join(' ').trim()
const groups = <T>(all: readonly T[], by: (o: T) => string) => [...Map.groupBy(all, by).values()]
/** The last row of these without a long quiet time between two of them. Nothing when that row is over. */
function fresh<T extends { at: number }>(all: readonly T[], now: number): T[] {
  if (!all.length || now - all.at(-1)!.at > QUIET) return []
  let from = all.length - 1
  while (from > 0 && all[from]!.at - all[from - 1]!.at <= QUIET) from--
  return all.slice(from)
}

/** Only what is not long ago makes it heavy. */
const lately = <T extends { at: number }>(all: readonly T[], now: number) => all.filter(o => now - o.at < 3 * DAY)

export const thoughtsOf = (steps: readonly Line[]) => steps.filter(o => o.kind === 'thought').sort((a, b) => a.at - b.at || a.id - b.id)
/** All that he did in the land in these thoughts. step: the number of the thought in the list. */
export function didIn(thoughts: readonly Line[]): Deed[] {
  return thoughts.flatMap((o, step) => (Array.isArray(o.did) ? o.did : []).flatMap(d => { const [a] = actsOf([JSON.stringify({ id: o.id, at: o.at, kind: o.kind, did: [d] })]); return a ? [{ ...a, step, name: d.name, words: wordsIn(d), result: d.result! }] : [] }))
}
const REFUSED: ReadonlySet<string> = new Set(['not there', 'out of reach', 'nothing came', 'fell apart'])
const WINS = /^(gather|pick_up|eat|drink|wash|sleep|go_on|take_apart|relieve_yourself)$/, STILL_ACTS = /^(rest|sleep|feel|keep_thought|remember)$/
/** Something came of it: he took, ate, drank or made something, or he slept. */
const wins = (a: Deed) => (a.kind === 'went well' ? WINS.test(a.act) || a.name === 'try' : (a.name === 'try' || a.act === 'put_down') && !REFUSED.has(a.kind))
/** The rows of eight thoughts and more in which he won nothing. To talk with somebody ends a row, and to rest is not in it. */
export function rowsOf(thoughts: readonly Line[], acts = didIn(thoughts)): Line[][] {
  const won = new Set(acts.filter(wins).map(a => a.step)), out: Line[][] = []
  let row: Line[] = []
  const end = () => { if (row.length >= ROW) out.push(row); row = [] }
  for (const [i, o] of thoughts.entries()) {
    if (won.has(i) || o.heard?.length || o.did?.some(d => d.name === 'say')) end()
    else if (!(o.did ?? []).every(d => STILL_ACTS.test(d.name))) row.push(o)
  }
  end()
  return out
}

const DO: Record<string, string> = { pick_up: 'pick up', put_down: 'lay down', look_at: 'look at', walk_to: 'walk to', walk_softly_to: 'walk to', take_apart: 'take apart', go_on: 'go on with', offer_food: 'give food to', relieve_yourself: 'relieve himself', water_plants: 'water his plants', read_letter: 'read a letter' }
const WHY: Record<string, string> = { 'not there': 'the land said that it is not there', 'out of reach': 'it was too far away or something was in the way', 'nothing came': 'nothing came of it', 'fell apart': 'it did not hold' }
const nameOf = (of: string) => (Object.hasOwn(STUFF, of) ? plainOf(of) : of === 'own' ? 'a thing of his own' : of === 'thing' ? 'something' : `the ${of}`)
const tried = ({ act, of }: Act) => `${DO[act] ?? act}${of === 'thing' && /^(sleep|rest|walk|drink|wash|relieve_yourself|water_plants|read_letter)$/.test(act) ? '' : ` ${nameOf(of)}`}`

const HARM = /^(Became ill from|Got a small wound|Was (almost dead|in danger) from)/
/** What came again and again in his journal, and is not solved. */
function again(steps: readonly Line[], now: number): Failing[] {
  const thoughts = thoughtsOf(steps), acts = didIn(thoughts), out: Failing[] = []
  const add = (sort: Sort, all: readonly Deed[], most: number, text: string, weight = 1) => {
    const g = fresh(all, now)
    if (g.length >= most) out.push({ sort, text, times: g.length, cost: weight * new Set(lately(g, now).map(a => a.step)).size, since: g[0]!.at, last: g.at(-1)!.at, words: own(thoughts[g.at(-1)!.step]), says: g.at(-1)!.result })
  }

  // He walked to a thing or looked at it closely, and then the land says that there is none.
  const denied = new Set(acts.filter((a, i) => {
    const m = /^There (?:is|are) no (?:loose )?"?([^".]+?)"? within reach\./.exec(a.result), what = m && stuffIn(m[1]!)
    if (!what || / here (is|are) in the /.test(a.result)) return false
    const near = acts.slice(Math.max(0, i - 3), i).findLast(b => /^(walk|look_at)/.test(b.act))
    return !!near && stuffIn(near.words) === what && a.at - near.at < HOUR / 2 && !/\bno\b|too far|do not see/i.test(near.result)
  }))
  for (const g of groups([...denied], a => `${a.act}|${a.of}`)) add('denied', g, 2, `He stood at ${nameOf(g[0]!.of)}, and the land said that there is none.`, 1.5)

  // The same act on the same thing, refused for the same cause. When it went well two times since then, it is solved.
  const well = Map.groupBy(acts.filter(a => a.kind === 'went well'), a => `${a.act}|${a.of}`)
  for (const g of groups(acts.filter(a => REFUSED.has(a.kind) && !denied.has(a) && !/^You are already at/.test(a.result)), a => `${a.act}|${a.of}|${a.kind}`)) {
    const o = g.at(-1)!
    if ((well.get(`${o.act}|${o.of}`) ?? []).filter(a => a.at > o.at).length < 2) add('refused', g, AGAIN, `He tried to ${tried(o)}, and ${WHY[o.kind]}.`)
  }
  for (const g of groups(acts.filter(a => a.kind === 'same words'), a => a.of)) add('same look', g, LOOKS, `He looked at ${nameOf(g[0]!.of)} again and again and saw the same.`, 0.3)

  // Laid down and soon taken again: a job without an end.
  const trips = acts.flatMap((a, i): Deed[] => {
    const what = a.act === 'put_down' && /lies? on the ground/.test(a.result) ? stuffIn(a.words) : undefined
    return what && acts.slice(i + 1, i + 6).some(b => /^(gather|pick_up)$/.test(b.act) && b.kind === 'went well' && stuffIn(b.words) === what) ? [{ ...a, of: what.replace('dried ', '') }] : []
  })
  for (const g of groups(trips, a => a.of)) add('to and fro', g, AGAIN, `He laid ${nameOf(g[0]!.of)} down and soon took the same up again.`)

  // The same note again: a belief or a worry that nothing ends. Many are only a diary, so they weigh little.
  const bag = (t: string) => new Set(t.toLowerCase().replace(/^day \d+[^:]*:/, '').split(/[^\p{L}]+/u).filter(w => w.length > 4)), like = (a: Set<string>, b: Set<string>) => a.size && b.size ? [...a].filter(w => b.has(w)).length / Math.min(a.size, b.size) : 0
  const notes = thoughts.flatMap(o => (o.did ?? []).filter(d => (d.name === 'keep_thought' || d.name === 'remember') && !NEVER_BEGAN.test(d.result ?? '')).map(d => ({ at: o.at, text: wordsIn(d), bag: bag(wordsIn(d)) }))), used = new Set<(typeof notes)[number]>()
  for (const [i, n] of notes.entries()) if (!used.has(n)) {
    const g = notes.slice(i).filter(m => !used.has(m) && m.at - n.at < DAY && like(n.bag, m.bag) > 0.35), last = g.at(-1)
    for (const m of g) used.add(m)
    if (last && g.length >= AGAIN && now - last.at <= QUIET) out.push({ sort: 'same note', text: 'He wrote almost the same in his head again and again.', times: g.length, cost: 0.4 * g.length, since: n.at, last: last.at, words: last.text, says: '' })
  }

  const rows = fresh(rowsOf(thoughts, acts).map(row => ({ at: row.at(-1)!.at, row })), now)
  if (rows.length) { const most = Math.max(...rows.map(r => r.row.length)); out.push({ sort: 'nothing won', text: rows.length > 1 ? `He went on for long and won nothing. The longest row has ${most} thoughts.` : `He had ${most} thoughts in a row and won nothing.`, times: rows.length, cost: lately(rows, now).reduce((n, r) => n + r.row.length, 0), since: rows[0]!.row[0]!.at, last: rows.at(-1)!.at, words: own(rows.at(-1)!.row.findLast(o => own(o))), says: '' }) }

  const events = steps.filter(o => o.kind === 'event')
  for (const g of groups(events.filter(o => HARM.test(o.text ?? '') || BAD_TIME.test(o.text ?? '')), o => o.text!)) {
    const all = fresh(g, now), o = all.at(-1), ill = !!o && /^Became ill/.test(o.text!), over = o && events.find(e => e.at > o.at && /^Was well again/.test(e.text ?? ''))
    if (o) out.push({ sort: 'harm', text: `He ${o.text![0]!.toLowerCase()}${o.text!.slice(1).replace(/\.$/, '')}.${!ill ? '' : over ? ' He is well again.' : ' He is still ill.'}`, times: all.length, cost: all.length * (ill ? Math.max(8, ((over?.at ?? now) - o.at) / HOUR) : 5), since: all[0]!.at, last: o.at, words: own(thoughts.findLast(t => t.at <= o.at && own(t))), says: acts.findLast(a => a.act === 'eat' && a.at <= o.at)?.result ?? '' })
  }
  return out
}

const NEEDS: Record<string, string> = { food: 'He is hungry', water: 'He is thirsty', warm: 'He is cold', sleep: 'He is tired', toilet: 'He needs to relieve himself', clean: 'He is dirty' }
const MET: Record<string, string> = { food: 'eat', water: 'drink', sleep: 'sleep', toilet: 'relieve_yourself', clean: 'wash' }

/** The name of a plan: the first sentence of his wish, short. */
const firstOf = (text: string) => { const t = text.trim().split(/(?<=[.!?])\s/)[0]!.replace(/\.$/, ''); return t.length > 90 ? `${t.slice(0, t.lastIndexOf(' ', 88))} ...` : t }
/** What is wrong at this moment. It goes away with its cause. */
function standing(steps: readonly Line[], { state: s, needs, wishes, step }: Stands, now: number): Failing[] {
  const thoughts = thoughtsOf(steps), out: Failing[] = [], hours = (at: number) => (now - at) / HOUR
  const said = (about: RegExp) => own(thoughts.findLast(o => about.test(own(o)))), named = (words: string) => new RegExp(`\\b${words.toLowerCase().replace(/[^\p{L} ]/gu, '.')}`, 'iu')
  const add = (sort: Sort, text: string, since: number, cost: number, words: string, more: Partial<Failing> = {}) => { out.push({ sort, text, times: 1, cost, since, last: now, words, says: '', now: true, ...more }) }

  for (const n of needs ?? []) if (n.step > 1) {
    const act = MET[n.key], after = act ? didIn(thoughts.filter(o => o.at > n.since)) : [], did = after.filter(a => a.act === act && a.kind === 'went well').length, rest = after.filter(a => a.act === 'rest').length
    add('low', `${NEEDS[n.key] ?? n.key}, and it does not end.${act ? ` Since then he did ${after.length} acts, and ${did || 'none'} of them ${did > 1 ? 'were' : 'was'} to ${DO[act] ?? act}.${rest ? ` ${rest} ${rest > 1 ? 'were' : 'was'} to rest.` : ''}` : ''}`, n.since, hours(n.since) * n.step, own(thoughts.findLast(o => o.at > n.since && own(o))))
  }
  const open = (wishes ?? []).filter(w => w.is === 'open').flatMap(w => { const all = (w.plan ?? []).filter(p => !p.done); return all.length ? [{ at: w.moved ?? w.at, all, of: w.plan!.length, name: firstOf(w.text ?? '') }] : [] })
  if (step && step.times >= STEP_ACTS && open.some(o => o.all.some(p => p.text === step.text))) add('plan', `One step of his plan stays open. He did ${step.times} acts for it.`, step.since, step.times, step.text, { times: step.times })
  for (const o of open) if (hours(o.at) * HOUR > STILL && o.all[0]!.text !== step?.text) add('plan', `${o.name ? `His plan "${o.name}"` : 'A plan of his'} does not move. ${o.all.length} of its ${o.of} steps are open.`, o.at, hours(o.at) / 6, o.all[0]!.text)
  if (!s) return out

  const homes = homesOf(s.built), far = (o: { x: number; z: number }) => Math.min(...homes.map(h => Math.hypot(h.x - o.x, h.z - o.z)), Infinity)
  for (const b of s.built) if (b.left > 0 && now - b.at > LEFT && (FORM_NAMES as string[]).includes(b.what)) {
    const have: Record<string, number> = {}
    for (const g of [s.carry, ...s.heaps.filter(h => !h.in && Math.hypot(h.x - b.x, h.z - b.z) < NEAR_WORK).map(h => h.has)]) for (const [k, o] of Object.entries(g)) if (stuff(k)) have[k] = (have[k] ?? 0) + o.n
    const f = form(b.what as FormName), mix = { ...b.mix, ...fill(f, have, b.mix).mix }, lacks = Object.entries(f.roles).some(([k, r]) => !r.may && !r.stays && (mix[k]?.has ?? 0) < r.need - 0.01)
    if (!lacks || now - b.at > DAY) add('begun', `He began the ${b.name} and did not finish it. About ${Math.min(99, Math.round(100 * done(b)))} percent is done. ${lacks ? 'Some of what it takes is still missing.' : 'He has all that it takes, in his paws or beside it.'}`, b.at, (lacks ? 3 : 10) + hours(b.at) / 12, said(named(b.name)))
  }
  const acts = didIn(thoughts)
  for (const h of s.heaps) {
    const foods = Object.entries(h.has).filter(([k, b]) => stuff(k)?.food && b.n > 0), trap = s.built.find(b => b.id === h.in && b.what === 'fish trap')
    if (!foods.length || (!trap && (!homes.length || far(h) <= NEAR_HOME))) continue
    const old = Math.max(...foods.map(([, b]) => b.old)), how = old > BAD ? 'Going bad.' : old > OLD ? 'Not fresh any more.' : 'Still fresh.', what = list(foods.map(([k, b]) => some(b.n, k))), worth = foods.reduce((n, [k, b]) => n + (b.n * stuff(k).food!) / 4, 0)
    // The trap is his only when he looks into it. The one that he did not see for long counts, and so does fish that gets old.
    if (trap) { const seen = acts.findLast(a => /\btrap\b/i.test(a.words) && !REFUSED.has(a.kind))?.at ?? trap.at; if (now - seen > UNSEEN || old > OLD) add('food in trap', `${what} ${foods.length > 1 || foods[0]![1].n > 1 ? 'wait' : 'waits'} in his trap. ${how}`, seen, worth + (old > OLD ? 3 : 0), said(/\btrap\b/i)); continue }
    const laid = acts.findLast(a => a.act === 'put_down' && /\bground\b/.test(a.result) && foods.some(([k, b]) => a.result.includes(some(b.n, k))))
    add('food away', `${what} ${foods.length > 1 || foods[0]![1].n > 1 ? 'lie' : 'lies'} ${Math.round(far(h))} metres from his home. ${how}`, laid?.at ?? now, worth + 3 + (old > OLD ? 3 : 0), (laid && own(thoughts[laid.step])) || said(named(plainOf(foods[0]![0]))), { says: laid?.result ?? '' })
  }
  return out
}

/** All that goes wrong and is not solved, the worst first. steps: his journal, in any order. A step that is there twice counts once, the later one. */
export function failing(steps: Iterable<Line>, stands: Stands, now: number): Failing[] {
  const all = [...new Map([...steps].filter(o => o.at > now - BACK && o.at <= now).map(o => [o.id, o])).values()].sort((a, b) => a.at - b.at || a.id - b.id)
  return [...again(all, now), ...standing(all, stands, now)].map(f => ({ ...f, cost: Math.round(f.cost * 10) / 10 })).sort((a, b) => b.cost - a.cost || b.last - a.last).slice(0, MOST_FAILING)
}
