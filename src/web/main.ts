// One file for the window and for its workers: the server gives out only this one. A worker has no document.
import { work } from './worker.ts'
if (typeof document === 'undefined') work()
else await import('./view.ts')
