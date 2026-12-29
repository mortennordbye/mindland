import { createHash } from 'node:crypto'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import type Anthropic from '@anthropic-ai/sdk'
import { grows } from '../shared/grow.ts'
import { drop, load, save } from './keep.ts'
import type { Speech } from './speech.ts'

export type Talk = {
  thought: number | null // the world knows the last thought too, so an old copy of one of them does not fit to the other
  at: number; system: string; tools: Anthropic.Tool[]; talk: Anthropic.MessageParam[]; results: Anthropic.ToolResultBlockParam[]; told: number[]; known: string[]; lines: string[]; day: number
  before: string[] // what came of his last acts in the conversation before this one, when he has not been told yet
  began?: number // tokens in its first request. Older files do not have it
  words?: LastWords; sights?: string[] // only with "sense": his last own words from the conversation before this one, and what he has seen in this one
  planned?: number; tries?: number // when he last saw his plan, and thoughts in a row in which something did not work. Older files do not have them
}

/** What came of the acts of the last answer, in words, for a conversation that starts again. That nobody heard his words to himself says nothing without them. */
export function outcomes(talk: Anthropic.MessageParam[], results: Anthropic.ToolResultBlockParam[]): string[] {
  const last = talk.at(-1), calls = last?.role === 'assistant' && Array.isArray(last.content) ? last.content.filter(b => b.type === 'tool_use') : []
  return results.flatMap(r => (calls.some(c => c.id === r.tool_use_id && c.name === 'talk_to_yourself') ? [] : [String(r.content)]))
}

/** The place in an act for the thought that goes with it. */
export const HEAD = 'in_your_head'
/** His last own words, and when he had them. */
export type LastWords = { at: number; text: string }
/** What he last said to himself in this conversation: beside an act, or for nobody to hear. */
export function lastWords(talk: Anthropic.MessageParam[]): string {
  const own = (b: Anthropic.ContentBlockParam): unknown => (b.type === 'text' ? b.text : b.type === 'tool_use' ? (b.input as Record<string, unknown> | null)?.[b.name === 'talk_to_yourself' ? 'words' : HEAD] : '')
  const last = grows('quiet') ? talk.findLast(m => m.role === 'assistant' && Array.isArray(m.content) && m.content.some(b => { const t = own(b); return typeof t === 'string' && !!t.trim() })) : talk.at(-1) // with "quiet" the last go can be without words
  return last?.role === 'assistant' && Array.isArray(last.content) ? last.content.map(own).findLast((t): t is string => typeof t === 'string' && !!t.trim())?.replace(/\s+/g, ' ').trim() ?? '' : ''
}

/** What does not go to Claude for a time, because it can be the reason why no request is read. thought: his last thought then. */
export type Held = { thought: number | null; unheard: Speech[]; before: string[] }
/** Not a .json: such a file counts as a part of him in his copies, and when it is rightly gone, a restart would bring the whole copy back, with him as he was then. */
export const HELD = 'words.held'
/** The conversation in his head, on disk, so that a restart is nothing that happens to him. */
export class TalkFile {
  #file: string
  #held: string
  #key: string

  /** With another model, other tools or another first text, an old conversation cannot go on. Then only what came of his last acts goes over. */
  constructor(dir: string, about: unknown) { this.#file = join(dir, 'talk.json'); this.#held = join(dir, HELD); this.#key = createHash('sha256').update(JSON.stringify(about)).digest('hex') }

  save(t: Talk) { save(this.#file, { key: this.#key, ...t }) }
  /** On the disk before the words leave the state of his world, so that no restart loses what somebody said to him. undefined: it is over. */
  hold(h: Held | undefined) { if (h) save(this.#held, h); else { drop(this.#held); rmSync(this.#held, { force: true }) } }
  held(): Held | undefined { try { const h = load<Held | undefined>(this.#held, undefined); return Array.isArray(h?.unheard) && Array.isArray(h.before) ? h : undefined } catch { return undefined } }
  drop() { drop(this.#file); rmSync(this.#file, { force: true }) }
  load(): Talk | undefined {
    type File = Talk & { key: string }
    let t: File | undefined
    try { t = load<File | undefined>(this.#file, undefined) } catch { return undefined }
    if (!t?.talk) return undefined
    t.before ??= []
    // The restart came while he did several things: the last ones never began.
    const last = t.talk.at(-1), calls = last?.role === 'assistant' && Array.isArray(last.content) ? last.content.filter(b => b.type === 'tool_use') : []
    for (const c of calls) if (!t.results.some(r => r.tool_use_id === c.id)) t.results.push({ type: 'tool_result', tool_use_id: c.id, content: 'You did not get to it.' })
    return t.key === this.#key ? t : { ...t, talk: [], results: [], before: [...t.before, ...outcomes(t.talk, t.results)], told: [], known: [], lines: [], ...(grows('sense') && { words: t.talk.length ? { at: t.at, text: lastWords(t.talk) } : t.words, sights: [] }) }
  }
}
