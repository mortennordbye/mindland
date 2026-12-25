/** node tools/loops.ts     where he goes round: the same act on the same thing with the same answer, the most frequent first. It only reads, also while he lives.
 *  DATA_DIR=<folder> chooses another life. share: which part of his acts is in a loop. No word of his and no name comes out. Days that are packed away already are not in it. */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { actsOf, loopsOf, share } from '../src/shared/loops.ts'

const file = join(process.env.DATA_DIR ?? join(import.meta.dirname, '../data'), 'journal.jsonl')
if (process.argv.length > 2 || !existsSync(file)) { console.error(process.argv.length > 2 ? 'I take no words. DATA_DIR=<folder> chooses a life.' : `There is no journal at ${file}.`); process.exit(1) }
const acts = actsOf(readFileSync(file, 'utf8').split('\n'))
console.log(JSON.stringify({ acts: acts.length, days: new Set(acts.map(a => a.day)).size, share: Math.round(share(acts) * 1000) / 1000, loops: loopsOf(acts) }, null, 1))
