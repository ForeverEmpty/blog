<script setup lang="ts">
import { adminPanels } from '~/config/adminPanels'
import { useAdminApi } from '~/composables/useAdminApi'
import { useAdminArticles } from '~/composables/admin/useAdminArticles'
import { useAdminActions } from '~/composables/admin/useAdminActions'
import { useAdminBackups } from '~/composables/admin/useAdminBackups'
import { useAdminComments } from '~/composables/admin/useAdminComments'
import { useAdminNotifications } from '~/composables/admin/useAdminNotifications'
import { useAdminAbout } from '~/composables/admin/useAdminAbout'
import { useAdminMedia } from '~/composables/admin/useAdminMedia'
import { useAdminFriends } from '~/composables/admin/useAdminFriends'
import { useAdminProjects } from '~/composables/admin/useAdminProjects'
import type { AdminAiSummarySettings, AdminAiSummarySettingsUpdate } from '~~/shared/types/aiSummary'
import type {
  AdminPanel,
  AdminStat,
  AdminVisitStats,
  ManagedAdminLog
} from '~/types/admin'

definePageMeta({
  layout: 'admin',
  alias: ['/admin/:panel']
})

const appConfig = useAppConfig()
const route = useRoute()
const router = useRouter()
const { adminFetch, checkAdminSession, redirecting: adminAuthRedirecting, logoutAdmin } = useAdminApi()
const adminPageReady = ref(false)
const adminLayout = useAdminLayoutState()
const setAdminNotice = (message: string) => { adminLayout.notice.value = message }
setAdminNotice('')

const loadAiSummarySettings = () => adminFetch<AdminAiSummarySettings>('/api/admin/ai-summary/settings')
const saveAiSummarySettings = (body: AdminAiSummarySettingsUpdate) => (
  adminFetch<AdminAiSummarySettings>('/api/admin/ai-summary/settings', { method: 'POST', body })
)

const { data: sourceAdminLogs, refresh: refreshSourceAdminLogs } = useAsyncData('admin-api-logs', () =>
  adminFetch<ManagedAdminLog[]>('/api/admin/logs').catch(() => []),
  {
    server: false,
    immediate: false,
    default: () => []
  }
)
const emptyVisitStats = (): AdminVisitStats => ({
  totalViews: 0,
  trackedArticles: 0,
  activeVisitors: 0,
  updatedAt: '',
  trend: [],
  topArticles: [],
  recentArticles: [],
  quietArticles: []
})
const { data: sourceVisitStats, refresh: refreshVisitStats } = useAsyncData('admin-api-visit-stats', () =>
  adminFetch<AdminVisitStats>('/api/admin/analytics/views').catch(emptyVisitStats),
  {
    server: false,
    immediate: false,
    default: emptyVisitStats
  }
)
const panels = adminPanels
const panelKeys = panels.map((panel) => panel.key)
const isAdminPanel = (value: unknown): value is AdminPanel => (
  typeof value === 'string' && panelKeys.includes(value as AdminPanel)
)
const getRoutePanel = () => {
  const rawPanel = route.params.panel
  const panel = Array.isArray(rawPanel) ? rawPanel[0] : rawPanel

  return isAdminPanel(panel) ? panel : 'overview'
}

const activePanel = ref<AdminPanel>(getRoutePanel())
const saving = ref(false)
const visitStatsLoading = ref(false)
const visitStatsError = ref('')
const logsLoading = ref(false)
const logsError = ref('')

const adminLogs = ref<ManagedAdminLog[]>(sourceAdminLogs.value)
const visitStats = ref<AdminVisitStats>(sourceVisitStats.value)
const adminDataLoaded = reactive({
  logs: false,
  visits: false,
})

const { pendingConfirmation, undoActions, requestAdminConfirmation, resolveAdminConfirmation, dismissUndoAction, pushUndoAction, runUndoAction } = useAdminActions(setAdminNotice)
const panelContext = { adminFetch, saving, setAdminNotice, refreshLogs: () => refreshLogs() }
const {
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
} = useAdminComments({ ...panelContext, requestAdminConfirmation })
const {
  managedNotifications,
  adminNotifications,
  notificationSettings,
  siteNotificationsLoaded,
  adminNotificationsLoaded,
  refreshSiteNotifications,
  refreshAdminNotifications,
  saveNotifications,
  saveNotificationSettings
} = useAdminNotifications(panelContext)

const editorContext = { ...panelContext, requestAdminConfirmation, pushUndoAction }
const {
  projectInspecting,
  projectInspectingIds,
  managedProjects,
  selectedProjectId,
  projectName,
  projectDescription,
  projectStatus,
  projectCategory,
  projectSourceUrl,
  projectLaunchUrl,
  projectTags,
  projectFeatured,
  projectHidden,
  projectOrder,
  projectCoverUrl,
  projectSearchQuery,
  projectStatusFilter,
  projectCategoryFilter,
  projectVisibilityFilter,
  projectFeaturedFilter,
  projectsLoaded,
  projectStats,
  projectStatuses,
  projectCategories,
  filteredManagedProjects,
  refreshProjectsContent,
  selectProject,
  createProject,
  saveProject,
  toggleProjectFeatured,
  toggleProjectHidden,
  inspectProject,
  inspectProjects,
  moveProject,
  deleteProject
} = useAdminProjects({ ...editorContext, openPanel: () => selectPanel('projects') })
const {
  friendInspecting,
  friendInspectingIds,
  managedFriends,
  selectedFriendId,
  friendName,
  friendUrl,
  friendIcon,
  friendIntro,
  friendDescription,
  friendCategory,
  friendTags,
  friendContact,
  friendBacklinkUrl,
  friendReviewNote,
  friendFeatured,
  friendOrder,
  friendStatus,
  friendSearchQuery,
  friendStatusFilter,
  friendsLoaded,
  friendStats,
  filteredManagedFriends,
  refreshFriendsContent,
  selectFriend,
  createFriend,
  saveFriend,
  setFriendStatus,
  toggleFriendFeatured,
  inspectFriend,
  inspectFriends,
  deleteFriend
} = useAdminFriends({ ...editorContext, openPanel: () => selectPanel('friends') })
const {
  mediaUploading,
  mediaError,
  mediaAssets,
  mediaLoaded,
  refreshMedia,
  uploadMedia,
  deleteMedia,
  deleteSelectedMedia
} = useAdminMedia(editorContext)
const {
  aboutPreviewValue,
  aboutPreviewPending,
  aboutPreviewError,
  aboutTitle,
  aboutDescription,
  aboutMarkdown,
  aboutLoaded,
  refreshAboutContent,
  saveAbout,
  updateAboutMarkdownPreview
} = useAdminAbout({ ...panelContext, isActive: () => activePanel.value === 'about' })

const {
  managedArticles,
  articleVersions,
  articleAutosaves,
  articlesLoaded,
  articleReliabilityLoaded,
  autosaveStatus,
  articleCount,
  lockedCount,
  publishedCount,
  draftCount,
  reviewCount,
  scheduledCount,
  archivedCount,
  latestArticles,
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
  draftCategory,
  draftTags,
  draftDate,
  draftScheduledAt,
  draftLocked,
  draftPinned,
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
  toggleArticleLock,
  toggleArticlePinned,
  setArticleWorkflowStatus,
  deleteArticle,
  restoreArticleVersion,
  selectArticleAutosave,
  deleteArticleAutosaveEntry
} = useAdminArticles({ ...editorContext, openPanel: () => selectPanel('articles'), isActive: () => activePanel.value === 'articles' })

const projectCount = computed(() => managedProjects.value.length)
const commentCount = computed(() => managedComments.value.length)
const totalViews = computed(() => Math.max(
  visitStats.value.totalViews,
  managedArticles.value.reduce((total, article) => total + article.views, 0)
))
const pendingFriendCount = computed(() => managedFriends.value.filter((friend) => friend.status === '待审核').length)
const pendingCommentCount = computed(() => managedComments.value.filter((comment) => comment.status === 'waiting').length)
const latestProjects = computed(() => managedProjects.value.slice(0, 5))
const latestComments = computed(() => (
  [...managedComments.value]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5)
))
const stats = computed<AdminStat[]>(() => [
  {
    label: '文章数量',
    value: String(articleCount.value).padStart(2, '0'),
    detail: `${publishedCount.value} 已发布 / ${draftCount.value} 草稿 / ${reviewCount.value} 待审 / ${scheduledCount.value} 定时 / ${archivedCount.value} 归档`
  },
  {
    label: '观看量',
    value: totalViews.value.toLocaleString('zh-CN'),
    detail: `${lockedCount.value} 篇上锁文章`
  },
  {
    label: '评论量',
    value: String(commentCount.value).padStart(2, '0'),
    detail: `${pendingCommentCount.value} 条待审核`
  },
  {
    label: '项目数',
    value: String(projectCount.value).padStart(2, '0'),
    detail: `${pendingFriendCount.value} 个友链待审`
  }
])

const refreshActivePanelData = (panel: AdminPanel) => {
  if (!adminPageReady.value) {
    return
  }

  void loadAdminPanelData(panel)
}

const selectPanel = async (panel: AdminPanel) => {
  activePanel.value = panel
  refreshActivePanelData(panel)

  const path = panel === 'overview' ? '/admin' : `/admin/${panel}`

  if (route.path !== path) {
    await router.push(path)
  }
}

const refreshAdminContent = async () => {
  await Promise.all([
    refreshArticles(),
    refreshProjectsContent(),
    refreshFriendsContent(),
    refreshAboutContent(),
    refreshSiteNotifications(),
    refreshAdminNotifications()
  ])
}

const refreshLogs = async () => {
  logsLoading.value = true
  logsError.value = ''

  try {
    await refreshSourceAdminLogs()
    adminLogs.value = sourceAdminLogs.value || []
    adminDataLoaded.logs = true
  } catch {
    logsError.value = '后台日志读取失败，请确认 PostgreSQL 配置可用。'
  } finally {
    logsLoading.value = false
  }
}

const refreshVisits = async () => {
  visitStatsLoading.value = true
  visitStatsError.value = ''

  try {
    await refreshVisitStats()
    visitStats.value = sourceVisitStats.value || emptyVisitStats()
    adminDataLoaded.visits = true
  } catch {
    visitStatsError.value = '访问统计读取失败，请检查登录态和服务端日志。'
  } finally {
    visitStatsLoading.value = false
  }
}

const loadAdminDataWhenNeeded = async (loaded: boolean, refresh: () => Promise<void>, force = false) => {
  if (!force && loaded) {
    return
  }

  await refresh()
}

const loadAdminPanelData = async (panel: AdminPanel, options: { force?: boolean } = {}) => {
  const force = options.force === true

  try {
    if (panel === 'overview') {
      await Promise.all([
        loadAdminDataWhenNeeded(articlesLoaded.value, refreshArticles, force),
        loadAdminDataWhenNeeded(projectsLoaded.value, refreshProjectsContent, force),
        loadAdminDataWhenNeeded(friendsLoaded.value, refreshFriendsContent, force),
        loadAdminDataWhenNeeded(adminDataLoaded.visits, refreshVisits, force)
      ])

      if (!commentsLoaded.value || force) {
        void refreshComments()
      }

      return
    }

    if (panel === 'articles') {
      await Promise.all([
        loadAdminDataWhenNeeded(articlesLoaded.value, refreshArticles, force),
        loadAdminDataWhenNeeded(articleReliabilityLoaded.value, refreshArticleReliability, force)
      ])

      if (!mediaLoaded.value || force) {
        void refreshMedia()
      }

      void updateMarkdownPreview()

      return
    }

    if (panel === 'media') {
      await loadAdminDataWhenNeeded(mediaLoaded.value, refreshMedia, force)
      return
    }

    if (panel === 'projects') {
      await loadAdminDataWhenNeeded(projectsLoaded.value, refreshProjectsContent, force)
      return
    }

    if (panel === 'friends') {
      await loadAdminDataWhenNeeded(friendsLoaded.value, refreshFriendsContent, force)
      return
    }

    if (panel === 'about') {
      await loadAdminDataWhenNeeded(aboutLoaded.value, refreshAboutContent, force)
      void updateAboutMarkdownPreview()
      return
    }

    if (panel === 'comments') {
      await Promise.all([
        loadAdminDataWhenNeeded(commentsLoaded.value, refreshComments, force),
        loadAdminDataWhenNeeded(commentRulesLoaded.value, refreshCommentModerationRules, force)
      ])
      return
    }

    if (panel === 'notifications') {
      await Promise.all([
        loadAdminDataWhenNeeded(siteNotificationsLoaded.value, refreshSiteNotifications, force),
        loadAdminDataWhenNeeded(adminNotificationsLoaded.value, refreshAdminNotifications, force)
      ])
      return
    }

    if (panel === 'seo') {
      await Promise.all([
        loadAdminDataWhenNeeded(articlesLoaded.value, refreshArticles, force),
        loadAdminDataWhenNeeded(projectsLoaded.value, refreshProjectsContent, force),
        loadAdminDataWhenNeeded(friendsLoaded.value, refreshFriendsContent, force)
      ])
      return
    }

    if (panel === 'logs') {
      await loadAdminDataWhenNeeded(adminDataLoaded.logs, refreshLogs, force)
    }
  } catch {
    setAdminNotice('当前后台页面数据加载失败，请检查登录态和服务端日志。')
  }
}

const {
  backupLoading,
  backupError,
  backupRestoreResult,
  exportBackup,
  previewBackupRestore,
  restoreBackup
} = useAdminBackups({
  ...panelContext,
  requestAdminConfirmation,
  refreshAfterRestore: async () => {
    await refreshAdminContent()
    await Promise.all([
      refreshMedia(),
      refreshComments(),
      refreshArticleReliability(),
      refreshVisits(),
      refreshLogs()
    ])
  }
})

watch(
  () => route.params.panel,
  async () => {
    const nextPanel = getRoutePanel()
    const rawPanel = route.params.panel
    const routePanel = Array.isArray(rawPanel) ? rawPanel[0] : rawPanel

    if (routePanel && !isAdminPanel(routePanel)) {
      await router.replace('/admin')
      return
    }

    activePanel.value = nextPanel
    refreshActivePanelData(nextPanel)
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  adminLayout.setCreateArticleHandler(null)
  adminLayout.setLogoutHandler(null)
})

const initializeAdminPage = async () => {
  await checkAdminSession()

  if (adminAuthRedirecting.value) {
    return
  }

  adminPageReady.value = true
  await loadAdminPanelData(activePanel.value, { force: true })
}

onMounted(() => {
  adminLayout.setCreateArticleHandler(createArticle)
  adminLayout.setLogoutHandler(logoutAdmin)
  void initializeAdminPage()
})

useSiteSeo({
  title: '后台',
  description: 'ChankoBlog 后台管理。',
  path: '/admin',
  noindex: true
})
</script>

<template>
  <div class="grid gap-(--space-8)">
    <AdminOverviewPanel
      v-if="activePanel === 'overview'"
      :stats="stats"
      :latest-articles="latestArticles"
      :latest-projects="latestProjects"
      :latest-comments="latestComments"
      :comments-loading="commentsLoading"
      :comments-error="commentsError"
      :visit-stats="visitStats"
      :visit-stats-loading="visitStatsLoading"
      :visit-stats-error="visitStatsError"
      @refresh-visits="refreshVisits"
    />

    <section
      v-if="undoActions.length > 0"
      class="grid gap-(--space-1) border border-line bg-code-surface p-(--space-2)"
      aria-label="可撤销操作"
    >
      <article
        v-for="action in undoActions"
        :key="action.id"
        class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-(--space-2) border-b border-line pb-(--space-1) last:border-b-0 last:pb-0 max-[640px]:grid-cols-1"
      >
        <div class="grid min-w-0 gap-1">
          <p class="m-0 text-sm font-bold text-ink">
            {{ action.title }}
          </p>
          <p class="m-0 text-[13px] leading-[1.6] text-muted">
            {{ action.message }}。10 秒后撤销入口会自动消失。
          </p>
        </div>
        <div class="flex flex-wrap gap-(--space-1)">
          <AppButton size="sm" variant="solid" :loading="action.loading" @click="runUndoAction(action)">
            <Icon name="lucide:undo-2" mode="svg" class="h-4 w-4" aria-hidden="true" />
            撤销
          </AppButton>
          <AppButton size="sm" variant="text" @click="dismissUndoAction(action.id)">
            忽略
          </AppButton>
        </div>
      </article>
    </section>

    <LazyAdminArticlesPanel
      v-if="activePanel === 'articles'"
      v-model:article-search-query="articleSearchQuery"
      v-model:article-category-filter="articleCategoryFilter"
      v-model:article-tag-filter="articleTagFilter"
      v-model:article-state-filter="articleStateFilter"
      v-model:draft-title="draftTitle"
      v-model:draft-slug="draftSlug"
      v-model:draft-date="draftDate"
      v-model:draft-scheduled-at="draftScheduledAt"
      v-model:draft-category="draftCategory"
      v-model:draft-tags="draftTags"
      v-model:draft-description="draftDescription"
      v-model:draft-workflow-status="draftWorkflowStatus"
      v-model:draft-locked="draftLocked"
      v-model:draft-pinned="draftPinned"
      v-model:draft-markdown="draftMarkdown"
      :managed-articles="managedArticles"
      :filtered-managed-articles="filteredManagedArticles"
      :article-categories="articleCategories"
      :article-tags="articleTags"
      :article-workflow-options="articleWorkflowOptions"
      :article-workflow-counts="articleWorkflowCounts"
      :selected-article-id="selectedArticleId"
      :saving="saving"
      :preview-value="previewValue"
      :preview-pending="previewPending"
      :preview-error="previewError"
      :preview-article="previewArticle"
      :publish-checks="publishChecks"
      :article-versions="articleVersions"
      :article-autosaves="articleAutosaves"
      :autosave-status="autosaveStatus"
      @create-article="createArticle"
      @select-article="selectArticle"
      @toggle-article-lock="toggleArticleLock"
      @toggle-article-pinned="toggleArticlePinned"
      @set-article-workflow-status="setArticleWorkflowStatus"
      @delete-article="deleteArticle"
      @restore-article-version="restoreArticleVersion"
      @select-article-autosave="selectArticleAutosave"
      @delete-article-autosave="deleteArticleAutosaveEntry"
      @save-draft="saveDraft"
      @export-backup="exportBackup('articles')"
    />

    <LazyAdminMediaPanel
      v-if="activePanel === 'media'"
      :media-assets="mediaAssets"
      :saving="saving"
      :uploading="mediaUploading"
      :error="mediaError"
      @upload-media="uploadMedia"
      @delete-media="deleteMedia"
      @delete-selected-media="deleteSelectedMedia"
      @refresh-media="refreshMedia"
      @export-backup="exportBackup('media')"
    />

    <LazyAdminProjectsPanel
      v-if="activePanel === 'projects'"
      v-model:project-search-query="projectSearchQuery"
      v-model:project-status-filter="projectStatusFilter"
      v-model:project-category-filter="projectCategoryFilter"
      v-model:project-visibility-filter="projectVisibilityFilter"
      v-model:project-featured-filter="projectFeaturedFilter"
      v-model:project-name="projectName"
      v-model:project-description="projectDescription"
      v-model:project-status="projectStatus"
      v-model:project-category="projectCategory"
      v-model:project-source-url="projectSourceUrl"
      v-model:project-launch-url="projectLaunchUrl"
      v-model:project-tags="projectTags"
      v-model:project-featured="projectFeatured"
      v-model:project-hidden="projectHidden"
      v-model:project-order="projectOrder"
      v-model:project-cover-url="projectCoverUrl"
      :projects="filteredManagedProjects"
      :all-projects="managedProjects"
      :project-stats="projectStats"
      :project-statuses="projectStatuses"
      :project-categories="projectCategories"
      :selected-project-id="selectedProjectId"
      :saving="saving"
      :inspecting="projectInspecting"
      :inspecting-project-ids="projectInspectingIds"
      @create-project="createProject"
      @select-project="selectProject"
      @save-project="saveProject"
      @toggle-project-featured="toggleProjectFeatured"
      @toggle-project-hidden="toggleProjectHidden"
      @inspect-project="inspectProject"
      @inspect-projects="inspectProjects"
      @move-project="moveProject"
      @delete-project="deleteProject"
      @export-backup="exportBackup('projects')"
    />

    <LazyAdminFriendsPanel
      v-if="activePanel === 'friends'"
      v-model:friend-search-query="friendSearchQuery"
      v-model:friend-status-filter="friendStatusFilter"
      v-model:friend-name="friendName"
      v-model:friend-url="friendUrl"
      v-model:friend-icon="friendIcon"
      v-model:friend-intro="friendIntro"
      v-model:friend-description="friendDescription"
      v-model:friend-category="friendCategory"
      v-model:friend-tags="friendTags"
      v-model:friend-contact="friendContact"
      v-model:friend-backlink-url="friendBacklinkUrl"
      v-model:friend-review-note="friendReviewNote"
      v-model:friend-featured="friendFeatured"
      v-model:friend-order="friendOrder"
      v-model:friend-status="friendStatus"
      :friends="filteredManagedFriends"
      :stats="friendStats"
      :selected-friend-id="selectedFriendId"
      :saving="saving"
      :inspecting="friendInspecting"
      :inspecting-friend-ids="friendInspectingIds"
      @create-friend="createFriend"
      @select-friend="selectFriend"
      @save-friend="saveFriend"
      @set-friend-status="setFriendStatus"
      @toggle-friend-featured="toggleFriendFeatured"
      @inspect-friend="inspectFriend"
      @inspect-friends="inspectFriends"
      @delete-friend="deleteFriend"
      @export-backup="exportBackup('friends')"
    />

    <LazyAdminAboutPanel
      v-if="activePanel === 'about'"
      v-model:about-title="aboutTitle"
      v-model:about-description="aboutDescription"
      v-model:about-markdown="aboutMarkdown"
      :saving="saving"
      :preview-value="aboutPreviewValue"
      :preview-pending="aboutPreviewPending"
      :preview-error="aboutPreviewError"
      @save-about="saveAbout"
      @export-backup="exportBackup('about')"
    />

    <LazyAdminCommentsPanel
      v-if="activePanel === 'comments'"
      v-model:comment-search-query="commentSearchQuery"
      v-model:comment-status-filter="commentStatusFilter"
      v-model:selected-comment-ids="selectedCommentIds"
      :comments="filteredManagedComments"
      :stats="commentStats"
      :moderation-hit-stats="commentModerationHitStats"
      v-model:moderation-rules="commentModerationRules"
      :saving="saving"
      :rules-saving="commentRulesSaving"
      :loading="commentsLoading"
      :error="commentsError"
      @refresh-comments="refreshComments"
      @save-moderation-rules="saveCommentModerationRules"
      @set-comment-status="setCommentStatus"
      @bulk-set-comment-status="bulkSetCommentStatus"
      @bulk-delete-comments="bulkDeleteComments"
      @moderate-comments="moderateComments"
      @delete-comment="deleteComment"
      @export-backup="exportBackup('comments')"
    />

    <LazyAdminNotificationsPanel
      v-if="activePanel === 'notifications'"
      v-model:notifications="managedNotifications"
      v-model:notification-settings="notificationSettings"
      :admin-notifications="adminNotifications"
      :saving="saving"
      @save-notifications="saveNotifications"
      @save-notification-settings="saveNotificationSettings"
      @refresh-admin-notifications="refreshAdminNotifications"
      @select-panel="selectPanel"
      @export-backup="exportBackup('notifications')"
    />

    <LazyAdminSeoPanel
      v-if="activePanel === 'seo'"
      :articles="managedArticles"
      :projects="managedProjects"
      :friends="managedFriends"
      :about="{
        title: aboutTitle,
        description: aboutDescription,
        markdown: aboutMarkdown
      }"
    />

    <LazyAdminAiSummaryPanel
      v-if="activePanel === 'ai-summary' && adminPageReady"
      :load-settings="loadAiSummarySettings"
      :save-settings="saveAiSummarySettings"
    />

    <LazyAdminBackupPanel
      v-if="activePanel === 'backup'"
      :loading="backupLoading"
      :error="backupError"
      :result="backupRestoreResult"
      :preview-backup="previewBackupRestore"
      @export-backup="exportBackup"
      @restore-backup="restoreBackup"
    />

    <LazyAdminLogsPanel
      v-if="activePanel === 'logs'"
      :logs="adminLogs"
      :loading="logsLoading"
      :error="logsError"
      @refresh-logs="refreshLogs"
    />

    <AdminConfirmDialog
      :open="Boolean(pendingConfirmation)"
      :title="pendingConfirmation?.title || ''"
      :message="pendingConfirmation?.message || ''"
      :confirm-label="pendingConfirmation?.confirmLabel || '确认操作'"
      :tone="pendingConfirmation?.tone || 'danger'"
      @confirm="resolveAdminConfirmation(true)"
      @cancel="resolveAdminConfirmation(false)"
    />
  </div>
</template>
