import { generateAiSummary } from '../../../utils/aiSummaryGeneration'
import { readAiSummarySettings } from '../../../utils/aiSummarySettings'

export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'no-store')
  const input = await readBody<{ title?: unknown, markdown?: unknown } | null>(event)
  const markdown = typeof input?.markdown === 'string' ? input.markdown : ''
  const title = typeof input?.title === 'string' ? input.title.trim() : ''
  if (!markdown.trim()) {
    throw createError({ statusCode: 400, data: { message: '请先填写文章正文。' } })
  }
  if (markdown.length > 100_000) {
    throw createError({ statusCode: 400, data: { message: '正文超过 10 万字符，无法生成摘要。' } })
  }

  const { settings, apiKey } = await readAiSummarySettings(event)
  if (!apiKey) {
    throw createError({ statusCode: 503, data: { message: '请在「AI 总结」设置中配置 API Key。' } })
  }

  try {
    const result = await generateAiSummary({ markdown, title, config: settings, apiKey, purpose: 'description' })
    return { description: result.paragraphs.join(' ').replace(/\s+/g, ' ') }
  } catch {
    throw createError({ statusCode: 502, data: { message: 'AI 摘要生成失败，请检查接口、模型和 API Key 设置。' } })
  }
})
