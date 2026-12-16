import { parseArticlePasswordChange } from '../../../utils/articlePasswordStore'
import { parseArticleCoverInput } from '../../../utils/adminStorage'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)

  if (typeof body?.title !== 'string' || !body.title.trim()) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Article title is required'
    })
  }

  const slug = typeof body.slug === 'string' && body.slug ? body.slug : slugify(body.title)
  const password = parseArticlePasswordChange(body.password)
  const coverUrl = parseArticleCoverInput(body.coverUrl)
  if (body.locked !== undefined && typeof body.locked !== 'boolean') {
    throw createError({ statusCode: 400, statusMessage: 'Invalid lock state' })
  }
  if (body.aiSummaryDisabled !== undefined && typeof body.aiSummaryDisabled !== 'boolean') {
    throw createError({ statusCode: 400, statusMessage: 'Invalid article AI summary setting' })
  }
  assertSafeSlug(slug)

  const forcePublish = body.forcePublish === true
  const createOnly = body.previousSlug === null
  const previousSlug = typeof body.previousSlug === 'string' && body.previousSlug ? body.previousSlug : slug
  assertSafeSlug(previousSlug)

  const existing = await readArticle(previousSlug).catch(() => null)

  if ((createOnly && existing) || (previousSlug !== slug && await findArticleSource(slug))) {
    throw createError({ statusCode: 409, statusMessage: 'Article filename already exists' })
  }

  if (existing) {
    await createArticleVersion(existing, 'article.update')
  }

  const article = await saveArticle({
    ...body,
    ...(forcePublish ? { workflowStatus: 'published', published: true, scheduledAt: '' } : {}),
    coverUrl,
    password,
    id: previousSlug,
    slug
  }, { createOnly })
  invalidatePublicArticleCache(
    previousSlug === article.slug ? article.slug : [previousSlug, article.slug]
  )
  const audit = createAdminAuditTrail(existing || undefined, article, [
    { key: 'title', label: '标题' },
    { key: 'slug', label: '文件名' },
    { key: 'description', label: '摘要' },
    { key: 'coverUrl', label: '封面' },
    { key: 'date', label: '发布日期' },
    { key: 'scheduledAt', label: '定时时间' },
    { key: 'author', label: '作者' },
    { key: 'category', label: '分类' },
    { key: 'workflowStatus', label: '工作流' },
    { key: 'published', label: '发布状态' },
    { key: 'locked', label: '锁定' },
    { key: 'pinned', label: '置顶' },
    { key: 'aiSummaryDisabled', label: '关闭 AI 总结' },
    { key: 'tags', label: '标签' },
    { key: 'markdown', label: '正文长度', format: formatAuditTextLength }
  ])

  await deleteArticleAutosave(article.slug)
  if (previousSlug !== article.slug) {
    await deleteArticleAutosave(previousSlug)
  }
  const action = existing ? (previousSlug === article.slug ? 'article.update' : 'article.rename') : 'article.create'
  const message = forcePublish ? '强制推送文章' : existing ? '更新文章' : '新增文章'
  await writeAdminLog({
    action: forcePublish ? 'article.publish.force' : action,
    targetType: 'article',
    targetId: article.slug,
    message: appendAuditSummary(`${message}：${article.title}`, audit),
    payload: withAuditPayload({
      title: article.title,
      workflowStatus: article.workflowStatus,
      scheduledAt: article.scheduledAt || null,
      published: article.published,
      locked: article.locked,
      pinned: article.pinned
    }, audit)
  })

  return article
})
