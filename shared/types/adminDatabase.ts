export const adminDatabaseModes = ['postgres', 'postgres-fallback', 'sqlite'] as const
export type AdminDatabaseMode = typeof adminDatabaseModes[number]

export type AdminDatabaseStatus = {
  mode: AdminDatabaseMode
  active: 'postgres' | 'sqlite'
  fallbackSince: string | null
  sqlitePath: string
}
