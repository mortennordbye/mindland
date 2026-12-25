/** For limits on time in the tests. A busy computer is slow for all, so a piece of work is held against a fixed calculation in the same run, and only the time of our own thread counts. */
const words = Array.from({ length: 4000 }, (_, i) => `a ${(i * 7919).toString(36)} thing`)
/** Numbers, words and small objects, as the work of the world is. */
function fixed(): number {
  const seen = new Map<string, { n: number }>(); let sum = 0
  for (let k = 0; k < 6; k++) for (const w of words) { const t = w.toUpperCase().slice(2), o = seen.get(t); if (o) o.n++; else seen.set(t, { n: k }) }
  for (let i = 0; i < 400_000; i++) sum += Math.hypot(i % 97, sum % 89) * Math.sin(i)
  return sum + seen.size
}
const FIXED = 10 // ms of the fixed calculation on a quiet laptop
/** What this thread worked for it, in ms. What other programs do in that time does not count. */
export const spent = (f: () => void) => { const from = process.threadCpuUsage(); f(); const { user, system } = process.threadCpuUsage(from); return (user + system) / 1000 }
for (let i = 0; i < 5; i++) fixed()
/** How much slower than a quiet laptop we are just now. */
export const slower = () => Math.min(...[1, 2, 3, 4, 5].map(() => spent(fixed))) / FIXED
/** How long this takes on a quiet laptop, in ms: the best of some times, each one beside the fixed calculation. after: what tidies up, and does not count. */
export function quiet(f: () => void, times = 5, after = () => {}): number {
  let best = Infinity, calm = Infinity
  for (let i = 0; i < times; i++) { calm = Math.min(calm, spent(fixed)); best = Math.min(best, spent(f)); after(); calm = Math.min(calm, spent(fixed)) }
  return best / calm * FIXED
}
