import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { maxArticlePasswordLength } from '~~/shared/utils/articlePassword'
import { writeAtomicFile } from './atomicFile'

type ArticlePasswordRecord = { salt: string, hash: string }
const deriveKey = (password: string, salt: string) => new Promise<Buffer>((resolveKey, reject) => {
  scrypt(password, salt, 32, { N: 2 ** 15, r: 8, p: 3, maxmem: 40 * 1024 * 1024 }, (error, key) => {
    if (error) reject(error)
    else resolveKey(key)
  })
})
export const articlePasswordDirectory = '.data/article-passwords'
export const articlePasswordRoot = () => resolve(process.cwd(), articlePasswordDirectory)
export const isArticlePasswordId = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value)
export const isArticlePasswordFile = (name: string) => /^[a-f0-9]{32}\.json$/.test(name)
const passwordPath = (id: string) => resolve(articlePasswordRoot(), `${id}.json`)

export const parseArticlePasswordChange = (value: unknown) => {
  if (value === undefined || value === null) return value
  if (typeof value !== 'string' || !value.trim() || value.length > maxArticlePasswordLength) {
    throw createError({ statusCode: 400, data: { message: `阅读密码须包含 1 至 ${maxArticlePasswordLength} 个字符。` } })
  }
  return value
}

export const readArticlePassword = async (id: unknown): Promise<ArticlePasswordRecord | null> => {
  if (!isArticlePasswordId(id)) return null

  try {
    const record = JSON.parse(await readFile(passwordPath(id), 'utf8')) as Partial<ArticlePasswordRecord> | null
    return record && typeof record.salt === 'string' && /^[a-f0-9]{32}$/.test(record.salt) &&
      typeof record.hash === 'string' && /^[a-f0-9]{64}$/.test(record.hash)
      ? { salt: record.salt, hash: record.hash }
      : null
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT' || error instanceof SyntaxError) return null
    throw error
  }
}

export const storeArticlePassword = async (password: string) => {
  const id = randomBytes(16).toString('hex')
  const salt = randomBytes(16).toString('hex')
  const hash = (await deriveKey(password, salt)).toString('hex')
  await writeAtomicFile(passwordPath(id), `${JSON.stringify({ salt, hash })}\n`, 0o600)
  return id
}

export const verifyArticlePassword = async (password: string, record: ArticlePasswordRecord) => (
  timingSafeEqual(await deriveKey(password, record.salt), Buffer.from(record.hash, 'hex'))
)
