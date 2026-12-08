<script setup lang="ts">
import AdminNotificationsPanel from '~/components/admin/AdminNotificationsPanel.vue'
import { useAdminNotifications } from '~/composables/admin/useAdminNotifications'
import { useAdminPageContext, useAdminPageLoad } from '~/composables/admin/useAdminPageContext'

defineOptions({ name: 'AdminNotificationsPage' })

const page = useAdminPageContext()
const { saving, exportBackup, selectPanel } = page
const {
  managedNotifications,
  adminNotifications,
  notificationSettings,
  refreshSiteNotifications,
  refreshAdminNotifications,
  saveNotifications,
  saveNotificationSettings
} = useAdminNotifications(page)

useAdminPageLoad('notifications', async () => {
  await Promise.all([refreshSiteNotifications(), refreshAdminNotifications()])
})
</script>

<template>
  <AdminNotificationsPanel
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
</template>
