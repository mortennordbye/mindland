/** The parts of "grow" that are on. All are off when nothing is said. Set once at the start, before the world opens. */
export const GROWS = ['drive', 'matter', 'laws', 'judge', 'ground', 'shapes', 'walls', 'needs', 'pace', 'hangs', 'learns', 'lore', 'trails', 'other', 'sprout', 'swift', 'sense', 'wise', 'pets', 'stone', 'farm', 'cart', 'birch', 'ride', 'boat', 'bees', 'plant', 'turns', 'interest', 'better', 'home', 'restless', 'cup', 'rows', 'voice', 'stirs', 'between', 'idle', 'evening', 'knack', 'quiet', 'order'] as const
export type Grow = (typeof GROWS)[number]
/** What a flag needs. */
export const NEEDS: Partial<Record<Grow, Grow[]>> = { laws: ['matter'], judge: ['laws', 'matter'], shapes: ['matter'], walls: ['matter', 'laws'], needs: ['drive'], sense: ['drive', 'needs', 'pace'], wise: ['sense', 'learns', 'lore'], pets: ['sense'], stone: ['sense', 'matter', 'laws'], farm: ['sense'], cart: ['sense'], ride: ['pets'], boat: ['sense', 'matter'], bees: ['sense'], plant: ['sense'], turns: ['sense'], interest: ['wise'], better: ['wise', 'turns'], home: ['sense'], restless: ['sense'], cup: ['sense'], rows: ['sense'], voice: ['sense'], stirs: ['sense'], between: ['sense'], idle: ['interest'], evening: ['rows', 'turns', 'wise'], knack: ['sense', 'rows'], quiet: ['sense', 'voice'], order: ['sense', 'home', 'knack', 'hangs', 'evening'] }
/** "drive,matter" to a set. Throws on a word that is no flag, and when a flag is on without what it needs. */
export function growsIn(text = ''): Set<Grow> {
  const on = new Set<Grow>()
  for (const w of text.split(',').map(w => w.trim()).filter(Boolean)) {
    if (!(GROWS as readonly string[]).includes(w)) throw new Error(`GROW: "${w}" is not one of ${GROWS.join(', ')}`)
    on.add(w as Grow)
  }
  for (const g of on) for (const n of NEEDS[g] ?? []) if (!on.has(n)) throw new Error(`GROW: "${g}" needs "${n}"`)
  return on
}
let now: ReadonlySet<Grow> = new Set()
export function setGrow(on: Iterable<Grow>): void { now = new Set(on) }
export const grows = (g: Grow): boolean => now.has(g)
/** Words that never reach him. */
export const BANNED = /\b((api|model|token|file|server|code|flag|version|schema|prompt|ai|bug|error)s?|json|data|null|undefined|nan|infinity)\b/i
/** true when a sentence may reach him: letters, spaces and . , ' only, no digit, no banned word, 4 to 200 characters, begins with a capital letter. */
export function mayReachHim(text: string): boolean { return text.length >= 4 && text.length <= 200 && /^\p{Lu}[\p{L} .,']*$/u.test(text) && !BANNED.test(text) }
