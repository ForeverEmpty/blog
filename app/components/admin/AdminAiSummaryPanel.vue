<script setup lang="ts">
import type { AdminAiSummarySettings, AdminAiSummarySettingsUpdate } from '~~/shared/types/aiSummary'

const props = defineProps<{
  loadSettings: () => Promise<AdminAiSummarySettings>
  saveSettings: (settings: AdminAiSummarySettingsUpdate) => Promise<AdminAiSummarySettings>
}>()

const settings = ref<AdminAiSummarySettings>()
const apiKey = ref('')
const removeSavedKey = ref(false)
const temperature = ref<number | ''>('')
const maxTokens = ref<number | ''>('')
const loading = ref(true)
const saving = ref(false)
const errorMessage = ref('')
const saveMessage = ref('')

const fieldClass = 'min-h-12 w-full rounded-token border border-line bg-paper px-(--space-2) text-base font-normal text-ink outline-none focus-visible:border-ink disabled:opacity-60'
const keyStatus = {
  admin: '当前使用后台保存的密钥。',
  environment: '当前使用环境变量中的密钥。',
  missing: '当前接口尚未配置密钥。'
}

const applySettings = (value: AdminAiSummarySettings) => {
  settings.value = value
  temperature.value = value.temperature ?? ''
  maxTokens.value = value.maxTokens
  apiKey.value = ''
  removeSavedKey.value = false
}

const load = async () => {
  loading.value = true
  errorMessage.value = ''

  try {
    applySettings(await props.loadSettings())
  } catch {
    errorMessage.value = '读取 AI 总结设置失败，请重试。'
  } finally {
    loading.value = false
  }
}

const save = async () => {
  if (!settings.value || saving.value || typeof maxTokens.value !== 'number') {
    return
  }

  saving.value = true
  errorMessage.value = ''
  saveMessage.value = ''

  const { enabled, endpoint, model } = settings.value

  try {
    applySettings(await props.saveSettings({
      enabled,
      endpoint,
      model,
      temperature: temperature.value === '' ? null : temperature.value,
      maxTokens: maxTokens.value,
      apiKey: removeSavedKey.value ? null : apiKey.value.trim() || undefined
    }))
    saveMessage.value = 'AI 总结设置已保存。'
  } catch (error) {
    const detail = (error as { data?: { data?: { message?: string } } } | null)?.data?.data?.message
    errorMessage.value = detail || '保存 AI 总结设置失败，请重试。'
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>

<template>
  <section class="grid max-w-190 gap-(--space-3)" aria-labelledby="admin-ai-summary-title">
    <header class="grid gap-1 border-b border-line pb-(--space-2)">
      <h2 id="admin-ai-summary-title" class="m-0 font-display text-[clamp(32px,5vw,52px)] font-normal leading-none text-ink">
        AI 总结
      </h2>
      <p class="m-0 text-sm leading-[1.6] text-muted">
        控制公开文章页的 AI 总结。以下 Chat Completions 配置也供后台文章编辑器手动生成摘要。
      </p>
    </header>

    <p v-if="loading" class="m-0 text-sm text-muted" role="status">正在读取设置…</p>

    <form v-else-if="settings" class="grid gap-(--space-2)" @submit.prevent="save">
      <fieldset :disabled="saving" class="m-0 grid min-w-0 gap-(--space-2) border-0 p-0">
        <label class="flex min-h-12 cursor-pointer items-center gap-3 border border-line bg-code-surface px-(--space-2) text-sm font-bold text-ink">
          <input v-model="settings.enabled" type="checkbox" role="switch" class="h-4 w-4 accent-[var(--ink)]">
          启用文章 AI 总结
        </label>

        <label class="grid gap-2 text-sm font-bold text-muted">
          接口地址
          <input v-model.trim="settings.endpoint" :class="fieldClass" type="url" required spellcheck="false" placeholder="https://api.openai.com/v1/chat/completions">
        </label>

        <div class="grid gap-2 text-sm text-muted">
          <label class="grid gap-2 font-bold">
            API Key
            <input
              v-model="apiKey"
              :class="fieldClass"
              :disabled="removeSavedKey"
              type="password"
              autocomplete="new-password"
              aria-describedby="ai-summary-key-status"
              placeholder="留空保留当前密钥"
            >
          </label>
          <p id="ai-summary-key-status" class="m-0">{{ keyStatus[settings.apiKeySource] }}</p>
          <label v-if="settings.apiKeySource === 'admin'" class="flex min-h-9 w-fit cursor-pointer items-center gap-2">
            <input v-model="removeSavedKey" type="checkbox" class="h-4 w-4 accent-[var(--ink)]">
            移除已保存的密钥，改用环境变量
          </label>
        </div>

        <div class="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-(--space-2) max-[640px]:grid-cols-1">
          <label class="grid gap-2 text-sm font-bold text-muted">
            模型名称
            <input v-model.trim="settings.model" :class="fieldClass" required spellcheck="false">
          </label>
          <label class="grid gap-2 text-sm font-bold text-muted">
            Temperature
            <input v-model.number="temperature" :class="fieldClass" type="number" min="0" max="2" step="any" placeholder="接口默认">
          </label>
          <label class="grid gap-2 text-sm font-bold text-muted">
            最大输出 Token
            <input v-model.number="maxTokens" :class="fieldClass" type="number" min="1" step="1" required>
          </label>
        </div>
      </fieldset>

      <div class="flex flex-wrap items-center gap-(--space-2) border-t border-line pt-(--space-2)">
        <AppButton type="submit" variant="solid" :loading="saving">保存设置</AppButton>
        <p v-if="saveMessage" class="m-0 text-sm font-bold text-callout-success-text" role="status">{{ saveMessage }}</p>
      </div>
    </form>

    <div v-if="errorMessage" class="grid gap-2">
      <p class="m-0 text-sm font-bold text-callout-danger-text" role="alert">{{ errorMessage }}</p>
      <AppButton v-if="!settings" class="w-fit" @click="load">重新读取</AppButton>
    </div>
  </section>
</template>
