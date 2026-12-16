<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    open?: boolean
    src?: string
    alt?: string
    title?: string
  }>(),
  {
    open: false,
    src: '',
    alt: '',
    title: ''
  }
)

const emit = defineEmits<{
  close: []
}>()

const frameRef = ref<HTMLDivElement | null>(null)
const viewportRef = ref<HTMLDivElement | null>(null)
const imageRef = ref<HTMLImageElement | null>(null)
const zoom = ref(1)
const frameSize = ref({ width: 0, height: 0 })
const naturalSize = ref({ width: 0, height: 0 })
const isDragging = ref(false)
const suppressNextImageClick = ref(false)
const minZoom = 1
const maxZoom = 4
const zoomStep = 0.25
const dragThreshold = 4
const dragState = ref({
  pointerId: -1,
  startX: 0,
  startY: 0,
  scrollLeft: 0,
  scrollTop: 0,
  moved: false
})

const zoomPercent = computed(() => Math.round(zoom.value * 100))
const imageMeta = computed(() => {
  if (naturalSize.value.width <= 0 || naturalSize.value.height <= 0) {
    return '读取中'
  }

  return `${naturalSize.value.width} x ${naturalSize.value.height}`
})
const imageAspectRatio = computed(() =>
  naturalSize.value.height > 0 ? naturalSize.value.width / naturalSize.value.height : 4 / 3
)
const baseImageSize = computed(() => {
  const { width, height } = frameSize.value
  const ratio = imageAspectRatio.value
  if (width <= height * ratio) return { width, height: width / ratio }
  return { width: height * ratio, height }
})
const scaledImageSize = computed(() => ({
  width: baseImageSize.value.width * zoom.value,
  height: baseImageSize.value.height * zoom.value
}))
const canDragPreview = computed(() => zoom.value > minZoom)
const canvasStyle = computed(() => ({
  width: `${scaledImageSize.value.width}px`,
  height: `${scaledImageSize.value.height}px`
}))
const viewportStyle = computed(() => ({
  width: `${baseImageSize.value.width}px`,
  height: `${baseImageSize.value.height}px`
}))
const imageCursorClass = computed(() => {
  if (canDragPreview.value) {
    return isDragging.value ? 'cursor-grabbing' : 'cursor-grab'
  }

  return zoom.value >= maxZoom ? 'cursor-zoom-out' : 'cursor-zoom-in'
})

const clampZoom = (value: number) => Math.min(maxZoom, Math.max(minZoom, value))
const clampRatio = (value: number) => Math.min(1, Math.max(0, value))
const setViewportScroll = (left: number, top: number) => {
  const viewport = viewportRef.value

  if (!viewport) {
    return
  }

  viewport.scrollLeft = left
  viewport.scrollTop = top
}
const updateNaturalSize = () => {
  const image = imageRef.value

  if (!image || image.naturalWidth <= 0 || image.naturalHeight <= 0) {
    return
  }

  naturalSize.value = {
    width: image.naturalWidth,
    height: image.naturalHeight
  }
}
const resetDragState = () => {
  isDragging.value = false
  dragState.value = {
    pointerId: -1,
    startX: 0,
    startY: 0,
    scrollLeft: 0,
    scrollTop: 0,
    moved: false
  }
}

watch(frameRef, (frame, _, onCleanup) => {
  if (!frame) return

  const observer = new ResizeObserver(([entry]) => {
    if (!entry) return
    const { width, height } = entry.contentRect
    frameSize.value = { width, height }
  })
  observer.observe(frame)
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })

const preparePreview = () => {
  zoom.value = minZoom
  resetDragState()
  suppressNextImageClick.value = false
  updateNaturalSize()
}

watch(
  () => props.src,
  () => {
    zoom.value = minZoom
    naturalSize.value = { width: 0, height: 0 }
  }
)

const setZoomAtPoint = async (nextZoom: number, clientX?: number, clientY?: number) => {
  const previousZoom = zoom.value
  const normalizedZoom = clampZoom(Number(nextZoom.toFixed(2)))

  if (normalizedZoom === previousZoom) {
    return
  }

  const viewport = viewportRef.value
  const image = imageRef.value

  if (!viewport?.clientWidth || !viewport.clientHeight || !image || typeof clientX !== 'number' || typeof clientY !== 'number') {
    zoom.value = normalizedZoom
    return
  }

  const viewportRect = viewport.getBoundingClientRect()
  const offsetX = Math.min(viewport.clientWidth, Math.max(0, clientX - viewportRect.left))
  const offsetY = Math.min(viewport.clientHeight, Math.max(0, clientY - viewportRect.top))
  const imageAnchorX = clampRatio((viewport.scrollLeft + offsetX) / scaledImageSize.value.width)
  const imageAnchorY = clampRatio((viewport.scrollTop + offsetY) / scaledImageSize.value.height)

  zoom.value = normalizedZoom
  await nextTick()

  const targetX = scaledImageSize.value.width * imageAnchorX
  const targetY = scaledImageSize.value.height * imageAnchorY

  setViewportScroll(targetX - offsetX, targetY - offsetY)
}

const close = () => {
  emit('close')
}

const getViewportCenterPoint = () => {
  const viewport = viewportRef.value

  if (!viewport) {
    return undefined
  }

  const rect = viewport.getBoundingClientRect()

  return {
    clientX: rect.left + rect.width / 2,
    clientY: rect.top + rect.height / 2
  }
}

const zoomOut = () => {
  const point = getViewportCenterPoint()

  void setZoomAtPoint(zoom.value - zoomStep, point?.clientX, point?.clientY)
}

const zoomIn = () => {
  const point = getViewportCenterPoint()

  void setZoomAtPoint(zoom.value + zoomStep, point?.clientX, point?.clientY)
}

const resetZoom = () => {
  zoom.value = minZoom
  setViewportScroll(0, 0)
}

const handleWheel = (event: WheelEvent) => {
  event.preventDefault()
  const direction = event.deltaY > 0 ? -1 : 1

  void setZoomAtPoint(zoom.value + direction * zoomStep, event.clientX, event.clientY)
}

const toggleZoom = (event: MouseEvent) => {
  if (suppressNextImageClick.value) {
    suppressNextImageClick.value = false
    return
  }

  const nextZoom = zoom.value >= maxZoom
    ? minZoom
    : zoom.value >= 2
      ? maxZoom
      : zoom.value + 1

  void setZoomAtPoint(nextZoom, event.clientX, event.clientY)
}

const handlePointerDown = (event: PointerEvent) => {
  const viewport = viewportRef.value

  if (!viewport || !canDragPreview.value || event.button !== 0) {
    return
  }

  event.preventDefault()
  isDragging.value = true
  suppressNextImageClick.value = false
  dragState.value = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    scrollLeft: viewport.scrollLeft,
    scrollTop: viewport.scrollTop,
    moved: false
  }
  viewport.setPointerCapture(event.pointerId)
}

const handlePointerMove = (event: PointerEvent) => {
  const viewport = viewportRef.value
  const state = dragState.value

  if (!viewport || !isDragging.value || event.pointerId !== state.pointerId) {
    return
  }

  const deltaX = event.clientX - state.startX
  const deltaY = event.clientY - state.startY

  if (!state.moved && Math.hypot(deltaX, deltaY) >= dragThreshold) {
    state.moved = true
  }

  if (state.moved) {
    event.preventDefault()
    setViewportScroll(state.scrollLeft - deltaX, state.scrollTop - deltaY)
  }
}

const handlePointerEnd = (event: PointerEvent) => {
  const viewport = viewportRef.value
  const state = dragState.value

  if (!isDragging.value || event.pointerId !== state.pointerId) {
    return
  }

  if (viewport?.hasPointerCapture(event.pointerId)) {
    viewport.releasePointerCapture(event.pointerId)
  }

  suppressNextImageClick.value = state.moved
  if (state.moved && import.meta.client) {
    window.setTimeout(() => {
      suppressNextImageClick.value = false
    }, 200)
  }
  resetDragState()
}

const handleKeydown = (event: KeyboardEvent) => {
  if (event.key === '+' || event.key === '=') {
    event.preventDefault()
    zoomIn()
    return
  }

  if (event.key === '-') {
    event.preventDefault()
    zoomOut()
    return
  }

  if (event.key === '0') {
    event.preventDefault()
    resetZoom()
  }
}
</script>

<template>
  <AppDialog
    :open="open"
    :aria-label="title || alt || '图片预览'"
    @close="close"
    @opened="preparePreview"
    @keydown="handleKeydown"
  >
    <section
      class="image-zoom-panel dialog-panel flex max-w-full flex-col overflow-auto border border-line bg-paper text-ink"
      :style="{ '--preview-aspect': imageAspectRatio }"
    >
      <header class="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-(--space-2) border-b border-line">
        <div class="grid min-w-0 gap-1">
          <p class="m-0! text-[13px] font-bold uppercase tracking-normal text-muted">
            Image Preview
          </p>
          <h2 class="m-0 truncate text-base font-bold">
            {{ title || alt || '图片预览' }}
          </h2>
        </div>
        <AppButton variant="icon" aria-label="关闭图片预览" @click="close">
          <Icon
            name="lucide:x"
            mode="svg"
            class="h-5 w-5"
            aria-hidden="true"
          />
        </AppButton>
      </header>

      <figure class="m-0 flex min-h-0 flex-col bg-code-surface">
        <div ref="frameRef" class="relative aspect-(--preview-aspect) max-h-[72dvh] min-h-0 w-full overflow-hidden">
          <div
            ref="viewportRef"
            class="absolute inset-0 m-auto touch-none select-none"
            :class="canDragPreview ? ['overflow-auto', imageCursorClass] : 'overflow-hidden'"
            :style="viewportStyle"
            @wheel="handleWheel"
            @pointerdown="handlePointerDown"
            @pointermove="handlePointerMove"
            @pointerup="handlePointerEnd"
            @pointercancel="handlePointerEnd"
          >
            <div class="relative" :style="canvasStyle">
              <img
                ref="imageRef"
                :src="src"
                :alt="alt"
                class="absolute inset-0 m-0! block size-full max-w-none border-0! bg-paper object-contain"
                :class="imageCursorClass"
                draggable="false"
                @click.stop="toggleZoom"
                @dragstart.prevent
                @load="updateNaturalSize"
              >
            </div>
          </div>
        </div>
        <figcaption
          v-if="title"
          class="shrink-0 border-t border-line bg-paper px-(--space-2) py-(--space-1) text-sm leading-[1.6] text-muted"
        >
          <span class="line-clamp-2 wrap-anywhere text-pretty" :title="title">{{ title }}</span>
        </figcaption>
      </figure>

      <footer class="flex shrink-0 flex-wrap items-center justify-between gap-(--space-1) border-t border-line bg-paper">
        <div class="flex min-w-0 flex-wrap items-center gap-(--space-1)">
          <span class="border border-line bg-code-surface px-(--space-1) py-1 font-mono text-[12px] font-bold leading-none text-ink">
            {{ zoomPercent }}%
          </span>
          <span class="truncate font-mono text-[12px] font-bold uppercase tracking-normal text-muted">
            {{ imageMeta }}
          </span>
        </div>
        <div class="flex flex-wrap items-center gap-1">
          <AppButton size="sm" variant="icon" aria-label="缩小图片" :disabled="zoom <= minZoom" @click="zoomOut">
            <Icon name="lucide:minus" mode="svg" class="h-4 w-4" aria-hidden="true" />
          </AppButton>
          <AppButton size="sm" variant="icon" aria-label="重置图片缩放" :disabled="zoom === minZoom" @click="resetZoom">
            <Icon name="lucide:rotate-ccw" mode="svg" class="h-4 w-4" aria-hidden="true" />
          </AppButton>
          <AppButton size="sm" variant="icon" aria-label="放大图片" :disabled="zoom >= maxZoom" @click="zoomIn">
            <Icon name="lucide:plus" mode="svg" class="h-4 w-4" aria-hidden="true" />
          </AppButton>
        </div>
      </footer>
    </section>
  </AppDialog>
</template>

<style scoped>
.image-zoom-panel {
  width: min(calc(70rem + 2px), calc(72dvh * var(--preview-aspect) + 2px));
  min-width: min(100%, 18.5rem);
  max-height: calc(100dvh - 2 * var(--space-3));
}

.image-zoom-panel > :is(header, footer) {
  padding: clamp(var(--space-1), 2dvh, var(--space-2));
}

@media (max-width: 640px) {
  .image-zoom-panel {
    max-height: calc(100dvh - 2 * var(--space-2));
  }
}
</style>
