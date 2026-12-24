/**
 * How fast many pieces of many kinds are drawn and saved: node tools/bench.ts [sec=6] [slow=4] [gpu=soft] [size=1280x800] [sharp=1] [show=picture.png]
 * It bundles src/web/bench.ts by itself and opens it in a hidden Chrome. slow: how many times slower the processor of the page is made. That does not slow the graphics chip,
 * so gpu=soft (all is drawn by the processor, without a chip) is the other end. show: only a picture of made-up kinds side by side. step: only the moment when a form becomes its simple body. level=phone: what a phone draws.
 * node tools/bench.ts page=on [sizes=412x915,1280x800] [pieces=0,5000] [slow=4] [sec=12]   The real page with its garden, water and animals, of a made-up life, without and with the pieces.
 * On a real phone in the same network: npm run build, then node tools/bench.ts phone=on, and open the address that it prints on the phone. The numbers come on the phone and in the terminal.
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import { networkInterfaces, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { put } from '../src/server/keep.ts'
import type { AreaFile } from '../src/shared/ground.ts'
import { AREA } from '../src/shared/ground.ts'
import type { Kind, MatterFile } from '../src/shared/matter.ts'
import { HUES, SHAPES } from '../src/shared/matter.ts'
import type { Bench, Real, Row } from '../src/web/bench.ts'

export const PASS = { fps: 30, calls: 60, save: 10 }
const chance = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }

/** Square metres of changed ground, as a made-up area file: heights in half of it, a laid kind in a quarter, a colour in some of it. A point is a quarter of a square metre. */
export function madeArea(i: number, j: number, metres: number): AreaFile {
  const r = chance(1 + (i + 50) * 100 + j + 50), a: AreaFile = { v: 1, i, j, high: {}, laid: {}, hue: {}, day: {} }, across = Math.round(AREA / 0.5), n = Math.min(across * across, metres * 4), side = Math.ceil(Math.sqrt(n)), from = Math.floor((across - side) / 2)
  for (let p = 0; p < n; p++) {
    const key = `${from + (p % side)},${from + Math.floor(p / side)}`
    a.high[key] = Math.round((r() * 3 - 1.5) * 100) / 100
    if (p % 4 === 0) a.laid[key] = `~${Math.floor(r() * 300).toString(36)}`
    if (p % 10 === 0) a.hue[key] = HUES[Math.floor(r() * HUES.length)]!
  }
  return a
}
/** A made-up table of kinds, each about as large as a kind may be: 600 bytes. */
export function madeKinds(n: number): MatterFile {
  const r = chance(9), few = () => Math.round(r() * 100) / 100
  const kinds = Array.from({ length: n }, (_, i): Kind => ({
    id: `~${i.toString(36)}`, is: `made up thing ${i}`, one: 'hard clear green lump with small spots', many: 'hard clear green lumps with small spots', kg: few() + 0.1, shape: SHAPES[i % SHAPES.length]!, hue: HUES[i % HUES.length]!, depth: i % 9, of: [`~${(i >> 1).toString(36)}`, `~${(i >> 2).toString(36)}`],
    hard: few(), brittle: few(), clear: few(), shine: few(), dye: few(), grain: few(), wet: few(), holdsHeat: few(), conducts: few(), springy: few(), rings: few(), dissolves: few(), bites: few(), salt: few(), sticky: few(), burns: few(), heavy: few(), stiff: few(), soft: few(), melts: 4, fires: 3, law: `j:${i}`, at: 1e9 + i * 1000, named: `his own name for it ${i}`,
  }))
  return { v: 1, next: n, kinds }
}
export type Disk = { what: string; kb: number; save: number; slowest: number; quick: number; read: number }
/** quick: the same without the wait until it is on the disk itself.
 * Milliseconds to save and to read, the middle of some times. Saved in the way of keep.ts: a whole new file, on the disk itself, then in place of the old one. */
export function disk(times = 15): Disk[] {
  const dir = mkdtempSync(join(tmpdir(), 'mindland-bench-')), out: Disk[] = []
  const time = (f: () => void) => { const b = performance.now(); f(); return performance.now() - b }, middle = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1]!
  const one = (what: string, file: string, data: unknown) => {
    const path = join(dir, file), saves = Array.from({ length: times }, () => time(() => put(path, JSON.stringify(data)))), reads = Array.from({ length: times }, () => time(() => { JSON.parse(readFileSync(path, 'utf8')) }))
    out.push({ what, kb: readFileSync(path).length / 1024, slowest: Math.max(...saves), save: middle(saves), quick: middle(Array.from({ length: times }, () => time(() => put(path, JSON.stringify(data), false)))), read: middle(reads) })
  }
  try {
    const areas = Array.from({ length: 40 }, (_, n) => madeArea(n % 8, Math.floor(n / 8), 400)), names = areas.map(a => join(dir, `area.${a.i}_${a.j}.json`))
    const save = time(() => areas.forEach((a, n) => put(names[n]!, JSON.stringify(a)))), read = time(() => names.forEach(f => { JSON.parse(readFileSync(f, 'utf8')) }))
    const quick = time(() => areas.forEach((a, n) => put(names[n]!, JSON.stringify(a), false)))
    out.push({ what: '40 areas, all of them', kb: names.reduce((s, f) => s + readFileSync(f).length, 0) / 1024, save, slowest: save, quick, read })
    one('1 area, 400 square metres changed', 'area.0_0.json', areas[0])
    one('1 area, 4000 square metres changed', 'area.0_1.json', madeArea(0, 1, 4000))
    one('1 area, changed everywhere', 'area.0_2.json', madeArea(0, 2, 1e9))
    one('300 kinds', 'matter.json', madeKinds(300))
    one('5000 kinds', 'matter5000.json', madeKinds(5000))
  } finally { rmSync(dir, { recursive: true, force: true }) }
  return out
}

export type Options = { sec?: number; slow?: number; soft?: boolean; w?: number; h?: number; sharp?: number; show?: string; zoom?: [number, number]; phone?: boolean; step?: string; rows?: { n: number; kinds: number; close?: boolean }[] }
export const ROWS = [{ n: 0, kinds: 1 }, { n: 500, kinds: 300 }, { n: 2000, kinds: 300 }, { n: 5000, kinds: 300 }, { n: 5000, kinds: 300, close: true }]
export async function drawn(o: Options): Promise<{ gpu: string; rows: Row[] }> {
  const { build } = await import('esbuild'), { chromium } = await import('playwright-core')
  const dir = mkdtempSync(join(tmpdir(), 'mindland-bench-')), w = o.w ?? 1280, h = o.h ?? 800
  const browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' }), args: o.soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [] }).catch(e => { rmSync(dir, { recursive: true, force: true }); throw e })
  try {
    await build({ entryPoints: [join(import.meta.dirname, '../src/web/bench.ts')], bundle: true, minify: true, format: 'iife', outfile: join(dir, 'bench.js') })
    writeFileSync(join(dir, 'index.html'), '<!doctype html><meta charset="utf-8"><style>body{margin:0;overflow:hidden}canvas{display:block}</style><body></body><script src="bench.js"></script>')
    const page = await browser.newPage({ viewport: { width: w, height: h } }), wrong: string[] = []
    page.on('pageerror', e => wrong.push(e.message)); page.on('console', m => { if (m.type() === 'error') wrong.push(m.text()) })
    await page.goto(pathToFileURL(join(dir, 'index.html')).href)
    const gpu = await page.evaluate(() => (window as unknown as { bench: Bench }).bench.gpu()), rows: Row[] = []
    if (o.step) {
      const d = await page.evaluate(([h, p]) => (window as unknown as { bench: Bench }).bench.step(h, p, p ? 2 : 3), [h, !!o.phone] as const)
      console.log(`${h} high${o.phone ? ', phone' : ''}: the form ends ${d.metres.toFixed(0)} m away. Between just before and just after, a dot changes by ${d.mean.toFixed(1)} of 255 in the middle and ${d.most} at most; ${d.changed} colour values change by more than 25`)
      writeFileSync(o.step, Buffer.from(await page.evaluate(() => document.querySelector('canvas')!.toDataURL().split(',')[1]!), 'base64'))
    } else if (o.show) {
      await page.evaluate(([w, h, s, z]) => (window as unknown as { bench: Bench }).bench.show(w, h, s, 6, z), [w, h, o.sharp ?? 1, o.zoom] as const)
      mkdirSync(dirname(o.show), { recursive: true }); await page.screenshot({ path: o.show })
    } else {
      await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: o.slow ?? 4 })
      for (const r of o.rows ?? ROWS) rows.push(await page.evaluate(q => (window as unknown as { bench: Bench }).bench.run(q), { ...r, w, h, phone: !!o.phone, sharp: o.sharp ?? 1, sec: o.sec ?? 6 }))
    }
    if (wrong.length) throw new Error(wrong.slice(0, 3).join('\n').slice(0, 1500)) // a shader that does not compile draws nothing, very fast
    return { gpu, rows }
  } finally { await browser.close(); rmSync(dir, { recursive: true, force: true }) }
}

const root = join(import.meta.dirname, '..')
/** The script of the real page, with one more thing in it that adds the pieces and measures. The files of the page stay as they are. It throws when the page is no longer built as it expects. */
export async function hooked(): Promise<string> {
  const { build } = await import('esbuild')
  const put = (text: string, at: string, more: string) => { if (text.split(at).length !== 2) throw new Error(`view.ts has no place for the bench any more: ${at}`); return text.replace(at, () => at + more) }
  const o = await build({
    entryPoints: [join(root, 'src/web/main.ts')], bundle: true, minify: true, format: 'esm', write: false,
    plugins: [{ name: 'bench', setup(b) {
      b.onLoad({ filter: /src\/web\/view\.ts$/ }, ({ path }) => {
        let text = put(readFileSync(path, 'utf8'), 'const land = new Scene(renderer, raccoon, garden, quality)', '\nconst forBench: Page = { renderer, scene: land.scene, phone, high: height, layer: NO_MIRROR }; if (params.has("bench")) void inPage(forBench)')
        text = put(text, 'const orbit = new OrbitControls(camera, renderer.domElement)', ', forOrbit = (forBench.orbit = orbit)')
        return { contents: `import { inPage, type Page } from './bench.ts'\n${text}`, loader: 'ts' }
      })
    } }],
  })
  return o.outputFiles[0]!.text
}
/**
 * The real page of a made-up life. A small server stands before the real one: it gives out the script with the bench in it, takes the numbers, and hands all other questions on. It never touches the real life.
 * got: each time numbers come.
 */
export async function realPage(o: { port: number; host: string; got: (r: Real) => void }): Promise<{ port: number; close(): Promise<void> }> {
  if (!existsSync(join(root, 'dist/index.html'))) throw new Error('Build first: npm run build')
  const script = await hooked(), temp = mkdtempSync(join(tmpdir(), 'mindland-bench-')), dir = join(temp, 'life')
  const { ANTHROPIC_API_KEY, MIND, BACKUP_DIR, METRICS_PORT, WINDOW_HOSTS, ADMIN_IN_WINDOW, GROW, SEED = '420', ...others } = process.env, env = { ...others, SEED } // no mind, and nothing of the real world
  const clean = () => rmSync(temp, { recursive: true, force: true })
  if (spawnSync(process.execPath, [join(root, 'tools/made-life.ts'), dir, '4'], { env, stdio: 'ignore' }).status) { clean(); throw new Error('The made-up life could not be made') }
  const free = createServer().listen(0, '127.0.0.1'); await new Promise(r => free.once('listening', r))
  const inner = (free.address() as { port: number }).port; await new Promise(r => free.close(r))
  const world = spawn(process.execPath, [join(root, 'src/server/index.ts')], { env: { ...env, DATA_DIR: dir, PORT: String(inner), ADMIN_PORT: '0', HOST: '127.0.0.1' }, stdio: ['ignore', 'ignore', 'inherit'] })
  const front = createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0]
    if (path === '/main.js') return void res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' }).end(script)
    if (path === '/bench' && req.method === 'POST') {
      let text = ''; req.on('data', c => { text += c; if (text.length > 5000) req.destroy() })
      return void req.on('end', () => { try { o.got(JSON.parse(text) as Real); res.writeHead(204).end() } catch { res.writeHead(400).end() } })
    }
    if (req.method !== 'GET') return void res.writeHead(405).end()
    const on = request({ host: '127.0.0.1', port: inner, path: req.url, headers: { ...req.headers, host: `127.0.0.1:${inner}` } }, r => { res.writeHead(r.statusCode ?? 502, r.headers); r.pipe(res) })
    on.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end() }); res.on('close', () => on.destroy()); on.end()
  })
  const close = async () => { front.closeAllConnections(); front.close(); if (world.exitCode === null) { world.kill(); await new Promise(r => world.once('exit', r)) } clean() }
  try {
    for (let i = 0; ; i++) { // until the world is there
      if (await fetch(`http://127.0.0.1:${inner}/healthz`).then(r => r.ok, () => false)) break
      if (i > 100 || world.exitCode !== null) throw new Error('The made-up world did not start')
      await new Promise(r => setTimeout(r, 200))
    }
    await new Promise<void>((done, no) => front.once('error', no).listen(o.port, o.host, () => done()))
  } catch (e) { await close(); throw e }
  return { port: (front.address() as { port: number }).port, close }
}
const tell = (r: Real) => console.log(`${`${r.width}x${r.high}`.padEnd(10)}${String(r.pieces).padStart(6)} pieces ${String(r.near).padStart(5)} with form ${r.fps.toFixed(1).padStart(6)} pictures/s, 99 of 100 under ${r.slow.toFixed(0)} ms; script of a picture ${r.draw.toFixed(1)} ms, whole ${r.whole.toFixed(1)} ms; calls ${r.calls.toFixed(0)}, most ${r.most}; triangles ${r.triangles}; ${r.sharp.toFixed(2)} dots; ${r.gpu}`)
/** The real page in a hidden Chrome, each measurement in a page of its own. */
async function real(sizes: [number, number][], pieces: number[], sec: number, slow: number, soft: boolean, picture?: string) {
  const { chromium } = await import('playwright-core')
  let take: (r: Real) => void = () => {}
  const w = await realPage({ port: 0, host: '127.0.0.1', got: r => take(r) })
  try {
    const browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' }), args: soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [] })
    try {
      for (const [width, height] of sizes) for (const n of pieces) {
        const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: width < 600 ? 2.6 : 1 }), wrong: string[] = []
        page.on('pageerror', e => wrong.push(e.message)); page.on('console', m => { if (m.type() === 'error' && /THREE|shader|WebGL/i.test(m.text())) wrong.push(m.text()) })
        await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: slow })
        const got = new Promise<Real>((done, no) => { take = done; setTimeout(() => no(new Error(`No numbers came. ${wrong.join(' ')}`)), 150_000 + sec * 1000).unref() })
        await page.goto(`http://127.0.0.1:${w.port}/?hour=12&bench=${n}&sec=${sec}`)
        tell(await got)
        if (wrong.length) throw new Error(wrong.slice(0, 3).join('\n').slice(0, 1500))
        if (picture) await page.screenshot({ path: picture.replace(/(\.png)?$/, `-${width}-${n}.png`) })
        await page.close()
      }
    } finally { await browser.close() }
  } finally { await w.close() }
}

if (import.meta.main && process.argv.includes('phone=on')) {
  const w = await realPage({ port: 8993, host: '0.0.0.0', got: tell }), at = Object.values(networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => `http://${a!.address}:${w.port}/?bench=0&next=5000`)
  console.log(`Open this on the phone, and keep the screen on for about a minute:\n${at.join('\n')}\nIt is a made-up life. Ctrl and C ends it.`)
  for (const s of ['SIGINT', 'SIGTERM'] as const) process.once(s, () => void w.close().then(() => process.exit(0)))
} else if (import.meta.main && process.argv.includes('page=on')) {
  const said = Object.fromEntries(process.argv.slice(2).map(a => a.split('=') as [string, string]))
  await real((said.sizes ?? '412x915,1280x800').split(',').map(s => s.split('x').map(Number) as [number, number]), (said.pieces ?? '0,5000').split(',').map(Number), Number(said.sec ?? 12), Number(said.slow ?? 4), said.gpu === 'soft', said.show)
} else if (import.meta.main) {
  const said = Object.fromEntries(process.argv.slice(2).map(a => a.split('=') as [string, string])), [w, h] = (said.size ?? '1280x800').split('x').map(Number), n = (v: number, d = 1) => v.toFixed(d)
  const o: Options = { sec: Number(said.sec ?? 6), slow: Number(said.slow ?? 4), soft: said.gpu === 'soft', w: w!, h: h!, sharp: Number(said.sharp ?? 1), phone: said.level === 'phone', ...(said.step ? { step: said.step } : {}), ...(said.show ? { show: said.show } : {}), ...(said.zoom ? { zoom: said.zoom.split(',').map(Number) as [number, number] } : {}) }
  const { gpu, rows } = await drawn(o)
  console.log(`Graphics: ${gpu}`)
  if (!o.show && !o.step) {
    console.log(`${w} by ${h} at ${o.sharp}, processor of the page ${o.slow} times slower. In ms: slow = 99 of 100 pictures came faster; script = work of the page; whole = one picture with the wait for the graphics chip; set, look = the slowest one; first = from nothing to the first picture.`)
    const head = ['pieces', 'by itself', 'pictures/s', 'slow', 'script', 'whole', 'calls', 'most calls', 'bound', 'triangles', 'set', 'look', 'first'], line = (a: (string | number)[]) => a.map(v => String(v).padStart(11)).join('')
    console.log(line(head))
    rows.forEach((r, i) => console.log(line([r.pieces, r.near, n(r.fps), n(r.slow), n(r.script), n(r.whole), n(r.calls), r.most, r.bound, r.triangles, n(r.set), n(r.look), n(r.first)]) + (ROWS[i]!.close ? '   all within 60 m' : '')))
    console.log('\nOn the disk, ms (the middle of 15, and the slowest)')
    const d = disk()
    for (const r of d) console.log(`${r.what.padEnd(38)}${`${n(r.kb, 0)} kB`.padStart(10)}   save ${n(r.save).padStart(6)}  slowest ${n(r.slowest).padStart(6)}   without the wait for the disk ${n(r.quick).padStart(5)}   read ${n(r.read).padStart(6)}`)
    const full = rows.filter(r => r.pieces >= 5000), save = d[1]!.save + d[4]!.save, all = d[1]!.save + d[5]!.save, ok = (b: boolean) => (b ? 'holds' : 'DOES NOT HOLD')
    console.log(`\nBet C with 5000 pieces: ${PASS.fps} pictures a second or more ${ok(full.every(r => r.fps >= PASS.fps))}; at most ${PASS.calls} draw calls ${ok(full.every(r => r.most <= PASS.calls))}; one area and 300 kinds in under ${PASS.save} ms ${ok(save < PASS.save)} (${n(save)}); one area and 5000 kinds ${ok(all < PASS.save)} (${n(all)})`)
  }
}
