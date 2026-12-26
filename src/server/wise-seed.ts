/** The first start with "wise" in a life that has been lived for some time: what his log, his memory and his world still prove of it. In doubt a thing did not happen. Once: after it there is a wise.json. */
import { closeSync, fstatSync, openSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { dayOf, HOUR } from '../shared/clock.ts'
import { parse, STUFF, stuffIn } from '../shared/craft.ts'
import { homesOf, partOf, roofed } from '../shared/made.ts'
import { LEAST_NIGHT } from '../shared/nights.ts'
import { isSpeech } from '../shared/speech.ts'
import type { State } from '../shared/state.ts'
import { isUnder } from '../shared/store.ts'
import { AT_ONCE, ateSays, builtSays, count, dangerSays, driedSays, eveOf, foodOf, hungerEnds, mark, MARK, near, NIGHTLY, nightly, slidSays, trapSays, waySays, WELL_AFTER } from './wise-marks.ts'
import type { WiseFile } from './wise.ts'

type Step = { at: number; kind: string; place?: string; text?: string; did?: { name?: string; result?: string }[] }
type Meal = { at: number; what: string; n: number; hungry: boolean }
const MOST_LOG = 2e8 // bytes: a log of two weeks is far smaller
const MOST_TIMES = 5 // how often one way is counted from before

const file = (dir: string, name: string): string => { let f; try { f = openSync(join(dir, name), 'r'); return fstatSync(f).size > MOST_LOG ? '' : readFileSync(f, 'utf8') } catch { return '' } finally { if (f !== undefined) closeSync(f) } } // it only reads, and what is not there or too large proves nothing
const json = (text: string): Record<string, any> => { try { const v: unknown = JSON.parse(text || '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} } }

/** Puts it into f. It changes nothing else. */
export function seed(f: WiseFile, dir: string, s: State, now: number): void {
  const good = (o: { at?: unknown }) => typeof o.at === 'number' && o.at >= s.born - HOUR && o.at <= now
  const steps = file(dir, 'journal.jsonl').split('\n').flatMap(l => { try { return l ? [JSON.parse(l) as Step] : [] } catch { return [] } }).filter(good).sort((a, b) => a.at - b.at)
  const moments = json(file(dir, 'memory.json')).moments, seen = new Set<string>()
  const events = [...steps.filter(o => o.kind === 'event'), ...(Array.isArray(moments) ? moments.filter(o => o?.kind === 'happened' || o?.kind === 'small') : []), ...s.events].flatMap(o => (good(o) && typeof o.text === 'string' && !isSpeech(o.text) ? [{ at: o.at as number, text: o.text as string }] : []))
    .sort((a, b) => a.at - b.at).filter(o => { const k = `${o.text} ${Math.round(o.at / 5000)}`; if (seen.has(k)) return false; seen.add(k); return true })
  if (!events.length) return
  const thoughts = steps.filter(o => o.kind === 'thought'), all = (r: RegExp) => events.flatMap(o => { const m = r.exec(o.text); return m ? [{ at: o.at, m }] : [] })

  // His nights. Where he lay, his first thought after it says, or his last one before it when he did not walk since.
  const homes = homesOf(s.built).filter(roofed).map(h => ({ names: [h.parts.find(p => p.home)?.home, h.kind].filter(Boolean), since: Math.max(...h.parts.filter(p => p === partOf(h, 'cover') || p.what === 'roof').map(p => p.at)) }))
  const nights = new Map<number, number>()
  for (const [i, o] of events.entries()) {
    if (!/^(Went to sleep|Fell asleep)/.test(o.text) || !nightly(o.at)) continue
    const end = events.slice(i + 1).find(e => /^(Woke up|Went to sleep|Fell asleep)/.test(e.text))
    if (!end || !end.text.startsWith('Woke up') || end.at - o.at < LEAST_NIGHT * HOUR) continue
    const last = thoughts.findLast(t => t.at <= o.at), walked = events.slice(0, i).findLast(e => e.text.startsWith('Walked to ') && e.at >= (last?.at ?? 0)), place = [thoughts.find(t => t.at >= end.at)?.place, walked ? walked.text.replace(/^Walked to (the )?/, '') : last?.place]
    if (homes.some(h => h.since <= o.at && h.names.some(n => place.includes(n)))) nights.set(eveOf(o.at), nights.get(eveOf(o.at)) ?? end.at)
  }
  for (const at of nights.values()) mark(f, 'night', at, MARK.night)

  // What he ate, as the world told him, and what came of it.
  const ills = all(/^Became ill(?: from (?:the )?(.+))?$/), wells = all(/^Was well again$/), meals: Meal[] = thoughts.flatMap(t => (t.did ?? []).flatMap(d => {
    const m = d.name === 'eat' ? /^You ate (\d+ [^.]+)\./.exec(d.result ?? '') : null, p = m && parse(m[1]!)
    return p && STUFF[p.what]?.food ? [{ at: t.at, what: p.what, n: p.n || 1, hungry: /You are (still hungry|almost as empty as before)\./.test(d.result!) }] : []
  }))
  const heard = json(file(dir, 'needs.json')).heard?.food ?? {}, hurt = [heard[3], heard[4]].filter(at => typeof at === 'number')
  let hungry = false, pain = false, before = 0
  for (const o of meals) { // a hunger that one meal did not end, or that hurt before this one
    if (hurt.some((at: number) => at > before && at <= o.at)) hungry = pain = true
    if (o.hungry) hungry = true; else if (hungry) { mark(f, 'hunger', o.at, hungerEnds(foodOf(o.what), pain)); hungry = pain = false }
    before = o.at
  }
  const whole: Meal[] = []
  for (const o of meals) { const same = whole.findLast(w => w.what === o.what && o.at - w.at < AT_ONCE); if (same) same.n += o.n; else whole.push({ ...o }) }
  for (const o of whole) {
    const ill = ills.find(i => i.at >= o.at && i.at - o.at < WELL_AFTER)
    if (ill ? ill.m[1] && stuffIn(ill.m[1]) === o.what && ill.at - o.at < AT_ONCE : now - o.at >= WELL_AFTER && !ills.some(i => i.at < o.at && !wells.some(w => w.at > i.at && w.at <= o.at))) for (const says of ateSays(o.what, o.n, !!ill)) count(f, says, o.at)
  }
  // The same illness can stand there twice: once with its cause.
  for (const [i, o] of ills.entries()) if (!i || o.at - ills[i - 1]!.at > AT_ONCE) mark(f, 'ill', o.at, MARK.ill)
  for (const o of wells) if (ills.some(i => i.at < o.at)) mark(f, 'healed', o.at, MARK.healed)
  if (s.body.sick) f.memo.sick = { at: ills.at(-1)?.at ?? now, rest: 0, seen: now }

  // His traps. He took fish out where he had just walked to the trap.
  let looked: number | undefined, there = false
  for (const o of events) {
    if (/^Built the fish trap/.test(o.text)) looked = o.at
    if (o.text.startsWith('Walked to ')) there = /fish trap$/.test(o.text)
    if (!there || !/^Gathered \d+ fish$/.test(o.text)) continue
    if (looked !== undefined && o.at - looked >= NIGHTLY && dayOf(o.at) > dayOf(looked)) count(f, trapSays(true), o.at)
    mark(f, 'trap', o.at, MARK.trap)
    looked = o.at; there = false
  }

  // What he made, and what it did.
  for (const o of all(/^(?:Built the|Made a thing:) (.+)$/)) mark(f, 'work', o.at, builtSays(o.m[1]!))
  for (const w of s.ways) { const says = waySays(w.key, w.by, w.of); if (says) for (let i = 0; i < Math.min(MOST_TIMES, w.times); i++) count(f, says, w.at) }
  for (const h of s.heaps) if (h.in && s.built.some(b => b.id === h.in && isUnder(b))) for (const k of Object.keys(h.has)) { const what = k.startsWith('dried ') ? k.slice('dried '.length) : '', hung = what && all(/^Hung (.+) under the roof$/).findLast(o => stuffIn(o.m[1]!) === what); if (hung) count(f, driedSays(what), hung.at) }
  for (const t of thoughts) for (const d of t.did ?? []) { const m = /^It slides down from the .*?(?:sticks|cover|roof)[^.]*\. \d+ (.+?) (?:lies|lie) /.exec(d.result ?? ''), what = m && stuffIn(m[1]!); if (what) count(f, slidSays(what, 'leaning sticks'), t.at) }
  for (const o of all(/^Made a fire$/)) mark(f, 'fire', o.at, MARK.fire)
  for (const o of all(/^Woke up from the cold$/)) mark(f, 'cold', o.at, MARK.cold)
  let why: string | undefined
  for (const o of all(/^Was (?:(?:in danger|almost dead) from (.+)|(?:alive and )?out of danger.*)$/)) if (o.m[1]) why = o.m[1]; else if (why) { const says = dangerSays(why); count(f, says, o.at); near(f, says.key, o.at); why = undefined }
  f.marks = f.marks.sort((a, b) => a.at - b.at)
}
