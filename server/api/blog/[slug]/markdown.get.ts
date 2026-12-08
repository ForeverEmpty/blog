import { readReadableArticleSource } from '../../../utils/publicArticles'

export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'no-store')
  const { article } = await readReadableArticleSource(getRouterParam(event, 'slug') || '')
  return { markdown: article.markdown }
})
