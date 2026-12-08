const storageKey = 'chankoblog-reading-mode'

export const useReadingMode = () => {
  const route = useRoute()
  const preference = useState('chanko-reading-mode', () => false)
  const isArticlePage = computed(() => /^\/blog\/[^/]+\/?$/.test(route.path))
  const isReadingMode = computed(() => preference.value && isArticlePage.value)

  const restoreReadingMode = () => {
    try {
      preference.value = localStorage.getItem(storageKey) === '1'
    } catch {
      // Reading mode still works for this visit when storage is unavailable.
    }
  }

  const setReadingMode = (enabled: boolean) => {
    preference.value = enabled && isArticlePage.value
    if (import.meta.client) {
      try {
        localStorage.setItem(storageKey, preference.value ? '1' : '0')
      } catch {
        // The current mode is already set in memory.
      }
    }
  }

  return { isArticlePage, isReadingMode, restoreReadingMode, setReadingMode }
}
