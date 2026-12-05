export type AiSummarySettings = {
  enabled: boolean
  endpoint: string
  model: string
  temperature: number | null
  maxTokens: number
}

export type ArticleSummary = {
  paragraphs: string[]
  sections: string[]
  cached: boolean
  generatedAt: string
}

export type AdminAiSummarySettings = AiSummarySettings & {
  apiKeySource: 'admin' | 'environment' | 'missing'
}

export type AdminAiSummarySettingsUpdate = AiSummarySettings & {
  apiKey?: string | null
}
