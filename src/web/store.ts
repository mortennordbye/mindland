/** What this browser keeps for the next visit. A browser may say no to that: then the page keeps it only while it is open. */
const here = new Map<string, string>()
export function read(key: string): string | null { try { return localStorage.getItem(key) ?? here.get(key) ?? null } catch { return here.get(key) ?? null } }
export function keep(key: string, value: string): void { here.set(key, value); try { localStorage.setItem(key, value) } catch { /* not allowed, or full */ } }
