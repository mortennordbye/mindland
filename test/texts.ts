/** For the test of what a visitor may read: all texts in the code that can be an event, found in the code itself, so that a new one cannot be forgotten. */
import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isHis } from '../src/shared/visible.ts'

const root = join(import.meta.dirname, '..')
/** The strings of a program, those inside a template too. What a template fills in is "…". */
export function stringsOf(code: string): string[] {
  const all: string[] = []
  let i = 0
  const quoted = (q: string) => { let t = ''; for (i++; i < code.length && code[i] !== q; i++) t += code[i] === '\\' ? code[++i] : code[i]; i++; all.push(t) }
  const template = () => {
    let t = ''
    for (i++; i < code.length && code[i] !== '`';) {
      if (code[i] === '\\') { t += code[i + 1]; i += 2 } else if (code[i] === '$' && code[i + 1] === '{') { i += 2; program('}'); i++; t += '…' } else t += code[i++]
    }
    i++; all.push(t)
  }
  /** Until this bracket closes. */
  const program = (end: string) => {
    let before = '(', deep = 0
    while (i < code.length) {
      const c = code[i]!
      if (c === end && !deep) return
      if (c === '/' && code[i + 1] === '/') { while (i < code.length && code[i] !== '\n') i++; continue }
      if (c === '/' && code[i + 1] === '*') { i = code.indexOf('*/', i) + 2; continue }
      if (c === "'" || c === '"') { quoted(c); before = 'x'; continue }
      if (c === '`') { template(); before = 'x'; continue }
      if (c === '/' && (/[(,=:[!&|?{};+>]/.test(before) || /\breturn\s*$/.test(code.slice(i - 9, i)))) { let set = false; for (i++; code[i] !== '/' || set; i++) { if (code[i] === '\\') i++; else if (code[i] === '[') set = true; else if (code[i] === ']') set = false } i++; before = 'x'; continue }
      if (c === '{') deep++; if (c === '}') deep--
      if (/\S/.test(c)) before = c
      i++
    }
  }
  program('')
  return all
}
/** An event has no full stop, and it tells what he did or what became of a thing. */
const isEvent = (t: string) => t.length < 120 && !/[.:?!,;](?!["”]?.)…*$/.test(t) && (/^(The|A|An|His|…)( [^.]+)? (fell|broke|burned|died|came true)( [^.]*)?$/.test(t) || (isHis(t) && !/^(The|A|An|His) /.test(t)))
/** Each event text in the code of the world, once. */
export const eventTexts = (): string[] => [...new Set(globSync('src/{server,shared}/*.ts', { cwd: root }).sort().flatMap(f => stringsOf(readFileSync(join(root, f), 'utf8')).filter(isEvent)))].sort()
