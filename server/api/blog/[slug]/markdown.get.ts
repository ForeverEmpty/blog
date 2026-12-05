import { readReadableArticleSource } from '../../../utils/publicArticles'

export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'no-store')
  const { raw } = await readReadableArticleSource(getRouterParam(event, 'slug') || '')
  return { markdown: raw }
})
