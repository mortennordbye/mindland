/**
 * His night: when a sleep brings a dream, what goes into the request of it, how the answer is read, and the tries of one night. What the sleep itself does with the day is in night.ts.
 * It is a request of its own, and mind.ts says when he sleeps. What the day and the night share stays in mind.ts, and comes in as OfMind.
 */
import type Anthropic from '@anthropic-ai/sdk'
import { DAY, HOUR, hourOf } from '../shared/clock.ts'
import { list as inWords, plainOf, stuff } from '../shared/craft.ts'
import { foodHeaps } from '../shared/store.ts'
import { grows } from '../shared/grow.ts'
import { design } from '../shared/made.ts'
import { seasonOf } from '../shared/seasons.ts'
import { fromPaws, isDeed } from '../shared/speech.ts'
import type { State } from '../shared/state.ts'
import type { Grade } from '../shared/wise.ts'
import { begun } from './begun.ts'
import { isTrap } from './belly.ts'
import { AFTER_THIS, likedActs, verb } from './ahead.ts'
import { homeForNight } from './feels.ts'
import { endOf, priceOf, type Purse } from './cost.ts'
import { COLD_FROM, DAYS_FROM, isKnown, MOST_TODAY, NEXT_FROM, type DayList, type Wanted } from './daylist.ts'
import { sayable } from './sayable.ts'
import type { Journal, Step } from './journal.ts'
import { mostFor } from './judge.ts'
import { LONG_ANSWER } from './long.ts'
import { words as wordsIn } from './alike.ts'
import type { Memory } from './memory.ts'
import { canBeWrong, onlyDreamt, WHOLE } from './night.ts'
import type { Kept } from './needs.ts'
import { MY_PLACE, placeForm, WANTED } from './picture.ts'
import { houseOf, NOW_HERE, placeNow, whereAt, type Where } from './place.ts'
import { presentOf, woodFor } from './present.ts'
import { firmOf, goodOf } from './stores.ts'
import { howFar } from './sights.ts'
import { cut, SPEAKS } from './speech.ts'
import { filledToday, newToday, paws, stays as staysOpen } from './today.ts'
import { triedIn } from './tried.ts'
import { ended } from './vain.ts'
import type { Wisdom } from './wise.ts'
import { eachOf, MOST_OPEN, MOST_STEPS, type Wish } from './wishes.ts'
import type { World } from './world.ts'

const text = (description: string) => ({ type: 'string', description })
const AGAIN = [5, 15, 30].map(m => m * 60_000) // after a dream that failed, so long until the next try. These are minutes outside
const DENIED = /\b(no|not|none|nothing|never|wrong)\b|n['’]t\b/i, DOUBTED = 3 // so many older memories that belong to such a line of the day go into a dream too
const STRONGEST = 8 // so many moments of the day come first in a dream
const DAY_LINES = 160 // so much of a day goes into a dream
/** So many of them, from the first to the last. */
const evenly = <T>(all: T[], most: number): T[] => (all.length <= most ? all : Array.from({ length: most }, (_, i) => all[Math.floor((i * all.length) / most)]!))

export const NIGHT = {
  type: 'object', required: ['dream', 'stays', 'i_am', 'wishes', 'no_longer_true'], additionalProperties: false,
  properties: {
    dream: { type: 'string', description: 'What you dream.' },
    stays: { type: 'array', items: { type: 'string' }, description: 'What stays with you from the day, one thing in each. Nothing that was only in the dream. It can be empty.' },
    i_am: { type: 'string', description: 'Who you are, in your own words. It can be empty, or stay the same.' },
    wishes: {
      type: 'array', description: 'What you want, where it is new or not the same as before. It can be empty.',
      items: {
        type: 'object', required: ['number', 'wish', 'is', 'steps', 'work_on'], additionalProperties: false,
        properties: { number: { type: 'integer', description: 'The number of the wish, or 0 for a new one.' }, wish: text('What you want.'), is: { type: 'string', enum: ['new', 'changed', 'came true', 'could not be', 'let go'] },
          steps: { type: 'array', description: `Your plan for it, where it is new or not the same as before: all its steps, at most ${MOST_STEPS}. Else empty.`, items: { type: 'object', required: ['step', 'done'], additionalProperties: false, properties: { step: text('One thing to do.'), done: { type: 'boolean' } } } },
          work_on: { type: 'boolean', description: 'True for the one thing that you work on now.' } },
      },
    },
    no_longer_true: {
      type: 'array', description: 'Older memories that this day showed to be not so. It can be empty.',
      items: { type: 'object', required: ['number', 'found'], additionalProperties: false, properties: { number: { type: 'integer', description: 'The number of the older memory.' }, found: text('What you found instead on this day.') } },
    },
  },
}
/** With "sense" a step of the night is one that can come to an end, for by day he goes on from it. */
const withEnd = <T extends typeof NIGHT>(form: T): T => { const w = form.properties.wishes, p = w.items.properties, steps = { ...p.steps, items: { ...p.steps.items, properties: { ...p.steps.items.properties, step: text('One thing to do, and what is there when it is done.') } } }; return { ...form, properties: { ...form.properties, wishes: { ...w, items: { ...w.items, properties: { ...p, steps } } } } } }
/** With "turns" the wish itself has an end that he can see too. */
const seenEnd = <T extends typeof NIGHT>(form: T): T => { const w = form.properties.wishes; return { ...form, properties: { ...form.properties, wishes: { ...w, items: { ...w.items, properties: { ...w.items.properties, wish: text('What you want, and what is there when you have it.') } } } } } }
/** With "voice" he says who he is as he would say it to himself. All else of the night stays plain, for what reaches him later is only letters. */
const ownVoice = <T extends typeof NIGHT>(form: T): T => ({ ...form, properties: { ...form.properties, i_am: { type: 'string', description: 'Who you are, in your own words, as you would say it to yourself today. It can be empty, or stay the same.' } } })
/** The same with "needs": a wish of the night can have its time. */
export const NIGHT_EACH = { ...NIGHT, properties: { ...NIGHT.properties, wishes: { ...NIGHT.properties.wishes, items: { ...NIGHT.properties.wishes.items, properties: { ...NIGHT.properties.wishes.items.properties, when: text('When it comes back to you, or each morning or each evening for what you want to do each day.') } } } } }
/** With "wise" the night can make a rule of what happened to him more than once, and leave a short list for the day. An answer without any of it is as good. */
export function wiser(form: typeof NIGHT, tallies: boolean, grade: Grade, seeds = false, bothers = false, away: readonly string[] = []) {
  const list = { type: 'array', items: { type: 'string' }, description: `What you want to do on the day that comes, one short thing in each, at most ${MOST_TODAY}. It is made of what is so: ${grows('turns') ? 'what you have begun, what you want, what was new to you, the weather' : 'your food, your trap, what you have begun, the weather'}. It can be empty.` }
  return { ...form, properties: { ...form.properties, for_the_day: list,
    ...(grade >= NEXT_FROM && { after_it: text(`One short thing that you want for the ${grade >= DAYS_FROM ? 'days' : 'day'} after that. It can be empty.`) }), ...(grade >= COLD_FROM && { before_the_cold: text('One short thing that you want to have done before the cold time. It can be empty.') }),
    ...(tallies && { proved: { type: 'object', required: ['key', 'words'], additionalProperties: false, description: 'One thing that your days have shown you, when you are sure of it. Else it is not there.', properties: { key: text('The words before the colon, from what your days have shown.'), words: text('What you hold true from it, and what comes of what: one short sentence of your own, in words only.') } } }),
    ...(seeds && { wonders: { type: 'object', required: ['key', 'words', 'question'], additionalProperties: false, description: 'One thing that you want to know more about for its own sake, out of what held you or what you wonder about already. When nothing does, it is not there.', properties: { key: text('The words before the colon, from there.'), words: text('What it is to you: one short sentence of your own.'), question: text('What you want to find out about it, that nobody has told you and your days have not shown. It begins with if, how, what, where or why.') } } }),
    ...(away.length > 0 && { to_somebody: { type: 'object', required: ['who', 'words'], additionalProperties: false, description: 'Words for somebody who is away, when you have some. Else it is not there.', properties: { who: { type: 'string', enum: [...away] }, words: text('What you have to say to them, one or two short sentences, in words only.') } } }),
    ...(grows('idle') && { for_no_use: text('One thing you feel like doing that is of no use for food, fire or house. It can be empty.') }),
    ...(bothers && { change: { type: 'object', required: ['key', 'why', 'wish', 'steps'], additionalProperties: false, description: 'One thing that goes badly for you again and again, and that you want to be different from now on. When you do not mind, it is not there.', properties: { key: text('The words before the colon, from what bothers you.'), why: text('Why it is so each time, as you see it: what lies behind it, and not only what happened.'), wish: text('What you want to have or to do in another way, so that it does not come back, and what is there when it is so. One short sentence of your own, in words only.'), steps: { type: 'array', items: { type: 'string' }, description: `How you do it: each one thing to do, and what is there when it is done. At least one, at most ${MOST_STEPS}.` } } } }) } }
}
/** With "order" the night has a place for what shall be different at his home. It is always in the answer, and it can be empty. where: the places of his house. */
const ofPlace = (form: typeof NIGHT, where: readonly Where[]) => ({ ...form, required: [...form.required, MY_PLACE], properties: { ...form.properties, [MY_PLACE]: placeForm(where) } }) as typeof NIGHT
/** The whole form of one night. wise: what it can make a rule of, and so on, see wiser(). place: the places of his house, when it has a roof and "order" is on. */
export function formFor(o: { needs: boolean; turns: boolean; wise?: { tallies: boolean; grade: Grade; seeds: boolean; bothers: boolean; away: readonly string[] }; place?: readonly Where[] }): typeof NIGHT {
  const base = o.needs ? NIGHT_EACH : NIGHT, plain = grows('voice') ? ownVoice(base) : base, w = o.wise, all = w ? wiser(plain, w.tallies, w.grade, w.seeds, w.bothers, w.away) as typeof NIGHT : plain, form = o.place ? ofPlace(all, o.place) : all
  return o.turns ? seenEnd(withEnd(form)) : grows('sense') ? withEnd(form) : form
}
/** For the dream, only with "sense": what lies where, and which things stay where they are. So a step of the night does not ask for what cannot be done. Not what is in a trap: he has not looked since. */
export function liesOf(s: State): string[] {
  const far = (o: { x: number; z: number }) => Math.hypot(o.x - s.x, o.z - s.z), by = new Map<string, Set<string>>()
  for (const h of [...s.heaps].sort((a, b) => far(a) - far(b))) {
    const b = h.in ? s.built.find(b => b.id === h.in) : undefined
    if (b && isTrap(b)) continue
    const at = `${b ? `At the ${b.name}, ` : ''}${howFar(far(h))}`, had = by.get(at) ?? new Set<string>()
    for (const k of Object.keys(h.has)) had.add(plainOf(k))
    by.set(at, had)
  }
  const stay = [...new Set(s.built.filter(b => !b.site && !b.held && b.what !== 'mailbox' && (design(b.what).fixed || isTrap(b))).map(b => `the ${b.name}`))]
  return [by.size > 0 && `What lies where, from the place where you sleep:\n${[...by].slice(0, 8).map(([at, of]) => `${at[0]!.toUpperCase()}${at.slice(1)}: ${inWords([...of])}.`).join('\n')}`, stay.length > 0 && `Nobody can carry these, they stay where they are: ${inWords(stay)}.`].filter(t => t !== false)
}
/** What the night works with. dreams: its model. Without it, the same as by day. */
export type Of = { world: World; client: { messages: { create(p: Anthropic.MessageCreateParamsNonStreaming): Promise<Anthropic.Message> } }; purse: Purse; memory: Memory; journal: Journal; model: string; dreams?: string }
/** What the night needs from the rest of his mind. */
export type OfMind = {
  days: DayList | undefined; left: { events: ReadonlySet<string>; moments: ReadonlySet<number> } // left: what is not sent again
  ending(): boolean; holds(): () => void; dearest(): number; lived(): number | undefined
  here(): { at: number; place: string; feeling: string; mood: number }
  first(rules?: readonly string[]): string // the first text
  selfLines(j: Step): { at: number; text: string }[]; leavesMark(text: string): boolean
  begun(stands: string[], open: string[], wishes: readonly (Wish | undefined)[]): string[] // what he has begun, without what stands there already
  means(w: Wish): void; end(w: Wish, is: 'came true' | 'could not be' | 'let go'): void
  notRead(e: unknown, sent: number[]): void; wasRead(): void; refused(sent: number[]): void
  over(): void // the dream is there, and a new day begins
  trouble(what: string, e: unknown): void
}

export class Dreams {
  #o: Of
  #mind: OfMind
  #dreaming = false
  #night = { start: 0, paid: 0, failed: 0, next: 0 } // the tries to dream in this sleep

  constructor(o: Of, mind: OfMind) { this.#o = o; this.#mind = mind }

  get dreaming() { return this.#dreaming }

  /** Is this the sleep of his night? A nap brings no dream, but when he has had none for a whole day, any long sleep does. With "sense" a day is a whole one after eighteen hours: a sleep at dusk can take the place of the night, and he would have no dream at all.
   *  When he falls asleep again in the same night he dreams only if something came between that leaves a mark. Without a dream the lines wait for the next one. */
  #isNight({ start, until }: { start: number; until: number }) { const { world, memory } = this.#o, h = hourOf(start), last = Math.max(memory.dreamed, world.state.born)
    if (memory.dreamed && start - last < 14 * HOUR && !memory.moments.some(m => m.kind === 'happened' && m.strength >= 0.5 && m.at > last && m.at <= start)) return false
    return start - last >= (h < 5 || h >= 18 || until - start >= WHOLE ? (memory.dreamed ? 6 : 0) : grows('sense') ? 18 : 24) * HOUR }

  /** Once in each night: a dream, what stays from the day, and who he is. It is a request of its own, so no thinking goes from one model to the other. */
  async dream(): Promise<void> {
    const { world, client, purse, memory, journal } = this.#o, a = world.state.activity
    if (this.#mind.ending() || world.state.died || this.#dreaming || !world.state.woke || a.kind !== 'sleep' || a.until - a.start < 2.5 * HOUR || memory.dreamed === a.start || !this.#isNight(a) || purse.empty) return
    if (this.#night.start !== a.start) this.#night = { start: a.start, paid: 0, failed: 0, next: 0 }
    const night = this.#night
    if (night.paid >= 3 || world.now() < night.next) return // at most three answers in one night
    this.#dreaming = true
    const free = this.#mind.holds()
    // When the model of the night gave a bad answer, or could not be reached twice, the one of the day dreams. So he still has a night.
    let model = night.paid >= (grows('sense') ? 2 : 1) || night.failed >= 2 ? this.#o.model : (this.#o.dreams ?? this.#o.model)
    try {
      const now = world.now(), s = world.state, from = Math.max(memory.dreamed, a.start - 24 * HOUR, s.back.at(-1)?.at ?? 0) // of the day before a death only his memory tells
      const all = [
        ...ended(s.events.filter(e => e.at >= from && !this.#mind.left.events.has(`${e.at} ${e.text}`) && !isDeed(/^(Said(:| something)|Wrote in the diary|Kept a thought)/, e.text)).map(e => ({ at: e.at, text: e.text.replace(/^Heard a voice/, 'A voice said') })), this.#mind.left.events.size ? [] : journal.steps, false),
        ...s.diary.filter(e => e.at >= from).map(e => ({ at: e.at, text: `${world.making.pages.all.length ? 'Your diary' : 'You thought'}: ${e.text}` })),
        ...journal.steps.filter(j => j.kind === 'thought' && j.at >= from && j.at <= now && (j.stop === 'tool_use' || j.stop === 'end_turn')).flatMap(j => [
          ...this.#mind.selfLines(j),
          ...(j.did ?? []).filter(d => d.ok).flatMap(d => { // only what he really did
            const i = d.input as Record<string, string>
            return d.name === 'say' ? [{ at: j.at, text: `You said: "${i.words}"` }] : d.name === 'talk_to_yourself' ? [{ at: j.at, text: `To yourself: ${i.words && cut(i.words, 600)}` }] : d.name === 'feel' ? [{ at: j.at, text: `You felt ${i.feeling}: ${i.why}` }] : d.name === 'remember' ? [{ at: j.at, text: `You kept: ${i.memory}` }] : []
          }),
        ]),
      ].sort((x, y) => x.at - y.at)
      // A long day has more lines than fit. What was said, letters and what left a mark come first, and the rest is taken from the whole day.
      const large = (e: { text: string }) => SPEAKS.test(e.text) || /(?:^You said: )|letter/i.test(e.text) || this.#mind.leavesMark(e.text), rest = all.filter(e => !large(e))
      const kept = evenly(all.filter(large), Math.max(DAY_LINES * 0.75, DAY_LINES - rest.length)), lines = new Set([...kept, ...evenly(rest, DAY_LINES - kept.length)])
      const day = all.filter(e => lines.has(e)).map(e => `${world.when(e.at)}: ${e.text}`)
      // Strong memories and some old ones by chance: dreams are made of both.
      const some = memory.forNight(from, now, m => this.#mind.left.moments.has(m.id)), no = all.filter(e => DENIED.test(e.text)).map(e => e.text).join(' ')
      const doubted = no ? memory.recall(no, '', this.#mind.here().mood, now, new Set(memory.moments.filter(m => m.at >= from || some.includes(m) || !canBeWrong(m) || this.#mind.left.moments.has(m.id)).map(m => m.id)), DOUBTED) : []
      // Only what he thinks gets a number, so what happened and what must stay cannot be taken for wrong.
      const past = [...some, ...doubted].sort((a, b) => a.at - b.at), beliefs = past.filter(canBeWrong), old = past.map(m => `${canBeWrong(m) ? `${beliefs.indexOf(m) + 1}. ` : ''}${memory.say(m, s.born, now)}`), strongest = memory.day(a.start).filter(o => o.m.at >= from && o.m.kind !== 'small' && !this.#mind.left.moments.has(o.m.id)).slice(0, STRONGEST).map(o => memory.textOf(o.m))
      const turns = grows('turns') && !!world.grown.drives, { file: likes } = world.grown.drives ?? {}, lived = this.#mind.lived() ?? now
      const wants = memory.wishes.open.map(w => `${memory.wishes.say(w, s.born)}${turns ? ` ${memory.wishes.went(w, lived, from - (s.away ?? 0))}` : ''}`), work = memory.wishes.working, open = begun(s, now), cares = [...(world.grown.ties?.forNight(s, now) ?? []), ...(world.grown.by('pets', p => p.forNight(now)) ?? [])], felt = world.grown.needs?.forNight(from, now, s, world.grown.ties?.bed(s)) ?? []
      // Not with describe(): a thought can be on its way, and what that one was told must stay as it is. His body is at now, for each change of the world comes after its last step.
      const sense = grows('sense'), present = sense ? [...new Set([...presentOf(world), woodFor(world)])].filter(l => l !== undefined) : [], seen = sense ? [...liesOf(s), ...this.#keeps()] : []
      const home = grows('home') ? homeForNight(s, now) : [], house = grows('order') ? houseOf(s) : undefined, place = house ? placeNow(s, house) : [], wanted = world.grown.by('order', p => p.forNight(s)) ?? [], left = this.#mind.begun(present, open, sense ? memory.wishes.open : [work])
      const wise = world.grown.part<Wisdom>('wise'), grade = wise?.gradeOf() ?? 0, tallies = new Map((world.grown.by('wise', p => p.talliesOf()) ?? []).map(o => [sayable(o.key), o])), over = this.#mind.days?.over(s, a.start, memory.last?.start)
      const wondered = world.grown.by('interest', p => p.forNight()) ?? [], seeds = world.grown.by('interest', p => p.seeds(this.#held(all.map(e => e.text)))) ?? []
      world.grown.by('better', p => p.tidy(new Set(memory.wishes.open.map(w => w.id))))
      const bothers = world.grown.by('better', p => p.forNight()) ?? [], changes = world.grown.by('better', p => p.working()) ?? []
      const between = world.grown.by('between', p => p.forNight()) ?? [], away = world.grown.by('between', p => p.away(memory.people.all)) ?? []
      const words = [memory.self && `Who you are, in your own words:\n${memory.self}`, old.length && `Older memories:\n${old.join('\n')}`, wants.length && `What you want:\n${wants.join('\n')}`, work && memory.wishes.sayPlan(work), present.length > 0 && `How it is with you now:\n${[...present, ...(wise ? [`It is ${seasonOf(now, s)}.`] : [])].join('\n')}`, home.length > 0 && `Your home:\n${home.join('\n')}`, place.length > 0 && `${NOW_HERE}\n${place.join('\n')}`, wanted.length > 0 && `${WANTED}\n${wanted.join('\n')}`, left.length > 0 && `What you have begun:\n${left.join('\n')}`, seen.length > 0 && seen.join('\n'), ...(turns ? [filledToday(s, from), newToday(s, likes!, from), [likedActs(likes!).length && `${AFTER_THIS}${inWords(likedActs(likes!).map(k => verb(k)!))}.`, memory.tastes.words(false)].filter(Boolean).join('\n')] : [memory.tastes.words()]), bothers.length > 0 && `What bothers you, because it comes again:\n${bothers.map(o => `${o.name}: ${o.text}`).join('\n')}`, changes.length > 0 && `What you want to be different:\n${changes.join('\n')}`, strongest.length > 0 && `The strongest of your day:\n${strongest.join('\n')}`, cares.length > 0 && `What you look after:\n${cares.join('\n')}`, (between.length > 0 || away.length > 0) && `Between you and others:\n${[...between, ...away.map(p => `${p.name} is not here now.`)].join('\n')}`, felt.length > 0 && `How your body was today:\n${felt.join('\n')}`, `Your day:\n${day.join('\n')}`, over, tallies.size > 0 && `What your days have shown:\n${[...tallies].map(([name, o]) => `${name}: ${sayable(o.text)}`).join('\n')}`, this.#hands(from), wondered.length > 0 && `What you wonder about:\n${wondered.map(o => `${o.name}: ${o.text}`).join('\n')}`, seeds.length > 0 && `What held you more than once:\n${seeds.map(o => `${o.name}: ${o.text}`).join('\n')}`, s.body.fear >= 25 && (s.body.fear >= 50 ? 'You fell asleep with a deep fear in you, and your heart still beats fast.' : 'You fell asleep uneasy.'), 'You are asleep. This was your day, and now you dream.'].filter(Boolean).join('\n\n')
      const schema = formFor({ needs: !!world.grown.needs, turns, ...(wise && { wise: { tallies: tallies.size > 0, grade, seeds: wondered.length + seeds.length > 0, bothers: bothers.length > 0, away: away.map(p => p.name) } }), ...(house && { place: whereAt(house) }) }), ask = (more: boolean, by = model) => ({
        model: by, max_tokens: more ? LONG_ANSWER : 8000, system: this.#mind.first(wise ? world.grown.by('wise', p => p.rulesOf()) : this.#mind.days?.rules), thinking: { type: 'adaptive' as const, display: 'summarized' as const },
        output_config: { effort: more ? 'high' as const : 'low' as const, format: { type: 'json_schema' as const, schema } }, messages: [{ role: 'user' as const, content: words }],
      })
      // With "sense" the night thinks longer over his day, but only in the first try: one that took too long would take too long again. When its longest answer does not fit under the limit of the day it is a short one, then one of the model of the day, and then nobody dreams before there is new money.
      const body = sense ? [...(night.paid || night.failed ? [] : [ask(true)]), ask(false), ask(false, this.#o.model)].find(p => purse.today + mostFor(p) + (world.busy ? this.#mind.dearest() : 0) <= purse.limit) : ask(false)
      if (!body) { night.next = now + AGAIN.at(-1)!; return }
      model = body.model
      const m = await client.messages.create(body).catch((e: unknown) => { this.#mind.notRead(e, past.map(m => m.id)); throw e })
      this.#mind.wasRead()
      const usd = priceOf(model, m.usage)
      purse.pay(usd)
      night.paid++
      if (world.state.died || (world.state.back.at(-1)?.at ?? 0) > now) return
      if (m.stop_reason === 'refusal') this.#mind.refused(past.map(m => m.id))
      if (m.stop_reason !== 'end_turn') throw new Error(`The dream ended with ${endOf(m)}`)
      const d = JSON.parse(m.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('')) as { dream: string; stays: string[]; i_am: string; wishes?: { number: number; wish: string; is: string; when?: string; steps?: { step: string; done: boolean }[]; work_on?: boolean }[]; no_longer_true?: { number: number; found: string }[]; proved?: { key?: unknown; words?: unknown }; wonders?: { key?: unknown; words?: unknown; question?: unknown }; change?: { key?: unknown; why?: unknown; wish?: unknown; steps?: unknown }; to_somebody?: { who?: unknown; words?: unknown }; my_place?: unknown } & Wanted
      const dream = cut(d.dream.trim(), 1500), i_am = cut(d.i_am.trim(), 1500), who = i_am.length * 5 < memory.self.length ? '' : i_am, awake = wordsIn([words, ...all.map(e => e.text)].join('\n')), dreamt = wordsIn(dream), stays = d.stays.map(t => cut(t.trim(), 300)).filter(t => t && !onlyDreamt(wordsIn(t), dreamt, awake)).slice(0, 8), here = this.#mind.here()
      // First what ends, then what changes, then what is new: so there is room for it. A change of a wish that he does not have is a new one.
      const kinds = (d.wishes ?? []).slice(0, 2 * MOST_OPEN).map(n => (n.is === 'changed' && !memory.wishes.find(n.number) ? { ...n, is: 'new' } : n)), turn = (is: string) => ['changed', 'new'].indexOf(is)
      const wishes = kinds.sort((a, b) => turn(a.is) - turn(b.is)).flatMap(({ number, wish, is, steps = [], work_on = false, when: words = '' }) => {
        const when = world.grown.needs ? words.trim() : ''
        const plan = steps.map(p => ({ text: p.step, ...(p.done && { done: true as const }) })).filter(p => p.text.trim()), text = wish.trim() // a new one is new, whatever its number. But a plan can be for one that he has
        const w = is === 'new' ? (plan.length || when ? memory.wishes.same(text) : undefined) : memory.wishes.find(number)
        if (w && (is === 'came true' || is === 'could not be' || is === 'let go')) this.#mind.end(w, is)
        else {
          const other = w && text && text !== w.text, on = w ?? (is === 'new' && text && !memory.wishes.same(text) ? memory.wishes.add(text, when, now, s.born, s.away) : undefined)
          if (!on || (w && !other && !plan.length && !work_on && !when)) return []
          if (w && (other || when)) memory.wishes.change(w, other ? text : undefined, when && !(eachOf(when) && !w.each && memory.wishes.full(when)) ? when : undefined, now, s.born, s.away)
          const may = grows('turns') && memory.wishes.mayLead(on, this.#mind.lived(), !w), leads = grows('turns') ? (work_on || !memory.wishes.front) && may : work_on || !memory.wishes.working
          if (plan.length) memory.wishes.plan(on, plan, leads, this.#mind.lived())
          else if (work_on && on.plan && (leads || !grows('turns'))) memory.wishes.workOn(on, grows('turns') ? this.#mind.lived() : undefined)
          this.#mind.means(on)
          if (plan.length) return [`A plan for "${on.text}": ${on.plan!.map(p => `${p.text}${p.done ? ' (done)' : ''}`).join('; ')}`]
        }
        return [`${is === 'new' ? 'A new wish' : is === 'changed' ? 'A wish changed' : is === 'came true' ? 'A wish came true' : is === 'could not be' ? 'A wish could not be' : 'Let go of a wish'}: ${w?.text ?? text}${when && ` (${when})`}`]
      })
      // What he found instead must be from this day, and not from the dream.
      const today = wordsIn(all.map(e => e.text).join('\n')), wrong = (d.no_longer_true ?? []).flatMap(({ number, found }, i, l) => {
        const m = beliefs[number - 1], text = cut(found.trim(), 200), has = wordsIn(text)
        return m && text && l.findIndex(o => o.number === number) === i && !onlyDreamt(has, dreamt, awake) && [...has].some(w => today.has(w)) ? [{ m, found: text }] : []
      })
      memory.night(a.start, now, dream, who, [...stays.map(text => ({ ...here, place: '', text, kind: 'night' as const, strength: 0.6 })), ...(dream ? [{ ...here, place: '', text: dream, kind: 'dream' as const, strength: 0.12 }] : [])], wrong) // a dream fades soon
      const known = (t: string) => isKnown(t, dreamt, awake), rule = tallies.get(String(d.proved?.key ?? '').trim().replace(/:$/, '')), says = typeof d.proved?.words === 'string' ? d.proved.words : '', about = rule && wordsIn(`${rule.key} ${rule.text}`)
      if (rule && [...wordsIn(says)].some(w => about!.has(w)) && known(says) && world.grown.by('wise', p => p.prove(rule.key, says))) wishes.push(`A rule of his own: ${says}`) // it must speak of what happened, and wise.ts looks at the rest
      const { key: about_, words: his, question } = d.wonders ?? {}, held = typeof about_ === 'string' ? [...wondered, ...seeds].find(o => o.name.toLowerCase() === about_.trim().replace(/:$/, '').toLowerCase()) : undefined
      if (held && typeof his === 'string' && typeof question === 'string' && world.grown.by('interest', p => p.choose(held.key, his, question, known, wordsIn([this.#mind.first([]), ...present, ...left, ...seen, ...s.events.map(e => e.text), ...memory.moments.filter(m => m.kind === 'happened').map(m => m.text)].filter(t => !/\b(said|asked|wrote|voice|letter)\b|"/i.test(t)).join('\n'))))) wishes.push(`He wonders about ${held.name}: ${question}`)
      const { change } = d, named = change && bothers.find(o => o.name.toLowerCase() === String(change.key ?? '').trim().replace(/:$/, '').toLowerCase()), idea = named && typeof change.wish === 'string' ? world.grown.by('better', p => p.fits(named.key, change.wish as string, known)) : undefined
      if (named) {
        const had = idea ? memory.wishes.same(idea) : undefined, steps = Array.isArray(change!.steps) ? change!.steps.filter((t): t is string => typeof t === 'string' && !!t.trim()).map(t => ({ text: t })) : []
        const w = idea && (steps.length || had?.plan?.length) ? had ?? memory.wishes.add(idea, '', now, s.born, s.away) : undefined // without a step he could never work on it
        if (w) {
          if (steps.length && !had?.plan?.length) memory.wishes.plan(w, steps, memory.wishes.mayLead(w, this.#mind.lived(), !had), this.#mind.lived())
          this.#mind.means(w); world.grown.by('better', p => p.wants(named.key, w.id, w.text))
        }
        wishes.push(`${w ? 'He wants to change' : 'Nothing came of his idea to change'} ${named.name}: ${w?.text ?? cut(String(change!.wish ?? ''), 300)}${typeof change!.why === 'string' ? ` Why it is so, as he sees it: ${cut(change!.why.trim(), 300)}` : ''}`)
      }
      const letter = d.to_somebody && world.grown.by('between', p => p.finds(d.to_somebody!.who, d.to_somebody!.words, memory.people.all, known))
      if (letter) wishes.push(letter)
      for (const t of world.grown.by('order', p => p.takes(d.my_place, s, now)) ?? []) wishes.push(`His place: ${t}`)
      for (const t of this.#mind.days?.leaves(d, a.start, now, grade, known) ?? []) wishes.push(`For the day: ${t}`)
      this.#mind.over()
      const step = journal.write({
        ...here, kind: 'dream', text: dream, stays, who, wishes, usd, model, stop: m.stop_reason, first: true,
        thinking: m.content.flatMap(b => (b.type === 'thinking' && b.thinking.trim() ? [b.thinking.trim()] : [])).join('\n\n'),
        tokens: { new: m.usage.input_tokens, cached: m.usage.cache_read_input_tokens ?? 0, out: m.usage.output_tokens },
      })
      journal.keepRaw(step, [words], d)
    } catch (e) { night.next = world.now() + AGAIN[Math.min(night.failed++, AGAIN.length - 1)]!; this.#mind.trouble('A dream failed', e) } finally { this.#dreaming = false; free() }
  }

  /** What he knows of his food, for the plan of the night: what he left is bad by now, and what he wants to dry stays as it is and is still good. The second one only when his wishes speak of it, and of food that he saw in the last day: how the rest is now he cannot know. */
  #keeps(): string[] {
    const { world, memory } = this.#o, s = world.state, now = world.now(), { needs } = world.grown, seen: Kept[] = foodHeaps(s, needs?.stores), wants = memory.wishes.open.flatMap(w => [w.text, ...(w.plan ?? []).filter(p => !p.done).map(p => p.text)]).filter(t => /\b(dry|dries|dried|drying)\b/i.test(t)).join(' ').toLowerCase(), by = new Map<string, string>()
    for (const g of [s.carry, ...seen.filter(h => now - (h.at ?? now) < DAY).map(h => h.has)]) for (const [k, b] of Object.entries(g)) if (wants.includes(plainOf(k)) || wants.includes(stuff(k).one)) for (const f of [firmOf(k, b), goodOf(k, b)]) if (f && !by.has(f.key)) by.set(f.key, f.text)
    return [...needs?.goneBad(s, now) ?? [], ...by.values()]
  }

  /** What of his own days can say what held him, for interests.ts. texts: his day. */
  #held(texts: readonly string[]) {
    const { memory, journal } = this.#o
    return {
      said: texts.filter(t => /^(To yourself|You said|You thought|Your diary|You kept): /.test(t)).map(t => t.replace(/^[^:]+: /, '')), likes: new Set(memory.tastes.clear().filter(t => t.told === 1).map(t => t.key)), tried: triedIn(journal, this.#o.world.state.born),
      dropped: memory.wishes.all.flatMap(w => [...(w.is === 'dropped' ? [w.text] : []), ...(w.plan ?? []).filter(p => p.gone).map(p => p.text)]).slice(-20),
    }
  }
  /** What his paws did with this day, and the step of his plan that stays open. Only with his drive. from: since when the day goes. */
  #hands(from: number): string {
    const { world, memory } = this.#o, { drives } = world.grown, s = world.state
    if (!drives) return ''
    // The state holds his last 200 events, and his memory the day. In an old life nothing is written down yet, and then his memory has to say it.
    const { last } = drives.file, all = [...memory.moments.filter(m => m.kind === 'happened' || m.kind === 'small'), ...s.events, ...(last ? [last] : [])].sort((a, b) => a.at - b.at)
    return [paws(all.filter(e => e.at >= from), last ? { ...last, sure: true } : all.findLast(e => fromPaws(e.text)), s.born, world.state.activity.kind === 'sleep' ? world.state.activity.start : world.now()), grows('turns') ? '' : staysOpen(drives, memory.wishes.working, this.#mind.lived()!)].filter(Boolean).join('\n')
  }
}
