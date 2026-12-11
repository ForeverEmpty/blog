type Pane = 'editor' | 'preview'
type ScrollPoint = Record<Pane, number>

const maxScroll = (element: HTMLElement) => Math.max(0, element.scrollHeight - element.clientHeight)

const measureScrollPoints = (editor: HTMLTextAreaElement, preview: HTMLElement) => {
  const end = { editor: maxScroll(editor), preview: maxScroll(preview) }
  const points: ScrollPoint[] = [{ editor: 0, preview: 0 }]
  const content = preview.querySelector('[data-content-body]')
  const blocks = content?.querySelectorAll<HTMLElement>(':scope > [data-source-start]')
  if (!end.editor || !end.preview || !blocks?.length) return [...points, end]

  // A textarea wraps logical lines. Measure them with the same font, width and wrapping rules.
  const editorStyle = getComputedStyle(editor)
  const mirror = document.createElement('div')
  mirror.setAttribute('aria-hidden', 'true')
  Object.assign(mirror.style, {
    position: 'fixed', left: '0', top: '0', height: 'auto', visibility: 'hidden', pointerEvents: 'none',
    width: `${editor.clientWidth - parseFloat(editorStyle.paddingLeft) - parseFloat(editorStyle.paddingRight)}px`,
    boxSizing: 'content-box', margin: '0', border: '0', padding: '0', textAlign: editorStyle.textAlign,
    font: editorStyle.font, lineHeight: editorStyle.lineHeight, letterSpacing: editorStyle.letterSpacing,
    wordSpacing: editorStyle.wordSpacing, tabSize: editorStyle.tabSize, whiteSpace: editorStyle.whiteSpace,
    overflowWrap: editorStyle.overflowWrap, wordBreak: editorStyle.wordBreak
  })
  const text = editor.value
  const offsets = [0]
  for (const match of text.matchAll(/\n/g)) offsets.push(match.index + 1)
  const node = document.createTextNode(`${text}\u200b`)
  mirror.append(node)
  document.body.append(mirror)

  try {
    const range = document.createRange()
    const mirrorTop = mirror.getBoundingClientRect().top
    const previewTop = preview.getBoundingClientRect().top + preview.clientTop - preview.scrollTop
    const inset = parseFloat(getComputedStyle(preview).paddingTop)
    const lineTop = (line: number) => {
      const offset = offsets[line - 1]
      if (offset === undefined) return editor.scrollHeight

      range.setStart(node, offset)
      range.collapse(true)
      return range.getBoundingClientRect().top - mirrorTop
    }
    const addPoint = (editorTop: number, previewBlockTop: number) => {
      const previous = points[points.length - 1]!
      if (editorTop <= previous.editor || editorTop >= end.editor) return
      if (previewBlockTop <= previous.preview || previewBlockTop >= end.preview) return
      points.push({ editor: editorTop, preview: previewBlockTop })
    }

    for (const block of blocks) {
      const rect = block.getBoundingClientRect()
      if (!rect.height) continue
      addPoint(lineTop(Number(block.dataset.sourceStart)), rect.top - previewTop - inset)
      addPoint(lineTop(Number(block.dataset.sourceEnd) + 1), rect.bottom - previewTop - inset)
    }
    return [...points, end]
  } finally {
    mirror.remove()
  }
}

const correspondingScrollTop = (points: ScrollPoint[], source: Pane, target: Pane, scrollTop: number) => {
  let low = 0
  let high = points.length - 1
  while (high - low > 1) {
    const middle = (low + high) >>> 1
    if (points[middle]![source] <= scrollTop) low = middle
    else high = middle
  }
  const from = points[low]!
  const to = points[high]!
  const distance = to[source] - from[source]
  const fraction = distance > 0 ? Math.max(0, Math.min(1, (scrollTop - from[source]) / distance)) : 0
  return from[target] + (to[target] - from[target]) * fraction
}

export const useMarkdownScrollSync = (
  editor: Ref<HTMLTextAreaElement | null>,
  preview: Ref<HTMLElement | null>,
  rendered: () => unknown
) => {
  let source: Pane = 'editor'
  let frame = 0
  let points: ScrollPoint[] | undefined
  const programmatic: Partial<ScrollPoint> = {}

  const stop = () => {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
  }

  const sync = () => {
    frame = 0
    const input = editor.value
    const output = preview.value
    if (!input?.isConnected || !output?.isConnected) return

    const previousEnd = points?.at(-1)
    if (!previousEnd || previousEnd.editor !== maxScroll(input) || previousEnd.preview !== maxScroll(output)) {
      points = measureScrollPoints(input, output)
    }
    const target: Pane = source === 'editor' ? 'preview' : 'editor'
    const from = source === 'editor' ? input : output
    const to = target === 'editor' ? input : output
    const desired = correspondingScrollTop(points!, source, target, from.scrollTop)
    const current = to.scrollTop
    const distance = desired - current
    if (Math.abs(distance) < 1) return

    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
    to.scrollTop = reduceMotion || Math.abs(distance) < 3 ? desired : current + distance * 0.42
    programmatic[target] = to.scrollTop
    if (!reduceMotion && Math.abs(desired - to.scrollTop) >= 1 && to.scrollTop !== current) schedule()
  }

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(sync)
  }

  const invalidate = () => {
    points = undefined
    schedule()
  }

  watch([editor, preview, rendered], ([input, output], _, onCleanup) => {
    if (!import.meta.client || !input || !output) return

    const listeners = new AbortController()
    const options = { passive: true, signal: listeners.signal }
    for (const [pane, element] of [['editor', input], ['preview', output]] as const) {
      const takeControl = () => {
        if (source === pane) return
        delete programmatic[pane]
        source = pane
        stop()
      }
      element.addEventListener('scroll', () => {
        const last = programmatic[pane]
        if (last !== undefined && Math.abs(element.scrollTop - last) < 1) return
        delete programmatic[pane]
        source = pane
        schedule()
      }, options)
      element.addEventListener('wheel', takeControl, options)
      element.addEventListener('pointerdown', takeControl, options)
      element.addEventListener('keydown', takeControl, options)
    }

    const resize = new ResizeObserver(invalidate)
    resize.observe(input)
    resize.observe(output)
    if (output.firstElementChild) resize.observe(output.firstElementChild)
    const content = output.querySelector('[data-content-body]')
    if (content) resize.observe(content)
    invalidate()

    onCleanup(() => {
      listeners.abort()
      resize.disconnect()
      stop()
    })
  }, { flush: 'post' })

  onDeactivated(stop)

  return () => {
    stop()
    points = undefined
    source = 'editor'
    if (editor.value) programmatic.editor = editor.value.scrollTop = 0
    if (preview.value) programmatic.preview = preview.value.scrollTop = 0
  }
}
