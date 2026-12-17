import { readFile, readdir } from 'node:fs/promises'
import { extname, resolve } from 'node:path'
import { parseUrl } from '~~/shared/utils/mediaUrl'
import { writeAtomicFile } from './atomicFile'

const dataFiles = ['projects.json', 'friends.json', 'notifications.json', 'admin-notifications.json', 'comments.json']

const readOptional = (path: string) => readFile(path, 'utf8').catch((error: NodeJS.ErrnoException) => {
  if (error.code !== 'ENOENT') throw error
  return undefined
})

const createUrlRewriter = (name: string, nextName: string, siteUrls: string[]) => {
  const sites = new Set(siteUrls.flatMap(url => parseUrl(url)?.host || []))
  const escapePattern = (value: string) => value.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&')
  const encodedName = escapePattern(encodeURIComponent(name)).replace(/%[\da-f]{2}/gi, code =>
    code.replace(/[a-f]/gi, letter => '[' + letter.toLowerCase() + letter.toUpperCase() + ']')
  )
  const prefix = /(^|[\s"'(<\[=:{\x60])((?:[hH][tT][tT][pP][sS]?:)?\/\/(?:\[[\da-fA-F:.]+\](?::\d+)?|[^/\s"'<>()[\]{}?#]+))?/
  const suffix = /(?=$|[\s"')>\]}?#\x60;,])/
  const pattern = new RegExp(prefix.source + '/media/(?:' + escapePattern(name) + '|' + encodedName + ')' + suffix.source, 'g')
  const nextPath = '/media/' + encodeURIComponent(nextName)

  return (text: string) => text.replace(pattern, (match, boundary: string, origin?: string) => {
    if (origin && !sites.has(parseUrl(origin, 'https://local.invalid')?.host || '')) return match
    return boundary + (origin || '') + nextPath
  })
}

const rewriteJson = (source: string, rewrite: (text: string) => string) => {
  let changed = false
  const replaceStrings = (value: unknown): unknown => {
    if (typeof value === 'string') {
      const next = rewrite(value)
      changed ||= next !== value
      return next
    }
    if (Array.isArray(value)) return value.map(replaceStrings)
    if (!value || typeof value !== 'object') return value
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replaceStrings(item)]))
  }

  const next = replaceStrings(JSON.parse(source))
  return changed ? JSON.stringify(next, null, 2) + '\n' : source
}

export const rewriteMediaReferences = async (
  name: string,
  nextName: string,
  siteUrls: string[],
  moveFile: () => Promise<unknown>
) => {
  const rewrite = createUrlRewriter(name, nextName, siteUrls)
  const root = process.cwd()
  const blogDir = resolve(root, 'content/blog')
  const articles = await readdir(blogDir, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error
    return []
  })
  const paths = [
    ...articles.filter(entry => entry.isFile() && entry.name.endsWith('.md')).map(entry => resolve(blogDir, entry.name)),
    resolve(root, 'content/about.md'),
    ...dataFiles.map(file => resolve(root, 'data', file))
  ]
  const changes = (await Promise.all(paths.map(async (path) => {
    const before = await readOptional(path)
    if (before === undefined) return null
    const after = extname(path) === '.json' ? rewriteJson(before, rewrite) : rewrite(before)
    return before === after ? null : { path, before, after }
  }))).filter(change => change !== null)

  const written: typeof changes = []
  try {
    for (const change of changes) {
      if (await readOptional(change.path) !== change.before) {
        throw createError({ status: 409, statusText: 'Media references changed during rename' })
      }
      await writeAtomicFile(change.path, change.after)
      written.push(change)
    }
    await moveFile()
  } catch (error) {
    const rollbackErrors: unknown[] = []
    for (const change of written.reverse()) {
      try {
        if (await readOptional(change.path) !== change.after) {
          throw new Error('Media reference was edited while renaming')
        }
        await writeAtomicFile(change.path, change.before)
      } catch (rollbackError) {
        rollbackErrors.push(rollbackError)
      }
    }
    if (rollbackErrors.length) {
      throw new AggregateError([error, ...rollbackErrors], 'Could not roll back media references')
    }
    throw error
  }
}
