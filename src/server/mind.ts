import type Anthropic from '@anthropic-ai/sdk'
import { HAND_MARKS } from '../shared/hand.ts'
import { placesFrom } from '../shared/seen.ts'
import { DAY, dayNumber, dayOf, HOUR, hourOf, MINUTE } from '../shared/clock.ts'
import { feelingOf, funAt } from '../shared/state.ts'
import { grows } from '../shared/grow.ts'
import { plainOf } from '../shared/craft.ts'
import { distanceTo, type Built } from '../shared/made.ts'
import { BAD_TIME, NEED_KEYS } from '../shared/need.ts'
import { deeds, fromPaws, isDeed, isSpeech } from '../shared/speech.ts'
import { BIRDS } from '../shared/animals.ts'
import { rainAt, sunAt } from '../shared/seasons.ts'
import { Acts, LOOKS, NO, UNSURE } from './acts.ts'
import { ahead, aheadWords, without } from './ahead.ts'
import { begun, called, farOf } from './begun.ts'
import { byFire, isDue, jobNeeds, liesOutside, ofToday } from './evening.ts'
import type { Lore } from './lore.ts'
import { endOf, hasPrice, priceOf, worst, type Purse } from './cost.ts'
import { DayList } from './daylist.ts'
import { KNOWS } from './death.ts'
import { aside } from './faults.ts'
import { lately } from './diary.ts'
import { Dreams } from './dreams.ts'
import { didIt } from './idle.ts'
import { Inner } from './inner.ts'
import { KNOWS_MAKING, KNOWS_TONGUE, knowsNow } from './knows.ts'
import type { Journal, Step } from './journal.ts'
import { ALL_FOR_FIRE, lean, presentAt, type Heard } from './present.ts'
import { LONG_ANSWER, NEAR_LIMIT, SHORT_MONEY, whyBored, whyLong } from './long.ts'
import { alike, words as wordsIn } from './alike.ts'
import { sameThing } from './didof.ts'
import { buildingOf, namesWork, promises, serves } from './chosen.ts'
import type { Memory } from './memory.ts'
import { ALL_TOOLS, INSIDE, toolsFor } from './mind-tools.ts'
import { THOUGHT, UNCLEAR } from './night.ts'
import { asItWas, changes, Rounds, type Left } from './rounds.ts'
import { animalsIn, spokeTo } from './spoke.ts'
import { cut, saidLine, SPEAKS, whole, type Speech } from './speech.ts'
import { dayGone, dreamCost, gapAfter, LEFT, notHis, STOPPED, stopsChain, type Last } from './pace.ts'
import { HEAD, lastWords, outcomes, TalkFile, type Held, type LastWords } from './talk.ts'
import { putsAway, STAYS, staysHere } from './spots.ts'
import { BEFORE, beforeIn, listIn, REST, THEN, TOMORROW } from './then.ts'
import { unsaved } from './keep.ts'
import { LOOK_AFTER } from './usual.ts'
import { BRING, wanted } from './bring.ts'
import { triedIn } from './tried.ts'
import { NOT_IN_IT, withoutNearest } from './sights.ts'
import { ended } from './vain.ts'
import { aboutNeed, ending, kept, LONG_WORK, markEnds, markHours, markWaits, nextOf, nowOf, openStep, SHORT, type Wish } from './wishes.ts'
import type { World } from './world.ts'

export { ALL_TOOLS } // tools/golden.ts also runs inside an old program, and that has the list here

export type Client = { messages: { create(p: Anthropic.MessageCreateParamsNonStreaming): Promise<Anthropic.Message> } }
export type Options = { world: World; client: Client; purse: Purse; see: () => Promise<Buffer>; name?: string; model: string; gap: number; near?: number; memory: Memory; journal: Journal; dreams?: string; long?: boolean | ((usd: number) => boolean); mornings?: boolean; bored?: boolean | ((usd: number) => boolean) } // dreams: the model for the night. Without it, the same as by day. long: false when it never thinks by day, or a question if there is money for it. mornings: false when it thinks only after tries that came to nothing, and then its words stay in his memory. bored: the same for a long thought when he is truly bored. It is off when nothing is said, and it needs his drive

/** What a grown one knows of the year. A fact, no advice. */
const YEAR_GOES = ' The year goes round: spring, summer, autumn, winter, and then spring again. In winter it is cold, snow lies on the ground, and almost nothing grows.'
/** What is true about what reaches him. Not an instruction. */
export const FACTS = ' You have the body of a raccoon, with dark grey fur, a ringed tail and paws that feel every small thing. You walk on two legs, you think and speak, and your paws can hold and make things. You live outside, between trees, grass and water. Your body needs water, food, warmth and sleep. Your days are your own. What reaches you is what you see, hear, smell, feel and remember yourself, and somebody else speaks only where it says so. What you do not say out loud is only a thought. It makes no sound, and nobody waits for it.' + YEAR_GOES + KNOWS + KNOWS_MAKING
/** True at all times. He hears it only with "pace", where a row of acts stops when something comes between. */
export const IN_A_ROW = ' In one moment you can do some things one after the other.'
/** The same with "sense": his body has always done it so. */
export const EACH_BEGINS = ' Each one begins when the one before it is over, at the place where you are then.'
/** With "rows" it says how a piece of work goes in one thought. It takes the place of IN_A_ROW. */
export const ROWS = ' What you have in mind you do in one go. When you walk somewhere, you know what you go there for, and you do that when you are there, one act after the other. Only when something comes between, or one of the acts does not work, you stop there.'
/** With "voice": how he talks and thinks. It stands before his rules, and in the first text of his nights too. */
export const VOICE = "You live alone out here, and you talk the way you think: rough, short, half a sentence when half is enough. You say I'm, don't and can't. You grumble about the cold, the wet, your back and your empty belly. When something goes wrong or hurts, a curse comes out loud before anything else, shit or damn or bloody hell, at the rain, the wood or your own paws. When something goes right at last, that comes out loud too. Tired, you have two words. Glad, you talk too much. Hurt or afraid, you make no jokes. You are kind, but it comes out sideways. When all is quiet you mostly say nothing, or you mutter, sigh or laugh. You do not greet everybody, and you do not say a thing twice. You never swear at somebody who comes to see you, and you never talk down on a kind of people. What you do, plan and keep you name plainly, so that you understand it later. Your old thoughts and what you kept sound stiffer than you do."
/** His own rules stand behind all that is true for everybody. Only with "wise". */
export const RULES = 'What you have found out in your life, in your own words:'
/** How Claude is asked. A new try is only for live(): it waits longer each time, and the purse counts each one. */
export const CONTACT = { timeout: 120_000, maxRetries: 0 }
const YESTERDAY = 8 // so many moments of the day before stand at the beginning of a conversation
const OWN_TIME = /^day \d+,? (?:(?:early|late|deep|in|the|middle|of) )*(?:morning|midday|day|afternoon|evening|night): /i // he often begins a thought with the time, and it stands there already
const FIRST_WAIT = 60_000 // after a thought that failed. Each one more in a row doubles it
const SLOW = 60_000 // a thought takes some seconds. After this time something is wrong
const ALONE = 10 * 60_000 // so long a thought waits for what his body does alone. The longest way of it takes about half of that
const UNREAD = 3 // so many requests in a row that Claude could not read. After them something in the words can be the reason
// Many things give 400: a closed account, no money, a picture, a request that is too long. Only these can come from the words in it.
const OF_WORDS = /valid JSON(?! schema)|surrogate|utf-?(8|16)|unicode|invalid character|control character|content filter/i
const ofWords = (e: unknown): e is Error => e instanceof Error && (e as { status?: number }).status === 400 && !(e as { errorCode?: string | null }).errorCode && OF_WORDS.test(e.message) && !/image/i.test(e.message)
/** Requests in a row that Claude could not read, and what was left out of them. level: from 1 to ALL. over: the words were not the reason, so nothing is left out any more until an answer comes. */
type Row = { unread: number; level: number; over: boolean; events: string[]; moments: number[]; held?: Held }
const newRow = (): Row => ({ unread: 0, level: 0, over: false, events: [], moments: [] }), ALL = 3
const SILENT = 3 // so many empty answers in a row can be quiet moments. After them it is a fault, and his body waits
const LONGER = 6_000 // tokens: when so much came after its first request, the conversation starts again from the diary and the last events. A late life begins with more, and must not start again each time
const LONGEST = 24_000 // the same with "sense": a restart costs him what he was about to do
const HALF_WAY = 'You began to fetch it, and you did not come to the end of it.'
const QUIET_GOES = 40, SAME_WORK = 3 // so many goes back his last words are looked for, and so many goes without words still belong to the ones before them
const WORDS_LAST = 4 * HOUR, WORDS_LONG = 400 // so long his last own words go over to the next conversation, and so many letters of them
/** With "sense" he thinks a little more. One level for all his thoughts of the day: another one would make the cache worth nothing. */
const effort = () => (grows('sense') ? 'medium' as const : 'low' as const)
const MOST_OUT = 16_000 // tokens of one answer
/** The most that his next thought can cost, in dollars: a conversation grows by LONGEST at most, and then comes one more look. With "sense" his day ends when this does not fit under the limit any more. began: tokens in its first request, 0 when nobody knows. */
export function dearest(model: string, began = 0): number { const all = (began || 15_000) + LONGEST + 5000; return priceOf(model, { input_tokens: 0, cache_creation_input_tokens: all, cache_creation: { ephemeral_1h_input_tokens: all }, output_tokens: MOST_OUT } as Anthropic.Usage) }
const FOOD_PLAN = 2 * HOUR // so long the same short plan for food does not come again when he is not hungry. Only with "turns"
const PLAN_AGAIN = 3 * HOUR // so long after he last saw his plan he sees it again. A new conversation begins with it
const oslo = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Oslo', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })

const ONE_FIRE = /^The fire (?:burns|is out) \(/, RAW_FISH = / Raw fish can make a belly ill, and fish from (?:a|the) fire does not\./ // as describe() says it
// What the animals, the seasons and the letters leave in him.
const WILD_MARKS: [RegExp, number][] = [[/^Saw that .+ stays beside him$/, 0.9], [/^Saw that the (dog|cat|hen|pig|cow|horse) is gone$/, 0.7], [/^(Stroked the|Saw that .+ came to meet him$)/, 0.3], [/^Something new lies/, 0.35], [/comes through the grass|sits down beside you|^Named the|^Saw .*(fly off|bring|the place of|young|asleep in|run away)/, 0.5], [/^Saw (a|the) |^(Climbed up to|Shook the tree)/, 0.35], [/ate the fruit|rolled up into a ball|^A rainbow|^Snow falls/, 0.4], [/^It is (spring|summer|autumn|winter)|^The full moon|jumps out of the water/, 0.25], [/^The grass is white and stiff|^The dark comes earlier|^Your breath stands white|^Many leaves have fallen|^There are fewer/, 0.4]]
// What happens to him without a choice becomes a memory by itself.
const MARKS: [RegExp, number][] = [...HAND_MARKS, [/^Was \w+ until it hurt/, 0.7], [/^Was almost dead/, 1], [/^Was in danger from/, 0.9], [/^Was (out of danger|alive and out)/, 0.7], [/^Drew a picture/, 0.45], [/^Was well after eating/, 0.55], [/^Became ill|burned|^Got a small wound/, 0.5], [/^Found out how/, 0.55], [/^(Found out that|The dam broke|The tower of stones fell|Found the .+ again that the water took)/, 0.4], [/^(Came to|Opened an old|Broke an old|Found (something|an iron key|a piece of a plate)|Dug something|Got an axe head)/, 0.6], [/^(Saw (smoke|old cuts|footprints|feathers|new flowers)|Put the pieces of a plate|Put strange seeds|Knocked on a standing|Left the print|Played on a wooden)/, 0.4], [/^Planted/, 0.3], [/^Built/, 0.45], [/^Made a fire/, 0.35], [/^Cooked/, 0.25], [/^A mailbox/, 0.5], [/^Went behind a tree/, 0.1], ...WILD_MARKS, [/^Fell asleep on the ground/, 0.25]]
// How near death was, he does not forget.
const DEEP = /^Was (almost dead|in danger from|alive and out of danger)/
// What each day has: what he did and what he noticed. Not how he got up and lay down, and not what he said or wrote, because that stands in other places.
const SMALL = /^(?!(Woke up|Went to sleep|Fell asleep|Stood up|Walked to another spot|Walked a part|Used the latrine|Relieved|Said|Wrote|Kept a thought|Left a text|Read a letter|Died of|Something you wanted)\b)/
const BY_ITSELF = /^(Was (almost dead|in danger|out of danger|alive)|Died of|Woke up|Became ill|Was well again|The cover of the shelter burned|Went behind a tree|Fell asleep|Went to sleep)/
const clean = (m: Anthropic.MessageParam) => (m.content as Anthropic.ContentBlockParam[]).map(b => (b.type === 'image' ? '[a picture of what he sees]' : b.type === 'tool_result' ? { result_of: b.tool_use_id, text: b.content } : b.type === 'text' ? b.text : b))

// "Was anybody unkind?" has no word in common with what the unkind one said.
const ASKS_HARM = /\b(unkind|rude|mean to|nasty|cruel|unfriendly|not (nice|kind|friendly))\b/i, HARM = /\b(stupid|ugly|idiot|hates?|nobody likes|unkind|rude|cruel|insult\w*|shouted|it (stung|hurt))\b/i
// What only looks changes nothing, also when it works.
const MAKES = new Set(['try', 'go_on', 'draw', 'write_text', 'water_plants'])
const MOVED = /^(Hung|Laid down|Put|Picked up|Gathered|Took)\b/
/** Only the names of what moved: "the wooden whistle", without the word for the act and without the place. */
const movedIn = (news: readonly string[]) => news.find(t => isDeed(MOVED, t))?.replace(MOVED, '').replace(/ (?:on|in|into|at|from|under|beside|by|near|to|off|out|over|there|apart)\b.*$/, '')
const FULL = 'You cannot carry more.'
// His eyes: after so many pictures in a row that failed, over so long, he goes on without one. Then the next tries are on the side, so apart.
const BLIND = { after: 3, over: 3 * 60_000, again: 5 * 60_000 }
const MIST = 'Your eyes are tired, and nothing that you see has clear edges.', CLEAR = 'Your eyes see clear edges again.'
// Only with "turns": what he knows of food, which can wait until he is hungry; a wish that comes to him; and a find or an animal that he has just met.
export const FOOD_LORE = /^(?:You know a way with what you have here: food that stays good \([^()]*\)\.|Of all that you have eaten\b|You have eaten [^.]* before, and you were well after it\.$)/, WISH_COMES = /^(?:A wish of yours comes to your mind: |This is a moment that you meant for a wish of yours: |You meant this for each |It is \w+\. You meant this )/
const MEETS = /^(?:Animals near you: |Something new lies |A rainbow )|^The (?:\w+ )?(?:hedgehog|fox|hare|squirrel|deer|owl|duck|cat|dog|hen|pig|cow|horse)\b/
const NOTHING_CAME = /^(Tried (something|to )|Caught no fish)/

/** What he said to himself, and what really came of it when his act did not work, was a try or was a meal, or when he looked closely and a thing was not there. Without this, a plan in his head becomes a memory of something that he did. */
function selfLines(j: Step): { at: number; text: string }[] {
  const self = (j.self ?? []).map(text => `To yourself: ${cut(text, 600)}`), not = (j.did ?? []).filter(d => d.result && !INSIDE.has(d.name) && (LOOKS.has(d.name) ? /\. There is no /.test(d.result) : d.ok === false || d.name === 'try' || d.name === 'eat' || NO.test(d.result) || /gave way|found no way/.test(d.result))).map(d => cut(d.result!, 200))
  if (not.length && !self.length && grows('quiet')) { const came = [...new Set(not)].filter(t => t !== STOPPED && t !== LEFT); return came.length ? [{ at: j.at, text: came.join(' ') }] : [] } // he did it without a word, and what came of it stands alone
  if (not.length) self.push(`${self.pop() ?? 'You tried something.'} What came of it: ${[...new Set(not)].join(' ')}`)
  return self.map(text => ({ at: j.at, text }))
}

/** He made or built a thing in this act: which of the tries that came to nothing were for it? Only those that began to be this thing. What he tried with the same stuff can have been for another one. */
function solved(news: readonly string[]): ((found: string) => boolean) | undefined {
  const made = news.map(t => /^(?:Made|Built) (?:a thing: )?(?!a fire$)(.+)$/.exec(t)?.[1]).find(Boolean)
  return made ? found => { const thing = /\bIt begins to be (.+?)\. (?:Then|But)\b/.exec(found)?.[1]; return !!thing && sameThing(thing, made) } : undefined
}

/** The thought that goes with an act, and the act without it. */
const thoughtIn = (input: unknown) => { const t = (input as Record<string, unknown> | null)?.[HEAD]; return typeof t === 'string' ? t.trim() : '' }
const actIn = (input: unknown): Record<string, unknown> => { const { [HEAD]: _, [THEN]: _then, [BEFORE]: _before, ...rest } = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>; return rest }

/** One act of an answer. of: the thought of the call that it is a part of. more: its list had more. eve: he does it before he lies down, only with "evening". */
type Call = { id: string; name: string; input: unknown; of: string; more: boolean; eve?: true }

export class Mind {
  #o: Options
  #talk: Anthropic.MessageParam[] = []
  #results: Anthropic.ToolResultBlockParam[] = []
  #seen = ''
  #told = new Set<number>() // the memories that are in this conversation already
  #newDay = false
  #file: TalkFile
  #system = '' // the first text of this conversation
  #tools: Anthropic.Tool[] = [] // what he can do in this conversation
  #known = new Set<string>() // the people who are in this conversation already
  #lines = new Set<string>() // what he was told last. The same line again is not news
  #day = 0 // the day on which he last saw all his wishes
  #at = 0 // when the last thought was
  #began = 0 // tokens in the first request of this conversation
  #days: DayList | undefined // his rules of this day, and what he wants of it. Only with "wise"
  #planned = 0 // when he last saw his plan, or wrote it
  #tries = 0 // thoughts in a row in which something did not work, and nothing was made
  #last: Last | undefined // what the last thought came to, for the rest after it. Only with "pace"
  #rounds: Rounds // where his stuff lay after his last acts. Only with "pace"
  #still = 0 // looks in a row with nothing new in them
  #fresh = 0 // new lines in this look
  #ahead: number | undefined // his last thought stands in the future, because a clock was put back. Then the rest counts from here
  #kept: number[] = [] // what he kept on purpose in this thought
  #inner: Inner
  #dreams: Dreams
  #acts: Acts
  #words: LastWords | undefined // his last own words, when the conversation started again. Only with "sense"
  #sights = new Set<string>() // the places and the kinds of things that he has seen in this conversation. Only with "sense"
  #before: string[] = [] // what came of his last acts, when the conversation started again before he was told
  #then: (() => void)[] = [] // what is only true when this look has reached him
  #refused = 0 // answers in a row that Claude refused
  #rows = { thought: newRow(), dream: newRow() }
  #silent = 0 // answers in a row with nothing in them
  #left = { events: new Set<string>(), moments: new Set<number>() } // what is not sent again, because an answer to it was refused
  #ending = false // the program ends: nothing new begins, and what is cut now is no fault
  #open = 0 // thoughts and dreams that are not on the disk yet
  #closed = () => {}
  failed = 0 // thoughts in a row that did not work
  unseen = 0 // pictures in a row that failed
  #mist = { on: false, told: false, since: 0, next: 0, tries: false } // he goes on without pictures. told: he knows of it

  constructor(o: Options) {
    for (const m of [o.model, o.dreams ?? o.model]) if (!hasPrice(m)) throw new Error(`No price for the model "${m}", so the daily limit could not work`)
    const { world, memory } = o
    this.#o = { ...o, client: { messages: { create: async p => o.client.messages.create(whole(p)) } } } // each thought and each dream goes through here
    this.#inner = new Inner(world, memory)
    this.#rounds = new Rounds(memory.wishes.best)
    world.startName(o.name)
    world.on('law', (l: { id: string }) => o.journal.write({ ...this.#here(), kind: 'event', text: 'A law answered a try', law: l.id }))
    if (grows('wise')) this.#days = new DayList(memory.dir)
    world.on('wentBack', (now: number, by: number) => { memory.wentBack(now, by); this.#days?.wentBack(now, by) })
    world.on('event', (text: string) => this.#notice(text))
    world.on('habit', (text: string) => { this.#told.add(memory.keep({ ...this.#here(), text, kind: 'happened', strength: 0.35, held: true }).id); o.journal.write({ ...this.#here(), kind: 'event', text }) })
    world.on('heard', (s: Speech) => { if (s.name) { const p = memory.people.hear(s.name, s.at); world.grown.by('between', b => b.heard(p, s.at)) } })
    this.#acts = new Acts(this.#o, {
      here: () => this.#here(), told: id => { this.#told.add(id) }, kept: id => { this.#kept.push(id) }, lived: () => this.#lived, planned: at => { this.#planned = at },
      means: w => this.#means(w), marks: w => this.#marks(w), trouble: (what, e) => this.#trouble(what, e),
    })
    this.#dreams = new Dreams(this.#o, {
      days: this.#days, left: this.#left, ending: () => this.#ending, holds: () => this.#holds(), dearest: () => this.#dearest, lived: () => this.#lived, here: () => this.#here(), first: rules => this.#first(rules),
      selfLines, leavesMark: text => MARKS.some(([r]) => r.test(text)), begun: (stands, open, wishes) => this.#begun(stands, open, wishes), means: w => this.#means(w), end: (w, is) => this.#acts.end(w, is),
      notRead: (e, sent) => this.#notRead(e, 'dream', [], sent), wasRead: () => this.#wasRead('dream'), refused: sent => { this.#leaveOut([], sent, ++this.#refused) },
      over: () => { this.#refused = 0; this.#newDay = true; this.#file.drop() }, trouble: (what, e) => this.#trouble(what, e),
    })
    world.on('change', () => { if (world.state.activity.kind === 'sleep') void this.dream() })
    this.#sort()
    this.#file = new TalkFile(memory.dir, [o.model, ALL_TOOLS, grows('sense') ? `${knowsNow(FACTS)}${EACH_BEGINS}${grows('rows') ? ROWS : ''}${grows('voice') ? VOICE : ''}${(['knack', 'quiet', 'between', 'idle'] as const).filter(grows).map(g => ` ${g}`).join('')}` : FACTS, ...(grows('evening') ? ['evening'] : [])]) // these words change only his tools
    this.#resume()
    this.#marks(...memory.wishes.open) // which steps wait or are over is no part of the saved plan, and the windows ask for the open step before his next thought
    const held = this.#file.held() // the program ended while words were left out. Nobody knows if they were the reason
    if (!held) return
    this.#hears(held.unheard)
    if (held.thought === world.state.lastThought && (held.thought ?? 0) >= this.#woke) { this.#at ||= world.now(); this.#before = [...held.before.filter(b => !this.#before.includes(b)), ...this.#before]; this.#save() }
    this.#release()
  }
  #resume() {
    const { world } = this.#o, t = this.#file.load()
    if (!t || t.at < this.#woke || t.thought !== world.state.lastThought) return
    // The conversation goes on where it was.
    this.#words = t.words; this.#sights = new Set(t.sights); this.#before = t.before; this.#talk = t.talk; this.#results = t.results; this.#system = t.system; this.#tools = t.tools ?? [] // he looks again, so the windows have a picture of his view too
    this.#told = new Set(t.told); this.#known = new Set(t.known); this.#lines = new Set(t.lines); this.#day = t.day; this.#at = t.at; this.#began = t.began ?? 0; this.#planned = t.planned ?? 0; this.#tries = t.tries ?? 0
    this.#mist.told = this.#lines.has(MIST) // he still thinks so
  }

  get system() { return this.#first(this.#days?.rules) }
  /** The first text. rules: those of this day. The dream gets them as they are at that moment. */
  #first(rules: readonly string[] = []) { const { name } = this.#o.world.state; return `${name ? `Your name is ${name}. ` : ''}You can do whatever you want.${knowsNow(FACTS)}${grows('learns') ? KNOWS_TONGUE : ''}${grows('rows') ? ROWS : grows('pace') ? IN_A_ROW : ''}${grows('sense') ? EACH_BEGINS : ''}${grows('voice') ? `\n\n${VOICE}` : ''}${rules.length ? `\n\n${RULES}\n${rules.join('\n')}` : ''}` }

  /** After a sleep his day is sorted, also when the program was off in the night. The log keeps what became of each moment. */
  #sort() {
    const { world, memory, journal } = this.#o, s = world.state
    memory.away = s.away
    if (s.died) return // that day was never stored
    memory.sort(s.events, s.slept, world.now(), { has: n => journal.steps.some(j => j.kind === 'night' && j.at === n.end), put: night => { journal.write({ ...this.#here(), at: night.end, kind: 'night', night }) } })
  }
  /** The end of the last night, or of the last time that nobody was there to act for him. What he had in his head before it is only what he remembers. */
  get #woke() { return Math.max(this.#o.world.state.slept, this.#o.memory.last?.end ?? 0) }

  get dreaming() { return this.#dreams.dreaming }

  /** Only with "quiet": a go can be without words, and then his last ones are some goes old. They keep their own time. goes: in so many of his last goes. */
  #saidLast(goes = QUIET_GOES): LastWords | undefined {
    if (!grows('quiet')) return
    for (const s of this.#o.journal.back()) if (s.kind === 'thought') { const text = [...(s.did ?? []).flatMap(d => (d.name === 'talk_to_yourself' ? [String((d.input as { words?: unknown }).words ?? '')] : [])), ...(s.self ?? [])].findLast(t => t.trim()); if (text) return { at: s.at, text: text.replace(/\s+/g, ' ').trim() }; if (goes-- <= 1) return }
  }
  /** The conversation starts again. What came of his last acts goes over, but not after a night. */
  #forget(over = true) {
    this.#before = over ? [...this.#before, ...outcomes(this.#talk, this.#results)] : []
    if (grows('sense')) { const said = over && this.#talk.length ? lastWords(this.#talk) : ''; this.#words = grows('quiet') ? (over ? this.#saidLast() ?? this.#words : undefined) : said ? { at: this.#at, text: said } : over ? this.#words : undefined; this.#sights.clear() }
    this.#talk = []; this.#results = []; this.#seen = ''; this.#told = new Set(this.#left.moments); this.#known.clear(); this.#lines.clear()
    if (this.#before.length || this.#words) this.#save(); else this.#file.drop()
  }
  #save() { this.#file.save({ thought: this.#o.world.state.lastThought, at: this.#at, system: this.#system, tools: this.#tools, talk: this.#talk, results: this.#results, told: [...this.#told], known: [...this.#known], lines: [...this.#lines], day: this.#day, before: this.#before, began: this.#began, planned: this.#planned, tries: this.#tries, ...(this.#words && { words: this.#words }), ...(this.#sights.size && { sights: [...this.#sights] }) }) }

  /**
   * Claude refused to answer. The words that can be the reason are not sent again: first what he has just heard, then all that others said, then all from before. They stay in the log.
   * Else one sentence from a window could keep him from thinking for a long time. He is told nothing about it, because nothing of it happened in his world.
   */
  #leaveOut(heard: Speech[], sent: Iterable<number>, step: number): number {
    const { world, memory } = this.#o, s = world.state, level = step === 1 && !heard.length ? 2 : step, near = new Set(sent), texts = new Set(heard.map(saidLine))
    const out = (text: string) => texts.has(text) || level > 2 || (level > 1 && SPEAKS.test(text))
    for (const e of s.events) if (out(e.text)) { this.#left.events.add(`${e.at} ${e.text}`); texts.add(e.text) }
    for (const m of memory.moments) if (texts.has(m.text) || (near.has(m.id) && out(m.text))) this.#left.moments.add(m.id)
    s.unheard = s.unheard.filter(u => !heard.includes(u))
    return level
  }

  /** Claude could not read the request itself. The same words would fail in each thought from now on, so after some times they stay out as if they were refused. */
  #notRead(e: unknown, of: 'thought' | 'dream', heard: Speech[], sent: Iterable<number>) {
    const row = this.#rows[of], { events, moments } = this.#left
    if (!ofWords(e) || ++row.unread < UNREAD || row.over) return
    if (row.level >= ALL) {
      this.#putBack(row)
      row.over = true
      e.message += ` (${row.unread} times in a row, also without the words. So they are not the reason, and all of them come back)`
      return
    }
    const had = [new Set(events), new Set(moments)] as const, { lastThought } = this.#o.world.state
    row.level = this.#leaveOut(heard, sent, row.level + 1)
    row.events.push(...[...events].filter(x => !had[0].has(x))); row.moments.push(...[...moments].filter(x => !had[1].has(x)))
    if (of === 'thought') {
      const { unheard, before } = row.held ?? { unheard: [], before: [] }
      row.held = { thought: lastThought, unheard: [...unheard, ...heard], before: [...before, ...(row.level > 1 ? [...this.#before, ...outcomes(this.#talk, this.#results)] : [])] }
      this.#file.hold(row.held)
      if (row.level > 1) this.#noWords()
    }
    e.message += ` (${row.unread} times in a row, so a part of the words stays out of the next request)`
  }
  /** What came of his last acts, and his own last words, can hold what must stay out. */
  #noWords() { this.#results = []; this.#before = []; if (grows('sense')) { this.#talk = []; this.#words = undefined } }
  /** Somebody's words wait for him again. */
  #hears(words: Speech[]) {
    const s = this.#o.world.state, since = s.back.at(-1)?.at ?? -Infinity // what was said before his death stays there
    if (!s.died) s.unheard = [...words.filter(w => w.at > since && !s.unheard.some(u => u.at === w.at && u.name === w.name && u.text === w.text)), ...s.unheard].sort((a, b) => a.at - b.at)
  }
  #late = false // a full disk: the words that were left out wait in their file until his world is written
  /** Nothing waits in the file any more. It goes only when his world is on the disk, so that the words are always in one of the two. */
  #release() { this.#o.world.save(); this.#late = !!unsaved(); if (!this.#late) this.#file.hold(undefined) }
  /** What was left out in this row goes to him again. said: only what people said to him just then. */
  #putBack(row: Row, said = false) {
    const { held } = row, { events, moments } = this.#left, lines = new Set(held?.unheard.map(saidLine)), texts = new Map(this.#o.memory.moments.map(m => [m.id, m.text]))
    for (const e of row.events) if (!said || lines.has(e.slice(e.indexOf(' ') + 1))) events.delete(e)
    for (const id of row.moments) if (!said || lines.has(texts.get(id) ?? '')) moments.delete(id)
    if (held) {
      if (!said && (held.thought ?? 0) >= this.#woke) this.#before = [...held.before, ...this.#before] // not after a night
      this.#hears(held.unheard)
      this.#o.world.changed()
      if (!said) this.#save()
      this.#release()
    }
    Object.assign(row, { level: 0, events: [], moments: [], held: undefined })
  }
  /** An answer came. What was left out can be the reason and stays out. But when it was not enough to leave out what people had just said, their words wait for him again. */
  #wasRead(of: 'thought' | 'dream') {
    const row = this.#rows[of]
    if (row.held && row.level > 1) this.#putBack(row, true)
    else if (row.held || this.#late) this.#release()
    this.#rows[of] = newRow()
  }

  #here() {
    const { world } = this.#o, s = world.state, f = feelingOf(s, world.now())
    const near = placesFrom(s).filter(p => p.name !== 'heap').map(p => [Math.hypot(p.stand[0] - s.x, p.stand[1] - s.z), p.name] as const).sort((a, b) => a[0] - b[0])[0]
    return { at: world.now(), place: near && near[0] < 3 ? near[1] : '', feeling: f.word, mood: Math.round(s.mood.level) }
  }

  #notice(text: string) {
    const { memory, journal } = this.#o, speech = isSpeech(text), strength = speech ? 0.5 : MARKS.find(([r]) => r.test(text))?.[1]
    // It is in this conversation already. What each day has is held too, so that the night can make one thing of it, or let it go.
    if (strength || SMALL.test(text)) this.#told.add(memory.keep({ ...this.#here(), text, kind: strength ? 'happened' : 'small', strength: strength ?? 0.1, held: true, ...(grows('stirs') && { got: this.#o.world.grown.by('stirs', p => p.of(text, this.#o.world.now())) ?? 0 }), ...(isDeed(DEEP, text) && { deep: true as const }) }).id)
    if (fromPaws(text)) this.#o.world.grown.drives?.made(text, this.#o.world.now())
    this.#sort()
    if (!speech && (BY_ITSELF.test(text) || BAD_TIME.test(text))) journal.write({ ...this.#here(), kind: 'event', text })
  }

  /** What he wants, when it fits: all of it at a start and in the morning, else what belongs to this moment, or one now and then. */
  #wanted(first: boolean, names: string[], place: string, animal: boolean): string[] {
    const { world, memory: { wishes } } = this.#o, now = world.now(), { born } = world.state, today = dayNumber(born, now)
    const { needs } = world.grown, quiet = !!needs?.quiet, may = (w: Wish) => !quiet || needs!.stays(nowOf(w)) // when it hurts, only what is about the pain. The rest waits for its next moment
    if (needs) this.#links(today)
    const was = (w: Wish) => world.habits.kept(w.id, w.came ?? now) ?? (w.thing ? false : undefined), over = needs && !quiet ? wishes.letGo(now, was) : undefined
    const all = wishes.now(now, names, place, world.state, w => (needs ? world.habits.kept(w.id, now) || this.#saw(w, now) : undefined)).filter(w => w !== over?.wish), daily = needs ? all.filter(w => w.each && may(w)).slice(0, 1) : [] // one of his routines in a thought, and only when there is room for it
    const says = over?.says ?? (daily[0] && wishes.sayEach(daily[0], now)), room = !!says && (world.hears?.(says) ?? true), due = needs ? [...all.filter(w => !w.each && may(w)), ...(room && !over ? daily : [])] : all
    const out = [...(room ? [says] : []), ...due.filter(w => !needs || !w.each).map(w => `This is a moment that you meant for a wish of yours: ${wishes.say(w, born)}`)]
    if (room && over) this.#then.push(() => { wishes.plainAgain(over.wish); this.#means() })
    this.#then.push(() => wishes.came(due, now, all.every(may) ? names : [], needs && was)) // what waits for this person still can come in this visit
    if (first || (!quiet && today !== this.#day && hourOf(now) >= 5)) {
      this.#day = quiet ? 0 : today // all of it comes when the pain is over
      const all = wishes.open.filter(may)
      this.#then.push(() => wishes.came(needs ? all.filter(w => !w.each) : all, now)) // the hour of a routine has not come to him because it stands in this list
      return all.length ? [...out, `What you want:\n${all.map(w => wishes.say(w, born)).join('\n')}`] : out
    }
    const one = out.length || quiet ? undefined : wishes.passing(now, animal)
    if (one) this.#then.push(() => wishes.came([one], now))
    return one ? [`A wish of yours comes to your mind: ${wishes.say(one, born)}`] : out
  }
  /** Has he seen how the thing of this routine stands since its hour today? Then nothing calls him there. */
  #saw(w: Wish, now: number) { const { habits, grown } = this.#o.world, id = habits.meantBy(w.id)?.tie; return !!w.each && !!id && (grown.ties?.byId(id)?.seen ?? 0) >= nextOf(w.each, now) - DAY }
  /** The plan of the one thing that he works on, with what comes next in it, and what he has begun and does not see now. Only at a start and again after some hours, so that he does not only say it again and again. */
  #plan(first: boolean, sees: string[]): string[] {
    const { world, memory: { wishes } } = this.#o, w = wishes.working, now = world.now(), { needs } = world.grown, stays = (t: string) => !needs?.quiet || needs.stays(t), about = !w || stays(nowOf(w))
    if (needs?.quiet && !(w && about) && !needs.plans(now)) return [] // it hurts, and this is not about the pain
    if (!first && about && !needs?.relieved && (!w || now - this.#planned < PLAN_AGAIN)) return []
    if (!about) this.#then.push(() => needs!.planCame(now))
    if (w && this.#lived !== undefined && wishes.untouched(w, this.#lived)) { // it does not hold him: only this fact is left of it
      this.#then.push(() => { this.#planned = now })
      return [`You have a plan for this wish, and you have not touched it for some days: ${w.text}`]
    }
    this.#then.push(() => { this.#planned = now })
    const next = openStep(w)?.text, fact = next && !needs?.quiet && !world.grown.waits(next, world.state, now) ? world.grown.step(next, world.state, now) : undefined
    if (fact) this.#then.push(fact.came)
    const open = begun(world.state, now).filter(l => !sees.includes(l) && !this.#seenNow.includes(l) && stays(l) && !this.#said(l)).map(l => this.#bare(l))
    return [...(w ? [wishes.sayPlan(w)] : []), ...(fact ? [fact.text] : []), ...(open.length ? [`What you have begun:\n${open.join('\n')}`] : [])]
  }
  /** The list that his dream left for this day: once, and again when the conversation is a new one. Pain, fear or an illness hides it, and it comes when that is over. */
  #forDay(first: boolean, quiet: boolean): string[] {
    const { world, memory } = this.#o, { body } = world.state, it = quiet || body.sick || body.fear >= 50 ? undefined : this.#days?.tell(world.state, world.now(), memory.last?.start, first)
    if (!it) return []
    this.#then.push(it.came)
    return [it.text]
  }
  // ---- only with "evening", see evening.ts
  /** The work that he named for the next day, for the page. day: "Tomorrow" or "Today". */
  get job(): { when: string; text: string } | undefined { const j = this.#days?.job(this.#o.world.state); return j && { when: isDue(j, this.#o.world.now()) ? 'Today' : 'Tomorrow', text: j.text } }
  /** He knocks off for the day: his work of tomorrow stands, also when something wakes him or the program ends. */
  #knocksOff(calls: readonly Call[], self: readonly string[]) {
    const { world, memory: { will, wishes } } = this.#o, c = calls.find(c => c.name === 'sleep'), lived = this.#lived, now = world.now()
    if (!c || !this.#days || !grows('evening') || lived === undefined) return
    wishes.keeps(this.#days.names((c.input as Record<string, unknown> | null)?.[TOMORROW], will.later(now, self), world.state, now, lived, wishes.open, wishes.front, t => world.grown.by('order', p => p.named(t)))?.wish)
  }
  /** The work that he named leads his day: once each morning, and not before his food, warmth or an illness. */
  #leads() {
    const { world, memory: { wishes } } = this.#o, s = world.state, now = world.now(), lived = this.#lived
    if (!this.#days || lived === undefined || !grows('evening')) return
    const job = this.#days.looks(s, now, lived, id => wishes.find(id), id => world.grown.by('order', p => p.over(id))), { needs } = world.grown
    wishes.keeps(job?.wish)
    if (!job || job.wish === undefined || !isDue(job, now) || job.led === dayOf(now) || this.#eats || needs?.quiet || s.body.sick || this.#presses) return
    const is = wishes.leads(lived)
    if (!is) return
    this.#days.leads(now)
    if (is.moved) this.#planned = 0 // he sees all of its plan once
  }
  /** In the morning his own words about it, and what he knows of what it needs. In the evening what of his lies outside. */
  #ofWork(first: boolean, quiet: boolean): string[] {
    const { world } = this.#o, s = world.state, now = world.now()
    if (!grows('evening') || !this.#days || quiet || s.body.fear >= 50) return []
    const job = s.body.sick ? undefined : this.#days.tellJob(s, now, first, j => { const t = jobNeeds(j, s, world.grown.part<Lore>('lore'), now); return t && !this.#said(t) ? t : undefined }), lies = liesOutside(s, now), fresh = lies && (first || lies.key !== this.#lies) ? lies : undefined
    if (job) this.#then.push(job.came)
    if (fresh || !lies) this.#then.push(() => { this.#lies = lies?.key ?? '' })
    return [...(job ? [job.text] : []), ...(fresh ? [fresh.text] : [])]
  }
  #lies = '' // what lay outside when he last heard of it
  /** By the fire, when nothing presses, one thing of this day comes back to him. Once in an evening. */
  #byFire(): string | undefined {
    const { world, memory } = this.#o, s = world.state, now = world.now(), today = dayOf(now)
    if (!grows('evening') || this.#recalls === today || !byFire(s, now) || this.#presses || s.body.fear >= 38) return
    const m = ofToday(memory, now, this.#left.moments)
    if (!m) return
    this.#then.push(() => { this.#recalls = today; memory.came([m], now) })
    return memory.say(m, s.born, now)
  }
  #recalls = 0 // the day on which it last did
  /** He is hungry, thirsty or cold. A full bladder or dirty fur takes nothing from his plans. */
  get #presses(): boolean { return !!this.#o.world.grown.needs?.all.some(o => o.step >= 2 && (o.key === 'food' || o.key === 'water' || o.key === 'warm')) }
  /** What he told somebody that he will do. Not while somebody speaks, and with pain or fear it waits, as his plan does. */
  #promised(heard: boolean): string[] {
    const { world, memory: { will } } = this.#o, { needs } = world.grown, it = heard || world.state.body.fear >= 50 ? undefined : will.promised(world.state, world.now(), t => needs?.stays(t) !== false)
    if (!it) return []
    this.#then.push(it.came)
    return [it.text]
  }
  #foodPlan = { text: '', at: 0 }
  #heardOf: Heard = {} // of his food, only with "turns"
  /** How hungry he is, 0 to 4. */
  /** Only with "turns": is his food what matters most now? When he is hungry, and when it is cold and he has almost nothing. */
  get #eats(): boolean { return this.#hunger >= 2 || lean(this.#o.world) }
  get #hunger(): number { return this.#o.world.grown.needs?.all.find(o => o.key === 'food')?.step ?? 0 }
  /** The time of his life, without the time in which nobody was there for him. Only with his drive: without it a plan keeps no time. */
  get #lived(): number | undefined { const { world } = this.#o; return world.grown.drives ? world.now() - (world.state.away ?? 0) : undefined }
  /** With his drive the plan is before him in each thought, in few words, as long as something comes of it. planned: he sees all of it in this one. */
  #inShort(planned: boolean): string | undefined {
    const { wishes } = this.#o.memory, w = grows('turns') ? wishes.front : wishes.working, lived = this.#lived
    return planned || !w || lived === undefined || this.#o.world.grown.needs?.stays(nowOf(w)) === false || wishes.untouched(w, lived) ? undefined : wishes.sayShort(w, lived, this.#stands.some(l => l.includes(ALL_FOR_FIRE)))
  }
  /** Only with "needs". What he wants for each day and that names a thing of his is a routine from now on. A thing that he wants or plans something with is worth more to him. again: he has not said it anew, so it can only be a thing that is called as the one before it. */
  #means(w?: Wish, again = false) {
    const { world, memory: { wishes } } = this.#o, { ties } = world.grown, now = world.now()
    if (!ties) return
    if (w?.is === 'open') {
      const [it] = ties.named(world.state, w.text, now), steps = w.plan?.filter(p => !p.done && !p.gone) ?? []
      if (steps.length) ties.named(world.state, steps.map(p => p.text).join('. '), now)
      if (w.each && it && !(again && w.thing && w.thing !== it.name)) { world.habits.means(w.id, w.each, it, now); wishes.about(w, it.name) } else if (!again) { world.habits.meansNot(w.id); wishes.about(w, undefined) }
    }
    world.habits.meansOnly(wishes.open.filter(o => o.each).map(o => o.id))
  }
  /** A routine whose thing was not there when he wished it, or is gone now, looks for it: once in a day, and when he has one thing more or less. */
  #links(today: number) {
    const { world, memory: { wishes } } = this.#o, key = `${today} ${world.grown.ties?.all.map(t => t.id).join()}`
    if (key === this.#linked) return
    this.#linked = key
    for (const w of wishes.open) if (w.each && !world.habits.meantBy(w.id)) this.#means(w, true)
  }
  #linked = ''
  /** Which steps of this plan the season does not let him do now. */
  #marks(...all: (Wish | undefined)[]) { const { world } = this.#o; for (const w of all) { markWaits(w, t => world.grown.waits(t, world.state, world.now())); markHours(w, world.now()); markEnds(w, world.state, world.now(), (t, parts) => this.#said(t) || this.#seenNow.includes(t) || this.#works(parts).length > 0); if (w) { this.#o.memory.wishes.sees(w); this.#o.memory.wishes.stands(w, buildingOf(w, world.state), this.#lived) } } }
  #stands: string[] = [] // what stands before him in this thought in any case, see present.ts. Only with "sense"
  #seenNow: string[] = [] // what he sees and hears in this thought beside it
  /** The open parts of this work that present has a line of its own for. */
  #works(parts: readonly Built[]): Built[] {
    const all = this.#stands.map(p => p.toLowerCase()), bare = parts.some(b => b.what === 'frame') && !parts.some(b => b.what === 'cover') && all.some(p => p.includes(' has no cover yet'))
    return parts.filter(b => (b.left > 0 && all.some(p => p.startsWith(`the ${called(b)} `.toLowerCase()) && p.includes(` ${farOf(b)}.`))) || (bare && b.what === 'frame'))
  }
  /** What he has begun of a house, without the part that has its line in present. What stands of it and what does not stays. */
  #bare(text: string): string {
    const at = !/\bhouse\b/.test(text) ? undefined : this.#works(this.#o.world.state.built.filter(b => b.site)).map(b => text.search(new RegExp(` The ${called(b)} (?:is|are) ${farOf(b)}\\.`))).find(at => at > 0)
    return at ? text.slice(0, at) : text
  }
  /** Is this said there already, in these or in nearly the same words? */
  #said(text: string): boolean {
    const thing = /^(?:The|You began (?:the|an?)) (.+?)(?: that you began|[.,])/.exec(text)?.[1]?.toLowerCase() // two works are told in much the same words
    return this.#stands.some(p => p === text || (alike(text, p) && (!thing || p.toLowerCase().includes(thing))))
  }
  /** Only with "sense": what he sees and hears without what present says already. present stands in each request, so no fact comes twice. */
  #apart(lines: string[]): string[] {
    const present = this.#stands
    if (!present.length) return lines
    const { world } = this.#o, open = new Set([...begun(world.state, world.now()), ...begun(world.state, world.now(), 9)]), has = present.join(' '), paws = /\bpaws?\b|\bhold\b/i.test(has), body = (l: string) => /^You(r| are| feel)?\b[^(]*$/.test(l) && NEED_KEYS.some(k => aboutNeed(l, k))
    const trap = present.map(l => /^(.+?) (?:is beside you|lies .*)\. .*(?:in it|into it)\b/.exec(l)?.[1]?.toLowerCase()).find(Boolean) // when he last looked into this one stands there already
    const fire = present.some(l => /^The fire (?:burns|is out)\b/.test(l)) && lines.filter(l => ONE_FIRE.test(l)).length === 1
    return lines.flatMap(l => {
      if (/(says|said): "/.test(l)) return [l]
      if (fire && ONE_FIRE.test(l)) return []
      if (RAW_FISH.test(l) && RAW_FISH.test(has)) return [l.replace(RAW_FISH, '')]
      if (trap && l.toLowerCase().includes(trap) && (/^You .*\b(how it stands|looked)\b/.test(l) || /, you looked into\b/.test(l))) return []
      if (present.includes(l) || (/^You are ill\b/.test(l) && /\bYou are ill\b/.test(has)) || ((open.has(l) || body(l)) && this.#said(l))) return []
      if (open.has(l)) return [this.#bare(l)]
      if (l.startsWith('What you build (')) { // the part that has its line in present is not told again
        const at = l.indexOf(': ') + 2, mine = this.#works(world.state.built), left = l.slice(at, -1).split('; ').filter(p => !mine.some(b => p.startsWith(called(b)) && p.endsWith(`, ${farOf(b)}`)))
        return left.length ? [`${l.slice(0, at)}${left.join('; ')}.`] : []
      }
      if (l.startsWith('Around you: ')) { // a place that the present names is there already, and with where it is
        const all = l.slice(12, -1).split('; '), name = (p: string) => p.replace(/ \([^()]*\)$/, '').toLowerCase(), left = all.filter(p => all.filter(o => name(o) === name(p)).length > 1 || ![' ', '.', ','].some(c => has.toLowerCase().includes(`your ${name(p)}${c}`)))
        return left.some(p => p !== 'and more that you made') ? [`Around you: ${left.join('; ')}.`] : []
      }
      const need = /^You are (?:very )?(hungry|thirsty|cold|tired), and (?=the|it|your)(.)(.*)$/.exec(l)
      if (need && has.includes(need[1]!)) return [`${need[2]!.toUpperCase()}${need[3]}`]
      if (l.startsWith('What stands here: ')) {
        const left = l.slice(17, -1).split('; ').filter(p => { const [, name, how] = /^([^"(]+) \([^()]*, ([^(),]*(?:done|begun))\)$/.exec(p) ?? []; return !name || !has.includes(name) || !has.includes(how!) })
        return left.length ? [`What stands here: ${left.join('; ')}.`] : []
      }
      if (!paws) return [l]
      if (/^In your paws( and your basket)?: /.test(l)) return l.endsWith(FULL) && !has.includes(FULL) ? [FULL] : []
      return [/^It is /.test(l) ? l.replace(/ You hold (?:nothing|the [^.]+)\./, '') : l]
    })
  }
  /** Only with "sense": what is round him that he has not seen in this conversation: a place, or a kind of thing. What he carries himself is nothing new when it lies there. */
  #newHere(place: string): string[] {
    const { world } = this.#o, s = world.state, near = (o: { x: number; z: number }) => Math.hypot(o.x - s.x, o.z - s.z) < 6
    const all = [place, ...s.items.filter(i => i.id !== s.holding && near(i)).map(i => i.name), ...s.built.filter(b => !b.held && distanceTo(b, s.x, s.z) < 6).map(b => b.name), ...s.heaps.filter(near).flatMap(h => Object.keys(h.has).map(plainOf))].filter(Boolean)
    const fresh = [...new Set(all)].filter(n => !this.#sights.has(n)), mine = [...Object.keys(s.carry).map(plainOf), world.held()?.name ?? '']
    this.#then.push(() => { for (const n of [...all, ...mine]) if (n) this.#sights.add(n) })
    return fresh
  }

  /** A picture of what is before him. Nothing: there was none for some time, and he does not wait for it any more. The next one that comes ends it. */
  async #picture(): Promise<Buffer | undefined> {
    const { see, world } = this.#o, m = this.#mist, bad = (e: unknown) => { this.unseen++; console.error('There is no picture for him:', e instanceof Error ? e.message : e) }
    if (m.on) {
      if (m.tries || world.now() < m.next) return undefined
      m.tries = true
      void see().then(() => { this.unseen = 0; m.on = false }, bad).finally(() => { m.tries = false; m.next = world.now() + BLIND.again })
      return undefined
    }
    try { const data = await see(); this.unseen = 0; return data } catch (e) {
      bad(e)
      if (this.unseen === 1) m.since = world.now()
      if (this.unseen < BLIND.after || world.now() - m.since < BLIND.over) throw e
      m.on = true; m.next = world.now() + BLIND.again
      return undefined
    }
  }

  #offered = false // the last look had something for his own thought
  /** What it sees and knows now. A picture goes along only when the view is a new one. What is told one time only is not used up here: #reached() does that. */
  async #look(): Promise<{ content: Anthropic.ContentBlockParam[]; heard: Speech[]; recalled: string[] }> {
    const { world, memory } = this.#o, s = world.state, { people } = memory, content: Anthropic.ContentBlockParam[] = []
    this.#then = []
    const view = JSON.stringify([s.x, s.z, s.heading, s.holding, s.items, s.built.map(b => [b.id, b.x, b.z, Math.ceil(3 * (1 - b.left / (b.work || 1))), Math.round(b.wear * 3)]), s.heaps.map(h => [h.id, Object.keys(h.has).length]), Object.keys(s.carry), s.drew, s.wall.map(d => d?.at), s.board?.drawing.at, s.drawings.at(-1)?.at, s.fires.map(f => f.until > world.now()), rainAt(world.now(), s) > 0.2, s.rows.map(r => r && Math.round(r.grown * 4)), Math.round(sunAt(world.now(), s).elevation / 8), s.wild.noticed.at(-1), world.grown.earth?.changed])
    let mist = false
    if (view !== this.#seen) {
      const data = await this.#picture()
      if (data) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: data.toString('base64') } })
      this.#seen = data ? view : ''
      mist = !data
    }
    if (mist !== this.#mist.told) this.#then.push(() => { this.#mist.told = mist })
    const heard = [...world.state.unheard], here = this.#here(), first = !this.#talk.length
    // Only what he thought since his last night. All from before it comes back through his memory, or when he goes over his thoughts.
    const thoughts = first ? lately(s.diary, memory.last?.start ?? 0) : []
    for (const m of memory.moments) if (thoughts.some(e => e.at === m.at && THOUGHT.test(m.text))) this.#told.add(m.id)
    this.#stands = []; this.#seenNow = []
    this.#marks(...memory.wishes.open)
    this.#leads()
    if (this.#lived !== undefined && memory.wishes.takeTurns(this.#lived, grows('turns') && this.#eats, world.now())) this.#planned = 0 // he sees all of its plan once
    const tells = world.describe(true, memory.wishes.working && nowOf(memory.wishes.working)), turns = grows('turns'), { lines: present, known = [], left, trap, heard: knows } = presentAt(world, first, turns ? (first ? { ...this.#heardOf, food: undefined, works: undefined } : this.#heardOf) : undefined) // in this order: describe() brings his body to now
    if (present.length) this.#stands = [...present, ...known] // what he knows of his work is not told in another place either
    if (knows) this.#then.push(() => { this.#heardOf = knows })
    if (left) this.#then.push(() => world.grown.needs?.heardOf(left, here.at))
    if (trap) this.#then.push(() => world.grown.feels?.looked(world.state, trap, here.at))
    const calm = turns && !this.#eats
    const now = this.#apart([...this.#inner.soften(tells, first || mist).split('\n').filter(l => !calm || !FOOD_LORE.test(l)), ...(mist ? [MIST] : this.#mist.told ? [CLEAR] : [])]), about: string[] = [], events = first ? s.events.filter(e => e.at >= (memory.last?.start ?? 0) && !this.#left.events.has(`${e.at} ${e.text}`) && !heard.some(h => h.at === e.at && saidLine(h) === e.text) && !(now.includes(e.text) && here.at - e.at < HOUR)).slice(grows('sense') ? 0 : -25).map(e => ({ at: e.at, text: e.text.replace(/^Heard a voice/, 'A voice said') })) : [], before = ended(events, this.#left.events.size ? [] : this.#o.journal.steps, true, this.#before).slice(-25) // what is left out of what happened can stand in his acts too
    if (present.length) { this.#seenNow = tells.split('\n'); this.#marks(...memory.wishes.open) } // no fact stands beside a step when it stands there anyway
    // Only what is new, and always what people say. Then what he smells, hears and feels on his skin.
    const pain = world.grown.needs?.worst, quiet = (pain?.step ?? 0) >= 3, afraid = pain?.step === 4 && !first && !heard.length, senses = this.#inner.sense(heard, quiet)
    this.#fresh = [...present, ...now].filter(l => !/^It is day \d/.test(l) && !this.#lines.has(l)).length + senses.length
    let words = this.#inner.clock([...now.filter(l => /(?:^It is day \d)|(says|said): "/.test(l) || !this.#lines.has(l)), ...senses].join('\n'), first)
    const animal = turns && now.some(l => l.startsWith('Animals near you: ')), meets = turns && now.some(l => !this.#lines.has(l) && MEETS.test(l))
    const near = (all: Iterable<string>) => animalsIn([...all].find(l => l.startsWith('Animals near you: '))), were = grows('voice') ? new Set(near(this.#lines)) : undefined
    const back = were && !quiet && !heard.length ? near(tells.split('\n')).filter(a => !were.has(a)) : [] // what he read of it stands in the journal, so a restart does not tell it again
    const kinds = back.length ? [...BIRDS, ...(world.grown.by('pets', p => p.here.map(b => b.kind)) ?? [])] : [], talked = back.length ? spokeTo(s.events, back, here.at, this.#o.journal.steps.flatMap(o => (here.at - o.at < DAY ? (o.recalled ?? []).map(text => ({ at: o.at, text })) : [])), k => kinds.filter(o => k === o || k.endsWith(` ${o}`)).length > 1) : undefined // he talked to it today, and here it comes again
    if (talked) words += `\n${talked}`
    this.#lines = new Set([...present, ...now])
    // Who speaks, and what fits to them, to the place and to the last thing he said to himself, comes to mind.
    for (const name of new Set(heard.map(h => h.name))) {
      const p = name && people.find(name)
      if (!p || this.#known.has(`${p.id} ${p.visits}`)) continue
      this.#known.add(`${p.id} ${p.visits}`)
      about.push(people.about(p, s.born, heard.filter(h => people.find(h.name) === p).length))
      const open = world.grown.by('between', b => b.back(p, memory.moments))
      if (open) { about.push(open.text); this.#then.push(open.came) }
    }
    const last = this.#talk.at(-1), said = last?.role === 'assistant' && Array.isArray(last.content) ? last.content.map(b => (b.type === 'text' ? b.text : b.type === 'tool_use' ? thoughtIn(b.input) : '')).join(' ') : ''
    const does = grows('quiet') && !said.trim() ? this.#o.journal.steps.findLast(o => o.kind === 'thought')?.did?.flatMap(d => Object.values((d.input ?? {}) as Record<string, unknown>).filter(v => typeof v === 'string')).join(' ') ?? '' : '' // he said nothing, so what comes to mind fits to what he did
    const own_ = first && this.#words && this.#words.at >= this.#woke && here.at - this.#words.at < WORDS_LAST ? kept(cut(this.#words.text, 2000), WORDS_LONG) : '', mine = thoughts.some(e => e.text.includes(own_)) ? '' : own_ // what he was about to do, when his thoughts begin again
    // With "sense" an old memory comes for a voice, at a start, and for a place or a thing that is new to him in this conversation. Else his own life would be told to him again and again.
    const sights = grows('sense') ? this.#newHere(here.place) : undefined, thin = !!sights && !sights.length && !heard.length && !first && !afraid
    const spoken = heard.map(h => `${h.name} ${h.text}`), told = new Set([...heard.map(saidLine), ...events.filter(e => e.at >= before[0]!.at).map(e => e.text)])
    const found = thin ? [] : memory.recall([...spoken, ...spoken, here.place, world.held()?.name ?? '', ...(sights && !first && !heard.length && !afraid ? sights : [said || does, mine]), this.#inner.scent].join(' '), here.place, here.mood, here.at, this.#told, heard.length ? 6 : first ? 5 : afraid ? 12 : 2, heard.some(h => ASKS_HARM.test(h.text)) ? m => this.#inner.pull(m) + (HARM.test(m.text) ? 0.8 : 0) : this.#inner.pull).filter(m => !told.has(m.text) && !thoughts.some(e => alike(m.text, e.text)) && memory.say(m, s.born, here.at) && (!afraid || aboutNeed(m.text, pain.key))).filter((m, i, l) => !calm || !aboutNeed(m.text, 'food') || l.findIndex(o => aboutNeed(o.text, 'food')) === i).slice(0, afraid ? 1 : undefined)
    const memories = found.map(m => memory.say(m, s.born, here.at)), planned = this.#plan(first, now), wanted = [...this.#ofWork(first, quiet), ...this.#forDay(first, quiet), ...this.#wanted(first, [...new Set(heard.map(h => h.name))], here.place, animal), ...planned, ...this.#promised(heard.length > 0)]
    // What is open between him and one who is here now. It has the place of his own thought, so there is never more than one.
    if (first) world.grown.by('between', b => b.remembers(memory.moments))
    const between = world.grown.by('between', b => b.passing(near(tells.split('\n')), !quiet && !heard.length && !(pain?.key === 'food' && pain.step >= 2)))
    if (between) this.#then.push(between.came)
    const speaks = heard.map(h => people.find(h.name)).findLast(p => p)
    if (speaks) this.#then.push(() => { world.grown.by('between', b => b.reads(speaks)) })
    const still = quiet || heard.length || between?.text || this.#lived === undefined ? undefined : memory.wishes.tellStill(this.#lived) // what he works for is as it was before
    if (still) this.#then.push(still.came)
    const bothers = quiet || heard.length || between?.text || still ? undefined : world.grown.by('better', p => p.passing()) // what goes badly again and again, or what became better
    if (bothers) this.#then.push(bothers.came)
    const wonders = between?.text || still || bothers || quiet || heard.length || wanted.some(l => WISH_COMES.test(l)) ? undefined : world.grown.by('interest', p => p.passing(triedIn(this.#o.journal, s.born), this.#o.journal.steps.filter(o => o.kind === 'thought').slice(-2).map(o => o.did ?? [])))
    if (wonders) this.#then.push(wonders.came)
    // Something of no use that lies here, in a free moment. Never when the look before brought him something of this kind.
    const lies = first || between?.text || still || bothers || wonders || this.#offered || quiet || heard.length || wanted.some(l => WISH_COMES.test(l)) ? undefined : world.grown.by('idle', p => p.passing(world.grown.by('interest', i => i.asks) ?? [], this.#o.journal.steps.filter(o => o.kind === 'thought').slice(-2).map(o => o.did ?? [])))
    if (lies) this.#then.push(lies.came)
    if (grows('idle')) this.#then.push(() => { this.#offered = !!(between?.text || bothers || wonders || lies) })
    for (const m of found) this.#told.add(m.id)
    if (heard.length) for (const m of memory.moments) if (told.has(m.text)) this.#told.add(m.id) // what somebody says now is no memory a moment later
    this.#then.push(() => { memory.came(found, here.at); if (found.some(m => m.mood >= 60 && people.all.some(p => p.visits > 1 && m.text.includes(p.name)))) world.thinksOf() })
    const own = between?.text ?? still?.text ?? bothers?.text ?? wonders?.text ?? lies?.text ?? (first || heard.length || wanted.length || quiet ? undefined : this.#inner.passing(here.place, this.#told, animal))
    const plan = (calm || wonders || still || bothers || between?.text || lies) && (own || meets || wanted.some(l => WISH_COMES.test(l))) ? undefined : this.#inShort(planned.length > 0) // the last words weigh most: with "turns" they are not always his plan
    // And when he is not hungry, a plan for food does not stand there in the same words again and again.
    const short = plan && calm && plan === this.#foodPlan.text && here.at - this.#foodPlan.at < FOOD_PLAN ? undefined : plan
    if (short && turns && aboutNeed(short, 'food')) this.#then.push(() => { this.#foodPlan = { text: short, at: here.at } })
    this.#fresh += wanted.length + memories.length + (own ? 1 : 0)
    if (about.length) words += `\n${about.join('\n')}`
    // Of the day before the night he has only what the night made of it. What has no time any more, and what stayed from the dream, only comes to his mind.
    const night = first ? memory.yesterday(here.at, YESTERDAY).filter(m => !this.#told.has(m.id) && !told.has(m.text)) : [], clear = night.filter(m => m.kind !== 'night' && memory.worn(m, here.at) < UNCLEAR)
    const eve = first || heard.length || quiet ? undefined : this.#byFire()
    if (eve) memories.push(eve)
    for (const m of night) { this.#told.add(m.id); if (!clear.includes(m)) memories.push(memory.say(m, s.born, here.at)) }
    if (memories.length) words += `\nThis comes to your mind:\n${memories.join('\n')}`
    if (first) {
      const diary = thoughts.map(e => `${world.when(e.at)}: ${e.text.replace(OWN_TIME, '')}`).join('\n'), came = this.#before.filter(b => !diary.includes(b)), dream = memory.dreams.at(-1), gone = people.away(here.at, s.born), writes = world.grown.by('between', b => b.writes(!!gone, !heard.length)), away = [gone, writes?.text].filter(Boolean).join(' ')
      if (writes) this.#then.push(writes.came)
      if (away) about.push(away)
      if (gone) { this.#then.push(() => { people.missed(here.at); world.misses() }) }
      words = [
        !s.name && 'You have no name.',
        memory.self && `Who you are, in your own words:\n${memory.self}`,
        dream && here.at - dream.at < 14 * HOUR && `You dreamed: ${dream.text}`,
        thoughts.length > 0 && `${world.making.pages.all.length ? 'From your diary' : 'Thoughts that you kept'}:\n${diary}`,
        clear.length > 0 && `Before you slept:\n${clear.map(m => memory.say(m, s.born, here.at)).join('\n')}`,
        before.length > 0 && `Before now:\n${before.map(e => `${world.when(e.at)}: ${e.text}`).join('\n')}`, came.length > 0 && `What came of the last things that you did:\n${came.join('\n')}`, mine && `Your last words to yourself: "${mine}"`, away, ...(present.length ? [`Now:\n${present.join('\n')}\n\n${words}`, ...wanted] : [...wanted, `Now:\n${words}`]), // what is, stands before what he wants
      ].filter(Boolean).join('\n\n')
    } else if (wanted.length) words += `\n${wanted.join('\n')}`
    if (own) words += `\n${own}`
    if (short) words += `\n${short}`
    if (present.length && !first) words = `Now:\n${present.join('\n')}\n\n${words}`
    content.push({ type: 'text', text: words })
    return { content, heard, recalled: [...senses, ...(talked ? [talked] : []), ...about, ...wanted, ...memories, ...(own ? [own] : []), ...(short ? [short] : [])] }
  }

  /** A good answer came, so he has heard and seen all that was in the look. */
  #reached() { this.#before = []; this.#words = undefined; this.#o.world.told(); this.#inner.told(); for (const f of this.#then.splice(0)) f() }

  /** New things to do come only when he has something for them. Claude refuses its old thinking when the tools before it are not the same, so then the thinking goes, and all else stays. */
  #able(first: boolean) {
    const now = toolsFor(this.#o.world), same = (a: Anthropic.Tool) => this.#tools.some(b => JSON.stringify(a) === JSON.stringify(b))
    if (first) this.#tools = now
    else if (!now.every(same)) {
      this.#tools = [...now, ...this.#tools.filter(o => !now.some(n => n.name === o.name))]
      this.#talk = this.#talk.map(m => {
        if (m.role !== 'assistant' || !Array.isArray(m.content)) return m
        const content = m.content.filter(b => b.type !== 'thinking' && b.type !== 'redacted_thinking')
        return { ...m, content: content.length ? content : [{ type: 'text' as const, text: '...' }] }
      })
    }
    return this.#tools
  }

  /** The model of the night takes this thought when it is a moment that counts and there is money for its longest answer. When it gives nothing good, the model of the day thinks as always. */
  async #askLong(body: Anthropic.MessageCreateParamsNonStreaming, first: boolean, heard: boolean): Promise<{ m: Anthropic.Message; why: Step['long']; usd: number; next?: Anthropic.MessageParam; facts?: string[] } | undefined> {
    const { world, client, purse, journal, memory, dreams, model, long = true, mornings = true, bored = false } = this.#o
    if ((!long && !bored) || !dreams || dreams === model) return undefined
    const at = { state: world.state, now: world.now(), steps: () => journal.steps, heard }, { drives } = world.grown
    const why = (long ? whyLong({ ...at, first, night: memory.last, woke: this.#woke, tries: this.#tries, mornings }) : undefined) ?? (bored && drives && !world.grown.needs?.quiet ? whyBored({ ...at, bored: drives.bored(funAt(world.state, at.now), at.now), plan: memory.wishes.working, lived: this.#lived! }) : undefined)
    if (!why) return undefined
    // When he is bored, his own days stand before him too. They stay in the conversation when the answer is good. Else he was not told.
    const facts = why === 'bored' ? ahead({ world, memory, steps: journal.steps }) : undefined, last = body.messages.at(-1)!, next: Anthropic.MessageParam | undefined = facts?.length ? { role: 'user', content: [...(last.content as Anthropic.ContentBlockParam[]), { type: 'text' as const, text: aheadWords(facts) }] } : undefined
    if (next) body = { ...body, messages: [...body.messages.slice(0, -1), next] }
    // Nothing of it goes to the cache: each model has its own, and no other request of this one comes in time to read it. The cache of the day stays as it is.
    const { cache_control: _, ...rest } = body, ask = { ...rest, model: dreams, max_tokens: LONG_ANSWER, system: [{ type: 'text' as const, text: this.#system }], output_config: { effort: 'medium' as const } }, most = worst(ask)
    const may = why === 'bored' ? bored : long
    if (purse.today + most > (why === 'bored' ? SHORT_MONEY : NEAR_LIMIT) * purse.limit || (typeof may === 'function' && !may(most))) return undefined
    this.#tries = 0
    let usd: number | undefined, stop: string | null | undefined
    try {
      const m = await client.messages.create(ask)
      purse.pay(usd = priceOf(dreams, m.usage))
      const acts = m.content.some(b => b.type === 'tool_use')
      stop = m.stop_reason
      if (acts ? stop === 'tool_use' : stop === 'end_turn' && m.content.some(b => b.type === 'text' && b.text.trim())) return { m, why, usd, next, facts }
      throw new Error(`The answer ended with ${endOf(m)}`)
    } catch (e) {
      const text = `A long thought failed, and the model of the day thinks: ${e instanceof Error ? e.message : e}`
      console.error(text)
      journal.write({ ...this.#here(), kind: 'trouble', text, model: dreams, long: why, ...(usd !== undefined && { usd, stop }) })
      return undefined
    }
  }

  /** The program ends. Comes back when all that Claude has answered is on the disk. What his body does then goes on after the next start. */
  ends(): Promise<void> { this.#ending = true; return new Promise(done => { this.#closed = done; if (!this.#open) done() }) }
  /** Something begins that a stop must not cut. Gives what says that it can. */
  #holds(): () => void { let is = true; this.#open++; return () => { if (is) { is = false; if (!--this.#open) this.#closed() } } }

  /** One thought: one request, then the body does what the mind chose. It throws when no good answer came: then he has not been told anything, and the next thought starts again. */
  async think(answered = () => {}): Promise<void> {
    if (this.#ending) return
    const free = this.#holds()
    try { await this.#think(answered, free) } catch (e) { this.#then = []; this.#inner.undo(); if (!this.#ending) this.#forget(); throw e } finally { free() }
  }
  /** free: from here on a stop of the program loses nothing. */
  async #think(answered: () => void, free: () => void): Promise<void> {
    const { world, client, purse, model, gap, journal } = this.#o
    if (world.state.died) return
    world.here() // his legs may be on the way
    this.#sort()
    if (this.#newDay || this.#at < this.#woke) { this.#newDay = false; this.#forget(this.#at >= Math.max(this.#woke, world.state.woke)) } // after a night it starts from what stayed. When the dream came late, he has done something since he woke
    const first = !this.#talk.length, look = await this.#look(), before = new Set(world.state.events)
    if (world.state.died) return // the look brings his body to now, and that can be his end
    if (this.#ending) throw new Error('The program ends') // no request that nobody waits for. He has not been told anything
    if (first) { this.#days?.wakes(this.#woke, () => world.grown.by('wise', p => p.rulesOf()) ?? []); this.#system = this.system }
    const at = this.#at = world.now()
    let next: Anthropic.MessageParam = { role: 'user', content: [...this.#results, ...look.content] }
    const keep = gap < 240_000 && !grows('pace') ? { type: 'ephemeral' as const } : { type: 'ephemeral' as const, ttl: '1h' as const }
    // With "pace" a rest can be eight minutes, and longer when the money is short. An entry of five minutes would be gone then, and all of the conversation would be paid for again. One hour costs a little more for what is new. All of one conversation has the same time: an entry of the other kind does not count.
    const body: Anthropic.MessageCreateParamsNonStreaming = {
      model,
      max_tokens: MOST_OUT, // his thinking counts too, and a large drawing is long
      system: [{ type: 'text', text: this.#system, cache_control: keep }], // the tools and this text are the same in the next conversation, so it finds them in the cache
      tools: this.#able(first),
      thinking: { type: 'adaptive', display: 'summarized' }, // the summary is for the admin page
      output_config: { effort: effort() },
      cache_control: keep,
      messages: [...this.#talk, next],
    }
    const over = () => !!world.state.died || (world.state.back.at(-1)?.at ?? 0) > at
    // His thinking stays in the conversation as it came. The model of the night reads that of the day. The other way round the API leaves it out by itself, and what he said and did stays.
    const long = await this.#askLong(body, first, look.heard.length > 0)
    if (over()) return
    if (long?.next) next = long.next
    const m = long?.m ?? await client.messages.create(body).catch((e: unknown) => {
      this.#notRead(e, 'thought', look.heard, this.#told)
      throw e
    }), by = long ? this.#o.dreams! : model
    this.#wasRead('thought')
    answered()
    const usd = long?.usd ?? priceOf(model, m.usage), u = m.usage, size = u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)
    if (first || !this.#began) this.#began = size
    if (!long) purse.pay(usd)
    if (over()) return // he died before the answer came: nobody has this thought, also when he came back in between
    // With "rows" a walk has a list of what he does there. Each part of it is an act like all others. It has the id of its walk, for Claude wants one answer for each call.
    const calls: Call[] = m.content.filter(b => b.type === 'tool_use').flatMap(({ id, name, input }) => { if (name === 'sleep' && grows('evening')) return [...beforeIn(name, input).acts.map(a => ({ id, name: a.name, input: a.input as unknown, of: thoughtIn(input), more: false, eve: true })), { id, name, input: input as unknown, of: '', more: false }]; const { acts, more } = grows('rows') ? listIn(name, input) : { acts: [], more: false }; return [{ id, name, input: input as unknown, of: '', more }, ...acts.map(a => ({ id, name: a.name, input: a.input as unknown, of: thoughtIn(input), more }))] }), empty = !calls.length && !m.content.some(b => b.type === 'text' && b.text.trim()) // without words and without acts he did nothing
    this.#silent = empty ? this.#silent + 1 : 0
    const good = calls.length ? m.stop_reason === 'tool_use' : m.stop_reason === 'end_turn' && this.#silent <= SILENT
    const failed = new Set<number>(), unsure = new Set<number>() // what he did and what did not work, and where nobody knows it
    this.#kept = []
    const did: NonNullable<Step['did']> = calls.map(c => ({ name: c.name, input: actIn(c.input) }))
    if (good) {
      world.canAct()
      this.#reached()
      this.#refused = 0
      world.state.lastThought = world.now()
      world.changed()
    }
    const step = journal.write({
      ...this.#here(), kind: 'thought', heard: look.heard.map(h => (h.name ? `${h.name}: ${h.text}` : h.text)), recalled: [...look.recalled, ...(long?.facts ?? [])], did, usd, model: by, stop: m.stop_reason, first, ...(long && { long: long.why }),
      thinking: m.content.flatMap(b => (b.type === 'thinking' && b.thinking.trim() ? [b.thinking.trim()] : [])).join('\n\n'),
      self: m.content.flatMap(b => { const t = b.type === 'text' ? b.text.trim() : b.type === 'tool_use' ? thoughtIn(b.input) : ''; return t ? [t] : [] }),
      tokens: { new: u.input_tokens + (u.cache_creation_input_tokens ?? 0), cached: u.cache_read_input_tokens ?? 0, out: u.output_tokens },
    })
    journal.keepRaw(step, clean(next), m.content.map(b => (b.type === 'thinking' ? { type: 'thinking', thinking: b.thinking } : b)))

    if (!good) { // a fault of the technology, not of him: live() lets his body wait
      if (m.stop_reason === 'refusal' && this.#leaveOut(look.heard, this.#told, ++this.#refused) > 1) this.#noWords() // a letter can be in them
      throw new Error(`The answer ended with ${endOf(m)}`)
    }
    this.#results = []
    // An empty answer is not sent back.
    this.#talk.push(next, ...(empty ? [] : [{ role: 'assistant' as const, content: m.content }]))
    if (long?.why === 'stuck' && this.#o.mornings === false) { // the model of the day cannot read the thinking of the other one, so his words stay
      const kept = calls.map(c => thoughtIn(c.input)).find(Boolean) ?? step.self?.[0]
      if (kept) { const { id } = this.#o.memory.thought({ ...this.#here(), text: `You thought: ${cut(kept, 600)}`, kind: 'happened', strength: 0.5, held: true }); this.#told.add(id); this.#kept.push(id) }
    }
    this.#knocksOff(calls, step.self ?? [])
    this.#save()
    const quick = grows('pace'), step_ = () => world.grown.needs?.step ?? 0, acts: Last['acts'] = []
    let came: string[] = [], stopped: '' | typeof STOPPED | typeof LEFT = '' // what he did not make since this look, and what he reads for the rest of the row, when it waits
    this.#still = this.#fresh ? 0 : this.#still + 1
    const head = thoughtIn(calls[0]?.input) || (calls[0]?.eve ? calls[0].of : '') // in a row the other acts often have no thought of their own, and they are for the same thing
    const { woke } = world.state, night = () => grows('rows') && world.state.woke !== woke // he slept in the row, and looks again before he does the rest
    const signs = grows('rows') ? new Set<Wish>() : undefined // one row is one sign, for its acts often have one thought together
    let round = 0; if (quick) this.#rounds.after(world.state, world.now())
    let told: string[] = [], of = '' // what he reads for this call: of the walk, and then of each act of its list
    /** The answer is on the disk before the next act begins, so until then it says that he did not get to the rest. */
    const tell = (i: number, content: string, bad: boolean, again = false) => {
      const c = calls[i]!, open = !stopped && (calls[i + 1]?.id === c.id || (c.more && calls[i + 1]?.id !== c.id))
      if (again) told[told.length - 1] = content
      else if (of === c.id) told.push(content)
      else { told = [content]; of = c.id; this.#results.push({ type: 'tool_result', tool_use_id: c.id, content, is_error: bad }) }
      if (c.name === 'sleep' && told.length > 1) this.#results.at(-1)!.is_error = bad // what he did before he lay down stands in the same answer
      this.#results.at(-1)!.content = [...told, ...(open ? [REST.open] : [])].filter(Boolean).join(' ')
    }
    let worn = false // he leaves what he still wanted to do before he lies down
    let quiet = '' // the call whose rest he heard of already
    const since = this.#rounds.left(world.state, world.now()) // what others, the weather and his body alone did since his last act is not of this thought
    this.#o.memory.wishes.startsWith(this.#rounds.best)
    for (const o of this.#o.memory.wishes.open) if (this.#o.memory.wishes.stuck(o) && changes(o.text, since, [])) this.#o.memory.wishes.different(o)
    for (const [i, c] of calls.entries()) {
      if (over()) return
      const slept = world.state.activity.kind === 'sleep' // his body was faster than his mind
      if (world.state.activity.kind !== 'idle') free() // it can take hours until he begins this
      await world.settled()
      if (over()) return
      if (worn && c.eve) { if (quiet !== c.id) tell(i, REST.left, true); quiet = c.id; Object.assign(did[i]!, { result: REST.left, ok: false }); continue }
      if (stopped && !(stopped === LEFT && INSIDE.has(c.name))) { // a visitor who asked gets his answer, also when his paws could not do what came before it
        if (quiet !== c.id) tell(i, of !== c.id ? stopped : stopped === LEFT ? REST.left : REST.stopped, true)
        quiet = c.id
        Object.assign(did[i]!, { result: stopped, ok: false })
        this.#save(); journal.write({ ...step, did }, i === calls.length - 1)
        continue
      }
      const had = new Set(world.state.events), body = world.state.activity, was = step_(), start = world.now(), brings = c.name === BRING.name && grows('knack'), usual = c.name === LOOK_AFTER.name || brings
      if (usual) free()
      if (brings) { tell(i, HALF_WAY, false); this.#save() } // it takes an hour, and after a restart in the middle he does not read that he did not begin
      world.grown.by('better', p => p.begins())
      const [content, ok, worked] = slept ? ['You fell asleep before you did it.', false, false] as const : brings ? await this.#acts.bring(actIn(c.input)) : usual ? await this.#acts.after(actIn(c.input)) : quick ? await this.#acts.near(c.name, c.name === 'sleep' ? c.input as Record<string, unknown> : { ...actIn(c.input), ...(c.name === 'put_down' && grows('order') && (staysHere(calls, i) ? { [STAYS]: true } : c.eve && putsAway(c.input))) }, free) : this.#acts.do(c.name, actIn(c.input)), from = world.now()
      if (over()) return
      const { ties } = world.grown, a = world.state.activity, move = { name: c.name, input: actIn(c.input), ...(a !== body && a.kind === 'gather' && { n: a.many }) }
      if (!slept && !usual) ties?.did(move, ok && worked, from, world.state)
      tell(i, content, !ok, brings)
      Object.assign(did[i]!, { result: content, ok, begun: usual ? worked : world.state.activity !== body && world.state.activity.kind !== 'idle' }) // for the log only
      if (content.endsWith(UNSURE)) unsure.add(i)
      if (ok && !worked) failed.add(i)
      // All is on disk before the body is done, so a restart in between loses nothing.
      this.#save()
      const write = () => journal.write({ ...step, did, feeling: feelingOf(world.state, world.now()).word, mood: Math.round(world.state.mood.level) }, i === calls.length - 1)
      write()
      free()
      if (c.name === 'say' && ok) await world.clock.wait(4000)
      await world.settled()
      const short = this.#short(c.name, actIn(c.input), world.now() - from), news = deeds(world.state.events.filter(e => !had.has(e))).map(e => e.text), nothing = news.some(t => NOTHING_CAME.test(t))
      if (ok && nothing && !unsure.has(i)) { failed.add(i); ties?.did(move, false, world.now()) }
      const [as, asks] = brings ? ['gather', { what: wanted(actIn(c.input).things).map(o => o.what).join(' and '), on: actIn(c.input).to }] as [string, Record<string, unknown>] : [c.name, actIn(c.input)] // for his plan and his wish it is what he took and for what
      const left = this.#rounds.left(world.state, world.now())
      if (this.#lived !== undefined && ok && !unsure.has(i)) { this.#learns(as, asks, content, news, failed.has(i), left); this.#chose(as, asks, thoughtIn(c.input) || c.of || (grows('rows') && head) || m.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join(' ') || (this.#saidLast(SAME_WORK)?.text ?? ''), news, failed.has(i), look.heard.length > 0, world.now() - start, left, signs) }
      if (!slept && ok && !unsure.has(i)) { const act = { name: c.name, input: actIn(c.input), result: content, news, failed: failed.has(i) }; world.grown.by('interest', p => p.came((grows('idle') && didIt(act)) || act)) }
      if (!slept && ok) world.grown.by('between', p => p.came({ name: c.name, input: actIn(c.input), result: content, news, failed: failed.has(i) }, this.#o.memory.people.all, this.#o.memory.moments))
      if (!slept && ok && !unsure.has(i)) world.grown.by('better', p => p.came({ name: c.name, input: actIn(c.input), result: content, news, failed: failed.has(i) }))
      const got = !slept && ok && !unsure.has(i) ? world.grown.by('stirs', p => p.came({ name: c.name, input: actIn(c.input), result: content, news, failed: failed.has(i) })) : undefined // the third time in vain gets to him, and so does what works at last
      if (got) this.#o.memory.gotTo(news, start, got)
      if (ok && short && !unsure.has(i) && !(c.name === 'sleep' && failed.has(i))) { tell(i, did[i]!.result = content.replace(/\.$/, ', but only for a short time.'), !ok, true); this.#save(); write() } // when he only came to his bed, he did not sleep
      const but = cut(did.flatMap((d, i) => (d.result && (!d.ok || failed.has(i)) ? [d.result] : [])).join(' '), 300)
      if (but && this.#kept.length) this.#o.memory.failed(this.#kept, but)
      if (!quick) continue
      const inside = INSIDE.has(c.name), act = { name: c.name, ok, worked: worked && !failed.has(i), took: world.now() - start } // what is only in his head breaks no row
      acts.push(act)
      round = Math.max(round, this.#rounds.after(world.state, world.now(), act.ok && act.worked && MAKES.has(c.name)))
      came = notHis(world.state.events.filter(e => !before.has(e)).map(e => e.text))
      // Before he lies down no act that fails stops him, and when he only gets more tired he leaves the rest and sleeps.
      if (c.eve && !came.length && !night() && (step_() <= was || world.grown.needs?.worst?.key === 'sleep')) { worn ||= step_() > was; continue }
      if (stopsChain(inside ? { ok: true, worked: true } : act, came, was, step_()) || night()) stopped = came.length || step_() > was || night() ? STOPPED : LEFT
    }
    if (quick) this.#last = { at: world.now(), acts, news: came.length > 0, step: step_(), newLines: this.#fresh, still: this.#still, round }
    if (quick) { const rode = world.grown.by('ride', r => r.spare()) ?? 0; this.#rode = came.length || step_() >= 3 ? 0 : rode }
    this.#inner.after(did.map((d, i) => (failed.has(i) || unsure.has(i) ? { ...d, done: false } : d)), step.self ?? [], this.#here().place)
    const job = this.#days?.job(world.state)
    if (job) this.#o.memory.will.joins(job.text)
    // A try is what he does with his paws, or a way that he wanted to go. What he makes ends the row, and what only keeps him alive changes nothing.
    const tried = did.flatMap((d, i) => (!d.result || d.result === STOPPED || d.result === LEFT || unsure.has(i) || INSIDE.has(d.name) || LOOKS.has(d.name) ? [] : [{ name: d.name, bad: !d.ok || failed.has(i) }]))
    if (tried.some(d => !d.bad && MAKES.has(d.name))) this.#tries = 0
    else if (tried.some(d => d.bad)) this.#tries++
    const stays = u.output_tokens - (long ? (u.output_tokens_details?.thinking_tokens ?? 0) : 0) // the long thinking itself is not read again
    if (size + stays > this.#began + (grows('sense') ? LONGEST : LONGER)) this.#forget()
  }

  /** Only with his drive: what did not work and what he saw then stays for a time, and when he works on a plan, what he found out stays with it. news: what happened in this act. */
  #learns(name: string, input: Record<string, unknown>, result: string, news: string[], failed: boolean, left: Left) {
    const { world, memory: { wishes } } = this.#o, w = wishes.working, tried = news.find(t => /^Tried to /.test(t)), why = without(withoutNearest(result).replace(/ You still hold [^.]*\./, '')), found = news.find(t => /^Found out (how|that)/.test(t))
    const said = tried && `You ${tried[0]!.toLowerCase()}${tried.slice(1).replace(/\. It did not work$/, '')}`, did = `${said}.` // what he tried stays with what came of it: "It lies in the air" alone says nothing later
    if (failed && said && why) world.grown.drives!.failed(said, why, world.now())
    if (grows('sense')) for (const t of news) { const made = /^Made (a fire)$/.exec(t); if (made) wishes.managed(`You tried to make ${made[1]}.`) }
    if (grows('sense') && !failed) { const is = solved(news); if (is) wishes.managed(is) }
    const said_ = Object.values(input).flat().filter(v => typeof v === 'string').join(' ')
    for (const o of wishes.open) if (o !== w && wishes.stuck(o) && changes(o.text, left, news, said_)) wishes.different(o)
    if (!w || INSIDE.has(name) || !world.grown.drives) return
    // Did he do it for his plan? His own words for the wish and the open step say it, and only an act that changes something counts.
    const step = openStep(w), about = wordsIn(`${w.text} ${step?.text ?? ''}`), at = [input.what, input.things, input.on, input.idea, input.thing, input.target, (name === 'put_down' || name === 'pick_up') && !input.what && !input.thing && movedIn(news)], text = (all: unknown[]) => wordsIn(all.flat().filter(v => typeof v === 'string').join(' ')), of = text([name === 'try' ? input.action : name === 'put_down' || name === 'pick_up' ? '' : name, ...at]), mine = [...of].some(x => about.has(x))
    if (!mine) return // what he found out by another act is no step on this way, and it does not hold the plan alive
    // For the step itself only the things count, not the word for the act: a walk to the tree is not for "Walk to the lake".
    if (step && [...text(at)].some(x => wordsIn(step.text).has(x))) { world.grown.drives.acted(step.text, this.#lived!); if (grows('turns')) wishes.acted(w, this.#lived!) }
    if (failed && tried) wishes.vain(w, tried)
    const theirs = `${w.text} ${step?.text ?? ''}`
    if (wishes.stuck(w) ? changes(w.text, left, news, said_) : left.built.length || changes(theirs, left, news)) wishes.different(w)
    else if (asItWas(name, news, failed, left, theirs)) wishes.asBefore(w, this.#rounds.best)
    this.#days?.touches(w.id, this.#lived!)
    // To hang herbs on the rack or to fetch a pole is work for his plan too, when the thing really moved.
    const moves = (name === 'put_down' || name === 'pick_up') && news.some(t => isDeed(MOVED, t))
    const learned = found ? without(`You ${found[0]!.toLowerCase()}${found.slice(1)}.`) : failed && tried && why && !NOT_IN_IT.test(why) ? `${did} ${ending(why, Math.max(40, (grows('sense') ? 2 : 1) * SHORT - did.length - 1))}` : ''
    if (learned || (!failed && (MAKES.has(name) || name === 'gather' || moves))) { wishes.worked(w, this.#lived!, learned || undefined); if (!failed) world.grown.by('better', p => p.worked(w.id)) }
  }

  /** Only with "turns": he works for a wish that waits, or tells a person that he will. Then it is his own choice and comes in front, see Wishes.chose(). Only when it is clearly this one wish: in doubt nothing changes. took: how long the act was. signs: the wishes that this row was a sign for already, only with "rows". */
  #chose(name: string, input: Record<string, unknown>, head: string, news: readonly string[], failed: boolean, heard: boolean, took: number, left: Left, signs?: Set<Wish>) {
    const { world, memory: { wishes } } = this.#o, lived = this.#lived, now = world.now(), f = wishes.front
    if (!grows('turns') || lived === undefined || (INSIDE.has(name) && name !== 'say')) return
    const moves = (name === 'put_down' || name === 'pick_up') && news.some(t => isDeed(MOVED, t)), act = { name, input, head, moved: (moves && movedIn(news)) || '' }
    const told = name === 'say' && heard, goes = name === 'go_on', does = !failed && (name === 'try' || name === 'gather' || moves)
    const is = (w: Wish) => (told ? promises(w, String(input.words ?? '')) : goes ? namesWork(w, String(input.thing ?? '')) : does && serves(w, act)), all = wishes.open.filter(w => (w === f || wishes.waits(w, now)) && is(w)), w = all[0]
    if (!w || all.length > 1) return
    if (!told) this.#days?.touches(w.id, lived)
    if (w === f) { if (told || goes) wishes.worked(w, lived); return } // it stands there, and now it is what he works on, also when his paws did not come to it
    if (does && asItWas(name, news, failed, left, w.text)) { wishes.asBefore(w, this.#rounds.best); if (wishes.stuck(w)) return }
    if ((told || goes || took >= LONG_WORK || !signs?.has(w)) && wishes.chose(w, lived, told || goes, now, lived - took)) this.#planned = 0 // he sees all of its plan once, as after a turn
    signs?.add(w)
    if (!told && !failed) world.grown.by('better', p => p.worked(w.id))
  }

  /** For the dream: what he has begun, without what stands there already. */
  #begun(stands: string[], open: string[], wishes: readonly (Wish | undefined)[]): string[] {
    this.#stands = stands; this.#seenNow = open
    this.#marks(...wishes)
    return open.filter(l => !this.#said(l)).map(l => this.#bare(l))
  }

  /** His night, see dreams.ts. */
  dream(): Promise<void> { return this.#dreams.dream() }

  #trouble(what: string, e: unknown) {
    const text = `${what}: ${e instanceof Error ? e.message : e}`
    console.error(text)
    this.#o.journal.write({ ...this.#here(), kind: 'trouble', text })
  }

  /** Did he rest or sleep much shorter than he meant to? Somebody or something ended it. */
  #short(name: string, input: Record<string, unknown>, took: number) {
    const meant = name === 'rest' ? Math.min(12 * HOUR, Number(input.minutes) * MINUTE) : name === 'sleep' ? 2 * HOUR : 0
    return meant > 0 && took < 0.6 * meant
  }

  /** The rest between two thoughts. When somebody looks in, he thinks more often. He is not told about it. */
  get #gap() { const { world, gap, near = gap } = this.#o; return world.state.watched ? Math.min(gap, near) : gap }

  /** So long until the next thought, in milliseconds outside. With "pace" the rest follows what the last thought came to, and the money of the day. A clock that was put back does not make him wait for days: what stands in the future counts as now. */
  #rode = 0 // he was there so much sooner on his horse than on foot. He does not think more often for it
  #wait(): number {
    const { world, purse, gap, near = gap } = this.#o, now = world.now(), last = this.#last, { lastThought } = world.state
    if (last && last.at > now) last.at = now
    this.#ahead = (lastThought ?? 0) > now ? Math.min(this.#ahead ?? now, now) : undefined
    const at = last?.at ?? this.#ahead ?? lastThought ?? 0
    return at - now + this.#rode + (grows('pace') ? gapAfter(last, purse, dayGone(purse.now() - (last ? now - at : 0)), { gap, near, watched: !!world.state.watched, ...(grows('sense') && { dream: dreamCost(this.#o.dreams ?? this.#o.model) }) }) : this.#gap)
  }

  /** Waits, but a voice ends the wait. So does somebody who begins to look in. */
  async #until(ms: number) {
    if (this.#o.world.state.unheard.length) return
    const stop = new AbortController(), heard = () => stop.abort()
    if (this.#o.world.state.watched) this.#o.world.stroll(ms) // nobody would see it else
    this.#o.world.once('heard', heard).once('watched', heard)
    await this.#o.world.clock.wait(ms, stop.signal)
    this.#o.world.off('heard', heard).off('watched', heard)
  }

  /** The wait after a fault. A new voice ends it too, but only when a minute is over, so that many voices do not make many requests. began: of the thought that failed. */
  async #later(ms: number, began: number) {
    const { world } = this.#o, { clock } = world, first = world.now() + FIRST_WAIT, stop = new AbortController()
    let off = () => {}
    const heard = () => { off(); off = clock.after(Math.max(0, first - world.now()), () => stop.abort()) }
    world.on('heard', heard)
    if (world.state.unheard.some(u => u.at > began)) heard() // it came while the thought was on its way
    await clock.wait(ms, stop.signal)
    world.off('heard', heard); off()
  }

  /** Does his body begin what it always does now? A fault in his habits stops no thought, and not the program. */
  #always(): boolean { let is = false; aside('his habits', () => { is = this.#o.world.habits.consider(true) }); return is }
  /** Waits until his body has done what it does alone. false: a voice came first, or it took too long. */
  async #body(): Promise<boolean> {
    const { world } = this.#o, stop = new AbortController(), look = () => { if (!world.alone || world.state.unheard.length || world.state.died) stop.abort() }, all = ['free', 'heard', 'died'] as const
    for (const e of all) world.on(e, look)
    look()
    await world.clock.wait(ALONE, stop.signal)
    for (const e of all) world.off(e, look)
    return !world.alone && !world.state.unheard.length
  }

  get #dearest(): number { return dearest(this.#o.model, this.#began) }

  async live(signal?: AbortSignal): Promise<void> {
    const { world, purse } = this.#o
    while (!signal?.aborted && !this.#ending) {
      await world.settled()
      if (world.state.died) return // no thought and no cost any more
      if (purse.empty || (grows('sense') && purse.today + this.#dearest > purse.limit)) {
        world.cannotAct('money') // with "sense" also when the longest answer does not fit any more, so that the limit is never passed
        // no more requests today: it sleeps until midnight
        this.#forget()
        world.mine()
        const [h, m] = oslo.format(purse.now()).split(':').map(Number) as [number, number]
        world.rest((24 * 60 - h * 60 - m + 1) * (60_000 / MINUTE), true) // a rest counts minutes of his day
        continue
      }
      const wait = this.#wait()
      if (wait > 0) {
        await this.#until(wait)
        if (world.state.activity.kind !== 'idle' && !world.alone) continue // the body began something by itself
        if (!world.state.unheard.length && this.#wait() > 0) continue // somebody began to look in, or went away
      }
      if (world.state.died) return
      if (grows('pace') && (world.alone || this.#always()) && await this.#body()) continue // his body does what it always does now, and the thought comes after it
      const began = world.now(), late = world.clock.after(SLOW, () => world.cannotAct('contact', began)) // a request can hang for long
      try {
        world.busy = true
        await this.think(late)
        this.failed = 0
      } catch (e) {
        if (this.#ending) return late()
        this.failed++
        world.cannotAct(e instanceof Error && ('status' in e || /Connection|Timeout/.test(e.constructor.name)) ? 'contact' : 'errors', began)
        this.#trouble('A thought failed', e)
        world.busy = false
        late()
        await this.#later(Math.min(FIRST_WAIT * 2 ** (this.failed - 1), 30 * 60_000), began)
      } finally { world.busy = false }
    }
  }
}
