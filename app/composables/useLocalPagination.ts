export const useLocalPagination = <T>(getItems: () => readonly T[], pageSize: number) => {
  const page = ref(1)
  const total = computed(() => getItems().length)
  const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))
  const pageItems = computed(() => {
    const start = (page.value - 1) * pageSize
    return getItems().slice(start, start + pageSize)
  })
  const setPage = (nextPage: number) => {
    page.value = Math.min(Math.max(1, nextPage), pageCount.value)
  }

  watch(pageCount, () => setPage(page.value), { flush: 'sync' })

  return { page, total, pageCount, pageItems, setPage }
}
