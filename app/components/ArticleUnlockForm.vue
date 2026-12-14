<script setup lang="ts">
import { maxArticlePasswordLength } from '~~/shared/utils/articlePassword'

const props = defineProps<{ slug: string }>()
const emit = defineEmits<{ unlocked: [] }>()
const password = ref('')
const pending = ref(false)
const errorMessage = ref('')
const controller = new AbortController()
onBeforeUnmount(() => controller.abort())

const unlock = async () => {
  if (pending.value || !password.value.trim()) return
  pending.value = true
  errorMessage.value = ''
  try {
    await $fetch(`/api/blog/${encodeURIComponent(props.slug)}/unlock`, {
      method: 'POST',
      body: { password: password.value },
      signal: controller.signal
    })
    password.value = ''
    if (!controller.signal.aborted) emit('unlocked')
  } catch (error) {
    const response = error as { data?: { data?: { message?: string } } }
    errorMessage.value = response.data?.data?.message || '暂时无法解锁，请稍后重试。'
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <form class="grid max-w-150 gap-(--space-2) border border-line bg-code-surface p-(--space-3) text-ink max-[520px]:p-(--space-2)" @submit.prevent="unlock">
    <label for="article-password" class="flex items-center gap-2 font-bold">
      <Icon name="lucide:lock" mode="svg" class="h-5 w-5" aria-hidden="true" />
      阅读密码
    </label>
    <div class="grid grid-cols-[minmax(0,1fr)_auto] gap-2 max-[440px]:grid-cols-1">
      <input
        id="article-password"
        v-model="password"
        class="min-h-11 min-w-0 border border-line bg-paper px-(--space-2) outline-none focus:border-ink"
        type="password"
        autocomplete="current-password"
        placeholder="请输入文章密码"
        :maxlength="maxArticlePasswordLength"
        :disabled="pending"
        :aria-invalid="Boolean(errorMessage)"
        :aria-describedby="errorMessage ? 'unlock-error' : undefined"
        required
        @input="errorMessage = ''"
      >
      <AppButton type="submit" variant="solid" class="rounded-none" :loading="pending" :disabled="!password.trim()">解锁阅读</AppButton>
    </div>
    <p v-if="errorMessage" id="unlock-error" role="alert" class="m-0 text-sm text-muted">{{ errorMessage }}</p>
  </form>
</template>
