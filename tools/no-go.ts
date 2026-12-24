/**
 * Fails when a branch touches a path that the workshop may not change: node tools/no-go.ts [base=refs/remotes/origin/main]
 * It looks at the commits of the branch, at what is staged, and at what lies in the folder and is not committed yet.
 * The list is workshop/no-go.txt as it is in the base, never the one of the branch. Run the tool from the base too, because a branch can change
 * this file (workshop/maintainer.md has the command). So it imports nothing but Node. What it cannot read or does not understand is a fail.
 */
import { execFileSync } from 'node:child_process'
import { lstatSync } from 'node:fs'
import { join } from 'node:path'

export const LIST = 'workshop/no-go.txt'
/** One path that differs. The modes are those of git: 100644 a file, 120000 a link, 160000 another repository, 000000 nothing. */
export type Change = { path: string; was: string; is: string }
const LINK = '120000', REPO = '160000', NONE = '000000'
const PLAIN = /^[\w.@+-]+(\/[\w.@+-]+)*$/

/** The lines of the list. A folder ends with "/". "**" and "/" at the beginning: in each folder. Throws on a line that it does not know, so a slip never opens a path. */
export function listOf(text: string): string[] {
  const all = text.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'))
  for (const l of all) { const p = l.replace(/^\*\*\//, '').replace(/\/$/, ''); if (!PLAIN.test(p) || p.split('/').some(s => /^\.+$/.test(s))) throw new Error(`${LIST} has a line that is not a path: ${JSON.stringify(l)}`) }
  if (!all.length) throw new Error(`${LIST} is empty`)
  return all
}
/** Why this change may not be, or undefined. Big and small letters are the same here, because on a Mac they are the same file. */
export function refused({ path, is }: Change, list: readonly string[]): string | undefined {
  const p = `${path.toLowerCase()}/`
  const line = list.find(l => { const any = l.startsWith('**/'), n = `${l.toLowerCase().replace(/^\*\*\//, '').replace(/\/$/, '')}/`; return p.startsWith(n) || (any && p.includes(`/${n}`)) })
  if (line) return `is on the list (${line})`
  if (!PLAIN.test(path)) return 'has a sign in its name that can hide what it is'
  if (is === LINK) return 'is a link, and a link can lead to a path of the list'
  if (is === REPO) return 'is another repository'
}
/** Reads what "git diff --raw -z --no-renames" gives. Without renames, a file that moved is one that went away and one that came, so both names are seen. */
export function changesIn(raw: string): Change[] {
  const all = raw.split('\0'), out: Change[] = []
  if (all.pop() !== '') throw new Error('The diff is cut.')
  for (let i = 0; i < all.length; i += 2) {
    const m = /^:(\d{6}) (\d{6}) [0-9a-f]+ [0-9a-f]+ [ADMTUX]$/.exec(all[i]!), path = all[i + 1]
    if (!m || !path) throw new Error(`This is no line of a diff: ${JSON.stringify(all[i])}`)
    out.push({ path, was: m[1]!, is: m[2]! })
  }
  return out
}

// The settings of the folder and of the shell must not change what the diff shows.
const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))), GIT_NO_REPLACE_OBJECTS: '1', GIT_OPTIONAL_LOCKS: '0' }
const SET = ['core.fsmonitor=false', 'core.untrackedCache=false', 'core.fileMode=true', 'core.symlinks=true', 'core.quotePath=true'].flatMap(s => ['-c', s])
const RAW = ['--raw', '-z', '--no-renames', '--no-abbrev', '--ignore-submodules=none', '--no-relative', '-O/dev/null']
/** All that differs between the base and this folder, and the list of the base. */
export function look(dir: string, base = 'refs/remotes/origin/main'): { base: string; list: string[]; changes: Change[] } {
  const run = (at: string, args: string[], input?: string) => execFileSync('git', [...SET, ...args], { cwd: at, env, input, encoding: 'utf8', maxBuffer: 2 ** 30, stdio: ['pipe', 'pipe', 'pipe'] })
  const top = run(dir, ['rev-parse', '--show-toplevel']).replace(/\n$/, ''), git = (args: string[], input?: string) => run(top, args, input)
  const commit = (name: string) => git(['rev-parse', '--verify', '--end-of-options', `${name}^{commit}`]).trim()
  const tip = commit(base), head = commit('HEAD'), list = listOf(git(['show', `${tip}:${LIST}`]))
  const from = git(['merge-base', '--all', tip, head]).trim().split('\n')
  if (from.length !== 1) throw new Error('The branch and the base meet in more than one commit. Make a new branch from the base.')
  const M = from[0]!, diff = ['diff', '--no-ext-diff', '--no-textconv', ...RAW]
  // A commit that was taken back later counts too: the checks of GitHub ran with it. A commit that joins others has no own list, its result is in the diff.
  const each = git(['rev-list', '--no-merges', `${M}..${head}`])
  const loose = git(['ls-files', '--others', '--exclude-standard', '-z']).split('\0').filter(p => p && p !== 'node_modules') // here node_modules can be a link to the one of another folder
  const all = [
    ...changesIn(git([...diff, M, head])), ...changesIn(git([...diff, '--cached', M])), ...changesIn(git([...diff, M])),
    ...(each ? changesIn(git(['diff-tree', '--stdin', '-r', '--no-commit-id', ...RAW], each)) : []),
    ...loose.map(path => ({ path, was: NONE, is: lstatSync(join(top, path)).isSymbolicLink() ? LINK : '100644' })),
  ]
  return { base: tip, list, changes: [...new Map(all.map(c => [`${c.is} ${c.path}`, c])).values()] }
}

if (import.meta.main) {
  const args = process.argv.slice(2), bad = args.find(a => !/^base=[^-]/.test(a))
  try {
    if (bad) throw new Error(`I do not know "${bad}". Use base=<commit>.`)
    const { base, list, changes } = look(process.cwd(), args[0]?.slice(5)), no = changes.flatMap(c => { const why = refused(c, list); return why ? [`  ${JSON.stringify(c.path)} ${why}`] : [] })
    if (no.length) { console.error(`This branch touches what the workshop may not change (list of ${base.slice(0, 12)}):\n${[...new Set(no)].join('\n')}`); process.exitCode = 1 }
    else console.log(`No path of the list is touched. ${new Set(changes.map(c => c.path)).size} changed, list of ${base.slice(0, 12)}.`)
  } catch (e) { console.error(`The check did not work, so it counts as failed: ${(e as Error).message}`); process.exitCode = 2 }
}
