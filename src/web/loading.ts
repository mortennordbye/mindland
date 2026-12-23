/** What a visitor sees while the land loads: how far it is, and when it cannot come. */
const bar = () => document.getElementById('far') as HTMLProgressElement // asked for only when it is used: a test reads the garden without a page
/** How far all of it is, from 0 to 100. It never goes back. */
export const far = (percent: number) => { const b = bar(); b.value = Math.max(b.value, percent) }

/** A large file, with how far it is on the way from one percent to another. The world says how large it is when it is unpacked. */
export async function file(name: string, from: number, to: number): Promise<ArrayBuffer> {
  const r = await fetch(name), size = Number(r.headers.get('X-Size')), parts: Uint8Array<ArrayBuffer>[] = []
  if (!r.ok || !r.body) throw new Error(`${name}: ${r.status}`)
  let got = 0
  for (const reader = r.body.getReader(); ;) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value); got += value.length
    if (size) far(from + (to - from) * Math.min(1, got / size))
  }
  far(to)
  return new Blob(parts).arrayBuffer()
}

/** Many small things: each one that is done moves the bar. */
export function each(all: Promise<unknown>[], from: number, to: number) { let n = 0; for (const p of all) void p.then(() => far(from + ((to - from) * ++n) / all.length), () => {}) }

/** When something goes wrong before the land is there, the page says so. */
export function watchLoading() {
  const failed = () => { if (!document.body.classList.contains('here')) { document.querySelector('#loading span')!.textContent = 'The land could not be loaded. Open the page again.'; bar().hidden = true } }
  addEventListener('error', failed); addEventListener('unhandledrejection', failed)
}
