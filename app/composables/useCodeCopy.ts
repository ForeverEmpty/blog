import { writeClipboardText } from '~/utils/clipboard'

export const useCodeCopy = () => {
  const status = ref<'idle' | 'copied' | 'error'>('idle')
  const icon = computed(() => ({ idle: 'lucide:copy', copied: 'lucide:check', error: 'lucide:circle-alert' })[status.value])
  let timer: ReturnType<typeof setTimeout> | undefined
  let attempt = 0

  const reset = () => {
    attempt += 1
    clearTimeout(timer)
    status.value = 'idle'
  }

  const copy = async (text: string) => {
    if (!import.meta.client || !text) {
      return
    }

    reset()
    const currentAttempt = attempt
    let result: 'copied' | 'error' = 'copied'
    try {
      await writeClipboardText(text)
    } catch {
      result = 'error'
    }

    if (attempt === currentAttempt) {
      status.value = result
      timer = setTimeout(reset, 1400)
    }
  }

  onScopeDispose(reset)
  return { status, icon, copy, reset }
}
