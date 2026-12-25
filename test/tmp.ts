/** Each test file that makes folders imports this, or home.ts, which does. So a single file leaves nothing behind either: node --test test/x.test.ts. */
import { ownTmp } from '../tools/tmp.ts'

process.on('exit', ownTmp('t-'))
