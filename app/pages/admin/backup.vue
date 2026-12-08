<script setup lang="ts">
import AdminBackupPanel from '~/components/admin/AdminBackupPanel.vue'
import { useAdminBackups } from '~/composables/admin/useAdminBackups'
import { useAdminPageContext } from '~/composables/admin/useAdminPageContext'

const page = useAdminPageContext()
const { backupLoading, backupError, backupRestoreResult, exportBackup, previewBackupRestore, restoreBackup } = useAdminBackups({
  ...page,
  invalidateContent: () => { page.dataRevision.value += 1 }
})
</script>

<template>
  <AdminBackupPanel
    :loading="backupLoading"
    :error="backupError"
    :result="backupRestoreResult"
    :preview-backup="previewBackupRestore"
    @export-backup="exportBackup"
    @restore-backup="restoreBackup"
  />
</template>
