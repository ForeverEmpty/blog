<script setup lang="ts">
const props = defineProps<{
  page: number
  pageCount: number
  total: number
  pageSize: number
  label: string
  compact?: boolean
}>()

const emit = defineEmits<{
  change: [page: number]
}>()

const normalizedPageCount = computed(() => Math.max(1, props.pageCount))
const normalizedPage = computed(() => Math.min(Math.max(1, props.page), normalizedPageCount.value))
const pageItems = computed(() => (
  Array.from({ length: normalizedPageCount.value }, (_, index) => index + 1)
))
const rangeStart = computed(() => (
  props.total === 0 ? 0 : (normalizedPage.value - 1) * props.pageSize + 1
))
const rangeEnd = computed(() => Math.min(normalizedPage.value * props.pageSize, props.total))
const paginationArrows = [
  { label: '上一页', offset: -1, icon: 'lucide:arrow-left' },
  { label: '下一页', offset: 1, icon: 'lucide:arrow-right' }
] as const

const goToPage = (page: number) => {
  const nextPage = Math.min(Math.max(1, page), normalizedPageCount.value)

  if (nextPage !== normalizedPage.value) {
    emit('change', nextPage)
  }
}
</script>

<template>
  <nav
    :class="compact ? 'border-b border-line' : 'grid border-y border-line'"
    :aria-label="label"
  >
    <div :class="compact
      ? 'flex flex-wrap items-center justify-between gap-2'
      : 'grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-(--space-2) px-(--space-2) py-(--space-2) max-[640px]:grid-cols-1'"
    >
      <p class="m-0 text-[13px] font-bold uppercase tracking-normal text-muted" :aria-live="compact ? 'polite' : undefined">
        {{ rangeStart.toString().padStart(2, "0") }}-{{ rangeEnd.toString().padStart(2, "0") }}
        / {{ total.toString().padStart(2, "0") }}
      </p>

      <ol v-if="!compact" class="m-0 flex list-none flex-wrap justify-center gap-(--space-1) p-0 max-[640px]:justify-start">
        <li
          v-for="item in pageItems"
          :key="item"
        >
          <AppButton
            class="min-w-11 px-(--space-1) font-display text-[24px] leading-none"
            :active="item === normalizedPage"
            :aria-current="item === normalizedPage ? 'page' : undefined"
            :disabled="item === normalizedPage"
            @click="goToPage(item)"
          >
            {{ item.toString().padStart(2, "0") }}
          </AppButton>
        </li>
      </ol>

      <div class="flex justify-end gap-(--space-1) max-[640px]:justify-start">
        <AppButton
          v-for="arrow in paginationArrows"
          :key="arrow.label"
          :class="compact ? '' : 'w-11 px-0'"
          :size="compact ? 'sm' : 'md'"
          :variant="compact ? 'icon' : 'outline'"
          :disabled="normalizedPage + arrow.offset < 1 || normalizedPage + arrow.offset > normalizedPageCount"
          :aria-label="arrow.label"
          @click="goToPage(normalizedPage + arrow.offset)"
        >
          <Icon
            :name="arrow.icon"
            mode="svg"
            class="h-4 w-4"
            aria-hidden="true"
          />
        </AppButton>
      </div>
    </div>
  </nav>
</template>
