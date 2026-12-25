/** node tools/pack-garden.ts   A step of npm run build: writes the models of the garden into dist in the form that is a third smaller on its way. See src/web/packed.ts. */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pack } from '../src/web/packed.ts'

const root = join(import.meta.dirname, '..'), b = readFileSync(join(root, 'assets/garden.bin'))
writeFileSync(join(root, 'dist/garden.bin'), Buffer.from(pack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))))
