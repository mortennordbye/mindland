/**
 * What comes, goes or gets another form in the picture while the camera moves: node tools/pop-look.ts [life=<folder>] [view=<file>] [phone=on] [only=wood,meadow,flight] [out=<file.json>]
 * node tools/pop-look.ts strip=<file.jpg> [at=x,z,height] [far=24,...]   One tree from these distances, side by side.
 * node tools/pop-look.ts shot=<folder> only=wood step=120   The picture of one step, for a look at what jumped there.
 * Each step is drawn two times from the same place, first as it was chosen for the step before and then as it is chosen now. A dot that is not the same changed without a reason. The numbers are thousandths of the picture.
 * life: a folder with a life. It is copied, and only read. Without one a life is made up. Build first, for the models. It opens a hidden Chrome on port 8988.
 */
import { spawn, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { until } from '../src/shared/clock.ts'
import { GROWS } from '../src/shared/grow.ts'
import { mist, rainAt, snowfall, yearAt } from '../src/shared/seasons.ts'
import type { View } from '../src/shared/state.ts'
import type { Count, Kinds, Pop, Way } from '../src/web/pop-bench.ts'

const root = join(import.meta.dirname, '..'), PORT = 8988, WORLD = 8990, DAYS = 24 * 3600_000
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp' }
const KINDS: Kinds[] = ['all', 'ground', 'trees', 'bushes', 'plants', 'rocks', 'lies', 'his']

export async function bundle(): Promise<string> {
  const { build } = await import('esbuild')
  const o = await build({ stdin: { contents: "import { work } from './src/web/worker.ts'\nif (typeof document === 'undefined') work(); else await import('./src/web/pop-bench.ts')", resolveDir: root, loader: 'ts' }, bundle: true, minify: true, format: 'esm', write: false })
  return o.outputFiles[0]!.text
}
/** The first news of the world of this life, as the window gets them. The world runs only for this one message, without a mind. */
async function news(life: string): Promise<View> {
  const { ANTHROPIC_API_KEY, ...env } = process.env, w = spawn(process.execPath, [join(root, 'src/server/index.ts')], { env: { ...env, MIND: 'off', DATA_DIR: life, PORT: `${WORLD}`, ADMIN_PORT: `${WORLD + 1}`, HOST: '127.0.0.1', GROW: GROWS.filter(g => g !== 'judge' && g !== 'other').join() }, stdio: ['ignore', 'ignore', 'pipe'] })
  let wrong = ''; w.stderr.on('data', d => { wrong += d })
  try {
    for (let i = 0; i < 100; i++) {
      const r = await fetch(`http://127.0.0.1:${WORLD}/news?kinds`).catch(() => null)
      if (!r?.ok) { if (w.exitCode !== null) break; await new Promise(ok => setTimeout(ok, 200)); continue }
      let text = ''; for await (const part of r.body!.pipeThrough(new TextDecoderStream())) { text += part; const line = /^data: (.*)\n\n/m.exec(text); if (line) return JSON.parse(line[1]!) as View }
    }
    throw new Error(`The world did not start: ${wrong.slice(0, 800)}`)
  } finally { w.kill() }
}
/** The next hour of the day with no rain, snow or mist, at which all leaves are on the trees. */
const when = (v: View, hour: number) => { for (let t = v.now + until(hour, v.now), k = 0; k < 200; k++, t += DAYS) { const s = v.state, y = yearAt(t, s); if (y.snow === 0 && y.leaves === 1 && y.fall < 0.05 && rainAt(t, s) === 0 && snowfall(t, s) === 0 && mist(t, s) < 0.05) return t } return v.now }

async function run() {
  const said = Object.fromEntries(process.argv.slice(2).map(a => a.split('=') as [string, string])), dist = join(root, 'dist'), phone = !!said.phone
  if (!existsSync(join(dist, 'garden.bin'))) throw new Error('Build first: npm run build')
  const temp = mkdtempSync(join(tmpdir(), 'mindland-pop-')), life = join(temp, 'life')
  let v: View
  if (said.view && existsSync(said.view)) v = JSON.parse(readFileSync(said.view, 'utf8')) as View
  else {
    if (said.life) cpSync(said.life, life, { recursive: true })
    else { const { ANTHROPIC_API_KEY, MIND, ...env } = process.env; if (spawnSync(process.execPath, [join(root, 'tools/made-life.ts'), life, '3'], { env: { ...env, SEED: '420' }, stdio: 'ignore' }).status) throw new Error('The made-up life could not be made') }
    v = await news(life)
    if (said.view) writeFileSync(said.view, JSON.stringify(v))
  }
  const { x, z } = v.state, W = phone ? 300 : 640, H = phone ? 660 : 400
  // The wood and the meadow of the land of the owner lie here, seen from his home. In another land the ways go out from where he is.
  const ways: Way[] = said.ways ? JSON.parse(readFileSync(said.ways, 'utf8')) as Way[] : [
    { name: 'wood', from: [x + 6, 1.7, z - 2], to: [x + 26, 1.7, z + 8], look: 0, step: 0.05, steps: 360, him: true },
    { name: 'meadow', from: [x - 6, 1.7, z - 4], to: [x - 22, 1.7, z - 14], look: -0.05, step: 0.05, steps: 300, him: true },
    { name: 'flight', from: [x - 20, 5, z - 26], to: [x + 40, 9, z + 14], look: -0.12, step: 0.1, steps: 420 },
  ]
  const page = '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#1b1a17}canvas{display:block}#loading,progress{display:none}</style><canvas></canvas><p id="loading"><span></span></p><progress id="far" max="100" value="0"></progress><script type="module" src="main.js"></script>', script = await bundle()
  const server = createServer((q, r) => {
    const path = decodeURIComponent((q.url ?? '/').split('?')[0]!), f = join(dist, path), give = (b: string | Buffer, type: string) => r.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Size': String(b.length) }).end(b)
    if (path === '/') give(page, 'text/html; charset=utf-8'); else if (path === '/main.js') give(script, 'text/javascript'); else if (f.startsWith(dist) && existsSync(f)) give(readFileSync(f), TYPES[extname(f)] ?? 'application/octet-stream'); else r.writeHead(404).end()
  })
  await new Promise<void>((ok, no) => server.once('error', no).listen(PORT, '127.0.0.1', () => ok()))
  const { chromium } = await import('playwright-core'), browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' })
  type Win = { openPop: (...a: unknown[]) => Promise<Pop>; pop: Pop }
  try {
    const p = await browser.newPage({ viewport: { width: W, height: H } }), wrong: string[] = []
    p.on('pageerror', e => wrong.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) wrong.push(m.text()) })
    const fine = () => { if (wrong.length) throw new Error(wrong.slice(0, 3).join('\n').slice(0, 3000)) }
    await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => 'openPop' in window)
    await p.evaluate(async ([v, now, phone, w, h]) => { const o = window as unknown as Win; o.pop = await o.openPop(v, now, phone, w, h) }, [v, when(v, Number(said.hour ?? 13)), phone, W, H] as const); fine()
    const only = said.only?.split(','), chosen = ways.filter(w => !only || only.includes(w.name)), save = (f: string, url: string) => writeFileSync(f, Buffer.from(url.split(',')[1]!, 'base64'))
    if (said.strip) {
      const [tx, tz, tall, side] = said.at!.split(',').map(Number) as [number, number, number, number]
      save(said.strip, await p.evaluate(([x, z, tall, side, far]) => (window as unknown as Win).pop.tree(x, z, tall, side, far), [tx, tz, tall, side ?? 0, said.far!.split(',').map(Number)] as const)); return fine()
    }
    if (said.trees) { const [tx, tz, r] = said.trees.split(',').map(Number) as [number, number, number]; return console.log(JSON.stringify(await p.evaluate(([x, z, r]) => (window as unknown as Win).pop.stands(x, z, r), [tx, tz, r] as const))) }
    if (said.shot) { mkdirSync(said.shot, { recursive: true }); for (const w of chosen) for (const i of said.step!.split(',').map(Number)) for (const k of [i - 1, i]) save(join(said.shot, `${w.name}-${k}.jpg`), await p.evaluate(([w, k]) => (window as unknown as Win).pop.shot(w, k, 6), [w, k] as const)); return fine() }
    const all: Record<string, unknown> = {}
    for (const w of chosen) {
      const n = await p.evaluate(w => (window as unknown as Win).pop.count(w), w), c: Record<Kinds, Count> = await p.evaluate(([w, k]) => (window as unknown as Win).pop.walk(w, k), [w, KINDS] as const); fine()
      all[w.name] = { ...n, ...c }
      console.log(`${w.name}: ${w.steps} steps of ${w.step * 100} cm, ${n.calls} calls (most ${n.most}), ${(n.triangles / 1e6).toFixed(2)} M triangles\n  ${'kind'.padEnd(8)}${['largest', 'at step', 'over 1', 'all steps'].map(t => t.padStart(11)).join('')}`)
      for (const k of KINDS) console.log(`  ${k.padEnd(8)}${[c[k].most.toFixed(2), c[k].at, c[k].jumps, c[k].sum.toFixed(1)].map(t => String(t).padStart(11)).join('')}`)
    }
    if (said.out) writeFileSync(said.out, JSON.stringify(all, null, 1))
  } finally { await browser.close(); server.close(); server.closeAllConnections(); rmSync(temp, { recursive: true, force: true }) }
}
if (import.meta.main) await run()
