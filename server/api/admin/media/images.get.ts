import { readMediaAssets } from '../../../utils/adminMedia'

export default defineEventHandler(async () => {
  const images = await readMediaAssets({ type: 'image', includeUsage: false })
  return images.map(({ name, url }) => ({ name, url }))
})
