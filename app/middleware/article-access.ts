import type { PublicArticleDetail } from '~~/server/utils/publicArticles'

export default defineNuxtRouteMiddleware(async (to, from) => {
  const app = useNuxtApp()
  if (import.meta.client && app.isHydrating && app.payload.serverRendered) return

  const slug = String(to.params.slug)
  const target = useArticleUnlock()
  const request = useRequestFetch()
  let article: PublicArticleDetail
  try {
    article = await request<PublicArticleDetail>(`/api/blog/${encodeURIComponent(slug)}`)
  } catch (error) {
    // Preserve the article page's existing error and 404 states.
    to.meta.articleError = error
    return
  }

  if (!article.passwordRequired) {
    // Pass this navigation's response to the page without a second request.
    to.meta.articleDetail = article
    return
  }

  if (import.meta.server || !from.matched.length) {
    if (import.meta.server) useResponseHeader('Cache-Control').value = 'private, no-store'
    return navigateTo({ path: '/blog', query: { unlock: to.fullPath } }, { replace: true })
  }

  if (target.value?.path !== to.fullPath) {
    target.value = { slug, title: article.title, path: to.fullPath }
  }
  return abortNavigation()
})
