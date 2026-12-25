/** For the tests of long lives. Each small change in his life writes his whole file, as it must, and in a test of many days that is most of the time. */
import type { World } from '../src/server/world.ts'

/**
 * From now on a change alone writes nothing. An explicit save() writes as always, and so does stop(). Gives what ends it, and writes what waits.
 * Not for a test about crash, restart or saving: these need the real way.
 */
export function lateSaves(w: World): () => void {
  const { save, changed, stop } = w
  let inside = 0, waits = false
  const end = () => { Object.assign(w, { save, changed, stop }); if (waits) { waits = false; w.save() } }
  w.changed = event => { inside++; try { changed.call(w, event) } finally { inside-- } }
  w.save = () => { waits = inside > 0; if (!waits) save.call(w) }
  w.stop = () => { end(); w.stop() }
  return end
}
