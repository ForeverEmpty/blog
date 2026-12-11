<script setup lang="ts">
import { useAdminPageContext, useAdminPageLoad } from '~/composables/admin/useAdminPageContext'
import type { AdminDatabaseMode, AdminDatabaseStatus } from '~~/shared/types/adminDatabase'

const { adminFetch, dataRevision, setAdminNotice } = useAdminPageContext()
const status = shallowRef<AdminDatabaseStatus>()
const mode = ref<AdminDatabaseMode>('postgres')
const loading = ref(false)
const saving = ref(false)
const errorMessage = ref('')
const modeOptions = [
  { value: 'postgres', label: '仅 PostgreSQL' },
  { value: 'postgres-fallback', label: 'PostgreSQL 优先，SQLite 兜底' },
  { value: 'sqlite', label: '仅 SQLite' }
] as const
const refresh = async () => {
  loading.value = true
  errorMessage.value = ''
  try {
    status.value = await adminFetch<AdminDatabaseStatus>('/api/admin/database/settings')
    mode.value = status.value.mode
  } catch {
    errorMessage.value = '数据库配置读取失败，请检查服务端日志。'
  } finally {
    loading.value = false
  }
}

const save = async (resumePostgres = false) => {
  if (!status.value || saving.value) return

  saving.value = true
  errorMessage.value = ''
  try {
    status.value = await adminFetch<AdminDatabaseStatus>('/api/admin/database/settings', {
      method: 'POST',
      body: { mode: resumePostgres ? 'postgres-fallback' : mode.value, resumePostgres }
    })
    mode.value = status.value.mode
    dataRevision.value += 1
    setAdminNotice(resumePostgres ? 'SQLite 记录已同步，后台已切回 PostgreSQL。' : '后台数据库配置已保存。')
  } catch (error) {
    const response = error as { data?: { data?: { message?: string } } }
    errorMessage.value = response.data?.data?.message || '数据库切换失败，请检查服务端日志。'
  } finally {
    saving.value = false
  }
}

useAdminPageLoad('database', refresh)
</script>

<template>
  <section class="grid gap-(--space-3) border-y border-line p-(--space-2)" aria-labelledby="admin-database-title">
    <header class="grid gap-1">
      <h2 id="admin-database-title" class="m-0 font-display text-[40px] leading-none">数据库</h2>
      <p class="m-0 text-sm leading-relaxed text-muted">用于后台日志、文章版本和自动保存。评论仍由 Waline 管理。</p>
    </header>

    <div v-if="status" class="grid gap-(--space-2) border-t border-line pt-(--space-2)">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="m-0 text-sm text-muted">当前使用 <strong class="text-ink">{{ status.active === 'sqlite' ? 'SQLite' : 'PostgreSQL' }}</strong></p>
        <AppButton size="sm" :loading="loading" :disabled="saving" @click="refresh">刷新状态</AppButton>
      </div>
      <AppSelect v-model="mode" :options="modeOptions" :disabled="saving || loading" label="运行模式" size="md" class="max-w-100" />
      <p class="m-0 text-sm text-muted">SQLite 文件 <code>{{ status.sqlitePath }}</code></p>
      <p class="m-0 text-sm leading-relaxed text-muted">兜底模式会尝试用 PostgreSQL 的现有记录初始化 SQLite。连接中断后，后台继续使用 SQLite，直到管理员同步记录并切回。</p>
      <div class="flex flex-wrap gap-2">
        <AppButton size="sm" variant="solid" :loading="saving" :disabled="loading || mode === status.mode" @click="save()">保存数据库配置</AppButton>
        <AppButton v-if="status.fallbackSince" size="sm" :disabled="saving || loading" @click="save(true)">同步记录并切回 PostgreSQL</AppButton>
      </div>
    </div>
    <p v-else-if="loading" class="m-0 text-sm text-muted" role="status">正在读取数据库配置</p>
    <AppButton v-else size="sm" class="justify-self-start" @click="refresh">重新读取</AppButton>
    <p v-if="errorMessage" class="m-0 text-sm text-muted" role="alert">{{ errorMessage }}</p>
  </section>
</template>
