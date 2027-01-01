/**
 * What he can do, as his mind reads it: each tool with its words, and which of them he has now. What a tool does when he uses it is in acts.ts. What he makes with his paws is in making-tools.ts.
 */
import type Anthropic from '@anthropic-ai/sdk'
import { grows } from '../shared/grow.ts'
import { homesOf, roofed } from '../shared/made.ts'
import { FAR_WALK } from './forage.ts'
import { LATER_TOOLS, MAKING_TOOLS, toolsNow } from './making-tools.ts'
import { HEAD } from './talk.ts'
import { FOR, withEvening, withThen } from './then.ts'
import { BRING } from './bring.ts'
import { LOOK_AFTER } from './usual.ts'
import { MOST_STEPS } from './wishes.ts'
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
export const INSIDE = new Set(['say', 'talk_to_yourself', 'remember', 'wish', 'change_wish', 'choose_name', 'feel', 'keep_thought', 'go_over_thoughts', 'write_diary', 'read_diary'])
// MUTTERS never asks for what he thinks "raw": Claude takes that for a question about its own hidden thinking, and refuses to answer (reasoning_extraction)
const IN_HEAD = 'What is in your head while you do it: a smell, a picture, a feeling, a memory, a question, half a sentence.', MUTTERS = 'What you mutter while you do it: a curse, a smell, a picture, a memory, a question, half a sentence.', ONE_GO = ' For the next acts of the same go it can be empty.'
/** An act has a place for the thought that goes with it. Without it, he tells what he does like a report to somebody. */
const thinking = (all: Anthropic.Tool[], head = IN_HEAD): Anthropic.Tool[] => all.map(t => (INSIDE.has(t.name) || t.name === 'say' || t.name === 'sing' ? t : { ...t, input_schema: { ...t.input_schema, properties: { [HEAD]: text(head), ...(t.input_schema.properties as object) }, required: [HEAD, ...(t.input_schema.required ?? [])] } }))
// With his drive he can also give up a step, and keep the reason of what is over.
const WITH_DRIVE = TOOLS.map(t => (t.name === 'change_wish' ? { ...t, input_schema: { ...t.input_schema, properties: { ...(t.input_schema.properties as object), gave_up: list('The numbers of the steps that you gave up.', 'number'), why: text('Why it is done, given up or over, or what you found out on the way.') } } } : t))
/** With "needs" he can want something for each day. */
const FOR_EACH = WITH_DRIVE.map(t => (t.name === 'wish' ? { ...t, input_schema: { ...t.input_schema, properties: { ...(t.input_schema.properties as object), when: text('When it comes back to you: a time (this evening, tomorrow morning, each morning), a place, or the name of a person who speaks.') } } } : t))
export const ALL_TOOLS = thinking([...TOOLS, ...THOUGHTS, ...DIARY, ...LATER_TOOLS])
/** With "pace" he goes some steps for these by himself, see near() in acts.ts: then "within reach" is not true, and he would walk first and do it in the next thought. */
const GOES = new Set(['gather', 'pick_up', 'eat', 'drink', 'wash', 'look_at'])
export const goesFor = (name: string) => GOES.has(name) || ((name === 'go_on' || name === 'put_down') && grows('sense'))
/** With "sense" he goes further in one walk, and along the water by a word that is no thing. And he can say how many he picks up. */
const longWays = (all: Anthropic.Tool[]) => (!grows('sense') ? all : all.map(t => {
  const p = t.input_schema.properties as Record<string, { description: string }>, says = (k: string, by: (was: string) => string, more = '') => ({ ...t, description: `${t.description}${more}`, input_schema: { ...t.input_schema, properties: { ...p, [k]: { ...p[k], description: by(p[k]!.description) } } } })
  return t.name === 'walk' ? says('metres', was => was.replace('up to 20', `up to ${FAR_WALK}`), ' On a long walk, when you are hungry, you stop where new food comes in sight.') : t.name === 'walk_to' ? says('target', was => `${was} Or the way along the water: "further up the stream", "further down the stream".`) : t.name === 'sleep' && grows('pace') ? { ...t, description: 'Lie down where you are, and sleep until you wake up. When a bed of yours is some steps away, you walk there first, in the same act.' } : t.name === 'eat' ? says('what', () => 'What you eat. With a number it is only so many: "1 fish".') : t.name === 'pick_up' ? { ...t, input_schema: { ...t.input_schema, properties: { ...p, how_many: number('How many. Without this, one.') } } } : t
}))
/** Where he lays it can be some steps away. */
const nearPlace = (o: Anthropic.Tool['input_schema']) => { const p = o.properties as Record<string, { description: string }>; return { ...o, properties: { ...p, on: { ...p.on!, description: p.on!.description.replace('within reach', 'near you') } } } }
const goes = (all: Anthropic.Tool[]) => (grows('pace') ? all.map(t => (goesFor(t.name) ? { ...t, ...(t.name === 'put_down' && { input_schema: nearPlace(t.input_schema) }), description: `${t.description!.replace(/within reach|(?<=^Go on with work )beside you/, 'near you')} When ${t.name === 'put_down' ? 'the place' : 'it'} is some steps away, you walk there first, in the same act.` } : t)) : all)
/** With "pets" his paws can do two things more, and a small animal is something that he can lift. */
const withPets = (all: Anthropic.Tool[]) => (!grows('pets') ? all : all.map(t => {
  const p = t.input_schema.properties as Record<string, { enum?: string[] }>
  return t.name === 'pick_up' ? { ...t, description: t.description!.replace('a single thing', 'a single thing or a small animal') } : t.name === 'try' ? { ...t, input_schema: { ...t.input_schema, properties: { ...p, action: { ...p.action, enum: [...p.action!.enum!, 'stroke', 'milk'] } } } } : t
}))
/** With "cart" he can push and pull a thing that he does not lift. */
const withCart = (all: Anthropic.Tool[]) => (!grows('cart') ? all : all.map(t => {
  const p = t.input_schema.properties as Record<string, { enum?: string[] }>
  return t.name !== 'try' ? t : { ...t, input_schema: { ...t.input_schema, properties: { ...p, action: { ...p.action, enum: [...p.action!.enum!, 'push', 'pull', 'load', 'unload'] } } } }
}))
/** With a horse of his that is grown up he has two words more. */
const withRide = (w: World, all: Anthropic.Tool[]) => (!w.grown.by('ride', r => r.words) ? all : all.map(t => {
  const p = t.input_schema.properties as Record<string, { enum?: string[] }>
  return t.name !== 'try' ? t : { ...t, input_schema: { ...t.input_schema, properties: { ...p, action: { ...p.action, enum: [...p.action!.enum!, 'climb on', 'get down'] } } } }
}))
/** With "rows" a walk has a list for what he does there. */
const inOneGo = (all: Anthropic.Tool[]) => (grows('rows') ? withThen(all) : all)
/** With "knack" he can say what a pile is for, and he can fetch all that a work needs in one act. */
const withKnack = (all: Anthropic.Tool[]) => (!grows('knack') ? all : all.flatMap(t => (t.name === 'gather' ? [BRING, t] : [t.name !== 'put_down' ? t : { ...t, input_schema: { ...t.input_schema, properties: { ...(t.input_schema.properties as object), for: text(FOR) } } }])))
/** With "evening" the sleep has a list for what he does before it, and his work for tomorrow. With "order" also how he wants his place, when his house has a roof. */
const knocksOff = (w: World, all: Anthropic.Tool[]) => (grows('evening') ? withEvening(all, grows('order') && homesOf(w.state.built).some(h => h.kind === 'house' && roofed(h))) : all)
/** With "voice" he can also curse, laugh or mutter. */
const ALOUD: Record<string, string> = { say: 'Say something out loud: a word, a curse, a laugh, half a sentence, or more.', talk_to_yourself: 'Mutter something to yourself. Nobody hears it.' }
const rough = (all: Anthropic.Tool[]) => (!grows('voice') ? all : all.map(t => (Object.hasOwn(ALOUD, t.name) ? { ...t, description: ALOUD[t.name]! } : t)))
/** With "between" he says who his words are for, and he can climb. With "idle" a rest has room for what his paws and his mouth do meanwhile. */
const withSmall = (all: Anthropic.Tool[]) => (!grows('between') && !grows('idle') ? all : all.map(t => {
  const p = t.input_schema.properties as Record<string, { enum?: string[] }>, given = (properties: object) => ({ ...t, input_schema: { ...t.input_schema, properties, required: Object.keys(properties) } })
  if (grows('between') && t.name === 'say') return given({ to: text('Who you say it to: what you call them. "myself" when it is for nobody else.'), ...p })
  if (grows('between') && t.name === 'try') return { ...t, input_schema: { ...t.input_schema, properties: { ...p, action: { ...p.action, enum: [...p.action!.enum!, 'climb'] } } } }
  return grows('idle') && t.name === 'rest' ? given({ ...p, meanwhile: text('What your paws fiddle with, or what your mouth does, while you sit there. A few words.') }) : t
}))
/** With "quiet" a go can be without words: nobody has to say something for each act. He leaves the place out then. These words are tested: other ones make him tell his work, or make Claude refuse. */
const SLIPS = 'A few words that slip out of you while your paws work. Mostly none do: then leave it out. When some do, they are about your body, the weather, somebody, a smell, a thing from before, or they are only a curse. The work itself is not in them, for your paws know it.'
const slips = (all: Anthropic.Tool[]) => (!grows('quiet') ? all : all.map(t => (!(t.input_schema.properties as object | undefined) || !(HEAD in (t.input_schema.properties as object)) ? t : { ...t, input_schema: { ...t.input_schema, properties: { ...(t.input_schema.properties as object), [HEAD]: text(SLIPS) }, required: t.input_schema.required!.filter(k => k !== HEAD) } })))
/** What he can do now. A new thing that he has can bring a new one. */
export const toolsFor = (w: World) => slips(thinking(withSmall(rough(knocksOff(w, inOneGo(withKnack(goes(longWays(withRide(w, withCart(withPets([...(w.grown.needs ? FOR_EACH : w.grown.drives ? WITH_DRIVE : TOOLS), ...(w.grown.ties?.all.some(t => t.usual?.length) ? [LOOK_AFTER] : []), ...(w.making.pages.all.length ? DIARY : THOUGHTS), ...toolsNow(w)])))))))))), `${grows('voice') ? MUTTERS : IN_HEAD}${grows('rows') ? ONE_GO : ''}`))
