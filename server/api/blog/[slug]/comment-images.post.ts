import { readCommentImageUpload, saveCommentImage } from '../../../utils/commentImages'
import { readReadableArticleSource } from '../../../utils/publicArticles'

export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'no-store')
  if (!useAppConfig().comments?.enabled) throw createError({ statusCode: 404 })

  await readReadableArticleSource(event, getRouterParam(event, 'slug') || '')
  return saveCommentImage(await readCommentImageUpload(event))
})
