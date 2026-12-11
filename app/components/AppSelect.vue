<script setup lang="ts" generic="Value extends string">
import type { SelectOption } from '~/utils/selectOptions'

const props = withDefaults(defineProps<{
  options: readonly SelectOption<Value>[]
  label?: string
  ariaLabel?: string
  size?: 'sm' | 'md' | 'lg'
  searchable?: boolean
  editable?: boolean
  disabled?: boolean
  placeholder?: string
  searchPlaceholder?: string
}>(), {
  size: 'lg',
  placeholder: '请选择',
  searchPlaceholder: '搜索选项'
})
const model = defineModel<Value>({ required: true })
const emit = defineEmits<{ edit: [text: string] }>()

const controlId = useId()
const listId = `${controlId}-options`
const control = ref<HTMLButtonElement | HTMLInputElement | null>(null)
const popup = ref<HTMLElement | null>(null)
const open = ref(false)
const query = ref('')
const activeIndex = ref(0)
const popupStyle = shallowRef<Record<string, string>>({})
let typeahead = ''
let lastTypedAt = 0

const normalize = (value: string) => value.normalize('NFKC').toLowerCase()
const hasInput = computed(() => props.searchable || props.editable)
const selectedLabel = computed(() => props.options.find(option => option.value === model.value)?.label ?? model.value)
const visibleOptions = computed(() => {
  const terms = normalize(query.value).trim().split(/\s+/).filter(Boolean)
  if (!terms.length) return props.options

  return props.options.filter(option => {
    const text = normalize(`${option.label} ${option.value}`)
    return terms.every(term => text.includes(term))
  })
})
const optionId = (index: number) => `${listId}-${index}`
const activeId = computed(() => open.value && visibleOptions.value[activeIndex.value] ? optionId(activeIndex.value) : undefined)
const accessibleLabel = computed(() => props.ariaLabel || props.label || '选项')
const comboboxBindings = computed(() => ({
  id: controlId,
  role: 'combobox',
  'aria-label': accessibleLabel.value,
  'aria-expanded': open.value,
  'aria-controls': open.value ? listId : undefined,
  'aria-activedescendant': activeId.value
}))
const controlSize = computed(() => ({
  sm: 'min-h-9 pl-2 text-[13px]',
  md: 'min-h-11 pl-(--space-1) text-sm',
  lg: 'min-h-12 pl-(--space-2) text-base'
})[props.size])
const controlClass = 'block w-full min-w-0 border border-line bg-paper pr-8 text-left text-ink outline-none transition-colors hover:border-ink focus-visible:border-ink focus-visible:ring-1 focus-visible:ring-ink disabled:cursor-not-allowed disabled:opacity-55'

const selectSearchText = () => {
  if (!props.editable && !open.value && control.value instanceof HTMLInputElement) control.value.select()
}

const close = () => {
  if (open.value && import.meta.client) {
    void nextTick(() => { if (document.activeElement === control.value) selectSearchText() })
  }
  open.value = false
  query.value = ''
  typeahead = ''
}

const placePopup = () => {
  const rect = control.value?.getBoundingClientRect()
  if (!rect?.width) {
    close()
    return false
  }

  const viewport = window.visualViewport
  const left = (viewport?.offsetLeft ?? 0) + 8
  const top = (viewport?.offsetTop ?? 0) + 8
  const right = left + (viewport?.width ?? document.documentElement.clientWidth) - 16
  const bottom = top + (viewport?.height ?? window.innerHeight) - 16
  if (rect.bottom < top || rect.top > bottom || rect.right < left || rect.left > right) {
    close()
    return false
  }

  const gap = 5
  const width = Math.min(Math.max(rect.width, 168), right - left)
  const height = Math.min(280, Math.max(44, visibleOptions.value.length * 38 + 8))
  const below = bottom - rect.bottom - gap
  const above = rect.top - top - gap
  const opensUp = below < height && above > below
  popupStyle.value = {
    left: `${Math.max(left, Math.min(rect.left, right - width))}px`,
    width: `${width}px`,
    ...(opensUp ? { bottom: `${window.innerHeight - rect.top + gap}px` } : { top: `${rect.bottom + gap}px` }),
    maxHeight: `${Math.max(0, Math.min(280, opensUp ? above : below))}px`
  }
  return true
}

const show = (direction: 'first' | 'last' = 'first') => {
  if (props.disabled || open.value || !placePopup()) return

  const selectedIndex = visibleOptions.value.findIndex(option => option.value === model.value)
  activeIndex.value = selectedIndex >= 0 ? selectedIndex : direction === 'first' ? 0 : visibleOptions.value.length - 1
  open.value = true
}

const pick = (option: SelectOption<Value>) => {
  close()
  if (model.value !== option.value) model.value = option.value
}

const handleInput = (event: Event) => {
  const text = (event.target as HTMLInputElement).value
  query.value = text
  show()
  activeIndex.value = props.editable ? -1 : 0
  if (popup.value) popup.value.scrollTop = 0
  if (props.editable) emit('edit', text)
}

const handleKeydown = (event: KeyboardEvent) => {
  if (event.isComposing || event.keyCode === 229) return
  const { key } = event
  if (key === 'Tab') {
    close()
    return
  }
  if (key === 'Escape' && open.value) {
    event.preventDefault()
    event.stopPropagation()
    close()
    return
  }
  if (key === 'ArrowDown' || key === 'ArrowUp') {
    event.preventDefault()
    const down = key === 'ArrowDown'
    if (!open.value) show(down ? 'first' : 'last')
    else if (activeIndex.value < 0) activeIndex.value = down ? 0 : visibleOptions.value.length - 1
    else activeIndex.value = Math.max(0, Math.min(visibleOptions.value.length - 1, activeIndex.value + (down ? 1 : -1)))
    return
  }
  if (key === 'Enter' || (key === ' ' && !hasInput.value)) {
    if (props.editable && !open.value) return
    event.preventDefault()
    if (!open.value) show()
    else {
      const option = visibleOptions.value[activeIndex.value]
      if (option) pick(option)
      else close()
    }
    return
  }
  if (!hasInput.value && (key === 'Home' || key === 'End')) {
    event.preventDefault()
    show()
    activeIndex.value = key === 'Home' ? 0 : visibleOptions.value.length - 1
    return
  }
  if (!hasInput.value && key.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey) {
    const now = performance.now()
    typeahead = now - lastTypedAt > 600 ? normalize(key) : typeahead + normalize(key)
    lastTypedAt = now
    const match = visibleOptions.value.findIndex(option => normalize(option.label).startsWith(typeahead))
    if (match >= 0) {
      event.preventDefault()
      show()
      activeIndex.value = match
    }
  }
}

watch(open, (expanded, _, onCleanup) => {
  if (!expanded) return

  const listeners = new AbortController()
  const { signal } = listeners
  const closeOutside = (event: Event) => {
    const path = event.composedPath()
    if (!path.includes(control.value!) && !path.includes(popup.value!)) close()
  }
  const reposition = (event: Event) => {
    if (event.target !== popup.value) placePopup()
  }
  document.addEventListener('pointerdown', closeOutside, { capture: true, signal })
  document.addEventListener('focusin', closeOutside, { signal })
  window.addEventListener('scroll', reposition, { passive: true, capture: true, signal })
  window.addEventListener('resize', reposition, { signal })
  window.visualViewport?.addEventListener('resize', reposition, { signal })
  window.visualViewport?.addEventListener('scroll', reposition, { signal })
  const observer = new ResizeObserver(placePopup)
  const visibility = new IntersectionObserver(([entry]) => { if (entry && !entry.isIntersecting) close() })
  if (control.value) {
    observer.observe(control.value)
    visibility.observe(control.value)
  }
  onCleanup(() => {
    listeners.abort()
    observer.disconnect()
    visibility.disconnect()
  })
})

watch(visibleOptions, (options) => {
  if (!open.value) return
  activeIndex.value = Math.max(props.editable ? -1 : 0, Math.min(activeIndex.value, options.length - 1))
  placePopup()
})
watch(activeId, (id) => {
  const list = popup.value
  const option = id ? document.getElementById(id) : null
  if (!list || !option) return

  const listBounds = list.getBoundingClientRect()
  const optionBounds = option.getBoundingClientRect()
  if (optionBounds.top < listBounds.top) list.scrollTop += optionBounds.top - listBounds.top
  if (optionBounds.bottom > listBounds.bottom) list.scrollTop += optionBounds.bottom - listBounds.bottom
}, { flush: 'post' })
watch(() => props.disabled, disabled => { if (disabled) close() })
onDeactivated(close)
</script>

<template>
  <div class="grid min-w-0 content-start" :class="size === 'lg' ? 'gap-2' : 'gap-1'">
    <label v-if="label" :for="controlId" class="text-sm font-bold text-muted">{{ label }}</label>
    <div class="relative min-w-0">
      <input
        v-if="hasInput"
        ref="control"
        v-bind="comboboxBindings"
        aria-autocomplete="list"
        type="text"
        autocomplete="off"
        spellcheck="false"
        :class="[controlClass, controlSize]"
        :disabled="disabled"
        :value="editable ? model : open ? query : selectedLabel"
        :placeholder="open && !editable ? searchPlaceholder : placeholder"
        @focus="selectSearchText"
        @click="show()"
        @input="handleInput"
        @keydown="handleKeydown"
      >
      <button
        v-else
        ref="control"
        v-bind="comboboxBindings"
        type="button"
        :class="[controlClass, controlSize, 'cursor-pointer']"
        :disabled="disabled"
        @click="open ? close() : show()"
        @keydown="handleKeydown"
      >
        <span class="block truncate" :class="{ 'text-muted': !selectedLabel }">{{ selectedLabel || placeholder }}</span>
      </button>
      <Icon name="lucide:chevron-down" mode="svg" class="pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2 text-muted transition-transform motion-reduce:transition-none" :class="{ 'rotate-180': open }" aria-hidden="true" />
    </div>

    <Teleport to="body">
      <div
        v-if="open"
        ref="popup"
        :style="popupStyle"
        class="fixed z-40 overflow-y-auto overscroll-contain border border-line bg-paper p-1 text-sm text-ink shadow-[4px_4px_0_var(--color-line)]"
      >
        <div v-if="!visibleOptions.length" role="status" class="px-2 py-2 text-muted">{{ query ? '没有匹配选项' : '暂无选项' }}</div>
        <div :id="listId" role="listbox" :aria-label="accessibleLabel">
          <div
            v-for="(option, index) in visibleOptions"
            :id="optionId(index)"
            :key="option.value"
            role="option"
            :aria-selected="option.value === model"
            class="grid min-h-9 cursor-pointer grid-cols-[minmax(0,1fr)_1rem] items-center gap-2 px-2 py-1.5 hover:bg-code-surface"
            :class="{ 'bg-code-surface': index === activeIndex, 'font-bold': option.value === model }"
            @mousedown.prevent
            @click="pick(option)"
          >
            <span class="wrap-break-word">{{ option.label }}</span>
            <Icon v-if="option.value === model" name="lucide:check" mode="svg" class="size-4" aria-hidden="true" />
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
