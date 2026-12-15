<script setup lang="ts">
const props = defineProps<{ from?: string, to?: string }>()

const colors = computed(() => {
  const isHexColor = (value?: string) => value && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)
  return {
    '--color-text-from': isHexColor(props.from) ? props.from : undefined,
    '--color-text-to': isHexColor(props.to) ? props.to : undefined
  }
})
</script>

<template>
  <span class="color-text" :style="colors"><slot /></span>
</template>

<style scoped>
.color-text {
  --from: var(--color-text-from, var(--ink));
  --to: var(--color-text-to, color-mix(in oklch, var(--ink) 48%, oklch(0.61 0.19 300)));
  color: var(--from);
  animation: text-color-shift 3s ease-in-out infinite alternate;
}

@keyframes text-color-shift {
  to { color: var(--to); }
}

@media (prefers-reduced-motion: reduce) {
  .color-text { animation: none; }
}
</style>
