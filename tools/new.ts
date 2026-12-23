/** just new [number]   Makes a new world in its own folder worlds/<number>. Without a number it takes one by chance.
 *  Before that, two lives with good sense and without Claude live there for a year. When one of them dies, the number is refused.
 *  It never touches a world that is there already. */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { anyNumber, LAND_FILE, landOf } from '../src/server/newland.ts'

const root = join(import.meta.dirname, '..'), worlds = process.env.WORLDS_DIR ?? join(root, 'worlds'), asked = process.argv[2], tries = asked ? 1 : 10
/** null, or why nobody can live there. */
function unfit(seed: number): string | null {
  try { landOf(seed) } catch (e) { return (e as Error).message }
  console.log(`Two lives try the land of number ${seed}. This takes about a minute.`)
  const r = spawnSync(process.execPath, [join(root, 'tools/lives.ts'), `seed=${seed}`, 'kind=good', `count=${process.env.LIVES ?? 2}`], { encoding: 'utf8' })
  if (r.status) return r.stderr || 'The test lives did not work.'
  return / Died: 0[.,]/.test(r.stdout.split('\n').find(l => l.startsWith('==')) ?? '') ? null : `A life with good sense did not come through the winter on the land of number ${seed}.`
}
for (let i = 1; ; i++) {
  const seed = asked === undefined ? anyNumber() : Number(asked), dir = join(worlds, String(seed))
  if (existsSync(dir)) { console.error(`There is a world with the number ${seed} already: ${dir}. Nothing was changed.`); process.exit(1) }
  const why = unfit(seed)
  if (why) { console.error(why); if (i < tries) continue; process.exit(1) }
  mkdirSync(worlds, { recursive: true })
  mkdirSync(dir) // fails when it came into being in the meantime
  writeFileSync(join(dir, LAND_FILE), JSON.stringify(landOf(seed)), { flag: 'wx' })
  console.log(`\nThe world with the number ${seed} is ready. His life begins at the first start:\n\n  DATA_DIR=${dir} just dev\n`)
  break
}
