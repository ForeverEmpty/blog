import { createHash } from 'node:crypto'
import { readFile, readdir, stat } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { H3Event } from 'h3'
import { getArticleAccess } from './articleAccess'

import { canReadArticleBody, findArticleSource, isArticlePublic, readArticle, readArticles } from './adminStorage'
import type { AdminArticle } from './adminStorage'
import { writeAtomicFile } from './atomicFile'

type PublicArticleMetadata = Omit<AdminArticle, 'markdown' | 'passwordId' | 'aiSummaryDisabled'>

export type PublicArticleListItem = PublicArticleMetadata & {
  contentText?: string
}

export type PublicArticle = PublicArticleMetadata & {
  passwordRequired: boolean
  aiSummaryDisabled?: boolean
  body?: Record<string, unknown>
}

export type PublicArticleDetail = Omit<PublicArticle, 'aiSummaryDisabled'> & {
  aiSummaryEnabled: boolean
}

type PublicArticleListOptions = {
  includeSearchText?: boolean
}

type PublicArticleIndex = {
  version: 3
  signature: string
  generatedAt: string
  articles: PublicArticleListItem[]
}

const publicArticleCacheTtlMs = 10_000
const maxCachedArticleBodies = 48
let publicArticleMetadataCache: {
  expiresAt: number
  articles: PublicArticleListItem[]
} | undefined
const publicArticleDetailCache = new Map<string, {
  signature: string
  body: Promise<NonNullable<PublicArticle['body']>>
}>()
let publicArticleIndexCache: {
  expiresAt: number
  index: PublicArticleIndex
} | undefined
let articleCacheGeneration = 0

const publicArticleIndexPath = () => resolve(process.cwd(), 'data', 'public-articles-index.json')
const contentBlogDir = () => resolve(process.cwd(), 'content', 'blog')

export const invalidatePublicArticleCache = (slugs?: string | string[]) => {
  articleCacheGeneration += 1
  publicArticleMetadataCache = undefined
  publicArticleIndexCache = undefined

  if (!slugs) {
    publicArticleDetailCache.clear()
    return
  }

  for (const slug of Array.isArray(slugs) ? slugs : [slugs]) {
    publicArticleDetailCache.delete(slug)
  }
}

const createContentDirectorySignature = async () => {
  const dir = contentBlogDir()
  const filenames = await readdir(dir).catch(() => [])
  const entries = await Promise.all(
    filenames
      .filter((filename) => filename.endsWith('.md'))
      .sort()
      .map(async (filename) => {
        const fileStat = await stat(resolve(dir, filename))

        return `${filename}:${fileStat.size}:${Math.trunc(fileStat.mtimeMs)}`
      })
  )

  return createHash('sha256').update(entries.join('\n')).digest('hex')
}

const stripMarkdownForSearch = (markdown: string) => (
  markdown
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[([^\]]*)]\([^)]+\)/g, '$1 ')
    .replace(/\[([^\]]+)]\([^)]+\)/g, '$1 ')
    .replace(/[#>*_~`:[\]()-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
)

const toIndexedArticle = ({ markdown, passwordId, aiSummaryDisabled, ...metadata }: AdminArticle): PublicArticleListItem => {
  return metadata.locked ? metadata : { ...metadata, contentText: stripMarkdownForSearch(markdown) }
}

const readPublicArticleIndexFile = async () => {
  const raw = await readFile(publicArticleIndexPath(), 'utf8')
  const parsed = JSON.parse(raw) as Partial<PublicArticleIndex>

  if (parsed.version !== 3 || !Array.isArray(parsed.articles) || typeof parsed.signature !== 'string') {
    throw new Error('Invalid public article index')
  }

  return parsed as PublicArticleIndex
}

const writePublicArticleIndexFile = async (index: PublicArticleIndex) => {
  await writeAtomicFile(publicArticleIndexPath(), `${JSON.stringify(index, null, 2)}\n`)
  publicArticleIndexCache = {
    index,
    expiresAt: Date.now() + publicArticleCacheTtlMs,
  }
  publicArticleMetadataCache = undefined

  return index
}

const buildPublicArticleIndex = async (signature: string) => {
  const articles = await readArticles()
  const index = {
    version: 3,
    signature,
    generatedAt: new Date().toISOString(),
    articles: articles.map(toIndexedArticle),
  } satisfies PublicArticleIndex

  return writePublicArticleIndexFile(index)
}

const readPublicArticleIndex = async () => {
  const now = Date.now()
  const signature = await createContentDirectorySignature()

  if (
    publicArticleIndexCache &&
    publicArticleIndexCache.expiresAt > now &&
    publicArticleIndexCache.index.signature === signature
  ) {
    return publicArticleIndexCache.index
  }

  const index = await readPublicArticleIndexFile().catch(() => null)

  if (!index || index.signature !== signature) {
    return buildPublicArticleIndex(signature)
  }

  publicArticleIndexCache = {
    index,
    expiresAt: now + publicArticleCacheTtlMs,
  }

  return index
}

export const readPublicArticles = async (options: PublicArticleListOptions = {}) => {
  const now = Date.now()
  const includeSearchText = options.includeSearchText === true

  if (!includeSearchText && publicArticleMetadataCache && publicArticleMetadataCache.expiresAt > now) {
    return publicArticleMetadataCache.articles
  }

  const generation = articleCacheGeneration
  const index = await readPublicArticleIndex()

  const publicArticles = index.articles
    .filter(isArticlePublic)
    .map(({ contentText, ...metadata }) => (
      includeSearchText && canReadArticleBody(metadata) ? { ...metadata, contentText } : metadata
    ))

  if (!includeSearchText && generation === articleCacheGeneration) {
    publicArticleMetadataCache = { articles: publicArticles, expiresAt: now + publicArticleCacheTtlMs }
  }

  return publicArticles
}

export const readReadableArticleSource = async (event: H3Event, slug: string) => {
  const source = await findArticleSource(slug)
  const access = source && await getArticleAccess(event, source.article)
  if (!source || (access !== 'public' && access !== 'unlocked')) {
    throw createError({ statusCode: 404, statusMessage: 'Article content not found' })
  }

  return source
}

export const readPublicArticle = async (event: H3Event, slug: string): Promise<PublicArticle | null> => {
  const article = await readArticle(slug).catch(() => null)

  if (!article || !isArticlePublic(article)) {
    publicArticleDetailCache.delete(slug)
    return null
  }

  const { markdown, passwordId, ...metadata } = article
  const access = await getArticleAccess(event, article)
  if (access === 'blocked' || access === 'password-required') {
    return access === 'blocked' ? null : { ...metadata, passwordRequired: true }
  }

  const signature = createHash('sha256').update(markdown).digest('hex')
  const cachedArticle = publicArticleDetailCache.get(slug)
  if (cachedArticle?.signature === signature) {
    publicArticleDetailCache.delete(slug)
    publicArticleDetailCache.set(slug, cachedArticle)
    return { ...metadata, passwordRequired: false, body: await cachedArticle.body }
  }

  const body = parseMarkdownBody(markdown, {
    id: `${article.slug}.md`,
    path: article.path,
    body: markdown,
  }).then(result => result.body)

  // Share in-flight parses and keep the result until the source changes or it is evicted.
  const entry = { body, signature }
  publicArticleDetailCache.delete(slug)
  publicArticleDetailCache.set(slug, entry)
  if (publicArticleDetailCache.size > maxCachedArticleBodies) {
    const oldest = publicArticleDetailCache.keys().next()
    if (!oldest.done) publicArticleDetailCache.delete(oldest.value)
  }

  try {
    return { ...metadata, passwordRequired: false, body: await body }
  } catch (error) {
    if (publicArticleDetailCache.get(slug) === entry) publicArticleDetailCache.delete(slug)
    throw error
  }
}
