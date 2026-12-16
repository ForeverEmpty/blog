<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = withDefaults(defineProps<{
  title: string
  as?: 'h1' | 'h2'
}>(), { as: 'h1' })

defineOptions({ inheritAttrs: false })

const titleContainer = ref<HTMLDivElement | null>(null)
const titleHeading = ref<HTMLElement | null>(null)
let titleResizeObserver: ResizeObserver | undefined

const titleSize = computed(() => {
  // Latin characters are typically narrower than CJK characters at the same font size.
  const titleWidth = Array.from(props.title).reduce((width, char) => (
    width + (/^[\x00-\x7f]$/.test(char) ? 0.55 : 1)
  ), 0)
  const lineWidth = Math.max(6, titleWidth / 2.6)
  const maxSize = props.as === 'h1' ? '8.25rem' : '4.5rem'
  return `clamp(1.75rem, ${100 / lineWidth}cqi, ${maxSize})`
})

function fitArticleTitle() {
  const container = titleContainer.value
  const heading = titleHeading.value

  if (props.as !== 'h1' || !container || !heading || container.clientWidth === 0) {
    return
  }

  heading.style.fontSize = titleSize.value
  heading.style.whiteSpace = 'nowrap'
  heading.style.overflowWrap = 'normal'

  const availableWidth = container.clientWidth
  const naturalWidth = heading.scrollWidth
  const baseFontSize = Number.parseFloat(getComputedStyle(heading).fontSize)

  if (naturalWidth <= availableWidth || !Number.isFinite(baseFontSize)) {
    return
  }

  const fittedFontSize = baseFontSize * (availableWidth / naturalWidth) * 0.96

  if (fittedFontSize >= 28) {
    heading.style.fontSize = `${fittedFontSize}px`
    return
  }

  heading.style.fontSize = titleSize.value
  heading.style.whiteSpace = 'normal'
  heading.style.overflowWrap = 'anywhere'
}

watch(() => props.title, async () => {
  await nextTick()
  fitArticleTitle()
})

onMounted(() => {
  if (props.as !== 'h1' || !titleContainer.value) {
    return
  }

  titleResizeObserver = new ResizeObserver(fitArticleTitle)
  titleResizeObserver.observe(titleContainer.value)
  fitArticleTitle()
  void document.fonts.ready.then(fitArticleTitle)
})

onBeforeUnmount(() => {
  titleResizeObserver?.disconnect()
})
</script>

<template>
  <div ref="titleContainer" class="min-w-0 max-w-300 [container-type:inline-size]">
    <component
      :is="as"
      ref="titleHeading"
      v-bind="$attrs"
      class="m-0 wrap-anywhere font-display font-normal leading-[1.08] tracking-normal text-ink text-pretty"
      :style="{ fontSize: titleSize }"
    >
      {{ title }}
    </component>
  </div>
</template>
