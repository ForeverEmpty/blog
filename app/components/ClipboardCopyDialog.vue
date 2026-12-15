<script setup lang="ts">
defineProps<{ text: string }>()
defineEmits<{ close: [] }>()

const titleId = useId()
const instructionsId = useId()
const field = ref<HTMLTextAreaElement | null>(null)
</script>

<template>
  <AppDialog
    open
    :aria-labelledby="titleId"
    @opened="field?.select()"
    @close="$emit('close')"
  >
    <form method="dialog" class="dialog-panel grid w-full max-w-150 gap-(--space-2) border border-line bg-paper p-(--space-3) text-ink">
      <h2 :id="titleId" class="m-0 text-xl font-bold">手动复制</h2>
      <p :id="instructionsId" class="m-0 text-sm text-muted">使用系统的复制快捷键或菜单复制已选中的文本。</p>
      <textarea
        ref="field"
        data-dialog-autofocus
        :value="text"
        :aria-describedby="instructionsId"
        aria-label="待复制文本"
        readonly
        rows="8"
        class="max-h-[55vh] w-full resize-y border border-line bg-code-surface p-(--space-2) font-mono text-sm"
      />
      <AppButton type="submit" class="justify-self-end rounded-none">关闭</AppButton>
    </form>
  </AppDialog>
</template>
