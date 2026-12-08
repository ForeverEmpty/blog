let renderQueue = Promise.resolve()

export const renderMermaidDiagram = (id: string, source: string, theme: 'default' | 'dark', signal: AbortSignal) => {
  const render = renderQueue.then(async () => {
    if (!import.meta.client || signal.aborted) return

    const { default: mermaid } = await import('mermaid')
    if (signal.aborted) return

    mermaid.initialize({
      startOnLoad: false,
      suppressErrorRendering: true,
      securityLevel: 'strict',
      htmlLabels: false,
      theme,
      flowchart: { useMaxWidth: false }
    })

    const { svg } = await mermaid.render(id, source)
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  })

  // Keep configuration and rendering together because Mermaid shares its active configuration.
  renderQueue = render.then(() => {}, () => {})
  return render
}
