import { unlockArticle } from '../../../utils/articleAccess'
import { parseArticlePasswordChange } from '../../../utils/articlePasswordStore'
import { findArticleSource } from '../../../utils/adminStorage'
import { readLimitedRequestBody } from '../../../utils/limitedRequestBody'

export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'private, no-store')
  const source = await findArticleSource(getRouterParam(event, 'slug') || '')
  if (!source) throw createError({ statusCode: 404 })

  const bytes = await readLimitedRequestBody(event, 2048, () => createError({ statusCode: 413 }))
  let input: { password?: unknown } | null
  try {
    input = JSON.parse(bytes.toString('utf8'))
  } catch {
    throw createError({ statusCode: 400, data: { message: '请输入阅读密码。' } })
  }
  const password = parseArticlePasswordChange(input?.password)
  if (!password) throw createError({ statusCode: 400, data: { message: '请输入阅读密码。' } })

  return unlockArticle(event, source.article, password)
})
