import { createHash } from 'node:crypto'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import type Anthropic from '@anthropic-ai/sdk'
import { load, save } from './keep.ts'

export type Talk = {
  thought: number | null // the world knows the last thought too, so an old copy of one of them does not fit to the other
  at: number; system: string; tools: Anthropic.Tool[]; talk: Anthropic.MessageParam[]; results: Anthropic.ToolResultBlockParam[]; told: number[]; known: string[]; lines: string[]; day: number
  before: string[] // what came of his last acts in the conversation before this one, when he has not been told yet
  began?: number // tokens in its first request. Older files do not have it
  planned?: number; tries?: number // when he last saw his plan, and thoughts in a row in which something did not work. Older files do not have them
}

/** What came of the acts of the last answer, in words, for a conversation that starts again. That nobody heard his words to himself says nothing without them. */
export function outcomes(talk: Anthropic.MessageParam[], results: Anthropic.ToolResultBlockParam[]): string[] {
  const last = talk.at(-1), calls = last?.role === 'assistant' && Array.isArray(last.content) ? last.content.filter(b => b.type === 'tool_use') : []
  return results.flatMap(r => (calls.some(c => c.id === r.tool_use_id && c.name === 'talk_to_yourself') ? [] : [String(r.content)]))
}

/** The conversation in his head, on disk, so that a restart is nothing that happens to him. */
export class TalkFile {
  #file: string
  #key: string

  /** With another model, other tools or another first text, an old conversation cannot go on. Then only what came of his last acts goes over. */
  constructor(dir: string, about: unknown) { this.#file = join(dir, 'talk.json'); this.#key = createHash('sha256').update(JSON.stringify(about)).digest('hex') }

  save(t: Talk) { save(this.#file, { key: this.#key, ...t }) }
  drop() { rmSync(this.#file, { force: true }) }
  load(): Talk | undefined {
    type File = Talk & { key: string }
    let t: File | undefined
    try { t = load<File | undefined>(this.#file, undefined) } catch { return undefined }
    if (!t?.talk) return undefined
    t.before ??= []
    // The restart came while he did several things: the last ones never began.
    const last = t.talk.at(-1), calls = last?.role === 'assistant' && Array.isArray(last.content) ? last.content.filter(b => b.type === 'tool_use') : []
    for (const c of calls) if (!t.results.some(r => r.tool_use_id === c.id)) t.results.push({ type: 'tool_result', tool_use_id: c.id, content: 'You did not get to it.' })
    return t.key === this.#key ? t : { ...t, talk: [], results: [], before: [...t.before, ...outcomes(t.talk, t.results)], told: [], known: [], lines: [] }
  }
}
