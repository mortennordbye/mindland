/** npm run inventions          what he tried to invent and the land has no form for, the most wanted first. It only reads, also while he lives
 *  npm run inventions -- 10    only the first ones
 *  DATA_DIR=<folder> chooses another life. The first ones are worth a real form: a line in FORMS in src/shared/craft.ts, and a model in src/web/made.ts */
import { join } from 'node:path'
import { inventionsIn } from '../src/server/inventions.ts'
import { list, some } from '../src/shared/craft.ts'

const all = inventionsIn(process.env.DATA_DIR ?? join(import.meta.dirname, '../data')), most = Number(process.argv[2]) || all.length
if (!all.length) console.log('He has not tried to invent anything yet.')
for (const o of all.slice(0, most)) console.log(`${o.name}${o.called ? ` (now "${o.called}")` : ''}\n  tried ${o.tries}, made ${o.made}, used ${o.used}, last ${new Date(o.last).toISOString().slice(0, 16)}\n  ${o.act}: ${list(Object.entries(o.of).map(([k, n]) => some(n, k))) || 'nothing'}\n  his idea: ${o.idea || '-'}\n  answer: ${o.says}\n`)
