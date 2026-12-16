import { randomUUID } from 'node:crypto'

import { inAdminDatabaseTransaction } from './adminDatabaseConnection'
import { withAdminDatabase } from './adminDatabaseRouter'
import { resolveArticleWorkflowStatus } from './adminStorage'
import type { AdminArticle } from './adminStorage'

export type AdminLogEntry = {
  id: string
  action: string
  targetType: string
  targetId: string
  message: string
  payload: Record<string, unknown> | null
  createdAt: string
}

export type AdminArticleVersion = AdminArticle & {
  versionId: string
  action: string
  createdAt: string
}

export type AdminArticleAutosave = Omit<AdminArticle, 'id' | 'path'> & {
  updatedAt: string
}

type VersionRow = {
  id: string
  slug: string
  title: string
  description: string
  cover_url: string | null
  date: string
  scheduled_at: string | null
  author: string
  author_url: string | null
  category: string
  workflow_status: string | null
  published: boolean | number
  locked: boolean | number
  pinned: boolean | number
  ai_summary_disabled: boolean | number | null
  views: number
  tags: string[] | string
  markdown: string
  action: string
  created_at: Date | string
}

type AutosaveRow = Omit<VersionRow, 'id' | 'action' | 'created_at'> & {
  updated_at: Date | string
}

type LogRow = {
  id: string
  action: string
  target_type: string
  target_id: string
  message: string
  payload: Record<string, unknown> | string | null
  created_at: Date | string
}

const toIso = (value: Date | string) => (
  value instanceof Date ? value.toISOString() : new Date(value).toISOString()
)

const parseTags = (value: string[] | string) => {
  if (Array.isArray(value)) {
    return value.map(String)
  }

  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    return []
  }
}

const toArticleBase = (row: VersionRow | AutosaveRow): AdminArticle => {
  const workflowStatus = resolveArticleWorkflowStatus(row.workflow_status, Boolean(row.published), row.scheduled_at)

  return {
    id: row.slug,
    slug: row.slug,
    path: `/blog/${row.slug}`,
    title: row.title,
    description: row.description,
    coverUrl: row.cover_url ?? undefined,
    date: row.date,
    scheduledAt: row.scheduled_at || undefined,
    author: row.author,
    authorUrl: row.author_url || undefined,
    category: row.category,
    workflowStatus,
    published: workflowStatus === 'published',
    locked: Boolean(row.locked),
    pinned: Boolean(row.pinned),
    aiSummaryDisabled: row.ai_summary_disabled == null ? undefined : Boolean(row.ai_summary_disabled),
    views: Math.max(0, Number(row.views) || 0),
    tags: parseTags(row.tags),
    markdown: row.markdown
  }
}

const toVersion = (row: VersionRow): AdminArticleVersion => ({
  ...toArticleBase(row),
  versionId: row.id,
  action: row.action,
  createdAt: toIso(row.created_at)
})

const toAutosave = (row: AutosaveRow): AdminArticleAutosave => {
  const workflowStatus = resolveArticleWorkflowStatus(row.workflow_status, Boolean(row.published), row.scheduled_at)

  return {
    slug: row.slug,
    title: row.title,
    description: row.description,
    coverUrl: row.cover_url ?? undefined,
    date: row.date,
    scheduledAt: row.scheduled_at || undefined,
    author: row.author,
    authorUrl: row.author_url || undefined,
    category: row.category,
    workflowStatus,
    published: workflowStatus === 'published',
    locked: Boolean(row.locked),
    pinned: Boolean(row.pinned),
    aiSummaryDisabled: row.ai_summary_disabled == null ? undefined : Boolean(row.ai_summary_disabled),
    views: Math.max(0, Number(row.views) || 0),
    tags: parseTags(row.tags),
    markdown: row.markdown,
    updatedAt: toIso(row.updated_at)
  }
}

const toLog = (row: LogRow): AdminLogEntry => {
  let payload: Record<string, unknown> | null = null

  if (typeof row.payload === 'string') {
    try {
      const parsed = JSON.parse(row.payload)
      payload = typeof parsed === 'object' && parsed !== null ? parsed as Record<string, unknown> : null
    } catch {
      payload = null
    }
  } else if (row.payload && typeof row.payload === 'object') {
    payload = row.payload
  }

  return {
    id: row.id,
    action: row.action,
    targetType: row.target_type,
    targetId: row.target_id,
    message: row.message,
    payload,
    createdAt: toIso(row.created_at)
  }
}

export const writeAdminLog = async (input: {
  action: string
  targetType: string
  targetId: string
  message: string
  payload?: Record<string, unknown>
}) => {

  const id = randomUUID()
  const result = await withAdminDatabase((client) => client.query<LogRow>(
    `INSERT INTO admin_logs (id, action, target_type, target_id, message, payload)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [
      id,
      input.action,
      input.targetType,
      input.targetId,
      input.message,
      JSON.stringify(input.payload || null)
    ]
  ))

  const row = result.rows[0]

  if (!row) {
    throw new Error('Admin log insert did not return a row')
  }

  return toLog(row)
}

export const readAdminLogs = async (limit = 120) => {
  const result = await withAdminDatabase((client) => client.query<LogRow>(
    'SELECT * FROM admin_logs ORDER BY created_at DESC LIMIT $1',
    [Math.max(1, Math.min(500, limit))]
  ))

  return result.rows.map(toLog)
}

export const createArticleVersion = async (article: AdminArticle, action: string) => {

  const id = randomUUID()
  const result = await withAdminDatabase((client) => client.query<VersionRow>(
    `INSERT INTO article_versions (
       id, slug, title, description, date, scheduled_at, author, author_url, category,
       workflow_status, published, locked, pinned, views, tags, markdown, action, cover_url, ai_summary_disabled
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
     RETURNING *`,
    [
      id,
      article.slug,
      article.title,
      article.description,
      article.date,
      article.scheduledAt || null,
      article.author,
      article.authorUrl || null,
      article.category,
      article.workflowStatus,
      article.published,
      article.locked,
      article.pinned,
      article.views,
      JSON.stringify(article.tags),
      article.markdown,
      action,
      article.coverUrl ?? '',
      article.aiSummaryDisabled ?? null
    ]
  ))

  const row = result.rows[0]

  if (!row) {
    throw new Error('Article version insert did not return a row')
  }

  return toVersion(row)
}

export const readArticleVersions = async (slug?: string, limit = 80) => {
  const safeLimit = Math.max(1, Math.min(300, limit))
  const result = await withAdminDatabase((client) => (
    slug
      ? client.query<VersionRow>(
        'SELECT * FROM article_versions WHERE slug = $1 ORDER BY created_at DESC LIMIT $2',
        [slug, safeLimit]
      )
      : client.query<VersionRow>(
        'SELECT * FROM article_versions ORDER BY created_at DESC LIMIT $1',
        [safeLimit]
      )
  ))

  return result.rows.map(toVersion)
}

export const readArticleVersion = async (id: string) => {
  const result = await withAdminDatabase((client) => client.query<VersionRow>(
    'SELECT * FROM article_versions WHERE id = $1',
    [id]
  ))

  return result.rows[0] ? toVersion(result.rows[0]) : null
}

export const saveArticleAutosave = async (article: AdminArticle) => {
  const result = await withAdminDatabase((client) => client.query<AutosaveRow>(
    `INSERT INTO article_autosaves (
       slug, title, description, date, scheduled_at, author, author_url, category,
       workflow_status, published, locked, pinned, views, tags, markdown, cover_url, ai_summary_disabled
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
     ON CONFLICT (slug) DO UPDATE SET
       title = EXCLUDED.title,
       description = EXCLUDED.description,
       cover_url = EXCLUDED.cover_url,
       date = EXCLUDED.date,
       scheduled_at = EXCLUDED.scheduled_at,
       author = EXCLUDED.author,
       author_url = EXCLUDED.author_url,
       category = EXCLUDED.category,
       workflow_status = EXCLUDED.workflow_status,
       published = EXCLUDED.published,
       locked = EXCLUDED.locked,
       pinned = EXCLUDED.pinned,
       ai_summary_disabled = EXCLUDED.ai_summary_disabled,
       views = EXCLUDED.views,
       tags = EXCLUDED.tags,
       markdown = EXCLUDED.markdown,
       updated_at = EXCLUDED.updated_at
     RETURNING *`,
    [
      article.slug,
      article.title,
      article.description,
      article.date,
      article.scheduledAt || null,
      article.author,
      article.authorUrl || null,
      article.category,
      article.workflowStatus,
      article.published,
      article.locked,
      article.pinned,
      article.views,
      JSON.stringify(article.tags),
      article.markdown,
      article.coverUrl ?? '',
      article.aiSummaryDisabled ?? null
    ]
  ))

  const row = result.rows[0]

  if (!row) {
    throw new Error('Article autosave upsert did not return a row')
  }

  return toAutosave(row)
}

export const readArticleAutosaves = async () => {
  const result = await withAdminDatabase((client) => client.query<AutosaveRow>(
    'SELECT * FROM article_autosaves ORDER BY updated_at DESC'
  ))

  return result.rows.map(toAutosave)
}

export const deleteArticleAutosave = (slug: string) => withAdminDatabase(client => inAdminDatabaseTransaction(client, async () => {
  await client.query('DELETE FROM article_autosaves WHERE slug = $1', [slug])
  await client.query(
    `INSERT INTO admin_autosave_deletions (slug, deleted_at) VALUES ($1, $2)
     ON CONFLICT (slug) DO UPDATE SET deleted_at = EXCLUDED.deleted_at`,
    [slug, new Date().toISOString()]
  )
}))
