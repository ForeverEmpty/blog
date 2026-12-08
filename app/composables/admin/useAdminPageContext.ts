import type { InjectionKey } from 'vue'
import type { AdminBackupScope, AdminPanel } from '~/types/admin'
import type { AdminEditContext } from './types'

type AdminPageContext = Omit<AdminEditContext, 'saving'> & {
  ready: Readonly<Ref<boolean>>
  activePanel: Readonly<Ref<AdminPanel>>
  newArticleRequested: Ref<boolean>
  dataRevision: Ref<number>
  selectPanel: (panel: AdminPanel) => Promise<unknown>
  exportBackup: (scope: AdminBackupScope) => Promise<void>
}

export const adminPageContextKey: InjectionKey<AdminPageContext> = Symbol('admin-page-context')

export const useAdminPageContext = () => {
  const context = inject(adminPageContextKey)
  if (!context) throw new Error('Admin pages require the admin layout')

  return { ...context, saving: ref(false) }
}

export const useAdminPageLoad = (panel: AdminPanel, load: () => Promise<void>) => {
  const context = inject(adminPageContextKey)
  if (!context) throw new Error('Admin pages require the admin layout')

  let loadedRevision: number | undefined
  watch([context.ready, context.activePanel, context.dataRevision], async ([ready, activePanel, revision], _, onCleanup) => {
    if (!import.meta.client || !ready || activePanel !== panel || loadedRevision === revision) return

    loadedRevision = revision
    let active = true
    onCleanup(() => { active = false })

    try {
      await load()
    } catch {
      if (loadedRevision === revision) loadedRevision = undefined
      if (active) context.setAdminNotice('当前后台页面数据加载失败，请检查登录态和服务端日志。')
    }
  }, { immediate: true, flush: 'post' })
}
