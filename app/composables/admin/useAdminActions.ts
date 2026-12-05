export type AdminConfirmationOptions = {
  title: string
  message: string
  confirmLabel?: string
  tone?: 'danger' | 'warning'
}

type PendingAdminConfirmation = Required<Pick<AdminConfirmationOptions, 'title' | 'message' | 'tone'>> & {
  confirmLabel: string
  resolve: (confirmed: boolean) => void
}

type AdminUndoAction = {
  id: number
  title: string
  message: string
  loading: boolean
  run: () => Promise<void>
  timer?: ReturnType<typeof setTimeout>
}

export type AdminUndoInput = Pick<AdminUndoAction, 'title' | 'message' | 'run'>

export const useAdminActions = (setAdminNotice: (message: string) => void) => {
  const pendingConfirmation = ref<PendingAdminConfirmation | null>(null)
  const undoActions = ref<AdminUndoAction[]>([])
  let undoActionId = 0

  const requestAdminConfirmation = (options: AdminConfirmationOptions) => new Promise<boolean>((resolve) => {
    resolveAdminConfirmation(false)
    pendingConfirmation.value = {
      title: options.title,
      message: options.message,
      confirmLabel: options.confirmLabel || '确认操作',
      tone: options.tone || 'danger',
      resolve
    }
  })

  const resolveAdminConfirmation = (confirmed: boolean) => {
    const confirmation = pendingConfirmation.value

    if (!confirmation) {
      return
    }

    pendingConfirmation.value = null
    confirmation.resolve(confirmed)
  }

  const dismissUndoAction = (id: number) => {
    const action = undoActions.value.find((item) => item.id === id)

    if (action?.timer) {
      clearTimeout(action.timer)
    }

    undoActions.value = undoActions.value.filter((item) => item.id !== id)
  }

  const pushUndoAction = (input: AdminUndoInput) => {
    const action: AdminUndoAction = {
      id: undoActionId += 1,
      title: input.title,
      message: input.message,
      loading: false,
      run: input.run
    }

    action.timer = setTimeout(() => {
      dismissUndoAction(action.id)
    }, 10000)

    const nextActions = [action, ...undoActions.value]

    for (const removedAction of nextActions.slice(3)) {
      if (removedAction.timer) {
        clearTimeout(removedAction.timer)
      }
    }

    undoActions.value = nextActions.slice(0, 3)
  }

  const runUndoAction = async (action: AdminUndoAction) => {
    action.loading = true

    try {
      await action.run()
      dismissUndoAction(action.id)
    } catch {
      action.loading = false
      setAdminNotice('撤销失败，请检查服务端日志或使用备份恢复。')
    }
  }

  onScopeDispose(() => {
    resolveAdminConfirmation(false)
    for (const action of undoActions.value) clearTimeout(action.timer)
  })

  return {
    pendingConfirmation,
    undoActions,
    requestAdminConfirmation,
    resolveAdminConfirmation,
    dismissUndoAction,
    pushUndoAction,
    runUndoAction
  }
}
