/**
 * node tools/build_field.ts <folder with farm_soil_d.webp and farm_soil_n.webp, 512 wide>   Makes assets/garden/field_d.webp and field_n.webp: one picture with all leaves of the field, and field_soil_*.webp: its earth
 * The leaves are painted here. Farm Soil is from Poly Haven (CC0). It needs Chrome, only to draw and to write the pictures. Where each leaf is in the picture: LEAF in src/web/crops.ts.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const from = process.argv[2], garden = join(import.meta.dirname, '../assets/garden'), read = (p: string) => `data:image/webp;base64,${readFileSync(p).toString('base64')}`
if (!from) throw new Error('Say the folder with the pictures of the earth')
const b = await chromium.launch({ channel: 'chrome' }), page = await b.newPage()
const out = await page.evaluate(async src => {
  const S = 2, W = 1024 * S, T = 1408 * S, mix = (a: number, c: number, k: number) => a + (c - a) * k, clamp = (v: number, a = 0, c = 1) => Math.min(c, Math.max(a, v)), smooth = (v: number, a: number, c: number) => { const t = clamp((v - a) / (c - a)); return t * t * (3 - 2 * t) }
  const h2 = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s) }
  const noise = (x: number, z: number) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), c = v * v * (3 - 2 * v); return mix(mix(h2(i, j), h2(i + 1, j), a), mix(h2(i, j + 1), h2(i + 1, j + 1), a), c) }
  const fbm = (x: number, z: number) => 0.55 * noise(x, z) + 0.3 * noise(x * 2.1 + 5, z * 2.1) + 0.15 * noise(x * 4.3, z * 4.3 + 9)
  let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }, rr = (a: number, c: number) => mix(a, c, rnd())
  const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true })! }
  const D = canvas(W, T), H = canvas(W, T) // the colour, and the height
  H.fillStyle = '#808080'; H.fillRect(0, 0, W, T)
  /** By a sum for each dot. f: colour, height. */
  const paint = (x: number, y: number, w: number, h: number, f: (u: number, v: number) => [number, number, number, number]) => { w *= S; h *= S; const p = D.createImageData(w, h), q = H.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const [r, g, bl, k] = f((i + 0.5) / w, (j + 0.5) / h), o = (j * w + i) * 4; p.data.set([r * 255, g * 255, bl * 255, 255], o); q.data.set([k * 255, k * 255, k * 255, 255], o) } D.putImageData(p, x * S, y * S); H.putImageData(q, x * S, y * S) }
  /** u across the leaf, v from its stem to its tip. */
  const veins = (many: number, rise: number, wide: number) => (u: number, v: number): [number, number, number, number] => {
    const d = Math.abs(u - 0.5) * 2, mid = 1 - smooth(d, wide * (1.15 - v) * 0.4, wide * (1.15 - v)), s = v * many - d * rise * (1 - 0.25 * d) + (u > 0.5 ? 0.42 : 0) + 0.12 * noise(u * 9, v * 9), f = Math.abs(s - Math.round(s)), t = (0.055 + 0.09 * wide * 3) * (1.1 - 0.75 * d), side = (1 - smooth(f, t * 0.3, t)) * (1 - smooth(v, 0.93, 1))
    const s2 = d * many * 1.5 + v * many * 0.9 + 0.5 * noise(u * 14, v * 14), g2 = Math.abs(s2 - Math.round(s2)), net = (1 - smooth(g2, 0.03, 0.12)) * 0.35, k = Math.max(mid, side * 0.8, net), b = 0.66 + 0.2 * fbm(u * 7, v * 9)
    return [mix(b, 1, k), mix(b * 1.02, 1, k * 0.95), mix(b * 0.94, 0.86, k), clamp(0.62 - 0.4 * Math.max(mid, side) - 0.12 * net + 0.12 * fbm(u * 16, v * 16))]
  }
  const grey = (k: number, warm = 0) => `rgb(${Math.round(255 * clamp(k + warm))},${Math.round(255 * clamp(k * 1.01 + warm * 0.6))},${Math.round(255 * clamp(k * 0.93))})`
  /** A small leaf that is cut out: from x, y in direction a (0 is up). teeth: how deep its edge is cut. */
  const leaf = (x: number, y: number, a: number, long: number, wide: number, tone: number, teeth = 0, many = 5) => {
    for (const c of [D, H]) {
      c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(0, 0); const n = 44
      for (const e of [1, -1]) for (let i = 0; i <= n; i++) { const t = e > 0 ? i / n : 1 - i / n, w = wide * Math.sin(Math.PI * Math.min(1, t * 0.97 + 0.03) ** 0.72) * (1 - teeth * (0.5 + 0.5 * Math.cos(t * many * 2 * Math.PI))); c.lineTo(e * w, -t * long) }
      c.closePath()
      const g = c.createLinearGradient(-wide, 0, wide, 0)
      if (c === D) { g.addColorStop(0, grey(tone * 0.88)); g.addColorStop(0.46, grey(tone * 1.02)); g.addColorStop(0.5, grey(tone * 0.8)); g.addColorStop(0.54, grey(tone * 0.92)); g.addColorStop(1, grey(tone * 1.08)) } else { g.addColorStop(0, '#767676'); g.addColorStop(0.3, '#c0c0c0'); g.addColorStop(0.5, '#606060'); g.addColorStop(0.7, '#c0c0c0'); g.addColorStop(1, '#767676') }
      c.fillStyle = g; c.fill(); c.clip()
      if (wide > 15) { c.strokeStyle = c === D ? grey(tone * 1.35, 0.05) : '#505050'; c.lineWidth = Math.max(1, long * 0.016); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -long); for (let i = 1; i < 7; i++) for (const e of [-1, 1]) { const t = i / 7.5; c.moveTo(0, -t * long); c.quadraticCurveTo(e * wide * 0.5, -(t + 0.07) * long, e * wide * 1.05, -(t + 0.2) * long) } c.stroke() }
      c.restore()
    }
  }
  const stem = (pts: [number, number][], w: number, tone: number, warm = 0) => { for (const c of [D, H]) { c.lineCap = 'round'; c.strokeStyle = c === D ? grey(tone, warm) : '#d0d0d0'; c.lineWidth = w; c.beginPath(); pts.forEach((p, i) => { if (i) c.lineTo(...p); else c.moveTo(...p) }); c.stroke() } }
  /** Each cut leaf stands on its foot, in the middle of the lower side of its square. */
  const inside = (x: number, y: number, w: number, h: number, draw: () => void) => { for (const c of [D, H]) { c.save(); c.beginPath(); c.rect(x * S, y * S, w * S, h * S); c.clip(); c.translate((x + w / 2) * S, (y + h) * S); c.scale(S, S) } draw(); for (const c of [D, H]) c.restore() }
  paint(0, 0, 512, 512, (u, v) => veins(7, 2.2, 0.16)(u, 1 - v)) // cabbage
  paint(768, 512, 256, 256, (u, v) => veins(5, 1.5, 0.08)(u, 1 - v)) // beans
  paint(768, 768, 128, 256, (u, v) => { const l = noise(u * 26, v * 2.5), d = Math.abs(u - 0.5) * 2, m = 1 - smooth(d, 0.03, 0.14), k = 0.76 + 0.2 * l + 0.05 * noise(u * 60, v * 9) - 0.14 * m; return [k, k * 1.01, k * 0.95, clamp(0.45 + 0.3 * l - 0.3 * m)] }) // a blade, a stem, and all that has no picture of its own
  inside(512, 0, 512, 512, () => { // a leaf of a carrot: a stem, side stems, and on them side stems with small leaves
    const at = (t: number): [number, number] => [14 * Math.sin(t * 3), -t * 492]
    for (let i = 0; i < 13; i++) for (const e of [-1, 1]) { // the lowest ones are small, and begin where the stem leaves the root
      const t = 0.07 + 0.9 * (i / 13) ** 0.95 + (e > 0 ? 0.014 : 0) + rr(-0.006, 0.006), [x, y] = at(t), L = 290 * (1.04 - t) ** 0.8 * (0.3 + 0.7 * smooth(t, 0.02, 0.42)) * rr(0.88, 1.08), a = e * mix(1.2, 0.62, t), px = (k: number): [number, number] => [x + Math.sin(a) * L * k, y - Math.cos(a) * L * k - 16 * k * k * (1 - t)]
      const n = Math.max(2, Math.round(L / 27)); stem([[x, y], px(0.5), px(0.96)], 2.6, 0.78)
      for (let j = 1; j <= n; j++) for (const f of j === n ? [0] : [-1, 1]) { const k = j / n, [qx, qy] = px(k * 0.97), l = (L * 0.27 * (1.12 - k * 0.8) + 9) * rr(0.8, 1.15), aa = a + f * rr(0.7, 1), tone = rr(0.62, 0.95) * (0.82 + 0.18 * t); const m = Math.max(2, Math.round(l / 11)); stem([[qx, qy], [qx + Math.sin(aa) * l * 0.9, qy - Math.cos(aa) * l * 0.9]], 1.7, tone); for (let q = 1; q <= m; q++) for (const g of q === m ? [0] : [-1, 1]) leaf(qx + Math.sin(aa) * l * (q / m) * 0.86, qy - Math.cos(aa) * l * (q / m) * 0.86, aa + g * rr(0.5, 0.95), rr(12, 18), rr(2.6, 3.9), tone * rr(0.9, 1.12)) }
    }
    stem([at(0), at(0.25), at(0.5), at(0.75), at(0.97)], 6, 0.98, 0.04)
  })
  inside(0, 512, 512, 512, () => { // a leaf of a potato: pairs of leaves on one stem, and one at its end
    const at = (t: number): [number, number] => [10 * Math.sin(t * 4), -t * 470]
    stem([at(0), at(0.2), at(0.4), at(0.6), at(0.74)], 7, 0.95, 0.04)
    for (const [t, l] of [[0.2, 92], [0.31, 40], [0.4, 150], [0.52, 46], [0.62, 168]] as const) for (const e of [-1, 1]) { const [x, y] = at(t), a = e * mix(1.35, 0.95, t), q: [number, number] = [x + Math.sin(a) * l * 0.18, y - Math.cos(a) * l * 0.18]; stem([[x, y], q], 4, 0.9); leaf(...q, a - e * 0.08, l * rr(0.95, 1.08), l * 0.34, rr(0.68, 0.82), 0.03, 6) }
    leaf(...at(0.72), 0.03, 132, 58, 0.8, 0.03, 6)
  })
  inside(512, 512, 256, 512, () => { // the ear of grain: it hangs down when the page draws it, here it stands
    stem([[0, 0], [2, -90], [0, -400]], 5, 0.8)
    for (let i = 0; i < 26; i++) { const t = i / 26, y = -84 - 330 * t, e = i % 2 ? 1 : -1, wide = Math.sin(Math.PI * clamp(0.18 + 0.8 * t, 0, 1)) ** 0.7; stem([[e * 14 * wide, y - 26], [e * (26 + 34 * rnd()) * (0.6 + 0.5 * wide), y - rr(76, 104)]], 1.7, rr(0.85, 1)) }
    for (const s of [0, 1]) for (let i = 0; i < 15; i++) { const t = i / 15, y = -78 - 330 * t, wide = Math.sin(Math.PI * clamp(0.2 + 0.78 * t, 0, 1)) ** 0.7; for (const e of s ? [0] : [-1, 1]) leaf(e * 9 * wide, y - (s ? 11 : 0), e * 0.42, 44 * (0.7 + 0.35 * wide), 11.5 * (0.6 + 0.45 * wide), rr(0.7, 1)) }
  })
  inside(896, 768, 128, 256, () => { // a leaf of a weed
    leaf(0, 0, 0, 246, 52, 0.78, 0.42, 7)
  })
  for (let q = 0; q < 4; q++) inside(q * 256, 1024, 256, 384, () => { // a tuft of grain, half a metre wide and 0.84 high: its foot is narrow, its stalks go apart, and round it the picture stays empty, so its edge is never seen
    const m = 457, blade = (px: number, y: number, e: number, l: number, drop: number, tone: number) => { const n = 9; let [a, b] = [px, y]; for (let j = 0; j < n; j++) { const k = j / n, c = clamp(px + e * l * 0.7 * Math.sin((j + 1) / n * 1.5), -110, 110), d = y - l * (0.95 * Math.sin((j + 1) / n * 2) - drop * ((j + 1) / n) ** 2.2); stem([[a, b], [c, d]], 5.6 * (1 - k) ** 0.6 + 0.8, tone * (0.86 + 0.2 * k)); a = c; b = d } }
    for (const [many, back] of [[8, 1], [9, 0]] as const) for (let i = 0; i < many; i++) {
      const s = ((i + 0.2 + rnd() * 0.6) / many - 0.5) * 2, foot = s * 62 + rr(-8, 8), top = s * 82 + rr(-8, 8), high = m * (0.4 + 0.34 * ((i * 0.618 + back * 0.3 + q * 0.17) % 1)) * (1 - 0.1 * s * s), tone = (back ? 0.62 : 0.86) * rr(0.86, 1.12), at = (t: number): [number, number] => [mix(foot, top, t ** 1.5), -high * t]
      stem([at(0), at(0.35), at(0.7), at(1)], 3.2, tone * 0.9)
      for (let j = 0; j < 3; j++) blade(...at(rr(0.05, 0.7)), rnd() < 0.5 ? -1 : 1, rr(50, 100), rr(0.5, 1.5), tone * rr(0.75, 1.05))
      // The ear: the stalk turns over, and the ear hangs in a bow. Its grains stand off from it, so its outline is not straight.
      const way = Math.abs(top) > 62 ? -Math.sign(top) : rnd() < 0.5 ? -1 : 1, hang = rr(2.3, 3.1), n = 14, line: [number, number, number][] = []; let [x0, y0] = at(1)
      for (let j = 0; j < n + 4; j++) { const a = way * hang * smooth(j / 13, 0, 1); line.push([x0, y0, a]); x0 += Math.sin(a) * 4.9; y0 -= Math.cos(a) * 4.9 }
      stem(line.map(([x, y]): [number, number] => [x, y]), 2.2, tone * 0.7)
      line.slice(4).forEach(([x, y, a], j) => { const k = Math.sin(Math.PI * clamp(0.22 + 0.76 * j / n, 0, 1)) ** 0.8, f = j % 2 ? 1 : -1; if (j % 3 === 1) stem([[x, y], [x + Math.sin(a + 0.35 * f) * 22, y - Math.cos(a + 0.35 * f) * 22]], 0.9, tone); for (const g of [-f, f]) leaf(x + Math.cos(a) * g * 2 * k, y + Math.sin(a) * g * 2 * k, a + g * 0.62, (g === f ? 11 : 7.5) * (0.6 + 0.45 * k), 3 * (0.6 + 0.5 * k), tone * (g === f ? rr(1, 1.3) : rr(0.62, 0.85))) })
    }
  })
  // The colour of a cut leaf goes on over its edge, so no dark line is seen round it from far away.
  const small = (c: CanvasRenderingContext2D) => { const o = canvas(1024, 1408); o.imageSmoothingQuality = 'high'; o.drawImage(c.canvas, 0, 0, 1024, 1408); return o }
  const d = small(D), h = small(H), N = 1024, M = 1408, p = d.getImageData(0, 0, N, M), a = p.data, k = h.getImageData(0, 0, N, M).data, normal = canvas(N, M), q = normal.createImageData(N, M)
  for (let pass = 0; pass < 14; pass++) { const was = a.slice(); for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const o = (j * N + i) * 4; if (was[o + 3]! > (pass ? 1 : 90)) continue; let r = 0, g = 0, bl = 0, n = 0; for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) { const m = (((j + y + M) % M) * N + ((i + x + N) % N)) * 4; if (was[m + 3]! > (pass ? 1 : 90)) { r += was[m]!; g += was[m + 1]!; bl += was[m + 2]!; n++ } } if (n) { a[o] = r / n; a[o + 1] = g / n; a[o + 2] = bl / n; a[o + 3] = Math.max(a[o + 3]!, 2) } } }
  for (let i = 0; i < N * M; i++) if (a[i * 4 + 3]! < 2) { a[i * 4] = a[i * 4 + 1] = 190; a[i * 4 + 2] = 178; a[i * 4 + 3] = 2 }
  for (let i = 3; i < a.length; i += 4) a[i] = a[i]! < 24 ? 0 : Math.min(255, Math.round(a[i]! / 85) * 85) // four steps are enough for a cut edge, and the file is much smaller
  d.putImageData(p, 0, 0)
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const g = (x: number, y: number) => k[(clamp(y, 0, M - 1) * N + clamp(x, 0, N - 1)) * 4]! / 255, x = (g(i - 1, j) - g(i + 1, j)) * 1.9, y = (g(i, j + 1) - g(i, j - 1)) * 1.9, l = Math.hypot(x, y, 1); q.data.set([(x / l * 0.5 + 0.5) * 255, (y / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], (j * N + i) * 4) }
  normal.putImageData(q, 0, 0)
  const soil = async (url: string) => { const i = new Image(); i.src = url; await i.decode(); const c = canvas(512, 512); c.drawImage(i, 0, 0, 512, 512); return c }
  const web = (c: CanvasRenderingContext2D, k: number) => c.canvas.toDataURL('image/webp', k).split(',')[1]!
  return [web(d, 0.45), web(normal, 0.2), web(await soil(src.d!), 0.65), web(await soil(src.n!), 0.35)]
}, { d: read(join(from, 'farm_soil_d.webp')), n: read(join(from, 'farm_soil_n.webp')) } as Record<string, string>)
for (const [i, name] of ['field_d', 'field_n', 'field_soil_d', 'field_soil_n'].entries()) { const data = Buffer.from(out[i]!, 'base64'); writeFileSync(join(garden, `${name}.webp`), data); console.log(name, Math.round(data.length / 1024), 'KB') }
await b.close()
