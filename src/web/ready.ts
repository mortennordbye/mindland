import { DAY, dayNumber, HOUR, hourOf } from '../shared/clock.ts'
import { SEASONS, YEAR, type Since } from '../shared/seasons.ts'
import type { Of, Story } from '../shared/story.ts'
import { keep, read } from './store.ts'
import type { Given } from './wrapped.ts'

const LONG = 1000 * 3600 // so long without this page, and it was a time away
/** The time away that nobody has read about yet, from and to. */
export type Away = { from: number; to: number }
/** The time away after this moment. visit: when the page was last open and seen, 0 for never. A new time away goes on from the old one until its story was opened, so a reload or a short look does not end it. */
export const awayNow = (had: Away | undefined, visit: number, now: number): Away | undefined => (visit > 0 && now - visit > LONG ? { from: had?.from ?? visit, to: now } : had)
const LEFT = 'since you left'
/** Does the sign speak of the time away? Then a phone has a button for it on its first screen, because the sign itself is in the menu there. */
export const isAway = (sign: string) => sign === LEFT
/** The sign on the button. His time away comes first: a season or a day that is over can wait. */
export const signOf = (away: Away | undefined, season: string | undefined, day: boolean) => (away && away.to - away.from > DAY ? LEFT : season ? `his ${season}` : day ? 'new' : '')
const savedAway = (text = read('away')): Away | undefined => { const [from = 0, to = 0] = (text ?? '').split(' ').map(Number); return from > 0 && to > from ? { from, to } : undefined }
/** The newest stories that are over at this time: their names are those of the server (shared/story.ts). */
export function newest(now: number, life: Since, dead = false): { day?: string; season?: string; name?: string } {
  const day = dayNumber(life.born, now) - (dead ? 0 : 1), n = Math.floor((now - (life.away ?? 0) - (life.born - hourOf(life.born) * HOUR)) / DAY / (YEAR / 4)) - (dead ? 0 : 1) // after his death the last day and the last season are over too
  return { ...(day > 0 && { day: `day-${day}` }), ...(n >= 0 && { season: `season-${n}`, name: SEASONS[n % 4]! }) }
}

/** The button for Wrapped, its small sign, the time of the last visit, and the link ?wrapped=day. now: his time, or when he died, and whose life it is. time: his time also then. */
export function wrappedButton(o: { now(): { now: number; time: number; life: Since; dead: boolean } | undefined; given(): Omit<Given, 'of' | 'film' | 'since' | 'seen'>; failed(): void }) {
  let away = savedAway() // for the tab in Wrapped, until the page loads again. The browser forgets it when the story was opened, and then the sign goes
  // All in his time, because the story is asked for by it, and it can be ahead of the time here. leaves: the page goes out of sight now, so there is nothing to look for.
  const here = (leaves = document.hidden) => {
    const n = o.now()?.time
    if (!n) return
    const had = savedAway(), next = leaves ? had : awayNow(had, Number(read('visit')) || 0, n)
    if (next && next !== had) { away = next; keep('away', `${next.from} ${next.to}`) }
    keep('visit', String(n)) // from now on somebody is here. With the old time, a story that is opened at once would come back
  }
  const still = () => { if (!document.hidden) here() }
  setInterval(still, 60_000); addEventListener('pagehide', still)
  document.addEventListener('visibilitychange', () => { if (document.hidden) here(); else sign() })
  const button = document.createElement('button'), mark = document.createElement('i'), first = document.getElementById('away')!
  button.id = 'wrap'; button.append('Wrapped', mark)
  const style = document.createElement('style')
  style.textContent = '#time .ways { flex-wrap: wrap; gap: 0 14px } #time .ways #wrap { background: #d9a86c; color: #2b1a0c; font-weight: 600; text-decoration: none; border-radius: 6px; padding: 3px 10px } #wrap i { font-style: normal; font-size: 12px; background: #7a2418; color: #fff3dc; border-radius: 5px; padding: 1px 6px; margin-left: 7px } #wrap i:empty { display: none }'
  document.head.append(style)
  /** A small sign when there is one that this browser has not shown yet. */
  function sign() {
    still()
    const n = o.now(), all = n && newest(n.now, n.life, n.dead), day = !!all?.day && read('wrapped day') !== all.day, season = !!all?.season && read('wrapped season') !== all.season
    mark.textContent = signOf(savedAway(), season ? all.name : undefined, day)
    first.hidden = !isAway(mark.textContent)
    button.title = isAway(mark.textContent) ? 'What he did while you were away. See it in two minutes' : season ? `His ${all.name} is over. See it in two minutes` : day ? 'A day of his is over. See it in a minute' : 'His day, his season and his year, in a minute or two'
  }
  setInterval(sign, 20_000)
  const show = async (of: Of, film = false, n?: number) => {
    const path = '/wrapped.js', page = await (import(path) as Promise<{ default(o: Given): void }>).catch(() => null)
    if (!page) return o.failed()
    page.default({ ...o.given(), of, film, ...(n !== undefined && { n }), ...(away && { since: away.from }), seen: (s: Story | null) => { if (!s || s.of === 'away') { if (away) keep('away', '') } else if (!s.id.endsWith('-part')) keep(`wrapped ${s.of}`, s.id); sign() } })
  }
  button.onclick = () => { const n = o.now(), all = n && newest(n.now, n.life, n.dead); void show(signOf(savedAway(), undefined, false) ? 'away' : all?.season && read('wrapped season') !== all.season ? 'season' : 'day') } // it opens what the sign says
  first.onclick = () => void show('away')
  addEventListener('wrapped', e => { const { of, film } = (e as CustomEvent<{ of: Of; film?: boolean }>).detail; void show(of, film) }) // from the page behind the scenes
  return { button, sign, link(params: URLSearchParams) { const of = params.get('wrapped'); if (of !== null) void show((['day', 'away', 'season', 'year'].includes(of) ? of : 'day') as Of, false, /^\d{1,6}$/.test(params.get('n') ?? '') ? Number(params.get('n')) : undefined) } }
}
