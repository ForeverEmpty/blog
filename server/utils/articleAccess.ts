import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { isIP } from 'node:net'
import type { H3Event } from 'h3'
import { isArticlePublic } from './adminStorage'
import type { AdminArticle } from './adminStorage'
import { readArticlePassword, verifyArticlePassword } from './articlePasswordStore'

export type ArticleAccess = 'public' | 'password-required' | 'unlocked' | 'blocked'

const sessionAge = 12 * 60 * 60
const attemptWindow = 10 * 60 * 1000
const attempts = new Map<string, { count: number, expiresAt: number }>()
let pendingChecks = 0

const cookieName = (slug: string) => `chanko-article-${createHash('sha256').update(slug).digest('hex').slice(0, 20)}`
const signAccess = (event: H3Event, article: AdminArticle, hash: string, expiry: string) => (
  createHmac('sha256', String(useRuntimeConfig(event).adminSessionSecret || hash))
    .update(hash)
    .update(JSON.stringify(['article-unlock', article.slug, article.passwordId, expiry]))
    .digest('hex')
)

export const getArticleAccess = async (event: H3Event, article: AdminArticle): Promise<ArticleAccess> => {
  if (!isArticlePublic(article)) return 'blocked'
  if (!article.locked) return 'public'

  const record = await readArticlePassword(article.passwordId)
  if (!record) return 'blocked'

  const token = getCookie(event, cookieName(article.slug))
  const parts = token?.match(/^(\d{1,12})\.([a-f0-9]{64})$/)
  if (!parts || Number(parts[1]) <= Math.floor(Date.now() / 1000)) return 'password-required'

  return timingSafeEqual(Buffer.from(parts[2]!, 'hex'), Buffer.from(signAccess(event, article, record.hash, parts[1]!), 'hex'))
    ? 'unlocked'
    : 'password-required'
}

const registerAttempt = (event: H3Event, slug: string) => {
  const remote = getRequestIP(event) || 'unknown'
  const forwarded = getRequestHeader(event, 'x-real-ip') || ''
  const loopback = ['127.0.0.1', '::ffff:127.0.0.1', '::1'].includes(remote)
  const ip = loopback && isIP(forwarded) ? forwarded : remote
  const key = `${ip}:${slug}`
  const now = Date.now()
  let entry = attempts.get(key)
  if (!entry || entry.expiresAt <= now) {
    if (attempts.size >= 2048) {
      for (const [key, attempt] of attempts) if (attempt.expiresAt <= now) attempts.delete(key)
    }
    if (attempts.size >= 2048 && !attempts.has(key)) {
      throw createError({ statusCode: 429, data: { message: '解锁请求过多，请稍后重试。' } })
    }
    entry = { count: 0, expiresAt: now + attemptWindow }
    attempts.set(key, entry)
  }
  if (entry.count >= 8) throw createError({ statusCode: 429, data: { message: '尝试次数过多，请稍后重试。' } })
  entry.count += 1
  return entry
}

export const unlockArticle = async (event: H3Event, article: AdminArticle, password: string) => {
  if (!isArticlePublic(article) || !article.locked) throw createError({ statusCode: 404 })
  const record = await readArticlePassword(article.passwordId)
  if (!record) throw createError({ statusCode: 404 })

  if (pendingChecks >= 4) throw createError({ statusCode: 429, data: { message: '解锁请求过多，请稍后重试。' } })
  const attempt = registerAttempt(event, article.slug)
  pendingChecks += 1
  try {
    if (!await verifyArticlePassword(password, record)) {
      throw createError({ statusCode: 403, data: { message: '阅读密码不正确。' } })
    }
    attempt.count -= 1
  } finally {
    pendingChecks -= 1
  }

  const expiry = String(Math.floor(Date.now() / 1000) + sessionAge)
  setCookie(event, cookieName(article.slug), `${expiry}.${signAccess(event, article, record.hash, expiry)}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: getRequestURL(event, { xForwardedProto: true }).protocol === 'https:',
    path: '/',
    maxAge: sessionAge
  })
  return { unlocked: true }
}
