type MarkdownNode = {
  type: string
  name?: string
  value?: string
  children?: MarkdownNode[]
  data?: { hName?: string }
  position?: { start: { offset?: number }, end: { offset?: number } }
}

const inlineComponent = /:(color-text|text-tooltip|spoiler-text)$/

// remark-mdc parses [label]{props} as a span when a component touches the preceding text.
// Restore only our known component names, while preserving escapes and source line positions.
export const remarkAdjacentInlineComponents = () => (tree: MarkdownNode, file: { value: unknown }) => {
  const source = String(file.value)
  const visit = (parent: MarkdownNode) => {
    const nodes = parent.children ?? []
    for (const [index, node] of nodes.entries()) {
      const previous = nodes[index - 1]
      if (node.type === 'textComponent' && node.name === 'span' && previous?.type === 'text' && previous.value) {
        const match = previous.value.match(inlineComponent)
        const end = previous.position?.end.offset
        if (match?.[1] && end !== undefined && node.position?.start.offset === end) {
          const start = end - match[0].length
          let escapes = start
          while (source[escapes - 1] === '\\') escapes--
          if ((start - escapes) % 2 === 0 && source.slice(start, end) === match[0]) {
            previous.value = previous.value.slice(0, -match[0].length)
            node.name = match[1]
            if (node.data) node.data.hName = node.name
          }
        }
      }
      if (node.children) visit(node)
    }
  }
  visit(tree)
}
