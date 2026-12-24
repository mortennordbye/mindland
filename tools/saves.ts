/** npm run saves          after a new step in src/server/upgrade.ts: makes the example life of the new version in test/saves, and writes down the form of the saved data
 *  npm run saves again    does the same for a version that is there already. Only while no real life was ever saved with it: a life that lives now would not get the change */
import { spawnSync } from 'node:child_process'
import { appendFileSync, cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { Memory } from '../src/server/memory.ts'
import { Pages } from '../src/server/pages.ts'
import { VERSION } from '../src/server/upgrade.ts'
import { FORM_NAMES, STUFF } from '../src/shared/craft.ts'

const root = join(import.meta.dirname, '..'), saves = join(root, 'test/saves')
export type Shape = { version: number; types: Record<string, string> }

/** Each type in a file, without comments and with one space between the words. */
function typesOf(code: string): Map<string, string> {
  const out = new Map<string, string>(), plain = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
  for (const m of plain.matchAll(/^(?:export )?type (\w+)(?:<[^=]*>)? =\s/gm)) {
    let i = m.index + m[0].length, deep = 0
    for (; i < plain.length; i++) {
      const c = plain[i]!
      if ('{([<'.includes(c)) deep++
      else if ('})]'.includes(c) || (c === '>' && plain[i - 1] !== '=')) deep--
      else if (c === '\n' && !deep && !/^\s*[|&]/.test(plain.slice(i)) && !/[=|&]\s*$/.test(plain.slice(m.index, i))) break
    }
    out.set(m[1]!, tidy(plain.slice(m.index + m[0].length, i)))
  }
  return out
}
const tidy = (t: string) => t.replace(/\s*[\n;]\s*/g, '; ').replace(/\s+/g, ' ').replace(/([{(]);/g, '$1').trim()

/** The form of all that is saved: the state, what each server file keeps, and every type in them. */
export function shape(): Record<string, string> {
  const files = new Map<string, { types: Map<string, string>; from: Map<string, [file: string, name: string]> }>(), out: Record<string, string> = {}
  const read = (file: string) => {
    let f = files.get(file)
    if (f) return f
    const code = readFileSync(file, 'utf8'), from = new Map<string, [string, string]>()
    for (const [, names, where] of code.matchAll(/^import (?:type )?\{([^}]*)\} from '(\.[^']+)'/gm)) for (const n of names!.split(',')) { const [a, b] = n.trim().replace(/^type /, '').split(' as '); if (a) from.set(b ?? a, [resolve(dirname(file), where!), a]) }
    files.set(file, f = { types: typesOf(code), from })
    return f
  }
  const follow = (file: string, text: string) => { for (const [name] of text.replace(/'[^']*'/g, '').matchAll(/(?<!typeof )\b[A-Z]\w*/g)) add(file, name) }
  const add = (file: string, name: string) => {
    const f = read(file), far = f.from.get(name)
    if (far) return add(...far)
    const text = f.types.get(name), key = `${relative(root, file)} ${name}`
    if (text === undefined || key in out) return
    out[key] = text
    follow(file, text)
  }
  add(join(root, 'src/shared/state.ts'), 'State')
  const server = join(root, 'src/server')
  add(join(server, 'journal.ts'), 'Step'); add(join(server, 'past.ts'), 'Row'); add(join(server, 'revisions.ts'), 'Death'); add(join(server, 'revisions.ts'), 'Revision')
  for (const name of readdirSync(server).filter(f => f.endsWith('.ts')).sort()) {
    const file = join(server, name)
    if (name !== 'talk.ts') add(file, 'File') // the conversation in his head may be lost at any start
    for (const [, text] of readFileSync(file, 'utf8').matchAll(/^  #f: (\{.*\})(?: \/\/.*)?$/gm)) { out[`${relative(root, file)} #f`] = tidy(text!); follow(file, text!) }
  }
  // The names of what he can carry and make are saved too. An older program does not know a new one, and he cannot think there. With a new step it refuses his life.
  out['src/shared/craft.ts STUFF'] = Object.keys(STUFF).sort().join(', '); out['src/shared/craft.ts FORMS'] = [...FORM_NAMES].sort().join(', ')
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)))
}
export const known = (): Shape => JSON.parse(readFileSync(join(saves, 'shape.json'), 'utf8')) as Shape

/** A small made-up life: two of his days, and one of each thing that he can keep. */
function example(to: string) {
  const dir = join(mkdtempSync(join(tmpdir(), 'ai-save-')), 'life'), made = spawnSync(process.execPath, [join(root, 'tools/made-life.ts'), dir, '2'], { stdio: 'inherit', env: { ...process.env, SEED: '111' } })
  if (made.status) throw new Error('The made-up life did not work')
  const w = JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8')) as { born: number; x: number; z: number; fires: unknown[]; body: { at: number }; diary: unknown[]; drawings: unknown[] }, now = w.body.at
  const memory = new Memory(dir), pages = new Pages(dir), anna = memory.people.hear('Anna', now)
  memory.keep({ at: now, text: 'I found a smooth stone at the pool.', kind: 'kept', place: 'pool', feeling: 'calm', mood: 60, strength: 0.6 })
  // One day with a night that ended too early, and one moment that no sleep has stored yet.
  const lay = now - 5 * 3_600_000 / 3, up = lay + 3_600_000, day = { place: 'pool', feeling: 'calm', mood: 60, held: true as const }
  for (const [text, strength] of [['Built the fence', 0.45], ['Drew a picture: moon', 0.45], ['Fell into the pool', 0.6], ['Ate nuts', 0.1]] as const) memory.keep({ ...day, at: lay - 3_600_000, text, kind: strength > 0.1 ? 'happened' : 'small', strength })
  memory.sort([{ at: lay, text: 'Fell asleep on the ground' }, { at: up, text: 'Woke up from the cold' }], 0, now); memory.keep({ ...day, at: now, text: 'Saw a red beetle', kind: 'small', strength: 0.1 })
  memory.failed([memory.moments.find(m => m.kind === 'kept')!.id], 'There is nothing to eat here.')
  memory.night(now, now, 'I walked on the water.', 'I am Test. I live by the pool.')
  memory.people.keep(anna, 'She likes rain.', now); memory.wishes.add('See the hill', 'tomorrow', now, w.born)
  memory.tastes.live([{ key: 'rain', name: 'rain', much: 1 }], 0.8, 'pool', now, w.born)
  pages.write('The pool', 'The water is quiet today.', 0.5, now)
  const old = (name: string, what: object) => appendFileSync(join(dir, `${name}-old.jsonl`), JSON.stringify(what) + '\n') // what leaves the small files after a longer life: see shelf.ts
  const drawing = { at: now, title: 'A stone', strokes: [{ colour: 'blue', width: 2, points: [10, 10, 20, 20] }], hand: 0.4 }
  if (!w.fires.length) w.fires.push({ id: 'f0', x: w.x + 1, z: w.z, until: now + 1000, coal: 1 }) // not each such life gets a fire to burn
  w.diary.push({ at: now, text: 'I sat at the pool.' }); old('diary', { at: w.born + 1000, text: 'The first thought.', wrote: false }); old('pages', { id: 0, title: 'The first text', text: 'A stone.', at: w.born + 2000, changed: w.born + 2000, hand: 0.1 }); old('dreams', { at: w.born + 3000, text: 'I was a fish.' }); old('selves', { at: w.born + 3000, text: 'I am new.' })
  old('wishes', { id: 0, at: w.born + 1000, text: 'To find water', when: '', due: null, is: 'done', ended: w.born + 2000, met: w.born + 2000 }); w.drawings.push(drawing)
  writeFileSync(join(dir, 'world.json'), JSON.stringify(w)); appendFileSync(join(dir, 'drawings.jsonl'), JSON.stringify(drawing) + '\n')
  rmSync(to, { recursive: true, force: true })
  cpSync(dir, to, { recursive: true })
  rmSync(dirname(dir), { recursive: true })
}

if (import.meta.main) {
  const to = join(saves, `v${VERSION}`), again = process.argv[2] === 'again'
  if (existsSync(to) && !again) { console.error(`There is an example of version ${VERSION} already. Did you add a step in src/server/upgrade.ts? A version that no real life was saved with can be made again: npm run saves again`); process.exit(1) }
  example(to)
  writeFileSync(join(saves, 'shape.json'), JSON.stringify({ version: VERSION, types: shape() } satisfies Shape, null, 1) + '\n')
  console.log(`The example life of version ${VERSION} is in ${relative(root, to)}. Commit it together with test/saves/shape.json.`)
}
