/**
 * Each test file that makes folders imports this, or home.ts, which does. So a single file that comes to its end leaves nothing behind either, also when a test fails: node --test test/x.test.ts.
 * One that a signal stops leaves its folder. Only npm test clears that too, because it waits outside.
 */
import { ownTmp } from '../tools/tmp.ts'

process.on('exit', ownTmp('t-'))
