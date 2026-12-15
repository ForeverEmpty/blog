<script setup lang="ts">
import type { ArticleListEntry } from '~/types/article'
import { updateListFilterQuery } from '~/composables/useListQuery'
import { normalizeMediaUrl } from '~~/shared/utils/mediaUrl'

const props = defineProps<{
  article: ArticleListEntry
  position: number
  headingLevel: 2 | 3
  compact: boolean
  highlightTerms: string[]
  searchExcerpt: string
}>()

const titleWindow = ref<HTMLElement | null>(null)
const titleText = ref<HTMLElement | null>(null)
const overflow = ref(0)
const titleMotion = computed(() => overflow.value > 0 ? {
  '--title-offset': `-${overflow.value}px`,
  '--title-duration': `${Math.max(800, Math.round(overflow.value * 7))}ms`
} : undefined)
let titleObserver: ResizeObserver | undefined

onMounted(() => {
  const viewport = titleWindow.value
  const text = titleText.value
  if (!viewport || !text) return

  const measure = () => {
    overflow.value = Math.max(0, Math.ceil(text.getBoundingClientRect().width - viewport.clientWidth))
  }
  measure()
  if (typeof ResizeObserver !== 'function') return
  titleObserver = new ResizeObserver(measure)
  titleObserver.observe(viewport)
  titleObserver.observe(text)
})
onBeforeUnmount(() => titleObserver?.disconnect())

const coverUrl = computed(() => normalizeMediaUrl(props.article.coverUrl))
const coverImage = ref<HTMLImageElement | null>(null)
const failedCover = ref<string>()
const cover = computed(() => coverUrl.value === failedCover.value ? undefined : coverUrl.value)
const hideFailedCover = () => {
  failedCover.value = coverImage.value?.getAttribute('src') ?? undefined
}

watch(coverImage, (image) => {
  if (image?.complete && !image.naturalWidth) hideFailedCover()
}, { flush: 'post' })

const route = useRoute()
const filterHref = (key: 'category' | 'tag', value: string) => ({
  path: '/blog',
  query: updateListFilterQuery(route.path.replace(/\/$/, '') === '/blog' ? route.query : {}, key, value)
})
</script>

<template>
  <article
    class="article-list-item group relative grid items-center gap-(--space-4) overflow-hidden border-b border-line px-(--space-2) py-(--space-4) text-ink before:absolute before:inset-0 before:z-0 before:origin-left before:scale-x-0 before:bg-ink before:transition-transform before:duration-420 before:ease-[cubic-bezier(.2,.8,.2,1)] hover:text-paper hover:before:scale-x-100 focus-within:text-paper focus-within:before:scale-x-100 max-[760px]:min-h-34 max-[760px]:gap-(--space-2)"
    :class="[
      compact ? 'min-h-38' : 'min-h-42',
      cover
        ? 'grid-cols-[72px_minmax(0,1fr)_clamp(112px,18vw,224px)] max-[760px]:grid-cols-[40px_minmax(0,1fr)_minmax(96px,20%)] max-[520px]:grid-cols-[32px_minmax(0,1fr)]'
        : 'grid-cols-[72px_minmax(0,1fr)_auto] max-[760px]:grid-cols-[48px_minmax(0,1fr)]'
    ]"
  >
    <NuxtLink
      class="absolute inset-0 z-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
      :to="article.path"
      :aria-label="`阅读文章：${article.title}`"
    />
    <span class="pointer-events-none relative z-2 font-display text-[28px] text-quiet transition-colors duration-200 group-hover:text-paper group-focus-within:text-paper">
      {{ String(position).padStart(2, "0") }}
    </span>
    <div class="pointer-events-none relative z-2 grid min-w-0 gap-(--space-1)">
      <div class="flex flex-wrap items-center gap-x-(--space-2) gap-y-(--space-1)">
        <p class="m-0 text-[13px] font-bold uppercase tracking-normal text-muted transition-colors duration-200 group-hover:text-paper group-focus-within:text-paper">
          <AppSearchHighlight :text="article.date" :terms="highlightTerms" />
        </p>
        <NuxtLink
          class="pointer-events-auto relative z-2 text-[13px] font-bold uppercase tracking-normal text-muted underline-offset-4 transition-colors duration-200 hover:underline group-hover:text-paper group-focus-within:text-paper"
          :to="filterHref('category', article.category || '未分类')"
          :aria-label="`筛选分类：${article.category || '未分类'}`"
        >
          <AppSearchHighlight :text="article.category || '未分类'" :terms="highlightTerms" />
        </NuxtLink>
        <span
          v-if="article.pinned"
          class="inline-flex items-center gap-1 border border-line px-1 py-0.5 text-[12px] font-bold uppercase tracking-normal text-muted transition-colors duration-200 group-hover:border-paper group-hover:text-paper group-focus-within:border-paper group-focus-within:text-paper"
        >
          <Icon name="lucide:pin" mode="svg" class="h-3.5 w-3.5" aria-hidden="true" />
          置顶
        </span>
        <span
          v-if="article.locked"
          class="inline-flex items-center gap-1 border border-line px-1 py-0.5 text-[12px] font-bold uppercase tracking-normal text-muted transition-colors duration-200 group-hover:border-paper group-hover:text-paper group-focus-within:border-paper group-focus-within:text-paper"
        >
          <Icon name="lucide:lock" mode="svg" class="h-3.5 w-3.5" aria-hidden="true" />
          已锁定
        </span>
      </div>
      <component
        :is="`h${headingLevel}`"
        ref="titleWindow"
        class="article-list-title m-0 min-w-0 overflow-hidden font-display text-[72px] font-normal leading-tight tracking-normal max-[1100px]:text-[56px] max-[520px]:text-[36px]"
        :data-overflow="overflow > 0 ? '' : undefined"
        :style="titleMotion"
      >
        <span ref="titleText" class="article-list-title__text block wrap-anywhere">
          <AppSearchHighlight :text="article.title" :terms="highlightTerms" />
        </span>
      </component>
      <p
        class="m-0 line-clamp-3 max-w-180 text-lg leading-[1.55] text-muted text-pretty transition-colors duration-200 group-hover:text-paper group-focus-within:text-paper"
        data-nosnippet
      >
        <AppSearchHighlight :text="article.description" :terms="highlightTerms" />
      </p>
      <p
        v-if="searchExcerpt"
        class="m-0 line-clamp-2 max-w-180 border-l border-line pl-(--space-2) text-sm font-bold leading-[1.55] text-muted transition-colors duration-200 group-hover:border-paper group-hover:text-paper group-focus-within:border-paper group-focus-within:text-paper"
        data-nosnippet
      >
        正文匹配：
        <AppSearchHighlight :text="searchExcerpt" :terms="highlightTerms" />
      </p>
      <ul
        v-if="(article.tags || []).length > 0"
        class="m-0 flex list-none flex-wrap gap-(--space-1) p-0"
        aria-label="文章标签"
      >
        <li
          v-for="tag in (article.tags || []).slice(0, 3)"
          :key="tag"
          class="relative z-2"
        >
          <NuxtLink
            class="pointer-events-auto block border border-line px-(--space-1) py-1 text-[12px] font-bold leading-none text-muted underline-offset-4 transition-colors duration-200 hover:underline group-hover:border-paper group-hover:text-paper group-focus-within:border-paper group-focus-within:text-paper"
            :to="filterHref('tag', tag)"
            :aria-label="`筛选标签：${tag}`"
          >
            <AppSearchHighlight :text="tag" :terms="highlightTerms" />
          </NuxtLink>
        </li>
      </ul>
    </div>
    <img
      v-if="cover"
      :key="cover"
      ref="coverImage"
      :src="cover"
      alt=""
      loading="lazy"
      decoding="async"
      class="pointer-events-none relative z-2 block aspect-[16/10] w-full border border-line bg-code-surface object-cover max-[520px]:col-start-2 max-[520px]:max-w-60 group-hover:border-paper group-focus-within:border-paper"
      @error="hideFailedCover"
    >
    <span
      v-else
      class="pointer-events-none relative z-2 translate-x-4 text-sm text-quiet opacity-0 transition-[opacity,transform,color] duration-200 group-hover:translate-x-0 group-hover:text-paper group-hover:opacity-100 group-focus-within:translate-x-0 group-focus-within:text-paper group-focus-within:opacity-100 max-[760px]:hidden"
      aria-hidden="true"
    >
      Read
    </span>
  </article>
</template>

<style scoped>
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .article-list-title__text {
    width: max-content;
    white-space: nowrap;
  }

  .article-list-title[data-overflow] {
    mask-image: linear-gradient(to right, black calc(100% - 1rem), transparent);
  }

  .article-list-item:is(:hover, :focus-within) .article-list-title[data-overflow] {
    mask-image: none;
  }

  .article-list-item:is(:hover, :focus-within) .article-list-title[data-overflow] .article-list-title__text {
    transform: translateX(var(--title-offset));
    transition: transform var(--title-duration) linear 250ms;
  }
}
</style>
