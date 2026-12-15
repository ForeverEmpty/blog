<script setup lang="ts">
import { renderMermaidDiagram } from '~/utils/renderMermaidDiagram'
import MermaidViewport from './MermaidViewport.vue'

const props = defineProps<{
  source: string
  grouped?: boolean
}>()

const diagramId = `mermaid-${useId()}`
const diagram = ref<HTMLElement | null>(null)
const nearViewport = useNearViewport(diagram)
const theme = ref<'default' | 'dark'>('default')
const image = ref<string>()
const pending = ref(false)
const failed = ref(false)
let systemTheme: MediaQueryList | undefined

const updateTheme = () => {
  const pageTheme = document.documentElement.dataset.theme
  theme.value = pageTheme === 'dark' || (!pageTheme && systemTheme?.matches) ? 'dark' : 'default'
}

onMounted(() => {
  systemTheme = window.matchMedia('(prefers-color-scheme: dark)')
  systemTheme.addEventListener('change', updateTheme)
  window.addEventListener('chanko-theme-change', updateTheme)
  updateTheme()
})

onBeforeUnmount(() => {
  systemTheme?.removeEventListener('change', updateTheme)
  window.removeEventListener('chanko-theme-change', updateTheme)
})

watch([nearViewport, () => props.source, theme], async ([visible, source, currentTheme], _, onCleanup) => {
  if (!visible) return

  const controller = new AbortController()
  onCleanup(() => controller.abort())
  pending.value = true
  failed.value = false

  try {
    const result = await renderMermaidDiagram(diagramId, source, currentTheme, controller.signal)
    if (!controller.signal.aborted) image.value = result
  } catch {
    if (!controller.signal.aborted) {
      image.value = undefined
      failed.value = true
    }
  } finally {
    if (!controller.signal.aborted) pending.value = false
  }
})
</script>

<template>
  <component
    :is="grouped ? 'div' : 'figure'"
    ref="diagram"
    class="min-w-0 overflow-hidden bg-code-surface"
    :class="{ 'my-(--space-4) border border-line': !grouped }"
    :aria-busy="pending"
  >
    <MermaidViewport v-if="image" :key="source" :image="image" />
    <div v-else>
      <p v-if="failed" class="m-0! border-b border-line px-(--space-3) py-(--space-2) text-sm text-muted" role="status">
        流程图渲染失败，请检查下方源码。
      </p>
      <pre class="m-0 overflow-x-auto p-(--space-3) text-left text-sm leading-relaxed"><code>{{ source }}</code></pre>
    </div>
  </component>
</template>
