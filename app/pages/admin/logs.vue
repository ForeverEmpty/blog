<script setup lang="ts">
import AdminLogsPanel from '~/components/admin/AdminLogsPanel.vue'
import { useAdminPageContext, useAdminPageLoad } from '~/composables/admin/useAdminPageContext'
import type { ManagedAdminLog } from '~/types/admin'

const { adminFetch } = useAdminPageContext()
const adminLogs = ref<ManagedAdminLog[]>([])
const logsLoading = ref(false)
const logsError = ref('')

const refreshLogs = async () => {
  logsLoading.value = true
  logsError.value = ''
  try {
    adminLogs.value = await adminFetch<ManagedAdminLog[]>('/api/admin/logs')
  } catch {
    logsError.value = '后台日志读取失败，请确认 PostgreSQL 配置可用。'
  } finally {
    logsLoading.value = false
  }
}

useAdminPageLoad('logs', refreshLogs)
</script>

<template>
  <AdminLogsPanel
    :logs="adminLogs"
    :loading="logsLoading"
    :error="logsError"
    @refresh-logs="refreshLogs"
  />
</template>
