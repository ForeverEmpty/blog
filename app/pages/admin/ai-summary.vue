<script setup lang="ts">
import AdminAiSummaryPanel from '~/components/admin/AdminAiSummaryPanel.vue'
import { useAdminPageContext } from '~/composables/admin/useAdminPageContext'
import type { AdminAiSummarySettings, AdminAiSummarySettingsUpdate } from '~~/shared/types/aiSummary'

const { adminFetch, ready } = useAdminPageContext()

const loadAiSummarySettings = () => adminFetch<AdminAiSummarySettings>('/api/admin/ai-summary/settings')
const saveAiSummarySettings = (body: AdminAiSummarySettingsUpdate) => (
  adminFetch<AdminAiSummarySettings>('/api/admin/ai-summary/settings', { method: 'POST', body })
)
</script>

<template>
  <AdminAiSummaryPanel
    v-if="ready"
    :load-settings="loadAiSummarySettings"
    :save-settings="saveAiSummarySettings"
  />
</template>
