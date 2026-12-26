import { HAND_MARKS } from '../shared/hand.ts'
import type Anthropic from '@anthropic-ai/sdk'
import { knownPlaces, placesFrom } from '../shared/seen.ts'
import { isCalled } from '../shared/names.ts'
import { DAY, dayNumber, HOUR, hourOf, MINUTE, timeWords } from '../shared/clock.ts'
import { COLOURS, feelingOf, funAt, needs, PAPER, type State, type Stroke } from '../shared/state.ts'
import { grows } from '../shared/grow.ts'
import { list as inWords, plainOf } from '../shared/craft.ts'
import { design, distanceTo, type Built } from '../shared/made.ts'
import { BAD_TIME, NEED_KEYS } from '../shared/need.ts'
import { deeds, isDeed, isSpeech } from '../shared/speech.ts'
import { rainAt, seasonOf, sunAt } from '../shared/seasons.ts'
import type { Grade } from '../shared/wise.ts'
import { ahead, aheadWords, without } from './ahead.ts'
import { begun, called, farOf } from './begun.ts'
import { isTrap } from './belly.ts'
import { hasPrice, priceOf, worst, type Purse } from './cost.ts'
import { COLD_FROM, DayList, DAYS_FROM, isKnown, MOST_TODAY, NEXT_FROM, type Wanted } from './daylist.ts'
import { KNOWS } from './death.ts'
import { aside, faultIn, faults } from './faults.ts'
import { lately } from './diary.ts'
import { Inner } from './inner.ts'
import { KNOWS_MAKING, KNOWS_TONGUE, knowsNow } from './knows.ts'
import type { Journal, Step } from './journal.ts'
import { mostFor } from './judge.ts'
import { FAR_WALK } from './forage.ts'
import { ALL_FOR_FIRE, presentOf } from './present.ts'
import { howFar } from './sights.ts'
import { LONG_ANSWER, NEAR_LIMIT, SHORT_MONEY, stepsIn, whyBored, whyLong } from './long.ts'
import { alike, words as wordsIn, type Memory } from './memory.ts'
import { canBeWrong, onlyDreamt, THOUGHT, UNCLEAR, WHOLE } from './night.ts'
import { sayable } from './grown.ts'
import { cleanName, cleanWords, cut, saidLine, whole, type Speech } from './speech.ts'
import { dayGone, dreamCost, gapAfter, LEFT, notHis, STOPPED, stopsChain, type Last } from './pace.ts'
import { fromPaws, paws, stays as staysOpen } from './today.ts'
import { HEAD, lastWords, outcomes, TalkFile, type Held, type LastWords } from './talk.ts'
import { unsaved } from './keep.ts'
import { LOOK_AFTER, lookAfter } from './usual.ts'
import { aboutNeed, eachOf, ending, kept, markEnds, markWaits, MOST_OPEN, MOST_STEPS, nextOf, NO_ROOM_EACH, nowOf, openStep, sayNext, SHORT, type Wish } from './wishes.ts'
import { LATER_TOOLS, make, MAKING_TOOLS, toolsNow, Unclear, unclear } from './making-tools.ts'
import type { Wisdom } from './wise.ts'
import type { World } from './world.ts'

const tool = (name: string, description: string, properties: Record<string, unknown> = {}, required = Object.keys(properties)): Anthropic.Tool =>
  ({ name, description, input_schema: { type: 'object', properties, required, additionalProperties: false } })
const text = (description: string) => ({ type: 'string', description })
const number = (description: string) => ({ type: 'number', description })
const list = (description: string, type = 'string') => ({ type: 'array', items: { type }, description })
const maybe = (t: Anthropic.Tool, properties: Record<string, unknown>) => { Object.assign(t.input_schema.properties as object, properties); return t }

// What the body can do. Facts only: no advice on when or why.
export const TOOLS: Anthropic.Tool[] = [
  tool('walk_to', 'Walk to a place or a thing by its name.', { target: text('A place that you know, a thing, an animal, or something that you saw lie or grow, like sticks.') }),
  tool('walk', 'Turn and walk in a direction.', { turn_degrees: number('Degrees to turn first. Positive is right, negative is left, 0 is straight ahead.'), metres: number('How far to walk, up to 20.') }),
  tool('turn', 'Turn on the spot and look in another direction.', { degrees: number('Positive is right, negative is left.') }),
  tool('pick_up', 'Pick up a single thing within reach, and hold it.', { thing: text('The name of the thing.') }),
  tool('put_down', 'Put down the thing you hold, or some of what you carry.', { what: text('Without this, all of it.'), how_many: number('How many.'), on: text('A thing within reach to lay it on or in. Without this, it goes on the ground.'), turn_degrees: number('For a thing that you built: at 0 its front faces you.') }, []),
  tool('say', 'Say something out loud.', { words: text('What you say.') }),
  tool('talk_to_yourself', 'Say something to yourself. Nobody hears it.', { words: text('What you say to yourself.') }),
  maybe(tool('remember', 'Keep something in your memory.', { memory: text('What you keep.') }), { about: text('The name of a person, when it is about them.') }),
  maybe(tool('wish', 'Something that you want, hope for or look forward to, big or small. It stays with you and comes back.', { wish: text('What you want.') }), { when: text('When it comes back to you: a time (this evening, tomorrow morning), a place, or the name of a person who speaks.'), steps: list(`Your plan for it: the steps, in your own words, one thing in each, at most ${MOST_STEPS}. A wish with a plan is what you work on now.`) }),
  maybe(tool('change_wish', 'Change a wish or its plan, or end it: when it came true, when it could not be, or when you let it go.', { number: number('The number of the wish.') }), { wish: text('What you want now.'), when: text('When it comes back to you.'), steps: list('All steps of your plan for it now. They take the place of the old ones.'), done: list('The numbers of the steps that are done.', 'number'), work_on: { type: 'boolean', description: 'True when this is what you work on now.' }, end: { type: 'string', enum: ['came true', 'could not be', 'let go'] } }),
  tool('choose_name', 'Take a name, or change your name.', { name: text('The name.') }),
  tool('feel', 'Put a word on what you feel.', { feeling: text('One or a few words.'), why: text('What it comes from.') }),
  tool('eat', 'Eat something that you have or that grows within reach.', { what: text('What you eat, and how many when you do not want all of it: "1 fish".') }, []),
  tool('sleep', 'Lie down where you are, and sleep until you wake up.'),
  tool('relieve_yourself', 'Relieve yourself, behind a tree.'),
  tool('wash', 'Wash yourself with water within reach.'),
  tool('drink', 'Drink water within reach.'),
  tool('walk_softly_to', 'Walk slowly and quietly to an animal, a place or a thing.', { target: text('Its name.') }),
  tool('look_at', 'Look closely at a thing or an animal near you.', { target: text('Its name.') }),
  tool('offer_food', 'Give some of your food to an animal near you.', { animal: text('Its name.') }),
  tool('name_it', 'Give an animal a name.', { animal: text('What it is called now.'), name: text('Its new name.') }),
  tool('rest', 'Sit down for some time.', { minutes: number('How long, up to half a day.') }),
  ...MAKING_TOOLS,
]
const PAGES = { day: { type: 'number', description: 'The day where you open it. Without it, the last pages.' } }, EARLIER = { day: { type: 'number', description: 'The day where you begin. Without it, the last ones.' } }
// Until he can write, his diary is in his head.
const DIARY = [tool('write_diary', 'Write in your diary. The diary stays.', { entry: text('What you write.') }), maybe(tool('read_diary', 'Read your diary.'), PAGES)]
const THOUGHTS = [tool('keep_thought', 'Think about your day and keep the thought in your head.', { thought: text('What you think.') }), maybe(tool('go_over_thoughts', 'Go through the thoughts that you kept.'), EARLIER)]
// For these he needs no body, so it goes on with what it does alone.
const INSIDE = new Set(['say', 'talk_to_yourself', 'remember', 'wish', 'change_wish', 'choose_name', 'feel', 'keep_thought', 'go_over_thoughts', 'write_diary', 'read_diary'])
/** An act has a place for the thought that goes with it. Without it, he tells what he does like a report to somebody. */
const thinking = (all: Anthropic.Tool[]): Anthropic.Tool[] => all.map(t => (INSIDE.has(t.name) || t.name === 'say' || t.name === 'sing' ? t : { ...t, input_schema: { ...t.input_schema, properties: { [HEAD]: text('What is in your head while you do it: a smell, a picture, a feeling, a memory, a question, half a sentence.'), ...(t.input_schema.properties as object) }, required: [HEAD, ...(t.input_schema.required ?? [])] } }))
// With his drive he can also give up a step, and keep the reason of what is over.
const WITH_DRIVE = TOOLS.map(t => (t.name === 'change_wish' ? { ...t, input_schema: { ...t.input_schema, properties: { ...(t.input_schema.properties as object), gave_up: list('The numbers of the steps that you gave up.', 'number'), why: text('Why it is done, given up or over, or what you found out on the way.') } } } : t))
/** With "needs" he can want something for each day. */
const FOR_EACH = WITH_DRIVE.map(t => (t.name === 'wish' ? { ...t, input_schema: { ...t.input_schema, properties: { ...(t.input_schema.properties as object), when: text('When it comes back to you: a time (this evening, tomorrow morning, each morning), a place, or the name of a person who speaks.') } } } : t))
export const ALL_TOOLS = thinking([...TOOLS, ...THOUGHTS, ...DIARY, ...LATER_TOOLS])
/** With "pace" he goes some steps for these by himself, see #near: then "within reach" is not true, and he would walk first and do it in the next thought. */
const GOES = new Set(['gather', 'pick_up', 'eat', 'drink', 'wash', 'look_at'])
const goesFor = (name: string) => GOES.has(name) || (name === 'go_on' && grows('sense'))
/** With "sense" he goes further in one walk, and along the water by a word that is no thing. */
const longWays = (all: Anthropic.Tool[]) => (!grows('sense') ? all : all.map(t => {
  const p = t.input_schema.properties as Record<string, { description: string }>, says = (k: string, by: (was: string) => string, more = '') => ({ ...t, description: `${t.description}${more}`, input_schema: { ...t.input_schema, properties: { ...p, [k]: { ...p[k], description: by(p[k]!.description) } } } })
  return t.name === 'walk' ? says('metres', was => was.replace('up to 20', `up to ${FAR_WALK}`), ' On a long walk, when you are hungry, you stop where food comes in sight that you did not know of.') : t.name === 'walk_to' ? says('target', was => `${was} Or the way along the water: "further up the stream", "further down the stream".`) : t
}))
const goes = (all: Anthropic.Tool[]) => (grows('pace') ? all.map(t => (goesFor(t.name) ? { ...t, description: `${t.description!.replace(/within reach|(?<=^Go on with work )beside you/, 'near you')} When it is some steps away, you walk there first, in the same act.` } : t)) : all)
/** What he can do now. A new thing that he has can bring a new one. */
export const toolsFor = (w: World) => thinking(goes(longWays([...(w.grown.needs ? FOR_EACH : w.grown.drives ? WITH_DRIVE : TOOLS), ...(w.grown.ties?.all.some(t => t.usual?.length) ? [LOOK_AFTER] : []), ...(w.making.pages.all.length ? DIARY : THOUGHTS), ...toolsNow(w)])))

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

export type Client = { messages: { create(p: Anthropic.MessageCreateParamsNonStreaming): Promise<Anthropic.Message> } }
export type Options = { world: World; client: Client; purse: Purse; see: () => Promise<Buffer>; name?: string; model: string; gap: number; near?: number; memory: Memory; journal: Journal; dreams?: string; long?: boolean | ((usd: number) => boolean); bored?: boolean | ((usd: number) => boolean) } // dreams: the model for the night. Without it, the same as by day. long: false when it never thinks by day, or a question if there is money for it. bored: the same for a long thought when he is truly bored. It is off when nothing is said, and it needs his drive

/** What a grown one knows of the year. A fact, no advice. */
const YEAR_GOES = ' The year goes round: spring, summer, autumn, winter, and then spring again. In winter it is cold, snow lies on the ground, and almost nothing grows.'
/** What is true about what reaches him. Not an instruction. */
export const FACTS = ' You have the body of a raccoon, with dark grey fur, a ringed tail and paws that feel every small thing. You walk on two legs, you think and speak, and your paws can hold and make things. You live outside, between trees, grass and water. Your body needs water, food, warmth and sleep. Your days are your own. What reaches you is what you see, hear, smell, feel and remember yourself, and somebody else speaks only where it says so. What you do not say out loud is only a thought. It makes no sound, and nobody waits for it.' + YEAR_GOES + KNOWS + KNOWS_MAKING
/** True at all times. He hears it only with "pace", where a row of acts stops when something comes between. */
export const IN_A_ROW = ' In one moment you can do some things one after the other.'
/** The same with "sense": his body has always done it so. */
export const EACH_BEGINS = ' Each one begins when the one before it is over, at the place where you are then.'
/** His own rules stand behind all that is true for everybody. Only with "wise". */
export const RULES = 'What you have found out in your life, in your own words:'
/** How Claude is asked. A new try is only for live(): it waits longer each time, and the purse counts each one. */
export const CONTACT = { timeout: 120_000, maxRetries: 0 }
const AGAIN = [5, 15, 30].map(m => m * 60_000) // after a dream that failed, so long until the next try. These are minutes outside
const DENIED = /\b(no|not|none|nothing|never|wrong)\b|n['’]t\b/i, DOUBTED = 3 // so many older memories that belong to such a line of the day go into a dream too
const YESTERDAY = 8 // so many moments of the day before stand at the beginning of a conversation
const STRONGEST = 8 // so many moments of the day come first in a dream
const DAY_LINES = 160 // so much of a day goes into a dream
/** So many of them, from the first to the last. */
const evenly = <T>(all: T[], most: number): T[] => (all.length <= most ? all : Array.from({ length: most }, (_, i) => all[Math.floor((i * all.length) / most)]!))
const OWN_TIME = /^day \d+,? (?:(?:early|late|deep|in|the|middle|of) )*(?:morning|midday|day|afternoon|evening|night): /i // he often begins a thought with the time, and it stands there already
const SPEAKS = /^[^":]{1,60} said: "/ // somebody else, also in a letter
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
const WORDS_LAST = 4 * HOUR, WORDS_LONG = 400 // so long his last own words go over to the next conversation, and so many letters of them
/** With "sense" he thinks a little more. One level for all his thoughts of the day: another one would make the cache worth nothing. */
const effort = () => (grows('sense') ? 'medium' as const : 'low' as const)
const MOST_OUT = 16_000 // tokens of one answer
const PLAN_AGAIN = 3 * HOUR // so long after he last saw his plan he sees it again. A new conversation begins with it
const oslo = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Oslo', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })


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
/** The same with "needs": a wish of the night can have its time. */
export const NIGHT_EACH = { ...NIGHT, properties: { ...NIGHT.properties, wishes: { ...NIGHT.properties.wishes, items: { ...NIGHT.properties.wishes.items, properties: { ...NIGHT.properties.wishes.items.properties, when: text('When it comes back to you, or each morning or each evening for what you want to do each day.') } } } } }
/** With "wise" the night can make a rule of what happened to him more than once, and leave a short list for the day. An answer without any of it is as good. */
export function wiser(form: typeof NIGHT, tallies: boolean, grade: Grade) {
  const list = { type: 'array', items: { type: 'string' }, description: `What you want to do on the day that comes, one short thing in each, at most ${MOST_TODAY}. It is made of what is so: your food, your trap, what you have begun, the weather. It can be empty.` }
  return { ...form, properties: { ...form.properties, for_the_day: list,
    ...(grade >= NEXT_FROM && { after_it: text(`One short thing that you want for the ${grade >= DAYS_FROM ? 'days' : 'day'} after that. It can be empty.`) }), ...(grade >= COLD_FROM && { before_the_cold: text('One short thing that you want to have done before the cold time. It can be empty.') }),
    ...(tallies && { proved: { type: 'object', required: ['key', 'words'], additionalProperties: false, description: 'One thing that your days have shown you, when you are sure of it. Else it is not there.', properties: { key: text('The words before the colon, from what your days have shown.'), words: text('What you hold true from it, and what comes of what: one short sentence of your own, in words only.') } } }) } }
}
const ONE_FIRE = /^The fire (?:burns|is out) \(/, RAW_FISH = / Raw fish can make a belly ill, and fish from (?:a|the) fire does not\./ // as describe() says it
// What the animals, the seasons and the letters leave in him.
const WILD_MARKS: [RegExp, number][] = [[/^Something new lies/, 0.35], [/comes through the grass|sits down beside you|^Named the|^Saw .*(fly off|bring|the place of|young|asleep in|run away)/, 0.5], [/^Saw (a|the) |^(Climbed up to|Shook the tree)/, 0.35], [/ate the fruit|rolled up into a ball|^A rainbow|^Snow falls/, 0.4], [/^It is (spring|summer|autumn|winter)|^The full moon|jumps out of the water/, 0.25], [/^The grass is white and stiff|^The dark comes earlier|^Your breath stands white|^Many leaves have fallen|^There are fewer/, 0.4]]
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
const LOOKS = new Set(['look_at', 'read_text', 'look_at_drawing', 'read_letter'])
const FULL = 'You cannot carry more.'
const NO = /^(There is no |There are no |There is nothing |You know no |You do not |You have no |You cannot |You carry nothing|You hold nothing|Nothing happened|Your paws are full|You hold the .{1,60} already\.|You know where there (was|were) |This tree has no |The bark is gone |The .{1,60} is too far away)/
const WENT_WRONG = 'It did not go as you meant.', UNSURE = 'You do not know what came of it.' // our code broke in his act: his body did not begin anything, or it did
/** So the line in the log about it begins. It is no failed thought. */
export const BROKE = 'An act broke, and he goes on'
// His eyes: after so many pictures in a row that failed, over so long, he goes on without one. Then the next tries are on the side, so apart.
const BLIND = { after: 3, over: 3 * 60_000, again: 5 * 60_000 }
const MIST = 'Your eyes are tired, and nothing that you see has clear edges.', CLEAR = 'Your eyes see clear edges again.'
const NOTHING_CAME = /^(Tried (something|to )|Caught no fish)/

/** What he said to himself, and what really came of it when his act did not work, was a try or was a meal, or when he looked closely and a thing was not there. Without this, a plan in his head becomes a memory of something that he did. */
function selfLines(j: Step): { at: number; text: string }[] {
  const self = (j.self ?? []).map(text => `To yourself: ${cut(text, 600)}`), not = (j.did ?? []).filter(d => d.result && !INSIDE.has(d.name) && (LOOKS.has(d.name) ? /\. There is no /.test(d.result) : d.ok === false || d.name === 'try' || d.name === 'eat' || NO.test(d.result) || /gave way|found no way/.test(d.result))).map(d => cut(d.result!, 200))
  if (not.length) self.push(`${self.pop() ?? 'You tried something.'} What came of it: ${[...new Set(not)].join(' ')}`)
  return self.map(text => ({ at: j.at, text }))
}

/** The thought that goes with an act, and the act without it. */
const thoughtIn = (input: unknown) => { const t = (input as Record<string, unknown> | null)?.[HEAD]; return typeof t === 'string' ? t.trim() : '' }
const actIn = (input: unknown): Record<string, unknown> => { const { [HEAD]: _, ...rest } = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>; return rest }

/** What he says about a plan. All of it is read before anything changes. */
function planIn(input: Record<string, unknown>) {
  const steps = input.steps === undefined ? undefined : stepsIn(input.steps), numbers = (k: string) => (input[k] === undefined ? [] : [input[k]].flat().map(Number)), done = numbers('done'), gave_up = numbers('gave_up'), why = typeof input.why === 'string' ? input.why.trim() : ''
  if (input.steps !== undefined && !steps) throw new Unclear(unclear('steps'))
  if (![...done, ...gave_up].every(Number.isFinite)) throw new Unclear(unclear('done'))
  return { steps, done, gave_up, why, work_on: input.work_on === true }
}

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
  #dreaming = false
  #last: Last | undefined // what the last thought came to, for the rest after it. Only with "pace"
  #still = 0 // looks in a row with nothing new in them
  #fresh = 0 // new lines in this look
  #ahead: number | undefined // his last thought stands in the future, because a clock was put back. Then the rest counts from here
  #kept: number[] = [] // what he kept on purpose in this thought
  #inner: Inner
  #night = { start: 0, paid: 0, failed: 0, next: 0 } // the tries to dream in this sleep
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
    world.startName(o.name)
    world.on('law', (l: { id: string }) => o.journal.write({ ...this.#here(), kind: 'event', text: 'A law answered a try', law: l.id }))
    if (grows('wise')) this.#days = new DayList(memory.dir)
    world.on('wentBack', (now: number, by: number) => { memory.wentBack(now, by); this.#days?.wentBack(now, by) })
    world.on('event', (text: string) => this.#notice(text))
    world.on('habit', (text: string) => { this.#told.add(memory.keep({ ...this.#here(), text, kind: 'happened', strength: 0.35, held: true }).id); o.journal.write({ ...this.#here(), kind: 'event', text }) })
    world.on('heard', (s: Speech) => { if (s.name) memory.people.hear(s.name, s.at) })
    world.on('change', () => { if (world.state.activity.kind === 'sleep') void this.dream() })
    this.#sort()
    this.#file = new TalkFile(memory.dir, [o.model, ALL_TOOLS, grows('sense') ? knowsNow(FACTS) + EACH_BEGINS : FACTS])
    this.#resume()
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
  #first(rules: readonly string[] = []) { const { name } = this.#o.world.state; return `${name ? `Your name is ${name}. ` : ''}You can do whatever you want.${knowsNow(FACTS)}${grows('learns') ? KNOWS_TONGUE : ''}${grows('pace') ? IN_A_ROW : ''}${grows('sense') ? EACH_BEGINS : ''}${rules.length ? `\n\n${RULES}\n${rules.join('\n')}` : ''}` }

  /** After a sleep his day is sorted, also when the program was off in the night. The log keeps what became of each moment. */
  #sort() {
    const { world, memory, journal } = this.#o, s = world.state
    memory.away = s.away
    if (s.died) return // that day was never stored
    memory.sort(s.events, s.slept, world.now(), { has: n => journal.steps.some(j => j.kind === 'night' && j.at === n.end), put: night => { journal.write({ ...this.#here(), at: night.end, kind: 'night', night }) } })
  }
  /** The end of the last night, or of the last time that nobody was there to act for him. What he had in his head before it is only what he remembers. */
  get #woke() { return Math.max(this.#o.world.state.slept, this.#o.memory.last?.end ?? 0) }

  get dreaming() { return this.#dreaming }

  /** The conversation starts again. What came of his last acts goes over, but not after a night. */
  #forget(over = true) {
    this.#before = over ? [...this.#before, ...outcomes(this.#talk, this.#results)] : []
    if (grows('sense')) { const said = over && this.#talk.length ? lastWords(this.#talk) : ''; this.#words = said ? { at: this.#at, text: said } : over ? this.#words : undefined; this.#sights.clear() }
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

  /** Who writes is somebody too: he remembers the words and the person. */
  #letter(): string {
    const { world, memory } = this.#o, w = world.state.wild, letter = w.mail[0], waiting = w.mail.length, result = world.readLetter()
    if (!letter || w.mail.length === waiting) return result
    this.#told.add(memory.keep({ ...this.#here(), text: `A letter${letter.from && ` from ${letter.from}`} said: "${cut(cleanWords(letter.text), 300)}"`, kind: 'happened', strength: 0.5, held: true }).id)
    if (!letter.from) return result
    return `${result}\n${memory.people.about(memory.people.wrote(letter.from, world.now()), world.state.born, 0)}`
  }

  #here() {
    const { world } = this.#o, s = world.state, f = feelingOf(s, world.now())
    const near = placesFrom(s).filter(p => p.name !== 'heap').map(p => [Math.hypot(p.stand[0] - s.x, p.stand[1] - s.z), p.name] as const).sort((a, b) => a[0] - b[0])[0]
    return { at: world.now(), place: near && near[0] < 3 ? near[1] : '', feeling: f.word, mood: Math.round(s.mood.level) }
  }

  #notice(text: string) {
    const { memory, journal } = this.#o, speech = isSpeech(text), strength = speech ? 0.5 : MARKS.find(([r]) => r.test(text))?.[1]
    // It is in this conversation already. What each day has is held too, so that the night can make one thing of it, or let it go.
    if (strength || SMALL.test(text)) this.#told.add(memory.keep({ ...this.#here(), text, kind: strength ? 'happened' : 'small', strength: strength ?? 0.1, held: true, ...(isDeed(DEEP, text) && { deep: true as const }) }).id)
    if (fromPaws(text)) this.#o.world.grown.drives?.made(text, this.#o.world.now())
    this.#sort()
    if (!speech && (BY_ITSELF.test(text) || BAD_TIME.test(text))) journal.write({ ...this.#here(), kind: 'event', text })
  }

  /** What he wants, when it fits: all of it at a start and in the morning, else what belongs to this moment, or one now and then. */
  #wanted(first: boolean, names: string[], place: string): string[] {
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
    const one = out.length || quiet ? undefined : wishes.passing(now)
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
  /** What he told somebody that he will do. Not while somebody speaks, and with pain or fear it waits, as his plan does. */
  #promised(heard: boolean): string[] {
    const { world, memory: { will } } = this.#o, { needs } = world.grown, it = heard || world.state.body.fear >= 50 ? undefined : will.promised(world.state, world.now(), t => needs?.stays(t) !== false)
    if (!it) return []
    this.#then.push(it.came)
    return [it.text]
  }
  /** The time of his life, without the time in which nobody was there for him. Only with his drive: without it a plan keeps no time. */
  get #lived(): number | undefined { const { world } = this.#o; return world.grown.drives ? world.now() - (world.state.away ?? 0) : undefined }
  /** With his drive the plan is before him in each thought, in few words, as long as something comes of it. planned: he sees all of it in this one. */
  #inShort(planned: boolean): string | undefined {
    const { wishes } = this.#o.memory, w = wishes.working, lived = this.#lived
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
  #marks(...all: (Wish | undefined)[]) { const { world } = this.#o; for (const w of all) { markWaits(w, t => world.grown.waits(t, world.state, world.now())); markEnds(w, world.state, world.now(), (t, parts) => this.#said(t) || this.#seenNow.includes(t) || this.#works(parts).length > 0) } }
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
    const { world } = this.#o, open = new Set(begun(world.state, world.now())), has = present.join(' '), paws = /\bpaws?\b|\bhold\b/i.test(has), body = (l: string) => /^You(r| are| feel)?\b[^(]*$/.test(l) && NEED_KEYS.some(k => aboutNeed(l, k))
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
  /** What he does with the plan of a wish, and what he is told about it. */
  #plans(w: Wish, { steps, done, gave_up, why, work_on }: ReturnType<typeof planIn>): string {
    const { wishes } = this.#o.memory, out: string[] = [], lived = this.#lived
    if (steps) {
      const had = !!w.plan
      wishes.plan(w, steps, true, lived); this.#marks(w)
      if (steps.length) { this.#planned = this.#o.world.now(); out.push(`You have ${had ? 'another plan' : 'a plan'} for it now, and it is what you work on.${steps.length > MOST_STEPS ? ` Your head holds ${MOST_STEPS} steps of a plan. The last ones are not in it.` : ''}`) } else if (had) out.push('You have no plan for it any more.')
    }
    if (done.length) {
      const now = wishes.stepsDone(w, done, lived === undefined ? undefined : { lived, why })
      this.#marks(w)
      out.push(!w.plan ? 'You have no plan for this wish.' : `${now.length ? `You call this done: ${now.map(s => s.text).join('; ')}.` : 'That step was done already, or it is not in your plan.'} ${sayNext(w, 'You called each step of it done.')}`)
    }
    if (gave_up.length && lived !== undefined) {
      const now = wishes.stepsDone(w, gave_up, { lived, gone: true, why })
      this.#marks(w)
      out.push(!w.plan ? 'You have no plan for this wish.' : `${now.length ? `You gave this up: ${now.map(s => s.text).join('; ')}.` : 'That step was over already, or it is not in your plan.'} ${sayNext(w, 'No step of it is open.')}`)
    }
    if (work_on && !out.length) { if (w.plan) { wishes.workOn(w, lived); this.#marks(w); this.#planned = this.#o.world.now(); out.push(wishes.sayPlan(w)) } else out.push('You have no plan for this wish.') }
    return out.join(' ')
  }
  #end(w: Wish, is: 'came true' | 'could not be' | 'let go', why = '') {
    const { world, memory } = this.#o, now = world.now()
    const true_ = is === 'came true'
    memory.wishes.end(w, true_ ? 'done' : 'dropped', now, this.#lived === undefined ? undefined : why)
    this.#means()
    if (true_ && now - w.at >= HOUR) world.cameTrue()
    this.#told.add(memory.keep({ ...this.#here(), text: `${is === 'let go' ? 'You let go of something you wanted' : `Something you wanted ${is}`}: ${w.text}`, kind: 'happened', strength: true_ ? 0.6 : 0.4, held: true }).id)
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
    const tells = world.describe(true, memory.wishes.working && nowOf(memory.wishes.working)), present = grows('sense') ? presentOf(world) : [] // in this order: describe() brings his body to now
    if (present.length) this.#stands = present
    const now = this.#apart([...this.#inner.soften(tells, first || mist).split('\n'), ...(mist ? [MIST] : this.#mist.told ? [CLEAR] : [])]), about: string[] = [], events = first ? s.events.filter(e => e.at >= (memory.last?.start ?? 0) && !this.#left.events.has(`${e.at} ${e.text}`) && !heard.some(h => h.at === e.at && saidLine(h) === e.text) && !(now.includes(e.text) && here.at - e.at < HOUR)).slice(-25).map(e => ({ at: e.at, text: e.text.replace(/^Heard a voice/, 'A voice said') })) : []
    if (present.length) { this.#seenNow = tells.split('\n'); this.#marks(...memory.wishes.open) } // no fact stands beside a step when it stands there anyway
    // Only what is new, and always what people say. Then what he smells, hears and feels on his skin.
    const pain = world.grown.needs?.worst, quiet = (pain?.step ?? 0) >= 3, afraid = pain?.step === 4 && !first && !heard.length, senses = this.#inner.sense(heard, quiet)
    this.#fresh = [...present, ...now].filter(l => !/^It is day \d/.test(l) && !this.#lines.has(l)).length + senses.length
    let words = this.#inner.clock([...now.filter(l => /^It is day \d|(says|said): "/.test(l) || !this.#lines.has(l)), ...senses].join('\n'), first)
    this.#lines = new Set([...present, ...now])
    // Who speaks, and what fits to them, to the place and to the last thing he said to himself, comes to mind.
    for (const name of new Set(heard.map(h => h.name))) {
      const p = name && people.find(name)
      if (!p || this.#known.has(`${p.id} ${p.visits}`)) continue
      this.#known.add(`${p.id} ${p.visits}`)
      about.push(people.about(p, s.born, heard.filter(h => people.find(h.name) === p).length))
    }
    const last = this.#talk.at(-1), said = last?.role === 'assistant' && Array.isArray(last.content) ? last.content.map(b => (b.type === 'text' ? b.text : b.type === 'tool_use' ? thoughtIn(b.input) : '')).join(' ') : ''
    const own_ = first && this.#words && this.#words.at >= this.#woke && here.at - this.#words.at < WORDS_LAST ? kept(cut(this.#words.text, 2000), WORDS_LONG) : '', mine = thoughts.some(e => e.text.includes(own_)) ? '' : own_ // what he was about to do, when his thoughts begin again
    // With "sense" an old memory comes for a voice, at a start, and for a place or a thing that is new to him in this conversation. Else his own life would be told to him again and again.
    const sights = grows('sense') ? this.#newHere(here.place) : undefined, thin = !!sights && !sights.length && !heard.length && !first && !afraid
    const spoken = heard.map(h => `${h.name} ${h.text}`), told = new Set([...heard.map(saidLine), ...events.map(e => e.text)])
    const found = thin ? [] : memory.recall([...spoken, ...spoken, here.place, world.held()?.name ?? '', ...(sights && !first && !heard.length && !afraid ? sights : [said, mine]), this.#inner.scent].join(' '), here.place, here.mood, here.at, this.#told, heard.length ? 6 : first ? 5 : afraid ? 12 : 2, heard.some(h => ASKS_HARM.test(h.text)) ? m => this.#inner.pull(m) + (HARM.test(m.text) ? 0.8 : 0) : this.#inner.pull).filter(m => !told.has(m.text) && !thoughts.some(e => alike(m.text, e.text)) && memory.say(m, s.born, here.at) && (!afraid || aboutNeed(m.text, pain.key))).slice(0, afraid ? 1 : undefined)
    const memories = found.map(m => memory.say(m, s.born, here.at)), planned = this.#plan(first, now), wanted = [...this.#forDay(first, quiet), ...this.#wanted(first, [...new Set(heard.map(h => h.name))], here.place), ...planned, ...this.#promised(heard.length > 0)], short = this.#inShort(planned.length > 0)
    for (const m of found) this.#told.add(m.id)
    if (heard.length) for (const m of memory.moments) if (told.has(m.text)) this.#told.add(m.id) // what somebody says now is no memory a moment later
    this.#then.push(() => { memory.came(found, here.at); if (found.some(m => m.mood >= 60 && people.all.some(p => p.visits > 1 && m.text.includes(p.name)))) world.thinksOf() })
    const own = first || heard.length || wanted.length || quiet ? undefined : this.#inner.passing(here.place, this.#told)
    this.#fresh += wanted.length + memories.length + (own ? 1 : 0)
    if (about.length) words += `\n${about.join('\n')}`
    // Of the day before the night he has only what the night made of it. What has no time any more, and what stayed from the dream, only comes to his mind.
    const night = first ? memory.yesterday(here.at, YESTERDAY).filter(m => !this.#told.has(m.id) && !told.has(m.text)) : [], clear = night.filter(m => m.kind !== 'night' && memory.worn(m, here.at) < UNCLEAR)
    for (const m of night) { this.#told.add(m.id); if (!clear.includes(m)) memories.push(memory.say(m, s.born, here.at)) }
    if (memories.length) words += `\nThis comes to your mind:\n${memories.join('\n')}`
    if (first) {
      const diary = thoughts.map(e => `${world.when(e.at)}: ${e.text.replace(OWN_TIME, '')}`).join('\n'), came = this.#before.filter(b => !diary.includes(b)), dream = memory.dreams.at(-1), away = people.away(here.at, s.born)
      if (away) { about.push(away); this.#then.push(() => { people.missed(here.at); world.misses() }) }
      words = [
        !s.name && 'You have no name.',
        memory.self && `Who you are, in your own words:\n${memory.self}`,
        dream && here.at - dream.at < 14 * HOUR && `You dreamed: ${dream.text}`,
        thoughts.length > 0 && `${world.making.pages.all.length ? 'From your diary' : 'Thoughts that you kept'}:\n${diary}`,
        clear.length > 0 && `Before you slept:\n${clear.map(m => memory.say(m, s.born, here.at)).join('\n')}`,
        events.length > 0 && `Before now:\n${events.map(e => `${world.when(e.at)}: ${e.text}`).join('\n')}`, came.length > 0 && `What came of the last things that you did:\n${came.join('\n')}`, mine && `Your last words to yourself: "${mine}"`, away, ...(present.length ? [`Now:\n${present.join('\n')}\n\n${words}`, ...wanted] : [...wanted, `Now:\n${words}`]), // what is, stands before what he wants
      ].filter(Boolean).join('\n\n')
    } else if (wanted.length) words += `\n${wanted.join('\n')}`
    if (own) words += `\n${own}`
    if (short) words += `\n${short}`
    if (present.length && !first) words = `Now:\n${present.join('\n')}\n\n${words}`
    content.push({ type: 'text', text: words })
    return { content, heard, recalled: [...senses, ...about, ...wanted, ...memories, ...(own ? [own] : []), ...(short ? [short] : [])] }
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
    const { world, client, purse, journal, memory, dreams, model, long = true, bored = false } = this.#o
    if ((!long && !bored) || !dreams || dreams === model) return undefined
    const at = { state: world.state, now: world.now(), steps: () => journal.steps, heard }, { drives } = world.grown
    const why = (long ? whyLong({ ...at, first, night: memory.last, woke: this.#woke, tries: this.#tries }) : undefined) ?? (bored && drives && !world.grown.needs?.quiet ? whyBored({ ...at, bored: drives.bored(funAt(world.state, at.now), at.now), plan: memory.wishes.working, lived: this.#lived! }) : undefined)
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
      throw new Error(`The answer ended with ${stop}`)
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
    const calls = m.content.filter(b => b.type === 'tool_use'), empty = !calls.length && !m.content.some(b => b.type === 'text' && b.text.trim()) // without words and without acts he did nothing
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
      throw new Error(`The answer ended with ${m.stop_reason}`)
    }
    this.#results = []
    // An empty answer is not sent back.
    this.#talk.push(next, ...(empty ? [] : [{ role: 'assistant' as const, content: m.content }]))
    this.#save()
    const quick = grows('pace'), step_ = () => world.grown.needs?.step ?? 0, acts: Last['acts'] = []
    let came: string[] = [], stopped: '' | typeof STOPPED | typeof LEFT = '' // what he did not make since this look, and what he reads for the rest of the row, when it waits
    this.#still = this.#fresh ? 0 : this.#still + 1
    for (const [i, c] of calls.entries()) {
      if (over()) return
      const slept = world.state.activity.kind === 'sleep' // his body was faster than his mind
      if (world.state.activity.kind !== 'idle') free() // it can take hours until he begins this
      await world.settled()
      if (over()) return
      if (stopped && !(stopped === LEFT && INSIDE.has(c.name))) { // a visitor who asked gets his answer, also when his paws could not do what came before it
        this.#results.push({ type: 'tool_result', tool_use_id: c.id, content: stopped, is_error: true })
        Object.assign(did[i]!, { result: stopped, ok: false })
        this.#save(); journal.write({ ...step, did }, i === calls.length - 1)
        continue
      }
      const had = new Set(world.state.events), body = world.state.activity, was = step_(), start = world.now(), usual = c.name === LOOK_AFTER.name
      if (usual) free()
      const [content, ok, worked] = slept ? ['You fell asleep before you did it.', false, false] as const : usual ? await this.#after(actIn(c.input)) : quick ? await this.#near(c.name, actIn(c.input), free) : this.#do(c.name, actIn(c.input)), from = world.now()
      if (over()) return
      const { ties } = world.grown, a = world.state.activity, move = { name: c.name, input: actIn(c.input), ...(a !== body && a.kind === 'gather' && { n: a.many }) }
      if (!slept && !usual) ties?.did(move, ok && worked, from, world.state)
      this.#results.push({ type: 'tool_result', tool_use_id: c.id, content, is_error: !ok })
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
      if (this.#lived !== undefined && ok && !unsure.has(i)) this.#learns(c.name, actIn(c.input), content, news, failed.has(i))
      if (ok && short && !unsure.has(i)) { this.#results.at(-1)!.content = did[i]!.result = content.replace(/\.$/, ', but only for a short time.'); this.#save(); write() }
      const but = cut(did.flatMap((d, i) => (d.result && (!d.ok || failed.has(i)) ? [d.result] : [])).join(' '), 300)
      if (but && this.#kept.length) this.#o.memory.failed(this.#kept, but)
      if (!quick) continue
      const inside = INSIDE.has(c.name), act = { name: c.name, ok, worked: worked && !failed.has(i), took: world.now() - start } // what is only in his head breaks no row
      acts.push(act)
      came = notHis(world.state.events.filter(e => !before.has(e)).map(e => e.text))
      if (stopsChain(inside ? { ok: true, worked: true } : act, came, was, step_())) stopped = came.length || step_() > was ? STOPPED : LEFT
    }
    if (quick) this.#last = { at: world.now(), acts, news: came.length > 0, step: step_(), newLines: this.#fresh, still: this.#still }
    this.#inner.after(did.map((d, i) => (failed.has(i) || unsure.has(i) ? { ...d, done: false } : d)), step.self ?? [], this.#here().place)
    // A try is what he does with his paws, or a way that he wanted to go. What he makes ends the row, and what only keeps him alive changes nothing.
    const tried = did.flatMap((d, i) => (!d.result || d.result === STOPPED || d.result === LEFT || unsure.has(i) || INSIDE.has(d.name) || LOOKS.has(d.name) ? [] : [{ name: d.name, bad: !d.ok || failed.has(i) }]))
    if (tried.some(d => !d.bad && MAKES.has(d.name))) this.#tries = 0
    else if (tried.some(d => d.bad)) this.#tries++
    const stays = u.output_tokens - (long ? (u.output_tokens_details?.thinking_tokens ?? 0) : 0) // the long thinking itself is not read again
    if (size + stays > this.#began + (grows('sense') ? LONGEST : LONGER)) this.#forget()
  }

  /** Only with his drive: what did not work and what he saw then stays for a time, and when he works on a plan, what he found out stays with it. news: what happened in this act. */
  #learns(name: string, input: Record<string, unknown>, result: string, news: string[], failed: boolean) {
    const { world, memory: { wishes } } = this.#o, w = wishes.working, tried = news.find(t => /^Tried to /.test(t)), why = without(result.replace(/ You still hold [^.]*\./, '')), found = news.find(t => /^Found out (how|that)/.test(t))
    const said = tried && `You ${tried[0]!.toLowerCase()}${tried.slice(1).replace(/\. It did not work$/, '')}`, did = `${said}.` // what he tried stays with what came of it: "It lies in the air" alone says nothing later
    if (failed && said && why) world.grown.drives!.failed(said, why, world.now())
    if (!w || INSIDE.has(name) || !world.grown.drives) return
    // Did he do it for his plan? His own words for the wish and the open step say it, and only an act that changes something counts.
    const step = openStep(w), about = wordsIn(`${w.text} ${step?.text ?? ''}`), at = [input.what, input.things, input.on, input.idea, input.thing, input.target], text = (all: unknown[]) => wordsIn(all.flat().filter(v => typeof v === 'string').join(' ')), of = text([name === 'try' ? input.action : name, ...at]), mine = [...of].some(x => about.has(x))
    if (!mine) return // what he found out by another act is no step on this way, and it does not hold the plan alive
    // For the step itself only the things count, not the word for the act: a walk to the tree is not for "Walk to the lake".
    if (step && [...text(at)].some(x => wordsIn(step.text).has(x))) world.grown.drives.acted(step.text, this.#lived!)
    const learned = found ? without(`You ${found[0]!.toLowerCase()}${found.slice(1)}.`) : failed && tried && why ? `${did} ${ending(why, Math.max(40, (grows('sense') ? 2 : 1) * SHORT - did.length - 1))}` : ''
    if (learned || (!failed && (MAKES.has(name) || name === 'gather'))) wishes.worked(w, this.#lived!, learned || undefined)
  }

  /** Is this the sleep of his night? A nap brings no dream, but when he has had none for a whole day, any long sleep does. With "sense" a day is a whole one after eighteen hours: a sleep at dusk can take the place of the night, and he would have no dream at all.
   *  When he falls asleep again in the same night he dreams only if something came between that leaves a mark. Without a dream the lines wait for the next one. */
  #isNight({ start, until }: { start: number; until: number }) { const { world, memory } = this.#o, h = hourOf(start), last = Math.max(memory.dreamed, world.state.born)
    if (memory.dreamed && start - last < 14 * HOUR && !memory.moments.some(m => m.kind === 'happened' && m.strength >= 0.5 && m.at > last && m.at <= start)) return false
    return start - last >= (h < 5 || h >= 18 || until - start >= WHOLE ? (memory.dreamed ? 6 : 0) : grows('sense') ? 18 : 24) * HOUR }

  /** Once in each night: a dream, what stays from the day, and who he is. It is a request of its own, so no thinking goes from one model to the other. */
  async dream(): Promise<void> {
    const { world, client, purse, memory, journal } = this.#o, a = world.state.activity
    if (this.#ending || world.state.died || this.#dreaming || !world.state.woke || a.kind !== 'sleep' || a.until - a.start < 2.5 * HOUR || memory.dreamed === a.start || !this.#isNight(a) || purse.empty) return
    if (this.#night.start !== a.start) this.#night = { start: a.start, paid: 0, failed: 0, next: 0 }
    const night = this.#night
    if (night.paid >= 3 || world.now() < night.next) return // at most three answers in one night
    this.#dreaming = true
    const free = this.#holds()
    // When the model of the night gave a bad answer, or could not be reached twice, the one of the day dreams. So he still has a night.
    let model = night.paid >= (grows('sense') ? 2 : 1) || night.failed >= 2 ? this.#o.model : (this.#o.dreams ?? this.#o.model)
    try {
      const now = world.now(), s = world.state, from = Math.max(memory.dreamed, a.start - 24 * HOUR, s.back.at(-1)?.at ?? 0) // of the day before a death only his memory tells
      const all = [
        ...s.events.filter(e => e.at >= from && !this.#left.events.has(`${e.at} ${e.text}`) && !isDeed(/^(Said(:| something)|Wrote in the diary|Kept a thought)/, e.text)).map(e => ({ at: e.at, text: e.text.replace(/^Heard a voice/, 'A voice said') })),
        ...s.diary.filter(e => e.at >= from).map(e => ({ at: e.at, text: `${world.making.pages.all.length ? 'Your diary' : 'You thought'}: ${e.text}` })),
        ...journal.steps.filter(j => j.kind === 'thought' && j.at >= from && j.at <= now && (j.stop === 'tool_use' || j.stop === 'end_turn')).flatMap(j => [
          ...selfLines(j),
          ...(j.did ?? []).filter(d => d.ok).flatMap(d => { // only what he really did
            const i = d.input as Record<string, string>
            return d.name === 'say' ? [{ at: j.at, text: `You said: "${i.words}"` }] : d.name === 'talk_to_yourself' ? [{ at: j.at, text: `To yourself: ${i.words && cut(i.words, 600)}` }] : d.name === 'feel' ? [{ at: j.at, text: `You felt ${i.feeling}: ${i.why}` }] : d.name === 'remember' ? [{ at: j.at, text: `You kept: ${i.memory}` }] : []
          }),
        ]),
      ].sort((x, y) => x.at - y.at)
      // A long day has more lines than fit. What was said, letters and what left a mark come first, and the rest is taken from the whole day.
      const large = (e: { text: string }) => SPEAKS.test(e.text) || /^You said: |letter/i.test(e.text) || MARKS.some(([r]) => r.test(e.text)), rest = all.filter(e => !large(e))
      const kept = evenly(all.filter(large), Math.max(DAY_LINES * 0.75, DAY_LINES - rest.length)), lines = new Set([...kept, ...evenly(rest, DAY_LINES - kept.length)])
      const day = all.filter(e => lines.has(e)).map(e => `${world.when(e.at)}: ${e.text}`)
      // Strong memories and some old ones by chance: dreams are made of both.
      const some = memory.forNight(from, now, m => this.#left.moments.has(m.id)), no = all.filter(e => DENIED.test(e.text)).map(e => e.text).join(' ')
      const doubted = no ? memory.recall(no, '', this.#here().mood, now, new Set(memory.moments.filter(m => m.at >= from || some.includes(m) || !canBeWrong(m) || this.#left.moments.has(m.id)).map(m => m.id)), DOUBTED) : []
      // Only what he thinks gets a number, so what happened and what must stay cannot be taken for wrong.
      const past = [...some, ...doubted].sort((a, b) => a.at - b.at), beliefs = past.filter(canBeWrong), old = past.map(m => `${canBeWrong(m) ? `${beliefs.indexOf(m) + 1}. ` : ''}${memory.say(m, s.born, now)}`), strongest = memory.day(a.start).filter(o => o.m.at >= from && o.m.kind !== 'small' && !this.#left.moments.has(o.m.id)).slice(0, STRONGEST).map(o => memory.textOf(o.m))
      const wants = memory.wishes.open.map(w => memory.wishes.say(w, s.born)), work = memory.wishes.working, open = begun(s, now), cares = world.grown.ties?.forNight(s, now) ?? [], felt = world.grown.needs?.forNight(from, now, s, world.grown.ties?.bed(s)) ?? []
      // Not with describe(): a thought can be on its way, and what that one was told must stay as it is. His body is at now, for each change of the world comes after its last step.
      const sense = grows('sense'), present = sense ? presentOf(world) : [], seen = sense ? this.#lies() : []
      this.#stands = present; this.#seenNow = open
      this.#marks(...(sense ? memory.wishes.open : [work]))
      const left = open.filter(l => !this.#said(l)).map(l => this.#bare(l))
      const wise = world.grown.part<Wisdom>('wise'), grade = wise?.gradeOf() ?? 0, tallies = new Map((world.grown.by('wise', p => p.talliesOf()) ?? []).map(o => [sayable(o.key), o])), over = this.#days?.over(s, a.start, memory.last?.start)
      const words = [memory.self && `Who you are, in your own words:\n${memory.self}`, old.length && `Older memories:\n${old.join('\n')}`, wants.length && `What you want:\n${wants.join('\n')}`, work && memory.wishes.sayPlan(work), present.length > 0 && `How it is with you now:\n${[...present, ...(wise ? [`It is ${seasonOf(now, s)}.`] : [])].join('\n')}`, left.length > 0 && `What you have begun:\n${left.join('\n')}`, seen.length > 0 && seen.join('\n'), memory.tastes.words(), strongest.length > 0 && `The strongest of your day:\n${strongest.join('\n')}`, cares.length > 0 && `What you look after:\n${cares.join('\n')}`, felt.length > 0 && `How your body was today:\n${felt.join('\n')}`, `Your day:\n${day.join('\n')}`, over, tallies.size > 0 && `What your days have shown:\n${[...tallies].map(([name, o]) => `${name}: ${sayable(o.text)}`).join('\n')}`, this.#hands(from), s.body.fear >= 25 && (s.body.fear >= 50 ? 'You fell asleep with a deep fear in you, and your heart still beats fast.' : 'You fell asleep uneasy.'), 'You are asleep. This was your day, and now you dream.'].filter(Boolean).join('\n\n')
      const plain = world.grown.needs ? NIGHT_EACH : NIGHT, form = wise ? wiser(plain, tallies.size > 0, grade) as typeof NIGHT : plain, ask = (more: boolean, by = model) => ({
        model: by, max_tokens: more ? LONG_ANSWER : 8000, system: wise ? this.#first(world.grown.by('wise', p => p.rulesOf())) : this.system, thinking: { type: 'adaptive' as const, display: 'summarized' as const },
        output_config: { effort: more ? 'high' as const : 'low' as const, format: { type: 'json_schema' as const, schema: sense ? withEnd(form) : form } }, messages: [{ role: 'user' as const, content: words }],
      })
      // With "sense" the night thinks longer over his day, but only in the first try: one that took too long would take too long again. When its longest answer does not fit under the limit of the day it is a short one, then one of the model of the day, and then nobody dreams before there is new money.
      const body = sense ? [...(night.paid || night.failed ? [] : [ask(true)]), ask(false), ask(false, this.#o.model)].find(p => purse.today + mostFor(p) + (world.busy ? this.#dearest : 0) <= purse.limit) : ask(false)
      if (!body) { night.next = now + AGAIN.at(-1)!; return }
      model = body.model
      const m = await client.messages.create(body).catch((e: unknown) => { this.#notRead(e, 'dream', [], past.map(m => m.id)); throw e })
      this.#wasRead('dream')
      const usd = priceOf(model, m.usage)
      purse.pay(usd)
      night.paid++
      if (world.state.died || (world.state.back.at(-1)?.at ?? 0) > now) return
      if (m.stop_reason === 'refusal') this.#leaveOut([], past.map(m => m.id), ++this.#refused)
      if (m.stop_reason !== 'end_turn') throw new Error(`The dream ended with ${m.stop_reason}`)
      const d = JSON.parse(m.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('')) as { dream: string; stays: string[]; i_am: string; wishes?: { number: number; wish: string; is: string; when?: string; steps?: { step: string; done: boolean }[]; work_on?: boolean }[]; no_longer_true?: { number: number; found: string }[]; proved?: { key?: unknown; words?: unknown } } & Wanted
      const dream = cut(d.dream.trim(), 1500), i_am = cut(d.i_am.trim(), 1500), who = i_am.length * 5 < memory.self.length ? '' : i_am, awake = wordsIn([words, ...all.map(e => e.text)].join('\n')), dreamt = wordsIn(dream), stays = d.stays.map(t => cut(t.trim(), 300)).filter(t => t && !onlyDreamt(wordsIn(t), dreamt, awake)).slice(0, 8), here = this.#here()
      // First what ends, then what changes, then what is new: so there is room for it. A change of a wish that he does not have is a new one.
      const kinds = (d.wishes ?? []).slice(0, 2 * MOST_OPEN).map(n => (n.is === 'changed' && !memory.wishes.find(n.number) ? { ...n, is: 'new' } : n)), turn = (is: string) => ['changed', 'new'].indexOf(is)
      const wishes = kinds.sort((a, b) => turn(a.is) - turn(b.is)).flatMap(({ number, wish, is, steps = [], work_on = false, when: words = '' }) => {
        const when = world.grown.needs ? words.trim() : ''
        const plan = steps.map(p => ({ text: p.step, ...(p.done && { done: true as const }) })).filter(p => p.text.trim()), text = wish.trim() // a new one is new, whatever its number. But a plan can be for one that he has
        const w = is === 'new' ? (plan.length || when ? memory.wishes.same(text) : undefined) : memory.wishes.find(number)
        if (w && (is === 'came true' || is === 'could not be' || is === 'let go')) this.#end(w, is)
        else {
          const other = w && text && text !== w.text, on = w ?? (is === 'new' && text && !memory.wishes.same(text) ? memory.wishes.add(text, when, now, s.born, s.away) : undefined)
          if (!on || (w && !other && !plan.length && !work_on && !when)) return []
          if (w && (other || when)) memory.wishes.change(w, other ? text : undefined, when && !(eachOf(when) && !w.each && memory.wishes.full(when)) ? when : undefined, now, s.born, s.away)
          if (plan.length) memory.wishes.plan(on, plan, work_on || !memory.wishes.working, this.#lived)
          else if (work_on && on.plan) memory.wishes.workOn(on)
          this.#means(on)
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
      for (const t of this.#days?.leaves(d, a.start, now, grade, known) ?? []) wishes.push(`For the day: ${t}`)
      this.#refused = 0
      this.#newDay = true
      this.#file.drop()
      const step = journal.write({
        ...here, kind: 'dream', text: dream, stays, who, wishes, usd, model, stop: m.stop_reason, first: true,
        thinking: m.content.flatMap(b => (b.type === 'thinking' && b.thinking.trim() ? [b.thinking.trim()] : [])).join('\n\n'),
        tokens: { new: m.usage.input_tokens, cached: m.usage.cache_read_input_tokens ?? 0, out: m.usage.output_tokens },
      })
      journal.keepRaw(step, [words], d)
    } catch (e) { night.next = world.now() + AGAIN[Math.min(night.failed++, AGAIN.length - 1)]!; this.#trouble('A dream failed', e) } finally { this.#dreaming = false; free() }
  }

  /** For the dream, only with "sense": what lies where, and which things stay where they are. So a step of the night does not ask for what cannot be done. Not what is in a trap: he has not looked since. */
  #lies(): string[] {
    const { world } = this.#o, s = world.state, far = (o: { x: number; z: number }) => Math.hypot(o.x - s.x, o.z - s.z), by = new Map<string, Set<string>>()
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

  /** What his paws did with this day, and the step of his plan that stays open. Only with his drive. from: since when the day goes. */
  #hands(from: number): string {
    const { world, memory } = this.#o, { drives } = world.grown, s = world.state
    if (!drives) return ''
    // The state holds his last 200 events, and his memory the day. In an old life nothing is written down yet, and then his memory has to say it.
    const { last } = drives.file, all = [...memory.moments.filter(m => m.kind === 'happened' || m.kind === 'small'), ...s.events, ...(last ? [last] : [])].sort((a, b) => a.at - b.at)
    return [paws(all.filter(e => e.at >= from), last ? { ...last, sure: true } : all.findLast(e => fromPaws(e.text)), s.born, world.state.activity.kind === 'sleep' ? world.state.activity.start : world.now()), staysOpen(drives, memory.wishes.working, this.#lived!)].filter(Boolean).join('\n')
  }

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

  /** Does it, and tells if it worked: then his body began something, or something changed. "There is no water within reach." is an answer, but he did not drink. */
  #do(name: string, input: Record<string, unknown>): [string, boolean, boolean] {
    const w = this.#o.world
    if (!INSIDE.has(name)) w.mine()
    const was = w.state.activity
    let changed = false
    const note = () => { changed = true }
    w.on('change', note)
    try {
      const [result, ok] = this.#act(name, input), a = w.state.activity
      return [result, ok, ok && (result === UNSURE || !NO.test(result)) && (INSIDE.has(name) || LOOKS.has(name) || changed || (a !== was && a.kind !== 'idle'))]
    } finally { w.off('change', note) }
  }

  /** With "pace": what he wants to take, eat, drink or see closely lies some steps away. Then he goes there and does it, as anybody does, and needs no thought for the steps. What comes between ends it after the walk. free: from here on he can be stopped. */
  async #near(name: string, input: Record<string, unknown>, free: () => void): Promise<[string, boolean, boolean]> {
    const { world } = this.#o, s = world.state, first = this.#do(name, input), doing = () => world.state.activity.kind, word = input.what ?? input.thing ?? input.target, looks = name === 'look_at'
    if (!first[1] || (first[2] && !looks) || !goesFor(name) || !(name === 'drink' || name === 'wash' || typeof word === 'string') || !/ within reach\b| too far away |here that you can eat\./.test(first[0]) && !(name === 'go_on' && /^There is no ".*" beside you\./.test(first[0]))) return first
    const had = new Set(s.events), { woke } = s, went = world.goNear(name, String(word ?? ''))
    if (went === undefined || doing() !== 'walk') return first
    free()
    while (doing() === 'walk' && !world.state.died) await world.clock.wait(250)
    const came = world.state.events.filter(e => !had.has(e)).map(e => e.text)
    if (world.state.died || doing() !== 'idle' || world.state.woke !== woke || notHis(came).length || came.some(t => /^(Went behind|Fell asleep|Woke)/.test(t))) return [went, true, false]
    const then = this.#do(name, input)
    return [`${went} ${then[0]}`, then[1], then[2]]
  }
  /** His usual way with a thing of his, as one act: it goes on until it is over or something stops it. */
  async #after({ thing }: Record<string, unknown>): Promise<[string, boolean, boolean]> {
    const { world } = this.#o, { ties } = world.grown, was = world.state.activity
    if (!ties) return [`You cannot do "${LOOK_AFTER.name}".`, false, false]
    if (typeof thing !== 'string' || !thing.trim()) return [unclear('thing'), false, false]
    try { const { says, worked } = await lookAfter(world, ties, thing.trim()); return [sayable(says), true, worked] } catch (e) { const [says, ok] = this.#broke(LOOK_AFTER.name, e, was); return [says, ok, ok] }
  }
  /** Nobody knows how much of the act he did. His body goes on with what it does now, and he is told only what is true in any case. */
  #broke(name: string, e: unknown, was: State['activity']): [string, boolean] {
    const w = this.#o.world
    if (!faults.goOn) throw e
    faults.count++
    this.#trouble(`${BROKE} (${name})`, faultIn(e))
    w.goesOn()
    return w.state.activity !== was && w.state.activity.kind !== 'idle' ? [UNSURE, true] : [WENT_WRONG, false]
  }

  #act(name: string, input: Record<string, unknown>): [string, boolean] {
    const w = this.#o.world, { memory } = this.#o, now = w.now(), { born } = w.state, was = w.state.activity
    const str = (k: string) => { const v = input[k]; if (typeof v !== 'string' || !v.trim()) throw new Unclear(unclear(k)); return v.trim() }
    const num = (k: string) => { const v = input[k]; if (typeof v !== 'number' || !Number.isFinite(v)) throw new Unclear(unclear(k)); return v }
    const degrees = (k: string) => num(k) % 360
    const or = (k: string) => (input[k] === undefined ? undefined : str(k))
    const thing = (v: string) => v.replace(/^the /i, '').toLowerCase()
    let result: string
    try {
      switch (name) {
        case 'walk_to': result = w.walkTo(thing(str('target'))); break
        case 'walk': result = w.walk(degrees('turn_degrees'), num('metres')); break
        case 'turn': result = w.turn(degrees('degrees')); break
        case 'pick_up': result = w.pickUp(thing(str('thing'))); break
        case 'put_down': {
          const what = or('what'), on = or('on'), many = input.how_many === undefined ? undefined : Math.max(1, Math.round(num('how_many'))), held = w.held()
          result = held && (!what || isCalled(held.name, thing(what)) || w.making.holdsMat(thing(what))) ? w.putDown(on && thing(on), input.turn_degrees === undefined ? 0 : degrees('turn_degrees')) : w.making.tries.layDown(what, on, many); break
        }
        case 'say': result = w.say(str('words')); break
        case 'talk_to_yourself': str('words'); result = 'Nobody heard it.'; break
        case 'remember': {
          const kept = cut(str('memory'), 600), about = cleanName(or('about') ?? ''), p = about && memory.people.find(about)
          const m = memory.keep({ ...this.#here(), text: about && !kept.toLowerCase().includes(about.toLowerCase()) ? `About ${about}: ${kept}` : kept, kind: 'kept', strength: 0.65, held: true }); this.#told.add(m.id); this.#kept.push(m.id)
          if (p) memory.people.keep(p, kept, now)
          result = 'You keep it.'; break
        }
        case 'wish': {
          // What his body needs now is stronger than an old wish, when there is no room for both.
          const text = str('wish'), when = or('when') ?? '', plan = planIn(input), had = memory.wishes.same(text)
          const planned = (o: Wish) => { const p = this.#plans(o, plan); this.#means(o); return p && ` ${p}` }, { needs: on } = w.grown, full = memory.wishes.full(when), each = !!on && !!eachOf(when)
          if (had && each && !had.each && full) { result = NO_ROOM_EACH; break }
          if (had) { memory.wishes.add(text, when, now, born, w.state.away); result = `You carry this wish already. It is wish ${had.id}.${when ? ' It comes back to you at another moment now.' : ''}${planned(had)}`; break }
          const old = full && !each ? memory.wishes.gives(text, needs(w.state, now)) : undefined
          if (old) this.#end(old, 'let go')
          const a = memory.wishes.add(text, when, now, born, w.state.away); result = a ? `You want this now. It is wish ${a.id}.${old ? ` It is stronger than an older one, and that one goes: ${old.text}` : ''}${planned(a)}` : each ? NO_ROOM_EACH : `You already carry ${on ? memory.wishes.open.length : MOST_OPEN} wishes. There is no room for one more.`; break }
        case 'change_wish': {
          const n = num('number'), a = memory.wishes.find(n), end = or('end'), text = or('wish'), when = or('when'), plan = planIn(input)
          if (!a) { result = `You have no wish ${n}.`; break }
          if (w.grown.needs && when && eachOf(when) && !a.each && !end && memory.wishes.full(when)) { result = NO_ROOM_EACH; break }
          if (text || when) memory.wishes.change(a, text, when, now, born, w.state.away)
          const plans = this.#plans(a, plan)
          this.#means(a)
          if (end) this.#end(a, end === 'came true' || end === 'could not be' ? end : 'let go', plan.why)
          result = end === 'came true' ? 'It came true.' : end === 'could not be' ? 'It could not be.' : end ? 'You let it go.' : text || when ? `Your wish is different now.${plans && ` ${plans}`}` : plans || 'Your wish is the same as before.'; break
        }
        case 'choose_name': {
          const old = w.state.name
          result = w.takeName(str('name'))
          if (w.state.name !== old) this.#told.add(memory.keep({ ...this.#here(), text: old ? `Your name was ${old} before. Then you took the name ${w.state.name}.` : `You took the name ${w.state.name}.`, kind: 'happened', strength: 0.8, held: true }).id)
          break
        }
        case 'feel': result = w.feel(str('feeling'), str('why')); break
        case 'write_diary': case 'keep_thought': {
          const wrote = name === 'write_diary', kept = str(wrote ? 'entry' : 'thought')
          result = w.writeDiary(kept)
          // The night weighs it like all of his day, so what belongs to a wish or is new can come back to him.
          const m = memory.thought({ ...this.#here(), at: w.state.diary.at(-1)!.at, text: `${wrote ? 'You wrote in your diary' : 'You thought'}: ${cut(kept, 600)}`, kind: 'happened', strength: 0.35, held: true }); this.#told.add(m.id); this.#kept.push(m.id); break
        }
        case 'go_over_thoughts': case 'read_diary': result = w.readDiary(input.day === undefined ? undefined : Math.round(num('day'))); break
        case 'eat': result = w.eat(or('what')?.toLowerCase()); break
        case 'sleep': result = w.sleep(true); if (w.state.activity.kind !== 'sleep') return [result, false]; break // he lay awake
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
        case 'rest': result = w.rest(num('minutes')); break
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

  /** The rest between two thoughts. When somebody looks in, he thinks more often. He is not told about it. */
  get #gap() { const { world, gap, near = gap } = this.#o; return world.state.watched ? Math.min(gap, near) : gap }

  /** So long until the next thought, in milliseconds outside. With "pace" the rest follows what the last thought came to, and the money of the day. A clock that was put back does not make him wait for days: what stands in the future counts as now. */
  #wait(): number {
    const { world, purse, gap, near = gap } = this.#o, now = world.now(), last = this.#last, { lastThought } = world.state
    if (last && last.at > now) last.at = now
    this.#ahead = (lastThought ?? 0) > now ? Math.min(this.#ahead ?? now, now) : undefined
    const at = last?.at ?? this.#ahead ?? lastThought ?? 0
    return at - now + (grows('pace') ? gapAfter(last, purse, dayGone(last ? at : now), { gap, near, watched: !!world.state.watched, ...(grows('sense') && { dream: dreamCost(this.#o.dreams ?? this.#o.model) }) }) : this.#gap)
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

  /** The most that his next thought can cost, in dollars: a conversation grows by LONGEST at most, and then comes one more look. */
  get #dearest(): number { const all = (this.#began || 15_000) + LONGEST + 5000; return priceOf(this.#o.model, { input_tokens: 0, cache_creation_input_tokens: all, cache_creation: { ephemeral_1h_input_tokens: all }, output_tokens: MOST_OUT } as Anthropic.Usage) }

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
        const [h, m] = oslo.format(world.now()).split(':').map(Number) as [number, number]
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
