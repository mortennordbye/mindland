/**
 * Whether he lives as before when all flags are off, byte for byte: node tools/golden.ts [ref=public/main]
 * It takes the program at that commit, lets three short lives run through its real Mind, and writes a hash of each request and each file to test/golden.json. test/golden.test.ts lets the program of today live the same lives.
 * It also gives that old program a life that the program of today has brought over, and stops when the old one does anything but refuse it, or when the way back does not bring all of him back.
 * Make it again only when he shall live in another way with all flags off. Then ref is the last commit in which he is right.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Purse, sizeOf } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { ALL_TOOLS, FACTS, Mind, type Client } from '../src/server/mind.ts'
import { World } from '../src/server/world.ts'
import { DAY, until } from '../src/shared/clock.ts'
import { POLICIES, scripted } from './minds.ts'
import { keepBefore, list } from '../src/server/revisions.ts'
import { upgrade, VERSION } from '../src/server/upgrade.ts'
import { Virtual } from './virtual.ts'

// This file also runs inside the old program, so it asks only for what that has too.
export const LIVES = ['walker', 'homebody', 'tinkerer'] as const
const MODEL = 'claude-haiku-5-5', DAYS = 2, SEED_ = 420, root = join(import.meta.dirname, '..'), GOLDEN = join(root, 'test', 'golden.json')
/** requests: twelve letters of the hash of each one, in a row. files: each file of his folder at the end. */
export type Tape = { requests: string[]; files: Record<string, string> }
const hash = (t: string) => createHash('sha256').update(t).digest('hex').slice(0, 12)
/** What may differ between two versions: the number of the form of his files, and a mark in the log that tells if his body began something. Nothing else. */
export const evened = (file: string, text: string) => (file === 'world.json' ? text.replace(/"version":\d+/, '"version":0') : file === 'journal.jsonl' ? text.replace(/,"begun":(true|false)/g, '') : text)

/** What everybody in this land knows of now and did not know in the version that the hashes are of. It goes with each request, so it is taken out before the hash and before the count of the letters. All the rest must be the same. */
export const SINCE = ['Food hung on a rack of sticks, or a line under a roof, dries by itself in sun and wind.']
/** The request as it was before these sentences. */
export const before = <T>(p: T): T => JSON.parse(SINCE.reduce((t, line) => t.replaceAll(` ${JSON.stringify(line).slice(1, -1)}`, ''), JSON.stringify(p))) as T

/** The conversation on disk has the first text in it, and a hash of the model, the tools and what he knows. */
const talkBefore = (text: string): string => { const t = JSON.parse(text) as { key: string }, key = (facts: string) => createHash('sha256').update(JSON.stringify([MODEL, ALL_TOOLS, facts])).digest('hex'); return JSON.stringify(before({ ...t, key: t.key === key(FACTS) ? key(before({ FACTS }).FACTS) : t.key })) }

function chanceOf(seed: number): () => number {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
/** One life through the real World and Mind of the program that this file lies in. */
export async function tape(name: (typeof LIVES)[number], life: number): Promise<Tape> {
  const real = { random: Math.random, cpu: process.threadCpuUsage, seed: process.env.SEED }, dir = mkdtempSync(join(tmpdir(), 'golden-')), requests: string[] = []
  try {
    Math.random = chanceOf(SEED_ * 1000 + life); process.threadCpuUsage = () => ({ user: 0, system: 0 }); process.env.SEED = String(SEED_)
    const year = Date.UTC(2027, 0, 1) + life * 11 * DAY, start = year + until(7, year), clock = new Virtual(start), world = new World(dir, clock.now, clock)
    world.save = () => {}
    let fault: unknown
    const mind = scripted(() => world, POLICIES[name](), chanceOf(SEED_ * 1000 + life + 500)), purse = new Purse(dir, 1e6, clock.now), journal = new Journal(dir)
    const client: Client = { messages: { async create(now) { const p = before(now); requests.push(hash(JSON.stringify(p))); try { const m = await mind.messages.create(p); return { ...m, usage: { ...m.usage, input_tokens: sizeOf(p) } } } catch (e) { fault ??= e; throw e } } } }
    void new Mind({ world, client, purse, see: async () => Buffer.from('no picture'), model: MODEL, gap: 120_000, memory: new Memory(dir), journal }).live().catch(e => { fault ??= e })
    await clock.run(start + DAYS * DAY, () => !!fault || !!world.state.died)
    world.stop(); World.prototype.save.call(world)
    if (fault) throw fault
    return { requests, files: Object.fromEntries((readdirSync(dir, { recursive: true }) as string[]).filter(f => statSync(join(dir, f)).isFile()).sort().map(f => [f, hash(evened(f, f === 'talk.json' && SINCE.some(line => FACTS.includes(line)) ? talkBefore(readFileSync(join(dir, f), 'utf8')) : readFileSync(join(dir, f), 'latin1')))])) }
  } finally {
    Math.random = real.random; process.threadCpuUsage = real.cpu; rmSync(dir, { recursive: true, force: true })
    if (real.seed === undefined) delete process.env.SEED; else process.env.SEED = real.seed
  }
}

/** The way back, with the old program itself, on a copy of a saved life. Gives the words with which it refuses the new form. */
function wayBack(old: string, home: string): string {
  const before = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', "console.log((await import('./src/server/upgrade.ts')).VERSION)"], { cwd: old }).toString()) as number, dir = join(home, 'life')
  if (before >= VERSION) return ''
  const start = () => spawnSync(process.execPath, ['--input-type=module', '-e', "const { mustBeReady, upgrade } = await import('./src/server/upgrade.ts'), { keepBefore } = await import('./src/server/revisions.ts'); try { upgrade(process.env.DATA_DIR, keepBefore); mustBeReady(process.env.DATA_DIR) } catch (e) { console.log(e.message); process.exit(1) }"], { cwd: old, env: { ...process.env, DATA_DIR: dir }, encoding: 'utf8' })
  const all = () => JSON.stringify(readdirSync(dir).sort().filter(f => /\.jsonl?$/.test(f)).map(f => [f, readFileSync(join(dir, f), 'utf8')])), must = (ok: boolean, why: string) => { if (!ok) throw new Error(`The way back: ${why}`) }
  cpSync(join(root, 'test', 'saves', `v${before}`), dir, { recursive: true })
  const was = all(); upgrade(dir, keepBefore)
  const now = all(), no = start()
  must(now !== was && no.status === 1 && no.stdout.includes(`version ${VERSION}`), `the old program does not refuse version ${VERSION}: ${no.stdout}${no.stderr}`); must(all() === now, 'the old program changed a life that it refused')
  const copy = list(dir).filter(e => e.why === 'before-upgrade').at(-1)!.name, back = spawnSync(process.execPath, [join(old, 'tools', 'revisions.ts'), 'restore', copy], { env: { ...process.env, DATA_DIR: dir }, encoding: 'utf8' })
  must(back.status === 0, `${back.stdout}${back.stderr}`); must(all() === was, 'not all of him came back'); must(start().status === 0, 'the old program does not start with the copy')
  return no.stdout.trim().replaceAll(dir, 'DIR')
}

if (import.meta.main) {
  const [way = 'ref=public/main', to] = process.argv.slice(2)
  if (way === 'tape' && to) {
    const out: Record<string, Tape> = {}
    for (const [i, name] of LIVES.entries()) out[name] = await tape(name, i + 1)
    writeFileSync(to, JSON.stringify(out))
  } else {
    const ref = /^ref=([\w./-]+)$/.exec(way)?.[1]
    if (!ref || ref.startsWith('-')) { console.error('Use: node tools/golden.ts [ref=public/main]'); process.exit(1) }
    const dir = mkdtempSync(join(tmpdir(), 'golden-old-')), git = (...a: string[]) => execFileSync('git', a, { cwd: root, maxBuffer: 1e9 })
    try {
      // The commit of a branch that was merged as one is in no branch any more. GitHub still gives it by its full name.
      if (/^[0-9a-f]{40}$/.test(ref)) try { git('cat-file', '-e', `${ref}^{commit}`) } catch { git('fetch', '-q', '--depth', '1', 'origin', ref) }
      const commit = git('rev-parse', `${ref}^{commit}`).toString().trim()
      execFileSync('tar', ['-x', '-C', dir], { input: git('archive', commit, 'src', 'tools', 'package.json', 'tsconfig.json') })
      symlinkSync(realpathSync(join(root, 'node_modules')), join(dir, 'node_modules'))
      mkdirSync(join(dir, 'tools'), { recursive: true })
      for (const f of ['golden.ts', 'minds.ts', 'virtual.ts']) copyFileSync(join(import.meta.dirname, f), join(dir, 'tools', f)) // the same hands for both
      writeFileSync(join(dir, 'tools', 'measure.ts'), 'export const stepsOf = () => []\n') // only a replay needs it
      if (!existsSync(join(dir, 'src', 'shared', 'raws.ts'))) writeFileSync(join(dir, 'src', 'shared', 'raws.ts'), 'export const knownRaws = () => []\n') // the hands ask for raw kinds, and the old land has none
      for (const f of ['need.ts', 'ties.ts']) if (!existsSync(join(dir, 'src', 'shared', f))) copyFileSync(join(root, 'src', 'shared', f), join(dir, 'src', 'shared', f)) // the hands know lines by these words, and the old program itself never reads them
      const file = join(dir, 'out.json')
      execFileSync(process.execPath, [join(dir, 'tools', 'golden.ts'), 'tape', file], { stdio: 'inherit', env: { ...process.env, ANTHROPIC_API_KEY: '', GROW: '' } })
      const refuses = wayBack(dir, join(dir, 'back'))
      const all = JSON.parse(readFileSync(file, 'utf8')) as Record<string, Tape>
      writeFileSync(GOLDEN, `${JSON.stringify({ commit, version: VERSION, refuses, lives: Object.fromEntries(Object.entries(all).map(([k, v]) => [k, { requests: v.requests.join(' '), files: v.files }])) }, null, 1)}\n`)
      for (const [k, v] of Object.entries(all)) console.log(`${k}: ${v.requests.length} requests, ${Object.keys(v.files).length} files, from ${commit.slice(0, 7)}`)
      console.log(refuses ? `The old program refuses version ${VERSION}, and the copy from before the change brings all of him back: ${refuses}` : 'Both know the same form of his files.')
    } finally { rmSync(dir, { recursive: true, force: true }) }
  }
}
