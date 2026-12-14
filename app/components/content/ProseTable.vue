<script setup lang="ts">
defineOptions({ inheritAttrs: false })

defineProps<{
  dataSourceStart?: number | string
  dataSourceEnd?: number | string
}>()
</script>

<template>
  <div
    class="my-(--space-4) min-w-0 max-w-full overflow-x-auto overscroll-x-contain focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    :data-source-start="dataSourceStart"
    :data-source-end="dataSourceEnd"
    role="region"
    aria-label="文章表格"
    tabindex="0"
  >
    <table v-bind="$attrs" class="article-table">
      <slot />
    </table>
  </div>
</template>
