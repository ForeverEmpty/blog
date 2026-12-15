import type { Ref } from 'vue'

export const useNearViewport = (target: Ref<Element | null | undefined>, rootMargin = '240px') => {
  const nearViewport = ref(false)

  onMounted(() => {
    if (typeof IntersectionObserver !== 'function') {
      nearViewport.value = true
      return
    }

    watch(target, (element, _, onCleanup) => {
      if (!element || nearViewport.value) return

      const observer = new IntersectionObserver(([entry]) => {
        if (!entry?.isIntersecting) return
        nearViewport.value = true
        observer.disconnect()
      }, { rootMargin })

      observer.observe(element)
      onCleanup(() => observer.disconnect())
    }, { immediate: true, flush: 'post' })
  })

  return nearViewport
}
