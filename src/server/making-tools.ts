import type Anthropic from '@anthropic-ai/sdk'
import { ACTIONS } from '../shared/craft.ts'
import { OVER } from '../shared/clothes.ts'
import { WALL_PLACES } from '../shared/made.ts'
import { COLOURS, PAPER } from '../shared/state.ts'
import type { World } from './world.ts'

const tool = (name: string, description: string, properties: Record<string, unknown> = {}, required = Object.keys(properties)): Anthropic.Tool =>
  ({ name, description, input_schema: { type: 'object', properties, required, additionalProperties: false } })
const text = (description: string) => ({ type: 'string', description })
const number = (description: string) => ({ type: 'number', description })

const DRAW = tool('draw', `Draw a picture on something flat, with something that leaves a mark. It is ${PAPER[0]} wide and ${PAPER[1]} high.`, {
  title: text('The name of the picture.'),
  lines: {
    type: 'array', description: 'The lines, in the order you draw them. At most 60.',
    items: {
      type: 'object', required: ['colour', 'width', 'points'], additionalProperties: false,
      properties: {
        colour: { type: 'string', enum: Object.keys(COLOURS) }, width: number('From 0.5 to 8.'),
        points: { type: 'array', items: { type: 'number' }, description: 'x, y, x, y and so on. x goes to the right, y goes down.' },
      },
    },
  },
})

const UNCLEAR: Record<string, string> = {
  minutes: 'how long', hours: 'how long', metres: 'how far', degrees: 'how far you turn', turn_degrees: 'how far you turn', how_many: 'how many', number: 'which wish', steps: 'which steps', done: 'which steps', day: 'which day', place: 'which place', target: 'where to, or at what', thing: 'which thing', things: 'which things', on: 'on what',
  where: 'where', animal: 'which animal', name: 'which name', title: 'which title', words: 'which words', text: 'which words', entry: 'which words', action: 'what you do', about: 'about whom', when: 'when',
}
/** What he is told when Claude left something out, or sent something that nobody can read. In his words, not in ours. */
export const unclear = (k: string) => `Nothing happened. It was not clear ${UNCLEAR[k] ?? 'what you meant'}.`

/** An input that nobody can read. Only the words of this error reach him. Any other error is a fault of ours, and he never sees its text. */
export class Unclear extends TypeError {}

// He can try anything with anything. What comes of it he sees himself, so no text here says what can be made, or of what.
export const MAKING_TOOLS: Anthropic.Tool[] = [
  tool('gather', 'Take what lies or grows within reach. Your paws hold a little.', { what: text('What you take.'), how_many: number('Without this, as many as you can carry.') }, []),
  tool('try', 'Do something with things that you carry or that lie beside you, and see what comes of it. It takes time.', {
    action: { type: 'string', enum: [...ACTIONS, 'use'] }, things: { type: 'array', items: { type: 'string' }, description: 'What you use, and how many, like "2 stones".' },
    on: text('What you do it on or to, if that matters.'), where: text('Which side or corner, if that matters: back, left, right, front.'), idea: text('What you want it to become, in your own words.'),
  }, ['action', 'things']),
  tool('go_on', 'Go on with work beside you that is not done, or mend what the weather has worn. You can stop and go on later.', { thing: text('What you work on.'), hours: number('How long, up to 4.') }, []),
  tool('take_apart', 'Take apart a thing that you built or made. What is still good lies beside you then.', { thing: text('Its name.') }),
  tool('give_name', 'Give a name to a place, to a thing you built, to your home, to a dish, to a text or to something that you found out.', { thing: text('What it is called now, "here" for the spot where you stand, or "dish" for the food in the pot.'), name: text('The new name.') }),
  tool('sing', 'Sing or hum out loud.', { words: text('What you sing.') }),
]
// What he can do only when he has something for it.
const LATER: [(w: World) => boolean, Anthropic.Tool[]][] = [
  [w => marks(w), [
    tool('write_text', 'Write a story, a poem, a song, a list or a plan on something flat, with something that leaves a mark. With an old title, the words go to the end of that text.', { title: text('The title.'), text: text('What you write.') }),
    tool('read_text', 'Read a text that you wrote. Without a title, you see the titles.', { title: text('The title.') }, []),
    DRAW,
    tool('look_at_drawing', 'Put an old drawing in front of you. Without a title, you see the titles.', { title: text('The title.') }, []),
  ]],
  [w => marks(w) && w.state.built.some(b => b.what === 'table'), [tool('leave_text_open', 'Leave a text open on a table within reach, where others can read it. Without a title, you close it.', { title: text('The title.') }, [])]],
  [w => marks(w) && w.state.built.some(b => b.what === 'wall' && b.side === 'back'), [tool('hang_drawing', `Hang a drawing on the back wall inside your house, in place 1 to ${WALL_PLACES}. Without a title, you take down what hangs there.`, { place: number(`From 1 to ${WALL_PLACES}.`), title: text('The title.') }, ['place'])]],
  [w => !!w.state.wears || Object.keys(w.making.tries.have()).some(k => OVER[k]), [tool('wear', 'Put on something that you made for your body. Without a thing, you take off what you wear.', { thing: text('What you put on.') }, [])]],
  [w => w.state.built.some(b => b.what === 'garden bed'), [tool('water_plants', 'Water the plants that you planted, when you are next to them.')]],
  [w => w.state.built.some(b => b.what === 'mailbox'), [
    tool('read_letter', 'Take a letter out of the mailbox and read it, when you are next to the mailbox.'),
    tool('write_letter', 'Write a letter and put it in the mailbox, when you are next to it.', { words: text('What you write.') }),
  ]],
]
const marks = (w: World) => w.making.colours().length > 0 || w.state.drawings.length > 0 || w.making.pages.all.length > 0
export const LATER_TOOLS = LATER.flatMap(([, t]) => t)
/** The tools for what he has now. */
export const toolsNow = (w: World): Anthropic.Tool[] => LATER.flatMap(([when, t]) => (when(w) ? t : []))

/** Does one of these. undefined: it is not one of them. A wrong input throws Unclear. */
export function make(world: World, name: string, input: Record<string, unknown>): string | undefined {
  const m = world.making
  const may = (k: string) => { const v = input[k]; if (v !== undefined && typeof v !== 'string') throw new Unclear(unclear(k)); return v?.trim() }
  const str = (k: string) => { const v = may(k); if (!v) throw new Unclear(unclear(k)); return v }
  const count = (k: string, low = 1, high = 60) => { const v = input[k]; if (v === undefined) return; if (typeof v !== 'number' || !Number.isFinite(v)) throw new Unclear(unclear(k)); return Math.min(high, Math.max(low, low === 1 ? Math.round(v) : v)) }
  switch (name) {
    case 'gather': return world.stories.gather(may('what')) ?? world.grown.by('boat', p => p.gather(may('what') ?? '')) ?? m.tries.gather(may('what') && (world.grown.by('cart', c => c.word(str('what').toLowerCase())) ?? str('what').toLowerCase()), count('how_many'))
    case 'try': {
      const things = input.things ?? []
      if (!Array.isArray(things) || !things.every(p => typeof p === 'string') || things.length > 12) throw new Unclear(unclear('things'))
      const t = { action: str('action'), things: things as string[], on: may('on'), where: may('where'), idea: may('idea')?.slice(0, 200) }
      if (world.grown.by('farm', p => p.pours(t))) return world.water()
      return world.repeats(t.action, world.wild.beasts.tries(t.action, [...things, t.on, t.where, t.idea].join(' ')) ?? world.stories.attempt(t) ?? m.tries.attempt(t), things.join())
    }
    case 'go_on': return (may('thing') ? world.grown.by('cart', c => c.mend(str('thing'))) : undefined) ?? m.tries.goOn(may('thing'), count('hours', 0.25, 4))
    case 'wear': return (/^(the |my )?warm cloth$/i.test(may('thing') ?? '') ? world.stories.attempt({ action: 'spread', things: [may('thing')!] }) : undefined) ?? (may('thing') && m.tries.own.find(may('thing')!) ? m.tries.attempt({ action: 'press', things: [may('thing')!], on: 'my head', idea: 'to wear it' }) : m.tries.clothes.wear(may('thing')))
    case 'take_apart': return world.grown.by('boat', p => p.apart(str('thing'))) ?? m.tries.takeApart(str('thing'))
    case 'give_name': return (world.grown.by('pets', p => p.kind(str('thing')) && p.find(str('thing'))) ? world.wild.nameIt(str('thing'), str('name')) : undefined) ?? world.grown.by('plant', p => p.nameIt(str('thing'), str('name'))) ?? world.namePlace(str('thing'), str('name')) ?? m.name(str('thing'), str('name'))
    case 'write_text': return m.write(str('title'), str('text'))
    case 'read_text': return m.read(may('title'))
    case 'leave_text_open': return m.lay(may('title'))
    case 'sing': return m.sing(str('words'))
    case 'look_at_drawing': return m.look(may('title'))
    case 'hang_drawing': {
      if (typeof input.place !== 'number' || !Number.isFinite(input.place)) throw new Unclear(unclear('place'))
      return m.hang(input.place, may('title'))
    }
  }
}
