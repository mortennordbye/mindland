/**
 * The canon is a file of code, and the workshop may change it. So this fails when a change of it is more than data, or when there are too many new laws.
 *   node tools/canon-data.ts head=<commit, 40 signs>     from a fresh clone of main with its own node_modules, as tools/no-go.ts
 * Nothing of the branch is run. What may change: rows of the four tables, and new names for a pattern. A row is made of words, numbers, lists, objects,
 * and calls of the small helpers of the file. The helpers, the imports and the patterns that are there stay as they are, sign for sign. A row that is made by a function can only stay or go.
 */
import { stripTypeScriptTypes } from 'node:module'
import { join } from 'node:path'
import { SyntaxKind, type Node } from 'typescript/ast'
import { API } from 'typescript/sync'
import { CANON, cloneAt, joined, report, wordsOf, type Git } from './no-go.ts'

export const MOST_NEW = 15, DAYS = 7
const TABLES = ['LIKE', 'CANON_KINDS', 'SAME', 'CANON_LAWS']
/** The parts of a node that are read here. */
type Tree = Node & { name?: Tree; text?: string; expression?: Tree; arguments?: readonly Tree[]; typeArguments?: unknown; questionDotToken?: unknown; elements?: readonly Tree[]; properties?: readonly Tree[]; initializer?: Tree; operand?: Tree; operator?: SyntaxKind; declarationList?: { declarations: readonly Tree[] }; importClause?: { phaseModifier?: SyntaxKind } }
type File = { rows: { text: string; node: Tree; name?: string; value?: Tree }[]; textOf: (n: Tree) => string }
function read(text: string): File {
  const api = new API()
  try {
    const f = api.createSourceFile('/canon.ts', text).sourceFile, textOf = (n: Tree) => n.getText(f)
    return { textOf, rows: ([...f.statements] as unknown as Tree[]).map(node => { const all = node.declarationList?.declarations; return { text: textOf(node), node, ...(all?.length === 1 && { name: all[0]!.name?.text, value: all[0]!.initializer }) } }) }
  } finally { api.close() }
}
const bare = (n: Tree | undefined): Tree | undefined => (n && (n.kind === SyntaxKind.AsExpression || n.kind === SyntaxKind.ParenthesizedExpression) ? bare(n.expression) : n)
const laws = (f: File) => [...(bare(f.rows.find(r => r.name === 'CANON_LAWS')?.value)?.elements ?? [])]
/** The laws of a canon, each as its text. A law for more acts is one. */
export const lawsOf = (text: string): string[] => { const f = read(text); return laws(f).map(f.textOf) }

/** All that is not data in the new text, and what must not change. was: the text of main. */
export function canonFaults(was: string, is: string): string[] {
  if (was === is) return []
  if (/[^\n\x20-\x7e]/.test(is)) return ['It has a sign that is not plain. Such a sign can hide text.']
  if (/@ts-|\/\/\/\s*</.test(is)) return ['It speaks to the compiler (@ts- or ///).']
  try { stripTypeScriptTypes(is) } catch { return ['It is not valid code.'] } // the reader of Node, which runs it later. Only a text that both understand is judged
  const a = read(was), b = read(is), faults: string[] = [], say = (why: string, n: Tree) => { faults.push(`${why}: ${JSON.stringify(b.textOf(n).slice(0, 90))}`); return false }
  const old = new Map(a.rows.map(r => [r.text, r])), makers = new Set(a.rows.filter(r => bare(r.value)?.kind === SyntaxKind.ArrowFunction).map(r => r.name!)), names = new Set(b.rows.flatMap(r => (r.name && !makers.has(r.name) ? [r.name] : [])))
  const isRow = new Set(TABLES.flatMap(t => { const v = bare(a.rows.find(r => r.name === t)?.value); return (v?.elements ?? v?.properties ?? []).map(a.textOf) }))
  function data(n: Tree | undefined): boolean {
    if (!n) return false
    switch (n.kind) {
      case SyntaxKind.StringLiteral: case SyntaxKind.NoSubstitutionTemplateLiteral: case SyntaxKind.NumericLiteral: case SyntaxKind.TrueKeyword: case SyntaxKind.FalseKeyword: return true
      case SyntaxKind.PrefixUnaryExpression: return (n.operator === SyntaxKind.MinusToken && n.operand?.kind === SyntaxKind.NumericLiteral) || say('This is no data', n)
      case SyntaxKind.ParenthesizedExpression: case SyntaxKind.AsExpression: case SyntaxKind.SpreadElement: case SyntaxKind.SpreadAssignment: return data(n.expression)
      case SyntaxKind.ArrayLiteralExpression: return n.elements!.every(data)
      case SyntaxKind.ObjectLiteralExpression: return n.properties!.every(prop)
      case SyntaxKind.Identifier: return names.has(n.text!) || say('This name is no pattern of the file', n)
      case SyntaxKind.CallExpression: {
        const f = n.expression!
        return (f.kind === SyntaxKind.Identifier && makers.has(f.text!) && !['law', 'steps'].includes(f.text!) && !n.questionDotToken) ? n.arguments!.every(data) : say('This calls something', n)
      }
      default: return say('This is no data', n)
    }
  }
  function prop(p: Tree): boolean {
    if (p.kind === SyntaxKind.SpreadAssignment) return data(p)
    if (p.kind === SyntaxKind.ShorthandPropertyAssignment) return !p.initializer && names.has(p.name!.text!) || say('This is no data', p)
    const key = p.name
    if (p.kind !== SyntaxKind.PropertyAssignment || !key || ![SyntaxKind.Identifier, SyntaxKind.StringLiteral, SyntaxKind.NumericLiteral].includes(key.kind) || key.text === '__proto__') return say('This is no plain field', p)
    return data(p.initializer)
  }
  /** One row of CANON_LAWS: exactly one call of law, with nothing round it. So each row counts as one law. */
  const lawRow = (n: Tree) => { const c = n.expression; return n.kind === SyntaxKind.SpreadElement && c?.kind === SyntaxKind.CallExpression && c.expression?.kind === SyntaxKind.Identifier && c.expression.text === 'law' && !c.questionDotToken ? c.arguments!.every(data) : say('A new law is one line "...law(...)"', n) }

  for (const r of a.rows) if (!TABLES.includes(r.name ?? '') && !b.rows.some(o => o.text === r.text)) faults.push(`This must stay as it is: ${JSON.stringify(r.text.slice(0, 90))}`)
  for (const r of b.rows) {
    if (old.has(r.text)) continue
    if (r.node.kind === SyntaxKind.ImportDeclaration) { if (!/^import type\s*[{*]/.test(r.text)) say('Only types can be imported', r.node); continue }
    const v = bare(r.value), had = a.rows.find(o => o.name === r.name && r.name !== undefined)
    if (r.node.kind !== SyntaxKind.VariableStatement || !r.name || !v || !/^(export )?const /.test(r.text)) { say('This is no row of data', r.node); continue }
    if (!had) { if (!/^[A-Z][A-Z_]*$/.test(r.name) || r.name in globalThis) say('This name cannot be used', r.node); data(v); continue }
    if (!TABLES.includes(r.name)) continue // said above
    if (!r.text.startsWith('export const ') || v.kind !== bare(had.value)!.kind) { say('A table must stay a table', r.node); continue }
    for (const e of v.elements ?? v.properties!) if (!isRow.has(b.textOf(e))) { if (r.name === 'CANON_LAWS') lawRow(e); else if (v.properties) prop(e); else data(e) }
  }
  if (!faults.length && laws(b).length < laws(a).length) faults.push('It takes laws away. Perhaps the branch has an older copy of the file.')
  return faults
}
/** The laws that main got in the last days, those of this branch, and those of all other branches of the workshop that wait. */
export function weekOf(git: Git, base: string, now: string, at = Date.now()): number {
  const text = (c: string) => { try { return c && git('show', `${c}:${CANON}`) } catch { return '' } } // it was not there yet
  const before = git('rev-list', '-1', '--first-parent', `--before=${new Date(at - DAYS * 86_400_000).toISOString()}`, base).trim()
  const wait = git('for-each-ref', '--format=%(objectname)', 'refs/remotes/origin/maint').split('\n').filter(Boolean).flatMap(c => {
    try { const mine = text(c), was = new Set(lawsOf(text(git('merge-base', base, c).trim()))); return lawsOf(mine).filter(l => !was.has(l)) } catch { return [] } // a branch without a common past cannot pass its own check
  })
  const old = new Set(lawsOf(text(before)))
  return new Set([...lawsOf(text(base)), ...lawsOf(now), ...wait].filter(l => !old.has(l))).size
}

if (import.meta.main) report('The canon of this branch', () => {
  const { head = '' } = wordsOf(process.argv.slice(2), 'head'), { git, base } = cloneAt(join(import.meta.dirname, '..')), was = git('show', `${base}:${CANON}`), is = git('show', `${joined(git, base, head)}:${CANON}`)
  if (was === is) return { faults: [], good: 'The canon is as on main.' }
  const faults = canonFaults(was, is), n = faults.length ? 0 : weekOf(git, base, is)
  if (n > MOST_NEW) faults.push(`${n} laws are new or changed in ${DAYS} days, on main and in all waiting branches together. The most is ${MOST_NEW}.`)
  return { faults, good: `The canon is data. ${n} of ${MOST_NEW} laws in ${DAYS} days.` }
})
