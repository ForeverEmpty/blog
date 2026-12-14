<script setup lang="ts">
import ThemeModeToggle from './ThemeModeToggle.vue'

type AdjacentArticle = { path: string, title: string }

const props = defineProps<{
  previousArticle: AdjacentArticle | null
  nextArticle: AdjacentArticle | null
}>()

const emit = defineEmits<{ exit: [] }>()

const adjacentLinks = computed(() => [
  { article: props.previousArticle, label: '上一篇', boundary: '已是最新', icon: 'lucide:arrow-left' },
  { article: props.nextArticle, label: '下一篇', boundary: '已是最早', icon: 'lucide:arrow-right' }
])
</script>

<template>
  <div
    class="dialog-panel fixed right-(--space-3) bottom-[max(var(--space-3),env(safe-area-inset-bottom))] z-40 flex items-center gap-1 rounded-token border border-line bg-paper p-1 max-[520px]:right-(--space-2) max-[520px]:bottom-[max(var(--space-2),env(safe-area-inset-bottom))]"
    role="group"
    aria-label="阅读模式工具"
  >
    <nav class="flex items-center gap-1" aria-label="阅读模式文章切换">
      <AppButton
        v-for="link in adjacentLinks"
        :key="link.label"
        variant="text"
        :href="link.article?.path"
        :disabled="!link.article"
        :aria-label="link.article ? `${link.label}：${link.article.title}` : `${link.label}（${link.boundary}）`"
        :title="link.article ? `${link.label}：${link.article.title}` : link.boundary"
        class="min-w-11 gap-1.5 px-2 text-sm"
      >
        <Icon :name="link.icon" mode="svg" class="h-4 w-4" aria-hidden="true" />
        <span class="max-[520px]:sr-only">{{ link.label }}</span>
      </AppButton>
    </nav>

    <ThemeModeToggle />

    <AppButton
      variant="solid"
      class="min-w-11 max-[520px]:px-2"
      aria-label="退出阅读模式"
      aria-keyshortcuts="Shift+R"
      title="退出阅读模式（Shift + R）"
      @click="emit('exit')"
    >
      <Icon name="lucide:book-x" mode="svg" class="h-4 w-4" aria-hidden="true" />
      <span class="max-[520px]:sr-only">退出</span>
    </AppButton>
  </div>
</template>
