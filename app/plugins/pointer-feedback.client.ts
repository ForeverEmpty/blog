export default defineNuxtPlugin(({ vueApp }) => {
  if (typeof Element.prototype.animate !== 'function') return

  const motion = matchMedia('(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)')
  const listeners = new AbortController()
  const effects = new Set<Animation>()

  const cancelEffects = () => {
    effects.forEach(animation => animation.cancel())
  }

  const showClick = (event: MouseEvent) => {
    if (!motion.matches || event.button !== 0 || event.detail === 0) return
    if ('pointerType' in event && event.pointerType !== 'mouse' && event.pointerType !== 'pen') return
    if (!(event.target instanceof Element) || event.target.closest(':disabled, [aria-disabled="true"]')) return
    if (window.getSelection()?.isCollapsed === false) return

    const mark = document.createElement('span')
    mark.className = 'page-click-mark'
    mark.setAttribute('aria-hidden', 'true')
    mark.style.left = `${event.clientX}px`
    mark.style.top = `${event.clientY}px`

    // Native dialogs render above the document, so their feedback belongs inside the dialog.
    const layer = event.target.closest('dialog[open]') ?? document.body
    layer.append(mark)

    const animation = mark.animate([
      { transform: 'translate(-50%, -50%) scale(0.28)', opacity: 0.8 },
      { transform: 'translate(-50%, -50%) scale(1)', opacity: 0 }
    ], { duration: 360, easing: 'cubic-bezier(0.2, 0.75, 0.3, 1)' })
    effects.add(animation)

    const removeMark = () => {
      mark.remove()
      effects.delete(animation)
    }
    void animation.finished.then(removeMark, removeMark)
  }

  document.addEventListener('click', showClick, { capture: true, passive: true, signal: listeners.signal })
  motion.addEventListener('change', () => {
    if (!motion.matches) cancelEffects()
  }, { signal: listeners.signal })

  const dispose = () => {
    listeners.abort()
    cancelEffects()
  }
  vueApp.onUnmount(dispose)
  import.meta.hot?.dispose(dispose)
})
