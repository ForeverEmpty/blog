export const useCodeCopy = () => {
  const writeClipboardText = useClipboardText()
  const status = ref<'idle' | 'copied'>('idle')
  const icon = computed(() => status.value === 'copied' ? 'lucide:check' : 'lucide:copy')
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
    const copied = await writeClipboardText(text)

    if (attempt === currentAttempt && copied) {
      status.value = 'copied'
      timer = setTimeout(reset, 1400)
    }
  }

  onScopeDispose(reset)
  return { status, icon, copy, reset }
}
