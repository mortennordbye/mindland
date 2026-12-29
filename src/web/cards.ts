/** Draws the cards of Wrapped on a canvas: for the screen, for a film and for a picture to keep. It knows only the fields of a card, and nothing of his life. */
import type { Card, Theme } from '../shared/story.ts'

type C = CanvasRenderingContext2D
/** The colours of the land. back: the paper. ink: the words on it. sun: the one bright thing. hills: from far to near. on: what stands on the brightest hill. */
type Look = { back: string; ink: string; soft: string; sun: string; hills: [string, string, string] }
const LOOKS: Record<Theme, Look> = {
  dawn: { back: '#ff8a5b', ink: '#3a1230', soft: '#6b2440', sun: '#ffe08a', hills: ['#e4574f', '#a8324f', '#5b1c44'] },
  water: { back: '#0c6b80', ink: '#f3fbe9', soft: '#b5e5dc', sun: '#ffd166', hills: ['#138c98', '#0a5468', '#073a4d'] },
  moss: { back: '#c9d84a', ink: '#17331d', soft: '#3a5a25', sun: '#fff3b8', hills: ['#8fb63a', '#4c8136', '#1f4a2b'] },
  fire: { back: '#d7331d', ink: '#fff1cf', soft: '#ffd0a1', sun: '#ffb01f', hills: ['#ff7a1a', '#8f1a1c', '#4a0f1a'] },
  night: { back: '#1b1f4b', ink: '#f4efff', soft: '#b9b8ee', sun: '#f7e7b0', hills: ['#2c3377', '#141638', '#0b0c22'] },
  snow: { back: '#dcebf4', ink: '#17324a', soft: '#3f6483', sun: '#ffffff', hills: ['#b4d2e4', '#7faac6', '#3d6d8f'] },
  leaf: { back: '#f2b035', ink: '#3b1a0c', soft: '#70380f', sun: '#fff0b5', hills: ['#dd7b22', '#b04a18', '#5c2411'] },
}
export const lookOf = (t: Theme): Look => LOOKS[t]
const SANS = '"Avenir Next", "Segoe UI Variable Display", "Segoe UI", Roboto, "Helvetica Neue", system-ui, sans-serif', HAND = 'Georgia, "Times New Roman", serif'
const clamp = (v: number) => Math.min(1, Math.max(0, v)), out = (v: number) => 1 - (1 - clamp(v)) ** 4, some = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s) }

/** Words in lines that are not wider than this. */
function wrap(c: C, text: string, wide: number): string[] {
  const all: string[] = []
  let line = ''
  for (const word of text.split(/[ \n\t]+/)) { const next = line ? `${line} ${word}` : word; if (line && c.measureText(next).width > wide) { all.push(line); line = word } else line = next }
  return line ? [...all, line] : all
}
type Text = { font: (px: number) => string; size: number; lines: string[]; high: number }
/** The largest size at which the words fit into this space. */
function fit(c: C, text: string, wide: number, high: number, most: number, font: (px: number) => string, lead = 1.02): Text {
  let size = most, lines: string[] = []
  for (; size > 12; size *= 0.94) { c.font = font(size); lines = wrap(c, text, wide); if (lines.length * size * lead <= high && lines.every(l => c.measureText(l).width <= wide)) break }
  // No word stands alone in the last line when the lines can be of one length.
  for (let w = wide * 0.95; lines.length > 1 && w > wide * 0.45; w *= 0.95) { const next = wrap(c, text, w); if (next.length > lines.length || next.some(l => c.measureText(l).width > w)) break; lines = next }
  return { font, size, lines, high: lines.length * size * lead }
}
const heavy = (px: number) => `800 ${px}px ${SANS}`, plain = (px: number) => `600 ${px}px ${SANS}`, hand = (px: number) => `italic 400 ${px}px ${HAND}`
/** The lines come up one after the other from behind an edge. y: the top. */
function lines(c: C, t: Text, x: number, y: number, colour: string, sec: number, lead = 1.02) {
  c.font = t.font(t.size); c.fillStyle = colour; c.textBaseline = 'alphabetic'; c.textAlign = 'left'
  t.lines.forEach((l, i) => {
    const k = out((sec - i * 0.09) / 0.55), top = y + i * t.size * lead
    if (k <= 0) return
    c.save(); c.beginPath(); c.rect(x - t.size, top - t.size * 0.12, c.canvas.width * 2, t.size * 1.24); c.clip()
    c.fillText(l, x, top + t.size * 0.84 + (1 - k) * t.size * 1.15); c.restore()
  })
}

// ---- the land of cut paper

function hill(c: C, w: number, h: number, base: number, high: number, seed: number, colour: string, move: number) {
  c.fillStyle = colour; c.beginPath(); c.moveTo(0, h)
  for (let i = 0; i <= 48; i++) { const x = (i / 48) * w, u = i / 48 + move; c.lineTo(x, base - high * (0.5 + 0.3 * Math.sin(u * 3.1 + seed) + 0.2 * Math.sin(u * 7.3 + seed * 2.3))) }
  c.lineTo(w, h); c.closePath(); c.fill()
}
const drop = (c: C, x: number, y: number, r: number, tall: number, lean = 0) => { c.beginPath(); c.moveTo(x + lean, y - tall); c.bezierCurveTo(x + r * 0.5 + lean * 0.4, y - tall * 0.55, x + r, y - r * 1.1, x + r, y - r * 0.1); c.arc(x, y - r * 0.1, r, 0, Math.PI); c.bezierCurveTo(x - r, y - r * 1.1, x - r * 0.4 + lean * 0.4, y - tall * 0.5, x + lean, y - tall); c.fill() }
/** One print of a paw. */
function print(c: C, x: number, y: number, r: number, turn: number) {
  c.save(); c.translate(x, y); c.rotate(turn); c.beginPath(); c.ellipse(0, 0, r, r * 0.82, 0, 0, 7); c.fill()
  for (let i = -2; i <= 2; i++) { c.beginPath(); c.ellipse(i * r * 0.52, -r * (1.42 - 0.13 * i * i), r * 0.23, r * 0.44, i * 0.22, 0, 7); c.fill() }
  c.restore()
}
function land(c: C, w: number, h: number, card: Card, sec: number, still: boolean) {
  const l = LOOKS[card.theme], u = Math.min(w, h), t = still ? 3 : sec, k = still ? 1 : out(sec / 1.1), theme = card.theme
  c.fillStyle = l.back; c.fillRect(0, 0, w, h)
  const sun = { x: w * (w > h ? 0.8 : 0.76), y: h * 0.71 - k * u * 0.1, r: u * (w > h ? 0.27 : 0.3) }
  c.fillStyle = l.sun
  if (theme === 'night') { c.beginPath(); c.arc(sun.x, sun.y - u * 0.2, sun.r * 0.5, 0, 7); c.fill(); c.fillStyle = l.back; c.beginPath(); c.arc(sun.x - sun.r * 0.24, sun.y - u * 0.2 - sun.r * 0.1, sun.r * 0.5, 0, 7); c.fill(); c.fillStyle = l.sun; for (let i = 0; i < 46; i++) { const r = u * 0.0032 * (0.5 + some(i)) * (still ? 1 : 0.75 + 0.35 * Math.sin(t * 1.7 + i * 2)); c.beginPath(); c.arc(some(i + 60) * w, some(i + 120) * h * 0.6, r, 0, 7); c.fill() } }
  else if (!card.days) { c.beginPath(); c.arc(sun.x, sun.y, sun.r, 0, 7); c.fill() }
  const rise = (i: number) => (1 - (still ? 1 : out((sec - 0.1 * i) / 1))) * h * 0.28, slide = still ? 0 : t * 0.008
  if (theme === 'water') for (let i = 0; i < 3; i++) { // waves of paper
    const base = h * (0.74 + 0.085 * i) + rise(i), long = u * (0.3 + 0.05 * i), high = u * 0.034; c.fillStyle = l.hills[i]!; c.beginPath(); c.moveTo(0, h)
    for (let x = 0; x <= w + 12; x += 12) c.lineTo(x, base - high * Math.abs(Math.sin((x / long + (i % 2 ? -1 : 1) * t * 0.16 + i) * Math.PI)))
    c.lineTo(w + 12, h); c.closePath(); c.fill()
  } else for (let i = 0; i < 3; i++) hill(c, w, h, h * (0.8 + 0.075 * i) + rise(i), h * (0.16 - 0.02 * i), i * 2.1 + theme.length * 1.7 + (card.big.length % 7), l.hills[i]!, slide * (i + 1))
  if (theme === 'fire') { const x = w * (w > h ? 0.8 : 0.74), y = h * 0.885 + rise(1); for (const [i, s] of [1, 0.66, 0.36].entries()) { c.fillStyle = [l.hills[0], l.sun, l.ink][i]!; const f = still ? 0 : Math.sin(t * (7 + i * 2.1) + i); drop(c, x + (i - 1) * u * 0.012, y, u * 0.12 * s, u * (0.36 + 0.02 * f) * s, u * 0.018 * f) } c.fillStyle = l.sun; for (let i = 0; i < 12; i++) { const a = ((still ? some(i + 5) : t * (0.14 + 0.12 * some(i)) + some(i + 5)) % 1); c.globalAlpha = 1 - a; c.beginPath(); c.arc(x + (some(i + 9) - 0.5) * u * 0.34 + Math.sin(a * 7 + i) * u * 0.02, y - u * 0.18 - a * h * 0.5, u * 0.005 * (1.4 - a), 0, 7); c.fill() } c.globalAlpha = 1 }
  if (theme === 'snow') { c.fillStyle = '#ffffff'; for (let i = 0; i < 80; i++) { const y = ((some(i) + (still ? 0 : t * (0.03 + 0.04 * some(i + 7)))) % 1) * h, x = some(i + 200) * w + Math.sin(y / h * 6 + i) * u * 0.02; c.beginPath(); c.arc(x, y, u * (0.003 + 0.006 * some(i + 90)), 0, 7); c.fill() } }
  if (theme === 'leaf' || theme === 'moss') for (let i = 0; i < 9; i++) { // leaves in the wind
    const a = (some(i + 3) + (still ? 0 : t * (0.035 + 0.03 * some(i + 31)))) % 1, x = (some(i + 44) + a * 0.22) * w, y = h * (0.45 + 0.5 * a), r = u * (0.014 + 0.013 * some(i + 8))
    c.save(); c.translate(x, y); c.rotate(some(i) * 6 + (still ? 0 : t * (0.5 + some(i)))); c.fillStyle = l.hills[i % 3]!; c.globalAlpha = Math.min(1, 5 * a, 5 * (1 - a)); c.beginPath(); c.moveTo(-r * 1.7, 0); c.quadraticCurveTo(0, -r * 1.3, r * 1.7, 0); c.quadraticCurveTo(0, r * 1.3, -r * 1.7, 0); c.fill(); c.restore()
  }
  if (card.kind === 'number' && theme !== 'water' && theme !== 'snow') { // somebody went this way
    c.fillStyle = l.sun
    const r = u * 0.017, n = Math.floor(w / (r * 4.6)), many = still ? n : Math.floor(sec * 5)
    for (let i = 0; i < Math.min(n, many); i++) { const x = r * 2 + i * r * 4.6, up = Math.sin(i * 0.34) * u * 0.02; print(c, x, h * 0.945 - up + (i % 2 ? r * 1.7 : -r * 1.1), r, 1.45) }
  }
}

/** The real land behind the words, darker and in the colour of the card where the words stand. */
function over(c: C, w: number, h: number, from: number, full: number, dark: string) {
  const g = c.createLinearGradient(0, h * from, 0, h * full)
  g.addColorStop(0, `${dark}00`); g.addColorStop(1, `${dark}f2`)
  c.fillStyle = g; c.fillRect(0, h * from, w, h * (1 - from))
}

export type Extra = { world?: CanvasImageSource; clear?: boolean; still?: boolean; rate?: number; drawing?: HTMLCanvasElement; foot?: string; top?: number; bottom?: number; right?: number } // clear: the real land lies under this canvas. rate: how fast the time goes. top, bottom: pixels that the buttons take. right: pixels that the list takes
/** Draws a card at a second of its life. */
export function paintCard(c: C, whole: number, h: number, card: Card, sec: number, o: Extra = {}) {
  const w = whole - (o.right ?? 0), l = LOOKS[card.theme], u = Math.min(w, h), tall = h > w, still = !!o.still, t = still ? 9 : sec, x = tall ? w * 0.075 : Math.max(w * 0.07, u * 0.08), wide = tall ? w - 2 * x : Math.min(w * 0.68, w - 2 * x), top = Math.max(o.top ?? 0, h * (tall ? 0.1 : 0.09)) + u * 0.015, foot = h - Math.max(o.bottom ?? 0, h * 0.05)
  c.save()
  const real = card.kind === 'shot' || !!card.shot
  if (real) { if (o.world) c.drawImage(o.world, 0, 0, whole, h); else c.clearRect(0, 0, whole, h) } else land(c, whole, h, card, sec, still)
  const small = u * (tall ? 0.043 : 0.036)
  if (card.kind === 'shot') {
    // One line of words on a strip of paper, and the hour on a small one.
    const pad = u * 0.034, t1 = fit(c, card.big, (tall ? wide : Math.min(wide, w * 0.6)) - 2 * pad, h * 0.24, u * (tall ? 0.082 : 0.068), heavy, 1.08), k = out((t - 0.7) / 0.6)
    c.font = heavy(t1.size)
    const box = Math.max(...t1.lines.map(s => c.measureText(s).width)) + 2 * pad, y = foot - t1.high - 2 * pad - (tall ? h * 0.03 : 0), left = x - (1 - k) * (box + x + 20)
    c.fillStyle = l.back; c.fillRect(left, y, box, t1.high + 2 * pad)
    c.save(); c.beginPath(); c.rect(left, y, box, t1.high + 2 * pad); c.clip(); lines(c, t1, left + pad, y + pad, l.ink, still ? 9 : t - 1, 1.08); c.restore()
    c.font = plain(small)
    const label = `${card.top}${(o.rate ?? 1) > 1.5 ? `   ${Math.round(o.rate!)} times as fast` : ''}`, lw = c.measureText(label).width + 1.3 * pad
    c.fillStyle = l.hills[2]; c.fillRect(left, y - small * 1.85, lw, small * 1.85)
    c.fillStyle = card.theme === 'snow' ? '#fff' : l.sun; c.textBaseline = 'middle'; c.fillText(label, left + pad * 0.65, y - small * 0.9)
    return c.restore()
  }
  if (real) {
    // The first and the last card: the land itself, and large words.
    const dark = l.hills[2], end = card.kind === 'end'
    over(c, whole, h, end ? 0.26 : 0.34, end ? 0.86 : 0.94, dark)
    const big = fit(c, card.big, tall ? wide : w * (end ? 0.56 : 0.72), h * (end ? (tall ? 0.24 : 0.34) : 0.34), u * (tall ? 0.165 : 0.15), heavy, 0.98), sub = card.small ? small * 1.7 : 0
    const size = small * 1.02, rows = card.rows ?? [], gap = size * 1.62, low = tall ? rows.length * gap + small * 0.8 : 0, y = foot - low - sub - big.high - (o.foot ? small * 1.9 : 0)
    c.font = plain(small * 1.05); c.fillStyle = l.sun; c.textBaseline = 'alphabetic'; c.globalAlpha = out(t / 0.5); c.fillText(card.top, x, y - small * 0.7); c.globalAlpha = 1
    lines(c, big, x, y, '#fffaf0', still ? 9 : t - 0.15, 0.98)
    c.globalAlpha = out((t - 0.7) / 0.6); c.fillStyle = '#fffaf0'; c.font = plain(small)
    if (card.small) c.fillText(card.small, x, y + big.high + small * 1.35)
    rows.forEach((r, i) => { c.globalAlpha = out((t - 0.6 - 0.12 * i) / 0.5); c.font = plain(size); const ry = tall ? y + big.high + sub + small * 0.8 + (i + 0.72) * gap : foot - (rows.length - i - 0.55) * gap - (o.foot ? small * 1.9 : 0), rx = tall ? x : w * 0.66; c.fillStyle = l.sun; print(c, rx + size * 0.3, ry - size * 0.22, size * 0.2, 0.2); c.fillStyle = '#fffaf0'; c.fillText(r.name, rx + size * 1.05, ry, w - rx - size - x * 0.5) })
    c.globalAlpha = 1
    if (o.foot) { c.font = plain(small * 0.86); c.font = plain(small * 0.86 * Math.min(1, (w - 2 * x) / c.measureText(o.foot).width)); c.fillStyle = '#fffaf0cc'; c.fillText(o.foot, x, foot) }
    return c.restore()
  }

  // ---- a card of paper
  const kick = fit(c, card.top, wide, small * 2.6, small * 1.15, plain, 1.2)
  lines(c, kick, x, top, l.soft, t, 1.2)
  let y = top + kick.high + u * 0.03
  if (card.kind === 'drawing') {
    const side = tall ? wide : Math.min(w * 0.5, (h * 0.66 * 4) / 3), high = side * 0.75, k = out((t - 0.2) / 0.7)
    c.save(); c.translate(tall ? w / 2 : x + side / 2, y + high / 2 + (tall ? h * 0.06 : 0) + (1 - k) * h); c.rotate(-0.035 + (1 - k) * 0.2)
    c.fillStyle = '#00000030'; c.fillRect(-side / 2 + u * 0.012, -high / 2 + u * 0.016, side, high)
    c.fillStyle = '#efe6d2'; c.fillRect(-side / 2, -high / 2, side, high)
    if (o.drawing) c.drawImage(o.drawing, -side / 2, -high / 2, side, high)
    c.restore()
    return c.restore()
  }
  if (card.kind === 'number') {
    // The number counts up. The unit stays where it is.
    const m = /^([\d.,]+)(.*)$/.exec(card.big), k = out((t - 0.2) / 1.3), end = m ? Number(m[1]!.replace(/,/g, '')) : 0, dots = m?.[1]!.split('.')[1]?.length ?? 0
    const now = m && k < 1 ? `${(end * k).toLocaleString('en', { minimumFractionDigits: dots, maximumFractionDigits: dots })}${m[2]}` : card.big, big = fit(c, card.big.replaceAll(' ', '\u00a0'), tall ? wide : w * 0.86, h * (tall ? 0.3 : 0.44), u * (tall ? 0.34 : 0.42), heavy, 0.94)
    if (big.lines.length === 1) { c.font = heavy(big.size); c.fillStyle = l.ink; c.textBaseline = 'alphabetic'; c.globalAlpha = out(t / 0.3); c.fillText(now, x - big.size * 0.03, y + big.size * 0.8); c.globalAlpha = 1 } else lines(c, big, x, y, l.ink, t - 0.1, 0.94)
    y += big.high + u * 0.03
    if (card.small) lines(c, fit(c, card.small, tall ? wide : w * 0.6, h * 0.2, u * (tall ? 0.064 : 0.052), plain, 1.18), x, y, l.ink, t - 1, 1.18)
    return c.restore()
  }
  if (card.kind === 'quote') {
    const big = fit(c, card.big, tall ? wide : w * 0.7, h * 0.52, u * (tall ? 0.115 : 0.1), hand, 1.2)
    y += u * 0.02; lines(c, big, x, y, l.ink, t - 0.15, 1.2)
    if (card.small) lines(c, fit(c, card.small, wide, small * 3, small, plain, 1.2), x, y + big.high + u * 0.045, l.soft, t - 0.9, 1.2)
    return c.restore()
  }
  const rows = card.rows ?? [], has = rows.length || card.days?.length, big = fit(c, card.big, tall ? wide : w * (has ? 0.8 : 0.78), h * (has ? (tall ? 0.2 : 0.21) : 0.42), u * (tall ? 0.15 : has ? 0.12 : 0.17), heavy, 1)
  lines(c, big, x, y, l.ink, t - 0.12, 1)
  y += big.high + u * 0.035
  if (rows.length) {
    const high = Math.min(small * 2.15, (h * (tall ? 0.72 : 0.76) - y) / rows.length), size = Math.min(small * 1.22, high * 0.6), width = tall ? wide : Math.min(w * 0.56, u * 0.95)
    rows.forEach((r, i) => {
      const k = out((t - 0.5 - 0.13 * i) / 0.55), by = y + (i + 0.68) * high
      c.globalAlpha = k; c.fillStyle = l.ink; c.textBaseline = 'alphabetic'
      c.font = heavy(size); const nw = r.n ? c.measureText(r.n).width : 0
      if (r.n) c.fillText(r.n, x + width - nw, by)
      c.font = plain(size)
      const names = wrap(c, r.name, width - nw - size); c.fillText(names.length > 1 ? `${names[0]!}...` : r.name, x + (1 - k) * u * 0.05, by, width - nw - size * 0.5)
      c.globalAlpha = 0.28 * k; c.fillRect(x, y + (i + 1) * high - 1, width, Math.max(1, u * 0.002)); c.globalAlpha = 1
    })
    return c.restore()
  }
  if (card.days?.length) {
    // One bar for each day, all from the same ground. The longest one has a colour of its own, and the headline names it.
    const n = card.days.length, most = Math.max(1, ...card.days.map(d => d.n)), width = tall ? wide : w * 0.62, high = h * (tall ? 0.3 : 0.32), base = y + high + small * 1.4, step = width / n, gap = Math.max(2, step * 0.22), bar = Math.min(step - gap, u * 0.05)
    c.fillStyle = `${l.back}`; c.globalAlpha = 0.82; c.fillRect(0, base - high * 0.02, 0, 0); c.globalAlpha = 1
    card.days.forEach((d, i) => { const k = out((t - 0.4 - (0.7 * i) / n) / 0.6), bh = Math.max(2, (d.n / most) * high * k), bx = x + i * step + (step - bar) / 2; c.fillStyle = d.n === most ? l.sun : l.soft; c.beginPath(); c.roundRect(bx, base - bh, bar, bh, [Math.min(bar / 2, u * 0.006), Math.min(bar / 2, u * 0.006), 0, 0]); c.fill() })
    c.fillStyle = l.ink; c.fillRect(x, base, width, Math.max(1, u * 0.002))
    c.font = plain(small * 0.86); c.textBaseline = 'alphabetic'; c.fillText(card.days[0]!.name, x, base + small * 1.2); if (n > 1) { const last = card.days.at(-1)!.name; c.fillText(last, x + width - c.measureText(last).width, base + small * 1.2) }
    return c.restore()
  }
  if (card.small) lines(c, fit(c, card.small, tall ? wide : w * 0.6, h * 0.24, u * (tall ? 0.062 : 0.05), plain, 1.2), x, y, l.ink, t - 0.6, 1.2)
  c.restore()
}
/** The words of a card, for who listens. */
export const spoken = (card: Card): string => [card.top, card.big, card.small, ...(card.rows ?? []).map(r => [r.name, r.n].filter(Boolean).join(': '))].filter(Boolean).join('. ').replace(/([.!?"])\. /g, '$1 ')
