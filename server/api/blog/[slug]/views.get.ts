export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug') || ''
  assertSafeSlug(slug)
  const article = await readArticle(slug).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error
    return null
  })

  const access = article && await getArticleAccess(event, article)
  if (!article || (access !== 'public' && access !== 'unlocked')) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Article Not Found'
    })
  }

  return { slug, views: article.views }
})
