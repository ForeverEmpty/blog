<script setup lang="ts">
import { useAdminPageContext } from '~/composables/admin/useAdminPageContext'
import type { ManagedMediaAsset } from '~/types/admin'

defineProps<{ current?: string }>()
const emit = defineEmits<{ close: [], select: [url: string] }>()

const { adminFetch } = useAdminPageContext()
const controller = new AbortController()
const titleId = useId()
const query = ref('')
const images = shallowRef<Pick<ManagedMediaAsset, 'name' | 'url'>[]>([])
const pending = ref(true)
const loadFailed = ref(false)

const visibleImages = computed(() => {
  const term = query.value.trim().normalize('NFKC').toLowerCase()
  return images.value.filter(image => image.name.normalize('NFKC').toLowerCase().includes(term))
})

const loadImages = async () => {
  pending.value = true
  loadFailed.value = false
  try {
    const result = await adminFetch<typeof images.value>('/api/admin/media/images', { signal: controller.signal })
    if (!controller.signal.aborted) images.value = result
  } catch {
    if (!controller.signal.aborted) loadFailed.value = true
  } finally {
    if (!controller.signal.aborted) pending.value = false
  }
}

onMounted(loadImages)
onBeforeUnmount(() => controller.abort())
</script>

<template>
  <AppDialog
    open
    :aria-labelledby="titleId"
    @close="emit('close')"
  >
    <div class="admin-image-picker dialog-panel grid w-full max-w-180 gap-(--space-2) border border-line bg-paper p-(--space-3) text-ink">
      <header class="flex items-center justify-between gap-3">
        <h2 :id="titleId" class="m-0 text-xl font-bold">选择媒体图片</h2>
        <AppButton variant="icon" aria-label="关闭图片选择" @click="emit('close')">
          <Icon name="lucide:x" mode="svg" class="size-5" aria-hidden="true" />
        </AppButton>
      </header>

      <label class="grid gap-1 text-sm font-bold text-muted">
        搜索图片
        <input
          data-dialog-autofocus
          v-model="query"
          type="search"
          placeholder="按文件名搜索"
          class="min-h-11 min-w-0 border border-line bg-paper px-(--space-2) text-ink outline-none focus:border-ink"
        >
      </label>

      <p v-if="pending" class="m-0 text-sm text-muted" role="status">图片加载中…</p>
      <div v-else-if="loadFailed" class="flex flex-wrap items-center gap-2">
        <p class="m-0 text-sm text-muted" role="alert">媒体图片读取失败。</p>
        <AppButton size="sm" class="rounded-none" @click="loadImages">重试</AppButton>
      </div>
      <p v-else-if="!visibleImages.length" class="m-0 text-sm text-muted" role="status">
        {{ images.length ? '没有匹配的图片。' : '媒体库还没有上传的图片。' }}
      </p>
      <div v-else class="grid max-h-[min(55dvh,32rem)] grid-cols-[repeat(auto-fill,minmax(min(100%,8rem),1fr))] gap-2 overflow-y-auto overscroll-contain p-1">
        <AppButton
          v-for="image in visibleImages"
          :key="image.url"
          :aria-label="`选择 ${image.name}`"
          :active="image.url === current"
          class="grid min-w-0 justify-items-stretch gap-0 overflow-hidden rounded-none p-0 text-left"
          @click="emit('select', image.url)"
        >
          <img :src="image.url" alt="" loading="lazy" decoding="async" class="aspect-[4/3] w-full border-b border-line bg-code-surface object-contain">
          <span class="truncate px-2 py-1.5" :title="image.name">{{ image.name }}</span>
        </AppButton>
      </div>
    </div>
  </AppDialog>
</template>
