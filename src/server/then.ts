/** Only with "rows": what he does when he has walked somewhere. The walk has a list for it, for a small model nearly always chooses one act alone, and words do not change that. Each part of the list becomes the act that he has anyway. */
import type Anthropic from '@anthropic-ai/sdk'
import { grows } from '../shared/grow.ts'

/** The place in a walk for what comes after it. */
export const THEN = 'then'
export const WALKS = new Set(['walk_to', 'walk', 'walk_softly_to'])
const MOST = 12 // acts in one list. What is more he did not get to
/** What he reads for the acts of a list that did not happen, once for all of them. */
export const REST = { left: 'You did not do the rest.', stopped: 'You did not do the rest. Something came between.', open: 'You did not get to the rest.' }

const DOES = ['pick_up', 'gather', 'put_down', 'walk_to', 'tie', 'eat', 'drink', 'look_at'], text = (description: string) => ({ type: 'string', description })
const FIELD = {
  type: 'array', description: 'What you go there for: your next acts at the place where you are then, one after the other, until that piece of work is done. For example you take a thing, walk back with it, and lay it down or tie it. It is empty when you only want to be there.',
  items: { type: 'object', required: ['act'], additionalProperties: false, properties: {
    act: { type: 'string', enum: DOES, description: 'What you do.' },
    what: text('The thing. For walk_to it is the place or the thing that you walk to.'),
    how_many: { type: 'number', description: 'How many. Without this, pick_up takes one, gather takes as many as you can carry, and put_down lays down all of it.' },
    on: text('What you lay it on or in, or what you tie it to. Without this, what you lay down goes on the ground.'),
    with: text('Only for tie: what binds it.'),
  } },
}
/** Only with "knack": what he lays down can be for something. */
export const FOR = 'What it is for, in your own words, when it is for something. Without this, it only lies there.'
const WITH_FOR = { ...FIELD, items: { ...FIELD.items, properties: { ...FIELD.items.properties, for: text(`Only for put_down. ${FOR}`) } } }
/** Each walk gets its list. */
export const withThen = (all: Anthropic.Tool[]): Anthropic.Tool[] => all.map(t => (!WALKS.has(t.name) ? t : { ...t, input_schema: { ...t.input_schema, properties: { ...(t.input_schema.properties as object), [THEN]: grows('knack') ? WITH_FOR : FIELD }, required: [...(t.input_schema.required ?? []), THEN] } }))

/** Only with "evening": he knocks off for the day. What he still does before he lies down has the same acts as the list of a walk, and he names one piece of work for tomorrow. The words were tried with his real model. */
export const BEFORE = 'before', TOMORROW = 'tomorrow'
const EVENING = {
  [BEFORE]: { ...FIELD, description: 'What you still do before you lie down, one act after the other: dry stuff that lies under the open sky goes under your roof, a tool that you left goes to your bed. It is empty when all of it lies where it should.' },
  [TOMORROW]: text('The one piece of work that you go at tomorrow, when you have eaten. One thing only, in a few words. It can be empty.'),
}
/** Only with "order": how he wants his place to be, a few pieces. Nothing reads it yet. The sides are those of his house, so without a house with a roof he does not have it. */
export const MY_PLACE = 'my_place'
export const WHERE = ['inside by the left wall', 'inside by the right wall', 'inside by the back wall', 'outside by the left wall', 'outside by the right wall', 'behind the house', 'beside the door', 'by the fire', 'gone'] as const
const PIECES = {
  type: 'array', maxItems: 3, description: 'How you want your place to be. Name only what shall be different from now. It is empty when you have nothing new to say.',
  items: { type: 'object', required: ['what', 'where'], additionalProperties: false, properties: {
    what: text('One thing or one kind of stuff, by its name: the sticks, a table, the old shelter.'),
    where: { type: 'string', enum: [...WHERE], description: 'Where it shall be.' },
  } },
}
export const withEvening = (all: Anthropic.Tool[], house = false): Anthropic.Tool[] => all.map(t => (t.name !== 'sleep' ? t : { ...t, input_schema: { ...t.input_schema, properties: { ...(t.input_schema.properties as object), ...EVENING, ...(house && { [MY_PLACE]: PIECES }) }, required: [...(t.input_schema.required ?? []), BEFORE, TOMORROW, ...(house ? [MY_PLACE] : [])] } }))

export type Act = { name: string; input: Record<string, unknown> }
/** An empty word, or the word "null", is no word. The model fills each place. */
export const said = (v: unknown) => (typeof v === 'string' && v.trim() && !/^(?:null|none|undefined|n\/a|-+)$/i.test(v.trim()) ? v.trim() : undefined)
const GROUND = /^(?:on )?(?:the |bare )*(?:ground|floor|earth|grass)$/i
function actOf(o: Record<string, unknown>): Act | undefined {
  const name = said(o.act), what = said(o.what), on = said(o.on), n = Number(o.how_many ?? 0), how_many = Number.isFinite(n) && n >= 1 ? Math.round(n) : undefined
  if (!name) return
  const some = (t?: string) => (t && how_many && !/^\d/.test(t) ? `${how_many} ${t}` : t), many = how_many && { how_many }
  switch (name) {
    case 'walk_to': case 'look_at': { const target = what ?? on; return { name, input: { ...(target && { target }) } } }
    case 'pick_up': return { name, input: { ...(what && { thing: what }), ...many } }
    case 'gather': return { name, input: { ...(what && { what }), ...many } }
    case 'put_down': return { name, input: { ...(what && { what }), ...many, ...(on && !GROUND.test(on) && { on }), ...(grows('knack') && said(o.for) && { for: said(o.for) }) } }
    case 'tie': return { name: 'try', input: { action: 'tie', things: [some(what), said(o.with)].filter(t => t !== undefined), ...(on && !GROUND.test(on) && { on }) } }
    case 'eat': return { name, input: { ...(what && { what: some(what) }) } }
    case 'drink': return { name, input: {} }
    default: return { name, input: { ...(what && { what }) } } // he hears that he cannot do it
  }
}
/** The list as he gave it. The model can send it as text, or one act without a list round it. */
export function given(all: unknown): unknown[] {
  if (typeof all === 'string') { if (!said(all)) return []; try { const o: unknown = JSON.parse(all); return typeof o === 'string' ? [o] : given(o) } catch { return [all] } }
  return Array.isArray(all) ? all : all && typeof all === 'object' && Object.keys(all).length ? [all] : []
}
/** The acts of the list of this walk. more: he wanted more than fits in one go, or something that nobody can read as an act. */
export function listIn(name: string, input: unknown): { acts: Act[]; more: boolean } {
  return actsOf(WALKS.has(name) ? given((input as Record<string, unknown> | null)?.[THEN]) : [])
}
/** What he still does before he lies down. He puts a list into an act of the list now and then: that one is read flat. To lie down is the end of it, and no act in it. */
export function beforeIn(name: string, input: unknown): { acts: Act[]; more: boolean } {
  const flat = (all: unknown): unknown[] => given(all).flatMap(o => (o && typeof o === 'object' && !Array.isArray(o) ? [o, ...flat((o as Record<string, unknown>)[THEN])] : [o]))
  const { acts, more } = actsOf(name === 'sleep' ? flat((input as Record<string, unknown> | null)?.[BEFORE]) : [])
  return { acts: acts.filter(a => a.name !== 'sleep'), more }
}
function actsOf(all: unknown[]): { acts: Act[]; more: boolean } {
  const acts: Act[] = []
  let lost = false
  for (const o of all) { const a = o && typeof o === 'object' ? actOf(o as Record<string, unknown>) : undefined; if (a) acts.push(a); else if (said(o) || (o && typeof o === 'object' && Object.values(o).some(said))) lost = true }
  return { acts: acts.slice(0, MOST), more: lost || acts.length > MOST }
}
