<script setup lang="ts">
import { maxArticlePasswordLength } from '~~/shared/utils/articlePassword'

const props = defineProps<{ slug: string, title: string, path: string }>()
const emit = defineEmits<{ close: [] }>()
const router = useRouter()
const dialog = ref<HTMLDialogElement>()
const field = ref<HTMLInputElement>()
const password = ref('')
const pending = ref(false)
const errorMessage = ref('')
const controller = new AbortController()
onMounted(() => {
  dialog.value?.showModal()
  field.value?.focus()
})
onBeforeUnmount(() => {
  controller.abort()
  dialog.value?.close()
})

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
    if (controller.signal.aborted) return
    const failure = await router.push(props.path)
    if (failure) {
      errorMessage.value = '未能进入文章，请允许本站使用 Cookie 后重试。'
    } else {
      emit('close')
    }
  } catch (error) {
    const response = error as { data?: { data?: { message?: string } } }
    errorMessage.value = response.data?.data?.message || '暂时无法解锁，请稍后重试。'
  } finally {
    pending.value = false
    await nextTick()
    if (errorMessage.value) {
      field.value?.focus()
      field.value?.select()
    }
  }
}
</script>

<template>
  <dialog
    ref="dialog"
    class="article-unlock dialog-panel fixed inset-0 m-auto w-[min(28rem,calc(100%-2rem))] border border-line bg-paper p-0 text-ink backdrop:bg-ink/55"
    aria-labelledby="unlock-title"
    aria-describedby="unlock-article"
    aria-modal="true"
    @cancel.prevent="emit('close')"
    @click.self="emit('close')"
  >
    <form class="grid gap-(--space-2) p-(--space-3) max-[520px]:p-(--space-2)" @submit.prevent="unlock">
      <header class="grid gap-2">
        <h2 id="unlock-title" class="m-0 flex items-center gap-2 text-xl font-bold">
          <Icon name="lucide:lock" mode="svg" class="size-5" aria-hidden="true" />
          解锁文章
        </h2>
        <p id="unlock-article" class="m-0 line-clamp-3 wrap-anywhere text-sm leading-relaxed text-muted">{{ title }}</p>
      </header>
      <label for="article-password" class="text-sm font-bold">阅读密码</label>
      <input
        id="article-password"
        ref="field"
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
      <p v-if="errorMessage" id="unlock-error" role="alert" class="m-0 text-sm text-muted">{{ errorMessage }}</p>
      <div class="flex justify-end gap-2">
        <AppButton class="rounded-none" @click="emit('close')">取消</AppButton>
        <AppButton type="submit" variant="solid" class="rounded-none" :loading="pending" :disabled="!password.trim()">解锁阅读</AppButton>
      </div>
    </form>
  </dialog>
</template>

<style>
html:has(.article-unlock[open]) {
  overflow: hidden;
}
</style>
