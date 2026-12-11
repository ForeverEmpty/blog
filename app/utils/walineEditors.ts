import { commentImageTypes } from '~~/shared/utils/commentLimits'

export const enhanceWalineEditors = (root: HTMLElement, id: string) => {
  const needsResizeFallback = !CSS.supports('field-sizing', 'content')
  let uploadId = 0
  let frame = 0
  let width = root.clientWidth

  const update = () => {
    frame = 0
    // Waline reuses the file field ID for new comment and reply editors.
    for (const label of root.querySelectorAll<HTMLLabelElement>('label[for="wl-image-upload"]')) {
      const input = label.previousElementSibling
      if (!(input instanceof HTMLInputElement) || input.type !== 'file') continue

      // Waline's stylesheet only hides the original ID.
      input.hidden = true
      input.id = `${id}-upload-${++uploadId}`
      input.accept = commentImageTypes.join(',')
      label.htmlFor = input.id
      label.tabIndex = 0
      label.setAttribute('role', 'button')
      label.dataset.commentUpload = ''
    }

    if (!needsResizeFallback) return

    const editors = root.querySelectorAll<HTMLTextAreaElement>('textarea.wl-editor')
    for (const editor of editors) editor.style.height = 'auto'
    const heights = Array.from(editors, editor => editor.scrollHeight + editor.offsetHeight - editor.clientHeight)
    editors.forEach((editor, index) => { editor.style.height = `${heights[index]}px` })
  }
  const schedule = () => { if (!frame) frame = requestAnimationFrame(update) }
  const observer = new MutationObserver(schedule)
  observer.observe(root, { childList: true, subtree: true, characterData: needsResizeFallback })
  const resize = needsResizeFallback ? new ResizeObserver(() => {
    if (width === root.clientWidth) return
    width = root.clientWidth
    schedule()
  }) : undefined
  resize?.observe(root)

  const listeners = new AbortController()
  const { signal } = listeners
  if (needsResizeFallback) root.addEventListener('input', schedule, { signal })
  root.addEventListener('keydown', (event) => {
    const label = event.target
    if (event.repeat || (event.key !== 'Enter' && event.key !== ' ') || !(label instanceof HTMLLabelElement) || !label.hasAttribute('data-comment-upload')) return

    event.preventDefault()
    label.control?.click()
  }, { signal })

  update()
  return () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
    resize?.disconnect()
    listeners.abort()
  }
}
