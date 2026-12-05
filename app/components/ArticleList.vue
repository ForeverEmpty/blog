<script setup lang="ts">
import ArticleListItem from './ArticleListItem.vue'
import type { ArticleListEntry } from '~/types/article'

const props = withDefaults(defineProps<{
  articles: ArticleListEntry[]
  label: string
  startIndex?: number
  headingLevel?: 2 | 3
  padded?: boolean
  compact?: boolean
  searchQuery?: string
}>(), {
  startIndex: 0,
  headingLevel: 2,
  padded: true,
  compact: false,
  searchQuery: '',
})

const { getSearchHighlightTerms, getSearchMatchExcerpt } = useArticleSearch()
const highlightTerms = computed(() => getSearchHighlightTerms(props.searchQuery))
const articleSearchExcerpt = (article: ArticleListEntry) => (
  props.searchQuery ? getSearchMatchExcerpt(article, props.searchQuery) : ''
)
</script>

<template>
  <div
    class="grid border-t border-line"
    :class="padded ? 'px-(--space-2)' : ''"
    :aria-label="label"
  >
    <ArticleListItem
      v-for="(article, index) in articles"
      :key="article.path"
      :article="article"
      :position="startIndex + index + 1"
      :heading-level="headingLevel"
      :compact="compact"
      :highlight-terms="highlightTerms"
      :search-excerpt="articleSearchExcerpt(article)"
    />
  </div>
</template>
