export const getAnchoredPopupStyle = (
  anchor: HTMLElement | null,
  { minWidth, maxHeight, preferredHeight }: { minWidth: number, maxHeight: number, preferredHeight: number }
) => {
  const rect = anchor?.getBoundingClientRect()
  if (!rect?.width) return undefined

  const viewport = window.visualViewport
  const left = (viewport?.offsetLeft ?? 0) + 8
  const top = (viewport?.offsetTop ?? 0) + 8
  const right = left + (viewport?.width ?? document.documentElement.clientWidth) - 16
  const bottom = top + (viewport?.height ?? window.innerHeight) - 16
  if (rect.bottom < top || rect.top > bottom || rect.right < left || rect.left > right) return undefined

  const gap = 5
  const width = Math.min(Math.max(rect.width, minWidth), right - left)
  const below = bottom - rect.bottom - gap
  const above = rect.top - top - gap
  const opensUp = below < preferredHeight && above > below
  return {
    left: `${Math.max(left, Math.min(rect.left, right - width))}px`,
    width: `${width}px`,
    ...(opensUp ? { bottom: `${window.innerHeight - rect.top + gap}px` } : { top: `${rect.bottom + gap}px` }),
    maxHeight: `${Math.max(0, Math.min(maxHeight, opensUp ? above : below))}px`
  }
}

export const trackAnchoredPopup = (anchor: HTMLElement, shouldReposition: (event: Event) => boolean, reposition: () => void, close: () => void) => {
  const listeners = new AbortController()
  const { signal } = listeners
  const onMovement = (event: Event) => { if (shouldReposition(event)) reposition() }
  window.addEventListener('scroll', onMovement, { passive: true, capture: true, signal })
  window.addEventListener('resize', onMovement, { signal })
  window.visualViewport?.addEventListener('resize', onMovement, { signal })
  window.visualViewport?.addEventListener('scroll', onMovement, { signal })
  const resize = new ResizeObserver(reposition)
  resize.observe(anchor)
  const visibility = new IntersectionObserver(([entry]) => { if (entry && !entry.isIntersecting) close() })
  visibility.observe(anchor)
  return () => {
    listeners.abort()
    resize.disconnect()
    visibility.disconnect()
  }
}
