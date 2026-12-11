import { readFile } from 'node:fs/promises'
import { commentImagePath, isCommentImageName } from '../../utils/commentImages'

export default defineEventHandler(async (event) => {
  const name = getRouterParam(event, 'name') || ''
  if (!isCommentImageName(name)) throw createError({ statusCode: 404 })

  const image = await readFile(commentImagePath(name)).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') throw createError({ statusCode: 404 })
    throw error
  })
  setResponseHeaders(event, {
    'content-type': 'image/webp',
    'cache-control': 'public, max-age=31536000, immutable',
    'x-content-type-options': 'nosniff'
  })
  return image
})
