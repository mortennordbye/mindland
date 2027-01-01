/**
 * What a tool does when he uses it: it reads what he gave with it, asks the world, and tells him what came of it. The words of the tools are in mind-tools.ts.
 * What it needs from the rest of his mind stays in mind.ts, and comes in as OfMind.
 */
import { HOUR } from '../shared/clock.ts'
import { grows } from '../shared/grow.ts'
import { hasFor, realOf, shown } from './idle.ts'
import { isCalled } from '../shared/names.ts'
import { COLOURS, needs, PAPER, type State, type Stroke } from '../shared/state.ts'
import { faultIn, faults } from './faults.ts'
import { bring, BRING } from './bring.ts'
import { first, missing } from './knack.ts'
import { reasonIn } from './reasons.ts'
import { sayable } from './sayable.ts'
import { stepsIn } from './long.ts'
import { make, Unclear, unclear } from './making-tools.ts'
import type { Memory } from './memory.ts'
import { goesFor, INSIDE } from './mind-tools.ts'
import { notHis } from './pace.ts'
import { cleanName, cleanWords, cut } from './speech.ts'
import { homeSpot, STAYS } from './spots.ts'
import { said } from './then.ts'
import { LOOK_AFTER, lookAfter } from './usual.ts'
import { HEAD } from './talk.ts'
import { eachOf, MOST_OPEN, MOST_STEPS, NO_ROOM_EACH, sayNext, type Wish } from './wishes.ts'
import type { World } from './world.ts'

// What only looks. It changes nothing, also when it works.
export const LOOKS = new Set(['look_at', 'read_text', 'look_at_drawing', 'read_letter'])
export const NO = /^(There is no |There are no |There is nothing |You know no |You do not |You have no |You cannot |You carry nothing|You hold nothing|Nothing happened|Your paws are full|You hold the .{1,60} already\.|You know where there (was|were) |This tree has no |The bark is gone |The .{1,60} is too far away)/
export const WENT_WRONG = 'It did not go as you meant.', UNSURE = 'You do not know what came of it.' // our code broke in his act: his body did not begin anything, or it did
/** So the line in the log about it begins. It is no failed thought. */
export const BROKE = 'An act broke, and he goes on'

/** In the thought that goes with it he says that he sleeps just where he is, and not in his bed. "It is cold out here", "the roots lie here" and "I cannot sleep here" do not say it. */
const HERE = /(?:\bI\b.*?|^\W*(?:just |now )*)\b(?:sleep(?:ing)?|stay(?:ing)?|rest(?:ing)?|lie|lying|crash(?:ing)?|curl(?:ing)? up)(?: [\w']+){0,3} (?:here|where I (?:am|stand|sit|lie))\b/i, NOT_HERE = /\b(?:not|never|cannot|out here)\b|n['’]t\b/i, IN_BED = /\b(on|in|into|onto) (my|the) ([\w-]+ ){0,3}(bed|mat)\b/i
/** "I see the cat, sleeping here": another one lies there, and not he. */
const OTHERS = (t: string) => { const w = t.toLowerCase().split(/[\s,]+/), i = w.findIndex(o => /^(?:sleep|stay|rest|ly|crash|curl)ing$/.test(o)); return i > 0 && w.slice(Math.max(0, i - 3), i).some(o => /^(?:the|an?|that|this)$/.test(o)) }
export const sleepsHere = (head: unknown) => typeof head === 'string' && head.split(/[.!?;]|\b(?:so|but)\b/).some(s => !OTHERS(s) && s.split(',').some(t => HERE.test(t) && !NOT_HERE.test(t))) && !IN_BED.test(head)

/** Checks a drawing from the mind. The window draws it, so only known colours and real numbers go through. */
function lines(v: unknown, has: string[]): Stroke[] {
  if (!Array.isArray(v) || !v.length || v.length > 60) throw new Unclear('It did not become a picture. A picture has 1 to 60 lines.')
  return v.map((l: Partial<Stroke> | null) => {
    const p = l?.points
    if (!l || typeof l.colour !== 'string' || !Object.hasOwn(COLOURS, l.colour) || (has.length && !has.includes(l.colour))) throw new Unclear(`A line has a colour that you do not have. What you have here gives ${has.join(', ')}.`)
    if (!Array.isArray(p) || p.length < 4 || p.length > 160 || p.length % 2 || !p.every(n => typeof n === 'number' && Number.isFinite(n))) throw new Unclear('It did not become a picture. A line goes through 2 to 80 points, and the points are pairs of numbers: x, y.')
    const width = typeof l.width === 'number' && Number.isFinite(l.width) ? Math.min(8, Math.max(0.5, l.width)) : 1.5
    return { colour: l.colour, width, points: p.map((n, i) => Math.round(Math.min(PAPER[i % 2]!, Math.max(0, n)) * 10) / 10) }
  })
}

/** He lays something on his fire or down at his home, and neither is here: see layDown(). */
const GONE_HERE = /^There (is|are) no [^.]* here now\./ // this spot is empty, and more of it can grow some steps away
const NOT_THERE = /^(There is no fire here|The fire burns some steps away|Your (shelter|house|posts?) (is|are) .* You still hold )/

const STOPS_HIM = /^(Went behind|Fell asleep|Woke)/

/** What he says about a plan. All of it is read before anything changes. */
function planIn(input: Record<string, unknown>) {
  const steps = input.steps === undefined ? undefined : stepsIn(input.steps), numbers = (k: string) => (input[k] === undefined ? [] : [input[k]].flat().map(Number)), done = numbers('done'), gave_up = numbers('gave_up'), why = typeof input.why === 'string' ? input.why.trim() : ''
  if (input.steps !== undefined && !steps) throw new Unclear(unclear('steps'))
  if (![...done, ...gave_up].every(Number.isFinite)) throw new Unclear(unclear('done'))
  return { steps, done, gave_up, why, work_on: input.work_on === true }
}

/** What his acts need from the rest of his mind. */
export type OfMind = {
  here(): { at: number; place: string; feeling: string; mood: number }
  told(id: number): void; kept(id: number): void // this memory is in the conversation already, and this one he kept on purpose
  lived(): number | undefined; planned(at: number): void // planned: he saw his plan, or wrote it
  means(w?: Wish): void; marks(w: Wish): void
  trouble(what: string, e: unknown): void
}

export class Acts {
  #o: { world: World; memory: Memory }
  #mind: OfMind

  constructor(o: { world: World; memory: Memory }, mind: OfMind) { this.#o = o; this.#mind = mind }

  /** Does it, and tells if it worked: then his body began something, or something changed. "There is no water within reach." is an answer, but he did not drink. */
  do(name: string, input: Record<string, unknown>): [string, boolean, boolean] {
    const w = this.#o.world
    if (this.#isFind(name, input)) return this.do('pick_up', { thing: input.what })
    if (!INSIDE.has(name)) w.mine()
    const down = w.grown.by('ride', r => r.before(name, input)) // what he does not do on the back of a horse he does beside it
    if (down?.done) return [down.says, true, false]
    const was = w.state.activity
    let changed = false
    const note = () => { changed = true }
    w.on('change', note)
    try {
      const [result, ok] = this.#act(name, input), a = w.state.activity
      return [down ? `${down.says} ${result}` : result, ok, ok && (result === UNSURE || !NO.test(result)) && (INSIDE.has(name) || LOOKS.has(name) || changed || (a !== was && a.kind !== 'idle'))]
    } finally { w.off('change', note) }
  }

  /** With "pace": what he wants to take, eat, drink or see closely lies some steps away, and with "sense" also the place of his that he lays something on, and his bed when he wants to sleep. Then he goes there and does it, as anybody does, and needs no thought for the steps. What comes between ends it after the walk. free: from here on he can be stopped. */
  async near(name: string, input: Record<string, unknown>, free: () => void): Promise<[string, boolean, boolean]> {
    const lacks = grows('knack') ? missing(this.#o.world, name, input) : undefined
    if (!lacks) return this.#near(name, input, free)
    free()
    const { says, goes } = await first(this.#o.world, lacks, (n, i) => this.#near(n, i, () => {})), then = goes ? await this.#near(name, input, free) : undefined
    return [[...says, then?.[0] ?? (lacks === 'fire' ? 'No fire burns, and you did not cook.' : 'You did not tie it.')].join(' '), true, then?.[2] ?? false]
  }
  async #near(name: string, input: Record<string, unknown>, free: () => void): Promise<[string, boolean, boolean]> {
    if (this.#isFind(name, input)) return this.near('pick_up', { ...input, thing: input.what, what: undefined }, free)
    if (name === 'rest' && grows('idle')) return this.#sits(input, free)
    if (grows('order') && (name === 'put_down' || name === 'try')) { const went = await this.#toSpot(name, input, free); if (went) return went }
    const { world } = this.#o, s = world.state, doing = () => world.state.activity.kind, word = name === 'put_down' ? input.on : input.what ?? input.thing ?? input.target, looks = name === 'look_at', before = this.#before(name, input)
    if (before && 'far' in before) return [before.far, true, false]
    const had = new Set(s.events), { woke } = s, first: [string, boolean, boolean] = before ? [before.walks, true, true] : this.do(name, input), bed = name === 'sleep' && doing() === 'walk' // to his bed
    if (!before && !bed && (!first[1] || (first[2] && !looks) || !goesFor(name) || !(name === 'drink' || name === 'wash' || name === 'go_on' || typeof word === 'string') || !/ within reach\b| too far away |here that you can eat\.|you cannot see into it from here\./.test(first[0]) && !(grows('sense') && GONE_HERE.test(first[0])) && !(name === 'go_on' && /^There is no (".*" beside you\.|work beside you that is not done\. The posts? that you set )/.test(first[0])) && !(name === 'put_down' && NOT_THERE.test(first[0])))) return first
    const went = bed || before ? first[0] : world.goNear(name, String(word ?? ''), grows('sense') && GONE_HERE.test(first[0]), typeof input.what === 'string' ? input.what : '')
    if (went === undefined || doing() !== 'walk') return first
    free()
    while (doing() === 'walk' && !world.state.died) await world.clock.wait(250)
    const came = world.state.events.filter(e => !had.has(e)).map(e => e.text)
    if (world.state.died || doing() !== 'idle' || world.state.woke !== woke || notHis(came).length || came.some(t => STOPS_HIM.test(t))) return [name === 'put_down' && !world.state.died ? `${went} ${world.making.tries.still(typeof input.what === 'string' ? input.what : '')}` : went, true, false]
    const then = this.do(name, input)
    return [`${went} ${then[0]}`, then[1], then[2]]
  }
  /** With "order": what he lays down has a spot at his home, and it is some steps away. He goes there and lays it there, each kind in its turn. He hears where he went, and when he is stopped he still has it. undefined: it is no such act. */
  async #toSpot(name: string, input: Record<string, unknown>, free: () => void): Promise<[string, boolean, boolean] | undefined> {
    const { world } = this.#o, { tries } = world.making, word = (k: string) => said(input[k]), lays = name === 'put_down', keeps = lays || (typeof input.action === 'string' && /^(store|keep|bring|carry|save|leave|drop)\b/i.test(input.action) && !!word('on') && !!homeSpot(word('on')!)), own = lays && !word('on') && input[STAYS] !== true, idle = () => world.state.activity.kind === 'idle' && !world.state.died
    if (!tries.spots || (world.state.afloat && !world.state.afloat.land) || !keeps) return
    const kinds = lays && input.how_many === undefined ? tries.each(word('what'), word('on'), own) : undefined
    if (kinds) {
      const all: [string, boolean, boolean][] = []
      const { woke } = world.state
      for (const [i, what] of kinds.entries()) {
        const had = new Set(world.state.events)
        all.push(await this.#near(name, { ...input, what }, free))
        if (tries.goes || i === kinds.length - 1) break
        if (world.state.activity.kind === 'try') { free(); while (world.state.activity.kind === 'try' && !world.state.died) await world.clock.wait(250) } // to hang it up takes a moment, and then the next one comes
        if (!idle() || world.state.woke !== woke || notHis(world.state.events.filter(e => !had.has(e)).map(e => e.text)).length) break
      }
      return [tries.kept(all.map(o => o[0]), word('what')), all.every(o => o[1]), all.some(o => o[2])]
    }
    const first = tries.walking(own, () => this.do(name, input)), to = tries.goes
    if (!to) return first[2] || !first[1] ? first : undefined // it lies there, or it is as before
    const beside = () => { tries.goes = undefined; return this.do(name, input) } // he named no spot, and no way goes to the one that he has: it lies where he stands
    const had = new Set(world.state.events), { woke } = world.state, went = world.toSpot(to)
    if (went === undefined || world.state.activity.kind !== 'walk') return to.free ? beside() : first
    free()
    while (world.state.activity.kind === 'walk' && !world.state.died) await world.clock.wait(250)
    const came = world.state.events.filter(e => !had.has(e)).map(e => e.text)
    if (!idle() || world.state.woke !== woke || notHis(came).length || came.some(t => STOPS_HIM.test(t))) { tries.goes = to; return [world.state.died ? went : `${went} ${tries.still(word('what') ?? '')}`.trim(), true, false] }
    const then = tries.walking(own, () => this.do(name, input), to), last = tries.goes && to.free ? beside() : then
    return [`${went} ${last[0]}`, last[1], last[2]]
  }
  /** With "idle": what he does while he sits is done for real when the world has that act, and then he sits down. When the world does not know it, or it cannot be here, only his paws know it, and he hears nothing of that. */
  async #sits(input: Record<string, unknown>, free: () => void): Promise<[string, boolean, boolean]> {
    const { world } = this.#o, s = world.state, real = typeof input.meanwhile === 'string' && Number.isFinite(input.minutes) ? realOf(input.meanwhile) : undefined, { tries } = world.making, doing = () => world.state.activity
    if (!real || (!('sing' in real) && !hasFor(real, s, tries.heaps()))) return this.do('rest', input)
    world.mine()
    const was = doing()
    let says: string | undefined
    try { says = 'sing' in real ? world.making.sing(real.sing) : tries.play.attempt(real) } catch (e) { this.#mind.trouble(`${BROKE} (meanwhile)`, faultIn(e)) }
    if (doing() === was || doing().kind === 'idle') return this.do('rest', input)
    free()
    const had = new Set(world.state.events), { woke } = world.state
    while (['try', 'sing'].includes(doing().kind) && !world.state.died) await world.clock.wait(250)
    const heard = 'sing' in real ? '' : says ?? ''
    if (world.state.died || doing().kind !== 'idle' || world.state.woke !== woke || notHis(world.state.events.filter(e => !had.has(e)).map(e => e.text)).length) return [heard || 'You hummed.', true, true]
    const [rested, ok, worked] = this.do('rest', input)
    return [`${heard} ${rested}`.trim(), ok, worked]
  }
  /** "Gather the clay cup": the name of a thing that he found comes before the clay in it, and he picks it up. */
  #isFind(name: string, { what }: Record<string, unknown>): boolean {
    const s = this.#o.world.state, n = typeof what === 'string' ? what.trim().toLowerCase().replace(/^(the|my|an?) /, '') : ''
    return name === 'gather' && grows('sense') && n.includes(' ') && s.items.some(i => i.name.toLowerCase() === n && i.id !== s.holding && Math.hypot(i.x - s.x, i.z - s.z) < 12)
  }
  /** What he goes to before he begins: his fire or his thing some steps away, on which he tries something, and more of what he gathers than lies in his basket here. far: it is too far away, and nothing begins. undefined: he does it here. */
  #before(name: string, input: Record<string, unknown>): { walks: string } | { far: string } | undefined {
    const { world } = this.#o, words = (k: string) => (typeof input[k] === 'string' && (input[k] as string).trim() ? { [k]: input[k] as string } : {}), many = Number(input.how_many)
    if (name !== 'try' && name !== 'gather') return
    world.mine()
    if (name === 'try' && typeof input.action === 'string' && Array.isArray(input.things)) return world.toTry({ action: input.action, things: input.things.map(String), ...words('on'), ...words('idea') })
    if (name !== 'gather' || typeof input.what !== 'string') return
    const walks = world.toMore(input.what, many >= 1 ? Math.round(many) : undefined)
    return walks ? { walks } : undefined
  }
  /** His usual way with a thing of his, as one act: it goes on until it is over or something stops it. */
  async after({ thing }: Record<string, unknown>): Promise<[string, boolean, boolean]> {
    const { world } = this.#o, { ties } = world.grown, was = world.state.activity
    if (!ties) return [`You cannot do "${LOOK_AFTER.name}".`, false, false]
    if (typeof thing !== 'string' || !thing.trim()) return [unclear('thing'), false, false]
    try { const { says, worked } = await lookAfter(world, ties, thing.trim()); return [sayable(says), true, worked] } catch (e) { const [says, ok] = this.#broke(LOOK_AFTER.name, e, was); return [says, ok, ok] }
  }
  /** All that a work needs, fetched as one act. */
  async bring(input: Record<string, unknown>): Promise<[string, boolean, boolean]> {
    const { world } = this.#o, was = world.state.activity
    world.mine()
    try { const [says, ok, worked] = await bring(world, (name, i, free) => this.near(name, i, free), input); return [sayable(says), ok, worked] } catch (e) { const [says, ok] = this.#broke(BRING.name, e, was); return [says, ok, ok] }
  }
  /** Nobody knows how much of the act he did. His body goes on with what it does now, and he is told only what is true in any case. */
  #broke(name: string, e: unknown, was: State['activity']): [string, boolean] {
    const w = this.#o.world
    if (!faults.goOn) throw e
    faults.count++
    this.#mind.trouble(`${BROKE} (${name})`, faultIn(e))
    w.goesOn()
    return w.state.activity !== was && w.state.activity.kind !== 'idle' ? [UNSURE, true] : [WENT_WRONG, false]
  }

  #act(name: string, input: Record<string, unknown>): [string, boolean] {
    const w = this.#o.world, { memory } = this.#o, now = w.now(), { born } = w.state, was = w.state.activity
    const str = (k: string) => { const v = input[k]; if (typeof v !== 'string' || !v.trim()) throw new Unclear(unclear(k)); return v.trim() }
    const num = (k: string) => { const v = input[k]; if (typeof v !== 'number' || !Number.isFinite(v)) throw new Unclear(unclear(k)); return v }
    const degrees = (k: string) => num(k) % 360
    const or = (k: string) => (input[k] === undefined ? undefined : str(k))
    const thing = (v: string) => v.replace(/^the /i, '').toLowerCase(), wheel = (v: string) => w.grown.by('cart', c => c.word(v)) ?? w.grown.by('plant', p => p.holds(v, true)) ?? v
    let result: string
    try {
      switch (name) {
        case 'walk_to': result = w.walkTo(thing(str('target'))); break
        case 'walk': result = w.walk(degrees('turn_degrees'), num('metres')); break
        case 'turn': result = w.turn(degrees('degrees')); break
        case 'pick_up': result = w.grown.by('cart', c => c.lift(thing(str('thing')))) ?? w.grown.by('boat', b => b.lift(thing(str('thing')))) ?? w.grown.by('pets', p => p.lift(thing(str('thing')))) ?? w.grown.by('bees', b => b.lift(thing(str('thing')))) ?? w.pickUp(wheel(thing(str('thing'))), input.how_many === undefined ? undefined : Math.max(1, Math.round(num('how_many')))); break
        case 'put_down': {
          const what = or('what'), on = or('on'), many = input.how_many === undefined ? undefined : Math.max(1, Math.round(num('how_many'))), held = w.held(), lay = (how: () => string) => w.making.tries.layFor(reasonIn(input.for), how)
          // The find in his paw is one of several things that he names, or a part of "everything".
          const all = grows('sense') && !!what && /^(all|everything)( (of it|(that )?(i|you) (have|hold|carry)))?$/i.test(what), parts = grows('sense') && held && what && !all && !isCalled(held.name, thing(what)) ? what.split(/\s*,\s*|\s+and\s+/i).filter(Boolean) : [], one = parts.length > 1 ? parts.find(p => isCalled(held!.name, thing(p))) : undefined
          if (all || one) { const rest = all ? lay(() => w.making.tries.layAll(on)) : lay(() => w.making.tries.layDown(wheel(parts.filter(p => p !== one).join(' and ')), on, many)); result = [rest, held && w.putDown(on && thing(on))].filter(Boolean).join(' ') || 'You carry nothing.'; break }
          result = (on ? w.grown.by('ride', r => r.puts(what && thing(what), thing(on))) : w.grown.by('cart', c => c.let(what && thing(what)))) ?? w.grown.by('pets', p => p.putDown(what && thing(what), !held, on && thing(on), many)) ?? (held && (!what || isCalled(held.name, thing(what)) || w.making.holdsMat(thing(what))) ? w.putDown(on && thing(on), input.turn_degrees === undefined ? 0 : degrees('turn_degrees')) : lay(() => w.making.tries.layDown(what && wheel(what), on, many))); break
        }
        case 'say': result = w.say(str('words')); break
        case 'talk_to_yourself': str('words'); result = 'Nobody heard it.'; break
        case 'remember': {
          const kept = cut(str('memory'), 600), about = cleanName(or('about') ?? ''), p = about && memory.people.find(about)
          const m = memory.keep({ ...this.#mind.here(), text: about && !kept.toLowerCase().includes(about.toLowerCase()) ? `About ${about}: ${kept}` : kept, kind: 'kept', strength: 0.65, held: true }); this.#mind.told(m.id); this.#mind.kept(m.id)
          if (p) memory.people.keep(p, kept, now)
          result = 'You keep it.'; break
        }
        case 'wish': {
          // What his body needs now is stronger than an old wish, when there is no room for both.
          const text = str('wish'), when = or('when') ?? '', plan = planIn(input), had = memory.wishes.same(text)
          const planned = (o: Wish) => { const p = this.#plans(o, plan); this.#mind.means(o); return p && ` ${p}` }, { needs: on } = w.grown, full = memory.wishes.full(when), each = !!on && !!eachOf(when)
          if (had && each && !had.each && full) { result = NO_ROOM_EACH; break }
          if (had) { memory.wishes.add(text, when, now, born, w.state.away); result = `You carry this wish already. It is wish ${had.id}.${when ? ' It comes back to you at another moment now.' : ''}${planned(had)}`; break }
          const old = full && !each ? memory.wishes.gives(text, needs(w.state, now)) : undefined
          if (old) this.end(old, 'let go')
          const a = memory.wishes.add(text, when, now, born, w.state.away); result = a ? `You want this now. It is wish ${a.id}.${old ? ` It is stronger than an older one, and that one goes: ${old.text}` : ''}${planned(a)}` : each ? NO_ROOM_EACH : `You already carry ${on ? memory.wishes.open.length : MOST_OPEN} wishes. There is no room for one more.`; break }
        case 'change_wish': {
          const n = num('number'), a = memory.wishes.find(n), end = or('end'), text = or('wish'), when = or('when'), plan = planIn(input)
          if (!a) { result = `You have no wish ${n}.`; break }
          if (w.grown.needs && when && eachOf(when) && !a.each && !end && memory.wishes.full(when)) { result = NO_ROOM_EACH; break }
          if (text || when) memory.wishes.change(a, text, when, now, born, w.state.away)
          const plans = this.#plans(a, plan)
          this.#mind.means(a)
          if (end) this.end(a, end === 'came true' || end === 'could not be' ? end : 'let go', plan.why)
          result = end === 'came true' ? 'It came true.' : end === 'could not be' ? 'It could not be.' : end ? 'You let it go.' : text || when ? `Your wish is different now.${plans && ` ${plans}`}` : plans || 'Your wish is the same as before.'; break
        }
        case 'choose_name': {
          const old = w.state.name
          result = w.takeName(str('name'))
          if (w.state.name !== old) this.#mind.told(memory.keep({ ...this.#mind.here(), text: old ? `Your name was ${old} before. Then you took the name ${w.state.name}.` : `You took the name ${w.state.name}.`, kind: 'happened', strength: 0.8, held: true }).id)
          break
        }
        case 'feel': result = w.feel(str('feeling'), str('why')); break
        case 'write_diary': case 'keep_thought': {
          const wrote = name === 'write_diary', kept = str(wrote ? 'entry' : 'thought')
          result = w.writeDiary(kept)
          // The night weighs it like all of his day, so what belongs to a wish or is new can come back to him.
          const m = memory.thought({ ...this.#mind.here(), at: w.state.diary.at(-1)!.at, text: `${wrote ? 'You wrote in your diary' : 'You thought'}: ${cut(kept, 600)}`, kind: 'happened', strength: 0.35, held: true }); this.#mind.told(m.id); this.#mind.kept(m.id); break
        }
        case 'go_over_thoughts': case 'read_diary': result = w.readDiary(input.day === undefined ? undefined : Math.round(num('day'))); break
        case 'eat': result = w.eat(or('what')?.toLowerCase()); break
        case 'sleep': result = w.sleep(true, sleepsHere(input[HEAD])); if (w.state.activity.kind !== 'sleep' && w.state.activity.kind !== 'walk') return [result, false]; break // he lay awake
        case 'relieve_yourself': result = w.relieve(); break
        case 'wash': result = w.wash(); break
        case 'drink': result = w.drink(); break
        case 'water_plants': result = w.water(); break
        case 'draw': result = w.draw(str('title'), lines(input.lines, w.making.colours())); break
        case 'walk_softly_to': result = w.walkSoftly(thing(str('target'))); break
        case 'look_at': { const on = thing(str('target')); result = w.repeats('look', w.lookAt(on), '', on); break }
        case 'offer_food': result = w.offer(thing(str('animal'))); break
        case 'name_it': result = w.wild.nameIt(thing(str('animal')), str('name')); break
        case 'read_letter': result = this.#letter(); break
        case 'write_letter': result = w.writeLetter(str('words')); break
        case 'rest': result = w.rest(num('minutes'), false, grows('idle') ? shown(input.meanwhile) : undefined); break
        default: {
          const made = make(w, name, input)
          if (made === undefined) return [`You cannot do "${name}".`, false]
          result = made
        }
      }
    } catch (e) {
      if (e instanceof Unclear) return [e.message, false]
      return this.#broke(name, e, was)
    }
    if (['walk_to', 'gather', 'pick_up', 'put_down'].includes(name)) result = w.asks(name, String(input.target ?? input.thing ?? input.on ?? input.what ?? '').replace(/^the /i, ''), result)
    return [sayable(result), true]
  }

  /** Who writes is somebody too: he remembers the words and the person. */
  #letter(): string {
    const { world, memory } = this.#o, w = world.state.wild, letter = w.mail[0], waiting = w.mail.length, result = world.readLetter()
    if (!letter || w.mail.length === waiting) return result
    this.#mind.told(memory.keep({ ...this.#mind.here(), text: `A letter${letter.from && ` from ${letter.from}`} said: "${cut(cleanWords(letter.text), 300)}"`, kind: 'happened', strength: 0.5, held: true }).id)
    if (!letter.from) return result
    return `${result}\n${memory.people.about(memory.people.wrote(letter.from, world.now()), world.state.born, 0)}`
  }
  /** What he does with the plan of a wish, and what he is told about it. */
  #plans(w: Wish, { steps, done, gave_up, why, work_on }: ReturnType<typeof planIn>): string {
    const { wishes } = this.#o.memory, out: string[] = [], lived = this.#mind.lived()
    if (steps) {
      const had = !!w.plan
      wishes.plan(w, steps, true, lived); this.#mind.marks(w)
      if (steps.length) { this.#mind.planned(this.#o.world.now()); out.push(`You have ${had ? 'another plan' : 'a plan'} for it now${wishes.stuck(w) ? `. ${wishes.asItWas(w)}` : ', and it is what you work on.'}${steps.length > MOST_STEPS ? ` Your head holds ${MOST_STEPS} steps of a plan. The last ones are not in it.` : ''}`) } else if (had) out.push('You have no plan for it any more.')
    }
    if (done.length) {
      const now = wishes.stepsDone(w, done, lived === undefined ? undefined : { lived, why })
      this.#mind.marks(w)
      out.push(!w.plan ? 'You have no plan for this wish.' : `${now.length ? `You call this done: ${now.map(s => s.text).join('; ')}.` : 'That step was done already, or it is not in your plan.'} ${sayNext(w, 'You called each step of it done.')}`)
    }
    if (gave_up.length && lived !== undefined) {
      const now = wishes.stepsDone(w, gave_up, { lived, gone: true, why })
      this.#mind.marks(w)
      out.push(!w.plan ? 'You have no plan for this wish.' : `${now.length ? `You gave this up: ${now.map(s => s.text).join('; ')}.` : 'That step was over already, or it is not in your plan.'} ${sayNext(w, 'No step of it is open.')}`)
    }
    if (work_on && !out.length) { if (w.plan) { wishes.workOn(w, lived); this.#mind.marks(w); this.#mind.planned(this.#o.world.now()); out.push(wishes.sayPlan(w)) } else out.push('You have no plan for this wish.') }
    return out.join(' ')
  }
  end(w: Wish, is: 'came true' | 'could not be' | 'let go', why = '') {
    const { world, memory } = this.#o, now = world.now()
    const true_ = is === 'came true'
    memory.wishes.end(w, true_ ? 'done' : 'dropped', now, this.#mind.lived() === undefined ? undefined : why)
    world.grown.by('better', p => p.ended(w.id, true_))
    this.#mind.means()
    if (true_ && now - w.at >= HOUR) world.cameTrue()
    this.#mind.told(memory.keep({ ...this.#mind.here(), text: `${is === 'let go' ? 'You let go of something you wanted' : `Something you wanted ${is}`}: ${w.text}`, kind: 'happened', strength: true_ ? 0.6 : 0.4, held: true }).id)
  }
}
