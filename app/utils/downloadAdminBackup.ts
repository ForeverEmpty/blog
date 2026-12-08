import type { AdminBackupPayload, AdminBackupScope } from '~/types/admin'
import type { AdminFetch } from '~/composables/useAdminApi'

const scopeLabels: Record<AdminBackupScope, string> = {
  full: '完整', articles: '文章', media: '媒体', projects: '项目',
  friends: '友链', about: '关于', comments: '评论', notifications: '通知'
}

export const downloadAdminBackup = async (adminFetch: AdminFetch, scope: AdminBackupScope) => {
  const backup = await adminFetch<AdminBackupPayload>(`/api/admin/backup?scope=${encodeURIComponent(scope)}`)
  const timestamp = String(backup.createdAt || new Date().toISOString()).replace(/[:.]/g, '-')
  const blob = new Blob([`${JSON.stringify(backup, null, 2)}\n`], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `chankoblog-backup-${backup.scope || 'full'}-${timestamp}.json`
  document.body.append(link)
  try {
    link.click()
  } finally {
    link.remove()
    URL.revokeObjectURL(url)
  }

  return `已导出${scopeLabels[scope]}备份，包含 ${backup.files.length} 个文件和 ${backup.database?.walineComments.length || 0} 条评论记录。`
}
