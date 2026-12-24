import type { DriveFile } from '../shared/drive.ts'

/** drive.json in the folder of his life. It is a file of him, not of the world. */
export class Drives {
  constructor(dir: string) { throw new Error('not built yet') }
  get file(): DriveFile { throw new Error('not built yet') }
  /** For World#enjoy: what this meeting gives now. */
  enjoy(name: string, much: number, now: number): number { throw new Error('not built yet') }
  did(kind: string, pleased: number, now: number): void { throw new Error('not built yet') }
  save(): void { throw new Error('not built yet') }
}
