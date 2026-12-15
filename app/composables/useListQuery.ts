import type { LocationQuery } from 'vue-router'

export const queryValueList = (value: unknown) => (
  Array.isArray(value) ? value : [value]
).filter((item): item is string => typeof item === 'string' && item.trim().length > 0)

export const searchFilterExpression = (key: string, value: string) => `${key}="${value.replaceAll('"', '\\"')}"`

export const updateListFilterQuery = (query: LocationQuery, key: string, value: string) => {
  const next = { ...query }
  delete next.page
  if (key === 'tag') delete next.tags
  if (key === 'q') delete next.search
  if (value) next[key] = value
  else delete next[key]
  return next
}

export const useListQuery = <Extra extends string = never>(additionalFilters: readonly Extra[] = []) => {
  const route = useRoute()
  const router = useRouter()
  const categories = computed(() => queryValueList(route.query.category))
  const tags = computed(() => [...queryValueList(route.query.tag), ...queryValueList(route.query.tags)])
  const search = computed(() => [...queryValueList(route.query.q), ...queryValueList(route.query.search)].join(' ').trim())

  const setFilter = (key: 'category' | 'tag' | 'q' | Extra, value: string) => (
    router.push({ query: updateListFilterQuery(route.query, key, value) })
  )

  const matchesTaxonomy = (item: { category?: string, tags?: readonly string[] }) => (
    (!categories.value.length || categories.value.includes(item.category ?? '')) &&
    (!tags.value.length || item.tags?.some(tag => tags.value.includes(tag)) === true)
  )

  const clearFilters = async () => {
    const query = { ...route.query }
    for (const key of ['category', 'tag', 'tags', 'q', 'search', 'page', ...additionalFilters]) {
      delete query[key]
    }
    await router.push({ query })
  }

  const paginate = <T>(items: Ref<T[]>, pageSize: Ref<number>) => {
    const count = computed(() => items.value.length)
    const pageCount = computed(() => Math.max(1, Math.ceil(count.value / pageSize.value)))
    const currentPage = computed(() => {
      const requestedPage = Number.parseInt(String(route.query.page || '1'), 10) || 1
      return Math.min(Math.max(1, requestedPage), pageCount.value)
    })
    const startIndex = computed(() => (currentPage.value - 1) * pageSize.value)
    const pageItems = computed(() => items.value.slice(startIndex.value, startIndex.value + pageSize.value))

    const setPage = async (page: number) => {
      const query = { ...route.query }
      if (page > 1) {
        query.page = String(page)
      } else {
        delete query.page
      }
      await router.push({ query })
    }

    return { count, pageCount, currentPage, startIndex, pageItems, setPage }
  }

  return { categories, tags, search, setFilter, matchesTaxonomy, clearFilters, paginate }
}
