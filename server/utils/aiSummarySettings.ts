import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import type { H3Event } from 'h3'
import type { AdminAiSummarySettings, AdminAiSummarySettingsUpdate, AiSummarySettings } from '~~/shared/types/aiSummary'

const settingsPath = () => resolve(process.cwd(), '.data', 'ai-summary-settings.json')
let pendingWrite = Promise.resolve()

const parseEndpoint = (value: string) => {
  if (!URL.canParse(value)) {
    return undefined
  }

  const url = new URL(value)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.hash) {
    return undefined
  }

  return url
}

const invalidSettings = (message: string) => createError({ statusCode: 400, data: { message } })

const validateSettings = (input: unknown): AdminAiSummarySettingsUpdate => {
  if (!input || typeof input !== 'object') {
    throw invalidSettings('请提供 AI 总结设置。')
  }

  const { enabled, endpoint, model, temperature, maxTokens, apiKey } = input as Record<string, unknown>
  const url = typeof endpoint === 'string' ? parseEndpoint(endpoint.trim()) : undefined

  if (typeof enabled !== 'boolean' || !url || typeof model !== 'string' || !model.trim()) {
    throw invalidSettings('请检查开关状态，并填写有效的 HTTP(S) 接口地址和模型名称。')
  }

  if (temperature !== null && (typeof temperature !== 'number' || !Number.isFinite(temperature) || temperature < 0 || temperature > 2)) {
    throw invalidSettings('Temperature 须在 0 到 2 之间，也可以留空。')
  }

  if (typeof maxTokens !== 'number' || !Number.isSafeInteger(maxTokens) || maxTokens < 1) {
    throw invalidSettings('最大输出 Token 须为正整数。')
  }

  if (apiKey != null && (typeof apiKey !== 'string' || !/^[!-~]*$/.test(apiKey.trim()))) {
    throw invalidSettings('API Key 格式无效。')
  }

  return {
    enabled,
    endpoint: url.href,
    model: model.trim(),
    temperature,
    maxTokens,
    apiKey: typeof apiKey === 'string' ? apiKey.trim() || undefined : apiKey
  }
}

const readSavedSettings = async (): Promise<AdminAiSummarySettingsUpdate | null> => {
  try {
    return validateSettings(JSON.parse(await readFile(settingsPath(), 'utf8')))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null
    }

    throw createError({ statusCode: 500, statusMessage: 'Could not read AI summary settings' })
  }
}

export const isAiSummaryEnabled = async () => (
  (await readSavedSettings())?.enabled ?? useAppConfig().aiSummary.enabled
)

const resolveAiSummarySettings = (event: H3Event, saved: AdminAiSummarySettingsUpdate | null) => {
  const runtime = useRuntimeConfig(event)
  const app = useAppConfig().aiSummary
  const defaultEndpoint = String(runtime.aiSummaryEndpoint ?? '').trim() || app.endpoint
  const defaultUrl = parseEndpoint(defaultEndpoint)
  const defaults: AiSummarySettings = { ...app, endpoint: defaultUrl?.href ?? defaultEndpoint }
  const { apiKey: savedKey, ...settings } = saved ?? { ...defaults, apiKey: undefined }
  const environmentKey = defaultUrl && defaultUrl.origin === parseEndpoint(settings.endpoint)?.origin
    ? String(runtime.aiSummaryApiKey ?? '').trim()
    : ''
  const apiKeySource: AdminAiSummarySettings['apiKeySource'] = savedKey ? 'admin' : environmentKey ? 'environment' : 'missing'

  return { settings, apiKey: savedKey || environmentKey, apiKeySource }
}

export const readAiSummarySettings = async (event: H3Event) => (
  resolveAiSummarySettings(event, await readSavedSettings())
)

export const saveAiSummarySettings = (event: H3Event, input: unknown) => {
  const { apiKey, ...settings } = validateSettings(input)
  const write = pendingWrite.then(async () => {
    const existing = await readSavedSettings()

    if (apiKey === undefined && existing?.apiKey && new URL(existing.endpoint).origin !== new URL(settings.endpoint).origin) {
      throw invalidSettings('接口来源已变更，请填写新的 API Key，或勾选移除已保存的密钥。')
    }

    const path = settingsPath()
    const tempPath = `${path}.${randomUUID()}.tmp`
    const next = { ...settings, apiKey: apiKey === undefined ? existing?.apiKey : apiKey }
    await mkdir(dirname(path), { recursive: true })

    try {
      await writeFile(tempPath, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600, flag: 'wx' })
      await rename(tempPath, path)
    } finally {
      await unlink(tempPath).catch(() => {})
    }

    const { apiKeySource } = resolveAiSummarySettings(event, next)
    return { ...settings, apiKeySource }
  })
  pendingWrite = write.then(() => {}, () => {})
  return write
}
