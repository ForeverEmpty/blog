import type { ManagedComment, ManagedCommentModerationHitRuleStat, ManagedCommentModerationHitStats, ManagedCommentModerationRules, ManagedCommentStatus } from '~/types/admin'
import type { AdminPanelContext } from './types'
import type { AdminConfirmationOptions } from './useAdminActions'

export const useAdminComments = ({
  adminFetch, saving, setAdminNotice, refreshLogs, requestAdminConfirmation
}: AdminPanelContext & { requestAdminConfirmation: (options: AdminConfirmationOptions) => Promise<boolean> }) => {
  const defaultCommentModerationRules = (): ManagedCommentModerationRules => ({
    enabled: true,
    maxLinks: 3,
    maxRepeatedCharacterRun: 12,
    minContentLength: 2,
    blockedKeywords: [],
    reviewKeywords: [],
    blockedAuthors: [],
    blockedEmailDomains: [],
    blockedIps: []
  })
  const cloneCommentModerationRules = (rules: ManagedCommentModerationRules) => JSON.parse(JSON.stringify(rules)) as ManagedCommentModerationRules
  const { data: sourceCommentModerationRules, refresh: refreshSourceCommentModerationRules } = useAsyncData('admin-api-comment-moderation-rules', () =>
    adminFetch<ManagedCommentModerationRules>('/api/admin/comments/rules').catch(defaultCommentModerationRules),
    {
      server: false,
      immediate: false,
      default: defaultCommentModerationRules
    }
  )

  const commentsLoading = ref(false)
  const commentsError = ref('')
  const commentRulesSaving = ref(false)
  const managedComments = ref<ManagedComment[]>([])
  const commentSearchQuery = ref('')
  const commentStatusFilter = ref('all')
  const selectedCommentIds = ref<string[]>([])
  const commentModerationRules = ref(cloneCommentModerationRules(sourceCommentModerationRules.value))
  const commentsLoaded = ref(false)
  const commentRulesLoaded = ref(false)

  const commentStats = computed(() => ({
    total: managedComments.value.length,
    approved: managedComments.value.filter((comment) => comment.status === 'approved').length,
    waiting: managedComments.value.filter((comment) => comment.status === 'waiting').length,
    spam: managedComments.value.filter((comment) => comment.status === 'spam').length
  }))
  const commentModerationHitStats = computed<ManagedCommentModerationHitStats>(() => {
    const ruleStats = new Map<string, ManagedCommentModerationHitRuleStat>()
    let totalHits = 0
    let hitComments = 0
    let reviewHits = 0
    let spamHits = 0

    for (const comment of managedComments.value) {
      const reasons = comment.moderation?.reasons || []

      if (reasons.length > 0) {
        hitComments += 1
      }

      for (const reason of reasons) {
        totalHits += 1

        if (reason.severity === 'spam') {
          spamHits += 1
        } else {
          reviewHits += 1
        }

        const current = ruleStats.get(reason.id) || {
          id: reason.id,
          label: reason.label,
          severity: reason.severity,
          count: 0
        }

        current.count += 1
        current.label = reason.label
        current.severity = reason.severity
        ruleStats.set(reason.id, current)
      }
    }

    return {
      totalHits,
      hitComments,
      reviewHits,
      spamHits,
      rules: Array.from(ruleStats.values()).sort((a, b) => (
        b.count - a.count || a.label.localeCompare(b.label, 'zh-CN')
      ))
    }
  })

  const filteredManagedComments = computed(() => {
    const query = commentSearchQuery.value.trim().toLowerCase()

    return managedComments.value.filter((comment) => (
      (commentStatusFilter.value === 'all' || comment.status === commentStatusFilter.value) &&
      (
        !query ||
        comment.content.toLowerCase().includes(query) ||
        comment.author.toLowerCase().includes(query) ||
        comment.mail.toLowerCase().includes(query) ||
        comment.link.toLowerCase().includes(query) ||
        comment.url.toLowerCase().includes(query) ||
        comment.articleSlug.toLowerCase().includes(query) ||
        comment.ip.toLowerCase().includes(query) ||
        comment.userAgent.toLowerCase().includes(query)
      )
    ))
  })

  const refreshCommentModerationRules = async () => {
    await refreshSourceCommentModerationRules()
    commentModerationRules.value = cloneCommentModerationRules(sourceCommentModerationRules.value || defaultCommentModerationRules())
    commentRulesLoaded.value = true
  }

  const refreshComments = async () => {
    commentsLoading.value = true
    commentsError.value = ''

    try {
      managedComments.value = await adminFetch<ManagedComment[]>('/api/admin/comments')
      commentsLoaded.value = true
    } catch {
      commentsError.value = '评论读取失败，请确认 Waline PostgreSQL 服务已启动。'
    } finally {
      commentsLoading.value = false
    }
  }

  const saveCommentModerationRules = async () => {
    commentRulesSaving.value = true
    commentsError.value = ''

    try {
      const rules = await adminFetch<ManagedCommentModerationRules>('/api/admin/comments/rules', {
        method: 'POST',
        body: commentModerationRules.value
      })

      commentModerationRules.value = cloneCommentModerationRules(rules)
      void refreshComments()
      void refreshLogs()
      setAdminNotice('评论治理规则已保存。')
    } catch {
      commentsError.value = '评论治理规则保存失败。'
    } finally {
      commentRulesSaving.value = false
    }
  }

  const replaceComment = (comment: ManagedComment) => {
    const index = managedComments.value.findIndex((item) => item.id === comment.id)

    if (index >= 0) {
      managedComments.value[index] = comment
    }
  }

  const replaceComments = (comments: ManagedComment[]) => {
    for (const comment of comments) {
      replaceComment(comment)
    }
  }

  const setCommentStatus = async (comment: ManagedComment, status: ManagedCommentStatus) => {
    saving.value = true
    commentsError.value = ''

    try {
      const updated = await adminFetch<ManagedComment>(`/api/admin/comments/${encodeURIComponent(comment.id)}`, {
        method: 'PATCH',
        body: { status }
      })

      replaceComment(updated)
      selectedCommentIds.value = selectedCommentIds.value.filter((id) => id !== comment.id)
      void refreshLogs()
      setAdminNotice(`评论状态已更新为：${status}。`)
    } catch {
      commentsError.value = '评论状态更新失败。'
    } finally {
      saving.value = false
    }
  }

  const bulkSetCommentStatus = async (ids: string[], status: ManagedCommentStatus) => {
    if (ids.length === 0) {
      return
    }

    saving.value = true
    commentsError.value = ''

    try {
      const result = await adminFetch<{ comments: ManagedComment[] }>('/api/admin/comments/bulk', {
        method: 'POST',
        body: {
          action: 'status',
          ids,
          status
        }
      })

      replaceComments(result.comments)
      selectedCommentIds.value = selectedCommentIds.value.filter((id) => !ids.includes(id))
      void refreshLogs()
      setAdminNotice(`已批量更新 ${result.comments.length} 条评论。`)
    } catch {
      commentsError.value = '评论批量更新失败。'
    } finally {
      saving.value = false
    }
  }

  const moderateComments = async (ids: string[]) => {
    if (ids.length === 0) {
      return
    }

    saving.value = true
    commentsError.value = ''

    try {
      const result = await adminFetch<{
        checkedCount: number
        updatedCount: number
        comments: ManagedComment[]
      }>('/api/admin/comments/moderate', {
        method: 'POST',
        body: {
          ids
        }
      })

      replaceComments(result.comments)
      selectedCommentIds.value = selectedCommentIds.value.filter((id) => !ids.includes(id))
      void refreshLogs()
      setAdminNotice(`已按规则检查 ${result.checkedCount} 条评论，更新 ${result.updatedCount} 条。`)
    } catch {
      commentsError.value = '评论规则治理失败。'
    } finally {
      saving.value = false
    }
  }

  const deleteComment = async (comment: ManagedComment) => {
    const confirmed = await requestAdminConfirmation({
      title: '删除评论',
      message: `确定删除 ${comment.author || '匿名用户'} 的这条评论？\nWaline 评论删除后不能直接撤销，只能通过数据库或备份恢复。`,
      confirmLabel: '删除评论'
    })

    if (!confirmed) {
      return
    }

    saving.value = true
    commentsError.value = ''

    try {
      await adminFetch(`/api/admin/comments/${encodeURIComponent(comment.id)}`, {
        method: 'DELETE'
      })

      managedComments.value = managedComments.value.filter((item) => item.id !== comment.id)
      selectedCommentIds.value = selectedCommentIds.value.filter((id) => id !== comment.id)
      void refreshLogs()
      setAdminNotice('评论已删除。')
    } catch {
      commentsError.value = '评论删除失败。'
    } finally {
      saving.value = false
    }
  }

  const bulkDeleteComments = async (ids: string[]) => {
    if (ids.length === 0) {
      return
    }

    const confirmed = await requestAdminConfirmation({
      title: '批量删除评论',
      message: `确定删除选中的 ${ids.length} 条评论？\n该操作不能直接撤销。`,
      confirmLabel: '批量删除'
    })

    if (!confirmed) {
      return
    }

    saving.value = true
    commentsError.value = ''

    try {
      const result = await adminFetch<{ deletedCount: number }>('/api/admin/comments/bulk', {
        method: 'POST',
        body: {
          action: 'delete',
          ids
        }
      })

      managedComments.value = managedComments.value.filter((comment) => !ids.includes(comment.id))
      selectedCommentIds.value = selectedCommentIds.value.filter((id) => !ids.includes(id))
      void refreshLogs()
      setAdminNotice(`已批量删除 ${result.deletedCount} 条评论。`)
    } catch {
      commentsError.value = '评论批量删除失败。'
    } finally {
      saving.value = false
    }
  }

  return {
    managedComments,
    commentsLoading,
    commentsError,
    commentRulesSaving,
    commentsLoaded,
    commentRulesLoaded,
    commentSearchQuery,
    commentStatusFilter,
    selectedCommentIds,
    commentModerationRules,
    filteredManagedComments,
    commentStats,
    commentModerationHitStats,
    refreshComments,
    refreshCommentModerationRules,
    saveCommentModerationRules,
    setCommentStatus,
    bulkSetCommentStatus,
    moderateComments,
    deleteComment,
    bulkDeleteComments
  }
}
