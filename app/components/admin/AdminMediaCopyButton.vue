<script setup lang="ts">
const props = defineProps<{
  kind: 'url' | 'markdown'
  copied: boolean
}>()

const label = computed(() => props.kind === 'url' ? 'URL' : 'Markdown')
const icon = computed(() => props.copied ? 'lucide:check' : props.kind === 'url' ? 'lucide:link' : 'lucide:copy')
</script>

<template>
  <AppButton
    size="sm"
    class="min-w-0 gap-1 px-2"
    :aria-label="`复制 ${label}`"
    :title="`${copied ? '已复制' : '复制'} ${label}`"
  >
    <Icon :name="icon" mode="svg" class="size-3.5 shrink-0" aria-hidden="true" />
    <span class="truncate">{{ label }}</span>
  </AppButton>
</template>
