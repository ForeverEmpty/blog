export type ArticleListEntry = {
  path: string
  title: string
  description: string
  coverUrl?: string
  date: string
  category?: string
  locked?: boolean
  pinned?: boolean
  tags?: string[]
  markdown?: string
  contentText?: string
  body?: unknown
}
