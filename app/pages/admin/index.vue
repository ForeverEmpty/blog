<script setup lang="ts">
import AdminOverviewPanel from '~/components/admin/AdminOverviewPanel.vue'
import { useAdminPageContext, useAdminPageLoad } from '~/composables/admin/useAdminPageContext'
import type { AdminOverviewComments, AdminOverviewData, AdminStat, AdminVisitStats } from '~/types/admin'

const { adminFetch } = useAdminPageContext()
const overview = shallowRef<AdminOverviewData>({
  articleCount: 0,
  workflowCounts: { draft: 0, review: 0, scheduled: 0, published: 0, archived: 0 },
  lockedCount: 0,
  articleViews: 0,
  projectCount: 0,
  pendingFriendCount: 0,
  latestArticles: [],
  latestProjects: []
})
const comments = shallowRef<AdminOverviewComments>({ count: 0, waitingCount: 0, latestComments: [] })
const visitStats = shallowRef<AdminVisitStats>({
  totalViews: 0, trackedArticles: 0, activeVisitors: 0, updatedAt: '', trend: [],
  topArticles: [], recentArticles: [], quietArticles: []
})
const commentsLoading = ref(false)
const commentsError = ref('')
const visitStatsLoading = ref(false)
const visitStatsError = ref('')
const countLabel = (count: number) => String(count).padStart(2, '0')

const stats = computed<AdminStat[]>(() => {
  const data = overview.value
  const { published, draft, review, scheduled, archived } = data.workflowCounts
  return [
    { label: '文章数量', value: countLabel(data.articleCount), detail: `${published} 已发布 / ${draft} 草稿 / ${review} 待审 / ${scheduled} 定时 / ${archived} 归档` },
    { label: '观看量', value: Math.max(visitStats.value.totalViews, data.articleViews).toLocaleString('zh-CN'), detail: `${data.lockedCount} 篇上锁文章` },
    { label: '评论量', value: countLabel(comments.value.count), detail: `${comments.value.waitingCount} 条待审核` },
    { label: '项目数', value: countLabel(data.projectCount), detail: `${data.pendingFriendCount} 个友链待审` }
  ]
})

const refreshVisits = async () => {
  visitStatsLoading.value = true
  visitStatsError.value = ''
  try {
    visitStats.value = await adminFetch<AdminVisitStats>('/api/admin/analytics/views')
  } catch {
    visitStatsError.value = '访问统计读取失败，请检查登录态和服务端日志。'
  } finally {
    visitStatsLoading.value = false
  }
}

const refreshComments = async () => {
  commentsLoading.value = true
  commentsError.value = ''
  try {
    comments.value = await adminFetch<AdminOverviewComments>('/api/admin/overview/comments')
  } catch {
    commentsError.value = '评论读取失败，请确认 Waline PostgreSQL 服务已启动。'
  } finally {
    commentsLoading.value = false
  }
}

useAdminPageLoad('overview', async () => {
  await Promise.all([
    adminFetch<AdminOverviewData>('/api/admin/overview').then((data) => { overview.value = data }),
    refreshVisits(),
    refreshComments()
  ])
})
</script>

<template>
  <AdminOverviewPanel
    :stats="stats"
    :latest-articles="overview.latestArticles"
    :latest-projects="overview.latestProjects"
    :latest-comments="comments.latestComments"
    :comments-loading="commentsLoading"
    :comments-error="commentsError"
    :visit-stats="visitStats"
    :visit-stats-loading="visitStatsLoading"
    :visit-stats-error="visitStatsError"
    @refresh-visits="refreshVisits"
  />
</template>
