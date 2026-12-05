export type ProjectListEntry = {
  id?: string
  name: string
  description: string
  status: string
  category: string
  sourceUrl: string
  launchUrl: string
  tags: string[]
  featured?: boolean
  hidden?: boolean
  order?: number
  coverUrl?: string
  updatedAt?: string
}
