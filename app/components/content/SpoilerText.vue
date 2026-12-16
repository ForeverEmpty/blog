<script setup lang="ts">
const content = ref<HTMLElement | null>(null)
const selected = ref(false)

const updateSelection = () => {
  const selection = window.getSelection()
  selected.value = Boolean(content.value && selection && !selection.isCollapsed && selection.containsNode(content.value, true))
}

const selectText = () => {
  const selection = window.getSelection()
  if (!selection || !content.value) return

  const range = document.createRange()
  range.selectNodeContents(content.value)
  selection.removeAllRanges()
  selection.addRange(range)
  updateSelection()
}

const clearSelection = (event: KeyboardEvent) => {
  if (!selected.value) return
  event.preventDefault()
  event.stopPropagation()
  window.getSelection()?.removeAllRanges()
  updateSelection()
}

onMounted(() => document.addEventListener('selectionchange', updateSelection))
onBeforeUnmount(() => document.removeEventListener('selectionchange', updateSelection))
</script>

<template>
  <span class="spoiler-text relative cursor-text focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink" title="选中显示"><button
    type="button"
    class="sr-only pointer-events-none"
    :aria-label="selected ? '已选中隐藏文字，按 Esc 取消' : '选中隐藏文字'"
    @click="selectText"
    @keydown.esc="clearSelection"
  /><span ref="content" class="spoiler-text__content" :aria-hidden="!selected"><slot /></span></span>
</template>

<style scoped>
.spoiler-text {
  padding-inline: 0.2em;
  background-color: var(--ink);
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
  forced-color-adjust: none;
  user-select: text;
}

.spoiler-text__content,
.spoiler-text__content :deep(*) {
  color: transparent !important;
  background: transparent !important;
  border-color: transparent !important;
  text-shadow: none !important;
}

.spoiler-text__content::selection,
.spoiler-text__content :deep(*::selection) {
  color: var(--ink);
  background-color: var(--paper);
}
</style>
