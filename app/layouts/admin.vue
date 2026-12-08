<script setup lang="ts">
import { adminPanels, getAdminPanelForPath, getAdminPanelPath } from '~/config/adminPanels'
import { useAdminActions } from '~/composables/admin/useAdminActions'
import { adminPageContextKey } from '~/composables/admin/useAdminPageContext'
import type { AdminBackupScope, AdminPanel } from '~/types/admin'
import { downloadAdminBackup } from '~/utils/downloadAdminBackup'

const router = useRouter()
const { adminFetch, checkAdminSession, sessionStatus, logoutAdmin } = useAdminApi()
const ready = computed(() => sessionStatus.value.authenticated)
const activePanel = computed(() => getAdminPanelForPath(router.currentRoute.value.path))
const notice = ref('')
const newArticleRequested = ref(false)
const dataRevision = ref(0)
const setAdminNotice = (message: string) => { notice.value = message }
const { pendingConfirmation, undoActions, requestAdminConfirmation, resolveAdminConfirmation, dismissUndoAction, pushUndoAction, runUndoAction } = useAdminActions(setAdminNotice)

const selectPanel = (panel: AdminPanel) => router.push(getAdminPanelPath(panel))
const createArticle = async () => {
  newArticleRequested.value = true
  if (activePanel.value !== 'articles') await selectPanel('articles')
}

const exportBackup = async (scope: AdminBackupScope) => {
  try {
    setAdminNotice(await downloadAdminBackup(adminFetch, scope))
  } catch {
    setAdminNotice('备份导出失败，请检查服务端日志。')
  }
}

provide(adminPageContextKey, {
  adminFetch, ready, activePanel, newArticleRequested, dataRevision,
  selectPanel, exportBackup, setAdminNotice, requestAdminConfirmation, pushUndoAction
})

onMounted(() => { void checkAdminSession() })

useSiteSeo({
  title: '后台',
  description: 'ChankoBlog 后台管理。',
  path: '/admin',
  noindex: true
})
</script>

<template>
  <AdminFrame
    :active-panel="activePanel"
    :panels="adminPanels"
    :notice="notice"
    :session-status="sessionStatus"
    @create-article="createArticle"
    @logout="logoutAdmin"
  >
    <div class="grid gap-(--space-8)">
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
            <p class="m-0 text-sm font-bold text-ink">{{ action.title }}</p>
            <p class="m-0 text-[13px] leading-[1.6] text-muted">{{ action.message }}。10 秒后撤销入口会自动消失。</p>
          </div>
          <div class="flex flex-wrap gap-(--space-1)">
            <AppButton size="sm" variant="solid" :loading="action.loading" @click="runUndoAction(action)">
              <Icon name="lucide:undo-2" mode="svg" class="h-4 w-4" aria-hidden="true" />
              撤销
            </AppButton>
            <AppButton size="sm" variant="text" @click="dismissUndoAction(action.id)">忽略</AppButton>
          </div>
        </article>
      </section>

      <slot />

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
  </AdminFrame>
</template>
