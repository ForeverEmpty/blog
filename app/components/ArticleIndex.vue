<script setup lang="ts">
import ArticleList from './ArticleList.vue'
import HomeIndexSection from './HomeIndexSection.vue'
import type { ArticleListEntry } from '~/types/article'

withDefaults(defineProps<{
  words: string[]
  title: string
  description: string
  articles?: ArticleListEntry[]
}>(), {
  articles: () => []
})
</script>

<template>
  <HomeIndexSection kind="articles" :words="words" :title="title" :description="description" :has-items="articles.length > 0">
    <ArticleList :articles="articles" label="最新文章列表" :heading-level="3" compact />
  </HomeIndexSection>
</template>
