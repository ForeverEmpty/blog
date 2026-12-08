import type { AdminBackupPayload, AdminBackupRestorePreview, AdminBackupRestoreResult, AdminBackupScope } from '~/types/admin'
import type { AdminPanelContext } from './types'
import type { AdminConfirmationOptions } from './useAdminActions'
import { downloadAdminBackup } from '~/utils/downloadAdminBackup'

export const useAdminBackups = ({
  adminFetch, setAdminNotice, requestAdminConfirmation, invalidateContent
}: Omit<AdminPanelContext, 'saving'> & {
  requestAdminConfirmation: (options: AdminConfirmationOptions) => Promise<boolean>
  invalidateContent: () => void
}) => {
  const backupLoading = ref(false)
  const backupError = ref('')
  const backupRestoreResult = ref<AdminBackupRestoreResult | null>(null)

  const exportBackup = async (scope: AdminBackupScope = 'full') => {
    backupLoading.value = true
    backupError.value = ''

    try {
      setAdminNotice(await downloadAdminBackup(adminFetch, scope))
    } catch {
      backupError.value = '备份导出失败，请检查服务端日志。'
    } finally {
      backupLoading.value = false
    }
  }

  const previewBackupRestore = (backup: AdminBackupPayload) => (
    adminFetch<AdminBackupRestorePreview>('/api/admin/backup/preview', {
      method: 'POST',
      body: backup
    })
  )

  const restoreBackup = async (backup: AdminBackupPayload) => {
    const confirmed = await requestAdminConfirmation({
      title: '恢复数据备份',
      message: '该操作会覆盖当前同名文章、数据 JSON 与媒体文件，并按主键恢复备份内的数据库记录。恢复前服务端会自动生成本地恢复点，但仍建议确认备份来源可靠。',
      confirmLabel: '恢复备份',
      tone: 'warning'
    })

    if (!confirmed) {
      return
    }

    backupLoading.value = true
    backupError.value = ''

    try {
      backupRestoreResult.value = await adminFetch<AdminBackupRestoreResult>('/api/admin/backup/restore', {
        method: 'POST',
        body: backup
      })

      invalidateContent()
      setAdminNotice(`已恢复 ${backupRestoreResult.value.restoredCount} 个文件。`)
    } catch {
      backupError.value = '备份恢复失败，请确认备份格式和文件大小。'
    } finally {
      backupLoading.value = false
    }
  }

  return {
    backupLoading,
    backupError,
    backupRestoreResult,
    exportBackup,
    previewBackupRestore,
    restoreBackup
  }
}
