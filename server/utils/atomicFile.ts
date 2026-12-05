import { randomUUID } from 'node:crypto'
import { mkdir, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

export const writeAtomicFile = async (path: string, data: string | Uint8Array, mode?: number) => {
  const temporaryPath = `${path}.${randomUUID()}.tmp`
  await mkdir(dirname(path), { recursive: true })

  try {
    await writeFile(temporaryPath, data, { flag: 'wx', mode })
    await rename(temporaryPath, path)
  } finally {
    await unlink(temporaryPath).catch(() => {})
  }
}
