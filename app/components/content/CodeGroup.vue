<script setup lang="ts">
import {
  Comment,
  Fragment,
  Text,
  cloneVNode,
  defineComponent,
  h,
  isVNode,
  type VNode
} from 'vue'

type CodeFile = {
  node: VNode
  label: string
  code: string
}

const slots = useSlots()
const activeIndex = ref(0)
const { status: copyStatus, icon: copyIcon, copy, reset: resetCopy } = useCodeCopy()
const groupElement = ref<HTMLElement>()

const RenderCodeFile = defineComponent({
  name: 'RenderCodeFile',
  props: {
    node: {
      type: Object,
      required: true
    },
    selectedIndex: {
      type: Number,
      required: true
    }
  },
  setup(props) {
    return () => cloneVNode(props.node as VNode, {
      grouped: true,
      key: `code-file-${props.selectedIndex}`
    })
  }
})

const flattenNodes = (nodes: unknown[], result: VNode[] = []) => {
  for (const node of nodes) {
    if (!isVNode(node)) {
      continue
    }

    if (node.type === Fragment && Array.isArray(node.children)) {
      flattenNodes(node.children, result)
      continue
    }

    if (node.type !== Comment && node.type !== Text) {
      result.push(node)
    }
  }

  return result
}

const fileLabel = (node: VNode, index: number) => {
  const props = (node.props || {}) as Record<string, unknown>
  return String(props.filename || props.language || `file-${index + 1}`)
}

const fileCode = (node: VNode) => {
  const props = (node.props || {}) as Record<string, unknown>
  return typeof props.code === 'string' ? props.code : ''
}

const files = computed<CodeFile[]>(() => (
  flattenNodes(slots.default?.() || []).map((node, index) => ({
    node,
    label: fileLabel(node, index),
    code: fileCode(node)
  }))
))

const selectedIndex = computed(() => (
  Math.min(activeIndex.value, Math.max(0, files.value.length - 1))
))

const activeFile = computed(() => files.value[selectedIndex.value])

const setActiveFile = (index: number) => {
  activeIndex.value = index
  resetCopy()
}

const copyActiveCode = () => copy(activeFile.value?.code || groupElement.value?.querySelector('pre')?.innerText || '')
const copyLabel = computed(() => ({
  idle: `复制 ${activeFile.value?.label || '代码'}`,
  copied: '代码已复制',
  error: '复制失败'
})[copyStatus.value])
</script>

<template>
  <div
    v-if="!files.length"
    ref="groupElement"
    class="my-(--space-4)"
  >
    <slot />
  </div>

  <figure
    v-else
    ref="groupElement"
    class="my-(--space-4) overflow-hidden border border-line bg-paper"
  >
    <figcaption class="grid min-h-12 grid-cols-[minmax(0,1fr)_auto] items-stretch border-b border-line">
      <div
        role="tablist"
        aria-label="代码文件"
        class="flex min-w-0 overflow-x-auto"
      >
        <AppButton
          v-for="(file, index) in files"
          :key="file.label"
          variant="text"
          size="lg"
          role="tab"
          :active="selectedIndex === index"
          :aria-selected="selectedIndex === index"
          class="max-w-52 shrink-0 rounded-none border-y-0 border-l-0 border-r border-r-line px-(--space-2) font-mono text-[13px]"
          @click="setActiveFile(index)"
        >
          <span class="truncate">{{ file.label }}</span>
        </AppButton>
      </div>

      <AppButton
        variant="icon"
        size="lg"
        class="rounded-none border-y-0 border-r-0 border-l border-l-line"
        :aria-label="copyLabel"
        @click="copyActiveCode"
      >
        <Icon
          :name="copyIcon"
          mode="svg"
          class="h-4 w-4 pointer-events-none"
        />
      </AppButton>
    </figcaption>

    <RenderCodeFile
      v-if="activeFile"
      :node="activeFile.node"
      :selected-index="selectedIndex"
    />
  </figure>
</template>
