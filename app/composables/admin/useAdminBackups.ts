import type { AdminBackupPayload, AdminBackupRestorePreview, AdminBackupRestoreResult, AdminBackupScope } from '~/types/admin'
import type { AdminPanelContext } from './types'
import type { AdminConfirmationOptions } from './useAdminActions'

export const useAdminBackups = ({
  adminFetch, setAdminNotice, refreshLogs, requestAdminConfirmation, refreshAfterRestore
}: Omit<AdminPanelContext, 'saving'> & {
  requestAdminConfirmation: (options: AdminConfirmationOptions) => Promise<boolean>
  refreshAfterRestore: () => Promise<void>
}) => {
  const backupLoading = ref(false)
  const backupError = ref('')
  const backupRestoreResult = ref<AdminBackupRestoreResult | null>(null)

  const backupScopeLabels: Record<AdminBackupScope, string> = {
    full: '完整',
    articles: '文章',
    media: '媒体',
    projects: '项目',
    friends: '友链',
    about: '关于',
    comments: '评论',
    notifications: '通知'
  }

  const getBackupFilename = (backup: AdminBackupPayload) => {
    const timestamp = String(backup.createdAt || new Date().toISOString()).replace(/[:.]/g, '-')
    const scope = backup.scope || 'full'

    return `chankoblog-backup-${scope}-${timestamp}.json`
  }

  const exportBackup = async (scope: AdminBackupScope = 'full') => {
    backupLoading.value = true
    backupError.value = ''

    try {
      const backup = await adminFetch<AdminBackupPayload>(`/api/admin/backup?scope=${encodeURIComponent(scope)}`)
      const blob = new Blob([`${JSON.stringify(backup, null, 2)}\n`], {
        type: 'application/json;charset=utf-8'
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')

      link.href = url
      link.download = getBackupFilename(backup)
      document.body.append(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      void refreshLogs()
      setAdminNotice(`已导出${backupScopeLabels[scope]}备份，包含 ${backup.files.length} 个文件和 ${backup.database?.walineComments.length || 0} 条评论记录。`)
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

      await refreshAfterRestore()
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
