import type { AdminOverviewData } from '~/types/admin'

export default defineEventHandler(async () => {
  const [articles, projects, friends] = await Promise.all([readArticles(), readProjects(), readFriends()])
  const workflowCounts: AdminOverviewData['workflowCounts'] = { draft: 0, review: 0, scheduled: 0, published: 0, archived: 0 }
  let lockedCount = 0
  let articleViews = 0

  for (const article of articles) {
    workflowCounts[article.workflowStatus] += 1
    lockedCount += Number(article.locked)
    articleViews += article.views
  }

  return {
    articleCount: articles.length,
    workflowCounts,
    lockedCount,
    articleViews,
    projectCount: projects.length,
    pendingFriendCount: friends.filter((friend) => friend.status === '待审核').length,
    latestArticles: articles.slice(0, 5).map(({ id, title, description, date, category }) => ({ id, title, description, date, category })),
    latestProjects: projects.slice(0, 5).map(({ id, name, description, category, status }) => ({ id, name, description, category, status }))
  } satisfies AdminOverviewData
})
