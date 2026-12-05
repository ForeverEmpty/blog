export type ArticleListEntry = {
  path: string
  title: string
  description: string
  date: string
  category?: string
  locked?: boolean
  pinned?: boolean
  tags?: string[]
  markdown?: string
  contentText?: string
  body?: unknown
}
