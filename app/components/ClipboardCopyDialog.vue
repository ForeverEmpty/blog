<script setup lang="ts">
defineProps<{ text: string }>()
defineEmits<{ close: [] }>()

const titleId = useId()
const instructionsId = useId()
const dialog = ref<HTMLDialogElement | null>(null)
const field = ref<HTMLTextAreaElement | null>(null)

onMounted(() => {
  dialog.value?.showModal()
  field.value?.focus()
  field.value?.select()
})
</script>

<template>
  <dialog
    ref="dialog"
    :aria-labelledby="titleId"
    class="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-150 border border-line bg-paper p-(--space-3) text-ink backdrop:bg-ink/55"
    @close="$emit('close')"
  >
    <form method="dialog" class="grid gap-(--space-2)">
      <h2 :id="titleId" class="m-0 text-xl font-bold">手动复制</h2>
      <p :id="instructionsId" class="m-0 text-sm text-muted">使用系统的复制快捷键或菜单复制已选中的文本。</p>
      <textarea
        ref="field"
        :value="text"
        :aria-describedby="instructionsId"
        aria-label="待复制文本"
        readonly
        rows="8"
        class="max-h-[55vh] w-full resize-y border border-line bg-code-surface p-(--space-2) font-mono text-sm"
      />
      <AppButton type="submit" class="justify-self-end rounded-none">关闭</AppButton>
    </form>
  </dialog>
</template>
