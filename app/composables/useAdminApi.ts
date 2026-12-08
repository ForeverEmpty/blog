import type { AdminSessionStatus } from '~/types/admin'

type AdminFetchOptions = Parameters<typeof $fetch>[1]
export type AdminFetch = <T>(request: string, options?: AdminFetchOptions) => Promise<T>

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

export const getErrorStatusCode = (error: unknown) => {
  if (!isRecord(error)) return 0
  if (typeof error.statusCode === 'number') return error.statusCode
  if (typeof error.status === 'number') return error.status
  return isRecord(error.response) && typeof error.response.status === 'number' ? error.response.status : 0
}

const isUnsafeRequest = (options?: AdminFetchOptions) => (
  !['GET', 'HEAD', 'OPTIONS'].includes(String(options?.method || 'GET').toUpperCase())
)

export const useAdminApi = () => {
  const route = useRoute()
  const router = useRouter()
  const sessionStatus = ref<AdminSessionStatus>({
    authenticated: false,
    configured: false,
    username: 'admin',
    csrfToken: '',
    expiresAt: '',
    secondsRemaining: 0,
    checkedAt: '',
    checking: false
  })
  const requestCookie = import.meta.server ? useRequestHeaders(['cookie']).cookie : undefined
  const redirecting = ref(false)
  let pendingSessionCheck: Promise<void> | undefined
  let sessionTimer: number | undefined

  const redirectToLogin = async () => {
    if (redirecting.value) return
    redirecting.value = true
    const location = { path: '/admin/login', query: { redirect: route.fullPath || '/admin' } }
    if (import.meta.client) {
      await router.replace(location)
    } else {
      await navigateTo(location)
    }
  }

  const refreshSession = async () => {
    sessionStatus.value = { ...sessionStatus.value, checking: true }
    try {
      const session = await $fetch<Omit<AdminSessionStatus, 'checkedAt' | 'checking'>>('/api/admin/auth/session')
      sessionStatus.value = { ...session, checkedAt: new Date().toISOString(), checking: false }
      if (!session.authenticated) await redirectToLogin()
    } catch {
      sessionStatus.value = {
        ...sessionStatus.value,
        authenticated: false,
        csrfToken: '',
        secondsRemaining: 0,
        checkedAt: new Date().toISOString(),
        checking: false
      }
      await redirectToLogin()
    }
  }

  const checkAdminSession = () => {
    if (import.meta.server || redirecting.value) return Promise.resolve()
    pendingSessionCheck ??= refreshSession().finally(() => { pendingSessionCheck = undefined })
    return pendingSessionCheck
  }

  const createOptions = async (options?: AdminFetchOptions) => {
    const headers = new Headers(options?.headers as HeadersInit | undefined)
    if (requestCookie && !headers.has('cookie')) headers.set('cookie', requestCookie)
    if (isUnsafeRequest(options)) {
      if (!sessionStatus.value.csrfToken) await checkAdminSession()
      headers.set('x-admin-csrf', sessionStatus.value.csrfToken)
    }
    return { ...options, headers }
  }

  const adminFetch: AdminFetch = async <T>(request: string, options?: AdminFetchOptions) => {
    try {
      return await $fetch<T>(request, await createOptions(options)) as T
    } catch (error) {
      const statusCode = getErrorStatusCode(error)
      if (statusCode === 403 && isUnsafeRequest(options)) {
        sessionStatus.value = { ...sessionStatus.value, csrfToken: '' }
        await checkAdminSession()
        if (sessionStatus.value.csrfToken && !redirecting.value) {
          return await $fetch<T>(request, await createOptions(options)) as T
        }
      }
      if (statusCode === 401 || statusCode === 403) await redirectToLogin()
      throw error
    }
  }

  const logoutAdmin = async () => {
    await adminFetch('/api/admin/auth/logout', { method: 'POST' })
    redirecting.value = true
    sessionStatus.value = { ...sessionStatus.value, authenticated: false, csrfToken: '', secondsRemaining: 0 }
    await navigateTo('/admin/login')
  }

  const checkSessionWhenVisible = () => {
    if (document.visibilityState === 'visible') void checkAdminSession()
  }

  onMounted(() => {
    sessionTimer = window.setInterval(checkAdminSession, 60_000)
    window.addEventListener('focus', checkAdminSession)
    document.addEventListener('visibilitychange', checkSessionWhenVisible)
  })
  onBeforeUnmount(() => {
    window.clearInterval(sessionTimer)
    window.removeEventListener('focus', checkAdminSession)
    document.removeEventListener('visibilitychange', checkSessionWhenVisible)
  })

  return { adminFetch, checkAdminSession, sessionStatus, logoutAdmin }
}
