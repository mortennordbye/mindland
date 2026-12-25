/** What happens after a fault in our code. The program goes on where that is safe, and the log says what broke and where. */

/** goOn is on only in the real program. In a test or a trial a fault comes out as it is, so that somebody sees it. */
export const faults = { goOn: false }

/** What broke, and the first line of our own code where it did. */
export function faultIn(e: unknown): string {
  if (!(e instanceof Error)) return String(e)
  const at = e.stack?.split('\n').map(l => /\/(src\/[^)]+)/.exec(l)?.[1]).find(Boolean)
  return `${e.name}: ${e.message}${at ? ` at ${at}` : ''}`
}
