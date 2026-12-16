import type { ArticlePublishCheck, ArticleWorkflowStatus, ManagedArticle, ManagedArticleAutosave, ManagedArticleVersion } from '~/types/admin'
import { getHttpErrorStatus } from '~~/shared/utils/httpError'
import { normalizeMediaUrl } from '~~/shared/utils/mediaUrl'
import type { AdminEditContext } from './types'
import { useAdminMarkdownPreview } from './useAdminMarkdownPreview'

export const useAdminArticles = ({
  adminFetch, saving, setAdminNotice, requestAdminConfirmation, pushUndoAction, isActive
}: AdminEditContext & { isActive: () => boolean }) => {
  const { searchContentItems } = useArticleSearch()

  const { data: sourceArticles, refresh: refreshSourceArticles } = useAsyncData('admin-api-articles', () =>
    adminFetch<ManagedArticle[]>('/api/admin/articles'),
    {
      server: false,
      immediate: false,
      default: () => []
    }
  )
  const { data: sourceArticleVersions, refresh: refreshSourceArticleVersions } = useAsyncData('admin-api-article-versions', () =>
    adminFetch<ManagedArticleVersion[]>('/api/admin/articles/versions').catch(() => []),
    {
      server: false,
      immediate: false,
      default: () => []
    }
  )
  const { data: sourceArticleAutosaves, refresh: refreshSourceArticleAutosaves } = useAsyncData('admin-api-article-autosaves', () =>
    adminFetch<ManagedArticleAutosave[]>('/api/admin/articles/autosaves').catch(() => []),
    {
      server: false,
      immediate: false,
      default: () => []
    }
  )

  const autosaveStatus = ref('自动保存待命')
  let autosaveTimer: number | undefined
  let pendingAutosave: Promise<void> | undefined
  let applyingSavedDraft = false
  let autosaveReady = false
  let adminScheduleCheckTimer: number | undefined
  const adminScheduleNow = ref(Date.now())
  const managedArticles = ref<ManagedArticle[]>(sourceArticles.value)
  const articleVersions = ref<ManagedArticleVersion[]>(sourceArticleVersions.value)
  const articleAutosaves = ref<ManagedArticleAutosave[]>(sourceArticleAutosaves.value)

  const articlesLoaded = ref(false)

  const selectedArticleId = ref(managedArticles.value[0]?.id || 'new')
  const draftSlug = ref(managedArticles.value[0]?.slug || 'new-article')
  const draftTitle = ref(managedArticles.value[0]?.title || '新的文章标题')
  const draftDescription = ref(managedArticles.value[0]?.description || '用于文章列表和详情页的摘要。')
  const draftCoverUrl = ref(managedArticles.value[0]?.coverUrl || '')
  const coverValidationError = computed(() => draftCoverUrl.value.trim() && !normalizeMediaUrl(draftCoverUrl.value)
    ? '请输入站内图片路径或 HTTP(S) 图片链接。'
    : '')
  const draftCategory = ref(managedArticles.value[0]?.category || '未分类')
  const draftTags = ref((managedArticles.value[0]?.tags || ['Draft']).join(', '))
  const draftDate = ref(managedArticles.value[0]?.date || new Date().toISOString().slice(0, 10))
  const toDatetimeLocalValue = (value?: string) => {
    if (!value) {
      return ''
    }

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
      return ''
    }

    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)

    return localDate.toISOString().slice(0, 16)
  }
  const fromDatetimeLocalValue = (value: string) => {
    if (!value) {
      return ''
    }

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
      return ''
    }

    const offsetMinutes = -date.getTimezoneOffset()
    const offsetSign = offsetMinutes >= 0 ? '+' : '-'
    const absoluteOffset = Math.abs(offsetMinutes)
    const offsetHours = String(Math.floor(absoluteOffset / 60)).padStart(2, '0')
    const offsetRemainderMinutes = String(absoluteOffset % 60).padStart(2, '0')

    return `${value}:00${offsetSign}${offsetHours}:${offsetRemainderMinutes}`
  }
  const nextScheduledDatetimeLocalValue = () => {
    const date = new Date(Date.now() + 60 * 60_000)
    date.setMinutes(0, 0, 0)

    return toDatetimeLocalValue(date.toISOString())
  }
  const draftScheduledAt = ref(toDatetimeLocalValue(managedArticles.value[0]?.scheduledAt))
  const draftLocked = ref(managedArticles.value[0]?.locked ?? false)
  const draftPassword = ref('')
  const removePassword = ref(false)
  const resetPassword = () => {
    draftPassword.value = ''
    removePassword.value = false
  }
  watch(draftLocked, resetPassword, { flush: 'sync' })
  const draftPinned = ref(managedArticles.value[0]?.pinned ?? false)
  const draftAiSummaryDisabled = ref(managedArticles.value[0]?.aiSummaryDisabled ?? false)
  const draftMarkdown = ref(managedArticles.value[0]?.markdown || '# 新的文章标题\n\n从这里开始写 Markdown。')
  const generatedDescription = ref('')
  const descriptionGenerating = ref(false)
  const descriptionGenerationError = ref('')
  let descriptionRequest: AbortController | undefined

  const clearGeneratedDescription = () => {
    descriptionRequest?.abort()
    descriptionRequest = undefined
    descriptionGenerating.value = false
    descriptionGenerationError.value = ''
    generatedDescription.value = ''
  }

  const generateDescription = async () => {
    if (descriptionGenerating.value || !draftMarkdown.value.trim()) return

    clearGeneratedDescription()
    const request = new AbortController()
    descriptionRequest = request
    descriptionGenerating.value = true
    try {
      const result = await adminFetch<{ description: string }>('/api/admin/articles/description', {
        method: 'POST',
        body: { title: draftTitle.value, markdown: draftMarkdown.value },
        signal: request.signal
      })
      if (!request.signal.aborted) generatedDescription.value = result.description
    } catch (error) {
      if (request.signal.aborted) return
      const response = error as { data?: { data?: { message?: string } } }
      descriptionGenerationError.value = response.data?.data?.message || '生成摘要失败，请稍后重试。'
    } finally {
      if (descriptionRequest === request) {
        descriptionRequest = undefined
        descriptionGenerating.value = false
      }
    }
  }

  const applyGeneratedDescription = () => {
    if (!generatedDescription.value) return

    draftDescription.value = generatedDescription.value
    clearGeneratedDescription()
  }

  watch([selectedArticleId, draftSlug, draftTitle, draftMarkdown], clearGeneratedDescription, { flush: 'sync' })
  onScopeDispose(clearGeneratedDescription)

  const articleSearchQuery = ref('')
  const articleCategoryFilter = ref('all')
  const articleTagFilter = ref('all')
  const articleStateFilter = ref('all')
  const draftWorkflowStatus = ref<ArticleWorkflowStatus>(managedArticles.value[0]?.workflowStatus || (managedArticles.value[0]?.published ? 'published' : 'draft'))

  const articleWorkflowOptions: {
    value: ArticleWorkflowStatus
    label: string
    description: string
  }[] = [
    { value: 'draft', label: '草稿', description: '只在后台编辑，不进入前台。' },
    { value: 'review', label: '待审核', description: '内容完成，等待发布检查或人工确认。' },
    { value: 'scheduled', label: '定时', description: '到达设定时间后进入前台。' },
    { value: 'published', label: '已发布', description: '通过检查后在前台展示。' },
    { value: 'archived', label: '已归档', description: '保留文件和历史，前台隐藏。' }
  ]
  const articleWorkflowLabelMap = Object.fromEntries(
    articleWorkflowOptions.map((option) => [option.value, option.label])
  ) as Record<ArticleWorkflowStatus, string>
  const normalizeArticleSlugInput = (value: string) => {
    const trimmed = value.trim().replace(/\.md$/i, '')
    const normalized = trimmed
      .toLowerCase()
      .replace(/['"]/g, '')
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-+|-+$/g, '')

    return normalized || 'new-article'
  }
  const getUniqueArticleSlug = (seed: string) => {
    const base = normalizeArticleSlugInput(seed)
    const usedSlugs = new Set(managedArticles.value.map((article) => article.slug))

    if (!usedSlugs.has(base)) {
      return base
    }

    for (let index = 2; index < 1000; index += 1) {
      const candidate = `${base}-${index}`

      if (!usedSlugs.has(candidate)) {
        return candidate
      }
    }

    return `${base}-${Date.now().toString(36)}`
  }
  const isScheduledArticleReady = (article: Pick<ManagedArticle, 'scheduledAt'>) => {
    if (!article.scheduledAt) {
      return false
    }

    const timestamp = Date.parse(article.scheduledAt)

    return !Number.isNaN(timestamp) && timestamp <= adminScheduleNow.value
  }
  const getArticleWorkflowStatus = (article: Pick<ManagedArticle, 'workflowStatus' | 'published' | 'scheduledAt'>): ArticleWorkflowStatus => {
    const workflowStatus = article.workflowStatus || (article.published ? 'published' : 'draft')

    return workflowStatus === 'scheduled' && isScheduledArticleReady(article) ? 'published' : workflowStatus
  }

  const { value: previewValue, pending: previewPending, error: previewError, refresh: updateMarkdownPreview } = useAdminMarkdownPreview(
    adminFetch,
    () => ({ markdown: draftMarkdown.value, title: draftTitle.value, description: draftDescription.value }),
    isActive,
    'Markdown 预览生成失败。'
  )

  const articleWorkflowCounts = computed(() => articleWorkflowOptions.reduce((counts, option) => ({
    ...counts,
    [option.value]: managedArticles.value.filter((article) => (
      getArticleWorkflowStatus(article) === option.value
    )).length
  }), {} as Record<ArticleWorkflowStatus, number>))

  const articleCategories = computed(() => (
    Array.from(new Set(managedArticles.value.map((article) => article.category).filter(Boolean))).sort()
  ))
  const articleTags = computed(() => (
    Array.from(new Set(managedArticles.value.flatMap((article) => article.tags))).filter(Boolean).sort()
  ))
  const filteredManagedArticles = computed(() => {
    const searchedArticles = articleSearchQuery.value.trim()
      ? searchContentItems(managedArticles.value, articleSearchQuery.value)
      : managedArticles.value

    return searchedArticles.filter((article) => (
      (articleCategoryFilter.value === 'all' || article.category === articleCategoryFilter.value) &&
      (articleTagFilter.value === 'all' || article.tags.includes(articleTagFilter.value)) &&
      (
        articleStateFilter.value === 'all' ||
        getArticleWorkflowStatus(article) === articleStateFilter.value ||
        (articleStateFilter.value === 'locked' && article.locked) ||
        (articleStateFilter.value === 'unlocked' && !article.locked) ||
        (articleStateFilter.value === 'pinned' && article.pinned) ||
        (articleStateFilter.value === 'unpinned' && !article.pinned)
      )
    )).sort(compareArticles)
  })
  const draftTagList = computed(() => (
    draftTags.value
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean)
  ))
  const previewArticle = computed(() => ({
    title: draftTitle.value,
    description: draftDescription.value,
    date: draftDate.value,
    scheduledAt: fromDatetimeLocalValue(draftScheduledAt.value) || undefined,
    category: draftCategory.value,
    tags: draftTagList.value
  }))
  const getMarkdownPlainText = (markdown: string) => (
    markdown
      .replace(/^---[\s\S]*?---\s*/g, '')
      .replace(/```[\s\S]*?```/g, '')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/!\[[^\]]*]\([^)]+\)/g, '')
      .replace(/\[[^\]]+]\([^)]+\)/g, '$1')
      .replace(/[#>*_~|\-[\]()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  )
  const createPublishCheck = (
    id: string,
    label: string,
    ok: boolean,
    passDetail: string,
    failDetail: string,
    severity: ArticlePublishCheck['severity'] = 'error'
  ): ArticlePublishCheck => ({
    id,
    label,
    detail: ok ? passDetail : failDetail,
    severity: ok ? 'pass' : severity
  })
  const publishChecks = computed<ArticlePublishCheck[]>(() => {
    const title = draftTitle.value.trim()
    const description = draftDescription.value.trim()
    const category = draftCategory.value.trim()
    const tags = draftTagList.value
    const markdown = draftMarkdown.value.trim()
    const plainText = getMarkdownPlainText(markdown)
    const imageMatches = Array.from(markdown.matchAll(/!\[([^\]]*)]\(([^)]+)\)/g))
    const emptyAltImages = imageMatches.filter((match) => !String(match[1] || '').trim()).length
    const today = new Date()
    const publishedDate = new Date(`${draftDate.value}T00:00:00`)
    const dateIsValid = Boolean(draftDate.value) && !Number.isNaN(publishedDate.getTime())
    const scheduledDate = new Date(draftScheduledAt.value)
    const scheduledDateIsValid = Boolean(draftScheduledAt.value) && !Number.isNaN(scheduledDate.getTime())
    const scheduledDateIsFuture = scheduledDateIsValid && scheduledDate.getTime() > today.getTime()
    const usesScheduledPublish = draftWorkflowStatus.value === 'scheduled'
    const willEnterPublicCollection = draftWorkflowStatus.value === 'published' || usesScheduledPublish
    const willEnterFeeds = willEnterPublicCollection && draftLocked.value !== true
    const dateNotTooFuture = dateIsValid
      ? usesScheduledPublish || publishedDate.getTime() <= today.getTime() + 1000 * 60 * 60 * 24
      : false
    const normalizedSlug = normalizeArticleSlugInput(draftSlug.value)
    const slugIsValid = /^[a-z0-9-]+$/i.test(normalizedSlug)
    const duplicateSlug = managedArticles.value.some((article) => (
      article.slug === normalizedSlug && article.id !== selectedArticleId.value
    ))

    return [
      createPublishCheck(
        'title',
        '标题',
        title.length >= 4 && title.length <= 80,
        `标题长度 ${title.length}，适合展示。`,
        '标题需要 4-80 个字符，避免过短或在列表中难以换行。'
      ),
      createPublishCheck(
        'description',
        '摘要',
        description.length >= 30 && description.length <= 180,
        `摘要长度 ${description.length}，适合 SEO 和列表展示。`,
        '摘要建议 30-180 个字符，发布前需要补齐。'
      ),
      createPublishCheck(
        'taxonomy',
        '分类与标签',
        Boolean(category) && tags.length > 0,
        `${category} / ${tags.length} 个标签。`,
        '需要设置分类，并至少添加 1 个标签。'
      ),
      createPublishCheck(
        'date',
        '发布日期',
        dateIsValid && dateNotTooFuture,
        `发布日期为 ${draftDate.value}。`,
        dateIsValid ? '发布日期超过明天，请确认是否需要定时发布。' : '发布日期无效。',
        dateIsValid ? 'warning' : 'error'
      ),
      ...(usesScheduledPublish
        ? [
            createPublishCheck(
              'scheduled-at',
              '定时发布时间',
              scheduledDateIsValid && scheduledDateIsFuture,
              `将在 ${draftScheduledAt.value.replace('T', ' ')} 后公开。`,
              scheduledDateIsValid ? '定时发布时间需要晚于当前时间。' : '请选择定时发布时间。',
              'error'
            )
          ]
        : []),
      createPublishCheck(
        'body',
        '正文内容',
        plainText.length >= 300,
        `正文约 ${plainText.length} 个纯文本字符。`,
        '正文少于 300 个纯文本字符，可能不适合正式发布。',
        'warning'
      ),
      createPublishCheck(
        'heading',
        '正文结构',
        /^#{2,3}\s+\S+/m.test(markdown),
        '正文包含二级或三级标题，结构可扫描。',
        '建议至少包含一个二级或三级标题，方便阅读和目录定位。',
        'warning'
      ),
      createPublishCheck(
        'image-alt',
        '图片替代文本',
        emptyAltImages === 0,
        imageMatches.length > 0 ? `${imageMatches.length} 张图片均包含替代文本。` : '未检测到普通 Markdown 图片。',
        `${emptyAltImages} 张 Markdown 图片缺少替代文本。`,
        'warning'
      ),
      createPublishCheck(
        'filename-format',
        '文件名格式',
        slugIsValid,
        `文件名将保存为 ${normalizedSlug}.md。`,
        '文件名只能包含英文字母、数字和短横线。'
      ),
      createPublishCheck(
        'duplicate-filename',
        '重复文件名',
        !duplicateSlug,
        '未发现同名文件。',
        `content/blog/${normalizedSlug}.md 已存在，请先调整文件名。`,
        'error'
      ),
      createPublishCheck(
        'seo-title',
        'SEO 标题',
        title.length >= 6 && title.length <= 70,
        `标题长度 ${title.length}，适合搜索结果展示。`,
        'SEO 标题建议 6-70 个字符，避免搜索结果截断或语义不足。',
        'warning'
      ),
      createPublishCheck(
        'seo-description',
        'SEO 摘要',
        description.length >= 30 && description.length <= 160,
        `摘要长度 ${description.length}，适合作为页面 description 与订阅摘要。`,
        'SEO 摘要建议 30-160 个字符，发布后会用于页面 description 与订阅摘要。',
        'warning'
      ),
      createPublishCheck(
        'seo-public-entry',
        '搜索索引入口',
        willEnterPublicCollection,
        draftLocked.value
          ? '文章列表会显示标题和摘要。凭密码可阅读正文，未设置密码时禁止访问。'
          : '保存后会进入公开文章集合，并可被 sitemap 收录。',
        '只有已发布文章，或到达定时时间的定时文章，才会进入公开文章集合与 sitemap。',
        'error'
      ),
      createPublishCheck(
        'feed-entry',
        '订阅源入口',
        willEnterFeeds,
        '保存后会进入 RSS、Atom 和 JSON Feed；OPML 会继续指向这些订阅源。',
        draftLocked.value
          ? '锁定文章不会进入 RSS、Atom 和 JSON Feed，请确认订阅端是否需要看到这篇文章。'
          : '只有已发布文章，或到达定时时间的定时文章，才会进入 RSS、Atom 和 JSON Feed。',
        willEnterPublicCollection ? 'warning' : 'error'
      )
    ]
  })
  const blockingPublishChecks = computed(() => publishChecks.value.filter((check) => check.severity === 'error'))
  const warningPublishChecks = computed(() => publishChecks.value.filter((check) => check.severity === 'warning'))

  const selectArticle = (article: ManagedArticle) => {
    resetPassword()
    selectedArticleId.value = article.id
    draftSlug.value = article.slug
    draftTitle.value = article.title
    draftDescription.value = article.description
    draftCoverUrl.value = article.coverUrl || ''
    draftCategory.value = article.category
    draftTags.value = article.tags.join(', ')
    draftDate.value = article.date
    draftScheduledAt.value = toDatetimeLocalValue(article.scheduledAt)
    draftWorkflowStatus.value = getArticleWorkflowStatus(article)
    draftLocked.value = article.locked
    draftPinned.value = article.pinned
    draftAiSummaryDisabled.value = article.aiSummaryDisabled ?? false
    draftMarkdown.value = article.markdown || `# ${article.title}\n\n${article.description}`
  }

  const createArticle = () => {
    resetPassword()
    selectedArticleId.value = 'new'
    draftSlug.value = getUniqueArticleSlug('new-article')
    draftTitle.value = '新的文章标题'
    draftDescription.value = '用于文章列表和详情页的摘要。'
    draftCoverUrl.value = ''
    draftCategory.value = '未分类'
    draftTags.value = 'Draft'
    draftDate.value = new Date().toISOString().slice(0, 10)
    draftScheduledAt.value = ''
    draftWorkflowStatus.value = 'draft'
    draftLocked.value = false
    draftPinned.value = false
    draftAiSummaryDisabled.value = false
    draftMarkdown.value = '# 新的文章标题\n\n从这里开始写 Markdown。'
  }

  const replaceArticle = (article: ManagedArticle, previousId = article.id) => {
    const index = managedArticles.value.findIndex((item) => item.id === previousId)

    if (index >= 0) {
      managedArticles.value[index] = article
    } else {
      managedArticles.value.unshift(article)
    }

    managedArticles.value = managedArticles.value.filter((item, itemIndex, articles) => (
      articles.findIndex((articleItem) => articleItem.id === item.id) === itemIndex
    ))
  }

  const refreshArticles = async () => {
    const firstLoad = !articlesLoaded.value
    await refreshSourceArticles()
    const articles = sourceArticles.value || []

    managedArticles.value = articles
    articlesLoaded.value = true

    if ((firstLoad || selectedArticleId.value !== 'new') && !articles.some((article) => article.id === selectedArticleId.value)) {
      if (articles[0]) {
        selectArticle(articles[0])
      } else {
        selectedArticleId.value = 'new'
      }
    }
  }

  const refreshArticleReliability = async () => {
    try {
      await Promise.all([
        refreshSourceArticleVersions(),
        refreshSourceArticleAutosaves()
      ])

      articleVersions.value = sourceArticleVersions.value || []
      articleAutosaves.value = sourceArticleAutosaves.value || []
    } catch {
      autosaveStatus.value = '可靠性记录读取失败，请检查后台数据库'
    }
  }

  const buildDraftPayload = (workflowStatus = draftWorkflowStatus.value) => {
    const current = managedArticles.value.find((article) => article.id === selectedArticleId.value)
    const slug = normalizeArticleSlugInput(draftSlug.value)

    return {
      current,
      body: {
        slug,
        previousSlug: current?.slug ?? null,
        title: draftTitle.value,
        description: draftDescription.value,
        coverUrl: draftCoverUrl.value.trim(),
        date: draftDate.value,
        scheduledAt: workflowStatus === 'scheduled' ? fromDatetimeLocalValue(draftScheduledAt.value) : '',
        author: current?.author || 'Chanko',
        authorUrl: current?.authorUrl || '/about',
        category: draftCategory.value,
        workflowStatus,
        published: workflowStatus === 'published',
        locked: draftLocked.value,
        pinned: draftPinned.value,
        aiSummaryDisabled: draftAiSummaryDisabled.value,
        views: current?.views || 0,
        tags: draftTagList.value,
        markdown: draftMarkdown.value
      }
    }
  }

  const saveDraft = async (forcePublish = false) => {
    if (saving.value) return

    if (coverValidationError.value) {
      setAdminNotice(coverValidationError.value)
      return
    }
    const { current, body } = buildDraftPayload(forcePublish ? 'published' : draftWorkflowStatus.value)
    if (!body.title.trim()) {
      setAdminNotice('请输入文章标题。')
      return
    }

    const editingId = selectedArticleId.value
    const password = removePassword.value ? null : draftPassword.value || undefined
    if (password && !password.trim()) {
      setAdminNotice('阅读密码不能只包含空格。')
      return
    }
    const validatesPublishChecks = !forcePublish && (body.workflowStatus === 'published' || body.workflowStatus === 'scheduled')

    if (validatesPublishChecks && blockingPublishChecks.value.length > 0) {
      setAdminNotice(`发布检查未通过：${blockingPublishChecks.value.map((check) => check.label).join('、')}。`)
      return
    }

    if (validatesPublishChecks && warningPublishChecks.value.length > 0) {
      const confirmed = await requestAdminConfirmation({
        title: '发布检查存在提醒',
        message: `以下项目建议发布前处理：\n${warningPublishChecks.value.map((check) => `- ${check.label}：${check.detail}`).join('\n')}`,
        confirmLabel: body.workflowStatus === 'scheduled' ? '继续定时' : '继续发布',
        tone: 'warning'
      })

      if (!confirmed) {
        return
      }
    }

    if (saving.value) return
    saving.value = true
    clearTimeout(autosaveTimer)

    try {
      await pendingAutosave
      const article = await adminFetch<ManagedArticle>('/api/admin/articles', {
        method: 'POST',
        body: { ...body, password: body.locked ? password : undefined, forcePublish: forcePublish || undefined }
      })

      replaceArticle(article, current?.id)
      if (selectedArticleId.value === editingId && normalizeArticleSlugInput(draftSlug.value) === body.slug) {
        applyingSavedDraft = true
        resetPassword()
        selectedArticleId.value = article.id
        draftSlug.value = article.slug
        draftWorkflowStatus.value = getArticleWorkflowStatus(article)
        draftScheduledAt.value = toDatetimeLocalValue(article.scheduledAt)
        await nextTick()
        applyingSavedDraft = false
      }

      await refreshArticleReliability()
      autosaveStatus.value = '已保存，自动保存已清理'
      setAdminNotice(forcePublish
        ? '文章已强制推送，当前编辑内容已发布。'
        : current ? '文章已写入 content/blog，并记录旧版本。' : '文章已写入 content/blog。')
    } catch (error) {
      setAdminNotice(getHttpErrorStatus(error) === 409 ? '文章保存失败：文件名已存在。' : '文章保存失败，请检查服务端日志。')
    } finally {
      saving.value = false
    }
  }

  const forcePublishDraft = () => saveDraft(true)

  const toggleArticleLock = async (article: ManagedArticle, password?: string) => {
    saving.value = true

    try {
      const updated = await adminFetch<ManagedArticle>('/api/admin/articles', {
        method: 'POST',
        body: {
          ...article,
          locked: !article.locked,
          password
        }
      })

      replaceArticle(updated)

      if (selectedArticleId.value === updated.id) {
        draftLocked.value = updated.locked
      }

      setAdminNotice(updated.locked
        ? (updated.passwordId ? '文章已设置阅读密码。' : '文章已上锁，访客无法阅读。')
        : '文章已解锁。')
    } catch {
      setAdminNotice('文章锁定状态更新失败。')
    } finally {
      saving.value = false
    }
  }

  const toggleArticlePinned = async (article: ManagedArticle) => {
    saving.value = true

    try {
      const updated = await adminFetch<ManagedArticle>('/api/admin/articles', {
        method: 'POST',
        body: {
          ...article,
          pinned: !article.pinned
        }
      })

      replaceArticle(updated)

      if (selectedArticleId.value === updated.id) {
        draftPinned.value = updated.pinned
      }

      setAdminNotice(updated.pinned ? '文章已置顶。' : '文章已取消置顶。')
    } catch {
      setAdminNotice('文章置顶状态更新失败。')
    } finally {
      saving.value = false
    }
  }

  const setArticleWorkflowStatus = async (article: ManagedArticle, workflowStatus: ArticleWorkflowStatus) => {
    const nextPublished = workflowStatus === 'published'

    if (workflowStatus === 'published' && blockingPublishChecks.value.length > 0 && selectedArticleId.value === article.id) {
      setAdminNotice(`发布检查未通过：${blockingPublishChecks.value.map((check) => check.label).join('、')}。`)
      return
    }

    if (workflowStatus === 'published' && warningPublishChecks.value.length > 0 && selectedArticleId.value === article.id) {
      const confirmed = await requestAdminConfirmation({
        title: '发布检查存在提醒',
        message: `以下项目建议发布前处理：\n${warningPublishChecks.value.map((check) => `- ${check.label}：${check.detail}`).join('\n')}`,
        confirmLabel: '继续发布',
        tone: 'warning'
      })

      if (!confirmed) {
        return
      }
    }

    if (selectedArticleId.value === article.id) {
      draftWorkflowStatus.value = workflowStatus
      if (workflowStatus === 'scheduled' && !draftScheduledAt.value) {
        draftScheduledAt.value = nextScheduledDatetimeLocalValue()
      }
      await saveDraft()
      return
    }

    if (workflowStatus === 'published') {
      selectArticle(article)
      draftWorkflowStatus.value = 'published'
      setAdminNotice('已载入该文章并切换为待发布，请在编辑器中保存，通过发布检查后进入前台。')
      return
    }

    if (workflowStatus === 'scheduled') {
      selectArticle(article)
      draftWorkflowStatus.value = 'scheduled'
      draftScheduledAt.value = toDatetimeLocalValue(article.scheduledAt) || nextScheduledDatetimeLocalValue()
      setAdminNotice('已载入该文章并切换为定时发布，请选择发布时间后保存。')
      return
    }

    saving.value = true

    try {
      const updated = await adminFetch<ManagedArticle>('/api/admin/articles', {
        method: 'POST',
        body: {
          ...article,
          workflowStatus,
          scheduledAt: '',
          published: nextPublished
        }
      })

      replaceArticle(updated)

      if (selectedArticleId.value === updated.id) {
        draftWorkflowStatus.value = getArticleWorkflowStatus(updated)
      }

      setAdminNotice(`文章工作流已切换为：${articleWorkflowLabelMap[getArticleWorkflowStatus(updated)]}。`)
    } catch {
      setAdminNotice('文章工作流状态更新失败。')
    } finally {
      saving.value = false
    }
  }

  const deleteArticle = async (article: ManagedArticle) => {
    const confirmed = await requestAdminConfirmation({
      title: '删除文章',
      message: `确定删除《${article.title}》？\n文章文件会从 content/blog 移除，删除后 10 秒内可从当前页面撤销。`,
      confirmLabel: '删除文章'
    })

    if (!confirmed) {
      return
    }

    saving.value = true

    try {
      await adminFetch(`/api/admin/articles/${encodeURIComponent(article.slug)}`, {
        method: 'DELETE'
      })

      managedArticles.value = managedArticles.value.filter((item) => item.id !== article.id)

      if (selectedArticleId.value === article.id) {
        const next = managedArticles.value[0]

        if (next) {
          selectArticle(next)
        } else {
          createArticle()
        }
      }

      await refreshArticleReliability()
      setAdminNotice('文章文件已删除。')
      pushUndoAction({
        title: '撤销删除文章',
        message: `恢复《${article.title}》`,
        run: async () => {
          const restored = await adminFetch<ManagedArticle>('/api/admin/articles', {
            method: 'POST',
            body: article
          })

          replaceArticle(restored)
          selectArticle(restored)
          await refreshArticleReliability()
          setAdminNotice('已撤销文章删除。')
        }
      })
    } catch {
      setAdminNotice('文章删除失败。')
    } finally {
      saving.value = false
    }
  }

  const saveArticleAutosave = async () => {
    if (!import.meta.client) {
      return
    }

    const { body } = buildDraftPayload()

    if (!String(body.title || '').trim()) {
      autosaveStatus.value = '标题为空，未自动保存'
      return
    }
    if (coverValidationError.value) {
      autosaveStatus.value = '请修正封面地址后再保存'
      return
    }

    autosaveStatus.value = '自动保存中...'

    try {
      const autosave = await adminFetch<ManagedArticleAutosave>('/api/admin/articles/autosave', {
        method: 'POST',
        body
      })
      const index = articleAutosaves.value.findIndex((item) => item.slug === autosave.slug)

      if (index >= 0) {
        articleAutosaves.value[index] = autosave
      } else {
        articleAutosaves.value.unshift(autosave)
      }

      autosaveStatus.value = `已自动保存 ${new Date(autosave.updatedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`
    } catch {
      autosaveStatus.value = '自动保存失败，请检查后台数据库'
    }
  }

  const selectArticleAutosave = (autosave: ManagedArticleAutosave) => {
    resetPassword()
    const current = managedArticles.value.find((article) => article.slug === autosave.slug)
    selectedArticleId.value = current?.id || 'new'
    draftSlug.value = autosave.slug
    draftTitle.value = autosave.title
    draftDescription.value = autosave.description
    draftCoverUrl.value = autosave.coverUrl ?? current?.coverUrl ?? ''
    draftCategory.value = autosave.category
    draftTags.value = autosave.tags.join(', ')
    draftDate.value = autosave.date
    draftScheduledAt.value = toDatetimeLocalValue(autosave.scheduledAt)
    draftWorkflowStatus.value = getArticleWorkflowStatus(autosave)
    draftLocked.value = current?.locked || autosave.locked
    draftPinned.value = autosave.pinned
    draftAiSummaryDisabled.value = autosave.aiSummaryDisabled ?? current?.aiSummaryDisabled ?? false
    draftMarkdown.value = autosave.markdown
    autosaveStatus.value = '已载入自动保存，保存后写入 Markdown'
  }

  const deleteArticleAutosaveEntry = async (autosave: ManagedArticleAutosave) => {
    const confirmed = await requestAdminConfirmation({
      title: '删除自动保存',
      message: `确定删除 ${autosave.title} 的自动保存记录？\n删除后 10 秒内可撤销。`,
      confirmLabel: '删除记录'
    })

    if (!confirmed) {
      return
    }

    saving.value = true

    try {
      await adminFetch(`/api/admin/articles/autosaves/${encodeURIComponent(autosave.slug)}`, {
        method: 'DELETE'
      })
      articleAutosaves.value = articleAutosaves.value.filter((item) => item.slug !== autosave.slug)
      setAdminNotice('自动保存记录已删除。')
      pushUndoAction({
        title: '撤销删除自动保存',
        message: `恢复 ${autosave.title} 的自动保存记录`,
        run: async () => {
          const restored = await adminFetch<ManagedArticleAutosave>('/api/admin/articles/autosave', {
            method: 'POST',
            body: autosave
          })
          const index = articleAutosaves.value.findIndex((item) => item.slug === restored.slug)

          if (index >= 0) {
            articleAutosaves.value[index] = restored
          } else {
            articleAutosaves.value.unshift(restored)
          }

          setAdminNotice('已撤销自动保存删除。')
        }
      })
    } catch {
      setAdminNotice('自动保存记录删除失败。')
    } finally {
      saving.value = false
    }
  }

  const restoreArticleVersion = async (version: ManagedArticleVersion) => {
    const confirmed = await requestAdminConfirmation({
      title: '恢复文章版本',
      message: `确定将《${version.title}》恢复到 ${new Date(version.createdAt).toLocaleString('zh-CN')} 的版本？\n当前版本会先进入版本记录。`,
      confirmLabel: '恢复版本',
      tone: 'warning'
    })

    if (!confirmed) {
      return
    }

    saving.value = true

    try {
      const article = await adminFetch<ManagedArticle>(`/api/admin/articles/versions/${encodeURIComponent(version.versionId)}`, {
        method: 'POST'
      })

      replaceArticle(article)
      selectArticle(article)
      await refreshArticleReliability()
      setAdminNotice('文章版本已恢复并写回 content/blog。')
    } catch {
      setAdminNotice('文章版本恢复失败。')
    } finally {
      saving.value = false
    }
  }

  const scheduleAutosave = () => {
    clearTimeout(autosaveTimer)
    autosaveTimer = window.setTimeout(() => {
      if (saving.value) {
        scheduleAutosave()
        return
      }

      pendingAutosave = (pendingAutosave ?? Promise.resolve()).then(saveArticleAutosave)
    }, 2500)
  }

  watch(
    [
      selectedArticleId,
      draftTitle,
      draftSlug,
      draftDate,
      draftCategory,
      draftTags,
      draftDescription,
      draftCoverUrl,
      draftWorkflowStatus,
      draftScheduledAt,
      draftLocked,
      draftPinned,
      draftAiSummaryDisabled,
      draftMarkdown
    ],
    () => {
      if (!import.meta.client || applyingSavedDraft) {
        return
      }

      if (!autosaveReady) {
        autosaveReady = true
        return
      }

      autosaveStatus.value = '有未自动保存的修改'

      scheduleAutosave()
    }
  )

  watch(draftWorkflowStatus, (status) => {
    if (status === 'scheduled' && !draftScheduledAt.value) {
      draftScheduledAt.value = nextScheduledDatetimeLocalValue()
    }
  })

  watch(adminScheduleNow, () => {
    if (draftWorkflowStatus.value !== 'scheduled' || !draftScheduledAt.value) {
      return
    }

    const timestamp = Date.parse(fromDatetimeLocalValue(draftScheduledAt.value))

    if (!Number.isNaN(timestamp) && timestamp <= adminScheduleNow.value) {
      draftWorkflowStatus.value = 'published'
      draftScheduledAt.value = ''
    }
  })

  watch(isActive, (active) => {
    if (!import.meta.client) return

    clearInterval(adminScheduleCheckTimer)
    if (active) {
      adminScheduleNow.value = Date.now()
      adminScheduleCheckTimer = window.setInterval(() => { adminScheduleNow.value = Date.now() }, 30_000)
    }
  }, { immediate: true })
  onScopeDispose(() => {
    clearInterval(adminScheduleCheckTimer)
    clearTimeout(autosaveTimer)
  })

  return {
    managedArticles,
    articleVersions,
    articleAutosaves,
    articlesLoaded,
    autosaveStatus,
    articleWorkflowOptions,
    articleWorkflowCounts,
    articleCategories,
    articleTags,
    filteredManagedArticles,
    articleSearchQuery,
    articleCategoryFilter,
    articleTagFilter,
    articleStateFilter,
    selectedArticleId,
    draftSlug,
    draftTitle,
    draftDescription,
    draftCoverUrl,
    coverValidationError,
    generatedDescription,
    descriptionGenerating,
    descriptionGenerationError,
    generateDescription,
    applyGeneratedDescription,
    clearGeneratedDescription,
    draftCategory,
    draftTags,
    draftDate,
    draftScheduledAt,
    draftLocked,
    draftPassword,
    removePassword,
    draftPinned,
    draftAiSummaryDisabled,
    draftWorkflowStatus,
    draftMarkdown,
    publishChecks,
    previewArticle,
    previewValue,
    previewPending,
    previewError,
    updateMarkdownPreview,
    refreshArticles,
    refreshArticleReliability,
    createArticle,
    selectArticle,
    saveDraft,
    forcePublishDraft,
    toggleArticleLock,
    toggleArticlePinned,
    setArticleWorkflowStatus,
    deleteArticle,
    restoreArticleVersion,
    selectArticleAutosave,
    deleteArticleAutosaveEntry
  }
}
