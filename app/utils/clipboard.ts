export const writeClipboardText = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text)
    return
  } catch {
    const textarea = document.createElement('textarea')
    const activeElement = document.activeElement
    textarea.value = text
    textarea.readOnly = true
    textarea.className = 'fixed left-[-9999px] top-0'
    document.body.append(textarea)

    try {
      textarea.select()
      if (!document.execCommand('copy')) {
        throw new Error('Could not copy text')
      }
    } finally {
      textarea.remove()
      if (activeElement instanceof HTMLElement) {
        activeElement.focus({ preventScroll: true })
      }
    }
  }
}
