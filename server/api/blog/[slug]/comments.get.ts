export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug') || ''

  setHeader(event, 'cache-control', 'private, no-store')
  await readReadableArticleSource(event, slug)

  const commentsBySlug = await readComments()

  return (commentsBySlug[slug] || [])
    .filter((comment) => comment.status === 'published')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
})
