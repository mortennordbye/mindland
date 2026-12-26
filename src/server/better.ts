/** What he notices when his work goes better than before, and what he feels when he comes one grade further. Each of it once, through the news of his state. */
import type { Skill } from '../shared/craft.ts'
import { practise, skillAt, STEPS } from '../shared/made.ts'
import type { Grade } from '../shared/wise.ts'
import type { Body } from './making.ts'

// He notices once that something goes better than before. Facts, in the order of the steps in STEPS.
const BETTER: Record<Skill, (last: string) => string[]> = {
  building: w => [`The joints of this ${w} are tight. The first joints that you made had gaps.`, `Your paws cut straight now. At the beginning your work leaned to one side.`, `This ${w} came together quickly, and you cannot feel one rough edge on it.`],
  crafting: () => ['Your paws find the right grip by themselves now.', 'What you make has fewer gaps and rough edges than before.', 'You see in a thing what it can become before you begin.'],
  'making fire': () => ['The smoke comes sooner now than it did the first times.', 'You feel in your paws when the wood is hot enough.', 'A flame comes up almost every time.'],
  fishing: () => ['The fish do not see your shadow so often now.', 'You wait longer than before, and the fish come closer.', 'Your paw is in the water before the fish turns.'],
  cooking: () => ['Less of the food burns now than the first times.', 'You can tell from the smell when the food is ready.', 'The food tastes of each thing in it. It did not at the start.'],
  gardening: () => ['The seeds lie in one straight line now.', 'The leaves of your plants are larger than those of the first rows.', 'The soil under your plants is dark and loose. It was hard at the start.'],
  drawing: () => ['The lines go more where you want them.', 'Your paw does not shake any more when you draw.', 'One line is enough now where it was three before.'],
  writing: () => ['The words stand in a straight line.', 'The words come faster than they did in the first texts.', 'You can read your own writing at one look. It was not so with your first words.'],
  singing: () => ['You hold a long note now without a break.', 'The high notes are as clear as the low ones.', 'Your voice carries over the water to the other side.'],
  throwing: () => ['What you throw goes more often where you look.', 'Your whole back is in the throw now, not only your paw.', 'You know where it comes down before it leaves your paw.'],
}

/** Once more of this work. He hears of it when a step is behind him. wise.ts asks here too, for what is no try. */
export function better(b: Pick<Body, 'state' | 'now' | 'proud' | 'touch'>, k: Skill, what = '', much?: number): void {
  const s = b.state, p = practise(s.skills[k], b.now(), much), step = STEPS.filter(n => p.level >= n).length
  const had = s.skills[k], lost = had ? had.level - skillAt(had, b.now()) : 0
  if (lost > 0.12) { p.told = Math.min(p.told, step); s.news = [...s.news, `Your paws are slower at ${k} than they were. It is long since you did it.`].slice(-6) }
  if (step > p.told) {
    s.news = [...s.news, [...BETTER[k](what || 'work'), `You do not have to think about ${k} any more. Your paws know it.`, `You cannot remember how it was before you were so good at ${k}.`][step - 1]!].slice(-6)
    p.told = step
    b.proud(15); b.touch(4)
  }
  s.skills = { ...s.skills, [k]: p }
}

/** What he feels when he comes one grade further, see wise.ts. It must be true of each life that has earned the grade. */
const FURTHER: Record<Exclude<Grade, 0>, string> = {
  1: 'You think of the hunger and the nights behind you. You came through all of them, and your paws are calmer than on the first morning.',
  2: 'You look round, and you know this place. The nights and the rain are not strange to you any more.',
  3: 'You have kept food for later days and a fire for a whole night. You look further ahead than you did before.',
  4: 'Frost, rain and hunger have come and gone, and you are still here. You know how to live in this land.',
}
export function further(b: Pick<Body, 'state' | 'proud' | 'touch'>, to: Grade): void { if (to) { b.state.news = [...b.state.news, FURTHER[to]].slice(-6); b.proud(15); b.touch(4) } }
