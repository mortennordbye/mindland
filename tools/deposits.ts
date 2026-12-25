/**
 * Pictures of raw nature in the land, in the real page: node tools/deposits.ts [out=folder] [only=sand,salt] [size=800x500]. Build first: npm run build
 * It takes the real page of a made-up life in a hidden Chrome and says to it that raw kinds lie in its land. The files of the page stay as they are.
 * deposits.jpg: six places, from near and from a walk away. deposits-more.jpg: the others. deposits-map.png: where all of it lies within 400 m of the start of world 33.
 * close=0.5: only one sheet, deposits-close.jpg, with every kind from so many metres. port=8985: the port of the page.
 * washed=3: only what streams carried down from the slopes: the first 3 spots of each colour that show well, each from near, from some metres, and after he took them. A picture for each.
 * only=map: only the map. nth=1: the second best place for a picture. hour=10: the time of the day. It prints how many draw calls each view costs more.
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Page } from 'playwright-core'
import { depositsNear, RAWS, type Deposit, type RawName } from '../src/shared/deposits.ts'
import { homeland, openLand, terrain, WATER } from '../src/shared/terrain.ts'
import { washesNear } from '../src/shared/washed.ts'
import { realPage } from './bench.ts'

const root = join(import.meta.dirname, '..'), SIX: RawName[] = ['sand', 'salt', 'chalk', 'red ochre', 'malachite', 'bitumen']
/** The page with raw kinds in its land, and with a camera for this tool. It throws when the page is no longer built as they expect. */
async function wired(): Promise<string> {
  const { build } = await import('esbuild'), read = (p: string) => readFileSync(p, 'utf8')
  const swap = (text: string, a: string, b: string) => { if (text.split(a).length !== 2) throw new Error(`The page has no place for this any more: ${a}`); return text.replace(a, () => b) }
  const o = await build({ entryPoints: [join(root, 'src/web/main.ts')], bundle: true, minify: true, format: 'esm', write: false, plugins: [{ name: 'deposits', setup(b) {
    b.onLoad({ filter: /src\/web\/scene\.ts$/ }, ({ path }) => { // this made-up life has no flag, and its page shows them all the same
      const t = swap(read(path), '(this.#garden.deposits.root.visible = !!s.dug)', '(this.#garden.deposits.root.visible = true)')
      return { contents: swap(t, 'this.#garden.deposits.update(s.dug!,', 'this.#garden.deposits.update(s.dug ?? (window as unknown as { gone?: {} }).gone ?? {},'), loader: 'ts' }
    })
    b.onLoad({ filter: /src\/web\/view\.ts$/ }, ({ path }) => ({ contents: `import { rainAt as rain_, yearAt as year_, moonLight as moon_ } from '../shared/seasons.ts'\n` + `import { hourOf as hour_ } from '../shared/clock.ts'\n` + swap(read(path), '  const atNow = ', `  Object.assign(window, { when: (what: string) => { // the next time with this weather
    const s = view!.state, from = Date.now()
    for (let t = from; t < from + 200 * 86400000; t += 600000) { const h = hour_(t), rain = rain_(t, s), y = year_(t, s); if (what === 'snow' ? y.snow > 0.95 && h > 11 && h < 12 : what === 'rain' ? rain > 0.6 && y.warm > 0 && h > 10 && h < 15 : h < 1 && moon_(t, s) > 0.7 && rain === 0 && y.warm > 3) return t }
    throw new Error('no such time: ' + what)
  }, shot: async (from: number[], to: number[], w: number, h: number, fov: number, at: number) => {
    covered = true
    const cam = new THREE.PerspectiveCamera(fov, w / h, 0.05, 900), v = view!, r = renderer
    await pieces.ready(from[0]!, from[2]!, 300)
    cam.layers.enable(NO_MIRROR); cam.position.set(from[0]!, from[1]!, from[2]!); cam.lookAt(to[0]!, to[1]!, to[2]!); cam.updateMatrixWorld()
    r.setPixelRatio(1); r.setSize(w, h, false)
    for (let i = 0; i < 4; i++) { land.update(v.state, at, 100, cam, true); r.shadowMap.needsUpdate = true; r.render(land.scene, cam) }
    const auto = r.info.autoReset; r.info.autoReset = false
    const count = () => { r.info.reset(); r.shadowMap.needsUpdate = true; r.render(land.scene, cam); return [r.info.render.calls, r.info.render.triangles] }
    const all = count(); garden.deposits.root.visible = false; const bare = count(); garden.deposits.root.visible = true; count(); r.info.autoReset = auto
    return { url: r.domElement.toDataURL('image/png'), calls: all[0]! - bare[0]!, triangles: all[1]! - bare[1]! }
  } })\n  const atNow = `), loader: 'ts' }))
  } }] })
  return o.outputFiles[0]!.text
}

/** Where the camera stands: on a side where no tree and no hill is between. */
function eye(d: Deposit, r: number, up: number): { at: [number, number, number]; bad: number } {
  const t = terrain(), [x, z] = d.at, y = t.ground(x, z) + 0.15, open = d.lie === 'scar' || d.lie === 'vein' || d.lie === 'seep' || d.lie === 'wash'
  let best: [number, number, number] = [x, y + up, z + r], least = Infinity
  for (let k = 0; k < 48; k++) for (const s of [1, 0.8, 1.15]) {
    const a = (k / 48) * 6.2832, px = x + Math.cos(a) * r * s, pz = z + Math.sin(a) * r * s, g = Math.max(t.ground(px, pz), WATER), py = Math.max(g + up, y + (open ? 0.3 : 0.12 * r))
    let bad = open ? 3 * (1 - (Math.cos(a) * d.down[0] + Math.sin(a) * d.down[1])) : 1.5 * Math.abs(Math.cos(a) * d.way[0] + Math.sin(a) * d.way[1])
    bad += Math.max(0, py - g - up) * 1.5 + 0.8 * Math.max(0, -Math.sin(a)) // the sun stands at -z: with it from the side the ground shows its form
    for (let q = 0.04; q < 1; q += 0.04) { const u = px + (x - px) * q, v = pz + (z - pz) * q, h = py + (y - py) * q; if (q < 0.93 && t.ground(u, v) > h - 0.12) bad += 12; for (const o of t.treesNear(u, v, 3.5)) if (Math.hypot(o.x - u, o.z - v) < 3.4) bad += 1.5; for (const o of t.rocksNear(u, v, 3)) if (Math.hypot(o.x - u, o.z - v) < o.r + 0.3) bad += 1; if (t.sourcesNear(u, v, r > 10 ? 2.6 : 1.2).some(o => o.what === 'berries')) bad += 6 }
    if (d.lie === 'bank' && r > 10) for (let q = 0.02; q < 0.85; q += 0.04) if (t.ground(px + (x - px) * q, pz + (z - pz) * q) > WATER) bad += q < 0.3 ? 1.2 : 0.5 // over the water no grass is between
    if (bad < least) { least = bad; best = [px, py, pz] }
  }
  return { at: best, bad: least + (open || d.what === 'gravel' ? 3 * (1 + d.down[1]) : 0) } // a slope that looks to the sun
}
const label: Record<RawName, string> = { sand: 'Sand, at the inner side of a bend', gravel: 'Gravel, where the water is shallow and fast', shell: 'Shells, at still water', salt: 'Salt, where water dried up', chalk: 'Chalk, in a slope', 'red ochre': 'Red ochre, in a slope', 'yellow ochre': 'Yellow ochre, in a slope', ash: 'Ash, where lightning burnt a tree', magnetite: 'Magnetite, in the rock of a hill', malachite: 'Malachite, in the rock of a hill', bitumen: 'Bitumen, it seeps out of the ground' }

const COLOURS: Record<RawName, string> = { sand: '#f0c84a', gravel: '#8d8d92', shell: '#ff9ec4', salt: '#ffffff', chalk: '#d9e7ff', 'red ochre': '#c8412b', 'yellow ochre': '#ee8f1d', ash: '#5b5b5b', magnetite: '#7a3fd0', malachite: '#00b978', bitumen: '#000000' }
/** The map of the start of world 33, as a page. */
function map(at: [number, number], R = 400): string {
  const t = terrain(), n = 400, land: Record<string, string> = { 'old forest': '#4f6b3a', 'pine slope': '#5f7350', 'stone hill': '#98948a', 'berry slope': '#7b8f4e', 'clay bank': '#a0805a', 'wild meadow': '#a9ac5e', garden: '#7fa055' }
  let dots = ''
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = at[0] + ((i + 0.5) / n - 0.5) * 2 * R, z = at[1] + ((j + 0.5) / n - 0.5) * 2 * R, h = t.ground(x, z); dots += h < WATER ? '#4f86a8,' : `${land[t.kindAt(x, z)]},` }
  const all = depositsNear(at, R * 1.42).filter(d => Math.abs(d.at[0] - at[0]) < R && Math.abs(d.at[1] - at[1]) < R), far = (d: Deposit) => Math.hypot(d.at[0] - at[0], d.at[1] - at[1]), S = 1000 / (2 * R)
  const px = (d: Deposit) => [(d.at[0] - at[0] + R) * S, (d.at[1] - at[1] + R) * S] as const
  const list = RAWS.map(r => { const m = all.filter(d => d.what === r && far(d) <= R).sort((a, b) => far(a) - far(b)), next = m[0] ?? depositsNear(at, 900).filter(d => d.what === r).sort((a, b) => far(a) - far(b))[0]; return `<tr><td><i style="background:${COLOURS[r]}"></i></td><td>${r}</td><td>${m.length}</td><td>${next ? `${Math.round(far(next))} m` : '-'}</td></tr>` }).join('')
  return `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#f4f1e8;font:15px system-ui;color:#222;width:1330px;height:1040px;position:relative}canvas,svg{position:absolute;left:20px;top:20px;width:1000px;height:1000px}aside{position:absolute;left:1045px;top:20px;width:270px}h1{font-size:19px;margin:0 0 6px}i{display:inline-block;width:14px;height:14px;border-radius:9px;border:1.5px solid #222}td,th{padding:4px 7px;text-align:left}td:nth-child(n+3){text-align:right}.k i{border-radius:2px;border:0}</style>
<canvas width="${n}" height="${n}"></canvas><svg viewBox="0 0 1000 1000">${[100, 200, 300, 400].map(r => `<circle cx="500" cy="500" r="${r * S}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-dasharray="5 6"/><text x="506" y="${496 - r * S + (r === 400 ? 18 : 0)}" fill="#fff" font-size="14">${r} m</text>`).join('')}${all.map(d => { const [x, y] = px(d); return `<circle cx="${x}" cy="${y}" r="7" fill="${COLOURS[d.what]}" stroke="${d.what === 'bitumen' || d.what === 'ash' ? '#fff' : '#222'}" stroke-width="1.8"/>` }).join('')}<path d="M500 486l13 12h-4v12h-18v-12h-4z" fill="#fff" stroke="#222" stroke-width="2"/></svg>
<aside><h1>World 33: raw nature</h1><p>The house is where his life began. At midday the sun stands at the top.</p><table><tr><th></th><th>kind</th><th>in 400 m</th><th>nearest</th></tr>${list}</table><p class="k">${Object.entries({ ...land, water: '#4f86a8' }).map(([k, c]) => `<i style="background:${c}"></i> ${k}<br>`).join('')}</p></aside>
<script>const c=document.querySelector('canvas').getContext('2d'),d='${dots}'.split(',');for(let k=0;k<${n * n};k++){c.fillStyle=d[k];c.fillRect(k%${n},Math.floor(k/${n}),1,1)}</script>`
}

const said = Object.fromEntries(process.argv.slice(2).map(a => a.split('=') as [string, string])), out = said.out ?? mkdtempSync(join(tmpdir(), 'mindland-deposits-')), [W, H] = (said.size ?? '800x500').split('x').map(Number) as [number, number]
mkdirSync(out, { recursive: true })
process.env.SEED = '33'
const home = homeland(33); openLand({ ...home, clear: [] })
const { chromium } = await import('playwright-core'), browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' }) })
const flat = async (html: string, file: string, w: number, h: number) => { const p = await browser.newPage({ viewport: { width: w, height: h } }); await p.setContent(html); await p.waitForTimeout(300); await p.screenshot({ path: file, ...(file.endsWith('.jpg') && { type: 'jpeg' as const, quality: 88 }) }); await p.close() }
try {
  if (!said.only && !said.close && !said.washed) await flat(map(home.at), join(out, 'deposits-map.png'), 1330, 1040)
  if (said.only !== 'map') {
    const world = await realPage({ port: Number(said.port ?? 8985), host: '127.0.0.1', got: () => {} })
    try {
      const page: Page = await browser.newPage({ viewport: { width: W, height: H } }), script = await wired(), wrong: string[] = []
      page.on('pageerror', e => wrong.push(e.message)); page.on('console', m => { if (m.type() === 'error' && /THREE|shader|WebGL/i.test(m.text())) wrong.push(m.text()) })
      await page.route(u => u.pathname === '/main.js', r => r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: script }))
      await page.goto(`http://127.0.0.1:${world.port}/`)
      await page.waitForFunction(() => document.body.classList.contains('here'), undefined, { timeout: 90_000 })
      const near = depositsNear(home.at, 700).sort((a, b) => Math.hypot(a.at[0] - home.at[0], a.at[1] - home.at[1]) - Math.hypot(b.at[0] - home.at[0], b.at[1] - home.at[1])), noon = new Date(); noon.setHours(Number(said.hour ?? 10), 0, 0, 0)
      const take = async (d: Deposit, r: number, up: number, fov: number, when = noon.getTime()) => {
        const y = terrain().ground(...d.at), got = await page.evaluate(a => (window as unknown as { shot(...a: unknown[]): Promise<{ url: string; calls: number; triangles: number }> }).shot(...a), [eye(d, r, up).at, [d.at[0], y + (r > 10 ? 0.8 : 0.05), d.at[1]], W, H, fov, when] as const)
        if (wrong.length) throw new Error(wrong.slice(0, 2).join('\n').slice(0, 2500))
        console.log(`${d.what} ${d.id} at ${d.at.map(Math.round).join()} ${d.area}, from ${r} m: ${got.calls} calls and ${got.triangles} triangles more`)
        return got.url
      }
      const nth = Number(said.nth ?? 0)
      if (said.washed) for (const what of ['red ochre', 'chalk', 'yellow ochre'] as const) for (const d of washesNear(home.at, 300).filter(d => d.what === what).sort((a, b) => eye(a, 5, 1.6).bad - eye(b, 5, 1.6).bad).slice(nth, nth + Number(said.washed))) {
        const save = async (name: string, r: number, up: number, fov: number) => writeFileSync(join(out, `washed-${what.replace(' ', '-')}-${d.id.replace(/[^\w-]/g, '_')}-${name}.png`), Buffer.from((await take(d, r, up, fov)).split(',')[1]!, 'base64'))
        await save('near', 1.3, 0.9, 48); await save('steps', 5, 1.6, 48)
        await page.evaluate(id => { Object.assign(window, { gone: { [id]: { at: Date.now() + 1e10, left: 0 } } }) }, d.id); await save('gone', 1.3, 0.9, 48); await page.evaluate(() => { Object.assign(window, { gone: {} }) })
      }
      if (said.close) {
        const cells: string[] = []
        for (const what of RAWS) {
          if (said.only && !said.only.split(',').includes(what)) continue
          const d = near.filter(d => d.what === what).slice(0, 14).sort((a, b) => eye(a, 5.2, 1.5).bad - eye(b, 5.2, 1.5).bad)[nth]
          if (d) cells.push(`<div><img src="${await take(d, Number(said.close) * 0.8, Number(said.close) * 0.6, 48)}"><p>${label[what]}</p></div>`)
        }
        await flat(`<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#f4f1e8;font:600 19px system-ui;color:#222;display:grid;grid-template-columns:repeat(3,${W}px);gap:10px;padding:10px}p{margin:4px 0 0}img{display:block}</style>${cells.join('')}`, join(out, 'deposits-close.jpg'), 3 * W + 40, Math.ceil(cells.length / 3) * (H + 40) + 20)
      }
      if (!said.close && !said.washed) for (const [name, kinds] of [['deposits', SIX], ['deposits-more', RAWS.filter(r => !SIX.includes(r))]] as [string, RawName[]][]) {
        const rows: string[] = []
        for (const what of kinds) {
          if (said.only && !said.only.split(',').includes(what)) continue
          const d = near.filter(d => d.what === what).slice(0, 14).map(d => ({ d, bad: eye(d, 5.2, 1.5).bad + eye(d, 26, 2).bad })).sort((a, b) => a.bad - b.bad)[nth]?.d
          if (!d) { console.log(`no ${what}`); continue }
          rows.push(`<tr><th>${label[what]}</th><td><img src="${await take(d, d.lie === 'vein' ? 4.2 : 5.2, 1.5, 48)}"></td><td><img src="${await take(d, 26, 2, 40)}"></td></tr>`)
        }
        if (rows.length) await flat(`<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#f4f1e8;font:600 19px system-ui;color:#222}table{border-spacing:10px}th{width:150px;text-align:left;vertical-align:middle}img{display:block;width:${W}px;height:${H}px}</style><table><tr><th></th><th>From near</th><th>From a walk away</th></tr>${rows.join('')}</table>`, join(out, `${name}${said.only ? '-some' : ''}.jpg`), 2 * W + 200, rows.length * (H + 10) + 50)
      }
      if (!said.close && !said.washed && (!said.only || said.only === 'weather')) {
        const rows: string[] = [], best = (what: RawName) => near.filter(d => d.what === what).slice(0, 9).sort((a, b) => eye(a, 5.2, 1.5).bad - eye(b, 5.2, 1.5).bad)[0]!
        for (const [name, when] of [['Snow, at midday', 'snow'], ['Rain', 'rain'], ['Night, with a moon', 'night']] as const) {
          const t = await page.evaluate(w => (window as unknown as { when(w: string): number }).when(w), when), cells: string[] = []
          for (const what of ['red ochre', 'gravel', 'bitumen'] as const) cells.push(`<td><img src="${await take(best(what), 5.2, 1.5, 48, t)}"></td>`)
          rows.push(`<tr><th>${name}</th>${cells.join('')}</tr>`)
        }
        await flat(`<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#f4f1e8;font:600 19px system-ui;color:#222}table{border-spacing:10px}th{width:150px;text-align:left}img{display:block;width:640px}</style><table><tr><th></th><th>Red ochre</th><th>Gravel</th><th>Bitumen</th></tr>${rows.join('')}</table>`, join(out, 'deposits-weather.jpg'), 2120, 1290)
      }
    } finally { await world.close() }
  }
  console.log(`The pictures are in ${out}`)
} finally { await browser.close() }
