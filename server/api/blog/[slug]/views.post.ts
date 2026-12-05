export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug') || ''
  const source = await findArticleSource(slug)
  const article = source?.article

  if (!article || !isArticlePublic(article)) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Article Not Found'
    })
  }

  const forwardedFor = getRequestHeader(event, 'x-forwarded-for')?.split(',')[0]?.trim()
  const ip = getRequestIP(event, { xForwardedFor: true }) || forwardedFor || 'unknown'
  const userAgent = getRequestHeader(event, 'user-agent') || 'unknown'
  const visitorKey = createViewVisitorKey(slug, ip, userAgent)
  return recordArticleView(slug, visitorKey, article.views)
})
