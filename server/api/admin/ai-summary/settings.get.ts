import { readAiSummarySettings } from '../../../utils/aiSummarySettings'

export default defineEventHandler(async (event) => {
  requireAdminAuth(event)
  setHeader(event, 'cache-control', 'no-store')

  const { settings, apiKeySource } = await readAiSummarySettings(event)
  return { ...settings, apiKeySource }
})
