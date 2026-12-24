/**
 * Fails when a branch of the workshop changes anything but these: src/shared/canon.ts, new files test/<name>.test.ts, and the words of the parts on the docs page.
 *   node tools/no-go.ts head=<commit, 40 signs>
 * The tool judges a commit and never runs or opens a file of it. The base is the commit of the clone that the tool lies in, so run it from a fresh clone of main
 * (workshop/maintainer.md), never from the folder of the branch: folders of one repository share their settings. It imports nothing but Node.
 * What it cannot read or does not understand is a fail.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, lstatSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

export const CANON = 'src/shared/canon.ts', DOCS = 'docs/how-it-works.html'
const NEW_TEST = /^test\/[a-z0-9]+(-[a-z0-9]+)*\.test\.ts$/, FILE = '100644', NONE = '000000'
const HOME = /^(https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)mortennordbye\/mindland(\.git)?$/
/** One path that differs. The modes are those of git: 100644 a file, 120000 a link, 160000 another repository, 000000 nothing. */
export type Change = { path: string; was: string; is: string }

/** Why this change may not be, or undefined. known: every path that main has. It is a list of what may be, so a path that nobody thought of is refused. */
export function refused({ path, was, is }: Change, known: ReadonlySet<string>): string | undefined {
  if (path === CANON || path === DOCS) return was === FILE && is === FILE ? undefined : 'must stay a plain file'
  if (!NEW_TEST.test(path)) return 'is not a path of the workshop'
  if (known.has(path)) return 'is a test that main has already'
  if (![was, is].every(m => m === FILE || m === NONE)) return 'must be a plain file'
}
/** Reads what "git diff-tree --raw -z --no-renames" gives. Without renames, a file that moved is one that went away and one that came, so both names are seen. */
export function changesIn(raw: string): Change[] {
  const all = raw.split('\0'), out: Change[] = []
  if (all.pop() !== '') throw new Error('The diff is cut.')
  for (let i = 0; i < all.length; i += 2) {
    const m = /^:(\d{6}) (\d{6}) [0-9a-f]+ [0-9a-f]+ [ADMT]$/.exec(all[i]!), path = all[i + 1]
    if (!m || !path) throw new Error(`This is no line of a diff: ${JSON.stringify(all[i])}`)
    out.push({ path, was: m[1]!, is: m[2]! })
  }
  return out
}
/** The docs page has a script in it. Only what, how and to of a part may change: plain words, which the page never reads as code. */
export function docsFault(was: string, is: string): string | undefined {
  const cut = (t: string) => { const m = /^([\s\S]*?<script type="application\/json" id="parts">)([\s\S]*?)(<\/script>[\s\S]*)$/.exec(t); if (!m) throw new Error('no list of parts'); return m }
  const plain = (json: string) => JSON.stringify(JSON.parse(json), (k, v) => (k === 'parts' ? (v as Record<string, unknown>[]).map(({ what, how, to, ...rest }) => {
    if (typeof what !== 'string' || !Array.isArray(how) || !how.every(h => typeof h === 'string') || !to || typeof to !== 'object' || !Object.values(to).every(t => typeof t === 'string')) throw new Error('a part without its words')
    return rest
  }) : v))
  try {
    const a = cut(was), b = cut(is)
    if (a[1] !== b[1] || a[3] !== b[3] || /<\/?script|<!--/i.test(b[2]!)) return 'changes more than the list of parts'
    return plain(a[2]!) === plain(b[2]!) ? undefined : 'changes more than the words of a part (what, how, to)'
  } catch (e) { return `cannot be read (${(e as Error).message})` }
}

// Nothing of the shell reaches git: no other folder, no settings of the user, and no commit that stands in the place of another.
const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))), GIT_NO_REPLACE_OBJECTS: '1', GIT_OPTIONAL_LOCKS: '0', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' }
const SET = ['core.fsmonitor=false', 'core.untrackedCache=false', 'core.fileMode=true', 'core.excludesFile=/dev/null', 'core.attributesFile=/dev/null', 'merge.renames=false', 'merge.directoryRenames=false'].flatMap(s => ['-c', s])
export type Git = (...args: string[]) => string
/** Is this folder a clean, whole clone of main? Throws when it is not. Gives git in it, and the commit of main. */
export function cloneAt(dir: string): { git: Git; base: string } {
  const top = realpathSync(dir), own = join(top, '.git')
  if (!existsSync(own) || !lstatSync(own).isDirectory()) throw new Error('This is not a clone of its own. A second folder of a repository shares what a branch can change.')
  const git: Git = (...args) => execFileSync('git', [...SET, ...args], { cwd: top, env, encoding: 'utf8', maxBuffer: 2 ** 30, stdio: ['ignore', 'pipe', 'pipe'] })
  for (const f of ['commondir', 'shallow', 'info/grafts', 'info/attributes', 'objects/info/alternates']) if (existsSync(join(own, f))) throw new Error(`The clone is not whole and alone: it has .git/${f}. Clone it again.`)
  if (git('for-each-ref', 'refs/replace')) throw new Error('A commit or a file is replaced by another here (refs/replace). Clone it again.')
  const odd = git('config', '--local', '--name-only', '--list').split('\n').find(k => /^(core\.(worktree|hookspath|fsmonitor|attributesfile|alternaterefs)|include\.|filter\.|diff\.|merge\.|url\.|extensions\.partialclone)/i.test(k))
  if (odd) throw new Error(`The clone has a setting that can change what a diff shows (${odd}). Clone it again.`)
  if (!HOME.test(git('config', '--local', '--get', 'remote.origin.url').trim())) throw new Error('The clone does not come from GitHub.')
  const commit = (name: string) => git('rev-parse', '--verify', '--end-of-options', `${name}^{commit}`).trim(), base = commit('HEAD')
  if (base !== commit('refs/remotes/origin/main')) throw new Error('The clone does not stand on main.')
  if (git('ls-files', '-v').split('\n').some(l => l && !l.startsWith('H ')) || git('status', '--porcelain', '--untracked-files=all')) throw new Error('Files of the clone are changed. Clone it again.')
  return { git, base }
}
/** What main would be after the merge of this commit. It is a tree, and no branch moves. Throws when they do not fit. */
export function joined(git: Git, base: string, head: string): string {
  if (!/^[0-9a-f]{40}$/.test(head) || git('rev-parse', '--verify', '--end-of-options', `${head}^{commit}`).trim() !== head) throw new Error('Name the commit with all its 40 signs.')
  const from = git('merge-base', '--all', base, head).trim().split('\n')
  if (from.length !== 1 || !from[0]) throw new Error('The branch and main meet in more than one commit. Make a new branch from main.')
  if (git('rev-list', '--merges', `${from[0]}..${head}`)) throw new Error('The branch has a commit that joins others, and such a commit can hide a change. Make a new branch from main.')
  return git('merge-tree', '--write-tree', '--no-messages', base, head).trim()
}
/** All that is wrong with the branch, and the tree that a merge gives. */
export function judge({ git, base }: { git: Git; base: string }, head: string): { faults: string[]; files: string[]; tree: string } {
  const tree = joined(git, base, head), from = git('merge-base', base, head).trim(), RAW = ['--raw', '-z', '-r', '--no-renames', '--no-abbrev', '--ignore-submodules=none', '--no-relative', '--no-ext-diff']
  const known = new Set([base, from].flatMap(c => git('ls-tree', '-r', '-z', '--name-only', c).split('\0')))
  // Each commit by itself too. What was taken back later was on GitHub all the same.
  const each = git('rev-list', `${from}..${head}`).split('\n').filter(Boolean).flatMap(c => changesIn(git('diff-tree', '--no-commit-id', ...RAW, c)))
  const all = [...changesIn(git('diff-tree', ...RAW, base, tree)), ...changesIn(git('diff-tree', ...RAW, from, head)), ...each]
  const faults = all.flatMap(c => { const why = refused(c, known); return why ? [`${JSON.stringify(c.path)} ${why}`] : [] }), files = [...new Set(all.map(c => c.path))].sort()
  if (!faults.length && files.includes(DOCS)) { const why = docsFault(git('show', `${base}:${DOCS}`), git('show', `${tree}:${DOCS}`)); if (why) faults.push(`"${DOCS}" ${why}`) }
  return { faults: [...new Set(faults)], files, tree }
}
/** The words after the name of the tool. Only these keys, each once. */
export function wordsOf(args: readonly string[], ...keys: string[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const a of args) { const [, k, v] = /^([a-z]+)=(.+)$/s.exec(a) ?? []; if (!k || !keys.includes(k) || k in out) throw new Error(`I do not know ${JSON.stringify(a)}. Use ${keys.map(k => `${k}=`).join(' ')}`); out[k] = v! }
  return out
}
/** Runs a check. 0: good. 1: the branch is refused. 2: the check did not work, and that is no pass. */
export function report(what: string, run: () => { faults: string[]; good: string }): void {
  try {
    if (process.env.NODE_OPTIONS) throw new Error('NODE_OPTIONS is set, and it can load other code first.')
    const { faults, good } = run()
    if (faults.length) { console.error(`${what} is refused:\n${faults.map(f => `  ${f}`).join('\n')}`); process.exitCode = 1 } else console.log(good)
  } catch (e) { console.error(`The check did not work, so it counts as failed: ${(e as Error).message}`); process.exitCode = 2 }
}

if (import.meta.main) report('This branch', () => {
  const { head = '' } = wordsOf(process.argv.slice(2), 'head'), here = cloneAt(join(import.meta.dirname, '..'))
  const { faults, files, tree } = judge(here, head)
  return { faults, good: `Only paths of the workshop: ${files.join(', ') || 'nothing'}\ntree=${tree}` } // the last line: what main would be, for the next steps
})
