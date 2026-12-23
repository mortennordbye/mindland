import assert from 'node:assert/strict'
import { existsSync, globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const root = join(import.meta.dirname, '..')
type Part = { id: string; group: string; to: Record<string, string>; files: string[]; state: string; pics?: [src: string, text: string][] }

test('the page about how it works knows every code file, and its lines go to real parts', () => {
  const html = readFileSync(join(root, 'docs/how-it-works.html'), 'utf8')
  const { groups, parts, other } = JSON.parse(/id="parts">([\s\S]*?)<\/script>/.exec(html)![1]!) as { groups: Record<string, string>; parts: Part[]; other: Record<string, string> }
  const ids = new Set(parts.map(p => p.id)), named = new Set([...parts.flatMap(p => p.files), ...Object.keys(other)])
  assert.equal(ids.size, parts.length)
  for (const p of parts) {
    assert.ok(p.group in groups && ['built', 'work', 'next'].includes(p.state), p.id)
    assert.ok(p.state !== 'built' || p.files.length, `${p.id} is built, but names no file`)
    for (const to of Object.keys(p.to)) assert.ok(ids.has(to) && to !== p.id, `${p.id} goes to "${to}"`)
  }
  for (const f of named) assert.ok(existsSync(join(root, f)), `${f} is on the page, but not in the code`)
  const pics = parts.flatMap(p => p.pics ?? [])
  for (const [src, text] of pics) assert.ok(text && existsSync(join(root, 'docs', src)), `the picture ${src} is missing, or has no text`)
  assert.deepEqual(globSync('pictures/*', { cwd: join(root, 'docs') }).filter(f => !pics.some(([src]) => src === f)), [], 'these pictures are on no part')
  const missing = globSync(['src/**/*.ts', 'tools/*'], { cwd: root }).filter(f => !named.has(f) && !f.includes('__pycache__'))
  assert.deepEqual(missing, [], 'add these files to a part in docs/how-it-works.html')
})
