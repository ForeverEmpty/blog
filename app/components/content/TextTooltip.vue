<script setup lang="ts">
import AppTooltip from '../AppTooltip.vue'

const props = defineProps<{ text?: string }>()
const label = computed(() => props.text?.trim())
</script>

<template>
  <AppTooltip :text="label">
    <span
      :class="{ 'cursor-help underline decoration-dotted underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink': label }"
      :tabindex="label ? 0 : undefined"
    ><slot /></span>
  </AppTooltip>
</template>
