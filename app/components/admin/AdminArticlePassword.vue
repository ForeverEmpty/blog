<script setup lang="ts">
import { maxArticlePasswordLength } from '~~/shared/utils/articlePassword'

defineProps<{ configured?: boolean, disabled?: boolean }>()
const password = defineModel<string>({ required: true })
const remove = defineModel<boolean>('remove', { default: false })
const id = useId()
</script>

<template>
  <div class="grid max-w-140 gap-2 text-sm text-muted">
    <div class="flex flex-wrap items-center justify-between gap-2 font-bold">
      <label :for="id">阅读密码（可选）</label>
      <label v-if="configured" class="inline-flex items-center gap-2">
        <input v-model="remove" type="checkbox" :disabled="disabled" class="accent-ink" @change="password = ''">
        移除密码并保持上锁
      </label>
    </div>
    <input
      :id="id"
      v-model="password"
      class="min-h-11 min-w-0 border border-line bg-paper px-(--space-2) text-base text-ink outline-none focus:border-ink disabled:opacity-50"
      type="password"
      autocomplete="new-password"
      :maxlength="maxArticlePasswordLength"
      :disabled="disabled || remove"
      :placeholder="configured && !remove ? '留空保留原密码，输入新密码可更换' : '留空禁止访问'"
      :aria-describedby="`${id}-help`"
    >
    <p :id="`${id}-help`" class="m-0 leading-relaxed">
      {{ password && !password.trim() ? '密码不能只包含空格。' : '上锁后，访客需凭密码阅读。未设置密码时，所有访客均无法查看正文。' }}
    </p>
  </div>
</template>
