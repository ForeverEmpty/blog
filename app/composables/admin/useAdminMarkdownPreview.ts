import type { AdminFetch } from '../useAdminApi'

type PreviewInput = { markdown: string, title: string, description: string }

export const useAdminMarkdownPreview = (
  adminFetch: AdminFetch,
  input: () => PreviewInput,
  isActive: () => boolean,
  errorMessage: string
) => {
  const value = shallowRef<unknown>(null)
  const pending = ref(false)
  const error = ref('')
  let timer: ReturnType<typeof setTimeout> | undefined
  let requestId = 0

  const refresh = async () => {
    clearTimeout(timer)
    const id = ++requestId
    pending.value = true
    error.value = ''

    try {
      const result = await adminFetch('/api/admin/markdown-preview', { method: 'POST', body: input() })
      if (id === requestId) value.value = result
    } catch {
      if (id === requestId) error.value = errorMessage
    } finally {
      if (id === requestId) pending.value = false
    }
  }

  watch(input, () => {
    if (import.meta.client && isActive()) {
      requestId += 1
      clearTimeout(timer)
      timer = setTimeout(refresh, 220)
    }
  }, { immediate: true })

  onScopeDispose(() => {
    requestId += 1
    clearTimeout(timer)
  })
  return { value, pending, error, refresh }
}
