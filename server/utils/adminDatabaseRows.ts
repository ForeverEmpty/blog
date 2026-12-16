const quoteIdentifier = (value: string) => `"${value.replaceAll('"', '""')}"`
const jsonColumns = new Set(['payload', 'tags'])
const booleanColumns = new Set(['published', 'locked', 'pinned', 'ai_summary_disabled'])

export const adminLogColumns = new Set(['id', 'action', 'target_type', 'target_id', 'message', 'payload', 'created_at'])
export const articleVersionColumns = new Set([
  'id',
  'slug',
  'title',
  'description',
  'cover_url',
  'date',
  'scheduled_at',
  'author',
  'author_url',
  'category',
  'workflow_status',
  'published',
  'locked',
  'pinned',
  'ai_summary_disabled',
  'views',
  'tags',
  'markdown',
  'action',
  'created_at'
])
export const articleAutosaveColumns = new Set([
  'slug',
  'title',
  'description',
  'cover_url',
  'date',
  'scheduled_at',
  'author',
  'author_url',
  'category',
  'workflow_status',
  'published',
  'locked',
  'pinned',
  'ai_summary_disabled',
  'views',
  'tags',
  'markdown',
  'updated_at'
])

export const upsertDatabaseRows = async (
  client: { query(sql: string, values?: unknown[]): Promise<unknown> },
  tableName: string,
  rows: Record<string, unknown>[],
  allowedColumns: Set<string>,
  conflictColumns: string[],
  options: { preserveExisting?: boolean, timestampColumn?: 'updated_at' | 'deleted_at' } = {}
) => {
  for (const row of rows) {
    const columns = Object.keys(row).filter((column) => allowedColumns.has(column) && row[column] !== undefined)

    if (columns.length === 0 || !conflictColumns.every((column) => columns.includes(column))) {
      continue
    }

    const values = columns.map((column) => {
      const value = row[column]
      if (jsonColumns.has(column) && typeof value === 'object' && value !== null) return JSON.stringify(value)
      if (booleanColumns.has(column) && typeof value === 'number') return value !== 0
      return value
    })
    const placeholders = columns.map((_, index) => `$${index + 1}`)
    const updateColumns = columns.filter((column) => !conflictColumns.includes(column))
    const updateClause = updateColumns.length > 0 && !options.preserveExisting
      ? `DO UPDATE SET ${updateColumns.map((column) => `${quoteIdentifier(column)} = EXCLUDED.${quoteIdentifier(column)}`).join(', ')}`
      : 'DO NOTHING'

    await client.query(
      `INSERT INTO ${tableName} (${columns.map(quoteIdentifier).join(', ')})
       VALUES (${placeholders.join(', ')})
       ON CONFLICT (${conflictColumns.map(quoteIdentifier).join(', ')}) ${updateClause}${options.timestampColumn ? ` WHERE EXCLUDED.${options.timestampColumn} > ${tableName}.${options.timestampColumn}` : ''}`,
      values
    )
  }
}
