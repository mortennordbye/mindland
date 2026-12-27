/**
 * node tools/build_cart.ts <folder with bark_d, bark_n, pine_d, pine_n .webp, 512 wide>   Makes assets/garden/cart_d.webp and cart_n.webp: one picture with six squares for all wood and rope of a cart, so that a cart is few draw calls.
 * Bark Willow 02 and Pine Bark are from Poly Haven (CC0), rough_wood is there already, and the cut end of a log and the strands of a rope are painted here. It needs Chrome, only to read and write the pictures.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const from = process.argv[2], garden = join(import.meta.dirname, '../assets/garden'), read = (p: string) => `data:image/webp;base64,${readFileSync(p).toString('base64')}`
if (!from) throw new Error('Say the folder with the pictures of the bark')
const b = await chromium.launch({ channel: 'chrome' }), page = await b.newPage()
const out = await page.evaluate(async src => {
  const W = 512, clamp = (v: number, a = 0, c = 1) => Math.min(c, Math.max(a, v)), mix = (a: number, c: number, k: number) => a + (c - a) * k, smooth = (v: number, a: number, c: number) => { const t = clamp((v - a) / (c - a)); return t * t * (3 - 2 * t) }
  const h2 = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s) }
  const noise = (x: number, z: number) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), c = v * v * (3 - 2 * v); return mix(mix(h2(i, j), h2(i + 1, j), a), mix(h2(i, j + 1), h2(i + 1, j + 1), a), c) }
  const fbm = (x: number, z: number) => 0.55 * noise(x, z) + 0.3 * noise(x * 2.1 + 5, z * 2.1) + 0.15 * noise(x * 4.3, z * 4.3 + 9)
  type C3 = [number, number, number]
  const tint = (a: C3, k: number): C3 => [a[0] * k, a[1] * k, a[2] * k], blend = (a: C3, c: C3, k: number): C3 => [mix(a[0], c[0], k), mix(a[1], c[1], k), mix(a[2], c[2], k)]
  const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
  const D = canvas(3 * W, 2 * W), N = canvas(3 * W, 2 * W), d = D.getContext('2d')!, n = N.getContext('2d')!
  const picture = async (url: string) => { const i = new Image(); i.src = url; await i.decode(); return i }
  for (const [k, name] of ['bark', 'pine', 'wood'].entries()) { d.drawImage(await picture(src[`${name}_d`]!), k * W, 0, W, W); n.drawImage(await picture(src[`${name}_n`]!), k * W, 0, W, W) }
  /** f: colour and height. The height becomes the way that the surface looks. */
  const paint = (at: number, f: (u: number, v: number) => [number, number, number, number], deep: number) => {
    const p = d.createImageData(W, W), q = n.createImageData(W, W), H = new Float32Array(W * W)
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const [r, g, bl, h] = f((i + 0.5) / W, (j + 0.5) / W); p.data.set([r * 255, g * 255, bl * 255, 255], (j * W + i) * 4); H[j * W + i] = h }
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const g = (a: number, c: number) => H[((c + W) % W) * W + ((a + W) % W)]!, x = (g(i - 1, j) - g(i + 1, j)) * deep, y = (g(i, j - 1) - g(i, j + 1)) * deep, l = Math.hypot(x, y, 1); q.data.set([(x / l * 0.5 + 0.5) * 255, (y / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], (j * W + i) * 4) }
    d.putImageData(p, (at % 3) * W, Math.floor(at / 3) * W); n.putImageData(q, (at % 3) * W, Math.floor(at / 3) * W)
  }
    const cracks = [[0.4, 0.0, 1.05, 0.035], [2.35, 0.02, 0.62, 0.018], [3.9, 0.1, 1.05, 0.02], [5.2, 0.03, 0.5, 0.014], [1.35, 0.45, 1.05, 0.016], [4.7, 0.62, 1.05, 0.015], [3.1, 0.55, 1.05, 0.01]]
    paint(3, (u, v) => {
      const x = (u - 0.5) * 2, y = (v - 0.5) * 2, dx = x - 0.09, dy = y + 0.06, a = Math.atan2(dy, dx), r0 = Math.hypot(dx, dy), r = r0 * (1 + 0.07 * Math.sin(a + 1) + 0.035 * Math.sin(a * 3 + 2)) + 0.018 * fbm(x * 5 + 9, y * 5), age = r * 25 + 3.2 * noise(r * 5, 3) + 0.25 * noise(a * 5 + 9, r * 8), f = age - Math.floor(age), ring = smooth(f, 0.45, 0.93) * (1 - smooth(f, 0.95, 1)), out = Math.hypot(x, y)
      let c: C3 = blend([0.74, 0.62, 0.46], [0.55, 0.41, 0.28], ring * (0.35 + 0.55 * noise(Math.floor(age) * 3.7, 1))), h = 0.75 - 0.18 * ring
      c = blend(c, [0.50, 0.35, 0.23], 0.5 * (1 - smooth(r, 0.12, 0.55))) // the heart is darker
      c = tint(c, 0.82 + 0.3 * fbm(x * 9, y * 9) + 0.07 * (noise(a * 30, r * 3) - 0.5))
      const saw = noise(x * 2 + y * 26 + 0.8 * Math.sin(x * 3), 7); c = tint(c, 0.94 + 0.1 * saw); h += 0.08 * saw
      for (const [w, r1, r2, wide] of cracks) { const wav = 0.05 * (noise(r0 * 9, w! * 7) - 0.5), d = Math.abs(Math.atan2(Math.sin(a - w! - wav), Math.cos(a - w! - wav))) * r0, long = smooth(r0, r1!, r1! + 0.12) * (1 - smooth(r0, r2! - 0.15, r2!)), deep = (1 - smooth(d, wide! * 0.35 * (0.4 + r0), wide! * (0.4 + r0))) * long; c = blend(c, [0.09, 0.055, 0.035], deep * 0.95); h = mix(h, 0, deep) }
      c = blend(c, [0.20, 0.13, 0.08], smooth(out, 0.93, 0.985)); c = blend(c, [0.42, 0.39, 0.34], 0.6 * smooth(fbm(x * 2.2 + 4, y * 2.2 + 8), 0.3, 0.75)); c = tint(c, 0.95 + 0.1 * noise(a * 70 + 300, r * 5))
      return [c[0], c[1], c[2], clamp(h, 0, 1)]
    }, 9)
  paint(4, (u, v) => { const s = u * 3 + v * 3, f = s - Math.floor(s), h = Math.sin(f * Math.PI), fine = noise(u * 60 + v * 20, v * 40 - u * 12); return [0.42 + 0.5 * h * (0.75 + 0.4 * fine), 0.40 + 0.47 * h * (0.75 + 0.4 * fine), 0.34 + 0.42 * h * (0.75 + 0.4 * fine), h] }, 5)
  d.fillStyle = '#6b5238'; d.fillRect(2 * W, W, W, W); n.fillStyle = '#8080ff'; n.fillRect(2 * W, W, W, W) // the last square is free
  const web = async (c: HTMLCanvasElement, q: number) => c.toDataURL('image/webp', q).split(',')[1]!
  return [await web(D, 0.62), await web(N, 0.42)]
}, { bark_d: read(join(from, 'bark_d.webp')), bark_n: read(join(from, 'bark_n.webp')), pine_d: read(join(from, 'pine_d.webp')), pine_n: read(join(from, 'pine_n.webp')), wood_d: read(join(garden, 'rough_wood_d.webp')), wood_n: read(join(garden, 'rough_wood_n.webp')) } as Record<string, string>)
for (const [i, name] of ['cart_d', 'cart_n'].entries()) { const data = Buffer.from(out[i]!, 'base64'); writeFileSync(join(garden, `${name}.webp`), data); console.log(name, Math.round(data.length / 1024), 'KB') }
await b.close()
