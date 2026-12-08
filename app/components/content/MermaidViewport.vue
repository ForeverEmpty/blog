<script setup lang="ts">
defineProps<{ image: string }>()

type Point = { x: number, y: number }
const origin: Point = { x: 0, y: 0 }
const inset = 16
const minZoom = 0.5
const maxZoom = 5
const zoomStep = 1.25
const viewport = ref<HTMLDivElement>()
const imageElement = ref<HTMLImageElement>()
const viewportSize = shallowRef({ width: 0, height: 0 })
const imageSize = shallowRef({ width: 0, height: 0 })
const view = reactive({ zoom: 1, x: 0, y: 0 })
const dragging = ref(false)
const pointers = new Map<number, Point>()
let resizeObserver: ResizeObserver | undefined

const fitScale = computed(() => {
  const area = viewportSize.value
  const size = imageSize.value
  if (!size.width || !size.height || area.width <= inset * 2 || area.height <= inset * 2) return 1

  return Math.min(1, (area.width - inset * 2) / size.width, (area.height - inset * 2) / size.height)
})

const viewportHeight = computed(() => imageSize.value.height ? `${imageSize.value.height + inset * 2}px` : undefined)
const imageTransform = computed(() => (
  `translate(-50%, -50%) translate(${view.x}px, ${view.y}px) scale(${fitScale.value * view.zoom})`
))
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

const setView = (zoom: number, offset: Point) => {
  const scale = fitScale.value * zoom
  const horizontalLimit = Math.max(0, (imageSize.value.width * scale - viewportSize.value.width) / 2 + inset)
  const verticalLimit = Math.max(0, (imageSize.value.height * scale - viewportSize.value.height) / 2 + inset)
  view.zoom = zoom
  view.x = clamp(offset.x, -horizontalLimit, horizontalLimit)
  view.y = clamp(offset.y, -verticalLimit, verticalLimit)
}

const setZoom = (zoom: number, before = origin, after = before) => {
  const nextZoom = clamp(zoom, minZoom, maxZoom)
  const ratio = nextZoom / view.zoom
  setView(nextZoom, {
    x: after.x + (view.x - before.x) * ratio,
    y: after.y + (view.y - before.y) * ratio
  })
}

const measureImage = () => {
  const element = imageElement.value
  if (element?.naturalWidth) {
    imageSize.value = { width: element.naturalWidth, height: element.naturalHeight }
    setView(view.zoom, view)
  }
}

onMounted(() => {
  const element = viewport.value
  if (!element) return

  const measureViewport = () => {
    viewportSize.value = { width: element.clientWidth, height: element.clientHeight }
    setView(view.zoom, view)
  }
  measureViewport()
  measureImage()
  resizeObserver = new ResizeObserver(measureViewport)
  resizeObserver.observe(element)
})

onBeforeUnmount(() => resizeObserver?.disconnect())

const relativePoint = (event: MouseEvent) => {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  return { x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2 }
}

const readGesture = () => {
  const [first, second] = pointers.values()
  if (!first) return { center: origin, distance: 0 }
  if (!second) return { center: first, distance: 0 }

  return {
    center: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
    distance: Math.hypot(first.x - second.x, first.y - second.y)
  }
}

const startGesture = (event: PointerEvent) => {
  if (event.button !== 0 || pointers.size >= 2) return

  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  pointers.set(event.pointerId, relativePoint(event))
  dragging.value = true
}

const moveGesture = (event: PointerEvent) => {
  if (!pointers.has(event.pointerId)) return

  const before = readGesture()
  pointers.set(event.pointerId, relativePoint(event))
  const after = readGesture()
  const zoom = before.distance && after.distance ? view.zoom * after.distance / before.distance : view.zoom
  setZoom(zoom, before.center, after.center)
}

const endGesture = (event: PointerEvent) => {
  pointers.delete(event.pointerId)
  dragging.value = pointers.size > 0
}

const zoomWithWheel = (event: WheelEvent) => {
  if (!event.ctrlKey && !event.metaKey) return

  event.preventDefault()
  const factor = Math.exp(-clamp(event.deltaY, -120, 120) * 0.008)
  setZoom(view.zoom * factor, relativePoint(event))
}

const panWithKeyboard = (event: KeyboardEvent) => {
  const offsets: Record<string, Point> = {
    ArrowLeft: { x: 32, y: 0 }, ArrowRight: { x: -32, y: 0 },
    ArrowUp: { x: 0, y: 32 }, ArrowDown: { x: 0, y: -32 }
  }
  const step = offsets[event.key]
  if (!step || view.zoom <= 1) return

  event.preventDefault()
  setView(view.zoom, { x: view.x + step.x, y: view.y + step.y })
}
</script>

<template>
  <div>
    <div class="flex items-center justify-end gap-1 border-b border-line p-1" role="group" aria-label="流程图视图控制">
      <AppButton variant="icon" size="sm" aria-label="缩小流程图" title="缩小" :disabled="view.zoom <= minZoom" @click="setZoom(view.zoom / zoomStep)">
        <Icon name="lucide:minus" mode="svg" class="h-4 w-4" aria-hidden="true" />
      </AppButton>
      <span class="min-w-12 text-center font-mono text-xs tabular-nums text-muted">{{ Math.round(view.zoom * 100) }}%</span>
      <AppButton variant="icon" size="sm" aria-label="放大流程图" title="放大" :disabled="view.zoom >= maxZoom" @click="setZoom(view.zoom * zoomStep)">
        <Icon name="lucide:plus" mode="svg" class="h-4 w-4" aria-hidden="true" />
      </AppButton>
      <AppButton variant="icon" size="sm" aria-label="重置流程图视图" title="适应窗口" @click="setView(1, origin)">
        <Icon name="lucide:rotate-ccw" mode="svg" class="h-4 w-4" aria-hidden="true" />
      </AppButton>
    </div>
    <div
      ref="viewport"
      class="relative h-40 min-h-36 max-h-[min(65vh,32rem)] overflow-hidden select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink"
      :class="[dragging ? 'cursor-grabbing' : 'cursor-grab', view.zoom > 1 ? 'touch-none' : 'touch-pan-y']"
      :style="{ height: viewportHeight }"
      role="region"
      aria-label="流程图查看区"
      tabindex="0"
      @pointerdown="startGesture"
      @pointermove="moveGesture"
      @pointerup="endGesture"
      @pointercancel="endGesture"
      @lostpointercapture="endGesture"
      @wheel="zoomWithWheel"
      @keydown="panWithKeyboard"
    >
      <img
        ref="imageElement"
        :src="image"
        alt="Mermaid 流程图"
        class="pointer-events-none absolute top-1/2 left-1/2 m-0! block h-auto max-w-none! border-0!"
        :style="{ transform: imageTransform }"
        draggable="false"
        @load="measureImage"
      >
    </div>
  </div>
</template>
