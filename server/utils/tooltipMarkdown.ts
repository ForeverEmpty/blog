import { createMarkdownParser, nodeTextContent } from '@nuxtjs/mdc/runtime'
import type { MDCElement, MDCNode, MDCRoot } from '@nuxtjs/mdc'

const formattingTags = new Set(['p', 'span', 'strong', 'em', 'del', 'code', 'br', 'blockquote', 'ul', 'ol', 'li'])
let tooltipParser: ReturnType<typeof createMarkdownParser> | undefined

// Tooltips expose formatted text. Keep links as labels and omit embedded components or active HTML.
const tooltipNodes = (nodes: MDCNode[]): MDCNode[] => nodes.flatMap((node): MDCNode[] => {
  if (node.type === 'text') return [node]
  if (node.type !== 'element' || node.tag === 'script' || node.tag === 'style') return []

  if (node.tag === 'pre') {
    const source = typeof node.props?.code === 'string' ? node.props.code : nodeTextContent(node)
    return [{ type: 'element', tag: 'div', props: { class: 'tooltip-code-block' }, children: [{ type: 'text', value: source }] }]
  }

  const children = tooltipNodes(node.children)
  if (node.tag === 'a') return [{ type: 'element', tag: 'span', props: { class: 'underline' }, children }]
  return formattingTags.has(node.tag) ? [{ type: 'element', tag: node.tag, props: {}, children }] : children
})

export const renderTooltipMarkdown = async (body: MDCRoot) => {
  const tooltips: MDCElement[] = []
  const collect = (nodes: MDCNode[]) => {
    for (const node of nodes) {
      if (node.type !== 'element' || node.tag === 'pre') continue
      if (node.tag === 'text-tooltip') tooltips.push(node)
      else collect(node.children)
    }
  }
  collect(body.children)

  await Promise.all(tooltips.map(async (tooltip) => {
    const content = tooltip.children.find((node): node is MDCElement => node.type === 'element' && node.tag === 'template' && (
      node.props?.['v-slot:content'] !== undefined || node.props?.['#content'] !== undefined
    ))
    if (content) {
      content.children = tooltipNodes(content.children)
      return
    }

    const text = tooltip.props?.text
    if (typeof text !== 'string' || !/[*_\x60~\[\\\n]|^\s*(?:#{1,6}\s|[-+>]\s|\d+\.\s)/.test(text)) return
    tooltipParser ??= createMarkdownParser({
      highlight: false, toc: false, contentHeading: false, rehype: { options: { allowDangerousHtml: false } }
    })
    const parsed = await tooltipParser.then(parse => parse(text)).catch(() => null)
    if (!parsed) return
    const children = tooltipNodes(parsed.body.children)
    if (children.length) {
      tooltip.children.push({ type: 'element', tag: 'template', props: { 'v-slot:content': '' }, children })
    }
  }))
}
