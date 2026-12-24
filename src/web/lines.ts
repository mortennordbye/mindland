/** Lines that somebody painted on rock long ago, scratched into wood and cut into bark. All on empty canvases, so that the stone or the wood shows between them. */
import type { Drawing } from '../shared/state.ts'
import type { Side, Story } from '../shared/stories.ts'
import { motifsOf, PAINT, type Mark, type Paint, type Sign } from '../shared/olden.ts'
import { paint } from './words.ts'

type Line = number[] // x and y in turn, 0 to 1
type C = CanvasRenderingContext2D
export const OCHRE = '#8f3319', BLACK = '#211b17', YELLOW = '#c08a2a', PALE = '#d9cfb8'
export function empty(w: number, h: number): HTMLCanvasElement { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
const round = (n: number, r = 0.5, x = 0.5, y = 0.5, from = 0, to = 6.283): Line => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [x + Math.cos(a) * r, y + Math.sin(a) * r] }).flat()
const deer = (x: number, y: number, k: number): Line[] => [[0, 0.5, 0.6, 0.48, 0.72, 0.25], [0.05, 0.5, 0.02, 0.95], [0.16, 0.5, 0.18, 0.95], [0.5, 0.5, 0.48, 0.95], [0.6, 0.5, 0.64, 0.95], [0.72, 0.25, 0.9, 0.3], [0.74, 0.25, 0.62, 0.08, 0.48, 0.02], [0.66, 0.13, 0.7, -0.02], [0.76, 0.24, 0.86, 0.06, 0.98, 0.0], [0.84, 0.1, 0.8, -0.04]].map(l => l.map((v, i) => (i % 2 ? y : x) + v * k))
const bird = (x: number, y: number, k: number): Line => [x - k, y - k * 0.5, x - k * 0.4, y - k * 0.7, x, y, x + k * 0.4, y - k * 0.7, x + k, y - k * 0.5]
const fish = (x: number, y: number, k: number): Line => [x + k, y - k * 0.4, x, y + k * 0.35, x - k, y, x, y - k * 0.4, x + k, y + k * 0.4]
const somebody = (x: number, y: number, k: number): Line[] => [round(8, k * 0.16, x, y - k * 0.6), [x, y - k * 0.44, x, y + k * 0.2, x - k * 0.25, y + k * 0.6], [x, y + k * 0.2, x + k * 0.25, y + k * 0.6], [x - k * 0.32, y - k * 0.1, x, y - k * 0.3, x + k * 0.32, y - k * 0.1]]

const SIGN: Record<Sign, Line[]> = {
  bird: [bird(0.5, 0.62, 0.5)], fish: [fish(0.45, 0.5, 0.45)], leaf: [[0.5, 1, 0.5, 0.05], [0.5, 0.05, 0.85, 0.4, 0.5, 0.85], [0.5, 0.05, 0.15, 0.4, 0.5, 0.85], [0.5, 0.5, 0.72, 0.35], [0.5, 0.6, 0.3, 0.42]],
  sun: [round(14, 0.24), ...Array.from({ length: 8 }, (_, i): Line => { const a = i * 0.785; return [0.5 + Math.cos(a) * 0.32, 0.5 + Math.sin(a) * 0.32, 0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5] })],
  moon: [round(12, 0.45, 0.5, 0.5, 0.9, 5.4), round(10, 0.36, 0.68, 0.5, 1.35, 4.95)], snail: [Array.from({ length: 24 }, (_, i) => { const a = i * 0.55, r = 0.03 + i * 0.013; return [0.52 + Math.cos(a) * r, 0.45 + Math.sin(a) * r] }).flat(), [0.05, 0.85, 0.8, 0.85, 0.97, 0.6], [0.97, 0.6, 1, 0.45], [0.94, 0.62, 0.9, 0.48]],
}
const PLACE: Record<string, Line[]> = {
  'old boat': [[0, 0.45, 0.15, 0.75, 0.8, 0.75, 1, 0.4, 0, 0.45], [0.35, 0.44, 0.35, 0.72], [0.65, 0.43, 0.65, 0.73]],
  'standing stones': [0, 1, 2, 3, 4, 5, 6].map((i): Line => { const a = i * 0.9, x = 0.5 + Math.cos(a) * 0.42, y = 0.62 + Math.sin(a) * 0.24; return [x - 0.05, y, x - 0.04, y - 0.32, x + 0.05, y - 0.3, x + 0.05, y, x - 0.05, y] }),
  'old stump': [[0.1, 0.95, 0.25, 0.5, 0.75, 0.5, 0.9, 0.95], round(12, 0.25, 0.5, 0.5).map((v, i) => (i % 2 ? 0.5 + (v - 0.5) * 0.35 : v)), [0.45, 0.48, 0.38, 0.14, 0.7, 0.2, 0.55, 0.48]],
  'old fireplace': [...[0, 1, 2, 3, 4, 5, 6, 7].map(i => round(7, 0.07, 0.5 + 0.4 * Math.cos(i * 0.785), 0.72 + 0.18 * Math.sin(i * 0.785))), [0.4, 0.7, 0.36, 0.45, 0.5, 0.15, 0.62, 0.45, 0.6, 0.7]],
  'hollow tree': [[0.15, 1, 0.3, 0.6, 0.25, 0.1, 0.1, 0], [0.85, 1, 0.7, 0.6, 0.76, 0.1, 0.9, 0], [0.76, 0.25, 0.98, 0.15], round(10, 0.13, 0.5, 0.65), round(8, 0.08, 0.5, 0.65), round(6, 0.03, 0.5, 0.65)],
  'broken cart': [[0, 0.35, 0.7, 0.45, 1, 0.2], [0, 0.35, 0.02, 0.12, 0.6, 0.2, 0.7, 0.45], round(16, 0.24, 0.35, 0.66), [0.35, 0.42, 0.35, 0.9], [0.11, 0.66, 0.59, 0.66]],
  'old well': [[0.1, 0.45, 0.14, 0.95, 0.86, 0.95, 0.9, 0.45], [0.12, 0.62, 0.88, 0.62], [0.12, 0.79, 0.88, 0.79], [0.4, 0.45, 0.4, 0.62], [0.65, 0.62, 0.65, 0.79], [0, 0.42, 0.1, 0.28, 0.9, 0.28, 1, 0.42, 0, 0.42]],
}
const MOTIF: [Line[], string][] = [
  [deer(0, 0.15, 1), OCHRE], [[0, 1, 2, 3].map(i => fish(0.14 + i * 0.25, 0.5 + 0.08 * (i % 2), 0.11)), BLACK], [[], OCHRE], [[...SIGN.sun, round(10, 0.12)], YELLOW],
  [[0.3, 0.45, 0.6, 0.75].map((y): Line => Array.from({ length: 12 }, (_, i) => [i / 11, y + 0.05 * Math.sin(i * 1.7)]).flat()), BLACK], [[bird(0.25, 0.35, 0.18), bird(0.6, 0.25, 0.2), bird(0.75, 0.65, 0.17)], BLACK],
  [[Array.from({ length: 40 }, (_, i) => { const a = i * 0.42, r = 0.04 + i * 0.011; return [0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r] }).flat()], OCHRE], [[[0.5, 1, 0.5, 0.4], [0.5, 0.7, 0.2, 0.35], [0.5, 0.6, 0.8, 0.3], [0.5, 0.4, 0.35, 0.1], [0.5, 0.4, 0.62, 0.08], ...[[0.2, 0.28], [0.8, 0.22], [0.35, 0.04], [0.62, 0.02], [0.5, 0.2]].map(([x, y]) => round(7, 0.045, x, y))], OCHRE],
  [PLACE['old boat']!, OCHRE], [[...somebody(0.14, 0.6, 0.55), ...somebody(0.86, 0.6, 0.55), [0.42, 0.9, 0.4, 0.65, 0.5, 0.35, 0.6, 0.65, 0.58, 0.9]], BLACK],
]

/** Lines with a finger and paint: thick, not quite even, and thin where the rock is rough. */
function lines(x: C, all: Line[], [px, py, w, h]: [number, number, number, number], colour: string, width: number) {
  x.strokeStyle = colour; x.lineCap = x.lineJoin = 'round'
  for (const l of all) for (let k = 0; k < 3; k++) {
    x.globalAlpha = 0.5; x.lineWidth = width * (1 - 0.22 * k); x.beginPath()
    for (let i = 0; i < l.length; i += 2) { const q = i * 1.3 + k * 2, a = px + l[i]! * w + Math.sin(q * 2.1) * width * 0.14, b = py + l[i + 1]! * h + Math.cos(q * 1.7) * width * 0.14; if (i) x.lineTo(a, b); else x.moveTo(a, b) }
    x.stroke()
  }
  x.globalAlpha = 1
}
/** The print of a paw with five long fingers. */
export function paw(x: C, a: number, b: number, s: number, colour: string, turn: number) {
  x.save(); x.translate(a, b); x.rotate(turn); x.fillStyle = colour; x.globalAlpha = 0.85
  const drop = (u: number, v: number, w: number, h: number, r: number) => { x.beginPath(); x.ellipse(u * s, v * s, w * s, h * s, r, 0, 7); x.fill() }
  drop(0, 0.18, 0.2, 0.17, 0); drop(-0.1, 0.25, 0.1, 0.1, 0); drop(0.1, 0.25, 0.1, 0.1, 0)
  for (let i = 0; i < 5; i++) { const r = (i - 2) * 0.42; drop(Math.sin(r) * 0.36, 0.14 - Math.cos(r) * 0.38, 0.045, i === 0 || i === 4 ? 0.12 : 0.17, r) }
  x.restore()
}
/** Old paint is gone in many small places. */
function old(x: C, seed: number) {
  let s = (seed % 2147483646) + 1
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, { width: w, height: h } = x.canvas
  x.save(); x.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 900; i++) { x.globalAlpha = 0.3 + 0.5 * rnd(); x.beginPath(); x.ellipse(rnd() * w, rnd() * h, 1 + 4 * rnd(), 1 + 2 * rnd(), rnd() * 6, 0, 7); x.fill() }
  x.restore()
}
function sun(x: C, side: Side, px: number, py: number, k: number, w: number) {
  const box: [number, number, number, number] = [px, py, k, k]
  if (side === 'night') { lines(x, SIGN.moon, [px + 0.35 * k, py + 0.2 * k, 0.4 * k, 0.5 * k], PALE, w); lines(x, [[0.1, 0.2], [0.25, 0.65], [0.9, 0.15], [0.95, 0.7], [0.55, 0.02], [0.05, 0.9]].map(([a, b]): Line => [a! - 0.03, b!, a! + 0.03, b!, a!, b!, a!, b! - 0.04, a!, b! + 0.04]), box, PALE, w * 0.6); return }
  if (side === 'midday') { lines(x, [round(14, 0.25), round(10, 0.16), round(8, 0.07), ...SIGN.sun.slice(1)], box, PALE, w * 1.3); return }
  const colour = side === 'sunrise' ? YELLOW : OCHRE, half = [0.3, 0.22, 0.13, 0.05].map(r => round(10, r, 0.5, 0.72, 3.1416, 6.283))
  lines(x, half, box, colour, w * 1.4); lines(x, [[0, 0.74, 0.3, 0.72, 0.7, 0.75, 1, 0.73]], box, BLACK, w)
  if (side === 'sunrise') lines(x, [bird(0.2, 0.25, 0.09), bird(0.5, 0.14, 0.1), bird(0.8, 0.28, 0.09)], box, BLACK, w * 0.7)
  else lines(x, [[0.9, 0.7, 0.84, 0.45, 0.86, 0.32, 0.9, 0.38, 0.98, 0.38, 1.02, 0.32, 1.04, 0.45, 0.98, 0.7], round(6, 0.03, 0.9, 0.45), round(6, 0.03, 0.98, 0.45)], box, BLACK, w * 0.7)
}
/** What he put there himself: prints of his paw below, and his own drawings beside each other. */
function his(x: C, marks: readonly Mark[], now: { d: Drawing; left: number } | undefined, [px, py, w, h]: [number, number, number, number]) {
  marks.filter(m => 'paw' in m).forEach((m, i) => paw(x, px + w * (0.08 + 0.12 * i), py + h * (0.86 + 0.05 * (i % 2)), h * 0.24, PAINT[(m as { paw: Paint }).paw], Math.sin(i * 2.3) * 0.4))
  const all = marks.flatMap(m => ('strokes' in m ? [{ d: { ...m, title: '' } as Drawing, left: Infinity }] : [])); if (now) all.push(now)
  all.slice(-3).forEach((o, i) => { const c = empty(400, 300); paint(c, o.d, o.left, true); x.globalAlpha = 0.9; x.drawImage(c, px + w * (0.02 + 0.33 * i), py, w * 0.32, w * 0.24); x.globalAlpha = 1 })
}
export type Now = { d: Drawing; left: number } | undefined

/** The painted rock of a mystery: a box with a sign, a place with a key under it, and a sun or a moon behind that. */
export function onRock(story: Story | undefined, seed: number, marks: readonly Mark[], now: Now): HTMLCanvasElement {
  const c = empty(1024, 768), x = c.getContext('2d')!, w = 11
  if (story) {
    lines(x, [[0, 0.3, 0, 1, 1, 1, 1, 0.3, 0, 0.3], [0, 0.3, 0.12, 0, 0.88, 0, 1, 0.3]], [70, 120, 270, 210], BLACK, w)
    lines(x, SIGN[story.sign], [150, 195, 110, 110], OCHRE, w)
    sun(x, story.side, 660, 20, 260, w); lines(x, PLACE[story.shows!.split(':')[1]!] ?? [], [440, 130, 270, 230], OCHRE, w * 1.15)
    lines(x, [round(10, 0.12, 0.12, 0.5), [0.24, 0.5, 1, 0.5], [0.8, 0.5, 0.8, 0.85], [0.95, 0.5, 0.95, 0.85]], [510, 385, 150, 70], BLACK, w * 0.9)
  }
  old(x, seed)
  his(x, marks, now, [50, 480, 920, 270])
  return c
}
/** The wall of a cave. */
export function onCave(n: number, marks: readonly Mark[], now: Now): HTMLCanvasElement {
  const c = empty(1536, 640), x = c.getContext('2d')!
  motifsOf(n).forEach((k, i) => {
    const [all, colour] = MOTIF[k]!, px = 90 + i * 500, py = 50 + 40 * ((i + k) % 2)
    if (all.length) lines(x, all, [px, py, 340, 280], colour, 13)
    else for (let q = 0; q < 9; q++) paw(x, px + 40 + (q % 3) * 125, py + 45 + Math.floor(q / 3) * 100, 105, q % 2 ? OCHRE : BLACK, Math.sin(q * 5) * 0.5) // many small paws
  })
  old(x, Math.floor(n * 1e6))
  his(x, marks, now, [120, 385, 1300, 240])
  return c
}
/** A sign in wood or stone: a dark cut with a light edge. */
export function cutSign(all: Line[], size = 256, cut = '#17120e', edge = '#c9bda4'): HTMLCanvasElement {
  const c = empty(size, size), x = c.getContext('2d')!, k = size * 0.8
  lines(x, all, [size * 0.1 + 2, size * 0.1 + 2, k, k], edge, size / 24); lines(x, all, [size * 0.1, size * 0.1, k, k], cut, size / 30)
  return c
}
export const signLines = (s: Sign) => SIGN[s]
/** Three old cuts, one over the other. */
export const CUTS: Line[] = [[0.2, 0.25, 0.8, 0.22], [0.18, 0.5, 0.8, 0.5], [0.22, 0.76, 0.78, 0.78]]
/** One footprint, small and round, with four toes. Its toes point up. */
export function footprint(): HTMLCanvasElement {
  const c = empty(64, 64), x = c.getContext('2d')!
  x.filter = 'blur(1.4px)'; x.fillStyle = '#fff'
  for (const [a, b, w, h, r] of [[32, 41, 11, 9, 0], [16, 27, 4.5, 6.5, -0.45], [26, 18, 4.5, 7, -0.12], [38, 18, 4.5, 7, 0.12], [48, 27, 4.5, 6.5, 0.45]] as const) { x.beginPath(); x.ellipse(a, b, w, h, r, 0, 7); x.fill() }
  return c
}
