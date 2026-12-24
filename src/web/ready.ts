import { DAY, dayNumber, HOUR, hourOf } from '../shared/clock.ts'
import { SEASONS, YEAR, type Since } from '../shared/seasons.ts'
import type { Of, Story } from '../shared/story.ts'
import { keep, read } from './store.ts'
import type { Given } from './wrapped.ts'

const LONG = 1000 * 3600 // so long without this page, and it was a time away
/** The newest stories that are over at this time: their names are those of the server (shared/story.ts). */
export function newest(now: number, life: Since, dead = false): { day?: string; season?: string; name?: string } {
  const day = dayNumber(life.born, now) - (dead ? 0 : 1), n = Math.floor((now - (life.away ?? 0) - (life.born - hourOf(life.born) * HOUR)) / DAY / (YEAR / 4)) - (dead ? 0 : 1) // after his death the last day and the last season are over too
  return { ...(day > 0 && { day: `day-${day}` }), ...(n >= 0 && { season: `season-${n}`, name: SEASONS[n % 4]! }) }
}

/** The button for Wrapped, its small sign, the time of the last visit, and the link ?wrapped=day. now: his time, and whose life it is. */
export function wrappedButton(o: { now(): { now: number; life: Since; dead: boolean } | undefined; given(): Omit<Given, 'of' | 'film' | 'since' | 'seen'>; failed(): void }) {
  let was = Number(read('visit')) || 0, left = 0
  const here = () => { if (!document.hidden) keep('visit', String(Date.now())) }
  setInterval(here, 60_000); addEventListener('pagehide', here)
  document.addEventListener('visibilitychange', () => { if (document.hidden) { left = Date.now(); keep('visit', String(left)) } else if (left && Date.now() - left > LONG) { was = left; sign() } })
  const away = () => was > 0 && Date.now() - was > LONG && (left > was || performance.timeOrigin - was > LONG)
  const button = document.createElement('button'), mark = document.createElement('i')
  button.id = 'wrap'; button.append('Wrapped', mark)
  const style = document.createElement('style')
  style.textContent = '#time .ways { flex-wrap: wrap; gap: 0 14px } #time .ways #wrap { background: #d9a86c; color: #2b1a0c; font-weight: 600; text-decoration: none; border-radius: 6px; padding: 3px 10px } #wrap i { font-style: normal; font-size: 12px; background: #7a2418; color: #fff3dc; border-radius: 5px; padding: 1px 6px; margin-left: 7px } #wrap i:empty { display: none }'
  document.head.append(style)
  /** A small sign when there is one that this browser has not shown yet. */
  function sign() {
    const n = o.now(), all = n && newest(n.now, n.life, n.dead), day = !!all?.day && read('wrapped day') !== all.day, season = !!all?.season && read('wrapped season') !== all.season
    mark.textContent = season ? `his ${all.name}` : day ? 'new' : ''
    button.title = season ? `His ${all.name} is over. See it in two minutes` : day ? 'A day of his is over. See it in a minute' : 'His day, his season and his year, in a minute or two'
  }
  setInterval(sign, 20_000)
  const show = async (of: Of, film = false, n?: number) => {
    const path = '/wrapped.js', page = await (import(path) as Promise<{ default(o: Given): void }>).catch(() => null)
    if (!page) return o.failed()
    page.default({ ...o.given(), of, film, ...(n !== undefined && { n }), ...(away() && { since: was }), seen: (s: Story) => { if (!s.id.endsWith('-part')) keep(`wrapped ${s.of}`, s.id); sign() } })
  }
  button.onclick = () => { const n = o.now(), all = n && newest(n.now, n.life, n.dead); void show(all?.season && read('wrapped season') !== all.season ? 'season' : away() && Date.now() - was > DAY ? 'away' : 'day') }
  addEventListener('wrapped', e => { const { of, film } = (e as CustomEvent<{ of: Of; film?: boolean }>).detail; void show(of, film) }) // from the page behind the scenes
  return { button, sign, link(params: URLSearchParams) { const of = params.get('wrapped'); if (of !== null) void show((['day', 'away', 'season', 'year'].includes(of) ? of : 'day') as Of, false, /^\d{1,6}$/.test(params.get('n') ?? '') ? Number(params.get('n')) : undefined) } }
}
