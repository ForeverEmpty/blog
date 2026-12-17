<script setup lang="ts">
import type { MarkdownTemplate, MarkdownTemplateGroup, MarkdownToolbarItem, MarkdownToolbarMenu } from '~/types/adminMarkdown'
import { getAnchoredPopupStyle, trackAnchoredPopup } from '~/utils/anchoredPopup'

const props = defineProps<{
  groups: { group: string, items: MarkdownToolbarItem[] }[]
  templateGroups: MarkdownTemplateGroup[]
}>()
const emit = defineEmits<{ insertTemplate: [template: MarkdownTemplate] }>()

const imageInsertion = ref<'markdown' | 'url'>()
const closeMediaPicker = () => { imageInsertion.value = undefined }
const insertMediaImage = (url: string) => {
  const mode = imageInsertion.value
  closeMediaPicker()
  if (mode === 'markdown') {
    emit('insertTemplate', { label: '图片', content: `![{selection}](${url})`, placeholder: '图片描述' })
  } else if (mode === 'url') {
    emit('insertTemplate', { label: '图片地址', content: url })
  }
}

const mediaLibraryItems: MarkdownToolbarItem[] = [{
  label: '从媒体库选择',
  icon: 'lucide:images',
  ariaLabel: '从媒体库选择插入正文',
  actions: [
    { label: '插入图片', icon: 'lucide:image', run: () => { imageInsertion.value = 'markdown' } },
    { label: '插入图片地址', icon: 'lucide:link', run: () => { imageInsertion.value = 'url' } }
  ]
}]

const groups = computed(() => [
  ...props.groups.map((group, index) => ({ ...group, key: `toolbar-${index}` })),
  { group: '媒体库', key: 'media-library', items: mediaLibraryItems },
  ...props.templateGroups.map(({ group, templates }, index) => ({
    group,
    key: `template-${index}`,
    items: [{
      label: group,
      icon: 'lucide:blocks',
      ariaLabel: `模板：${group}`,
      actions: templates.map(template => ({
        label: template.label,
        icon: template.icon,
        ariaLabel: `插入模板：${template.label}`,
        run: () => emit('insertTemplate', template)
      }))
    }]
  }))
])

const popupId = useId()
const activeMenu = shallowRef<{ key: string, item: MarkdownToolbarMenu, anchor: HTMLElement }>()
const popup = ref<HTMLElement | null>(null)
const popupStyle = shallowRef<ReturnType<typeof getAnchoredPopupStyle>>()
const closeMenu = (restoreFocus = false) => {
  const anchor = activeMenu.value?.anchor
  activeMenu.value = undefined
  if (restoreFocus) anchor?.focus({ preventScroll: true })
}

const updatePosition = () => {
  const menu = activeMenu.value
  if (!menu) return

  const style = getAnchoredPopupStyle(menu.anchor, {
    minWidth: 160,
    maxHeight: 280,
    preferredHeight: Math.min(280, menu.item.actions.length * 40 + 8)
  })
  if (style) popupStyle.value = style
  else closeMenu()
}

const toggleMenu = async (key: string, item: MarkdownToolbarMenu, event: MouseEvent) => {
  if (activeMenu.value?.key === key) {
    closeMenu(true)
    return
  }
  if (!(event.currentTarget instanceof HTMLElement)) return

  const anchor = event.currentTarget
  activeMenu.value = { key, item, anchor }
  updatePosition()
  await nextTick()
  if (activeMenu.value?.anchor === anchor) popup.value?.querySelector('button')?.focus({ preventScroll: true })
}

const handleMenuKey = (event: KeyboardEvent) => {
  if (event.key === 'Escape' || event.key === 'Tab') {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
    }
    closeMenu(true)
    return
  }
  if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return

  const buttons = Array.from(popup.value?.querySelectorAll('button') || [])
  const index = buttons.findIndex(button => button === document.activeElement)
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : index + (event.key === 'ArrowDown' ? 1 : -1)
  event.preventDefault()
  buttons[Math.max(0, Math.min(next, buttons.length - 1))]?.focus()
}

watch(activeMenu, (menu, _, onCleanup) => {
  if (!menu) return

  const listeners = new AbortController()
  const { signal } = listeners
  const closeOutside = (event: Event) => {
    const path = event.composedPath()
    if (!path.includes(menu.anchor) && (!popup.value || !path.includes(popup.value))) closeMenu()
  }
  document.addEventListener('pointerdown', closeOutside, { capture: true, signal })
  document.addEventListener('focusin', closeOutside, { signal })
  const stopTracking = trackAnchoredPopup(menu.anchor, event => event.target !== popup.value, updatePosition, closeMenu)
  onCleanup(() => {
    listeners.abort()
    stopTracking()
  })
})
onDeactivated(() => {
  closeMenu()
  closeMediaPicker()
})
</script>

<template>
  <div class="flex min-h-10 flex-wrap items-stretch gap-1">
    <div
      v-for="group in groups"
      :key="group.key"
      class="flex min-h-9 flex-wrap items-center gap-1 border-r border-line pr-1 last:border-r-0 last:pr-0"
      :aria-label="group.group"
    >
      <template v-for="item in group.items" :key="item.label">
        <AppButton
          v-if="'actions' in item"
          size="sm"
          class="min-w-9 gap-1 rounded-none"
          :title="item.ariaLabel || item.label"
          :aria-label="item.ariaLabel || item.label"
          :aria-expanded="activeMenu?.key === `${group.key}-${item.label}`"
          :aria-controls="activeMenu?.key === `${group.key}-${item.label}` ? popupId : undefined"
          @click="toggleMenu(`${group.key}-${item.label}`, item, $event)"
        >
          <Icon v-if="item.icon" :name="item.icon" mode="svg" class="h-4 w-4" aria-hidden="true" />
          {{ item.label }}
          <Icon name="lucide:chevron-down" mode="svg" class="h-3.5 w-3.5 transition-transform" :class="{ 'rotate-180': activeMenu?.key === `${group.key}-${item.label}` }" aria-hidden="true" />
        </AppButton>
        <AppButton v-else size="sm" class="min-w-9 rounded-none" :title="item.label" :aria-label="item.label" @click="item.run()">
          <Icon v-if="item.icon" :name="item.icon" mode="svg" class="h-4 w-4" aria-hidden="true" />
          <span v-else>{{ item.label }}</span>
        </AppButton>
      </template>
    </div>
    <slot />
    <Teleport to="body">
      <div
        v-if="activeMenu"
        :id="popupId"
        ref="popup"
        role="group"
        :aria-label="activeMenu.item.ariaLabel || activeMenu.item.label"
        :style="popupStyle"
        class="fixed z-40 grid gap-1 overflow-auto overscroll-contain border border-line bg-paper p-1 shadow-[4px_4px_0_var(--color-line)]"
        @keydown="handleMenuKey"
      >
        <AppButton
          v-for="action in activeMenu.item.actions"
          :key="action.label"
          size="sm"
          variant="text"
          class="justify-start rounded-none text-left"
          :title="action.ariaLabel || action.label"
          :aria-label="action.ariaLabel || action.label"
          @click="closeMenu(true); action.run()"
        >
          <Icon v-if="action.icon" :name="action.icon" mode="svg" class="h-4 w-4" aria-hidden="true" />
          {{ action.label }}
        </AppButton>
      </div>
    </Teleport>
    <LazyAdminMediaImagePicker v-if="imageInsertion" @select="insertMediaImage" @close="closeMediaPicker" />
  </div>
</template>
