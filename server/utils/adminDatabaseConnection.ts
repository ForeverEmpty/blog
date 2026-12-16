import { mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import type { DatabaseSync, SQLInputValue } from 'node:sqlite'
import pg from 'pg'

export type AdminDatabaseClient = {
  query<T extends Record<string, unknown> = Record<string, unknown>>(
    sql: string, values?: unknown[]
  ): Promise<{ rows: T[] }>
}

const schema = (sqlite: boolean) => {
  const timestampType = sqlite ? 'TEXT' : 'TIMESTAMPTZ'
  const now = sqlite ? "(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))" : 'NOW()'
  const jsonType = sqlite ? 'TEXT' : 'JSONB'

  return `
  CREATE TABLE IF NOT EXISTS admin_logs (
    id TEXT PRIMARY KEY,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    message TEXT NOT NULL,
    payload ${jsonType},
    created_at ${timestampType} NOT NULL DEFAULT ${now}
  );

  CREATE TABLE IF NOT EXISTS article_versions (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    cover_url TEXT,
    date TEXT NOT NULL,
    scheduled_at TEXT,
    author TEXT NOT NULL,
    author_url TEXT,
    category TEXT NOT NULL,
    workflow_status TEXT NOT NULL DEFAULT 'draft',
    published BOOLEAN NOT NULL,
    locked BOOLEAN NOT NULL,
    pinned BOOLEAN NOT NULL,
    ai_summary_disabled BOOLEAN,
    views INTEGER NOT NULL DEFAULT 0,
    tags ${jsonType} NOT NULL DEFAULT '[]',
    markdown TEXT NOT NULL,
    action TEXT NOT NULL,
    created_at ${timestampType} NOT NULL DEFAULT ${now}
  );

  CREATE INDEX IF NOT EXISTS article_versions_slug_created_at
    ON article_versions (slug, created_at DESC);

  CREATE TABLE IF NOT EXISTS article_autosaves (
    slug TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    cover_url TEXT,
    date TEXT NOT NULL,
    scheduled_at TEXT,
    author TEXT NOT NULL,
    author_url TEXT,
    category TEXT NOT NULL,
    workflow_status TEXT NOT NULL DEFAULT 'draft',
    published BOOLEAN NOT NULL,
    locked BOOLEAN NOT NULL,
    pinned BOOLEAN NOT NULL,
    ai_summary_disabled BOOLEAN,
    views INTEGER NOT NULL DEFAULT 0,
    tags ${jsonType} NOT NULL DEFAULT '[]',
    markdown TEXT NOT NULL,
    updated_at ${timestampType} NOT NULL DEFAULT ${now}
  );

  CREATE INDEX IF NOT EXISTS admin_logs_created_at
    ON admin_logs (created_at DESC);

  CREATE TABLE IF NOT EXISTS admin_autosave_deletions (
    slug TEXT PRIMARY KEY,
    deleted_at ${timestampType} NOT NULL
  );
  `
}

const getAdminPostgresConfig = () => ({
  connectionTimeoutMillis: 2_000,
  host: process.env.ADMIN_POSTGRES_HOST || '127.0.0.1',
  port: Number(process.env.ADMIN_POSTGRES_PORT || 5433),
  database: process.env.ADMIN_POSTGRES_DB || 'chankoblog_admin',
  user: process.env.ADMIN_POSTGRES_USER || 'chankoblog_admin',
  password: process.env.ADMIN_POSTGRES_PASSWORD || 'chanko-admin-local-password'
})

const unavailableCodes = new Set(['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EHOSTUNREACH', 'ENETUNREACH', 'ENOTFOUND', 'EAI_AGAIN', '57P01', '57P02', '57P03'])

export class AdminPostgresConnectionError extends Error {}
export class AdminPostgresUnavailable extends AdminPostgresConnectionError {}

let postgresSchemaReady = false
export const withPostgresAdminDatabase = async <T>(run: (client: AdminDatabaseClient) => Promise<T>) => {
  const client = new pg.Client(getAdminPostgresConfig())
  client.on('error', () => { /* Active queries receive connection errors through their promises. */ })

  try {
    try {
      await client.connect()
    } catch (error) {
      postgresSchemaReady = false
      const code = (error as { code?: string }).code || ''
      const message = error instanceof Error ? error.message : ''
      if (unavailableCodes.has(code) || code.startsWith('08') || /timeout|connection terminated/i.test(message)) {
        throw new AdminPostgresUnavailable('PostgreSQL connection unavailable', { cause: error })
      }
      throw new AdminPostgresConnectionError('PostgreSQL connection failed', { cause: error })
    }

    if (!postgresSchemaReady) {
      await client.query(schema(false) + `
        ALTER TABLE article_versions ADD COLUMN IF NOT EXISTS workflow_status TEXT NOT NULL DEFAULT 'draft';
        ALTER TABLE article_autosaves ADD COLUMN IF NOT EXISTS workflow_status TEXT NOT NULL DEFAULT 'draft';
        ALTER TABLE article_versions ADD COLUMN IF NOT EXISTS scheduled_at TEXT;
        ALTER TABLE article_autosaves ADD COLUMN IF NOT EXISTS scheduled_at TEXT;
        ALTER TABLE article_versions ADD COLUMN IF NOT EXISTS cover_url TEXT;
        ALTER TABLE article_autosaves ADD COLUMN IF NOT EXISTS cover_url TEXT;
        ALTER TABLE article_versions ADD COLUMN IF NOT EXISTS ai_summary_disabled BOOLEAN;
        ALTER TABLE article_autosaves ADD COLUMN IF NOT EXISTS ai_summary_disabled BOOLEAN;
      `)
      postgresSchemaReady = true
    }
    return await run(client)
  } finally {
    await client.end().catch(() => {})
  }
}

const toSqliteValue = (value: unknown): SQLInputValue => {
  if (value == null) return null
  if (typeof value === 'boolean') return Number(value)
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint') return value
  if (value instanceof Date) return value.toISOString()
  return JSON.stringify(value)
}

export const adminSqliteFile = '.data/admin.sqlite'
let sqlite: DatabaseSync | undefined

export const getSqliteAdminDatabase = async (): Promise<AdminDatabaseClient> => {
  if (!sqlite) {
    const path = resolve(process.cwd(), adminSqliteFile)
    await mkdir(dirname(path), { recursive: true })
    const { DatabaseSync } = await import('node:sqlite')
    if (!sqlite) {
      const database = new DatabaseSync(path)
      try {
        database.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;')
        database.exec('BEGIN IMMEDIATE')
        database.exec(schema(true))
        for (const table of ['article_versions', 'article_autosaves']) {
          const columns = database.prepare(`PRAGMA table_info(${table})`).all()
          if (!columns.some(column => column.name === 'cover_url')) {
            database.exec(`ALTER TABLE ${table} ADD COLUMN cover_url TEXT`)
          }
          if (!columns.some(column => column.name === 'ai_summary_disabled')) {
            database.exec(`ALTER TABLE ${table} ADD COLUMN ai_summary_disabled BOOLEAN`)
          }
        }
        database.exec('COMMIT')
        sqlite = database
      } catch (error) {
        if (database.isTransaction) database.exec('ROLLBACK')
        database.close()
        throw error
      }
    }
  }

  const db = sqlite
  return {
    async query<T extends Record<string, unknown>>(sql: string, values?: unknown[]) {
      const statement = db.prepare(sql)
      const bindings = Object.fromEntries((values || []).map((value, index) => ['$' + (index + 1), toSqliteValue(value)]))
      return { rows: statement.all(bindings) as T[] }
    }
  }
}

export const inAdminDatabaseTransaction = async <T>(client: AdminDatabaseClient, run: () => Promise<T>) => {
  await client.query('BEGIN')
  try {
    const result = await run()
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    throw error
  }
}
