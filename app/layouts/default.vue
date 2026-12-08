<script setup lang="ts">
import type { ProjectListEntry } from '~/types/project'
import { isEditableShortcutTarget } from '~/utils/keyboardShortcuts'
import type { PublicArticleListItem } from '~~/server/utils/publicArticles'

type LayoutNotification = {
  id: string
  title: string
  body: string
  date?: string
  level?: 'info' | 'success' | 'warning' | 'danger'
  href?: string
  hrefLabel?: string
  pinned?: boolean
  enabled?: boolean
}

const appConfig = useAppConfig()
const { isActiveNavigation } = useActiveNavigation()
const { isReadingMode, restoreReadingMode } = useReadingMode()
const searchOpen = ref(false)
let searchTrigger: HTMLElement | undefined

const { data: siteSearchArticles, status: articleSearchStatus, execute: loadSearchArticles } = useFetch<PublicArticleListItem[]>('/api/blog?search=1', {
  key: 'site-search-articles',
  server: false,
  immediate: false,
  default: () => []
})
const sortedSiteSearchArticles = computed(() => (
  sortArticles(siteSearchArticles.value).filter(isPublicArticle)
))
const { data: siteSearchProjects, status: projectSearchStatus, execute: loadSearchProjects } = useFetch<ProjectListEntry[]>('/api/projects', {
  key: 'site-search-projects',
  server: false,
  immediate: false,
  default: () => appConfig.projects.items ?? []
})
const searchLoading = computed(() => articleSearchStatus.value === 'pending' || projectSearchStatus.value === 'pending')
const searchLoadError = computed(() => articleSearchStatus.value === 'error' || projectSearchStatus.value === 'error')

const loadSearchData = () => {
  if (articleSearchStatus.value === 'idle' || articleSearchStatus.value === 'error') {
    void loadSearchArticles()
  }
  if (projectSearchStatus.value === 'idle' || projectSearchStatus.value === 'error') {
    void loadSearchProjects()
  }
}

const openSearch = () => {
  if (searchOpen.value) return

  const active = document.activeElement
  searchTrigger = active instanceof HTMLElement ? active : undefined
  searchOpen.value = true
  loadSearchData()
}

const closeSearch = async () => {
  searchOpen.value = false
  const trigger = searchTrigger
  searchTrigger = undefined
  await nextTick()
  trigger?.focus({ preventScroll: true })
}

const handleSearchShortcut = (event: KeyboardEvent) => {
  if (
    event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.shiftKey ||
    (!event.ctrlKey && !event.metaKey) || event.key.toLowerCase() !== 'k' || isEditableShortcutTarget(event.target) ||
    document.querySelector('[role="dialog"][aria-modal="true"]')
  ) {
    return
  }

  event.preventDefault()
  openSearch()
}

watch(isReadingMode, (active) => {
  if (import.meta.client) document.documentElement.classList.toggle('reader-mode', active)
}, { flush: 'sync' })

onMounted(() => {
  restoreReadingMode()
  document.documentElement.classList.toggle('reader-mode', isReadingMode.value)
  document.addEventListener('keydown', handleSearchShortcut)
})

onBeforeUnmount(() => {
  document.documentElement.classList.remove('reader-mode')
  document.removeEventListener('keydown', handleSearchShortcut)
})

const { data: siteNotifications } = useLazyFetch<LayoutNotification[]>('/api/notifications', {
  key: 'site-notifications',
  server: false,
  default: () => []
})
</script>

<template>
  <main class="min-h-screen overflow-x-clip bg-paper bg-[linear-gradient(90deg,var(--line)_1px,transparent_1px)] bg-size-[96px_96px]">
    <header
      class="site-header sticky top-0 z-10 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-(--space-4) border-b border-[color-mix(in_oklch,var(--line),transparent_24%)] bg-paper px-[clamp(var(--space-3),5vw,var(--space-8))] py-(--space-3) transition-[opacity,transform] duration-300 max-[760px]:grid-cols-[auto_minmax(0,1fr)] max-[760px]:gap-x-(--space-2) max-[760px]:gap-y-(--space-1) max-[760px]:p-(--space-2)"
      aria-label="站点导航"
    >
      <NuxtLink
        class="inline-flex min-h-11 w-11 items-center justify-center rounded-token bg-transparent p-0.5"
        :to="appConfig.site.homeHref"
        :aria-label="appConfig.site.homeAriaLabel"
      >
        <img
          src="/favicon.svg"
          :alt="appConfig.site.name"
          class="h-10 w-10 object-contain"
          width="40"
          height="40"
        >
      </NuxtLink>
      <nav class="flex flex-wrap gap-(--space-2) text-sm text-muted max-[760px]:order-3 max-[760px]:col-span-full max-[760px]:grid max-[760px]:grid-cols-3 max-[760px]:gap-1 max-[380px]:grid-cols-2" aria-label="主导航">
        <AppLinkButton
          v-for="item in appConfig.navigation.main"
          :key="item.label"
          variant="text"
          class="max-[760px]:min-h-10 max-[760px]:w-full max-[760px]:px-1 max-[760px]:text-[14px]"
          :href="item.href"
          :active="isActiveNavigation(item.href)"
        >
          {{ item.label }}
        </AppLinkButton>
      </nav>
      <div class="flex items-center justify-end gap-1 justify-self-end max-[760px]:min-w-0">
        <AppButton
          class="justify-self-end"
          variant="icon"
          aria-label="打开搜索"
          aria-keyshortcuts="Control+K Meta+K"
          title="打开搜索（Ctrl / ⌘ + K）"
          @click="openSearch"
        >
          <Icon name="lucide:search" mode="svg" class="h-5 w-5" aria-hidden="true" />
        </AppButton>
        <ThemeModeToggle v-if="!isReadingMode" class="justify-self-end" />
        <SiteControlPanel
          :notifications="siteNotifications"
          :admin-href="appConfig.navigation.admin.href"
          :admin-label="appConfig.navigation.admin.label"
          :admin-active="isActiveNavigation(appConfig.navigation.admin.href)"
          subscribe-href="/subscribe"
          :subscribe-label="`${appConfig.subscribe.title}中心`"
        />
      </div>
    </header>

    <SiteSearchDialog
      :open="searchOpen"
      :articles="sortedSiteSearchArticles"
      :projects="siteSearchProjects"
      :loading="searchLoading"
      :load-error="searchLoadError"
      @close="closeSearch"
      @retry="loadSearchData"
    />

    <slot />

    <SiteFooter class="site-footer" />
  </main>
</template>
