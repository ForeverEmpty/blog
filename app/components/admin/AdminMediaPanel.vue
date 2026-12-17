<script setup lang="ts">
import type { ManagedMediaAsset } from '~/types/admin'
import type { SelectOption } from '~/utils/selectOptions'
import { getHttpErrorStatus } from '~~/shared/utils/httpError'

const props = defineProps<{
  mediaAssets: ManagedMediaAsset[]
  saving: boolean
  uploading: boolean
  error: string
  renameMedia: (asset: ManagedMediaAsset, name: string) => Promise<ManagedMediaAsset>
}>()

const emit = defineEmits<{
  uploadMedia: [files: File[]]
  deleteMedia: [asset: ManagedMediaAsset]
  deleteSelectedMedia: [assets: ManagedMediaAsset[]]
  refreshMedia: []
  exportBackup: []
}>()

const fileInput = ref<HTMLInputElement | null>(null)
const mediaSearchQuery = ref('')
const mediaTypeFilter = ref<'all' | ManagedMediaAsset['type']>('all')
const mediaUsageFilter = ref<'all' | 'used' | 'unused'>('all')
const mediaSortMode = ref<'updatedDesc' | 'updatedAsc' | 'nameAsc' | 'sizeDesc' | 'sizeAsc'>('updatedDesc')
const writeClipboardText = useClipboardText()
const copiedValue = ref('')
let copyTimer: ReturnType<typeof setTimeout> | undefined
const previewName = ref('')
const usageName = ref('')
const previewAsset = computed(() => props.mediaAssets.find((asset) => asset.name === previewName.value))
const usageAsset = computed(() => props.mediaAssets.find((asset) => asset.name === usageName.value))
const usageTitleId = useId()
const usagePreviewLimit = 2
const renameTitleId = useId()
const renameAsset = shallowRef<ManagedMediaAsset>()
const renameStem = ref('')
const renameError = ref('')
const renameExtension = computed(() => {
  const name = renameAsset.value?.name || ''
  return name.slice(name.lastIndexOf('.'))
})
const nextMediaName = computed(() => renameStem.value.trim() + renameExtension.value)
const selectedNames = ref<Set<string>>(new Set())
const isDraggingUpload = ref(false)

const mediaTypeOptions: Array<{ value: 'all' | ManagedMediaAsset['type'], label: string, icon: string }> = [
  { value: 'all', label: '全部', icon: 'lucide:layout-grid' },
  { value: 'image', label: '图片', icon: 'lucide:image' },
  { value: 'video', label: '视频', icon: 'lucide:film' },
  { value: 'audio', label: '音频', icon: 'lucide:audio-lines' },
  { value: 'file', label: '文件', icon: 'lucide:file' }
]
const mediaSortOptions = [
  { value: 'updatedDesc', label: '最近更新优先' },
  { value: 'updatedAsc', label: '最早更新优先' },
  { value: 'nameAsc', label: '文件名 A-Z' },
  { value: 'sizeDesc', label: '体积从大到小' },
  { value: 'sizeAsc', label: '体积从小到大' }
] as const

const typeCounts = computed(() => {
  const counts: Record<'all' | ManagedMediaAsset['type'], number> = {
    all: props.mediaAssets.length,
    image: 0,
    video: 0,
    audio: 0,
    file: 0
  }

  for (const asset of props.mediaAssets) {
    counts[asset.type] += 1
  }

  return counts
})

const totalSize = computed(() => props.mediaAssets.reduce((sum, asset) => sum + asset.size, 0))
const usedAssetCount = computed(() => props.mediaAssets.filter((asset) => asset.usageCount > 0).length)
const unusedAssetCount = computed(() => Math.max(0, props.mediaAssets.length - usedAssetCount.value))
const mediaUsageOptions = computed<SelectOption<typeof mediaUsageFilter.value>[]>(() => [
  { value: 'all', label: '全部' },
  { value: 'used', label: `已引用 ${usedAssetCount.value}` },
  { value: 'unused', label: `未引用 ${unusedAssetCount.value}` }
])

const filteredAssets = computed(() => {
  const query = mediaSearchQuery.value.trim().toLowerCase()

  return props.mediaAssets.filter((asset) => (
    (mediaTypeFilter.value === 'all' || asset.type === mediaTypeFilter.value) &&
    (
      mediaUsageFilter.value === 'all' ||
      (mediaUsageFilter.value === 'used' && asset.usageCount > 0) ||
      (mediaUsageFilter.value === 'unused' && asset.usageCount === 0)
    ) &&
    (
      !query ||
      asset.name.toLowerCase().includes(query) ||
      asset.mime.toLowerCase().includes(query) ||
      asset.url.toLowerCase().includes(query) ||
      asset.usedBy.some((source) => (
        source.title.toLowerCase().includes(query) ||
        source.location.toLowerCase().includes(query) ||
        source.field.toLowerCase().includes(query) ||
        source.snippet.toLowerCase().includes(query)
      ))
    )
  ))
})

const sortedAssets = computed(() => {
  const assets = [...filteredAssets.value]

  if (mediaSortMode.value === 'updatedAsc') {
    return assets.sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
  }

  if (mediaSortMode.value === 'nameAsc') {
    return assets.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  }

  if (mediaSortMode.value === 'sizeDesc') {
    return assets.sort((a, b) => b.size - a.size)
  }

  if (mediaSortMode.value === 'sizeAsc') {
    return assets.sort((a, b) => a.size - b.size)
  }

  return assets.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
})

const selectedAssets = computed(() => props.mediaAssets.filter((asset) => selectedNames.value.has(asset.name)))
const allVisibleSelected = computed(() => (
  sortedAssets.value.length > 0 && sortedAssets.value.every((asset) => selectedNames.value.has(asset.name))
))
const previewAssetIndex = computed(() => (
  previewAsset.value ? sortedAssets.value.findIndex((asset) => asset.name === previewAsset.value?.name) : -1
))
const hasPreviousPreviewAsset = computed(() => previewAssetIndex.value > 0)
const hasNextPreviewAsset = computed(() => previewAssetIndex.value >= 0 && previewAssetIndex.value < sortedAssets.value.length - 1)

const formatSize = (size: number) => {
  if (size >= 1024 * 1024) {
    return `${(size / 1024 / 1024).toFixed(1)} MB`
  }

  if (size >= 1024) {
    return `${Math.round(size / 1024)} KB`
  }

  return `${size} B`
}

const formatTime = (value: string) => {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return value
  }

  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date)
}

const getTypeLabel = (type: ManagedMediaAsset['type']) => (
  mediaTypeOptions.find((option) => option.value === type)?.label || type
)

const getUsageTypeLabel = (type: ManagedMediaAsset['usedBy'][number]['type']) => {
  const labels: Record<ManagedMediaAsset['usedBy'][number]['type'], string> = {
    article: '文章',
    about: '关于',
    project: '项目',
    friend: '友链',
    notification: '前台通知',
    adminNotification: '后台通知'
  }

  return labels[type]
}

const openFilePicker = () => {
  fileInput.value?.click()
}

const uploadFiles = (files: File[]) => {
  if (files.length > 0) {
    emit('uploadMedia', files)
  }
}

const onFileChange = () => {
  uploadFiles(Array.from(fileInput.value?.files || []))

  if (fileInput.value) {
    fileInput.value.value = ''
  }
}

const onDropFiles = (event: DragEvent) => {
  isDraggingUpload.value = false
  uploadFiles(Array.from(event.dataTransfer?.files || []))
}

const copyText = async (value: string, marker = value) => {
  if (!await writeClipboardText(value)) return
  clearTimeout(copyTimer)
  copiedValue.value = marker
  copyTimer = setTimeout(() => { copiedValue.value = '' }, 1600)
}
onScopeDispose(() => clearTimeout(copyTimer))

const copySelectedMarkdown = () => {
  const content = selectedAssets.value.map((asset) => asset.markdown).join('\n\n')
  void copyText(content, 'selected-markdown')
}

const copySelectedUrls = () => {
  const content = selectedAssets.value.map((asset) => asset.url).join('\n')
  void copyText(content, 'selected-urls')
}

const openPreview = (asset: ManagedMediaAsset) => {
  previewName.value = asset.name
}

const closePreview = () => {
  previewName.value = ''
}

const openRename = (asset: ManagedMediaAsset) => {
  renameAsset.value = asset
  renameStem.value = asset.name.slice(0, -renameExtension.value.length)
  renameError.value = ''
}

const closeRename = () => {
  renameAsset.value = undefined
}

const submitRename = async () => {
  const asset = renameAsset.value
  if (!asset || props.saving || !renameStem.value.trim() || nextMediaName.value === asset.name) return

  renameError.value = ''
  const wasSelected = selectedNames.value.has(asset.name)
  try {
    const updated = await props.renameMedia(asset, nextMediaName.value)
    if (wasSelected) {
      const names = new Set(selectedNames.value)
      names.delete(asset.name)
      names.add(updated.name)
      selectedNames.value = names
    }
    closeRename()
  } catch (error) {
    const status = getHttpErrorStatus(error)
    renameError.value = status === 409
      ? '文件名已被使用，或引用刚刚发生变更。请检查后重试。'
      : status === 400
        ? '文件名无效，请检查字符或缩短名称。'
        : status === 404 ? '媒体文件已不存在，请刷新列表。' : '媒体重命名失败，请稍后重试。'
  }
}

const showPreviousPreviewAsset = () => {
  if (hasPreviousPreviewAsset.value) {
    const asset = sortedAssets.value[previewAssetIndex.value - 1]

    if (asset) {
      openPreview(asset)
    }
  }
}

const showNextPreviewAsset = () => {
  if (hasNextPreviewAsset.value) {
    const asset = sortedAssets.value[previewAssetIndex.value + 1]

    if (asset) {
      openPreview(asset)
    }
  }
}

const toggleAssetSelected = (asset: ManagedMediaAsset) => {
  const nextNames = new Set(selectedNames.value)

  if (nextNames.has(asset.name)) {
    nextNames.delete(asset.name)
  } else {
    nextNames.add(asset.name)
  }

  selectedNames.value = nextNames
}

const toggleVisibleSelected = () => {
  const nextNames = new Set(selectedNames.value)

  if (allVisibleSelected.value) {
    for (const asset of sortedAssets.value) {
      nextNames.delete(asset.name)
    }
  } else {
    for (const asset of sortedAssets.value) {
      nextNames.add(asset.name)
    }
  }

  selectedNames.value = nextNames
}

const clearSelected = () => {
  selectedNames.value = new Set()
}

watch(
  () => props.mediaAssets.map((asset) => asset.name).join('\n'),
  () => {
    const availableNames = new Set(props.mediaAssets.map((asset) => asset.name))
    selectedNames.value = new Set(Array.from(selectedNames.value).filter((name) => availableNames.has(name)))

    if (!availableNames.has(previewName.value)) closePreview()
    if (!availableNames.has(usageName.value)) usageName.value = ''
  }
)
</script>

<template>
  <section class="grid gap-(--space-4)" aria-label="媒体管理">
    <div class="grid gap-(--space-3) border-b border-line pb-(--space-3)">
      <div class="flex flex-wrap items-end justify-between gap-(--space-2)">
        <div class="grid gap-1">
          <p class="m-0 text-[13px] font-bold uppercase tracking-normal text-muted">
            Media Library
          </p>
          <h2 class="m-0 font-display text-[40px] font-normal leading-none max-[520px]:text-[32px]">
            媒体管理
          </h2>
        </div>
        <div class="flex flex-wrap gap-(--space-1)">
          <input
            ref="fileInput"
            class="hidden"
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/avif,video/mp4,video/webm,audio/mpeg,audio/wav,audio/ogg"
            @change="onFileChange"
          >
          <AppButton variant="outline" :disabled="props.saving || props.uploading" @click="emit('refreshMedia')">
            <Icon name="lucide:refresh-cw" mode="svg" class="h-4 w-4" aria-hidden="true" />
            刷新
          </AppButton>
          <AppButton variant="outline" :disabled="props.saving || props.uploading" @click="emit('exportBackup')">
            <Icon name="lucide:database-backup" mode="svg" class="h-4 w-4" aria-hidden="true" />
            备份
          </AppButton>
          <AppButton variant="solid" :loading="props.uploading" @click="openFilePicker">
            <Icon name="lucide:upload" mode="svg" class="h-4 w-4" aria-hidden="true" />
            上传媒体
          </AppButton>
        </div>
      </div>

      <div class="grid grid-cols-[repeat(6,minmax(0,1fr))] border-y border-line max-[1280px]:grid-cols-3 max-[720px]:grid-cols-2 max-[520px]:grid-cols-1">
        <div
          v-for="option in mediaTypeOptions.slice(1)"
          :key="option.value"
          class="grid min-w-0 gap-1 border-r border-line p-(--space-2)"
        >
          <span class="flex min-w-0 items-center gap-2 text-[13px] font-bold uppercase tracking-normal text-muted">
            <Icon :name="option.icon" mode="svg" class="h-4 w-4" aria-hidden="true" />
            <span class="truncate">{{ option.label }}</span>
          </span>
          <span class="truncate font-display text-[34px] leading-none text-ink max-[1200px]:text-[30px]">
            {{ typeCounts[option.value] }}
          </span>
        </div>
        <div class="grid min-w-0 gap-1 p-(--space-2)">
          <span class="flex min-w-0 items-center gap-2 text-[13px] font-bold uppercase tracking-normal text-muted">
            <Icon name="lucide:hard-drive" mode="svg" class="h-4 w-4" aria-hidden="true" />
            <span class="truncate">总大小</span>
          </span>
          <span class="truncate font-display text-[34px] leading-none text-ink max-[1200px]:text-[30px]">
            {{ formatSize(totalSize) }}
          </span>
        </div>
        <div class="grid min-w-0 gap-1 border-l border-line p-(--space-2) max-[1280px]:border-l-0 max-[1280px]:border-t">
          <span class="flex min-w-0 items-center gap-2 text-[13px] font-bold uppercase tracking-normal text-muted">
            <Icon name="lucide:git-branch" mode="svg" class="h-4 w-4" aria-hidden="true" />
            <span class="truncate">已引用</span>
          </span>
          <span class="truncate font-display text-[34px] leading-none text-ink max-[1200px]:text-[30px]">
            {{ usedAssetCount }}
          </span>
        </div>
      </div>

      <button
        type="button"
        class="grid min-h-32 cursor-pointer place-items-center border border-dashed border-line bg-code-surface p-(--space-3) text-center transition-colors duration-200 hover:border-ink focus-visible:border-ink focus-visible:outline-none"
        :class="isDraggingUpload ? 'border-ink bg-paper' : ''"
        @click="openFilePicker"
        @dragenter.prevent="isDraggingUpload = true"
        @dragover.prevent="isDraggingUpload = true"
        @dragleave.prevent="isDraggingUpload = false"
        @drop.prevent="onDropFiles"
      >
        <span class="grid justify-items-center gap-2">
          <Icon name="lucide:upload-cloud" mode="svg" class="h-8 w-8 text-ink" aria-hidden="true" />
          <span class="text-base font-bold text-ink">
            拖拽文件到这里，或点击选择媒体
          </span>
          <span class="max-w-170 text-[13px] leading-[1.6] text-muted">
            支持图片、视频、音频，单文件最大 30MB。上传后可直接复制 URL 或 Markdown 插入文章。
          </span>
        </span>
      </button>

      <div class="grid grid-cols-[minmax(220px,1fr)_minmax(150px,auto)_minmax(150px,auto)_minmax(170px,auto)] gap-(--space-2) max-[980px]:grid-cols-2 max-[640px]:grid-cols-1">
        <label class="grid gap-2 text-sm font-bold text-muted">
          搜索媒体
          <input
            v-model="mediaSearchQuery"
            class="min-h-12 border border-line bg-paper px-(--space-2) text-base text-ink outline-none focus:border-ink"
            placeholder="文件名、MIME 或路径"
          >
        </label>
        <AppSelect v-model="mediaTypeFilter" :options="mediaTypeOptions" label="类型" />
        <AppSelect v-model="mediaUsageFilter" :options="mediaUsageOptions" label="使用状态" />
        <AppSelect v-model="mediaSortMode" :options="mediaSortOptions" label="排序" />
      </div>

      <div class="flex flex-wrap items-center justify-between gap-(--space-2) border-y border-line px-(--space-2) py-(--space-1)">
        <div class="flex flex-wrap items-center gap-(--space-1)">
          <AppButton size="sm" variant="text" :disabled="sortedAssets.length === 0" @click="toggleVisibleSelected">
            <Icon :name="allVisibleSelected ? 'lucide:square-minus' : 'lucide:square-check'" mode="svg" class="h-4 w-4" aria-hidden="true" />
            {{ allVisibleSelected ? '取消当前筛选' : '选择当前筛选' }}
          </AppButton>
          <AppButton size="sm" variant="text" :disabled="selectedAssets.length === 0" @click="clearSelected">
            清空选择
          </AppButton>
        </div>
        <div class="flex flex-wrap items-center gap-(--space-1)">
          <span class="text-[13px] font-bold uppercase tracking-normal text-muted">
            {{ sortedAssets.length }} 个结果 / 已选 {{ selectedAssets.length }} 个
          </span>
          <AppButton size="sm" :disabled="selectedAssets.length === 0" @click="copySelectedUrls">
            <Icon :name="copiedValue === 'selected-urls' ? 'lucide:check' : 'lucide:link'" mode="svg" class="h-4 w-4" aria-hidden="true" />
            复制 URL
          </AppButton>
          <AppButton size="sm" :disabled="selectedAssets.length === 0" @click="copySelectedMarkdown">
            <Icon :name="copiedValue === 'selected-markdown' ? 'lucide:check' : 'lucide:copy'" mode="svg" class="h-4 w-4" aria-hidden="true" />
            复制 Markdown
          </AppButton>
          <AppButton size="sm" variant="text" :disabled="props.saving || props.uploading || selectedAssets.length === 0" @click="emit('deleteSelectedMedia', selectedAssets)">
            <Icon name="lucide:trash-2" mode="svg" class="h-4 w-4" aria-hidden="true" />
            批量删除
          </AppButton>
        </div>
      </div>

      <p v-if="props.error" class="m-0 border border-line bg-code-surface p-(--space-2) text-sm font-bold text-muted">
        {{ props.error }}
      </p>
    </div>

    <p class="sr-only" role="status">{{ copiedValue ? '已复制' : '' }}</p>

    <div class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] border-t border-line">
      <article
        v-for="asset in sortedAssets"
        :key="asset.name"
        class="grid min-w-0 content-between gap-(--space-2) border-r border-b border-line p-(--space-2) transition-colors duration-200"
        :class="selectedNames.has(asset.name) ? 'bg-code-surface' : 'bg-paper'"
      >
        <div class="grid gap-(--space-2)">
          <div class="flex items-center justify-between gap-(--space-1)">
            <button
              type="button"
              class="inline-flex min-h-8 items-center gap-2 text-left text-[13px] font-bold text-muted transition-colors duration-200 hover:text-ink focus-visible:text-ink focus-visible:outline-none"
              :aria-pressed="selectedNames.has(asset.name)"
              @click="toggleAssetSelected(asset)"
            >
              <Icon :name="selectedNames.has(asset.name) ? 'lucide:square-check' : 'lucide:square'" mode="svg" class="h-4 w-4" aria-hidden="true" />
              选择
            </button>
            <div class="flex items-center gap-1">
              <span class="text-[12px] font-bold uppercase tracking-normal text-muted">
                {{ getTypeLabel(asset.type) }}
              </span>
              <AppButton
                size="xs"
                variant="text"
                class="rounded-none px-1"
                :aria-label="`重命名 ${asset.name}`"
                :disabled="props.saving || props.uploading"
                aria-haspopup="dialog"
                @click="openRename(asset)"
              >
                <Icon name="lucide:pencil" mode="svg" class="size-3.5" aria-hidden="true" />
                重命名
              </AppButton>
            </div>
          </div>

          <button
            type="button"
            class="group grid aspect-[4/3] cursor-zoom-in place-items-center overflow-hidden border border-line bg-code-surface text-left transition-colors duration-200 hover:border-ink focus-visible:border-ink focus-visible:outline-none"
            :aria-label="`预览 ${asset.name}`"
            @click="openPreview(asset)"
          >
            <img
              v-if="asset.type === 'image'"
              :src="asset.url"
              :alt="asset.name"
              class="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
              loading="lazy"
            >
            <video
              v-else-if="asset.type === 'video'"
              :src="asset.url"
              class="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
              preload="metadata"
              muted
            />
            <Icon
              v-else
              :name="asset.type === 'audio' ? 'lucide:audio-lines' : 'lucide:file'"
              mode="svg"
              class="h-12 w-12 text-muted transition-colors duration-200 group-hover:text-ink"
              aria-hidden="true"
            />
          </button>

          <div class="grid min-w-0 gap-1">
            <div class="flex min-w-0 items-start justify-between gap-1">
              <h3 class="m-0 min-w-0 truncate text-sm font-bold text-ink" :title="asset.name">
                {{ asset.name }}
              </h3>
              <span
                class="shrink-0 border border-line px-1.5 py-0.5 text-[12px] font-bold text-muted"
                :class="asset.usageCount > 0 ? 'bg-paper' : 'bg-code-surface'"
              >
                {{ asset.usageCount > 0 ? `引用 ${asset.usageCount}` : '未引用' }}
              </span>
            </div>
            <p class="m-0 text-[13px] font-bold uppercase tracking-normal text-muted">
              {{ formatSize(asset.size) }} / {{ formatTime(asset.updatedAt) }}
            </p>
            <p class="m-0 truncate font-mono text-[12px] leading-[1.5] text-muted" :title="asset.url">
              {{ asset.url }}
            </p>
            <button
              v-if="asset.usedBy.length"
              type="button"
              class="group grid w-full min-w-0 cursor-pointer gap-1 border border-line bg-code-surface p-(--space-1) text-left transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              aria-label="查看使用位置"
              aria-haspopup="dialog"
              @click="usageName = asset.name"
            >
              <span class="flex items-center justify-between gap-1 text-[12px] font-bold text-muted group-hover:text-ink">
                使用位置
                <Icon name="lucide:arrow-up-right" mode="svg" class="size-3.5" aria-hidden="true" />
              </span>
              <span class="grid min-w-0 gap-1">
                <span
                  v-for="source in asset.usedBy.slice(0, usagePreviewLimit)"
                  :key="`${source.type}-${source.location}-${source.field}`"
                  class="grid min-w-0 gap-0.5 text-[12px] leading-[1.45] text-muted"
                >
                  <span class="truncate font-bold text-ink" :title="source.title">{{ getUsageTypeLabel(source.type) }} / {{ source.title }}</span>
                  <span class="truncate" :title="`${source.location} · ${source.field}`">{{ source.location }} · {{ source.field }}</span>
                </span>
              </span>
              <span v-if="asset.usedBy.length > usagePreviewLimit" class="text-[12px] font-bold text-muted">
                另有 {{ asset.usedBy.length - usagePreviewLimit }} 处引用
              </span>
            </button>
          </div>
        </div>

        <div class="grid grid-cols-[minmax(0,1fr)_minmax(0,1.55fr)_minmax(0,1fr)] gap-1">
          <AdminMediaCopyButton kind="url" :copied="copiedValue === asset.url" @click="copyText(asset.url)" />
          <AdminMediaCopyButton kind="markdown" :copied="copiedValue === asset.markdown" @click="copyText(asset.markdown)" />
          <AppButton size="sm" variant="text" class="min-w-0 gap-1 px-1" aria-label="删除" :disabled="props.saving || props.uploading" @click="emit('deleteMedia', asset)">
            <Icon name="lucide:trash-2" mode="svg" class="size-3.5 shrink-0" aria-hidden="true" />
            <span class="truncate">删除</span>
          </AppButton>
        </div>
      </article>

      <div v-if="sortedAssets.length === 0" class="grid min-h-48 place-items-center border-b border-line p-(--space-4)">
        <p class="m-0 text-sm font-bold text-muted">
          {{ props.mediaAssets.length === 0 ? '暂无媒体文件。' : '没有符合筛选条件的媒体文件。' }}
        </p>
      </div>
    </div>

    <LazyImageZoomDialog
      v-if="previewAsset?.type === 'image'"
      open
      :src="previewAsset.url"
      :alt="previewAsset.name"
      @close="closePreview"
    />

    <AppDialog
      v-else
      :open="Boolean(previewAsset)"
      :aria-label="previewAsset ? `预览 ${previewAsset.name}` : undefined"
      @close="closePreview"
    >
          <section v-if="previewAsset" class="dialog-panel grid w-full max-w-[min(1120px,94vw)] gap-(--space-2) border border-line bg-paper text-ink">
            <header class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-(--space-2) border-b border-line p-(--space-2)">
              <div class="flex gap-1">
                <AppButton
                  variant="icon"
                  class="min-h-10 w-10 border-line bg-paper text-ink"
                  :disabled="!hasPreviousPreviewAsset"
                  aria-label="上一项媒体"
                  @click="showPreviousPreviewAsset"
                >
                  <Icon name="lucide:chevron-left" mode="svg" class="h-5 w-5" aria-hidden="true" />
                </AppButton>
                <AppButton
                  variant="icon"
                  class="min-h-10 w-10 border-line bg-paper text-ink"
                  :disabled="!hasNextPreviewAsset"
                  aria-label="下一项媒体"
                  @click="showNextPreviewAsset"
                >
                  <Icon name="lucide:chevron-right" mode="svg" class="h-5 w-5" aria-hidden="true" />
                </AppButton>
              </div>
              <div class="grid min-w-0 gap-1">
                <h3 class="m-0 break-all text-base font-bold">
                  {{ previewAsset.name }}
                </h3>
              <p class="m-0 text-[13px] font-bold uppercase tracking-normal text-muted">
                {{ getTypeLabel(previewAsset.type) }} / {{ formatSize(previewAsset.size) }} / {{ previewAsset.mime }} / {{ formatTime(previewAsset.updatedAt) }}
              </p>
              </div>
              <AppButton
                variant="icon"
                class="min-h-10 w-10 border-line bg-paper text-ink"
                aria-label="关闭预览"
                @click="closePreview"
              >
                <Icon name="lucide:x" mode="svg" class="h-5 w-5" aria-hidden="true" />
              </AppButton>
            </header>

            <div class="grid max-h-[72vh] min-h-60 place-items-center overflow-auto bg-code-surface p-(--space-2)">
              <video
                v-if="previewAsset.type === 'video'"
                :src="previewAsset.url"
                class="max-h-[68vh] max-w-full border border-line bg-paper"
                controls
                autoplay
              />
              <audio
                v-else-if="previewAsset.type === 'audio'"
                :src="previewAsset.url"
                class="w-full max-w-160"
                controls
                autoplay
              />
              <AppLinkButton v-else :href="previewAsset.url" variant="outline">
                打开文件
              </AppLinkButton>
            </div>

            <footer class="grid gap-(--space-2) border-t border-line p-(--space-2)">
              <p class="m-0 break-all font-mono text-[12px] leading-[1.5] text-muted">
                {{ previewAsset.url }}
              </p>
              <div class="flex flex-wrap items-center justify-between gap-(--space-2)">
                <button
                  type="button"
                  class="inline-flex min-h-9 items-center gap-2 text-[13px] font-bold text-muted transition-colors duration-200 hover:text-ink focus-visible:text-ink focus-visible:outline-none"
                  :aria-pressed="selectedNames.has(previewAsset.name)"
                  @click="toggleAssetSelected(previewAsset)"
                >
                  <Icon :name="selectedNames.has(previewAsset.name) ? 'lucide:square-check' : 'lucide:square'" mode="svg" class="h-4 w-4" aria-hidden="true" />
                  {{ selectedNames.has(previewAsset.name) ? '已选择' : '选择此媒体' }}
                </button>
                <AppButton size="sm" variant="text" :disabled="props.saving || props.uploading" @click="emit('deleteMedia', previewAsset); closePreview()">
                  <Icon name="lucide:trash-2" mode="svg" class="h-4 w-4" aria-hidden="true" />
                  删除
                </AppButton>
              </div>
            </footer>
          </section>
    </AppDialog>

    <AppDialog :open="Boolean(usageAsset)" :aria-labelledby="usageTitleId" @close="usageName = ''">
      <section v-if="usageAsset" class="dialog-panel grid w-full max-w-180 min-w-0 gap-(--space-2) border border-line bg-paper p-(--space-2) text-ink">
        <header class="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-(--space-2) border-b border-line pb-(--space-1)">
          <div class="grid min-w-0 gap-1">
            <h2 :id="usageTitleId" class="m-0 text-xl font-bold">使用位置</h2>
            <p class="m-0 truncate text-sm text-muted" :title="usageAsset.name">
              {{ usageAsset.name }} / {{ usageAsset.usageCount }} 处引用
            </p>
          </div>
          <AppButton variant="icon" aria-label="关闭使用位置" @click="usageName = ''">
            <Icon name="lucide:x" mode="svg" class="size-5" aria-hidden="true" />
          </AppButton>
        </header>
        <ul
          v-if="usageAsset.usedBy.length"
          class="m-0 grid max-h-[min(64dvh,34rem)] min-w-0 list-none content-start gap-1 overflow-auto overscroll-contain p-0"
          aria-label="媒体引用"
          tabindex="0"
        >
          <li
            v-for="source in usageAsset.usedBy"
            :key="`${source.type}-${source.location}-${source.field}`"
            class="grid min-w-0 gap-1 border border-line bg-code-surface p-(--space-1) text-[13px] leading-[1.5]"
          >
            <div class="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-1">
              <p class="m-0 truncate font-bold text-ink" :title="source.title">
                {{ getUsageTypeLabel(source.type) }} / {{ source.title }}
              </p>
              <AppLinkButton v-if="source.href" :href="source.href" size="xs" variant="text">打开</AppLinkButton>
            </div>
            <p class="m-0 truncate text-muted" :title="`${source.location} · ${source.field}`">
              {{ source.location }} · {{ source.field }}
            </p>
            <p v-if="source.snippet" class="m-0 line-clamp-2 wrap-anywhere font-mono text-[12px] text-muted" :title="source.snippet">
              {{ source.snippet }}
            </p>
          </li>
        </ul>
        <p v-else class="m-0 text-sm text-muted">暂无使用位置。</p>
      </section>
    </AppDialog>

    <AppDialog
      :open="Boolean(renameAsset)"
      :dismissible="!props.saving"
      :aria-labelledby="renameTitleId"
      @close="closeRename"
    >
      <form v-if="renameAsset" class="dialog-panel grid w-full max-w-120 gap-(--space-2) border border-line bg-paper p-(--space-2)" @submit.prevent="submitRename">
        <header class="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
          <div class="grid min-w-0 gap-1">
            <h2 :id="renameTitleId" class="m-0 text-xl font-bold">重命名媒体</h2>
            <p class="m-0 truncate text-sm text-muted" :title="renameAsset.name">{{ renameAsset.name }}</p>
          </div>
          <AppButton variant="icon" aria-label="关闭重命名" :disabled="props.saving" @click="closeRename">
            <Icon name="lucide:x" mode="svg" class="size-5" aria-hidden="true" />
          </AppButton>
        </header>
        <label class="grid gap-2 text-sm font-bold text-muted">
          文件名
          <span class="grid grid-cols-[minmax(0,1fr)_auto]">
            <input
              v-model="renameStem"
              data-dialog-autofocus
              autocomplete="off"
              spellcheck="false"
              class="min-h-11 min-w-0 border border-line bg-paper px-(--space-1) text-ink outline-none focus:border-ink"
              :aria-invalid="Boolean(renameError)"
              :disabled="props.saving"
              @input="renameError = ''"
            >
            <span aria-hidden="true" class="grid place-items-center border-y border-r border-line bg-code-surface px-(--space-1) font-mono">
              {{ renameExtension }}
            </span>
          </span>
        </label>
        <p class="m-0 text-sm leading-relaxed text-muted">
          可使用中文、字母、数字、短横线、下划线和英文句点。保存时会更新站内引用。
        </p>
        <p v-if="renameError" class="m-0 text-sm font-bold text-muted" role="alert">{{ renameError }}</p>
        <div class="flex justify-end gap-2">
          <AppButton variant="text" :disabled="props.saving" @click="closeRename">取消</AppButton>
          <AppButton type="submit" variant="solid" :loading="props.saving" :disabled="!renameStem.trim() || nextMediaName === renameAsset.name">
            保存
          </AppButton>
        </div>
      </form>
    </AppDialog>
  </section>
</template>
