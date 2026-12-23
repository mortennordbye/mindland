/** node tools/old-life.ts <new folder> [days outside, 365]   makes a long life there, starts it, and measures what is slow.
 *  A check for us: he has no mind here, nothing is asked from Claude, and the lines mean nothing. */
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs'
import { request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join, resolve } from 'node:path'
import type Anthropic from '@anthropic-ai/sdk'
import { DAY, HOUR } from '../src/shared/clock.ts'

const OUT = 86_400_000, A_DAY = 3 // his days in one of ours
const NOUNS = 'pool stone boat hedgehog lantern feather marble window blanket mushroom river cloud lemon bridge whistle basket acorn shadow kettle ladder island petal thunder mirror button cherry harbour violin saddle compass'.split(' ')
const some = (n: number, i: number) => Array.from({ length: n }, (_, k) => `${NOUNS[(i * 7 + k * k * 3 + (i >> 3)) % NOUNS.length]}${(i + k) % 5 ? '' : i % 997}`).join(' ')
const line = (chars: number, i: number) => { let t = ''; for (let k = 0; t.length < chars; k++) t += `The ${some(3, i + k)} was near the ${some(1, i * 3 + k)}, and I looked at it for a while. `; return t.slice(0, chars) }

/** All sizes are like those of a real life: about 390 thoughts in one of our days. */
export function makeOld(dir: string, days = 365, now = Date.now(), thoughts = 390): void {
  mkdirSync(join(dir, 'raw'), { recursive: true })
  const born = now - days * OUT, put = (f: string, d: unknown) => writeFileSync(join(dir, f), JSON.stringify(d)), log = openSync(join(dir, 'journal.jsonl'), 'w')
  let id = 1
  for (let d = 0; d < days; d++) {
    const all: string[] = [], raw: string[] = []
    for (let k = 0; k < thoughts; k++) {
      const at = born + d * OUT + Math.floor((k / thoughts) * OUT), n = id++, step = { id: n, at, kind: 'thought', feeling: 'calm', mood: 40 + (n % 50), place: 'pool', heard: [], recalled: [line(120, n)], did: [{ name: 'walk_to', input: { target: 'pool' }, result: 'You walked to the pool.', ok: true }], usd: 0.0003, model: 'claude-haiku-5-5', stop: 'tool_use', first: n % 40 === 1, thinking: line(400, n), self: [line(80, n + 5)], tokens: { new: 200, cached: 9000, out: 100 } }
      all.push(JSON.stringify(step), JSON.stringify(step)) // it is written at its begin and at its end
      raw.push(JSON.stringify({ id: n, sent: [{ result_of: 't', text: 'ok' }, line(500, n)], answer: [{ type: 'thinking', thinking: line(400, n) }] }))
    }
    for (let k = 0; k < A_DAY; k++) all.push(JSON.stringify({ id: id++, at: born + d * OUT + ((k + 1) * OUT) / A_DAY - 1, kind: 'dream', feeling: 'calm', mood: 60, place: '', text: line(500, id), usd: 0.0008, model: 'claude-haiku-5-5', stop: 'end_turn', first: true, thinking: line(300, id) }))
    writeSync(log, all.join('\n') + '\n')
    writeFileSync(join(dir, 'raw', `${new Date(born + d * OUT).toISOString().slice(0, 10)}.jsonl`), raw.join('\n') + '\n', { flag: 'a' })
  }
  closeSync(log)
  const nights = days * A_DAY, night = (i: number, n: number) => ({ at: born + i * DAY + 20 * HOUR, text: line(n, i * 11) }), moment = (i: number) => ({ id: i + 1, at: now - (4000 - i) * HOUR, text: line(150, i * 5), kind: ['happened', 'kept', 'night', 'dream'][i % 4], place: 'pool', feeling: 'calm', mood: 60, strength: 0.3 + (i % 7) / 10, back: i % 5, last: now - (4000 - i) * HOUR / 4 })
  put('memory.json', { next: 4001, moments: Array.from({ length: 4000 }, (_, i) => moment(i)), selves: Array.from({ length: nights }, (_, i) => night(i, 500)), dreams: Array.from({ length: nights }, (_, i) => night(i + 7, 500)), dreamed: now - 10 * HOUR })
  put('people.json', { next: 301, people: Array.from({ length: 300 }, (_, i) => ({ id: i + 1, name: `Person ${i}`, first: born, last: now - i * HOUR, before: born, visits: 1 + (i % 9), said: 20, kept: Array.from({ length: 12 }, (_, k) => ({ at: born, text: line(150, i + k) })), missed: now })) })
  put('wishes.json', { next: 3001, wishes: Array.from({ length: 3000 }, (_, i) => ({ id: i + 1, at: born + i * HOUR, text: line(100, i), when: '', due: null, is: i > 2993 ? 'open' : i % 2 ? 'done' : 'dropped', ended: now, met: now })) })
  writeFileSync(join(dir, 'drawings.jsonl'), Array.from({ length: nights }, (_, i) => JSON.stringify({ at: born + i * DAY, title: `Picture ${i}`, strokes: Array.from({ length: 30 }, (_, k) => ({ colour: 'blue', width: 2, points: Array.from({ length: 40 }, (_, p) => ((i + k * p * 1.7) % 75).toFixed(1)).map(Number) })) })).join('\n') + '\n')
  put('diary.tmp', Array.from({ length: Math.round(days * 1.4) }, (_, i) => ({ at: born + i * (OUT / 1.4), text: line(400, i * 3) })))
}

if (import.meta.main) {
  const [folder, days = '365', src = join(import.meta.dirname, '../src')] = process.argv.slice(2)
  if (!folder || (existsSync(folder) && readdirSync(folder).length)) { console.error('Use: node tools/old-life.ts <new folder> [days]'); process.exit(1) }
  const dir = resolve(folder), get = <T>(f: string) => import(join(resolve(src), 'server', f)) as Promise<T>
  const [{ World }, { Memory }, { Journal }, { Mind }, { Purse }, { keep }, { openWindow }, { admin }] = await Promise.all([get<typeof import('../src/server/world.ts')>('world.ts'), get<typeof import('../src/server/memory.ts')>('memory.ts'), get<typeof import('../src/server/journal.ts')>('journal.ts'), get<typeof import('../src/server/mind.ts')>('mind.ts'), get<typeof import('../src/server/cost.ts')>('cost.ts'), get<typeof import('../src/server/revisions.ts')>('revisions.ts'), get<typeof import('../src/server/window.ts')>('window.ts'), get<typeof import('../src/server/admin.ts')>('admin.ts')])
  const show = (what: string, v: string) => console.log(`${what.padEnd(46)} ${v}`), mb = (n: number) => `${(n / 1e6).toFixed(1)} MB`
  const time = async <T>(what: string, work: () => T | Promise<T>, times = 1): Promise<T> => { const t = performance.now(); let r!: T; for (let i = 0; i < times; i++) r = await work(); show(what, `${((performance.now() - t) / times).toFixed(1)} ms`); return r }
  const size = (d: string): number => readdirSync(d, { withFileTypes: true, recursive: true }).reduce((n, f) => n + (f.isFile() ? statSync(join(f.parentPath, f.name)).size : 0), 0)
  makeOld(dir, Number(days))
  const one = new World(join(dir, 'w')); one.stop()
  Object.assign(one.state, { born: Date.now() - Number(days) * OUT, diary: JSON.parse(readFileSync(join(dir, 'diary.tmp'), 'utf8')), name: 'Test' })
  writeFileSync(join(dir, 'world.json'), JSON.stringify(one.state)); rmSync(join(dir, 'w'), { recursive: true }); rmSync(join(dir, 'diary.tmp'))
  show('Data folder before the start', mb(size(dir)))
  for (const f of ['world.json', 'memory.json', 'people.json', 'wishes.json', 'drawings.jsonl', 'journal.jsonl', 'raw']) show(`  ${f}`, mb(f === 'raw' ? size(join(dir, f)) : statSync(join(dir, f)).size))

  await time('First start: the log', () => new Journal(dir))
  const journal = await time('Each later start: the log', () => new Journal(dir)), memory = await time('Start: the memory', () => new Memory(dir)), world = await time('Start: the world', () => new World(dir))
  globalThis.gc?.()
  show('Memory of the process', mb(process.memoryUsage().rss)); show('  of it, his data', mb(process.memoryUsage().heapUsed))
  const usage = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null }, purse = new Purse(dir, 1)
  const client = { messages: { create: async (p: Anthropic.MessageCreateParamsNonStreaming) => ({ stop_reason: 'end_turn', usage, content: [{ type: 'text', text: p.output_config?.format ? JSON.stringify({ dream: 'A boat.', stays: ['A boat.'], i_am: 'Me.', wishes: [] }) : 'Hm.' }] }) as unknown as Anthropic.Message } }
  const mind = new Mind({ world, client, purse, see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 0, memory, journal })
  await time('describe()', () => world.describe(), 50)
  await time('One save of the world', () => world.save(), 20)
  await time('Recall', () => memory.recall(line(200, 77), 'pool', 60, Date.now(), new Set(), 6), 20)
  await time('Keep one memory', () => memory.keep({ at: Date.now(), text: `new ${Math.random()}`, kind: 'kept', place: '', feeling: '', mood: 50, strength: 0.5 }), 20)
  await time('The first thought of a day', () => mind.think())
  await time('A later thought, without the request', () => mind.think(), 10)
  world.state.activity = { kind: 'sleep', start: Date.now(), until: Date.now() + 8 * HOUR, bed: true }
  await time('The night, without the request', () => mind.dream())
  const file = await time('Keep a revision', () => keep(dir, 'hours'))
  show('Size of a revision', mb(statSync(join(dir, 'revisions', file)).size))

  const dist = join(import.meta.dirname, '../dist'), view = () => ({ now: Date.now(), name: 'Test', state: world.state, cost: null })
  const server = openWindow(world, view, () => undefined, dist, undefined, admin({ world, view, journal, memory, mind: () => mind, dir, dist })).admin.listen(Number(process.env.PORT ?? 0), '127.0.0.1')
  await new Promise(r => server.once('listening', r))
  const fetch = (path: string) => new Promise<number>((done, no) => { const r = request({ port: (server.address() as AddressInfo).port, host: '127.0.0.1', path }, a => { let n = 0; a.on('data', (d: Buffer) => { n += d.length; if (path.endsWith('/news')) { r.destroy(); done(n) } }); a.on('end', () => done(n)) }); r.on('error', no); r.end() })
  const newest = journal.steps.filter(s => s.kind === 'thought').at(-1)!.id
  for (const p of ['/news', '/admin/news', '/admin/steps', '/admin/steps?before=5000', '/admin/days', '/admin/memory', '/admin/people', '/admin/wishes', `/admin/raw?id=${newest}`, '/admin/raw?id=5000']) show(`  its size`, mb(await time(`Page ${p}`, () => fetch(p))))
  show('Data folder now', mb(size(dir)))
  world.stop(); process.exit(0)
}
