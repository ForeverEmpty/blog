<script setup lang="ts">
import AppTooltip from '../AppTooltip.vue'

defineProps<{ text?: string, label?: string }>()
</script>

<template>
  <AppTooltip :text="text">
    <span
      :class="{ 'cursor-help underline decoration-dotted underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink': text?.trim() || $slots.content }"
      :tabindex="text?.trim() || $slots.content ? 0 : undefined"
    ><slot mdc-unwrap="p">{{ label || '提示' }}</slot></span>
    <template v-if="$slots.content" #content>
      <div class="tooltip-markdown"><slot name="content" /></div>
    </template>
  </AppTooltip>
</template>

<style scoped>
.tooltip-markdown :deep(p) {
  margin: 0;
}

.tooltip-markdown :deep(ul),
.tooltip-markdown :deep(ol) {
  margin: 0;
  padding-inline-start: 1.3em;
}

.tooltip-markdown :deep(ul) {
  list-style-type: disc;
}

.tooltip-markdown :deep(ol) {
  list-style-type: decimal;
}

.tooltip-markdown :deep(* + ul),
.tooltip-markdown :deep(* + ol),
.tooltip-markdown :deep(* + p),
.tooltip-markdown :deep(* + .tooltip-code-block) {
  margin-block-start: 0.35rem;
}

.tooltip-markdown :deep(code),
.tooltip-markdown :deep(.tooltip-code-block) {
  color: inherit;
  background: color-mix(in oklch, var(--ink), var(--paper) 16%);
  border-color: transparent;
}

.tooltip-markdown :deep(.tooltip-code-block) {
  padding: 0.3rem 0.45rem;
  font-family: var(--font-mono);
  white-space: pre-wrap;
}
</style>
