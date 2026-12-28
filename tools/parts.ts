/** Which test files belong together: parts that are about as long as each other, and the tests that a change can reach. */
import { readFileSync } from 'node:fs'
import { basename, dirname, join, relative } from 'node:path'

const root = join(import.meta.dirname, '..'), OTHER = 2
/** About how many seconds the long files take. A wrong or missing number makes a part longer, and never leaves a file out. */
const times = JSON.parse(readFileSync(join(root, 'test/times.json'), 'utf8')) as Record<string, number>

/** part: "2/4". The longest file goes first, always to the part that has the least so far. */
export function partOf(files: readonly string[], part: string): string[] {
  const [, n, of] = (/^([1-9]\d?)\/([1-9]\d?)$/.exec(part) ?? []).map(Number)
  if (!n || !of || n > of) throw new Error(`A part looks like 2/4, not like ${part}`)
  const long = (f: string) => times[basename(f, '.test.ts')] ?? OTHER, parts = Array.from({ length: of }, () => ({ sum: 0, files: [] as string[] }))
  for (const f of [...files].sort((a, b) => long(b) - long(a) || (a < b ? -1 : 1))) { const p = parts.reduce((a, b) => (b.sum < a.sum ? b : a)); p.sum += long(f); p.files.push(f) }
  return parts[n - 1]!.files.sort()
}

/** Who reads folders of the code by what is in them, and not by the name of a file: a change in one of these reaches it. test/parts.test.ts fails when somebody does that and is not here. Empty: it names such a folder, but no change in there can change what it says. */
export const READS: Record<string, readonly string[]> = {
  'test/boat.test.ts': ['src/'], 'test/care.test.ts': ['src/server/'], 'test/docs.test.ts': ['src/', 'tools/', 'docs/'], 'test/failing.test.ts': ['src/'], 'test/howmade.test.ts': ['src/server/', 'src/shared/'], 'test/parts.test.ts': ['test/', 'tools/'], 'test/today.test.ts': ['src/server/'],
  'test/texts.ts': ['src/server/', 'src/shared/'], 'tools/saves.ts': ['src/server/', 'test/saves/'], 'tools/faults.ts': ['src/server/', 'src/shared/'],
  'test/felling.test.ts': ['src/web/admin.ts', 'src/web/hand.ts'], // it puts these names together
  'test/revisions.test.ts': [], 'test/walls.test.ts': [], 'tools/golden.ts': [], 'tools/old-life.ts': [], // files by their names, only which paths there are, or the folder of an old program
}
/** A path as a program writes it down: './a.ts', from its own folder. */
const PATH = /['"`](\.{1,2}\/[^'"`\n]+?\.ts)['"`]/g
/** Does a text name this file: with its folder, or alone as a whole string? "howmade.ts" is not "made.ts", and shared/made.ts is not web/made.ts. */
const names = (text: string, file: string) => { const safe = (t: string) => t.replace(/[^\w/]/g, '\\$&'), dir = basename(dirname(file)); return new RegExp(`(?<![\\w-])${dir === '.' ? '(?<!/)' : `(?:${safe(dir)}/|(?<=['"\`]))`}${safe(basename(file))}(?![\\w-])`).test(text) }

/** The tests that a change can reach: through what they import, start or read by name. It is for a quick look while one builds. All tests run before a merge. */
export function near(changed: readonly string[], files: readonly string[], read = (f: string) => readFileSync(join(root, f), 'utf8')): string[] {
  const all = new Set(files), users = new Map<string, Set<string>>(), texts = new Map(files.filter(f => f.endsWith('.ts')).map(f => [f, read(f)])), said = new Map<string, string>()
  for (const [f, text] of texts) {
    for (const [, path] of text.matchAll(PATH)) { const to = relative(root, join(root, dirname(f), path!)); if (all.has(to)) users.set(to, (users.get(to) ?? new Set()).add(f)) }
    if (f.startsWith('test/')) said.set(f, text.replace(PATH, '')) // the paths are done
  }
  const readers = Object.keys(READS).filter(f => all.has(f) && changed.some(c => READS[f]!.some(dir => c.startsWith(dir))))
  const reached = new Set([...changed, ...readers]), next = [...reached]
  for (let f = next.pop(); f; f = next.pop()) {
    const by = [...(users.get(f) ?? []), ...[...said].filter(([t, text]) => t !== f && names(text, f!)).map(([t]) => t)]
    for (const u of by) if (!reached.has(u)) { reached.add(u); next.push(u) }
  }
  return files.filter(f => f.endsWith('.test.ts') && reached.has(f))
}
