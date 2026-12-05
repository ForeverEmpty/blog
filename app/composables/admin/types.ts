import type { AdminFetch } from '../useAdminApi'
import type { AdminConfirmationOptions, AdminUndoInput } from './useAdminActions'

export type AdminPanelContext = {
  adminFetch: AdminFetch
  saving: Ref<boolean>
  setAdminNotice: (message: string) => void
  refreshLogs: () => Promise<void>
}

export type AdminEditContext = AdminPanelContext & {
  requestAdminConfirmation: (options: AdminConfirmationOptions) => Promise<boolean>
  pushUndoAction: (input: AdminUndoInput) => void
}
