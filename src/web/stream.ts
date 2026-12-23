/**
 * News from the world, only while this page can be seen. A browser allows 6 connections to one address,
 * and a hidden tab must not keep one, or a new tab cannot load. Gives back a function that stops it.
 * A connection can also die without a word, when the computer slept or the wifi changed. The world says "alive" every 25 seconds,
 * so a long silence means that the contact is lost.
 */
const SILENT = 60_000, LOOK = 5000
export function stream(path: string, on: Record<string, (data: string) => void>, contact: (ok: boolean) => void): () => void {
  let source: EventSource | undefined
  let again: ReturnType<typeof setTimeout> | undefined, heard = 0
  const stop = () => { clearTimeout(again); again = undefined; source?.close(); source = undefined }
  const start = () => {
    if (source || document.hidden) return
    source = new EventSource(path); heard = Date.now()
    for (const [name, take] of Object.entries(on)) source.addEventListener(name, e => { heard = Date.now(); take(e.data as string) })
    source.addEventListener('alive', () => { heard = Date.now() })
    source.onopen = () => { heard = Date.now(); contact(true) }
    source.onerror = () => {
      contact(false)
      // After an error answer, for example from a proxy, the browser does not try again by itself.
      if (source?.readyState === EventSource.CLOSED) { stop(); again = setTimeout(start, 5000) }
    }
  }
  const seen = () => (document.hidden ? stop() : start())
  const watch = setInterval(() => { if (source && Date.now() - heard > SILENT) { stop(); contact(false); start() } }, LOOK)
  document.addEventListener('visibilitychange', seen)
  start()
  return () => { clearInterval(watch); document.removeEventListener('visibilitychange', seen); stop() }
}
