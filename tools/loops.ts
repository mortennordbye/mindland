/** The loops of one life, as JSON: DATA_DIR=/a/folder node tools/loops.ts. It only reads. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { actsOf, loopsOf, share } from '../src/shared/loops.ts'

if (import.meta.main) {
  const acts = actsOf(readFileSync(join(process.env.DATA_DIR ?? 'data', 'journal.jsonl'), 'utf8').split('\n'))
  console.log(JSON.stringify({ acts: acts.length, share: share(acts), loops: loopsOf(acts) }, null, 1))
}
