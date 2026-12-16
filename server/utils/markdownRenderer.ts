import { parseMarkdown, rehypeHighlight } from '@nuxtjs/mdc/runtime'
import { fromHast } from 'minimark/hast'
import { remarkAdjacentInlineComponents } from './inlineMarkdownComponents'
import { renderTooltipMarkdown } from './tooltipMarkdown'

type MarkdownFileOptions = {
  id: string
  path: string
  body: string
}

type SourcePosition = { start: { line: number }, end: { line: number, column: number } }
type PreviewTree = {
  children: { type: string, position?: SourcePosition, properties?: Record<string, unknown> }[]
}

const markPreviewSourceLines = (markdown: string) => () => (tree: PreviewTree, file: { value: unknown }) => {
  // MDC parses the suffix after removing frontmatter, so its line numbers start there.
  const normalized = markdown.replace(/\r\n/g, '\n')
  const body = String(file.value)
  const prefix = normalized.endsWith(body) ? normalized.slice(0, normalized.length - body.length) : ''
  const lineOffset = prefix.split('\n').length - 1

  for (const node of tree.children) {
    if (node.type !== 'element' || !node.position) continue

    const { start, end } = node.position
    node.properties = {
      ...node.properties,
      'data-source-start': start.line + lineOffset,
      'data-source-end': Math.max(start.line, end.line - Number(end.column === 1)) + lineOffset
    }
  }
}

const highlightTheme = {
  default: 'github-light',
  dark: 'github-dark',
}

const highlightCode = async (
  code: string,
  language?: string,
  theme?: unknown,
  options?: Record<string, unknown>,
) => {
  if (language?.toLowerCase() === 'mermaid') {
    return { tree: [{ type: 'text', value: code }], className: '', style: '' }
  }

  const { default: highlighter } = await import('#mdc-highlighter')

  return highlighter(code, language, theme, options)
}

export const parseMarkdownBody = async (
  markdown: string,
  fileOptions: MarkdownFileOptions,
  trackSourceLines = false,
) => {
  const parsed = await parseMarkdown(
    markdown,
    {
      toc: {
        depth: 3,
        searchDepth: 3,
      },
      remark: {
        plugins: {
          adjacentInlineComponents: { instance: remarkAdjacentInlineComponents },
        },
      },
      rehype: {
        plugins: {
          ...(trackSourceLines ? { previewSourceLines: { instance: markPreviewSourceLines(markdown) } } : {}),
          highlight: {
            instance: rehypeHighlight,
            options: {
              highlighter: highlightCode,
              theme: highlightTheme,
            },
          },
        },
      },
    },
    {
      fileOptions,
    },
  )
  await renderTooltipMarkdown(parsed.body)

  return {
    parsed,
    body: {
      ...fromHast(parsed.body),
      toc: parsed.toc,
    },
  }
}
