import type { AdminOverviewComments } from '~/types/admin'

export default defineEventHandler(async () => {
  const comments = await readWalineComments()

  return {
    count: comments.length,
    waitingCount: comments.filter((comment) => comment.status === 'waiting').length,
    latestComments: comments
      .sort((first, second) => second.createdAt.localeCompare(first.createdAt))
      .slice(0, 5)
      .map(({ id, status, articleSlug, url, author, content }) => ({ id, status, articleSlug, url, author, content }))
  } satisfies AdminOverviewComments
})
