/** Only with "rows": what he does when he has walked somewhere. The walk has a list for it, for a small model nearly always chooses one act alone, and words do not change that. Each part of the list becomes the act that he has anyway. */
import type Anthropic from '@anthropic-ai/sdk'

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
/** Each walk gets its list. */
export const withThen = (all: Anthropic.Tool[]): Anthropic.Tool[] => all.map(t => (!WALKS.has(t.name) ? t : { ...t, input_schema: { ...t.input_schema, properties: { ...(t.input_schema.properties as object), [THEN]: FIELD }, required: [...(t.input_schema.required ?? []), THEN] } }))

export type Act = { name: string; input: Record<string, unknown> }
/** An empty word, or the word "null", is no word. The model fills each place. */
const said = (v: unknown) => (typeof v === 'string' && v.trim() && !/^(?:null|none|undefined|n\/a|-+)$/i.test(v.trim()) ? v.trim() : undefined)
const GROUND = /^(?:on )?(?:the |bare )*(?:ground|floor|earth|grass)$/i
function actOf(o: Record<string, unknown>): Act | undefined {
  const name = said(o.act), what = said(o.what), on = said(o.on), n = Number(o.how_many ?? 0), how_many = Number.isFinite(n) && n >= 1 ? Math.round(n) : undefined
  if (!name) return
  const some = (t?: string) => (t && how_many && !/^\d/.test(t) ? `${how_many} ${t}` : t), many = how_many && { how_many }
  switch (name) {
    case 'walk_to': case 'look_at': { const target = what ?? on; return { name, input: { ...(target && { target }) } } }
    case 'pick_up': return { name, input: { ...(what && { thing: what }), ...many } }
    case 'gather': return { name, input: { ...(what && { what }), ...many } }
    case 'put_down': return { name, input: { ...(what && { what }), ...many, ...(on && !GROUND.test(on) && { on }) } }
    case 'tie': return { name: 'try', input: { action: 'tie', things: [some(what), said(o.with)].filter(t => t !== undefined), ...(on && !GROUND.test(on) && { on }) } }
    case 'eat': return { name, input: { ...(what && { what: some(what) }) } }
    case 'drink': return { name, input: {} }
    default: return { name, input: { ...(what && { what }) } } // he hears that he cannot do it
  }
}
/** The acts of the list of this walk, and if there were more than fit in one go. */
export function listIn(name: string, input: unknown): { acts: Act[]; more: boolean } {
  const all = WALKS.has(name) ? (input as Record<string, unknown> | null)?.[THEN] : undefined, acts = Array.isArray(all) ? all.flatMap(o => (o && typeof o === 'object' ? actOf(o as Record<string, unknown>) ?? [] : [])) : []
  return { acts: acts.slice(0, MOST), more: acts.length > MOST }
}
