/** The places that keep his things, as he uses them: hanging food and other things on a rack or a line, and what he sees there. The rule for what each place does is in src/shared/store.ts. */
import { actOf, fill, form, groupIn, list, namesIn, parse, plainOf, some, stuff, type Action, type FormName, type Have } from '../shared/craft.ts'
import { distanceTo, outOf, type Batch, type Built, type Goods, type Heap } from '../shared/made.ts'
import { isLight, rainAt } from '../shared/seasons.ts'
import type { Then } from '../shared/state.ts'
import { dampOf, driesUp, hangs, hangsOn, inOn, joined, placeAt, roofOver, roomIn } from '../shared/store.ts'
import { called } from './begun.ts'
import { noted } from './clothes.ts'
import type { Body } from './making.ts'
import type { Try } from './trying.ts'

/** What the trying lends to this file. */
type Paws = {
  body: Body; have(): Have; heaps(): Heap[]; thing(name: string, ok?: (b: Built) => boolean): Built | undefined; do(act: Action, hours: number, then: Then): void; fail(act: Action, says: string): string
  build(what: FormName, act: Action, have: Have, idea: string): string; learn(act: Action, of: string): void
}
const BESIDE = 3, SEES = 4 // metres: what lies beside him, and from where he sees that food became dry
const HANGS: ReadonlySet<Action> = new Set(['hang', 'dry', 'spread', 'tie', 'stack', 'lean']), ELSE = /\b(fire|flame|ash|coals?|smoke|tree|branch|ground|grass|stones?|water)\b/
const UNDER = /\b(under|below|inside|in|from|to|across|along|between)\b.*\b(roof|beams?|walls?|shelter|house|home|hut|cover|ridge|sticks|posts?|side)\b|\bto (hang|dry)\b|\bfor (hanging|drying)\b|\b(hanging|drying|storage) ?line\b/
const big = (t: string) => t[0]!.toUpperCase() + t.slice(1), kilos = (g: Goods) => Object.entries(g).reduce((n, [k, b]) => n + stuff(k).kg * b.n, 0)
const many = (h: Have) => { const all = Object.values(h); return all.length > 1 || all[0]! > 1 }
const words = (h: Have) => list(Object.entries(h).map(([k, n]) => some(n, k)))

export class Stores {
  #p: Paws
  constructor(paws: Paws) { this.#p = paws }
  get #s() { return this.#p.body.state }
  get #now() { return this.#p.body.now() }
  #heapOf(b: Built) { return this.#s.heaps.find(h => h.in === b.id) }
  #free(b: Built) { return roomIn(b) - kilos(this.#heapOf(b)?.has ?? {}) }

  /** Hanging things on the rack or the line, or a new line under his roof. undefined: he means something else. */
  attempt(t: Try): string | undefined {
    const idea = (t.idea ?? '').trim(), all = this.#p.have(), act = actOf(t.action, idea, all), have: Have = {}
    if (!act || !HANGS.has(act)) return
    for (const o of t.things) { const p = parse(o) ?? groupIn(o, k => all[k]), n = p && all[p.what]; if (n) have[p.what] = Math.min(n, (have[p.what] ?? 0) + (p.n || n)); else if (!this.#hanging(o)) return }
    if (!Object.keys(have).length) return
    const place = [t.on, t.where].filter(Boolean).join(' '), airy = Object.keys(have).every(k => driesUp(k)) && (act === 'hang' || act === 'dry') && !ELSE.test(`${place} ${idea}`.toLowerCase()) && !namesIn(idea).some(o => o.first && o.what !== 'drying rack' && o.what !== 'line')
    const said = this.#hanging(place) ?? t.things.map(o => (parse(o) ? undefined : this.#hanging(o))).find(b => b), line = said ? undefined : this.#line(act, have, `${place} ${idea}`.toLowerCase(), idea)
    if (line) return line
    const named = said ?? (/\b(rack|line)\b/i.test(idea) && !namesIn(idea).some(o => o.first && o.what !== 'drying rack' && o.what !== 'line' && o.what !== 'shelf') ? this.#hanging(idea) : undefined)
    const b = named ?? (airy ? this.#s.built.filter(b => !b.held && hangsOn(b) && roomIn(b) && this.#free(b) >= 0.05 && distanceTo(b, this.#s.x, this.#s.z) < BESIDE).sort((a, b) => distanceTo(a, this.#s.x, this.#s.z) - distanceTo(b, this.#s.x, this.#s.z))[0] : undefined)
    // A vine that goes round what he hangs up is not what he hangs up.
    if (!b) return
    const main = Object.fromEntries(Object.entries(have).filter(([k]) => (stuff(k).bend ?? 0) < 1)); 
    return this.#hang(b, Object.keys(main).length ? main : have)
  }
  #hanging(name: string) { return name.trim() ? this.#p.thing(name, b => hangsOn(b) && b.left <= 0) : undefined }

  /** Vines or a rope from one side to the other, under a roof that is there. */
  #line(act: Action, have: Have, said: string, idea: string): string | undefined {
    if (!form('line').by.includes(act) || fill(form('line'), have).short || Object.keys(have).some(k => (stuff(k).bend ?? 0) < 1) || !UNDER.test(said) || namesIn(idea).some(o => o.first && !['line', 'rope', 'drying rack', 'shelf'].includes(o.what))) return
    const home = this.#home(), old = home && this.#s.built.find(b => b.what === 'line' && b.x === this.#middle(home)[0] && b.z === this.#middle(home)[1])
    if (old?.left === 0) return this.#p.fail(act, 'A line hangs under this roof already, and there is no room for one more.')
    return this.#p.build('line', act, have, idea)
  }
  #home() { return roofOver(this.#s.built, this.#s, 1.5) }
  #middle(h: { x: number; z: number; turn: number; kind: string }) { return outOf(h, 0, h.kind === 'shelter' ? 0.02 : 0.3) }
  /** Where a new line goes. null: nothing is there that it can hang from. */
  lineAt(b: Built): Built | null { const h = this.#home(); if (!h) return null; const [x, z] = this.#middle(h); return { ...b, x, z, turn: h.turn } }
  noLine() { return 'There is no roof over you, and the line has nothing to go to. It falls to the ground.' }

  /** He lays something on it, in other words. undefined: it is no place where things hang. */
  lay(on: string, have: Have): string | undefined { const b = this.#hanging(on); return b && this.#hang(b, have) }
  #hang(b: Built, have: Have): string {
    const s = this.#s, hung: Have = {}, not = Object.keys(have).filter(k => !hangs(k))
    let full = false
    for (const [k, want] of Object.entries(have)) {
      if (not.includes(k)) continue
      const n = Math.min(want, Math.floor(this.#free(b) / stuff(k).kg + 1e-6))
      if (n < want) full = true
      if (n < 1) continue
      for (const batch of this.#take(k, n, b)) { const h = this.#heapOf(b); s.heaps = h ? s.heaps.map(o => (o === h ? { ...o, has: joined(o.has, k, batch) } : o)) : [...s.heaps, { id: `h${++s.made}`, x: b.x, z: b.z, in: b.id, has: { [k]: batch } }]; hung[k] = (hung[k] ?? 0) + batch.n }
    }
    const name = called(b), more = not.length > 1 || (have[not[0] ?? ''] ?? 0) > 1, stays = not.length ? `The ${list(not.map(k => (have[k] === 1 ? stuff(k).one : plainOf(k))))} ${more ? 'do' : 'does'} not hang there. ${more ? 'They fall' : 'It falls'} down at once, and you take ${more ? 'them' : 'it'} up again.` : '', no = full ? `There is no room for ${Object.keys(hung).length ? 'more' : 'it'} ${inOn(b, name)}.` : ''
    if (!Object.keys(hung).length) return no || stays || `It hangs ${inOn(b, name)} already.`
    const pieces = Object.values(hung).reduce((a, n) => a + n, 0), what = list(Object.keys(hung).map(plainOf)), p = placeAt(s.built, { x: b.x, z: b.z, in: b.id }), wet = rainAt(this.#now, s) * p.rain > 0.05
    this.#p.body.face([b.x, b.z])
    this.#p.do('hang', 0.05 + Math.min(0.4, 0.02 * pieces), { event: `Hung ${what} ${inOn(b, name)}` })
    return [`${big(words(hung))} ${many(hung) ? 'hang' : 'hangs'} ${inOn(b, name)} now.`, wet && `The rain falls on ${many(hung) ? 'them' : 'it'}.`, !wet && Object.keys(hung).some(driesUp) && (isLight(this.#now, s) ? `The wind goes round ${many(hung) ? 'them' : 'it'}.` : 'The night air is cool and damp.'), no, stays].filter(Boolean).join(' ')
  }
  /** Takes them from his paws first and then from what lies beside him, each part as old and as wet as it is. */
  #take(what: string, n: number, not: Built): Batch[] {
    const s = this.#s, out: Batch[] = [], from = (g: Goods): Goods => { const b = g[what], m = Math.min(n, b?.n ?? 0); if (!b || m < 1) return g; n -= m; out.push({ ...b, n: m }); const { [what]: _, ...rest } = g; return b.n > m ? { ...rest, [what]: { ...b, n: b.n - m } } : rest }
    s.carry = from(s.carry)
    for (const h of this.#p.heaps()) if (n > 0 && h.in !== not.id) { const has = from(h.has); s.heaps = s.heaps.flatMap(o => (o.id !== h.id ? [o] : Object.keys(has).length ? [{ ...o, has }] : [])) }
    return out
  }

  // ---- in words

  #goods(b: Built, h: Heap) { return list(Object.entries(h.has).map(([k, o]) => { const damp = hangsOn(b) || k.startsWith('dried ') ? dampOf(k, o, true) : ''; return damp && !(k.startsWith('dried ') && damp === 'hard and dry') ? `${some(o.n, k)} (${damp})` : noted(k, o) })) }
  /** One line of all that he sees round him. */
  tells(b: Built, h: Heap) { return `${big(inOn(b, called(b)))}: ${this.#goods(b, h)}.` }
  /** What he sees in or on the thing that he looks at. */
  sees(b: Built): string {
    if (b.held || !roomIn(b)) return ''
    const h = this.#heapOf(b), on = inOn(b, '').startsWith('on') ? 'on' : 'in', verb = hangsOn(b) ? 'hang' : 'lie', p = placeAt(this.#s.built, { x: b.x, z: b.z, in: b.id })
    if (!h) return ` Nothing ${verb}s ${on} it.`
    const have = Object.fromEntries(Object.entries(h.has).map(([k, o]) => [k, o.n])), dry = hangsOn(b) && Object.keys(have).some(k => k.startsWith('dried ')) && !Object.keys(have).some(driesUp)
    return ` ${big(on)} it ${many(have) ? verb : `${verb}s`} ${this.#goods(b, h)}.${dry ? ` The food there is hard and dry.` : ''}${rainAt(this.#now, this.#s) * p.rain > 0.05 ? ' The rain falls on it.' : ''}`
  }

  // ---- while time goes by

  /** Looked at once in a while: a line without its roof falls down, and he learns from what became dry before his eyes. */
  tick() {
    const s = this.#s
    for (const b of s.built) if (hangsOn(b)) {
      const h = this.#heapOf(b), near = Math.hypot(b.x - s.x, b.z - s.z) < SEES
      if (b.what === 'line' && !roofOver(s.built, b)) { this.#falls(b, h, near); continue }
      if (h && near && s.activity.kind !== 'sleep') for (const k of Object.keys(h.has)) if (k.startsWith('dried ')) { const raw = k.slice(6); if (!s.ways.some(w => w.key === 'dried' && w.of.includes(raw))) this.#p.learn('hang', raw) }
    }
  }
  #falls(b: Built, h: Heap | undefined, near: boolean) {
    const s = this.#s, of = Object.entries(b.mix.line?.parts ?? {}).map(([k, n]): [string, Batch] => [k, { n, old: 0, wet: 0 }]), has = of.reduce((g, [k, o]) => joined(g, k, o), h?.has ?? {})
    s.built = s.built.filter(o => o !== b)
    s.heaps = [...s.heaps.filter(o => o !== h), ...(Object.keys(has).length ? [{ id: h?.id ?? `h${++s.made}`, x: b.x, z: b.z, has }] : [])]
    if (near) s.news = [...s.news, `The line has no roof over it any more, and it fell down.${h ? ' What hung on it lies on the ground.' : ''}`].slice(-6)
    this.#p.body.changed()
  }
}
