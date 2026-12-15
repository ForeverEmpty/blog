import { createReadStream } from 'node:fs'
import { findUploadedImage } from '../../utils/adminMedia'

export default defineEventHandler(async event => {
  const image = await findUploadedImage(getRouterParam(event, 'name', { decode: true }) || '')
  if (!image) throw createError({ status: 404, statusText: 'Image not found' })

  setHeader(event, 'cache-control', 'public, max-age=0, must-revalidate')
  setHeader(event, 'x-content-type-options', 'nosniff')
  if (image.meta.type === 'image/svg+xml') setHeader(event, 'content-security-policy', 'sandbox')

  return serveStatic(event, {
    indexNames: [],
    getMeta: () => image.meta,
    getContents: () => createReadStream(image.path)
  })
})
