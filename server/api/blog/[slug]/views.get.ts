export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug') || ''
  assertSafeSlug(slug)
  const article = await readArticle(slug).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error
    return null
  })

  if (!article || !isArticlePublic(article)) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Article Not Found'
    })
  }

  return { slug, views: article.views }
})
