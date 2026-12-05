import { saveAiSummarySettings } from '../../../utils/aiSummarySettings'

export default defineEventHandler(async (event) => {
  requireAdminCsrf(event)
  setHeader(event, 'cache-control', 'no-store')

  const settings = await saveAiSummarySettings(event, await readBody(event))

  await writeAdminLog({
    action: 'ai-summary.settings.update',
    targetType: 'settings',
    targetId: 'ai-summary',
    message: '更新 AI 总结设置',
    payload: { enabled: settings.enabled, apiKeySource: settings.apiKeySource }
  }).catch(() => {})

  return settings
})
