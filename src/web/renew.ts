/** A page that stays open loads itself again when the program behind it is a new one. Else a tab from yesterday shows the old window for ever. */
const KEY = 'builds'
const loaded = (): string[] => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as string[] } catch { return [] } }
/** busy: somebody would lose something now, so it waits. load: loads the page again. first: the build of this page, when it says so. */
export function renewal(busy: () => boolean, load: () => void, first?: string): { build(b?: string): void; look(): void } {
  let newest: string | undefined, done = false
  return {
    /** The build that the world names with its news. */
    build(b) { if (b) { first ??= b; newest = b } },
    look() {
      if (done || !newest || newest === first || busy()) return
      // For each build a tab does it one time, so it cannot go round and round, whatever a proxy gives out. A browser that cannot keep this does not do it.
      const had = loaded()
      if (had.includes(newest)) return
      try { sessionStorage.setItem(KEY, JSON.stringify([...had, newest].slice(-50))) } catch { return }
      done = true; load()
    },
  }
}
