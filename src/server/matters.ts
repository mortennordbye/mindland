import { join } from 'node:path'
import { list, type Have } from '../shared/craft.ts'
import { mayReachHim } from '../shared/grow.ts'
import { Matter, type Kind, type MatterFile } from '../shared/matter.ts'
import type { Way } from '../shared/state.ts'
import { load, save } from './keep.ts'

/** matter.json in the folder of his world. Written only when a kind was added or named. */
export class Matters {
  #file: string
  #saved: MatterFile
  readonly matter: Matter
  constructor(dir: string) { // reads the file, makes no file
    this.#file = join(dir, 'matter.json')
    this.matter = new Matter(load<MatterFile | undefined>(this.#file, undefined))
    this.#saved = this.matter.file
  }
  /** The id of this kind. It is made when nobody had it before, and it is on the disk before anything of it can be in a heap. */
  kindOf(k: Omit<Kind, 'id' | 'at'>, now: number): string | undefined { const id = (this.matter.byIs(k.is) ?? this.matter.add(k, now))?.id; this.save(); return id }
  save(): void { const f = this.matter.file; if (f === this.#saved) return; save(this.#file, f); this.#saved = f }
}

export const OWN = 'own' // in the place of the law: he put it together himself. It is no stuff of nature, so no question is about it
export const MOST_KNOWN = 6
const MOST_PARTS = 3
const an = (t: string) => `${/^[aeiou]/i.test(t) ? 'an' : 'a'} ${t}`
const only = (k: Kind) => k.many.replace(/^\w+ of /, '')
const DID: Record<string, string> = { fire: 'a fire', cooked: 'cooked food', dried: 'dried food', pot: 'a hard pot', frame: 'the frame of a shelter', cover: 'the cover of a shelter', beams: 'beams', steps: 'steps', shavings: 'wood shavings', cloth: 'cloth', thread: 'thread', own: 'a thing of your own' }
/**
 * At most MOST_KNOWN short lines of what he found out about the kinds in his paws and beside him. The size does not grow with the number of kinds.
 * First what he holds himself: what it came from. Then what else came of the things that he holds, and what he made with them. The newest first in each.
 */
export function knownOf(have: Have, ways: readonly Way[], matter: Matter): string[] {
  const held = new Set(Object.keys(have).filter(k => have[k]! > 0)), kind = (key: string) => matter.byId(key) ?? matter.byIs(key)
  /** "fine white grains and charcoal". A part that nobody knows is not said, and then the line would be half true, so there is none. */
  const parts = (of: readonly string[]) => { const all = of.map(kind); return !all.length || all.includes(undefined) ? undefined : list([...new Set((all as Kind[]).map(only))].slice(0, MOST_PARTS).concat(all.length > MOST_PARTS ? ['more'] : [])) }
  const out = new Set<string>(), say = (of: readonly string[], text: (from: string) => string) => {
    const from = out.size < MOST_KNOWN && parts(of)
    if (!from) return
    const t = text(from), line = `${t[0]!.toUpperCase()}${t.slice(1)}`
    if (mayReachHim(line)) out.add(line)
  }
  // What he made with his own paws has its name and its place already. "Sticks became a plain lump" is not true of his tray.
  const made = matter.file.kinds.filter(k => k.of.length && k.law !== OWN && (held.has(k.id) || k.of.some(o => held.has(kind(o)?.id ?? '')))).sort((a, b) => Number(held.has(b.id)) - Number(held.has(a.id)) || b.at - a.at)
  for (const k of made) say(k.of, from => `${from} became ${an(k.one)}.`)
  // A way with only the old stuff is told by trying.ts already.
  const own = ways.filter(w => w.of.some(o => { const k = kind(o); return !!k && k.id[0] === '~' && held.has(k.id) })).sort((a, b) => b.at - a.at)
  for (const w of own) { const k = matter.byId(w.key); say(w.of, from => `with ${from} you made ${DID[w.key] ?? an(k?.one ?? w.key)}.`) }
  return [...out]
}
