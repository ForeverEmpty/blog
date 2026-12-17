<script setup lang="ts">
defineProps<{
  label: string
  placeholder?: string
  error?: string
  inputmode?: 'text' | 'url'
  maxlength?: number
}>()

const url = defineModel<string>({ required: true })
const inputId = useId()
const pickerOpen = ref(false)
const closePicker = () => { pickerOpen.value = false }
const pickImage = (value: string) => {
  url.value = value
  closePicker()
}

onDeactivated(closePicker)
</script>

<template>
  <div class="grid min-w-0 gap-2 text-sm font-bold text-muted">
    <label :for="inputId">{{ label }}</label>
    <div class="flex flex-wrap items-center gap-2">
      <input
        :id="inputId"
        v-model="url"
        :inputmode="inputmode"
        :maxlength="maxlength"
        :placeholder="placeholder"
        :aria-invalid="Boolean(error)"
        :aria-describedby="error ? `${inputId}-error` : undefined"
        autocomplete="off"
        spellcheck="false"
        class="h-12 min-w-0 flex-[1_1_14rem] border border-line bg-paper px-(--space-2) text-base text-ink outline-none focus:border-ink"
      >
      <AppButton size="lg" class="rounded-none" aria-haspopup="dialog" @click="pickerOpen = true">
        <Icon name="lucide:images" mode="svg" class="size-4" aria-hidden="true" />
        从媒体库选择
      </AppButton>
    </div>
    <p v-if="error" :id="`${inputId}-error`" class="m-0 text-sm font-normal text-muted">{{ error }}</p>
    <LazyAdminMediaImagePicker v-if="pickerOpen" :current="url" @select="pickImage" @close="closePicker" />
  </div>
</template>
