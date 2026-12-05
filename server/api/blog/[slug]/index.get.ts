import { isAiSummaryEnabled } from '../../../utils/aiSummarySettings'
import type { PublicArticleDetail } from '../../../utils/publicArticles'

export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'private, max-age=0, must-revalidate')

  const slug = getRouterParam(event, 'slug') || ''
  const [article, aiSummaryEnabled] = await Promise.all([
    readPublicArticle(slug),
    isAiSummaryEnabled().catch(() => false)
  ])

  if (!article) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Article not found',
    })
  }

  return { ...article, aiSummaryEnabled: aiSummaryEnabled && !article.locked } satisfies PublicArticleDetail
})
