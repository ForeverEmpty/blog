<script setup lang="ts">
import { dialogPortalKey } from '~/utils/dialogPortal'

const props = withDefaults(defineProps<{
  open: boolean
  placement?: 'center' | 'top'
  dismissible?: boolean
}>(), { placement: 'center', dismissible: true })

const emit = defineEmits<{ close: [], opened: [] }>()
defineOptions({ inheritAttrs: false })

const dialog = ref<HTMLDialogElement | null>(null)
provide(dialogPortalKey, dialog)

const requestClose = () => {
  if (props.dismissible) emit('close')
}

watch([dialog, () => props.open], ([element, open]) => {
  if (!element || !open) return
  if (!element.open) element.showModal()
  element.querySelector<HTMLElement>('[data-dialog-autofocus]')?.focus({ preventScroll: true })
  emit('opened')
}, { flush: 'post' })

const closeAfterLeave = () => {
  if (!props.open) dialog.value?.close()
}

onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <dialog
    ref="dialog"
    v-bind="$attrs"
    role="dialog"
    :aria-modal="open || undefined"
    class="app-dialog fixed inset-0 m-0 size-full max-h-none max-w-none overflow-auto overscroll-contain border-0 bg-transparent p-0 text-ink outline-none backdrop:bg-transparent"
    @cancel.prevent="requestClose"
    @close="open && emit('close')"
  >
    <Transition name="dialog" @after-leave="closeAfterLeave">
      <div
        v-if="open"
        class="grid min-h-full justify-items-center bg-ink/55 p-(--space-3) max-[640px]:p-(--space-2)"
        :class="placement === 'top' ? 'items-start pt-[max(8dvh,var(--space-3))] max-[640px]:pt-[max(8dvh,var(--space-2))]' : 'items-center'"
        @click.self="requestClose"
      >
        <slot />
      </div>
    </Transition>
  </dialog>
</template>

<style>
html:has(.app-dialog[open]) {
  overflow: hidden;
}
</style>
