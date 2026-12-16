import { isAiSummaryEnabled } from '../../../utils/aiSummarySettings'
import type { PublicArticleDetail } from '../../../utils/publicArticles'

export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'private, no-store')

  const slug = getRouterParam(event, 'slug') || ''
  const [article, aiSummaryEnabled] = await Promise.all([
    readPublicArticle(event, slug),
    isAiSummaryEnabled().catch(() => false)
  ])

  if (!article) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Article not found',
    })
  }

  const { aiSummaryDisabled, ...detail } = article

  return { ...detail, aiSummaryEnabled: aiSummaryEnabled && !aiSummaryDisabled && !detail.passwordRequired } satisfies PublicArticleDetail
})
