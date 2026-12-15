import type { MinimarkElement, MinimarkNode } from 'minimark'
import type { PublicArticleDetail } from '~~/server/utils/publicArticles'

export const compactArticlePayload = (article: PublicArticleDetail): PublicArticleDetail => {
  const body = article.body
  if (!body || !['minimark', 'minimal'].includes(String(body.type)) || !Array.isArray(body.value)) return article

  const attributesByValue = new Map<string, Record<string, unknown>>()
  const tokensByValue = new Map<string, MinimarkElement>()

  // Nuxt serializes shared references once. Highlighted code repeats the same tokens and attributes.
  const compactNode = (node: MinimarkNode): MinimarkNode => {
    if (typeof node === 'string') return node

    const [tag, attributes, ...children] = node
    const attributeKey = JSON.stringify(attributes)
    const sharedAttributes = attributesByValue.get(attributeKey) ?? attributes
    attributesByValue.set(attributeKey, sharedAttributes)

    if (tag === 'span' && children.length === 1 && typeof children[0] === 'string') {
      const tokenKey = JSON.stringify(node)
      const existing = tokensByValue.get(tokenKey)
      if (existing) return existing

      const token: MinimarkElement = [tag, sharedAttributes, children[0]]
      tokensByValue.set(tokenKey, token)
      return token
    }

    return [tag, sharedAttributes, ...children.map(compactNode)]
  }

  // The article page builds its own table of contents from the rendered headings.
  const { toc: _toc, ...renderedBody } = body
  return { ...article, body: { ...renderedBody, value: body.value.map(compactNode) } }
}
