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

/** The tests that a change can reach: through what they import, start or read by name. It is for a quick look while one builds. All tests run before a merge. */
export function near(changed: readonly string[], files: readonly string[], read = (f: string) => readFileSync(join(root, f), 'utf8')): string[] {
  const all = new Set(files), users = new Map<string, Set<string>>(), texts = new Map(files.filter(f => f.endsWith('.ts')).map(f => [f, read(f)]))
  for (const [f, text] of texts) for (const [, path] of text.matchAll(/['"`](\.{1,2}\/[^'"`\n]+?\.ts)['"`]/g)) { const to = relative(root, join(root, dirname(f), path!)); if (all.has(to)) users.set(to, (users.get(to) ?? new Set()).add(f)) }
  const reached = new Set(changed), next = [...changed]
  for (let f = next.pop(); f; f = next.pop()) {
    const by = [...(users.get(f) ?? []), ...[...texts].filter(([t, text]) => t !== f && t.startsWith('test/') && text.includes(basename(f!))).map(([t]) => t)]
    for (const u of by) if (!reached.has(u)) { reached.add(u); next.push(u) }
  }
  return files.filter(f => f.endsWith('.test.ts') && reached.has(f))
}
