import type { AiSummarySettings, ArticleSummary } from '~~/shared/types/aiSummary'

type ChatCompletionResponse = { choices?: { message?: { content?: string } }[] }
type GeneratedSummary = Pick<ArticleSummary, 'paragraphs' | 'sections'>

const textEntries = (value: unknown): string[] => (
  Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string').map(entry => entry.trim()).filter(Boolean)
    : []
)

const parseSummary = (content: string): GeneratedSummary => {
  const json = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '')
  const parsed = JSON.parse(json) as Partial<GeneratedSummary> | null
  const paragraphs = textEntries(parsed?.paragraphs)
  if (!paragraphs.length) throw new Error('Invalid AI summary JSON')

  return { paragraphs, sections: textEntries(parsed?.sections).slice(0, 5) }
}

const summaryPrompt = [
  '用完整句子写成自然段。短文用一段，内容较多时按主题分段，段落之间自然衔接。',
  '总结正文只写连贯的纯文本，不使用小标题、条目编号、项目符号或 Markdown。',
  '输出严格 JSON，不要代码块。格式：{"paragraphs":["第一个完整段落","另一个完整段落"],"sections":["文章章节"]}。',
  '正文篇幅根据文章调整，整体以 320 个中文字符以内为宜。sections 最多 5 个。'
].join('\n')

const descriptionPrompt = [
  '为文章列表和搜索结果写一段中文摘要，直接概括文章的主题和主要内容。',
  '写成一段约 60 至 140 个中文字符的完整文字，最多 180 字。使用纯文本，不加小标题、编号、项目符号或 Markdown。',
  '输出严格 JSON，格式：{"paragraphs":["完整的一段摘要"],"sections":[]}。'
].join('\n')

export const generateAiSummary = async ({
  markdown, title, description = '', sections = [], config, apiKey, purpose = 'summary'
}: {
  markdown: string
  title: string
  description?: string
  sections?: string[]
  config: AiSummarySettings
  apiKey: string
  purpose?: 'summary' | 'description'
}) => {
  const isOpenAi = new URL(config.endpoint).hostname === 'api.openai.com'
  const isGpt55 = /^gpt-5\.5(?:-\d{4}-\d{2}-\d{2})?$/.test(config.model)
  const response = await $fetch<ChatCompletionResponse>(config.endpoint, {
    method: 'POST',
    redirect: 'error',
    retry: 0,
    timeout: 30_000,
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: {
      model: config.model,
      temperature: config.temperature ?? undefined,
      ...(isOpenAi ? { max_completion_tokens: config.maxTokens } : { max_tokens: config.maxTokens }),
      ...(isOpenAi && isGpt55 ? { reasoning_effort: 'none' } : {}),
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: [
            '你是一个中文博客文章摘要助手。',
            '只根据用户提供的 Markdown 内容总结，不添加文章没有出现的信息。',
            purpose === 'description' ? descriptionPrompt : summaryPrompt
          ].join('\n')
        },
        {
          role: 'user',
          content: JSON.stringify({ title, description, detectedSections: sections, markdown })
        }
      ]
    }
  })
  const content = response.choices?.[0]?.message?.content
  if (!content) throw new Error('AI response is empty')

  return parseSummary(content)
}
