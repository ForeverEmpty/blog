<script setup lang="ts">
import type { ArticleSummary } from '~~/shared/types/aiSummary'

const props = defineProps<{
  slug: string
}>()

const visibleSummaryCharacters = ref(0)
const isTypingSummary = ref(false)
const summaryAbortController = new AbortController()
let loadFrame: number | undefined
let typewriterFrame: number | undefined
let typewriterStartedAt = 0

const { data, status, error, execute } = useFetch<ArticleSummary>(
  `/api/blog/${encodeURIComponent(props.slug)}/summary`,
  {
    key: `article-ai-summary-${props.slug}`,
    immediate: false,
    server: false,
    retry: 0,
    timeout: 35_000,
  }
)
const pending = computed(() => status.value === 'idle' || status.value === 'pending')
const refresh = () => execute({ signal: summaryAbortController.signal, dedupe: 'defer' })

const summaryParagraphs = computed(() => {
  let start = 0

  return (data.value?.paragraphs ?? []).map((text) => {
    const characters = Array.from(text)
    const end = start + characters.length
    const paragraph = { text, characters, start, end }
    start = end
    return paragraph
  })
})

const fullSummaryLength = computed(() => summaryParagraphs.value.at(-1)?.end ?? 0)
const displayedParagraphs = computed(() => summaryParagraphs.value.map(({ text, characters, start, end }) => {
  const visible = visibleSummaryCharacters.value
  return {
    text,
    visibleText: characters.slice(0, Math.max(0, visible - start)).join(''),
    hasStarted: visible >= start,
    showCursor: isTypingSummary.value && visible >= start && visible < end,
  }
}))

const summaryIsComplete = computed(() => (
  Boolean(data.value) &&
  fullSummaryLength.value > 0 &&
  visibleSummaryCharacters.value >= fullSummaryLength.value &&
  !isTypingSummary.value
))

const prefersReducedMotion = () => (
  import.meta.client &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches
)

const cancelTypewriter = () => {
  if (typewriterFrame !== undefined) {
    window.cancelAnimationFrame(typewriterFrame)
    typewriterFrame = undefined
  }
}

const typeSummary = (timestamp: number) => {
  if (!typewriterStartedAt) {
    typewriterStartedAt = timestamp
  }

  const elapsed = timestamp - typewriterStartedAt
  const nextVisibleCharacters = Math.min(
    fullSummaryLength.value,
    Math.floor(elapsed / 18)
  )

  visibleSummaryCharacters.value = nextVisibleCharacters

  if (nextVisibleCharacters >= fullSummaryLength.value) {
    isTypingSummary.value = false
    typewriterFrame = undefined
    return
  }

  typewriterFrame = window.requestAnimationFrame(typeSummary)
}

const restartTypewriter = () => {
  cancelTypewriter()
  typewriterStartedAt = 0

  if (!import.meta.client || !fullSummaryLength.value || prefersReducedMotion()) {
    visibleSummaryCharacters.value = fullSummaryLength.value
    isTypingSummary.value = false
    return
  }

  visibleSummaryCharacters.value = 0
  isTypingSummary.value = true
  typewriterFrame = window.requestAnimationFrame(typeSummary)
}

watch(
  () => data.value?.generatedAt,
  () => {
    if (import.meta.client) {
      restartTypewriter()
    }
  }
)

onMounted(() => {
  restartTypewriter()
  // Give the browser a frame to paint the article before requesting its summary.
  loadFrame = window.requestAnimationFrame(() => {
    loadFrame = window.requestAnimationFrame(() => {
      loadFrame = undefined
      void refresh()
    })
  })
})

onBeforeUnmount(() => {
  if (loadFrame !== undefined) {
    window.cancelAnimationFrame(loadFrame)
  }

  summaryAbortController.abort()
  cancelTypewriter()
})
</script>

<template>
  <section
    class="max-w-190 border border-line bg-code-surface"
    aria-labelledby="article-ai-summary-title"
    :aria-busy="pending"
  >
    <div class="grid gap-(--space-2) p-(--space-3) max-[520px]:p-(--space-2)">
      <div class="flex flex-wrap items-start justify-between gap-(--space-2)">
        <div class="grid gap-1">
          <p class="m-0 flex items-center gap-(--space-1) text-[13px] font-bold uppercase tracking-normal text-muted">
            <Icon
              name="lucide:sparkles"
              mode="svg"
              class="h-4 w-4"
              aria-hidden="true"
            />
            AI 总结
          </p>
          <h2
            id="article-ai-summary-title"
            class="m-0 font-display text-[32px] font-normal leading-none tracking-normal text-ink max-[520px]:text-[26px]"
          >
            先读重点
          </h2>
        </div>

        <button
          type="button"
          class="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-token border border-line bg-paper px-(--space-2) text-[13px] font-bold tracking-normal text-muted! transition-[background-color,border-color,color,opacity] duration-200 hover:border-ink hover:bg-ink hover:text-paper! focus-visible:border-ink focus-visible:bg-ink focus-visible:text-paper! focus-visible:outline-none disabled:pointer-events-none disabled:opacity-60"
          :disabled="pending"
          :aria-label="pending ? '正在读取 AI 总结' : '刷新 AI 总结缓存'"
          @click="refresh()"
        >
          <Icon
            :name="pending ? 'lucide:loader-circle' : 'lucide:refresh-cw'"
            mode="svg"
            class="h-4 w-4"
            :class="pending ? 'animate-spin' : ''"
            aria-hidden="true"
          />
          {{ pending ? '读取中' : '刷新' }}
        </button>
      </div>

      <div
        v-if="pending && !data"
        class="grid gap-(--space-1)"
        aria-hidden="true"
      >
        <div class="h-4 w-3/4 animate-pulse bg-line" />
        <div class="h-4 w-full animate-pulse bg-line" />
        <div class="h-4 w-5/6 animate-pulse bg-line" />
      </div>

      <div
        v-else-if="error"
        class="grid gap-(--space-1) text-[15px] leading-[1.7] text-muted"
        role="status"
      >
        <p class="m-0">总结生成失败，可以稍后重试。</p>
      </div>

      <div
        v-else-if="data"
        class="grid gap-(--space-2)"
      >
        <p
          v-for="(paragraph, index) in displayedParagraphs"
          :key="index"
          class="m-0 text-[17px] leading-[1.75] text-ink text-pretty"
          :class="{ 'sr-only': !paragraph.hasStarted }"
        >
          <span v-if="isTypingSummary" class="sr-only">{{ paragraph.text }}</span>
          <span :aria-hidden="isTypingSummary || undefined">
            {{ paragraph.visibleText }}
            <span
              v-if="paragraph.showCursor"
              class="ml-1 inline-block h-[1em] w-0.5 translate-y-[0.12em] bg-ink"
              aria-hidden="true"
            />
          </span>
        </p>

        <div
          v-if="data.sections.length && summaryIsComplete"
          class="flex flex-wrap items-center gap-2 border-t border-line pt-(--space-2)"
          aria-label="涉及章节"
        >
          <span class="border border-line bg-paper px-2 py-1 text-[12px] font-bold tracking-normal text-muted">
            {{ data.cached ? '缓存命中' : 'AI 新生成' }}
          </span>
          <span
            v-for="section in data.sections"
            :key="section"
            class="border border-line bg-paper px-2 py-1 text-[12px] font-bold tracking-normal text-muted"
          >
            {{ section }}
          </span>
        </div>
      </div>
    </div>
  </section>
</template>
