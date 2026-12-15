<script setup lang="ts" generic="Key extends string">
import type { ListFilterField } from '~/utils/selectOptions'

const props = defineProps<{
  label: string
  searchLabel: string
  search: string
  filters: readonly ListFilterField<Key>[]
  resultText?: string
}>()

const emit = defineEmits<{
  search: [text: string]
  filter: [key: Key, value: string]
  clear: []
}>()

const keyword = ref(props.search)
watch(() => props.search, value => { keyword.value = value })

const clear = () => {
  keyword.value = ''
  emit('clear')
}
</script>

<template>
  <form
    role="search"
    :aria-label="label"
    class="grid gap-(--space-2) border-y border-line py-(--space-2)"
    @submit.prevent="emit('search', keyword.trim())"
  >
    <div class="grid grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))] items-end gap-(--space-2) max-[1200px]:grid-cols-2 max-[520px]:grid-cols-1">
      <div class="flex min-w-0 items-end gap-2">
        <label class="grid min-w-0 flex-1 gap-1 text-sm font-bold text-muted">
          关键词
          <input
            v-model="keyword"
            type="search"
            :placeholder="searchLabel"
            class="min-h-11 min-w-0 border border-line bg-paper px-3 text-ink outline-none focus:border-ink"
          >
        </label>
        <AppButton type="submit" variant="solid" class="rounded-none" :aria-label="searchLabel">
          <Icon name="lucide:search" mode="svg" class="size-4" aria-hidden="true" />
        </AppButton>
      </div>
      <AppSelect
        v-for="field in filters"
        :key="field.key"
        :label="field.label"
        :options="field.options"
        :model-value="field.value"
        :searchable="field.searchable"
        :search-placeholder="`搜索${field.label}`"
        size="md"
        @update:model-value="emit('filter', field.key, $event)"
      />
    </div>
    <div v-if="resultText" class="flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-muted">
      <span aria-live="polite">{{ resultText }}</span>
      <AppButton size="sm" class="rounded-none" @click="clear">清除筛选</AppButton>
    </div>
  </form>
</template>
