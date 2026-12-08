type SiteSeoJsonLd = Record<string, unknown> | Record<string, unknown>[]

type SiteSeoImage = {
  url: string
  width: number
  height: number
  alt?: string
}

type SiteSeoOptions = {
  title?: string
  description?: string
  path?: string
  image?: SiteSeoImage
  type?: 'website' | 'article'
  noindex?: boolean
  jsonLd?: SiteSeoJsonLd
}

const trimTrailingSlash = (value: string) => value.replace(/\/+$/, '')

const normalizeSeoPath = (path: string) => {
  if (!path) {
    return '/'
  }

  if (/^https?:\/\//.test(path)) {
    return path
  }

  return path.startsWith('/') ? path : `/${path}`
}

export const useAbsoluteSiteUrl = (path = '/') => {
  const runtimeConfig = useRuntimeConfig()
  const appConfig = useAppConfig()
  const siteUrl = trimTrailingSlash(String(runtimeConfig.public.siteUrl || appConfig.seo.siteUrl || 'http://localhost:3000'))
  const normalizedPath = normalizeSeoPath(path)

  if (/^https?:\/\//.test(normalizedPath)) {
    return normalizedPath
  }

  return `${siteUrl}${normalizedPath}`
}

export const useSiteSeo = (options: SiteSeoOptions = {}) => {
  const route = useRoute()
  const appConfig = useAppConfig()
  const canonicalPath = options.path || route.path || '/'
  const canonicalUrl = useAbsoluteSiteUrl(canonicalPath)
  const image = options.image ?? appConfig.seo.defaultImage
  const imageUrl = useAbsoluteSiteUrl(image.url)
  const siteTitle = appConfig.site.name
  const defaultTitle = appConfig.seo.defaultTitle || siteTitle
  const title = options.title || defaultTitle
  const shouldUsePlainTitle = title === siteTitle || title === defaultTitle
  const description = options.description || appConfig.site.description
  const robots = options.noindex ? 'noindex,nofollow' : 'index,follow'

  useSeoMeta({
    title,
    description,
    robots,
    ogTitle: title,
    ogDescription: description,
    ogUrl: canonicalUrl,
    ogType: options.type || 'website',
    ogSiteName: appConfig.site.name,
    ogImage: imageUrl,
    ogImageWidth: image.width,
    ogImageHeight: image.height,
    ogImageAlt: image.alt
  })

  useHead({
    htmlAttrs: {
      lang: appConfig.site.locale || 'zh-CN'
    },
    titleTemplate: shouldUsePlainTitle ? '%s' : undefined,
    link: [
      {
        rel: 'canonical',
        href: canonicalUrl
      },
      {
        rel: 'alternate',
        type: 'application/rss+xml',
        title: `${appConfig.site.name} RSS`,
        href: useAbsoluteSiteUrl(appConfig.seo.feed.rss)
      },
      {
        rel: 'alternate',
        type: 'application/atom+xml',
        title: `${appConfig.site.name} Atom`,
        href: useAbsoluteSiteUrl(appConfig.seo.feed.atom)
      },
      {
        rel: 'alternate',
        type: 'application/feed+json',
        title: `${appConfig.site.name} JSON Feed`,
        href: useAbsoluteSiteUrl(appConfig.seo.feed.json)
      },
      {
        rel: 'alternate',
        type: 'text/x-opml',
        title: `${appConfig.site.name} OPML`,
        href: useAbsoluteSiteUrl(appConfig.seo.feed.opml)
      }
    ],
    script: options.jsonLd
      ? [
          {
            type: 'application/ld+json',
            innerHTML: JSON.stringify(options.jsonLd)
          }
        ]
      : []
  })

  return {
    canonicalUrl,
    imageUrl,
    title,
    description
  }
}
