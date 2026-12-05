import type { ManagedAdminNotification, ManagedNotification, ManagedNotificationSettings } from '~/types/admin'
import type { AdminPanelContext } from './types'

export const useAdminNotifications = ({ adminFetch, saving, setAdminNotice, refreshLogs }: AdminPanelContext) => {
  const { data: sourceNotifications, refresh: refreshSourceNotifications } = useAsyncData('admin-api-site-notifications', () =>
    adminFetch<ManagedNotification[]>('/api/admin/site-notifications').catch(() => []),
    {
      server: false,
      immediate: false,
      default: () => []
    }
  )
  const defaultNotificationSettings = (): ManagedNotificationSettings => ({
    emailEnabled: false,
    emailTo: '',
    emailFrom: '',
    events: [
      {
        key: 'friend.apply',
        label: '友链申请',
        description: '前台提交新的友链申请时触发。',
        siteEnabled: true,
        emailEnabled: true,
        important: true
      },
      {
        key: 'comment.waiting',
        label: '待审评论',
        description: '评论进入待审核状态时触发。',
        siteEnabled: true,
        emailEnabled: true,
        important: true
      },
      {
        key: 'ai.summary.error',
        label: 'AI 摘要失败',
        description: '文章 AI 摘要生成失败或缺少 API Key 时触发。',
        siteEnabled: true,
        emailEnabled: true,
        important: true
      },
      {
        key: 'build.failure',
        label: '构建失败',
        description: '构建失败事件写入时触发。',
        siteEnabled: true,
        emailEnabled: true,
        important: true
      }
    ]
  })
  const cloneNotificationSettings = (settings: ManagedNotificationSettings) => JSON.parse(JSON.stringify(settings)) as ManagedNotificationSettings
  const { data: sourceAdminNotifications, refresh: refreshSourceAdminNotifications } = useAsyncData('admin-api-notification-events', () =>
    adminFetch<ManagedAdminNotification[]>('/api/admin/notifications/events').catch(() => []),
    {
      server: false,
      immediate: false,
      default: () => []
    }
  )
  const { data: sourceNotificationSettings, refresh: refreshSourceNotificationSettings } = useAsyncData('admin-api-notification-settings', () =>
    adminFetch<ManagedNotificationSettings>('/api/admin/notifications/settings').catch(defaultNotificationSettings),
    {
      server: false,
      immediate: false,
      default: defaultNotificationSettings
    }
  )

  const managedNotifications = ref<ManagedNotification[]>(sourceNotifications.value)
  const adminNotifications = ref<ManagedAdminNotification[]>(sourceAdminNotifications.value)
  const notificationSettings = ref(cloneNotificationSettings(sourceNotificationSettings.value))
  const siteNotificationsLoaded = ref(false)
  const adminNotificationsLoaded = ref(false)

  const refreshSiteNotifications = async () => {
    await refreshSourceNotifications()
    managedNotifications.value = sourceNotifications.value || []
    siteNotificationsLoaded.value = true
  }

  const saveNotifications = async () => {
    saving.value = true

    try {
      managedNotifications.value = await adminFetch<ManagedNotification[]>('/api/admin/site-notifications', {
        method: 'POST',
        body: {
          notifications: managedNotifications.value
        }
      })
      setAdminNotice('站内通知配置已保存。')
      void refreshLogs()
    } catch {
      setAdminNotice('站内通知保存失败，请检查登录态和服务端日志。')
    } finally {
      saving.value = false
    }
  }

  const refreshAdminNotifications = async () => {
    try {
      await Promise.all([
        refreshSourceAdminNotifications(),
        refreshSourceNotificationSettings()
      ])

      adminNotifications.value = sourceAdminNotifications.value || []
      notificationSettings.value = cloneNotificationSettings(sourceNotificationSettings.value || defaultNotificationSettings())
      adminNotificationsLoaded.value = true
    } catch {
      setAdminNotice('后台通知读取失败，请检查登录态和服务端日志。')
    }
  }

  const saveNotificationSettings = async () => {
    saving.value = true

    try {
      const settings = await adminFetch<ManagedNotificationSettings>('/api/admin/notifications/settings', {
        method: 'POST',
        body: notificationSettings.value
      })

      notificationSettings.value = cloneNotificationSettings(settings)
      setAdminNotice('通知邮件发送策略已保存。')
      void refreshLogs()
    } catch {
      setAdminNotice('通知邮件策略保存失败，请检查登录态和服务端日志。')
    } finally {
      saving.value = false
    }
  }

  return {
    managedNotifications,
    adminNotifications,
    notificationSettings,
    siteNotificationsLoaded,
    adminNotificationsLoaded,
    refreshSiteNotifications,
    refreshAdminNotifications,
    saveNotifications,
    saveNotificationSettings
  }
}
