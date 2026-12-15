export const useClipboardFallback = () => useState<string | null>('clipboard-fallback', () => null)

export const useClipboardText = () => {
  const fallback = useClipboardFallback()
  const route = useRoute()

  return async (text: string) => {
    const path = route.fullPath
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      if (route.fullPath === path) fallback.value = text
      return false
    }
  }
}
