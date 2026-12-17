import { createReadStream } from 'node:fs'
import { findUploadedMedia } from '../../utils/adminMedia'

export default defineEventHandler(async event => {
  const media = await findUploadedMedia(getRouterParam(event, 'name', { decode: true }) || '')
  if (!media) throw createError({ status: 404, statusText: 'Media not found' })

  setHeader(event, 'cache-control', 'public, max-age=0, must-revalidate')
  setHeader(event, 'x-content-type-options', 'nosniff')
  if (media.meta.type === 'image/svg+xml') setHeader(event, 'content-security-policy', 'sandbox')

  return serveStatic(event, {
    indexNames: [],
    getMeta: () => media.meta,
    getContents: () => createReadStream(media.path)
  })
})
