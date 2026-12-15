<script setup lang="ts">
const props = withDefaults(defineProps<{
  title: string
  as?: 'h1' | 'h2'
}>(), { as: 'h1' })

defineOptions({ inheritAttrs: false })

const titleSize = computed(() => {
  // Latin characters are typically narrower than CJK characters at the same font size.
  const titleWidth = Array.from(props.title).reduce((width, char) => (
    width + (/^[\x00-\x7f]$/.test(char) ? 0.55 : 1)
  ), 0)
  const lineWidth = Math.max(6, titleWidth / 2.6)
  const maxSize = props.as === 'h1' ? '8.25rem' : '4.5rem'
  return `clamp(1.75rem, ${100 / lineWidth}cqi, ${maxSize})`
})
</script>

<template>
  <div class="min-w-0 max-w-300 [container-type:inline-size]">
    <component
      :is="as"
      v-bind="$attrs"
      class="m-0 wrap-anywhere font-display font-normal leading-[1.08] tracking-normal text-ink text-pretty"
      :style="{ fontSize: titleSize }"
    >
      {{ title }}
    </component>
  </div>
</template>
